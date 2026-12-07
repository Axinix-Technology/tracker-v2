import uuid
from django.db import migrations, models


def populate_ticket_uuids(apps, schema_editor):
    Ticket = apps.get_model("tickets", "Ticket")
    for ticket in Ticket.objects.filter(uuid__isnull=True).iterator():
        ticket.uuid = uuid.uuid4()
        ticket.save(update_fields=["uuid"])


class Migration(migrations.Migration):

    dependencies = [
        ("tickets", "0003_ticketactivitylog_ticketparticipant_and_more"),
    ]

    operations = [
        migrations.AddField(
            model_name="ticket",
            name="uuid",
            field=models.UUIDField(db_index=True, editable=False, null=True),
        ),
        migrations.RunPython(populate_ticket_uuids, migrations.RunPython.noop),
        migrations.AlterField(
            model_name="ticket",
            name="uuid",
            field=models.UUIDField(db_index=True, default=uuid.uuid4, editable=False, unique=True),
        ),
    ]
