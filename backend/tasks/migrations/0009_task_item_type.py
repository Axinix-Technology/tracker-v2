# Generated for Task.item_type (2.3.4 Create Task)

from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ("tasks", "0008_task_checklist"),
    ]

    operations = [
        migrations.AddField(
            model_name="task",
            name="item_type",
            field=models.CharField(
                choices=[
                    ("Epic", "Epic"),
                    ("Story", "Story"),
                    ("Task", "Task"),
                    ("Bug", "Bug"),
                    ("Subtask", "Subtask"),
                ],
                db_column="item_type",
                db_index=True,
                default="Task",
                max_length=16,
            ),
        ),
    ]
