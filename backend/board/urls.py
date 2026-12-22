from django.urls import include, path
from django.utils.decorators import method_decorator
from django.views.decorators.csrf import csrf_protect
from rest_framework.routers import SimpleRouter

from .api import Contacts, Tasks, Subtasks
from .auth import SessionView
from .chats import ChatsView, DirectView, MessagesView, MessageView, ReadView
from .news import NewsView, SeenView
from .notifications import InboxView, ReadNotificationView
from .overview import OverviewView, TodayView
from .projects import ProjectsView
from .teams import AcceptView, InvitationView, LeaveView, ManageView, TeamsView
from .updates import UpdatesView

router = SimpleRouter()
for resource, view in (("contacts", Contacts), ("tasks", Tasks), ("subtasks", Subtasks)):
    router.register(resource, method_decorator(csrf_protect, name="dispatch")(view), basename=resource)

urlpatterns = [
    path("api/join/chats/", ChatsView.as_view()),
    path("api/join/chats/direct/", DirectView.as_view()),
    path("api/join/chats/<uuid:pk>/messages/", MessagesView.as_view()),
    path("api/join/chats/<uuid:pk>/messages/<int:message_id>/", MessageView.as_view()),
    path("api/join/chats/<uuid:pk>/read/", ReadView.as_view()),
    path("api/join/updates/", UpdatesView.as_view()),
    path("api/join/news/", NewsView.as_view()),
    path("api/join/news/seen/", SeenView.as_view()),
    path("api/join/notifications/", InboxView.as_view()),
    path("api/join/notifications/<int:pk>/read/", ReadNotificationView.as_view()),
    path("api/join/overview/", OverviewView.as_view()),
    path("api/join/overview/today/", TodayView.as_view()),
    path("api/join/projects/", ProjectsView.as_view(http_method_names=["get", "head", "post", "options"])),
    path("api/join/projects/<uuid:project_id>/", ProjectsView.as_view(http_method_names=["patch", "options"])),
    path("api/join/projects/<uuid:project_id>/boards/", ProjectsView.as_view(http_method_names=["post", "options"])),
    path("api/join/projects/<uuid:project_id>/boards/<uuid:board_id>/",
         ProjectsView.as_view(http_method_names=["patch", "options"])),
    path("api/join/teams/<uuid:team_id>/manage/", ManageView.as_view()),
    path("api/join/teams/<uuid:team_id>/leave/", LeaveView.as_view()),
    path("api/join/teams/preview/", AcceptView.as_view(), {"preview": True}),
    path("api/join/teams/accept/", AcceptView.as_view()),
    path("api/join/teams/<uuid:team_id>/invite/", InvitationView.as_view(), {"action": "invite"}),
    path("api/join/teams/<uuid:team_id>/revoke/", InvitationView.as_view(), {"action": "revoke"}),
    path("api/join/teams/", TeamsView.as_view()),
    path("api/join/auth/<slug:operation>/", SessionView.as_view()),
    path("api/join/", include(router.urls)),
]
