# Data migration: backfill Task.assigneeId from legacy Task.assignedTo M2M
# Any additional assignees beyond the first are added to Task.followers.

from django.db import migrations


def backfill_assignee_id(apps, schema_editor):
    Task = apps.get_model("tasks", "Task")
    for task in Task.objects.filter(assigneeId__isnull=True).prefetch_related("assignedTo", "followers"):
        assignees = list(task.assignedTo.order_by("id"))
        if not assignees:
            continue
        task.assigneeId = assignees[0]
        task.save(update_fields=["assigneeId"])
        if len(assignees) > 1:
            existing_follower_ids = set(task.followers.values_list("id", flat=True))
            extra_ids = [u.id for u in assignees[1:] if u.id not in existing_follower_ids]
            if extra_ids:
                task.followers.add(*extra_ids)


class Migration(migrations.Migration):

    dependencies = [
        ("tasks", "0009_task_item_type"),
    ]

    operations = [
        migrations.RunPython(backfill_assignee_id, reverse_code=migrations.RunPython.noop),
    ]
