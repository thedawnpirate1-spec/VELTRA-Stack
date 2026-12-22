"""Chats between members of a team. Every view checks the membership itself, and viewers may write too."""
from collections import Counter
from datetime import timedelta

from django.conf import settings
from django.db import transaction
from django.db.models import Count, F, IntegerField, OuterRef, Q, Subquery
from django.db.models.functions import Coalesce
from django.utils import timezone
from rest_framework import serializers
from rest_framework.exceptions import APIException, NotFound, PermissionDenied, Throttled, ValidationError
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from .comment_delivery import charge_comment
from .models import Conversation, Membership, Message, ReadMarker, Team
from .notifications import display_name
from .retention import CONVERSATION_LIFETIME, purge_expired_occasionally
from .workspaces import read_snapshot

PAGE = 30
CHANGE_LIMIT = 100
NEW_CHATS_PER_DAY = 50
MANAGERS = ("owner", "admin")
Cursor = serializers.IntegerField(min_value=0, max_value=2**63 - 1)


class NoPartner(APIException):
    status_code = 409
    default_detail = "This person is no longer in the team."


def visible_conversations(user):
    return Conversation.objects.filter(
        Q(kind="team") | Q(first_user=user) | Q(second_user=user), team__memberships__user=user)


def current_messages(**filters):
    return Message.objects.filter(created_at__gt=timezone.now() - CONVERSATION_LIFETIME, **filters)


def with_unread(conversations, user):
    """Add `unread`: messages of others after the reading position."""
    position = ReadMarker.objects.filter(conversation=OuterRef(OuterRef("pk")), user=user).values("last_read")
    new = current_messages(conversation=OuterRef("pk"), deleted=False).exclude(author=user).filter(
        pk__gt=Coalesce(Subquery(position), 0))
    count = new.order_by().values("conversation").annotate(total=Count("pk")).values("total")
    return conversations.annotate(unread=Coalesce(Subquery(count, output_field=IntegerField()), 0))


def count_unread_chats(user):
    rows = with_unread(visible_conversations(user), user).filter(unread__gt=0)
    return {str(pk): unread for pk, unread in rows.values_list("pk", "unread")}


def add_missing_team_chats(user):
    """The previous release creates teams without a chat. Writes only when there is something to add."""
    missing = Team.objects.filter(memberships__user=user).exclude(conversation__kind="team")
    if not missing.exists():
        return
    with transaction.atomic():
        Conversation.objects.bulk_create([Conversation(team=team, kind="team") for team in missing],
                                         ignore_conflicts=True)


def retire_messages(user):
    """Call before deleting the account, whose messages disappear with it. Covers former teams as well."""
    written = Message.objects.filter(author=user).values("conversation")
    Conversation.objects.filter(pk__in=written).update(epoch=F("epoch") + 1)


def partner_id(conversation, user):
    return conversation.second_user_id if conversation.first_user_id == user.pk else conversation.first_user_id


def move_marker(conversation, user, message_id):
    marker, _ = ReadMarker.objects.get_or_create(conversation=conversation, user=user)
    if message_id > marker.last_read:
        marker.last_read = message_id
        marker.save(update_fields=["last_read"])


def describe_message(message, reader):
    own = message.author_id == reader.pk
    return {
        "id": message.pk, "author": display_name(message.author), "own": own, "text": message.text,
        "created_at": message.created_at, "deleted": message.deleted,
        # Lets the sender recognize a message whose answer got lost.
        **({"request_id": str(message.request_id)} if own else {}),
    }


class ChatView(APIView):
    """Guests get 403. Members get 404 for everything they cannot see, also while the chat is switched off."""
    permission_classes = [IsAuthenticated]

    def initial(self, request, *args, **kwargs):
        super().initial(request, *args, **kwargs)
        if not settings.JOIN_CHAT:
            raise NotFound()

    def conversation(self, pk):
        row = visible_conversations(self.request.user).filter(pk=pk).first()
        if not row:
            raise NotFound()
        return row

    def can_write(self, conversation):
        return conversation.kind == "team" or Membership.objects.filter(
            team=conversation.team_id, user=partner_id(conversation, self.request.user)).exists()

    @staticmethod
    def answer(data, status=200):
        return Response(data, status=status, headers={"Cache-Control": "no-store"})


class ChatsView(ChatView):
    def get(self, request):
        add_missing_team_chats(request.user)
        with read_snapshot():
            return self.answer(self.collect(request.user))

    def collect(self, user):
        own = Membership.objects.filter(user=user).values("team")
        members = Membership.objects.filter(team__in=own).select_related("user", "team")
        roster = {(member.team_id, member.user_id): member for member in members}
        sizes = Counter(team for team, _ in roster)
        newest = current_messages(conversation=OuterRef("pk"), deleted=False).order_by("-pk").values("pk")[:1]
        rows = list(with_unread(visible_conversations(user), user).annotate(newest=Subquery(newest))
                    .select_related("team", "first_user", "second_user").order_by("team__name", "pk"))
        messages = Message.objects.select_related("author").in_bulk([row.newest for row in rows if row.newest])
        pairs = {}
        for row in rows:
            if row.kind == "direct":
                pairs[row.team_id, partner_id(row, user)] = str(row.pk)
        return {
            "conversations": [self.describe(row, user, roster, sizes[row.team_id], messages.get(row.newest)) for row in rows],
            "people": [
                {"membership": member.pk, "name": display_name(member.user), "team": str(member.team_id),
                 "team_name": member.team.name, "conversation": pairs.get((member.team_id, member.user_id))}
                for member in members if member.user_id != user.pk
            ],
        }

    @staticmethod
    def describe(row, user, roster, size, message):
        is_team = row.kind == "team"
        partner = None if is_team else (row.second_user if row.first_user_id == user.pk else row.first_user)
        return {
            "id": str(row.pk), "kind": row.kind, "team": str(row.team_id), "team_name": row.team.name,
            "name": row.team.name if is_team else display_name(partner),
            "size": size if is_team else 2,
            "can_write": is_team or (row.team_id, partner.pk) in roster,
            "can_moderate": is_team and roster[row.team_id, user.pk].role in MANAGERS,
            "unread": row.unread, "last": describe_message(message, user) if message else None,
        }


