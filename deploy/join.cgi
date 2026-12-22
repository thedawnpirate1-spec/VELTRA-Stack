#!/usr/bin/python3
import sys
from pathlib import Path
from wsgiref.handlers import CGIHandler

RELEASE = "join-release"  # The packager stamps the versioned folder, so each document root keeps its own backend.


def serve():
    import os
    os.umask(0o077)
    sys.path.insert(0, str(Path.home() / RELEASE))
    from board.hosting import configure
    configure()
    from board.wsgi import application
    from board.release import require_current_schema
    require_current_schema()
    CGIHandler().run(application)


if __name__ == "__main__":
    serve()
