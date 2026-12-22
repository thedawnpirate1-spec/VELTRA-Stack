"""Deliver a validated comment inside the authorized board write transaction."""
from hashlib import sha256

from django.utils.timezone import now as comment_time
from rest_framework.exceptions import APIException, Throttled, ValidationError

from .comment_limits import WINDOW, retry_seconds
from .models import Comment, CommentCharge, Membership, Notification


class StaleMention(APIException):
    status_code = 409
    default_detail = "Team membership changed. Select mentions again."


def charge_comment(user, deliveries):
    now = comment_time()
    charges = CommentCharge.objects.filter(author=user)
    charges.filter(at__lte=now - WINDOW).delete()
    wait = retry_seconds(charges.values_list("at", "deliveries"), deliveries, now)
    if wait:
        raise Throttled(wait=wait)
    CommentCharge.objects.create(author=user, at=now, deliveries=deliveries)


def recipient_key(request_id, ids):
    """Match normalized recipients even when their membership rows no longer exist."""
    payload = ",".join(map(str, sorted(ids)))
    return sha256(f"{request_id}:{payload}".encode()).hexdigest()


def deliver_comment(data, task, user, team_id):
    """BoardView serializes retries and delivery in the same SQLite write transaction."""
    ids = data.get("mentions", set())
    members = list(Membership.objects.filter(team_id=team_id, pk__in=ids))
    recipient_ids = ids - {member.pk for member in members if member.user_id == user.pk}
    key = ""
    if request_id := data.get("request_id"):
        key = recipient_key(request_id, recipient_ids)
        previous = task.comments.filter(author=user, request_id=request_id).first()
        if previous:
            if previous.text != data["text"] or previous.recipient_key != key:
                raise ValidationError("Request ID already used for a different comment.")
            return previous, 200
    if len(members) != len(ids):
        raise StaleMention()
    recipients = [member for member in members if member.pk in recipient_ids]
    # BoardView holds the SQLite IMMEDIATE transaction through notification delivery.
    charge_comment(user, len(recipients))
    comment = Comment.objects.create(task=task, author=user, text=data["text"],
                                     request_id=data.get("request_id"), recipient_key=key)
    comment.mentions.set(recipients)
    Notification.objects.bulk_create([
        Notification(comment=comment, recipient=member) for member in recipients
    ])
    return comment, 201
