"""Run the built Angular app and Django API on an isolated loopback origin."""
import re
import os
import sys
from tempfile import TemporaryDirectory
from pathlib import Path
from django.core.servers.basehttp import ThreadedWSGIServer, WSGIRequestHandler

import django
from django.core.management import call_command
from django.core.wsgi import get_wsgi_application
from django.urls import re_path
from django.views.static import serve

root = Path(__file__).resolve().parents[1]
port = int(os.environ.get("E2E_PORT", "8766"))
web = root / "dist" / "Join" / "browser"
if not (web / "index.html").is_file():
    raise RuntimeError("Run npm run build first")
sys.path.insert(0, str(root / "backend"))
# File-backed SQLite uses the same lock timeout as normal Join installations.
sandbox = TemporaryDirectory(prefix="join-e2e-")
os.environ.update(DJANGO_SETTINGS_MODULE="board.settings", JOIN_DATABASE=str(Path(sandbox.name) / "test.sqlite3"),
                  JOIN_LOCAL="1", JOIN_CHAT="1", JOIN_HOSTS="127.0.0.1")
os.environ["JOIN_PUBLIC_URL"] = f"http://127.0.0.1:{port}/team-stack"
django.setup()
from django.conf import settings
from django.core import mail
from django.http import JsonResponse
settings.EMAIL_BACKEND = "django.core.mail.backends.locmem.EmailBackend"
from board.urls import urlpatterns


def inbox(request):
    for message in reversed(getattr(mail, "outbox", [])):
        if message.to == [request.GET.get("email")]:
            return JsonResponse({"url": re.search(r"https?://\S+#\S+", message.body).group()})
    return JsonResponse({}, status=404)


def age_posts(request):
    """Advance the signed-in test writer's history only in this disposable database."""
    from django.db.models import F
    from datetime import timedelta
    from board.models import CommentCharge

    if request.method != "POST" or not request.user.is_authenticated:
        return JsonResponse({}, status=403)
    count = CommentCharge.objects.filter(author=request.user).update(at=F("at") - timedelta(minutes=1))
    return JsonResponse({"aged": count})


def reset_demo(request):
    """Replace the sample projects as the next guest login after 24 hours would."""
    from datetime import timedelta
    from django.utils import timezone
    from board.demo import refresh_guest_board
    from board.models import DemoWindow

    DemoWindow.objects.update(started_at=timezone.now() - timedelta(days=2))
    return JsonResponse({"reset": refresh_guest_board()})


urlpatterns.append(re_path(r"^api/join/test-age-posts/$", age_posts))
urlpatterns.append(re_path(r"^test-demo-reset/$", reset_demo))
urlpatterns.append(re_path(r"^test-inbox/$", inbox))


def frontend(request, path):
    return serve(request, path if "." in path else "index.html", document_root=web)


urlpatterns.append(re_path(r"^team-stack/(?P<path>.*)$", frontend))
call_command("migrate", interactive=False, verbosity=0)
with ThreadedWSGIServer(("127.0.0.1", port), WSGIRequestHandler) as server:
    server.set_app(get_wsgi_application())
    server.serve_forever()
