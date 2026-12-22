from django.contrib.auth.models import User
from django.test import TestCase

from .models import Board, Membership, Project, Task, TaskActivity, Team
from .workspaces import board_key


class Overview(TestCase):
    url = "/api/join/overview/"

    def setUp(self):
        self.user = User.objects.create_user("owner")
        self.team = Team.objects.create(name="Studio")
        self.member = Membership.objects.create(team=self.team, user=self.user, role="owner")
        self.scope = {"HTTP_X_JOIN_TEAM": str(self.team.pk)}
        self.project = Project.objects.create(workspace=self.team.workspace, name="Website")
        self.board = Board.objects.create(project=self.project, name="Relaunch")
        self.client.force_login(self.user)

    def add(self, title, workspace=None, status="todo", **values):
        return Task.objects.create(title=title, workspace=workspace or board_key(self.board.pk), status=status,
                                   **{"priority": "medium", **values})

    def read(self, path="", status=200, **scope):
        response = self.client.get(self.url + path, **(scope or self.scope))
        self.assertEqual(response.status_code, status, response.content)
        return response.json()

    def test_collects_open_boards_of_the_selected_workspace_only(self):
        self.add("Main", self.team.workspace, due_date="2030-01-02")
        self.add("Board", due_date="2030-01-01", due_time="12:00")
        self.add("Private", f"user:{self.user.pk}")
        other = Board.objects.create(project=self.project, name="Old", archived=True)
        self.add("Archived board", board_key(other.pk))
        gone = Project.objects.create(workspace=self.team.workspace, name="Gone", archived=True)
        self.add("Archived project", board_key(Board.objects.create(project=gone, name="Any").pk))
        rows = self.read()["tasks"]
        self.assertEqual([row["title"] for row in rows], ["Board", "Main"])
        self.assertEqual((rows[0]["board"], rows[0]["project_name"], rows[0]["board_name"]),
                         (str(self.board.pk), "Website", "Relaunch"))
        self.assertIsNone(rows[1]["board"])
        self.assertEqual([row["title"] for row in self.read(HTTP_X_JOIN_BOARD="ignored")["tasks"]], ["Private"])

    def test_figures_cover_more_than_the_excerpt(self):
        for number in range(52):
            self.add(str(number), priority="urgent", due_date="2030-02-01")
        self.add("Soon", due_date="2030-01-01", due_time="09:00")
        self.add("Without date")
        for number in range(7):
            self.add(f"Done {number}", status="done", due_date="2029-01-01")
        old = Task.objects.get(title="Done 0")
        TaskActivity.objects.create(task=old, from_status="todo", status="done", position=0)
        newer = Task.objects.get(title="Done 1")
        TaskActivity.objects.create(task=newer, from_status="done", status="done", position=1)
        data = self.read()
        self.assertEqual(data["figures"], {
            "counts": {"todo": 54, "in_progress": 0, "await_feedback": 0, "done": 7},
            "urgent": 52, "next_deadline": "2030-01-01"})
        self.assertEqual(len(data["tasks"]), 55)
        self.assertEqual(data["tasks"][0]["title"], "Soon")
        self.assertEqual([row["title"] for row in data["tasks"][50:]],
                         ["Done 0", "Done 6", "Done 5", "Done 4", "Done 3"])

    def test_today_takes_the_day_from_the_browser(self):
        self.add("Late", due_date="2030-01-01")
        self.add("Any time", due_date="2030-01-02")
        self.add("Morning", due_date="2030-01-02", due_time="08:00")
        self.add("Tomorrow", due_date="2030-01-03")
        self.add("Finished", due_date="2030-01-01", status="done")
        data = self.read("today/?day=2030-01-02")
        self.assertEqual([row["title"] for row in data["tasks"]], ["Late", "Morning", "Any time"])
        self.assertEqual(data["total"], 3)
        self.read("today/", 400)
        self.read("today/?day=today", 400)

    def test_access(self):
        self.member.role = "viewer"
        self.member.save()
        self.read()
        self.client.force_login(User.objects.create_user("outsider"))
        self.read(status=403)
        self.client.logout()
        self.read(status=403)
        self.read("today/?day=2030-01-02", 403)
