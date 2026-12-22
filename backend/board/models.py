import uuid
import secrets
from django.db import models


class BoardRow(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    workspace = models.CharField(max_length=64, db_index=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        abstract = True


def contact_color():
    return secrets.randbelow(15)


class Contact(BoardRow):
    first_name = models.CharField(max_length=150)
    last_name = models.CharField(max_length=150, blank=True)
    email = models.EmailField()
    phone = models.CharField(max_length=64, blank=True)
    color_index = models.PositiveSmallIntegerField(default=contact_color)


class Task(BoardRow):
    version = models.PositiveBigIntegerField(default=1, editable=False)
    title = models.CharField(max_length=255)
    description = models.TextField(blank=True, null=True)
    due_date = models.DateField(null=True, blank=True)
    due_time = models.TimeField(null=True, blank=True)
    priority = models.CharField(max_length=8, choices={x: x for x in ("urgent", "medium", "low")})
    status = models.CharField(max_length=20, default="todo", choices={x: x for x in ("todo", "in_progress", "await_feedback", "done")})
    category = models.CharField(max_length=20, blank=True, null=True, choices={x: x for x in ("user_story", "technical_task")})
    contacts = models.ManyToManyField(Contact, blank=True)
    position = models.PositiveIntegerField(default=0)


class TaskActivity(models.Model):
    task = models.ForeignKey(Task, on_delete=models.CASCADE, related_name="activity")
    actor = models.ForeignKey("auth.User", on_delete=models.SET_NULL, null=True)
    created_at = models.DateTimeField(auto_now_add=True)
    from_status = models.CharField(max_length=20, null=True)
    from_position = models.PositiveIntegerField(null=True)
    status = models.CharField(max_length=20)
    position = models.PositiveIntegerField()

    class Meta:
        indexes = [models.Index(fields=["task", "id"])]


class Comment(models.Model):
    task = models.ForeignKey(Task, on_delete=models.CASCADE, related_name="comments")
    author = models.ForeignKey("auth.User", null=True, on_delete=models.SET_NULL)
    request_id = models.UUIDField(null=True, editable=False)
    # The database default lets the previous release keep posting after a rollback without restoring a backup.
    recipient_key = models.CharField(max_length=64, default="", db_default="", editable=False)
    mentions = models.ManyToManyField("Membership", blank=True)
    text = models.CharField(max_length=2000)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["id"]
        indexes = [models.Index(fields=["task", "id"])]
        constraints = [
            models.UniqueConstraint(fields=["author", "task", "request_id"], name="one_comment_request"),
        ]


class CommentCharge(models.Model):
    """Keep usage independent of later task and membership deletion."""
    author = models.ForeignKey("auth.User", on_delete=models.CASCADE)
    at = models.DateTimeField()
    deliveries = models.PositiveSmallIntegerField()


class Notification(models.Model):
    comment = models.ForeignKey(Comment, on_delete=models.CASCADE)
    recipient = models.ForeignKey("Membership", on_delete=models.CASCADE)
    read = models.BooleanField(default=False)

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=["recipient", "comment"], name="one_mention_delivery"),
        ]


class Subtask(BoardRow):
    task = models.ForeignKey(Task, on_delete=models.CASCADE)
    title = models.CharField(max_length=255)
    done = models.BooleanField(default=False)

class DemoWindow(models.Model):
    """One persistent timestamp for the shared guest workspace."""

    workspace = models.CharField(max_length=64, primary_key=True)
    started_at = models.DateTimeField()


