from datetime import timedelta
from importlib import import_module
from uuid import uuid4

from django.apps import apps
from django.contrib.auth.models import User
from django.db import IntegrityError, connection, transaction
from django.test import Client, TestCase, override_settings
from django.utils import timezone

from .models import CommentCharge, Conversation, Membership, Message, ReadMarker, Team
from .retention import purge_expired

JSON = {"content_type": "application/json"}
ROOT = "/api/join/chats/"


# The real password hash is slow on purpose. It has its own tests elsewhere.
@override_settings(JOIN_CHAT=True, PASSWORD_HASHERS=["django.contrib.auth.hashers.MD5PasswordHasher"])
class ChatTest(TestCase):
    def setUp(self):
        self.ada = self.sign_in("ada")
        self.team = Team.objects.get(pk=self.call(self.ada, "/api/join/teams/", {"name": "Studio"}, 201)["id"])
        self.ben = self.sign_in("ben")
        self.join("ben", "viewer")
        self.chat = Conversation.objects.get(team=self.team)
        self.url = f"{ROOT}{self.chat.pk}/"

    def sign_in(self, name):
        User.objects.create_user(name, first_name=name.title(), password="orange-bicycle-42")
        client = Client()
        client.login(username=name, password="orange-bicycle-42")
        return client

    def join(self, name, role="member", team=None):
        return Membership.objects.create(team=team or self.team, user=User.objects.get(username=name), role=role)

    def member(self, name, team=None):
        return Membership.objects.get(user__username=name, team=team or self.team)

    def call(self, client, path, data=None, status=200, method=None):
        method = method or ("get" if data is None else "post")
        extra = {} if method == "get" else JSON
        response = getattr(client, method)(path, data or {}, **extra)
        self.assertEqual(response.status_code, status, response.content)
        return response.json() if response.content else None

    def send(self, client, text="Hi", status=201, url=None, request_id=None):
        # The shared posting limit has its own test.
        CommentCharge.objects.all().delete()
        return self.call(client, (url or self.url) + "messages/",
                         {"text": text, "request_id": request_id or str(uuid4())}, status)

    def history(self, client, query="", url=None, status=200):
        return self.call(client, (url or self.url) + "messages/" + query, status=status)

    def open_direct(self, client, name, status=201):
        return self.call(client, ROOT + "direct/", {"team": str(self.team.pk), "membership": self.member(name).pk}, status)

    def listed(self, client):
        return {row["id"]: row for row in self.call(client, ROOT)["conversations"]}

    def unread(self, client):
        return self.call(client, "/api/join/updates/")["chats"]

    def age(self, **delta):
        Message.objects.update(created_at=timezone.now() - timedelta(**delta))


