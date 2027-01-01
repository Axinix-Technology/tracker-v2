"""
v1.1.0 schema upgrade adding:
- GenericWorkflow: version, initial_state, match_conditions, precedence, active_match_key, calendar_key
- WorkflowStep: step_key, role_ids, is_mapped, mapping_error, resolver_key, actor_criteria,
                fallback_actor_field, fallback_role_ids, warning_minutes, sla_minutes,
                timeout_action, escalation_step, escalation_max_level
- WorkflowTransition: from_state, to_state
- New models: WorkflowDefinitionVersion, WorkflowDelegation, WorkflowInstance,
              WorkflowSlaTimer, WorkflowIdempotencyRecord
"""
from django.db import migrations, models
import django.db.models.deletion


class Migration(migrations.Migration):
    dependencies = [
        ("populate_core", "0001_initial"),
    ]

    operations = [
        migrations.AddField(model_name="genericworkflow", name="version", field=models.PositiveIntegerField(default=1)),
        migrations.AddField(model_name="genericworkflow", name="initial_state", field=models.CharField(blank=True, default="", max_length=64)),
        migrations.AddField(model_name="genericworkflow", name="match_conditions", field=models.JSONField(blank=True, default=dict)),
        migrations.AddField(model_name="genericworkflow", name="precedence", field=models.IntegerField(db_index=True, default=0)),
        migrations.AddField(model_name="genericworkflow", name="active_match_key", field=models.CharField(blank=True, max_length=64, null=True, unique=True)),
        migrations.AddField(model_name="genericworkflow", name="calendar_key", field=models.CharField(default="default", max_length=64)),

        migrations.AddField(model_name="workflowstep", name="step_key", field=models.CharField(blank=True, default="", max_length=64)),
        migrations.AddField(model_name="workflowstep", name="role_ids", field=models.JSONField(blank=True, default=list)),
        migrations.AddField(model_name="workflowstep", name="is_mapped", field=models.BooleanField(db_index=True, default=True)),
        migrations.AddField(model_name="workflowstep", name="mapping_error", field=models.TextField(blank=True, null=True)),
        migrations.AddField(model_name="workflowstep", name="resolver_key", field=models.CharField(default="default", max_length=64)),
        migrations.AddField(model_name="workflowstep", name="actor_criteria", field=models.JSONField(blank=True, default=dict)),
        migrations.AddField(model_name="workflowstep", name="fallback_actor_field", field=models.CharField(blank=True, max_length=100, null=True)),
        migrations.AddField(model_name="workflowstep", name="fallback_role_ids", field=models.JSONField(blank=True, default=list)),
        migrations.AddField(model_name="workflowstep", name="warning_minutes", field=models.PositiveIntegerField(blank=True, null=True)),
        migrations.AddField(model_name="workflowstep", name="sla_minutes", field=models.PositiveIntegerField(blank=True, null=True)),
        migrations.AddField(
            model_name="workflowstep",
            name="timeout_action",
            field=models.CharField(
                choices=[("notify", "Notify"), ("escalate", "Escalate"), ("auto_approve", "Auto Approve"), ("auto_reject", "Auto Reject")],
                default="notify",
                max_length=32,
            ),
        ),
        migrations.AddField(
            model_name="workflowstep",
            name="escalation_step",
            field=models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.SET_NULL, related_name="escalated_from", to="populate_core.workflowstep"),
        ),
        migrations.AddField(model_name="workflowstep", name="escalation_max_level", field=models.PositiveSmallIntegerField(default=3)),

        migrations.AddField(model_name="workflowtransition", name="from_state", field=models.CharField(blank=True, default="", max_length=64)),
        migrations.AddField(model_name="workflowtransition", name="to_state", field=models.CharField(blank=True, default="", max_length=64)),

        migrations.CreateModel(
            name="WorkflowDefinitionVersion",
            fields=[
                ("id", models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name="ID")),
                ("version", models.PositiveIntegerField()),
                ("snapshot", models.JSONField(default=dict)),
                ("published_at", models.DateTimeField(auto_now_add=True)),
                ("workflow", models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name="versions", to="populate_core.genericworkflow")),
            ],
            options={
                "db_table": "populate_workflow_definition_versions",
                "ordering": ["-version"],
                "unique_together": {("workflow", "version")},
            },
        ),
        migrations.CreateModel(
            name="WorkflowDelegation",
            fields=[
                ("id", models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name="ID")),
                ("delegator_id", models.CharField(db_index=True, max_length=100)),
                ("delegate_id", models.CharField(db_index=True, max_length=100)),
                ("model_name", models.CharField(blank=True, db_index=True, max_length=100, null=True)),
                ("starts_at", models.DateTimeField(blank=True, null=True)),
                ("ends_at", models.DateTimeField(blank=True, null=True)),
                ("is_active", models.BooleanField(db_index=True, default=True)),
                ("status", models.SmallIntegerField(db_index=True, default=1)),
                ("created_at", models.DateTimeField(auto_now_add=True)),
            ],
            options={
                "db_table": "populate_workflow_delegations",
            },
        ),
        migrations.AddIndex(
            model_name="workflowdelegation",
            index=models.Index(fields=["delegator_id", "is_active", "status"], name="wf_del_delegator_idx"),
        ),
        migrations.AddIndex(
            model_name="workflowdelegation",
            index=models.Index(fields=["delegate_id", "is_active", "status"], name="wf_del_delegate_idx"),
        ),
        migrations.CreateModel(
            name="WorkflowInstance",
            fields=[
                ("id", models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name="ID")),
                ("model_name", models.CharField(db_index=True, max_length=100)),
                ("object_id", models.CharField(db_index=True, max_length=100)),
                ("current_step_key", models.CharField(blank=True, default="", max_length=64)),
                ("current_state", models.CharField(db_index=True, max_length=64)),
                ("assigned_actor_id", models.CharField(blank=True, max_length=100, null=True)),
                ("assigned_role_ids", models.JSONField(blank=True, default=list)),
                ("version", models.PositiveIntegerField(default=1)),
                ("started_by_id", models.CharField(blank=True, max_length=100, null=True)),
                ("state", models.CharField(choices=[("active", "Active"), ("completed", "Completed"), ("rejected", "Rejected"), ("cancelled", "Cancelled")], db_index=True, default="active", max_length=20)),
                ("active_record_key", models.CharField(blank=True, max_length=64, null=True, unique=True)),
                ("status", models.SmallIntegerField(db_index=True, default=1)),
                ("created_at", models.DateTimeField(auto_now_add=True)),
                ("updated_at", models.DateTimeField(auto_now=True)),
                ("definition_version", models.ForeignKey(on_delete=django.db.models.deletion.PROTECT, related_name="instances", to="populate_core.workflowdefinitionversion")),
                ("workflow", models.ForeignKey(on_delete=django.db.models.deletion.PROTECT, related_name="instances", to="populate_core.genericworkflow")),
            ],
            options={
                "db_table": "populate_workflow_instances",
            },
        ),
        migrations.AddIndex(
            model_name="workflowinstance",
            index=models.Index(fields=["model_name", "object_id", "state"], name="wf_inst_model_obj_state_idx"),
        ),
        migrations.CreateModel(
            name="WorkflowSlaTimer",
            fields=[
                ("id", models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name="ID")),
                ("step_key", models.CharField(blank=True, default="", max_length=64)),
                ("sla_due_at", models.DateTimeField(blank=True, db_index=True, null=True)),
                ("warning_at", models.DateTimeField(blank=True, db_index=True, null=True)),
                ("warning_sent_at", models.DateTimeField(blank=True, null=True)),
                ("breached_at", models.DateTimeField(blank=True, null=True)),
                ("paused_at", models.DateTimeField(blank=True, null=True)),
                ("remaining_sla_seconds", models.PositiveIntegerField(blank=True, null=True)),
                ("remaining_warning_seconds", models.PositiveIntegerField(blank=True, null=True)),
                ("total_paused_seconds", models.PositiveIntegerField(default=0)),
                ("cancelled_at", models.DateTimeField(blank=True, null=True)),
                ("escalation_level", models.PositiveSmallIntegerField(default=0)),
                ("state", models.CharField(choices=[("active", "Active"), ("paused", "Paused"), ("completed", "Completed"), ("cancelled", "Cancelled"), ("exhausted", "Exhausted")], db_index=True, default="active", max_length=20)),
                ("status", models.SmallIntegerField(db_index=True, default=1)),
                ("created_at", models.DateTimeField(auto_now_add=True)),
                ("updated_at", models.DateTimeField(auto_now=True)),
                ("instance", models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name="timers", to="populate_core.workflowinstance")),
            ],
            options={
                "db_table": "populate_workflow_sla_timers",
            },
        ),
        migrations.AddIndex(
            model_name="workflowslatimer",
            index=models.Index(fields=["state", "warning_sent_at", "warning_at"], name="wf_timer_warn_idx"),
        ),
        migrations.AddIndex(
            model_name="workflowslatimer",
            index=models.Index(fields=["state", "breached_at", "sla_due_at"], name="wf_timer_breach_idx"),
        ),
        migrations.CreateModel(
            name="WorkflowIdempotencyRecord",
            fields=[
                ("id", models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name="ID")),
                ("actor_id", models.CharField(max_length=100)),
                ("idempotency_key", models.CharField(max_length=128)),
                ("request_hash", models.CharField(max_length=64)),
                ("response_snapshot", models.JSONField(default=dict)),
                ("created_at", models.DateTimeField(auto_now_add=True)),
                ("instance", models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name="idempotency_records", to="populate_core.workflowinstance")),
            ],
            options={
                "db_table": "populate_workflow_idempotency_records",
            },
        ),
        migrations.AddConstraint(
            model_name="workflowidempotencyrecord",
            constraint=models.UniqueConstraint(fields=("instance", "actor_id", "idempotency_key"), name="uniq_wf_idem_inst_actor_key"),
        ),
    ]
