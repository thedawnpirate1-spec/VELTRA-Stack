"""Resolve a board from the authenticated identity, never from a client-supplied key."""


from contextlib import contextmanager
from uuid import UUID

from django.db import connection, transaction
from rest_framework.permissions import SAFE_METHODS

from .models import Board, Contact, Membership, Project, Task


def personal_key(user):
    return f"user:{user.pk}"


def current_workspace(request, *, manage=False):
    selected = request.headers.get("X-Join-Team")
    if selected is not None:
        if not request.user.is_authenticated:
            return None
        try:
            team_id = UUID(selected)
        except ValueError:
            return None
        membership = Membership.objects.select_related("team").filter(team_id=team_id, user=request.user).first()
        if not membership or (request.method not in SAFE_METHODS and membership.role == "viewer"):
            return None
        if manage and request.method not in SAFE_METHODS and membership.role not in ("owner", "admin"):
            return None
        return membership.team.workspace
    if request.user.is_authenticated:
        return personal_key(request.user)
    if request.session.get("workspace") == "demo":
        return "demo"
    return None


@contextmanager
def read_snapshot():
    """Keep access checks and all reads of one answer consistent without reserving a SQLite write."""
    if connection.vendor != "sqlite" or connection.in_atomic_block:
        with transaction.atomic():
            yield
        return

    # Django reads this connection-local option when entering atomic(). Never
    # change DATABASES or relax IMMEDIATE for mark-read and other writes.
    previous = connection.transaction_mode
    connection.transaction_mode = "DEFERRED"
    try:
        with transaction.atomic():
            yield
    finally:
        connection.transaction_mode = previous


def board_key(board_id):
    return f"board:{board_id}"


def current_board(request):
    workspace = current_workspace(request)
    selected = request.headers.get("X-Join-Board")
    if selected is None:
        return workspace
    if not workspace:
        return None
    try:
        board_id = UUID(selected)
    except ValueError:
        return None
    if open_boards(workspace).filter(pk=board_id).exists():
        return board_key(board_id)
    return None


def open_boards(workspace):
    """Boards of active projects. The main board of the workspace is not a row of its own."""
    return Board.objects.filter(project__workspace=workspace, project__archived=False,
                                archived=False).select_related("project")


def open_places(user):
    """Open boards of all teams of the user: {membership: {workspace key: board or None for the main board}}."""
    members = {member.team.workspace: member for member in
               Membership.objects.filter(user=user).select_related("team")}
    places = {member: {key: None} for key, member in members.items()}
    boards = Board.objects.filter(project__workspace__in=list(members), project__archived=False, archived=False)
    for board in boards.select_related("project"):
        places[members[board.project.workspace]][board_key(board.pk)] = board
    return places


def delete_workspace(workspace):
    """Include archived projects and boards in the caller's deletion transaction."""
    ids = Board.objects.filter(project__workspace=workspace).values_list("pk", flat=True)
    keys = [workspace, *(board_key(pk) for pk in ids)]
    Task.objects.filter(workspace__in=keys).delete()
    Contact.objects.filter(workspace__in=keys).delete()
    Project.objects.filter(workspace=workspace).delete()
