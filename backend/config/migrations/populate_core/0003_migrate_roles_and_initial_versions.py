"""
Idempotent data migration for upgrading v1.0.3 workflows to v1.1.0:
1. Migrates legacy actor_criteria['roles'] / 'allowed_roles' strings to multi-role `role_ids`.
2. Keeps unmapped steps active (`status=1`) with `is_mapped=False` and `mapping_error` (fail closed; never skipped).
3. Sets `initial_state` for existing workflows (lowest `from_status` transition or empty if none).
4. Backfills `step_key`, `from_state`, `to_state`, and `active_match_key`.
5. Publishes an initial WorkflowDefinitionVersion (v1) for every valid workflow (no unmapped steps + initial_state set).
   Refuses to publish workflows with unmapped steps or missing initial_state and logs/reports them.
"""
import logging
from typing import Any

from django.db import migrations
from populate_core.conf import conf
from populate_core.modules.workflows.models import compute_active_match_key

logger = logging.getLogger("populate_core.workflows.migration")


def _resolve_role_lookup(apps: Any) -> dict[str, Any]:
    role_target = conf.get("ROLE_MODEL")
    if not role_target or "." not in str(role_target):
        return {}
    app_label, model_name = str(role_target).split(".", 1)
    try:
        role_model = apps.get_model(app_label, model_name)
    except LookupError:
        return {}

    lookup: dict[str, Any] = {}
    field_names = {f.name for f in role_model._meta.fields}
    for role in role_model.objects.all():
        for attr in ("name", "slug", "code"):
            if attr in field_names:
                val = getattr(role, attr, None)
                if val is not None and str(val).strip():
                    lookup[str(val).strip().lower()] = role.pk
    return lookup


