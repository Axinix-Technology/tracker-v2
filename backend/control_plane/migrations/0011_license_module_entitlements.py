from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ("control_plane", "0010_externalintegration"),
    ]

    operations = [
        migrations.AddField(
            model_name="license",
            name="module_entitlements",
            field=models.JSONField(default=dict),
        ),
    ]