class Partner(serializers.Serializer):
    team = serializers.UUIDField()
    membership = serializers.IntegerField(min_value=1, max_value=2**63 - 1)


class DirectView(ChatView):
    @transaction.atomic
    def post(self, request):
        form = Partner(data=request.data)
        form.is_valid(raise_exception=True)
        team = form.validated_data["team"]
        members = Membership.objects.filter(team=team)
        partner = members.filter(pk=form.validated_data["membership"]).exclude(user=request.user).first()
        if not partner or not members.filter(user=request.user).exists():
            raise NotFound()
        first, second = sorted((request.user.pk, partner.user_id))
        pair = {"team_id": team, "kind": "direct", "first_user_id": first, "second_user_id": second}
        row = Conversation.objects.filter(**pair).first()
        if row:
            return self.answer({"id": str(row.pk)})
        today = Conversation.objects.filter(opened_by=request.user, created_at__gt=timezone.now() - timedelta(days=1))
        if today.count() >= NEW_CHATS_PER_DAY:
            raise Throttled(wait=3600)
        return self.answer({"id": str(Conversation.objects.create(**pair, opened_by=request.user).pk)}, 201)


class Draft(serializers.Serializer):
    text = serializers.CharField(max_length=2000)
    request_id = serializers.UUIDField()


class MessagesView(ChatView):
    def get(self, request, pk):
        with read_snapshot():
            conversation = self.conversation(pk)
            messages = current_messages(conversation=conversation).select_related("author")
            query = request.query_params
            if "before" in query and "since" in query:
                raise ValidationError("Choose one cursor.")
            state = {"revision": conversation.revision, "epoch": conversation.epoch,
                     "can_write": self.can_write(conversation)}
            if "since" in query:
                since = Cursor.run_validation(query["since"])
                return self.answer({**state, **self.changes(messages, since, conversation)})
            if "before" in query:
                messages = messages.filter(pk__lt=Cursor.run_validation(query["before"]))
            return self.answer({**state, **self.page(messages)})

    def page(self, messages):
        rows = list(messages.filter(deleted=False).order_by("-pk")[:PAGE + 1])
        shown = rows[:PAGE][::-1]
        return {"results": [describe_message(row, self.request.user) for row in shown],
                "previous_before": shown[0].pk if len(rows) > PAGE else None}

    def changes(self, messages, since, conversation):
        rows = list(messages.filter(revision__gt=since).order_by("pk")[:CHANGE_LIMIT + 1])
        # A lower revision means the database went back to a backup.
        if len(rows) > CHANGE_LIMIT or since > conversation.revision:
            return {"reset": True}
        return {"results": [describe_message(row, self.request.user) for row in rows if not row.deleted],
                "deleted": [row.pk for row in rows if row.deleted]}

    def post(self, request, pk):
        purge_expired_occasionally()
        form = Draft(data=request.data)
        form.is_valid(raise_exception=True)
        # The IMMEDIATE transaction serializes senders, so ids and revisions rise in the same order.
        with transaction.atomic():
            message, status = self.deliver(self.conversation(pk), **form.validated_data)
        return self.answer(describe_message(message, request.user), status)

    def deliver(self, conversation, text, request_id):
        user = self.request.user
        sent = Message.objects.filter(conversation=conversation, author=user, request_id=request_id).first()
        if sent:
            if not sent.deleted and sent.text != text:
                raise ValidationError("Request ID already used for a different message.")
            return sent, 200
        if not self.can_write(conversation):
            raise NoPartner()
        charge_comment(user, 0)
        conversation.revision += 1
        conversation.save(update_fields=["revision"])
        message = Message.objects.create(conversation=conversation, author=user, text=text,
                                         request_id=request_id, revision=conversation.revision)
        move_marker(conversation, user, message.pk)
        return message, 201


class MessageView(ChatView):
    @transaction.atomic
    def delete(self, request, pk, message_id):
        conversation = self.conversation(pk)
        message = current_messages(conversation=conversation).filter(pk=min(message_id, 2**63 - 1)).first()
        if not message:
            raise NotFound()
        if message.author_id != request.user.pk and not self.can_moderate(conversation):
            raise PermissionDenied()
        if not message.deleted:
            conversation.revision += 1
            conversation.save(update_fields=["revision"])
            message.text, message.deleted, message.revision = "", True, conversation.revision
            message.save(update_fields=["text", "deleted", "revision"])
        return Response(status=204)

    def can_moderate(self, conversation):
        return conversation.kind == "team" and Membership.objects.filter(
            team=conversation.team_id, user=self.request.user, role__in=MANAGERS).exists()


class ReadView(ChatView):
    @transaction.atomic
    def post(self, request, pk):
        conversation = self.conversation(pk)
        data = request.data if isinstance(request.data, dict) else {}
        last_read = Cursor.run_validation(data.get("last_read"))
        if not Message.objects.filter(conversation=conversation, pk=last_read).exists():
            raise ValidationError("Unknown message.")
        move_marker(conversation, request.user, last_read)
        return Response(status=204)