def migrate_v1_0_3_to_v1_1_0(apps: Any, schema_editor: Any) -> dict[str, Any]:
    """
    Callable migration function returning a structured upgrade report:
    {
        "mapped_steps": [...],
        "unmapped_steps": [...],
        "published_workflows": [...],
        "skipped_workflows": [...],
    }
    """
    GenericWorkflow = apps.get_model("populate_core", "GenericWorkflow")
    WorkflowStep = apps.get_model("populate_core", "WorkflowStep")
    WorkflowTransition = apps.get_model("populate_core", "WorkflowTransition")
    WorkflowDefinitionVersion = apps.get_model("populate_core", "WorkflowDefinitionVersion")

    role_lookup = _resolve_role_lookup(apps)
    report: dict[str, Any] = {
        "mapped_steps": [],
        "unmapped_steps": [],
        "published_workflows": [],
        "skipped_workflows": [],
    }

    # 1. Backfill transition string states
    for t in WorkflowTransition.objects.all():
        changed = False
        if not t.from_state:
            t.from_state = str(t.from_status)
            changed = True
        if not t.to_state:
            t.to_state = str(t.to_status)
            changed = True
        if changed:
            t.save(update_fields=["from_state", "to_state"])

    # 2. Backfill step_key & migrate legacy role names -> numeric role_ids
    for step in WorkflowStep.objects.all().order_by("workflow_id", "step_order", "id"):
        changed_fields: list[str] = []
        if not step.step_key:
            step.step_key = f"step_{step.step_order}"
            changed_fields.append("step_key")

        criteria = dict(step.actor_criteria or {})
        legacy_roles = list(criteria.get("roles") or []) + list(criteria.get("allowed_roles") or [])
        if legacy_roles:
            mapped_ids: list[Any] = list(step.role_ids or [])
            missing: list[str] = []
            for rname in legacy_roles:
                key = str(rname).strip().lower()
                if key in role_lookup:
                    rid = role_lookup[key]
                    if rid not in mapped_ids:
                        mapped_ids.append(rid)
                else:
                    missing.append(str(rname))

            step.role_ids = mapped_ids
            changed_fields.append("role_ids")

            if missing:
                # NEVER deactivate unmapped steps (that would skip approval!). Keep active & fail closed.
                step.is_mapped = False
                step.mapping_error = f"Unmapped legacy roles: {', '.join(missing)}"
                changed_fields.extend(["is_mapped", "mapping_error"])
                report["unmapped_steps"].append({
                    "workflow_id": step.workflow_id,
                    "step_id": step.pk,
                    "step_key": step.step_key,
                    "unmapped_roles": missing,
                })
                logger.warning(
                    f"[WorkflowMigration] Unmapped step kept active (fail-closed): "
                    f"workflow_id={step.workflow_id} step_key='{step.step_key}' name='{step.name}' "
                    f"missing_roles={missing}"
                )
            else:
                step.is_mapped = True
                step.mapping_error = None
                criteria.pop("roles", None)
                criteria.pop("allowed_roles", None)
                step.actor_criteria = criteria
                changed_fields.extend(["is_mapped", "mapping_error", "actor_criteria"])
                report["mapped_steps"].append({
                    "workflow_id": step.workflow_id,
                    "step_id": step.pk,
                    "step_key": step.step_key,
                    "role_ids": mapped_ids,
                })

        if changed_fields:
            step.save(update_fields=list(dict.fromkeys(changed_fields)))

    # 3. Backfill initial_state, active_match_key, and publish initial WorkflowDefinitionVersion
    for wf in GenericWorkflow.objects.all().order_by("id"):
        wf_changed: list[str] = []
        if wf.is_active and wf.status == 1:
            expected_key = compute_active_match_key(wf.model_name, wf.match_conditions)
            if wf.active_match_key != expected_key:
                wf.active_match_key = expected_key
                wf_changed.append("active_match_key")
        elif wf.active_match_key is not None:
            wf.active_match_key = None
            wf_changed.append("active_match_key")

        if not (wf.initial_state or "").strip():
            first_t = (
                WorkflowTransition.objects.filter(workflow_id=wf.pk, status=1)
                .order_by("from_status", "id")
                .first()
            )
            if first_t is not None:
                wf.initial_state = first_t.from_state or str(first_t.from_status)
                wf_changed.append("initial_state")

        if wf_changed:
            wf.save(update_fields=list(dict.fromkeys(wf_changed)))

        # Skip if already has a published version
        if WorkflowDefinitionVersion.objects.filter(workflow_id=wf.pk).exists():
            continue

        if not (wf.initial_state or "").strip():
            report["skipped_workflows"].append({
                "workflow_id": wf.pk,
                "name": wf.name,
                "reason": "MISSING_INITIAL_STATE",
            })
            logger.warning(f"[WorkflowMigration] Skipped publishing '{wf.name}': missing initial_state.")
            continue

        unmapped = list(WorkflowStep.objects.filter(workflow_id=wf.pk, status=1, is_mapped=False))
        if unmapped:
            report["skipped_workflows"].append({
                "workflow_id": wf.pk,
                "name": wf.name,
                "reason": "UNMAPPED_STEPS",
                "unmapped_steps": [s.step_key or f"step_{s.step_order}" for s in unmapped],
            })
            logger.warning(f"[WorkflowMigration] Skipped publishing '{wf.name}': contains unmapped steps.")
            continue

        # Build immutable snapshot directly from migration historical models
        active_steps = list(WorkflowStep.objects.filter(workflow_id=wf.pk, status=1).order_by("step_order", "id"))
        pk_to_key = {s.pk: (s.step_key or f"step_{s.step_order}") for s in active_steps}
        steps_data: dict[str, dict[str, Any]] = {}
        ordered_keys: list[str] = []
        for s in active_steps:
            skey = pk_to_key[s.pk]
            ordered_keys.append(skey)
            steps_data[skey] = {
                "step_key": skey,
                "step_order": s.step_order,
                "name": s.name,
                "required_capability": s.required_capability,
                "role_ids": list(s.role_ids or []),
                "is_mapped": bool(s.is_mapped),
                "mapping_error": s.mapping_error,
                "resolver_key": s.resolver_key or "default",
                "actor_criteria": dict(s.actor_criteria or {}),
                "actor_field": s.actor_field,
                "fallback_actor_field": s.fallback_actor_field,
                "fallback_role_ids": list(s.fallback_role_ids or []),
                "prevent_self_approval": bool(s.prevent_self_approval),
                "owner_field": s.owner_field or "owner_id",
                "timeout_hours": s.timeout_hours,
                "warning_minutes": s.warning_minutes,
                "sla_minutes": s.sla_minutes,
                "timeout_action": s.timeout_action or "notify",
                "escalation_step_key": pk_to_key.get(s.escalation_step_id) if s.escalation_step_id else None,
                "escalation_max_level": s.escalation_max_level,
            }

        transitions_data = [
            {
                "from_status": t.from_status,
                "to_status": t.to_status,
                "from_state": t.from_state or str(t.from_status),
                "to_state": t.to_state or str(t.to_status),
                "action_intent": t.action_intent,
                "required_capability": t.required_capability,
                "requires_superadmin": bool(t.requires_superadmin),
            }
            for t in WorkflowTransition.objects.filter(workflow_id=wf.pk, status=1).order_by("id")
        ]

        WorkflowDefinitionVersion.objects.create(
            workflow_id=wf.pk,
            version=1,
            snapshot={
                "workflow_name": wf.name,
                "model_name": wf.model_name,
                "initial_state": wf.initial_state,
                "calendar_key": wf.calendar_key or "default",
                "step_order": ordered_keys,
                "steps": steps_data,
                "transitions": transitions_data,
            },
        )
        wf.version = 1
        wf.save(update_fields=["version"])
        report["published_workflows"].append({"workflow_id": wf.pk, "name": wf.name, "version": 1})

    return report


class Migration(migrations.Migration):
    dependencies = [
        ("populate_core", "0002_workflow_engine_v1_1"),
    ]

    operations = [
        migrations.RunPython(migrate_v1_0_3_to_v1_1_0, migrations.RunPython.noop),
    ]