class Chats(ChatTest):
    def test_team_chat_works_for_viewers_and_counts_unread_messages(self):
        self.send(self.ada, "<b>Moin</b>")
        message = self.send(self.ben, "Hello")
        self.assertEqual((message["own"], message["author"]), (True, "Ben"))
        rows = self.history(self.ada)["results"]
        self.assertEqual([row["text"] for row in rows], ["<b>Moin</b>", "Hello"])
        self.assertIn("request_id", rows[0])
        self.assertNotIn("request_id", rows[1])
        self.assertEqual(self.unread(self.ada), {str(self.chat.pk): 1})
        row = self.listed(self.ada)[str(self.chat.pk)]
        self.assertEqual((row["name"], row["size"], row["unread"], row["can_moderate"], row["last"]["text"]),
                         ("Studio", 2, 1, True, "Hello"))
        self.call(self.ada, self.url + "read/", {"last_read": rows[1]["id"]}, 204)
        self.call(self.ada, self.url + "read/", {"last_read": rows[0]["id"]}, 204)
        # Ben has not opened the chat, but answering moves the reading position.
        self.assertEqual((self.unread(self.ada), self.unread(self.ben)), ({}, {}))
        self.assertFalse(self.listed(self.ben)[str(self.chat.pk)]["can_moderate"])

    def test_sending_again_gives_the_same_message(self):
        key = str(uuid4())
        first = self.send(self.ada, "Once", request_id=key)
        self.assertEqual(self.send(self.ada, "Once", 200, request_id=key), first)
        self.send(self.ada, "Other", 400, request_id=key)
        self.send(self.ben, "Same key, other person", request_id=key)
        self.call(self.ada, f"{self.url}messages/{first['id']}/", status=204, method="delete")
        again = self.send(self.ada, "Other", 200, request_id=key)
        self.assertEqual((again["id"], again["deleted"], again["text"]), (first["id"], True, ""))
        self.assertEqual(Message.objects.count(), 2)

    def test_input_is_checked(self):
        for data in ({}, {"text": "Hi"}, {"text": "  ", "request_id": str(uuid4())}, {"text": "x", "request_id": "1"},
                     {"text": "x" * 2001, "request_id": str(uuid4())}):
            self.call(self.ada, self.url + "messages/", data, 400)
        self.send(self.ada, "x" * 2000)
        for query in ("?since=-1", "?since=x", "?before=x", "?before=3&since=1", "?since=9223372036854775808"):
            self.history(self.ada, query, status=400)
        for value in (0, -1, "x", None, 2**70):
            self.call(self.ada, self.url + "read/", {"last_read": value}, 400)

    def test_direct_chats_are_private_and_unique(self):
        self.sign_in("cem")
        cem = self.sign_in("dana")
        self.join("dana")
        chat = self.open_direct(self.ada, "ben")
        self.assertEqual(self.open_direct(self.ben, "ada", 200), chat)
        url = f"{ROOT}{chat['id']}/"
        message = self.send(self.ada, "Just you", url=url)
        self.assertEqual(self.unread(self.ben), {chat["id"]: 1})
        self.assertEqual((self.listed(self.ben)[chat["id"]]["name"], self.listed(self.ada)[chat["id"]]["name"]),
                         ("Ada", "Ben"))
        self.assertNotIn(chat["id"], self.listed(cem))
        self.assertEqual(self.unread(cem), {})
        self.assert_hidden(cem, chat["id"], message["id"])
        self.call(self.ben, f"{url}messages/{message['id']}/", status=403, method="delete")
        people = {row["name"]: row["conversation"] for row in self.call(self.ada, ROOT)["people"]}
        self.assertEqual(people, {"Ben": chat["id"], "Dana": None})

    def assert_hidden(self, client, chat, message, status=404):
        url = f"{ROOT}{chat}/"
        self.history(client, url=url, status=status)
        self.history(client, "?since=0", url=url, status=status)
        self.send(client, status=status, url=url)
        self.call(client, f"{url}messages/{message}/", status=status, method="delete")
        self.call(client, url + "read/", {"last_read": message}, status)

    def test_direct_chat_needs_a_common_team(self):
        cem = self.sign_in("cem")
        other = Team.objects.create(name="Other")
        stranger = self.join("cem", "owner", other)
        for client, team, membership in (
            (self.ada, self.team, stranger), (self.ada, other, stranger), (cem, self.team, self.member("ben")),
            (self.ada, self.team, self.member("ada")),
        ):
            self.call(client, ROOT + "direct/", {"team": str(team.pk), "membership": membership.pk}, 404)
        self.call(self.ada, ROOT + "direct/", {"team": "x"}, 400)

    def test_leaving_ends_access_and_returning_restores_it(self):
        chat = self.open_direct(self.ada, "ben")
        url = f"{ROOT}{chat['id']}/"
        self.send(self.ben, "Bye", url=url)
        message = self.send(self.ada, "Team")
        self.member("ben").delete()
        self.assertEqual((self.call(self.ben, ROOT), self.unread(self.ben)), ({"conversations": [], "people": []}, {}))
        self.assert_hidden(self.ben, chat["id"], message["id"])
        self.assert_hidden(self.ben, self.chat.pk, message["id"])
        # The other side keeps the history, but cannot write any more.
        page = self.history(self.ada, url=url)
        self.assertEqual((page["can_write"], page["results"][0]["text"]), (False, "Bye"))
        self.assertFalse(self.listed(self.ada)[chat["id"]]["can_write"])
        self.send(self.ada, status=409, url=url)
        self.call(self.ada, url + "read/", {"last_read": page["results"][0]["id"]}, 204)
        self.join("ben")
        self.assertEqual(len(self.history(self.ben, url=url)["results"]), 1)
        self.send(self.ada, url=url)

    def test_guests_and_switched_off_chat(self):
        chat, message = self.chat.pk, self.send(self.ada)["id"]
        guest = Client()
        guest.post("/api/join/auth/guest/")
        for client, status in ((guest, 403), (self.ada, 404)):
            with override_settings(JOIN_CHAT=status == 403):
                self.call(client, ROOT, status=status)
                self.call(client, ROOT + "direct/", {}, status)
                self.assert_hidden(client, chat, message, status)
        with override_settings(JOIN_CHAT=False):
            self.assertEqual(self.call(self.ben, "/api/join/updates/"), {"news": 0, "mentions": 0, "chats": {}})
            self.assertFalse(self.call(self.ben, "/api/join/auth/session/")["chat_enabled"])
        self.assertTrue(self.call(self.ben, "/api/join/auth/session/")["chat_enabled"])

    def test_changes_since_a_revision(self):
        first = self.send(self.ada, "One")
        start = self.history(self.ben)
        second = self.send(self.ada, "Two")
        self.call(self.ada, f"{self.url}messages/{first['id']}/", status=204, method="delete")
        self.call(self.ada, f"{self.url}messages/{first['id']}/", status=204, method="delete")
        news = self.history(self.ben, f"?since={start['revision']}")
        self.assertEqual(([row["id"] for row in news["results"]], news["deleted"]), ([second["id"]], [first["id"]]))
        self.assertEqual(news["revision"], start["revision"] + 2)
        self.assertEqual(self.history(self.ben, f"?since={news['revision']}")["results"], [])
        self.assertTrue(self.history(self.ben, f"?since={news['revision'] + 1}")["reset"])
        for _ in range(100):
            self.send(self.ada)
        self.assertEqual(len(self.history(self.ben, f"?since={news['revision']}")["results"]), 100)
        self.assertTrue(self.history(self.ben, f"?since={start['revision']}")["reset"])
        self.assertEqual(Message.objects.get(pk=first["id"]).text, "")

    def test_pages_go_back_in_time(self):
        ids = [self.send(self.ada)["id"] for _ in range(32)]
        page = self.history(self.ben)
        self.assertEqual([row["id"] for row in page["results"]], ids[2:])
        rest = self.history(self.ben, f"?before={page['previous_before']}")
        self.assertEqual(([row["id"] for row in rest["results"]], rest["previous_before"]), (ids[:2], None))

    def test_who_may_delete(self):
        by_ben, by_ada = self.send(self.ben)["id"], self.send(self.ada)["id"]
        self.call(self.ben, f"{self.url}messages/{by_ada}/", status=403, method="delete")
        self.call(self.ada, f"{self.url}messages/{by_ben}/", status=204, method="delete")
        self.call(self.ada, f"{self.url}messages/{2**70}/", status=404, method="delete")
        self.assertEqual([row["id"] for row in self.history(self.ben)["results"]], [by_ada])
        self.assertEqual(self.listed(self.ben)[str(self.chat.pk)]["last"]["id"], by_ada)

    def test_messages_live_90_days(self):
        message = self.send(self.ada, "Old")
        self.call(self.ben, self.url + "read/", {"last_read": message["id"]}, 204)
        self.age(days=89)
        self.assertEqual(len(self.history(self.ben)["results"]), 1)
        self.age(days=91)
        for query in ("", "?since=0", "?before=999"):
            self.assertEqual(self.history(self.ben, query)["results"], [])
        self.assertIsNone(self.listed(self.ben)[str(self.chat.pk)]["last"])
        self.call(self.ada, f"{self.url}messages/{message['id']}/", status=404, method="delete")
        with override_settings(JOIN_CHAT=False):
            purge_expired()
        self.assertFalse(Message.objects.exists())
        self.assertEqual(ReadMarker.objects.get(user__username="ben").last_read, message["id"])
        self.send(self.ada, "New")
        self.assertEqual(self.unread(self.ben), {str(self.chat.pk): 1})

    def test_limits(self):
        for _ in range(20):
            self.call(self.ada, self.url + "messages/", {"text": "x", "request_id": str(uuid4())}, 201)
        response = self.ada.post(self.url + "messages/", {"text": "x", "request_id": str(uuid4())}, **JSON)
        self.assertEqual(response.status_code, 429)
        self.assertGreater(int(response["Retry-After"]), 0)
        self.call(self.ben, self.url + "messages/", {"text": "x", "request_id": str(uuid4())}, 201)
        ada = User.objects.get(username="ada")
        for number in range(50):
            user = User.objects.create(username=f"user{number}")
            Conversation.objects.create(team=self.team, kind="direct", first_user=ada, second_user=user, opened_by=ada)
        self.open_direct(self.ada, "ben", 429)
        Conversation.objects.update(created_at=timezone.now() - timedelta(days=2))
        self.open_direct(self.ada, "ben")

    def test_deleted_account_takes_its_messages_along(self):
        direct = f"{ROOT}{self.open_direct(self.ada, 'ben')['id']}/"
        self.send(self.ben, url=direct)
        self.send(self.ben, "Mine")
        kept = self.send(self.ada, "Stays")
        former = Conversation.objects.create(team=Team.objects.create(name="Former"), kind="team")
        Message.objects.create(conversation=former, author=User.objects.get(username="ben"), text="x",
                               request_id=uuid4(), revision=1)
        before = self.history(self.ada)
        self.call(self.ben, "/api/join/auth/delete/", {"password": "orange-bicycle-42", "confirmation": "DELETE"}, 204)
        after = self.history(self.ada)
        self.assertEqual([row["id"] for row in after["results"]], [kept["id"]])
        self.assertEqual(after["epoch"], before["epoch"] + 1)
        former.refresh_from_db()
        self.assertEqual(former.epoch, 1)
        self.history(self.ada, url=direct, status=404)
        self.assertEqual(Message.objects.count(), 1)
        self.team.delete()
        self.assertFalse(Message.objects.exists() or ReadMarker.objects.exists())
        connection.check_constraints()

    def test_teams_without_chat_get_one(self):
        Conversation.objects.all().delete()
        import_module("board.migrations.0019_team_chats").add_team_chats(apps, connection.schema_editor())
        self.assertEqual(Conversation.objects.get().team, self.team)
        Conversation.objects.all().delete()
        for _ in range(2):
            self.assertEqual(len(self.listed(self.ada)), 1)
        # A member without a team gets an empty list instead of an error.
        self.assertEqual(self.call(self.sign_in("cem"), ROOT), {"conversations": [], "people": []})

    def test_database_refuses_impossible_chats(self):
        ada, ben = User.objects.get(username="ada"), User.objects.get(username="ben")
        low, high = sorted((ada, ben), key=lambda user: user.pk)
        Conversation.objects.create(team=self.team, kind="direct", first_user=low, second_user=high)
        for values in ({"kind": "team"}, {"kind": "team", "first_user": ada}, {"kind": "direct"},
                       {"kind": "direct", "first_user": low, "second_user": high},
                       {"kind": "direct", "first_user": high, "second_user": low},
                       {"kind": "direct", "first_user": ada, "second_user": ada}):
            with self.subTest(values), self.assertRaises(IntegrityError), transaction.atomic():
                Conversation.objects.create(team=self.team, **values)

    def test_writing_needs_csrf(self):
        client = Client(enforce_csrf_checks=True)
        client.login(username="ada", password="orange-bicycle-42")
        self.send(client, status=403)
