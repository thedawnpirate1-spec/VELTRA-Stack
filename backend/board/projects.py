from django.db import transaction
from django.shortcuts import get_object_or_404
from rest_framework import serializers
from rest_framework.exceptions import PermissionDenied
from rest_framework.permissions import SAFE_METHODS, IsAuthenticatedOrReadOnly
from rest_framework.response import Response
from rest_framework.views import APIView

from .models import Board, Event, Project
from .news import record_event
from .workspaces import current_workspace


class Details(serializers.Serializer):
    name = serializers.CharField(max_length=80)
    archived = serializers.BooleanField(required=False)


class ProjectDetails(Details):
    due_date = serializers.DateField(required=False, allow_null=True)


def describe(row):
    return {"id": str(row.pk), "name": row.name, "archived": row.archived}


def describe_project(project):
    return {**describe(project), "due_date": project.due_date}


def catalog_key(request):
    workspace = current_workspace(request, manage=True)
    if not workspace or (workspace == "demo" and request.method not in SAFE_METHODS):
        raise PermissionDenied()
    return workspace


class ProjectsView(APIView):
    permission_classes = [IsAuthenticatedOrReadOnly]

    def get(self, request):
        projects = Project.objects.filter(workspace=catalog_key(request)).prefetch_related("boards")
        return Response([
            {**describe_project(project), "boards": [describe(board) for board in project.boards.all()]}
            for project in projects
        ], headers={"Cache-Control": "no-store"})

    @transaction.atomic
    def post(self, request, project_id=None):
        return self.save(request, project_id, None)

    @transaction.atomic
    def patch(self, request, project_id, board_id=None):
        return self.save(request, project_id, board_id)

    def save(self, request, project_id, board_id):
        workspace = catalog_key(request)
        projects = Project.objects.filter(workspace=workspace)
        change = request.method == "PATCH"
        is_board = bool(board_id or (project_id and not change))
        form = (Details if is_board else ProjectDetails)(data=request.data, partial=change)
        form.is_valid(raise_exception=True)
        values = form.validated_data
        if not values:
            raise serializers.ValidationError("Provide a name, a deadline or an archive state.")
        if is_board:
            parent = get_object_or_404(projects, pk=project_id)
            if parent.archived:
                return Response({"detail": "Restore the project first."}, status=409)
            rows = parent.boards.all()
            row = get_object_or_404(rows, pk=board_id) if change else Board(project=parent)
        else:
            rows = projects
            row = get_object_or_404(rows, pk=project_id) if change else Project(workspace=workspace)
        if "name" in values:
            name = values["name"]
            if any(other.casefold() == name.casefold()
                   for other in rows.exclude(pk=row.pk).values_list("name", flat=True)):
                return Response({"detail": "That name is already in use. Check archived items too."}, status=400)
            row.name = name
        if "due_date" in values:
            row.due_date = values["due_date"]
        row.archived = values.get("archived", row.archived)
        row.save()
        if not change and not is_board:
            record_event(request, Event.Kind.PROJECT_CREATED, project=row)
        return Response(describe(row) if is_board else describe_project(row), status=200 if change else 201)
