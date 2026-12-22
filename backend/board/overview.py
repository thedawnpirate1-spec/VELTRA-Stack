"""Tasks of every open board in the selected workspace."""
from django.db.models import Count, F, Max, Q
from rest_framework import serializers
from rest_framework.exceptions import PermissionDenied
from rest_framework.response import Response
from rest_framework.views import APIView

from .api import TaskSerializer
from .models import Task
from .workspaces import board_key, current_workspace, open_boards, read_snapshot

OPEN_LIMIT = 50
DONE_LIMIT = 5
TODAY_LIMIT = 200
MAIN_BOARD = {"board": None, "project_name": None, "board_name": None}
STATUSES = [value for value, _ in Task._meta.get_field("status").choices]
UNFINISHED = [value for value in STATUSES if value != "done"]


def by_due(tasks):
    return tasks.order_by(F("due_date").asc(nulls_last=True), F("due_time").asc(nulls_last=True), "created_at")


def last_finished(tasks):
    """Tasks without history, such as those of guests, come after all others."""
    finished = Q(activity__status="done") & (
        Q(activity__from_status__isnull=True) | Q(activity__from_status__in=UNFINISHED))
    return tasks.annotate(finished=Max("activity__id", filter=finished)).order_by(
        F("finished").desc(nulls_last=True), "-created_at")


class WorkspaceTasksView(APIView):
    """Guests and viewers may read. Changes go through the board that owns the task."""

    def get(self, request):
        with read_snapshot():
            self.workspace = current_workspace(request)
            if not self.workspace:
                raise PermissionDenied()
            self.places = {self.workspace: MAIN_BOARD, **{
                board_key(board.pk): {"board": str(board.pk), "project_name": board.project.name,
                                      "board_name": board.name}
                for board in open_boards(self.workspace)
            }}
            content = self.collect(Task.objects.filter(workspace__in=self.places))
        return Response(content, headers={"Cache-Control": "no-store"})

    def describe(self, tasks):
        rows = list(tasks.prefetch_related("contacts"))
        data = TaskSerializer(rows, many=True, context={"view": self}).data
        return [{**values, **self.places[row.workspace]} for row, values in zip(rows, data)]


class OverviewView(WorkspaceTasksView):
    def collect(self, tasks):
        unfinished = tasks.exclude(status="done")
        counts = dict(tasks.values_list("status").annotate(Count("pk")))
        return {
            "figures": {
                "counts": {status: counts.get(status, 0) for status in STATUSES},
                "urgent": unfinished.filter(priority="urgent").count(),
                "next_deadline": by_due(unfinished).values_list("due_date", flat=True).first(),
            },
            "tasks": self.describe(by_due(unfinished)[:OPEN_LIMIT])
            + self.describe(last_finished(tasks.filter(status="done"))[:DONE_LIMIT]),
        }


class TodayView(WorkspaceTasksView):
    """The browser names the day, because the server does not know the time zone of the reader."""

    def collect(self, tasks):
        day = serializers.DateField().run_validation(self.request.query_params.get("day", ""))
        due = tasks.exclude(status="done").filter(due_date__lte=day)
        return {"tasks": self.describe(by_due(due)[:TODAY_LIMIT]), "total": due.count()}
