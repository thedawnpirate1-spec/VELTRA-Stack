from django.contrib.auth.models import User
from django.test import TestCase

from .models import Task


class DueDates(TestCase):
    def setUp(self):
        self.client.force_login(User.objects.create_user("writer"))

    def save(self, status, task=None, **data):
        """Create a task, or change `task` when given."""
        path, method = "/api/join/tasks/", self.client.post
        if task:
            path, method = f"{path}{task['id']}/", self.client.patch
            data["version"] = task["version"]
        response = method(path, data, content_type="application/json")
        self.assertEqual(response.status_code, status, response.content)
        return response.json()

    def test_time_needs_a_date_and_leaves_with_it(self):
        plain = {"title": "Call", "priority": "low"}
        self.save(400, **plain, due_time="09:30")
        self.save(400, **plain, due_date="2030-01-15", due_time="25:00")
        task = self.save(201, **plain, due_date="2030-01-15", due_time="09:30")
        self.assertEqual(task["due_time"], "09:30")
        task = self.save(200, task, due_date="2030-01-16")
        self.assertEqual(task["due_time"], "09:30")
        self.save(400, task, due_date=None, due_time="10:00")
        task = self.save(200, task, due_date=None)
        self.assertIsNone(task["due_time"])
        self.save(400, task, due_time="10:00")

    def test_time_left_behind_by_the_previous_release_never_returns(self):
        task = self.save(201, title="Call", priority="low", due_date="2030-01-15", due_time="09:30")
        Task.objects.update(due_date=None)
        self.assertIsNone(self.client.get("/api/join/tasks/").json()[0]["due_time"])
        self.assertIsNone(self.save(200, task, due_date="2030-01-20")["due_time"])


class Deadlines(TestCase):
    url = "/api/join/projects/"

    def test_projects_have_deadlines_but_boards_do_not(self):
        self.client.force_login(User.objects.create_user("owner"))
        json = {"content_type": "application/json"}
        project = self.client.post(self.url, {"name": "Web", "due_date": "2030-01-15"}, **json).json()
        self.assertEqual(project["due_date"], "2030-01-15")
        path = f"{self.url}{project['id']}/"
        board = self.client.post(path + "boards/", {"name": "Launch", "due_date": "2030-01-15"}, **json).json()
        self.assertNotIn("due_date", board)
        self.assertEqual(self.client.patch(path, {"due_date": "soon"}, **json).status_code, 400)
        self.assertEqual(self.client.patch(path, {"name": "Site"}, **json).json()["due_date"], "2030-01-15")
        self.assertIsNone(self.client.patch(path, {"due_date": None}, **json).json()["due_date"])
        self.assertIsNone(self.client.get(self.url).json()[0]["due_date"])
