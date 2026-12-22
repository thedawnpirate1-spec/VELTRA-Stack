"""Unread counters for the navigation. Every open page asks for them once per minute."""
from django.conf import settings
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from .chats import count_unread_chats
from .news import count_unread_news
from .retention import purge_expired_occasionally
from .workspaces import read_snapshot


class UpdatesView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        purge_expired_occasionally()
        with read_snapshot():
            content = {"news": count_unread_news(request.user),
                       "chats": count_unread_chats(request.user) if settings.JOIN_CHAT else {}}
        return Response(content, headers={"Cache-Control": "no-store"})
