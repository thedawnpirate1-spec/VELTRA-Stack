"""Delete data that has outlived its purpose (GDPR Art. 5(1)(e)). Runs at most once per hour."""
import logging
from datetime import timedelta

from django.contrib.auth.models import User
from django.contrib.sessions.models import Session
from django.core.cache import cache
from django.db import transaction
from django.utils import timezone

from .models import Event, Invitation, Message

UNVERIFIED_SIGNUP_LIFETIME = timedelta(days=1)
# News and chat messages. Queries hide older rows right away, this module deletes them.
CONVERSATION_LIFETIME = timedelta(days=90)
PURGE_INTERVAL_SECONDS = 3600
# Keeps the write lock short. The rest follows in the next hour.
BATCH = 500


def purge_expired(now=None):
    """Remove expired invitations, unconfirmed signups, sessions, news and messages."""
    now = now or timezone.now()
    with transaction.atomic():
        _delete_expired(now)


def _delete_expired(now):
    Invitation.objects.filter(expires__lte=now).delete()
    User.objects.filter(is_active=False, username__startswith="pending:",
                        date_joined__lte=now - UNVERIFIED_SIGNUP_LIFETIME).delete()
    Session.objects.filter(expire_date__lte=now).delete()
    for model in (Event, Message):
        old = model.objects.filter(created_at__lte=now - CONVERSATION_LIFETIME).order_by("pk")
        model.objects.filter(pk__in=list(old.values_list("pk", flat=True)[:BATCH])).delete()


def purge_expired_occasionally():
    """Housekeeping must never fail the request that triggered it; the next hour retries."""
    if not cache.add("retention:purge", True, timeout=PURGE_INTERVAL_SECONDS):
        return
    try:
        purge_expired()
    except Exception:
        logging.getLogger(__name__).exception("Join retention purge failed")
