from datetime import timedelta
from unittest.mock import patch

from django.contrib.auth.models import User
from django.db import connection
from django.test import Client, TestCase
from django.utils import timezone

from .models import Event, Membership, NewsMarker, Notification, Team
from .retention import purge_expired

JSON = {"content_type": "application/json"}


class News(TestCase):
    url = "/api/join/news/"

    def setUp(self):
        self.team = Team.objects.create(name="Studio")
        self.writer, self.scope = self.join("ada", "owner"), {"HTTP_X_JOIN_TEAM": str(self.team.pk), **JSON}
        self.reader = self.join("ben", "viewer")
        self.member = Membership.objects.get(user__username="ben")

    def join(self, name, role="member"):
        user = User.objects.create_user(name, first_name=name.title())
        Membership.objects.create(team=self.team, user=user, role=role)
        return self.signed_in(user)

    def signed_in(self, user):
        client = Client()
        client.force_login(user)
        return client

    def write(self, path, data, method="post", status=201, **scope):
        response = getattr(self.writer, method)(f"/api/join/{path}", data, **{**self.scope, **scope})
        self.assertEqual(response.status_code, status, response.content)
        return response.json() if response.content else None

    def add_task(self, **scope):
        return self.write("tasks/", {"title": "Plan", "priority": "low"}, **scope)

    def read(self, client=None, **query):
        response = (client or self.reader).get(self.url, query)
        self.assertEqual(response.status_code, 200, response.content)
        return response.json()

    def unread(self, client=None):
        return (client or self.reader).get("/api/join/updates/").json()["news"]

    def see(self, page, client=None):
        data = {key: page[key] for key in ("last_event", "last_notification")}
        self.assertEqual((client or self.reader).post(self.url + "seen/", data, **JSON).status_code, 204)

    def test_changes_of_the_team_become_news(self):
        project = self.write("projects/", {"name": "Website"})
        board = self.write(f"projects/{project['id']}/boards/", {"name": "Relaunch"})
        place = {"HTTP_X_JOIN_BOARD": board["id"]}
        task = self.add_task(**place)
        path = f"tasks/{task['id']}/"
        self.write(path, {"position": 4, "version": 1}, "patch", 200, **place)
        self.write("tasks/positions/", [{"id": task["id"], "version": 2, "status": "done", "position": 0}],
                   status=204, **place)
        self.write(path + "comments/", {"text": "Secret words"}, **place)
        rows = self.read()["results"]
        self.assertEqual([row["kind"] for row in rows], ["commented", "task_moved", "task_created", "project_created"])
        self.assertEqual(rows[1]["status"], "done")
        self.assertEqual({(row["project_name"], row["actor"], row["unread"]) for row in rows},
                         {("Website", "Ada", True)})
        self.assertEqual([row["board"] for row in rows], [board["id"]] * 3 + [None])
        self.assertEqual([row["project"] for row in rows], [None] * 3 + [project["id"]])
        self.assertEqual([row["title"] for row in rows], ["Plan"] * 3 + ["Website"])
        self.assertNotIn("Secret", str(rows))
        self.assertEqual((self.unread(), self.unread(self.writer)), (4, 0))
        for path in (f"projects/{project['id']}/boards/{board['id']}/", f"projects/{project['id']}/"):
            self.write(path, {"archived": True}, "patch", 200)
            left = self.read()["results"]
            self.assertEqual([row["kind"] for row in left], ["project_created"] if "boards" in path else [])
            self.assertEqual(self.unread(), len(left))
            self.write(path, {"archived": False}, "patch", 200)

    def test_private_changes_and_repeated_comments_are_no_news(self):
        self.writer.post("/api/join/tasks/", {"title": "Diary", "priority": "low"}, **JSON)
        task = self.add_task()
        comment = {"text": "Hi", "request_id": "11111111-1111-4111-8111-111111111111"}
        self.write(f"tasks/{task['id']}/comments/", comment)
        self.write(f"tasks/{task['id']}/comments/", comment, status=200)
        self.assertEqual([row["kind"] for row in self.read()["results"]], ["commented", "task_created"])

    def test_a_mention_counts_once_and_is_read_on_its_own(self):
        path = f"tasks/{self.add_task()['id']}/comments/"
        self.see(self.read())
        self.write(path, {"text": "Look", "mention_ids": [self.member.pk]})
        self.assertEqual(self.reader.get("/api/join/updates/").json(), {"news": 1, "mentions": 1, "chats": {}})
        page = self.read()
        row = page["results"][0]
        self.assertEqual((row["kind"], row["unread"]), ("mentioned", True))
        self.assertEqual(self.read(self.join("cem"))["results"][0]["kind"], "commented")
        self.reader.post(f"/api/join/notifications/{row['notification']}/read/")
        self.assertFalse(self.read()["results"][0]["unread"])
        self.assertEqual(self.unread(), 0)
        self.write(path, {"text": "Later", "mention_ids": [self.member.pk]})
        self.see(page)
        self.assertEqual(self.unread(), 1)
        self.see(self.read())
        self.assertEqual(self.unread(), 0)
        self.assertFalse(Notification.objects.filter(read=False).exists())

    def test_reading_position_only_moves_forward_and_never_into_the_future(self):
        self.add_task()
        first = self.read()
        self.add_task()
        self.see({"last_event": 2**62, "last_notification": 0})
        self.see(first)
        self.assertEqual(self.unread(), 0)
        self.add_task()
        self.assertEqual(self.unread(), 1)
        self.assertEqual(self.reader.post(self.url + "seen/", {"last_event": -1}, **JSON).status_code, 400)

    def test_pages_do_not_overlap(self):
        for _ in range(21):
            self.add_task()
        page = self.read()
        self.assertEqual(len(page["results"]), 20)
        rest = self.read(before=page["next_before"])
        self.assertEqual((len(rest["results"]), rest["next_before"], rest["last_event"]), (1, None, page["last_event"]))
        self.assertEqual(self.reader.get(self.url, {"before": "x"}).status_code, 400)

    def test_access_ends_with_the_membership(self):
        self.add_task()
        self.member.delete()
        self.assertEqual((self.read()["results"], self.unread()), ([], 0))
        guest = Client()
        guest.post("/api/join/auth/guest/")
        for path in ("news/", "updates/"):
            self.assertEqual(guest.get("/api/join/" + path).status_code, 403)
        self.assertEqual(guest.post(self.url + "seen/", {}, **JSON).status_code, 403)

    def test_deleted_people_tasks_and_teams(self):
        self.add_task()
        task = self.add_task()
        self.write(f"tasks/{task['id']}/?version=1", {}, "delete", 204)
        User.objects.get(username="ada").delete()
        rows = self.read()["results"]
        self.assertEqual([(row["actor"], row["unread"]) for row in rows], [("Deleted user", True)])
        self.see(self.read())
        User.objects.get(username="ben").delete()
        self.assertFalse(NewsMarker.objects.exists())
        self.team.delete()
        self.assertFalse(Event.objects.exists())
        connection.check_constraints()

    def test_old_news_disappear_and_are_deleted_in_batches(self):
        self.add_task()
        self.see(self.read())
        seen = NewsMarker.objects.get().last_seen
        Event.objects.update(created_at=timezone.now() - timedelta(days=91))
        self.assertEqual(self.read()["results"], [])
        old = Event.objects.get()
        Event.objects.bulk_create([Event(team=self.team, kind=old.kind, task=old.task) for _ in range(501)])
        Event.objects.update(created_at=timezone.now() - timedelta(days=91))
        purge_expired()
        self.assertEqual(Event.objects.count(), 2)
        self.assertEqual(NewsMarker.objects.get().last_seen, seen)

    def test_failed_cleanup_does_not_stop_the_counters(self):
        with patch("board.retention.cache.add", return_value=True), \
                patch("board.retention.purge_expired", side_effect=RuntimeError("test")), \
                self.assertLogs("board.retention", "ERROR"):
            self.assertEqual(self.unread(), 0)
