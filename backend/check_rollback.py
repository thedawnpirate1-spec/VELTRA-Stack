"""Prove that an older release still works on the database of this one.

Usage: python check_rollback.py <folder of the older release>

The folder contains the older `board` package. Everything runs on a disposable SQLite file.
"""
import os
import subprocess
import sys
from pathlib import Path
from tempfile import TemporaryDirectory
from uuid import UUID

CURRENT = Path(__file__).resolve().parent
HEADERS = {"content_type": "application/json"}


def run(stage, backend, database):
    """Each stage needs its own process, because both releases use the package name `board`."""
    env = {**os.environ, "JOIN_LOCAL": "1", "JOIN_CHAT": "1", "JOIN_DATABASE": str(database), "PYTHONPATH": str(backend),
           "PYTHONIOENCODING": "utf-8", "DJANGO_SETTINGS_MODULE": "board.settings"}
    subprocess.run([sys.executable, __file__, "--stage", stage], env=env, cwd=backend, check=True)


def expect(response, *statuses):
    if response.status_code not in statuses:
        raise AssertionError(f"{response.request['REQUEST_METHOD']} {response.request['PATH_INFO']}: "
                             f"{response.status_code} {response.content[:300]!r}")
    return response.json() if response.content else None


def signed_in(name):
    from django.contrib.auth.models import User
    from django.test import Client

    email = f"{name}@example.com"
    user = User.objects.filter(username=email).first() or User.objects.create_user(
        email, email=email, first_name=name.title(), password="rollback-check-1")
    client = Client()
    client.force_login(user)
    return client


def use_every_table():
    """Fill the new schema through the current API, so old deletions meet real rows."""
    from django.core.management import call_command

    from board.models import Conversation, Event, Membership, Message, NewsMarker, ReadMarker

    call_command("migrate", verbosity=0)
    owner, member, team, _ = work_in_team("current")
    news = expect(member.get("/api/join/news/"), 200)
    expect(member.post("/api/join/news/seen/", {
        "last_event": news["last_event"], "last_notification": news["last_notification"]}, **HEADERS), 204)
    partner = Membership.objects.get(user__username="current-owner@example.com").pk
    expect(member.post("/api/join/chats/direct/", {"team": team, "membership": partner}, **HEADERS), 201)
    for number, chat in enumerate(expect(owner.get("/api/join/chats/"), 200)["conversations"]):
        for client in (owner, member):
            expect(client.post(f"/api/join/chats/{chat['id']}/messages/", {
                "text": "Hi", "request_id": str(UUID(int=number))}, **HEADERS), 201)
    for model in (Conversation, Message, ReadMarker, Event, NewsMarker):
        if not model.objects.exists():
            raise AssertionError(f"No {model.__name__} to test the older release with")


def work_in_team(label):
    """Create a team with two members, a project, a board, tasks and a comment."""
    from django.contrib.auth.models import User
    from board.models import Membership

    owner, member = signed_in(f"{label}-owner"), signed_in(f"{label}-member")
    team = expect(owner.post("/api/join/teams/", {"name": label}, **HEADERS), 201)["id"]
    Membership.objects.create(team_id=team, user=User.objects.get(username=f"{label}-member@example.com"))
    scope = {**HEADERS, "HTTP_X_JOIN_TEAM": team}
    project = expect(owner.post("/api/join/projects/", {"name": label}, **scope), 201)["id"]
    board = expect(owner.post(f"/api/join/projects/{project}/boards/", {"name": label}, **scope), 201)["id"]
    for place in (scope, {**scope, "HTTP_X_JOIN_BOARD": board}):
        for client in (owner, member):
            task = expect(client.post("/api/join/tasks/", {
                "title": label, "priority": "low", "due_date": "2030-01-15"}, **place), 201)
            expect(client.patch(f"/api/join/tasks/{task['id']}/", {
                "version": task["version"], "status": "done"}, **place), 200)
            expect(client.post(f"/api/join/tasks/{task['id']}/comments/", {"text": label}, **place), 201)
    return owner, member, team, scope


def delete_account(client):
    expect(client.post("/api/join/auth/delete/", {
        "password": "rollback-check-1", "confirmation": "DELETE"}, **HEADERS), 204)


def leave(client, team, **extra):
    roster = next(row for row in expect(client.get("/api/join/teams/"), 200) if row["id"] == team)["roster"]
    expect(client.post(f"/api/join/teams/{team}/leave/", {"roster": roster, **extra}, **HEADERS), 204)


def use_the_old_release():
    """Create new rows and delete those of both releases."""
    from django.db import connection
    from django.test import Client
    from board.models import Team

    guest = Client()
    expect(guest.post("/api/join/auth/guest/", {}, **HEADERS), 200)
    expect(guest.get("/api/join/tasks/"), 200)
    _, member, team, scope = work_in_team("older")
    current = str(Team.objects.get(name="current").pk)
    for label, team_id in (("current", current), ("older", team)):
        owner, member = signed_in(f"{label}-owner"), signed_in(f"{label}-member")
        place = {**HEADERS, "HTTP_X_JOIN_TEAM": team_id}
        for task in expect(owner.get("/api/join/tasks/", **place), 200)[:1]:
            expect(owner.delete(f"/api/join/tasks/{task['id']}/?version={task['version']}", **place), 204)
        delete_account(member)
        leave(owner, team_id, confirmation="DELETE")
        delete_account(owner)
    connection.check_constraints()
    if Team.objects.exists():
        raise AssertionError("The older release left a team behind")
    with connection.cursor() as cursor:
        for table in ("conversation", "message", "readmarker", "event", "newsmarker"):
            if cursor.execute(f"SELECT COUNT(*) FROM board_{table}").fetchone()[0]:
                raise AssertionError(f"The older release left rows in board_{table} behind")


STAGES = {"current": use_every_table, "older": use_the_old_release}


def main():
    if sys.argv[1] == "--stage":
        import django
        django.setup()
        from django.test.utils import setup_test_environment
        setup_test_environment()
        STAGES[sys.argv[2]]()
        return
    older = Path(sys.argv[1]).resolve()
    if not (older / "board/models.py").is_file():
        raise SystemExit(f"No older release in {older}")
    with TemporaryDirectory() as folder:
        database = Path(folder) / "rollback.sqlite3"
        run("current", CURRENT, database)
        run("older", older, database)
    print("The older release reads, writes and deletes on the upgraded database.")


if __name__ == "__main__":
    main()
