from django.db import migrations


def add_team_chats(apps, schema_editor):
    database = schema_editor.connection.alias
    conversations = apps.get_model("board", "Conversation").objects.using(database)
    teams = apps.get_model("board", "Team").objects.using(database).exclude(conversation__kind="team")
    conversations.bulk_create([conversations.model(team=team, kind="team") for team in teams])


class Migration(migrations.Migration):
    dependencies = [("board", "0018_chats")]
    operations = [migrations.RunPython(add_team_chats, migrations.RunPython.noop)]
