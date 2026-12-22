"""News of all teams of a member. Events are written together with the change they describe."""
from uuid import UUID

from django.db import transaction
from django.db.models import Max, Q
from django.utils import timezone
from rest_framework import serializers
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from .models import Event, NewsMarker, Notification
from .notifications import display_name, visible_notifications
from .retention import CONVERSATION_LIFETIME
from .workspaces import open_places, read_snapshot

PAGE = 20


def record_event(request, kind, **details):
    """Private boards have no news. The caller has already checked the team in the header."""
    team = request.headers.get("X-Join-Team")
    if team and request.user.is_authenticated:
        Event.objects.create(team_id=UUID(team), actor=request.user, kind=kind, **details)


def visible_events(places):
    allowed = Q(pk__in=[])
    for member, boards in places.items():
        allowed |= Q(team=member.team_id) & (
            Q(task__workspace__in=list(boards)) | Q(task=None, project__archived=False))
    return Event.objects.filter(allowed, created_at__gt=timezone.now() - CONVERSATION_LIFETIME)


def last_seen(user):
    return NewsMarker.objects.filter(user=user).values_list("last_seen", flat=True).first() or 0


def count_unread_news(user):
    """The news include the mentions. A comment with a mention counts once."""
    mentions = visible_notifications(user).filter(read=False).count()
    mentioned = Notification.objects.filter(recipient__user=user).values("comment")
    events = visible_events(open_places(user)).filter(pk__gt=last_seen(user)).exclude(actor=user)
    return {"news": mentions + events.exclude(comment__in=mentioned).count(), "mentions": mentions}


def describe(event, board, mention, reader, seen):
    project = board.project if board else event.project
    return {
        "id": event.pk, "kind": "mentioned" if mention else event.kind,
        "actor": display_name(event.actor),
        "title": event.task.title if event.task else event.project.name,
        "status": event.status, "created_at": event.created_at,
        "team": str(event.team_id), "team_name": event.team.name,
        "project_name": project.name if project else None,
        "board": str(board.pk) if board else None,
        "project": str(event.project_id) if event.project_id else None,
        "task": str(event.task_id) if event.task_id else None, "comment": event.comment,
        "notification": mention.pk if mention else None,
        "unread": not mention.read if mention else event.pk > seen and event.actor_id != reader.pk,
    }


class NewsView(APIView):
    permission_classes = [IsAuthenticated]

    @read_snapshot()
    def get(self, request):
        places = open_places(request.user)
        visible = visible_events(places)
        newest = visible.aggregate(Max("pk"))["pk__max"] or 0
        if "before" in request.query_params:
            visible = visible.filter(pk__lt=serializers.IntegerField(min_value=1, max_value=2**63 - 1).run_validation(
                request.query_params["before"]))
        rows = list(visible.select_related("team", "actor", "task", "project").order_by("-pk")[:PAGE + 1])
        shown = rows[:PAGE]
        mentions = {item.comment_id: item for item in Notification.objects.filter(
            recipient__user=request.user, comment__in=[row.comment for row in shown if row.comment])}
        boards = {key: board for keys in places.values() for key, board in keys.items()}
        seen = last_seen(request.user)
        return Response({
            "results": [describe(row, boards.get(row.task.workspace) if row.task else None,
                                 mentions.get(row.comment), request.user, seen) for row in shown],
            "next_before": shown[-1].pk if len(rows) > PAGE else None,
            "last_event": newest,
            "last_notification": visible_notifications(request.user).aggregate(Max("pk"))["pk__max"] or 0,
        }, headers={"Cache-Control": "no-store"})


class Seen(serializers.Serializer):
    last_event = serializers.IntegerField(min_value=0, max_value=2**63 - 1)
    last_notification = serializers.IntegerField(min_value=0, max_value=2**63 - 1)


class SeenView(APIView):
    """Everything up to the given entries is read. Later ones stay unread."""
    permission_classes = [IsAuthenticated]

    @transaction.atomic
    def post(self, request):
        form = Seen(data=request.data)
        form.is_valid(raise_exception=True)
        unread = visible_notifications(request.user).filter(
            read=False, pk__lte=form.validated_data["last_notification"])
        Notification.objects.filter(pk__in=list(unread.values_list("pk", flat=True))).update(read=True)
        # Never beyond existing events, otherwise future ones would count as read.
        newest = Event.objects.filter(pk__lte=form.validated_data["last_event"]).aggregate(Max("pk"))["pk__max"] or 0
        marker, _ = NewsMarker.objects.get_or_create(user=request.user)
        if newest > marker.last_seen:
            marker.last_seen = newest
            marker.save(update_fields=["last_seen"])
        return Response(status=204)
