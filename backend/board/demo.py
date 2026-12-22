"""Sample projects for guests. All guests share them until the first login after 24 hours."""
from datetime import time, timedelta

from django.db import transaction
from django.utils import timezone

from .models import Board, Contact, DemoWindow, Project, Subtask, Task
from .workspaces import board_key, delete_workspace

PEOPLE = [("Mia", "Keller"), ("Jonas", "Weber"), ("Nora", "Stein"),
          ("Lina", "Koch"), ("Alex", "Wolf"), ("Sam", "Berger")]

# Project, board, days until the deadline, then its tasks:
# title, status, days until due, time, priority, category, assigned people, subtasks with their state
PROJECTS = [
    ("Mobile App", "Version 2.0", 1, [
        ("Farben mit Jonas abstimmen", "in_progress", 0, time(11), "medium", "user_story", "Jonas Mia", {}),
        ("Push-Nachrichten testen", "todo", 1, time(10), "urgent", "technical_task", "Jonas Alex",
         {"Auf Android prüfen": True, "Auf dem iPhone prüfen": False}),
        ("Texte für den Store schreiben", "await_feedback", 1, None, "medium", "user_story", "Nora", {}),
        ("Sprint vorbereiten", "done", -1, time(8, 30), "low", "user_story", "Mia Sam", {}),
        ("App-Icons austauschen", "done", -1, None, "medium", "technical_task", "Jonas", {}),
    ]),
    ("Website", "Relaunch", 3, [
        ("Mobile Navigation prüfen", "todo", 0, time(9, 30), "urgent", "technical_task", "Mia Alex",
         {"Menü mit der Tastatur bedienen": True, "Auf dem Tablet ansehen": False, "Ladezeit messen": False}),
        ("Feedback zur Startseite geben", "await_feedback", 0, time(16, 30), "medium", "user_story", "Nora Lina", {}),
        ("Bilder für die Teamseite auswählen", "in_progress", 2, None, "low", "user_story", "Lina", {}),
        ("Kontaktformular testen", "todo", 3, time(12), "medium", "technical_task", "Alex", {}),
        ("Schriften lokal einbinden", "done", -2, None, "medium", "technical_task", "Mia", {}),
    ]),
    ("Marketing", "Kampagne", 6, [
        ("Newsletter finalisieren", "in_progress", 0, time(14), "medium", "user_story", "Nora Sam",
         {"Betreff festlegen": True, "Links prüfen": False}),
        ("Bilder für die Kampagne auswählen", "await_feedback", 4, None, "low", "user_story", "Lina Mia", {}),
        ("Beiträge für die Woche planen", "todo", 5, None, "medium", "user_story", "Sam", {}),
        ("Zielgruppe festhalten", "done", -3, None, "low", "user_story", "Nora", {}),
    ]),
]


def seed_demo():
    today = timezone.localdate()
    for name, board_name, deadline, tasks in PROJECTS:
        project = Project.objects.create(workspace="demo", name=name, due_date=today + timedelta(days=deadline))
        workspace = board_key(Board.objects.create(project=project, name=board_name).pk)
        people = {
            first: Contact.objects.create(workspace=workspace, first_name=first, last_name=last, color_index=index,
                                          email=f"{first}.{last}@example.com".lower())
            for index, (first, last) in enumerate(PEOPLE)
        }
        for position, (title, status, days, at, priority, category, assigned, subtasks) in enumerate(tasks):
            task = Task.objects.create(
                workspace=workspace, title=title, status=status, priority=priority, category=category,
                due_date=today + timedelta(days=days), due_time=at, position=position,
            )
            task.contacts.set([people[first] for first in assigned.split()])
            Subtask.objects.bulk_create([
                Subtask(workspace=workspace, task=task, title=step, done=done) for step, done in subtasks.items()
            ])


@transaction.atomic
def refresh_guest_board():
    # SQLite BEGIN IMMEDIATE serializes simultaneous logins before reading the clock.
    now = timezone.now()
    window, created = DemoWindow.objects.select_for_update().get_or_create(
        workspace="demo", defaults={"started_at": now},
    )
    if not created and now - window.started_at < timedelta(hours=24):
        return False

    delete_workspace("demo")
    seed_demo()
    window.started_at = now
    window.save(update_fields=["started_at"])
    return True
