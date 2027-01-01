"""
v1.1.0 Phase 2 schema upgrade adding durable WorkflowOutboxEvent table.
"""
import uuid
from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [
        ("populate_core", "0003_migrate_roles_and_initial_versions"),
    ]

    operations = [
        migrations.CreateModel(
            name="WorkflowOutboxEvent",
            fields=[
                ("id", models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name="ID")),
                ("event_id", models.UUIDField(db_index=True, default=uuid.uuid4, editable=False, unique=True)),
                ("event_type", models.CharField(db_index=True, max_length=64)),
                ("payload", models.JSONField(default=dict)),
                (
                    "status",
                    models.CharField(
                        choices=[
                            ("pending", "Pending"),
                            ("processing", "Processing"),
                            ("sent", "Sent"),
                            ("retryable_failed", "Retryable Failed"),
                            ("failed", "Failed"),
                        ],
                        db_index=True,
                        default="pending",
                        max_length=24,
                    ),
                ),
                ("attempts", models.PositiveSmallIntegerField(default=0)),
                ("max_attempts", models.PositiveSmallIntegerField(default=5)),
                ("next_retry_at", models.DateTimeField(blank=True, db_index=True, null=True)),
                ("last_error", models.TextField(blank=True, null=True)),
                ("locked_at", models.DateTimeField(blank=True, db_index=True, null=True)),
                ("created_at", models.DateTimeField(auto_now_add=True)),
                ("updated_at", models.DateTimeField(auto_now=True)),
            ],
            options={
                "db_table": "populate_workflow_outbox_events",
            },
        ),
        migrations.AddIndex(
            model_name="workflowoutboxevent",
            index=models.Index(fields=["status", "next_retry_at"], name="wf_outbox_status_retry_idx"),
        ),
        migrations.AddIndex(
            model_name="workflowoutboxevent",
            index=models.Index(fields=["status", "locked_at"], name="wf_outbox_status_lock_idx"),
        ),
    ]