class Team(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    name = models.CharField(max_length=80)

    @property
    def workspace(self):
        return f"team:{self.pk}"


class Membership(models.Model):
    class Role(models.TextChoices):
        OWNER = "owner"
        ADMIN = "admin"
        MEMBER = "member"
        VIEWER = "viewer"

    role = models.CharField(max_length=8, choices=Role, default=Role.MEMBER)
    team = models.ForeignKey(Team, on_delete=models.CASCADE, related_name="memberships")
    user = models.ForeignKey("auth.User", on_delete=models.CASCADE, related_name="memberships")

    class Meta:
        ordering = ["id"]
        constraints = [
            models.UniqueConstraint(fields=["team", "user"], name="one_membership"),
            models.UniqueConstraint(fields=["team"], condition=models.Q(role="owner"), name="one_team_owner"),
            models.CheckConstraint(condition=models.Q(role__in=["owner", "admin", "member", "viewer"]),
                                   name="valid_team_role"),
        ]


class Invitation(models.Model):
    team = models.ForeignKey(Team, on_delete=models.CASCADE, related_name="invitations")
    email = models.EmailField(max_length=150)
    digest = models.CharField(max_length=64, unique=True)
    expires = models.DateTimeField()

    class Meta:
        constraints = [models.UniqueConstraint(fields=["team", "email"], name="one_pending_invite")]


class NamedItem(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    name = models.CharField(max_length=80)
    archived = models.BooleanField(default=False)

    class Meta:
        abstract = True
        ordering = ["name", "id"]


class Project(NamedItem):
    workspace = models.CharField(max_length=64, db_index=True)
    due_date = models.DateField(null=True, blank=True)


class Board(NamedItem):
    project = models.ForeignKey(Project, on_delete=models.CASCADE, related_name="boards")


class Event(models.Model):
    """One entry in the news of a team. The database cleans up, so an older release can still delete."""

    class Kind(models.TextChoices):
        TASK_CREATED = "task_created"
        TASK_MOVED = "task_moved"
        COMMENTED = "commented"
        PROJECT_CREATED = "project_created"

    team = models.ForeignKey(Team, on_delete=models.DB_CASCADE)
    actor = models.ForeignKey("auth.User", null=True, on_delete=models.DB_SET_NULL)
    kind = models.CharField(max_length=16, choices=Kind)
    task = models.ForeignKey(Task, null=True, on_delete=models.DB_CASCADE)
    project = models.ForeignKey(Project, null=True, on_delete=models.DB_CASCADE)
    # Comments only disappear together with their task, so a plain number is enough.
    comment = models.PositiveBigIntegerField(null=True)
    status = models.CharField(max_length=20, blank=True)
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)

    class Meta:
        indexes = [models.Index(fields=["team", "id"])]


class NewsMarker(models.Model):
    """Plain number instead of a foreign key, so the reading position survives the cleanup of old events."""
    user = models.OneToOneField("auth.User", on_delete=models.DB_CASCADE)
    last_seen = models.PositiveBigIntegerField(default=0)


class Conversation(models.Model):
    """The chat of a whole team, or of two people within one team."""

    class Kind(models.TextChoices):
        TEAM = "team"
        DIRECT = "direct"

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    team = models.ForeignKey(Team, on_delete=models.DB_CASCADE)
    kind = models.CharField(max_length=6, choices=Kind)
    # Ordered by id, so a pair has only one conversation no matter who starts it.
    first_user = models.ForeignKey("auth.User", null=True, on_delete=models.DB_CASCADE, related_name="+")
    second_user = models.ForeignKey("auth.User", null=True, on_delete=models.DB_CASCADE, related_name="+")
    opened_by = models.ForeignKey("auth.User", null=True, on_delete=models.DB_SET_NULL, related_name="+")
    created_at = models.DateTimeField(auto_now_add=True)
    # Rises with every new or deleted message. Readers ask for everything after the last known value.
    revision = models.PositiveBigIntegerField(default=0)
    # Rises when a deleted account takes its messages along. Readers then load the history again.
    epoch = models.PositiveBigIntegerField(default=0)

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=["team"], condition=models.Q(kind="team"), name="one_team_chat"),
            models.UniqueConstraint(fields=["team", "first_user", "second_user"],
                                    condition=models.Q(kind="direct"), name="one_direct_chat"),
            models.CheckConstraint(name="valid_chat_people", condition=(
                models.Q(kind="team", first_user=None, second_user=None)
                | models.Q(kind="direct", first_user__isnull=False, second_user__isnull=False,
                           first_user__lt=models.F("second_user")))),
        ]


class Message(models.Model):
    conversation = models.ForeignKey(Conversation, on_delete=models.DB_CASCADE)
    author = models.ForeignKey("auth.User", on_delete=models.DB_CASCADE)
    text = models.CharField(max_length=2000, blank=True)
    request_id = models.UUIDField()
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)
    revision = models.PositiveBigIntegerField()
    # An empty shell tells open windows to remove the message. The cleanup deletes it later.
    deleted = models.BooleanField(default=False)

    class Meta:
        indexes = [models.Index(fields=["conversation", "id"]), models.Index(fields=["conversation", "revision"])]
        constraints = [
            models.UniqueConstraint(fields=["author", "conversation", "request_id"], name="one_message_request"),
        ]


class ReadMarker(models.Model):
    """Plain number like in NewsMarker, because old messages are deleted."""
    conversation = models.ForeignKey(Conversation, on_delete=models.DB_CASCADE)
    user = models.ForeignKey("auth.User", on_delete=models.DB_CASCADE)
    last_read = models.PositiveBigIntegerField(default=0)

    class Meta:
        constraints = [models.UniqueConstraint(fields=["conversation", "user"], name="one_reading_position")]
