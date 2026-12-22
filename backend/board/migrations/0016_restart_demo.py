from datetime import datetime, timezone

from django.db import migrations


def expire_demo(apps, schema_editor):
    """Let the next guest login replace the old sample tasks with the sample projects."""
    windows = apps.get_model("board", "DemoWindow").objects.using(schema_editor.connection.alias)
    windows.filter(workspace="demo").update(started_at=datetime(2000, 1, 1, tzinfo=timezone.utc))


class Migration(migrations.Migration):
    dependencies = [("board", "0015_due_times_and_deadlines")]
    operations = [migrations.RunPython(expire_demo, migrations.RunPython.noop)]
