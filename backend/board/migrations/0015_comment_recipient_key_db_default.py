from django.db import migrations, models


class Migration(migrations.Migration):
    """Releases that do not know this column can still insert comments."""

    dependencies = [
        ("board", "0014_comment_recipient_key"),
    ]

    operations = [
        migrations.AlterField(
            model_name="comment",
            name="recipient_key",
            field=models.CharField(db_default="", default="", editable=False, max_length=64),
        ),
    ]
