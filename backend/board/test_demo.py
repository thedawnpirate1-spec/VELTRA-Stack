from datetime import timedelta
from unittest.mock import patch

from django.contrib.auth.models import AnonymousUser
from django.test import TestCase
from django.utils import timezone
from rest_framework.exceptions import PermissionDenied
from rest_framework.test import APIRequestFactory

from .models import Board, Contact, Project, Subtask, Task
from .projects import catalog_key


class DemoResetTests(TestCase):
    def setUp(self):
        self.start = timezone.now()
        self.guest()
        self.marker = Task.objects.create(workspace="demo", title="Guest change", priority="low")
        self.member = Task.objects.create(workspace="members", title="Keep", priority="low")
        self.person = Contact.objects.create(workspace="members", first_name="Pat", email="pat@example.com")
        self.member.contacts.add(self.person)
        self.sub = Subtask.objects.create(workspace="members", title="Keep too", task=self.member)

    def guest(self, **elapsed):
        with patch("board.demo.timezone.now", return_value=self.start + timedelta(**elapsed)):
            self.assertEqual(self.client.post("/api/join/auth/guest/").status_code, 200)

    def board_tasks(self, board):
        return self.client.get("/api/join/tasks/", HTTP_X_JOIN_BOARD=board).json()

    def test_only_guest_login_after_24_hours_resets(self):
        self.guest(hours=23, minutes=59, seconds=59)
        with patch("board.demo.timezone.now", return_value=self.start + timedelta(hours=24)):
            self.client.get("/api/join/auth/session/")
            self.client.get("/api/join/tasks/")
        self.assertTrue(Task.objects.filter(pk=self.marker.pk).exists())
        self.guest(hours=24)
        self.assertFalse(Task.objects.filter(pk=self.marker.pk).exists())
        projects = self.client.get("/api/join/projects/").json()
        self.assertEqual([project["name"] for project in projects], ["Marketing", "Mobile App", "Website"])
        today = timezone.localdate(self.start + timedelta(hours=24)).isoformat()
        self.assertTrue(all(project["due_date"] > today for project in projects))
        self.assertFalse(Task.objects.filter(workspace="demo").exists())
        tasks = [task for project in projects for task in self.board_tasks(project["boards"][0]["id"])]
        self.assertEqual(len(tasks), 14)
        self.assertEqual({task["status"] for task in tasks}, {"todo", "in_progress", "await_feedback", "done"})
        self.assertGreaterEqual(sum(task["due_date"] == today for task in tasks), 3)
        self.assertTrue(all(task["contact_ids"] for task in tasks))
        self.assertFalse(Contact.objects.exclude(email__endswith="@example.com").exists())
        self.assertEqual(self.member.contacts.get(), self.person)
        self.assertEqual(self.member.subtask_set.get(), self.sub)
        self.guest(hours=24, seconds=1)
        self.assertEqual(self.client.get("/api/join/projects/").json(), projects)

    def test_guests_change_tasks_but_not_projects(self):
        project = self.client.get("/api/join/projects/").json()[0]
        board = project["boards"][0]["id"]
        json = {"content_type": "application/json"}
        task = self.board_tasks(board)[0]
        changed = self.client.patch(f"/api/join/tasks/{task['id']}/", {"status": "done", "version": task["version"]},
                                    HTTP_X_JOIN_BOARD=board, **json)
        self.assertEqual(changed.status_code, 200)
        path = f"/api/join/projects/{project['id']}/"
        for response in (
            self.client.post("/api/join/projects/", {"name": "New"}, **json),
            self.client.patch(path, {"archived": True}, **json),
            self.client.post(path + "boards/", {"name": "New"}, **json),
            self.client.patch(f"{path}boards/{board}/", {"archived": True}, **json),
        ):
            self.assertEqual(response.status_code, 403)
        foreign = Board.objects.create(project=Project.objects.create(workspace="user:1", name="P"), name="B")
        self.assertEqual(self.client.get("/api/join/tasks/", HTTP_X_JOIN_BOARD=str(foreign.pk)).status_code, 403)

    def test_writing_projects_is_blocked_even_without_the_permission_class(self):
        request = APIRequestFactory().post("/")
        request.user, request.session = AnonymousUser(), {"workspace": "demo"}
        with self.assertRaises(PermissionDenied):
            catalog_key(request)
        request.method = "GET"
        self.assertEqual(catalog_key(request), "demo")

    def test_failure_rolls_back_and_next_login_retries(self):
        with patch("board.demo.seed_demo", side_effect=RuntimeError("test rollback")):
            with self.assertRaises(RuntimeError):
                self.guest(hours=30)
        self.assertTrue(Task.objects.filter(pk=self.marker.pk).exists())
        self.guest(hours=30, seconds=1)
        self.assertFalse(Task.objects.filter(pk=self.marker.pk).exists())
