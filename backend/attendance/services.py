import datetime
import math
from zoneinfo import ZoneInfo
from django.db import models, transaction
from django.utils import timezone
from populate_core.registry import BaseService, register_service
from populate_core.response.exceptions import AuthorizationError, ValidationError

_CLIENT_DERIVED_ATTENDANCE_FIELDS = (
    "check_in", "check_out", "check_in_at", "check_out_at",
    "work_hours", "overtime_hours",
    "checkIn", "checkOut", "workHours", "overtimeHours",
    "rules_snapshot", "policy", "policy_id", "shift", "shift_id",
    "rulesSnapshot", "policyId", "shiftId",
)


def _get_tenant_tz(context, employee=None):
    tz_name = "Asia/Kolkata"
    branch_tz = getattr(getattr(employee, "branch", None), "timezone", None) if employee else None
    if branch_tz:
        tz_name = branch_tz
    else:
        tenant_id = getattr(context, "tenant_id", None)
        if tenant_id:
            try:
                from control_plane.models import Tenant
                tenant = Tenant.objects.using("default").filter(tenant_id=tenant_id).only("settings").first()
                if tenant and isinstance(tenant.settings, dict) and tenant.settings.get("timezone"):
                    tz_name = tenant.settings["timezone"]
            except Exception:
                pass
    try:
        return ZoneInfo(tz_name)
    except Exception:
        return ZoneInfo("UTC")


def _combine_local_dt(date_val, time_val, tenant_tz):
    naive = datetime.datetime.combine(date_val, time_val)
    return naive.replace(tzinfo=tenant_tz)


def _safe_week_off_days(raw_value):
    """Normalizes week_off_days while preserving intentional [] (7-day workweek)."""
    if raw_value is None:
        return [6]
    if isinstance(raw_value, list):
        valid = []
        for item in raw_value:
            if isinstance(item, bool):
                continue
            if isinstance(item, int) and 0 <= item <= 6 and item not in valid:
                valid.append(item)
        return valid
    return [6]


def _build_rules_snapshot(policy, shift):
    """Freezes effective policy & shift thresholds for a single attendance date."""
    raw_week_off = getattr(policy, "week_off_days", None) if policy else None
    return {
        "policy_id": policy.id if policy else None,
        "policy_name": policy.name if policy else None,
        "shift_id": shift.id if shift else None,
        "shift_name": shift.name if shift else None,
        "shift_start": shift.start_time.strftime("%H:%M:%S") if shift and shift.start_time else "09:00:00",
        "shift_end": shift.end_time.strftime("%H:%M:%S") if shift and shift.end_time else "18:00:00",
        "grace_period_mins": (
            int(shift.grace_period_mins)
            if shift and shift.grace_period_mins is not None
            else (int(policy.grace_period_mins) if policy else 15)
        ),
        "half_day_threshold_hours": float(policy.half_day_threshold_hours) if policy else 4.0,
        "full_day_threshold_hours": float(policy.full_day_threshold_hours) if policy else 8.0,
        "overtime_enabled": bool(getattr(policy, "overtime_enabled", True)) if policy else True,
        "overtime_multiplier": float(getattr(policy, "overtime_multiplier", 1.5)) if policy else 1.5,
        "late_permission_offset_enabled": bool(getattr(policy, "late_permission_offset_enabled", False)) if policy else False,
        "week_off_days": _safe_week_off_days(raw_week_off),
    }


def _resolve_policy_and_shift(employee, target_date):
    from django.contrib.auth import get_user_model
    from .models import AttendancePolicy, PolicyAssignment, Shift, ShiftAssignment

    emp_obj = employee
    emp_id = None
    if employee is not None:
        if isinstance(employee, int) or (isinstance(employee, str) and employee.isdigit()):
            emp_id = int(employee)
            emp_obj = get_user_model().objects.filter(pk=emp_id).only(
                "id", "department_id", "role_id", "designation_id"
            ).first()
        else:
            emp_id = getattr(employee, "id", None)

    policy = None
    if target_date is not None:
        scope_q = models.Q(scope_type="company", scope_id__isnull=True)
        if emp_obj is not None:
            if getattr(emp_obj, "id", None):
                scope_q |= models.Q(scope_type="employee", scope_id=emp_obj.id)
            if getattr(emp_obj, "designation_id", None):
                scope_q |= models.Q(scope_type="designation", scope_id=emp_obj.designation_id)
            if getattr(emp_obj, "role_id", None):
                scope_q |= models.Q(scope_type="role", scope_id=emp_obj.role_id)
            if getattr(emp_obj, "department_id", None):
                scope_q |= models.Q(scope_type="department", scope_id=emp_obj.department_id)
        pa = (
            PolicyAssignment.objects.select_related("policy")
            .filter(
                scope_q,
                is_active=True,
                status=1,
                policy__status=1,
                effective_from__lte=target_date,
            )
            .filter(models.Q(effective_to__isnull=True) | models.Q(effective_to__gte=target_date))
            .order_by("-priority", "-effective_from", "-id")
            .first()
        )
        if pa:
            policy = pa.policy

    if policy is None:
        policy = AttendancePolicy.objects.filter(status=1).order_by("-id").first()

    shift = None
    if emp_id is not None and target_date is not None:
        assign = (
            ShiftAssignment.objects.select_related("shiftId")
            .filter(
                employeeId_id=emp_id,
                is_active=True,
                status=1,
                start_date__lte=target_date,
            )
            .filter(models.Q(end_date__isnull=True) | models.Q(end_date__gte=target_date))
            .order_by("-start_date", "-id")
            .first()
        )
        if assign:
            shift = assign.shiftId
    if shift is None:
        shift = Shift.objects.filter(is_active=True, status=1).order_by("id").first()
    return policy, shift


def _parse_hhmm_time(val):
    if isinstance(val, datetime.time):
        return val
    if not isinstance(val, str):
        return None
    s = val.strip()
    for fmt in ("%H:%M:%S", "%H:%M"):
        try:
            return datetime.datetime.strptime(s[:8], fmt).time()
        except ValueError:
            continue
    return None


def _validate_punch_within_shift_window(context, emp_ref, target_date, shift, att=None):
    if not shift or not getattr(shift, "start_time", None) or not getattr(shift, "end_time", None):
        return
    if isinstance(target_date, str):
        target_date = datetime.date.fromisoformat(target_date[:10])
    tenant_tz = _get_tenant_tz(context)
    now_local = timezone.now().astimezone(tenant_tz)
    start_t = shift.start_time
    end_t = shift.end_time
    end_date = target_date + datetime.timedelta(days=1) if end_t < start_t else target_date
    shift_end_dt = datetime.datetime.combine(end_date, end_t, tzinfo=tenant_tz)
    if now_local > shift_end_dt:
        if att is not None and not getattr(att, "check_in", None) and getattr(att, "status", None) != "Absent":
            att.status = "Absent"
            att.save(update_fields=["status"])
        raise ValidationError(
            f"Shift window ({start_t.strftime('%H:%M')}–{end_t.strftime('%H:%M')}) has already ended. "
            f"Today is marked Absent; submit a regularization request if you worked."
        )


def _validate_regularization_against_shift(emp_ref, req_date, req_in_val, req_out_val):
    if isinstance(req_date, str):
        req_date = datetime.date.fromisoformat(req_date[:10])
    policy, shift = _resolve_policy_and_shift(emp_ref, req_date)
    if not shift or not getattr(shift, "start_time", None) or not getattr(shift, "end_time", None):
        return
    req_in = _parse_hhmm_time(req_in_val)
    req_out = _parse_hhmm_time(req_out_val)
    if not req_in or not req_out:
        return
    grace_mins = int(
        shift.grace_period_mins
        if getattr(shift, "grace_period_mins", None) is not None
        else (getattr(policy, "grace_period_mins", 15) or 15)
    )
    start_t = shift.start_time
    end_t = shift.end_time
    is_overnight = end_t < start_t
    shift_start_dt = datetime.datetime.combine(req_date, start_t)
    max_in_dt = shift_start_dt + datetime.timedelta(minutes=grace_mins)
    shift_end_dt = datetime.datetime.combine(
        req_date + (datetime.timedelta(days=1) if is_overnight else datetime.timedelta(0)),
        end_t,
    )
    req_in_dt = datetime.datetime.combine(req_date, req_in)
    req_out_dt = datetime.datetime.combine(
        req_date + (datetime.timedelta(days=1) if (is_overnight and req_out < req_in) else datetime.timedelta(0)),
        req_out,
    )
    if req_in_dt > max_in_dt:
        raise ValidationError(
            f"Check-in time ({req_in.strftime('%H:%M')}) is later than your shift start "
            f"({start_t.strftime('%H:%M')} + {grace_mins}m grace). Shift window: {start_t.strftime('%H:%M')}–{end_t.strftime('%H:%M')}."
        )
    if req_out_dt < shift_end_dt:
        raise ValidationError(
            f"Check-out time ({req_out.strftime('%H:%M')}) is earlier than your shift end "
            f"({end_t.strftime('%H:%M')}). Shift window: {start_t.strftime('%H:%M')}–{end_t.strftime('%H:%M')}."
        )


def _haversine_meters(lat1, lon1, lat2, lon2):
    r = 6371000.0
    phi1, phi2 = math.radians(lat1), math.radians(lat2)
    dphi = math.radians(lat2 - lat1)
    dlam = math.radians(lon2 - lon1)
    a = math.sin(dphi / 2) ** 2 + math.cos(phi1) * math.cos(phi2) * math.sin(dlam / 2) ** 2
    return 2 * r * math.atan2(math.sqrt(a), math.sqrt(1 - a))


def _is_wfh_exempt(employee, target_date, att_status=None):
    if str(att_status or "").strip().lower() == "work from home":
        return True
    if not employee or not target_date:
        return False
    try:
        from .models import WFHRequest
        return WFHRequest.objects.filter(
            employeeId=employee,
            status="Approved",
            startDate__lte=target_date,
            endDate__gte=target_date,
        ).exists()
    except Exception:
        return False


def _validate_geofence(policy, loc, employee=None, target_date=None, att_status=None):
    """
    Validates location against AttendancePolicy geo-fence settings.
    - Rejects NaN, Inf, and out-of-range coordinates (-90..90, -180..180).
    - Fails safe (blocks) if strict_block=True and office coords/radius are invalid.
    - Exempts approved Work From Home employees.
    """
    if not policy or not getattr(policy, "geo_fence_enabled", False):
        return
    if not getattr(policy, "geo_fence_strict_block", False):
        return
    if _is_wfh_exempt(employee, target_date, att_status=att_status):
        return

    office_lat = getattr(policy, "office_latitude", None)
    office_lon = getattr(policy, "office_longitude", None)
    if office_lat is None or office_lon is None:
        raise ValidationError(
            "Geo-fence strict mode is enabled, but office coordinates are not configured. Contact your administrator."
        )

    try:
        o_lat = float(office_lat)
        o_lon = float(office_lon)
        radius = float(getattr(policy, "geo_fence_radius_meters", 200))
    except (TypeError, ValueError):
        raise ValidationError(
            "Geo-fence policy settings are invalid. Contact your administrator."
        )

    if not (math.isfinite(o_lat) and math.isfinite(o_lon) and math.isfinite(radius) and radius > 0):
        raise ValidationError(
            "Geo-fence policy settings are invalid (radius must be positive). Contact your administrator."
        )

    if not isinstance(loc, dict):
        raise ValidationError(
            "Location is required to punch in or out for your organization. Please allow location access and try again."
        )
    raw_lat = loc.get("latitude")
    raw_lon = loc.get("longitude")
    if raw_lat is None or raw_lon is None:
        raise ValidationError(
            "Location is required to punch in or out for your organization. Please enable location services and try again."
        )
    try:
        lat = float(raw_lat)
        lon = float(raw_lon)
    except (TypeError, ValueError):
        raise ValidationError("Invalid location coordinates received. Please try again.")

    if not (math.isfinite(lat) and math.isfinite(lon) and -90.0 <= lat <= 90.0 and -180.0 <= lon <= 180.0):
        raise ValidationError("Invalid location coordinates received. Please enable accurate location services and try again.")

    distance = _haversine_meters(lat, lon, o_lat, o_lon)
    if not math.isfinite(distance) or distance > radius:
        raise ValidationError(
            f"You are {int(round(distance))}m away from the office. Punch is restricted to within {int(round(radius))}m."
        )


def _sync_attendance_from_punches(att, tenant_tz):
    from .models import AttendancePunch
    punches = list(AttendancePunch.objects.filter(attendance=att, status=1).order_by("check_in"))
    if not punches:
        return att

    work_punches = [p for p in punches if getattr(p, "punch_type", "work") != "break"]
    first_in = work_punches[0].check_in if work_punches else punches[0].check_in
    closed_work_outs = [p.check_out for p in work_punches if p.check_out is not None]
    has_open = any(p.is_open for p in punches)
    last_out = None if has_open else (closed_work_outs[-1] if closed_work_outs else None)
    total_seconds = sum(
        (p.check_out - p.check_in).total_seconds()
        for p in work_punches
        if p.check_out is not None and p.check_out >= p.check_in
    )

    work_hours = round(total_seconds / 3600.0, 2)
    snapshot = att.rules_snapshot if isinstance(att.rules_snapshot, dict) and att.rules_snapshot else None
    update_fields = ["check_in", "check_out", "check_in_at", "check_out_at", "work_hours", "overtime_hours"]

    if snapshot is None:
        policy, shift = _resolve_policy_and_shift(att.employee, att.date)
        snapshot = _build_rules_snapshot(policy, shift)
        att.policy = policy
        att.shift = shift
        att.rules_snapshot = snapshot
        update_fields.extend(["policy", "shift", "rules_snapshot"])

    full_day_hrs = float(snapshot.get("full_day_threshold_hours", 8.0))
    half_day_hrs = float(snapshot.get("half_day_threshold_hours", 4.0))
    overtime_enabled = bool(snapshot.get("overtime_enabled", True))

    overtime_hours = (
        max(0.0, round(work_hours - full_day_hrs, 2))
        if (last_out and overtime_enabled)
        else 0.0
    )

    if last_out and att.status not in ("On Leave", "Work From Home"):
        if work_hours <= 0:
            att.status = "Absent"
        elif work_hours < half_day_hrs:
            att.status = "Half Day"
        else:
            att.status = "Present"
        update_fields.append("status")

    # Execute Late-Penalty-to-LOP / Permission Offset when policy enables it
    if first_in and snapshot.get("late_permission_offset_enabled") and att.status not in ("On Leave", "Work From Home"):
        try:
            ci_local = first_in.astimezone(tenant_tz) if timezone.is_aware(first_in) else first_in
            shift_start_str = str(snapshot.get("shift_start") or "09:00:00")[:8]
            shift_start_t = datetime.time.fromisoformat(shift_start_str)
            grace_m = int(snapshot.get("grace_period_mins") or 0)
            cutoff_dt = datetime.datetime.combine(att.date, shift_start_t, tzinfo=tenant_tz) + datetime.timedelta(minutes=grace_m)
            if ci_local > cutoff_dt:
                late_mins = int(round((ci_local - cutoff_dt).total_seconds() / 60.0))
                if late_mins > 0 and not isinstance(snapshot.get("late_offset_applied"), dict):
                    from .models import PermissionBalance, PermissionTransaction
                    already_offset = PermissionTransaction.objects.filter(
                        employee=att.employee,
                        date=att.date,
                        type="LATE_CHECKIN",
                        lifecycle_status=1,
                    ).exists()
                    if not already_offset:
                        quota_hrs = float(snapshot.get("permission_quota_hours") or 2.0)
                        late_hrs = round(late_mins / 60.0, 4)
                        with transaction.atomic():
                            bal = (
                                PermissionBalance.objects.select_for_update()
                                .filter(employee=att.employee, month=att.date.month, year=att.date.year, status=1)
                                .first()
                            )
                            if bal is None:
                                bal = PermissionBalance.objects.create(
                                    employee=att.employee,
                                    month=att.date.month,
                                    year=att.date.year,
                                    granted_hours=quota_hrs,
                                    used_hours=0.0,
                                    remaining_hours=quota_hrs,
                                    status=1,
                                )
                            remaining_hrs = max(
                                0.0,
                                float(bal.granted_hours or 0.0)
                                + float(bal.carried_forward_hours or 0.0)
                                - float(bal.used_hours or 0.0)
                                - float(bal.expired_hours or 0.0),
                            )
                            if remaining_hrs >= late_hrs:
                                PermissionTransaction.objects.create(
                                    employee=att.employee,
                                    date=att.date,
                                    duration_minutes=late_mins,
                                    type="LATE_CHECKIN",
                                    status="AutoConsumed",
                                    remarks=f"Auto-offset late arrival ({late_mins}m)",
                                    lifecycle_status=1,
                                )
                                bal.used_hours = round(float(bal.used_hours or 0.0) + late_hrs, 4)
                                bal.remaining_hours = round(max(0.0, remaining_hrs - late_hrs), 4)
                                bal.save(update_fields=["used_hours", "remaining_hours"])
                                snapshot["late_offset_applied"] = {"minutes": late_mins, "mode": "permission"}
                            else:
                                snapshot["late_offset_applied"] = {"minutes": late_mins, "mode": "lop_half_day"}
                                if last_out and att.status == "Present":
                                    att.status = "Half Day"
                                    if "status" not in update_fields:
                                        update_fields.append("status")
                            att.rules_snapshot = snapshot
                            if "rules_snapshot" not in update_fields:
                                update_fields.append("rules_snapshot")
        except Exception as exc:
            import logging
            logging.getLogger(__name__).warning("Late permission offset failed for att #%s: %s", att.pk, exc)

    att.check_in_at = first_in
    att.check_out_at = last_out
    att.check_in = first_in.astimezone(tenant_tz).time()
    att.check_out = last_out.astimezone(tenant_tz).time() if last_out else None
    att.work_hours = work_hours
    att.overtime_hours = overtime_hours
    att.save(update_fields=update_fields)
    return att


def _coerce_lock_date(raw_val, field_name="date"):
    if raw_val is None:
        return None
    if isinstance(raw_val, datetime.datetime):
        return timezone.localtime(raw_val).date() if timezone.is_aware(raw_val) else raw_val.date()
    if isinstance(raw_val, datetime.date):
        return raw_val
    return _parse_iso_date(raw_val, field_name)


def _resolve_employee_dept_id(employee):
    if employee is None:
        return None
    if hasattr(employee, "department_id"):
        return employee.department_id
    if isinstance(employee, dict):
        employee = employee.get("id") or employee.get("pk")
    if isinstance(employee, str):
        employee = employee.strip()
        if not employee.isdigit():
            return None
        employee = int(employee)
    if isinstance(employee, int):
        from django.contrib.auth import get_user_model
        return (
            get_user_model()
            .objects.filter(pk=employee)
            .values_list("department_id", flat=True)
            .first()
        )
    return None


def _find_active_attendance_lock(start_date, end_date=None, employee=None, department_id=None, tenant_id=None):
    from .models import AttendanceLock

    s_date = _coerce_lock_date(start_date, "start_date")
    if s_date is None:
        return None
    e_date = _coerce_lock_date(end_date, "end_date") if end_date is not None else s_date
    if e_date is None:
        e_date = s_date
    lo, hi = (s_date, e_date) if s_date <= e_date else (e_date, s_date)

    dept_id = department_id if department_id is not None else _resolve_employee_dept_id(employee)
    qs = AttendanceLock.objects.filter(
        status=1,
        is_active=True,
        start_date__lte=hi,
        end_date__gte=lo,
    )
    if tenant_id:
        qs = qs.filter(models.Q(tenant_id=str(tenant_id)) | models.Q(tenant_id__isnull=True))
    if dept_id is not None:
        qs = qs.filter(models.Q(department__isnull=True) | models.Q(department_id=dept_id))
    else:
        qs = qs.filter(department__isnull=True)
    return qs.order_by("start_date", "id").first()


def _assert_attendance_unlocked(
    start_date,
    end_date=None,
    employee=None,
    department_id=None,
    context=None,
    tenant_id=None,
):
    resolved_tenant = tenant_id if tenant_id is not None else getattr(context, "tenant_id", None)
    lock = _find_active_attendance_lock(
        start_date,
        end_date=end_date,
        employee=employee,
        department_id=department_id,
        tenant_id=resolved_tenant,
    )
    if lock is not None:
        reason_suffix = f" ({lock.reason})" if lock.reason else ""
        raise ValidationError(
            f"Attendance is locked for {lock.start_date} to {lock.end_date}{reason_suffix}. "
            f"Unlock the period before making changes."
        )


@register_service("attendance")
class AttendanceService(BaseService):
    def check_permission(self, context):
        if getattr(context, "is_superadmin", False):
            return True
        if not getattr(context, "user", None) or not getattr(context.user, "is_authenticated", False):
            return False
        return None

    def get_policy_scope(self, context):
        if getattr(context, "is_superadmin", False):
            return models.Q()

        from populate_core.policy.engine import PolicyEngine
        if PolicyEngine.has_capability(context, "attendance.all"):
            return models.Q()

        return (
            models.Q(employee=context.user)
            | models.Q(employee__reporting_manager=context.user)
            | models.Q(employee__team_lead=context.user)
        )

    def before_create(self, context, data):
        punch_action = data.pop("punchAction", None) or data.pop("punch_action", None)
        has_checkin_intent = (punch_action == "check_in") or ("checkIn" in data) or ("check_in" in data)
        loc = data.get("location") if isinstance(data.get("location"), dict) else {}

        if "workType" in data and "work_type" not in data:
            data["work_type"] = data.pop("workType")

        for k in _CLIENT_DERIVED_ATTENDANCE_FIELDS:
            data.pop(k, None)
        for k in ("employeeName", "managerId"):
            data.pop(k, None)

        if not getattr(context, "is_superadmin", False):
            data["employee_id"] = context.user.id
        else:
            raw_emp = data.get("employee_id")
            if raw_emp is None or (isinstance(raw_emp, str) and not raw_emp.strip()):
                raw_emp = data.get("employee")
            if raw_emp is not None and str(raw_emp).strip() != "":
                data["employee_id"] = raw_emp.id if hasattr(raw_emp, "id") else raw_emp
            else:
                data.pop("employee_id", None)

        target_date = data.get("date")
        if not target_date:
            target_date = timezone.now().astimezone(_get_tenant_tz(context)).date()
        emp_ref = data.get("employee_id") or getattr(context.user, "id", None)
        _assert_attendance_unlocked(target_date, employee=emp_ref, context=context)

        if has_checkin_intent:
            if isinstance(target_date, str):
                target_date = datetime.date.fromisoformat(target_date[:10])
            policy, shift = _resolve_policy_and_shift(emp_ref, target_date)
            _validate_punch_within_shift_window(context, emp_ref, target_date, shift)
            _validate_geofence(policy, loc, employee=emp_ref, target_date=target_date, att_status=data.get("status"))

        context.metadata["_pending_punch_action"] = "check_in" if has_checkin_intent else None
        context.metadata["_pending_punch_loc"] = loc
        return data

    def after_create(self, context, instance):
        if context.metadata.get("_pending_punch_action") == "check_in":
            from .models import Attendance, AttendancePunch
            tenant_tz = _get_tenant_tz(context)
            loc = context.metadata.get("_pending_punch_loc") or {}
            with transaction.atomic():
                att = Attendance.objects.select_for_update().get(pk=instance.pk)
                if AttendancePunch.objects.filter(attendance=att, is_open=True).exists():
                    raise ValueError("An open punch session already exists. Please check out first.")
                AttendancePunch.objects.create(
                    attendance=att,
                    tenant_id=getattr(context, "tenant_id", None),
                    check_in=timezone.now(),
                    punch_type="work",
                    is_open=True,
                    check_in_location=loc,
                )
                _sync_attendance_from_punches(att, tenant_tz)

        manual_corr = context.metadata.get("_manual_correction")
        if isinstance(manual_corr, dict):
            from .models import Attendance, AttendancePunch
            tenant_tz = _get_tenant_tz(context, employee=instance.employee)
            with transaction.atomic():
                att = Attendance.objects.select_for_update().get(pk=instance.pk)
                snap = dict(att.rules_snapshot) if isinstance(att.rules_snapshot, dict) else {}
                edits = list(snap.get("manual_edits") or [])
                prev_ci = att.check_in.strftime("%H:%M") if att.check_in else None
                prev_co = att.check_out.strftime("%H:%M") if att.check_out else None
                prev_hrs = float(att.work_hours or 0.0)
                prev_status = att.status

                ci_str = str(manual_corr.get("check_in") or "").strip()
                co_str = str(manual_corr.get("check_out") or "").strip()
                ci_t = datetime.time.fromisoformat(ci_str[:8]) if ci_str else att.check_in
                co_t = datetime.time.fromisoformat(co_str[:8]) if co_str else att.check_out

                ci_dt = datetime.datetime.combine(att.date, ci_t, tzinfo=tenant_tz) if ci_t else None
                co_dt = None
                if co_t:
                    end_date = att.date
                    if manual_corr.get("overnight") or (ci_t and co_t <= ci_t):
                        end_date = att.date + datetime.timedelta(days=1)
                    co_dt = datetime.datetime.combine(end_date, co_t, tzinfo=tenant_tz)

                if ci_dt and co_dt and co_dt >= ci_dt:
                    work_hours = round((co_dt - ci_dt).total_seconds() / 3600.0, 2)
                else:
                    work_hours = prev_hrs

                full_hrs = float(snap.get("full_day_threshold_hours") or 8.0)
                overtime_hours = max(0.0, round(work_hours - full_hrs, 2)) if (snap.get("overtime_enabled", True) and co_dt) else 0.0
                actor = getattr(context, "user", None)
                actor_name = (
                    f"{getattr(actor, 'first_name', '')} {getattr(actor, 'last_name', '')}".strip()
                    or getattr(actor, "username", None)
                    or "HR Admin"
                )
                edits.append({
                    "edited_at": timezone.now().isoformat(),
                    "actor_id": getattr(actor, "id", None),
                    "actor_name": actor_name,
                    "reason": manual_corr.get("reason"),
                    "raw_check_in": prev_ci,
                    "raw_check_out": prev_co,
                    "new_check_in": ci_t.strftime("%H:%M") if ci_t else None,
                    "new_check_out": co_t.strftime("%H:%M") if co_t else None,
                    "previous_status": prev_status,
                    "new_status": manual_corr.get("status") or att.status,
                })
                snap["manual_edits"] = edits[-25:]

                att.check_in = ci_t
                att.check_out = co_t
                att.check_in_at = ci_dt
                att.check_out_at = co_dt
                att.work_hours = work_hours
                att.overtime_hours = overtime_hours
                if manual_corr.get("status"):
                    att.status = manual_corr["status"]
                att.rules_snapshot = snap
                att.save(update_fields=[
                    "check_in", "check_out", "check_in_at", "check_out_at",
                    "work_hours", "overtime_hours", "status", "rules_snapshot",
                ])
                # Close any still-open punch session cleanly when HR sets check_out
                if co_dt:
                    AttendancePunch.objects.filter(attendance=att, is_open=True).update(
                        check_out=co_dt, is_open=None
                    )
                instance = att
        return instance

    def before_update(self, context, instance, data):
        _assert_attendance_unlocked(instance.date, employee=instance.employee_id, context=context)
        if isinstance(data, dict):
            new_date = data.get("date") if data.get("date") is not None else instance.date
            new_emp = data.get("employee_id") or data.get("employee") or instance.employee_id
            _assert_attendance_unlocked(new_date, employee=new_emp, context=context)

        punch_action = data.pop("punchAction", None) or data.pop("punch_action", None)
        has_checkin = (punch_action == "check_in") or ("checkIn" in data) or ("check_in" in data)
        has_checkout = (punch_action == "check_out") or ("checkOut" in data) or ("check_out" in data)
        has_start_break = punch_action == "start_break"
        has_end_break = punch_action == "end_break"

        if has_checkin or has_checkout or has_start_break or has_end_break:
            caller_id = getattr(getattr(context, "user", None), "id", None)
            if caller_id is not None and str(getattr(instance, "employee_id", "")) != str(caller_id):
                from populate_core.policy.engine import PolicyEngine
                if not (getattr(context, "is_superadmin", False) or PolicyEngine.has_capability(context, "attendance.all")):
                    raise AuthorizationError("You can only punch in or out for your own attendance record.")
        loc = data.get("location") if isinstance(data.get("location"), dict) else {}
        selfie_url = data.pop("selfie_url", None) or data.pop("selfieUrl", None) or data.pop("selfie", None)
        is_mock_loc = bool(loc.get("isMock") or loc.get("is_mock_location") or data.pop("isMockLocation", False))
        loc_accuracy = loc.get("accuracy")

        if "workType" in data and "work_type" not in data:
            data["work_type"] = data.pop("workType")

        manual_corr = bool(data.pop("manual_correction", False))
        if manual_corr:
            from populate_core.policy.engine import PolicyEngine
            if not (getattr(context, "is_superadmin", False) or PolicyEngine.has_capability(context, "attendance.all")):
                raise AuthorizationError("Only HR or authorized administrators can apply manual attendance corrections.")
            corr_reason = str(data.pop("correction_reason", "") or "").strip()
            if not corr_reason:
                raise ValidationError("A correction reason is required for manual attendance edits.")
            context.metadata["_manual_correction"] = {
                "reason": corr_reason,
                "check_in": data.pop("corrected_check_in", None),
                "check_out": data.pop("corrected_check_out", None),
                "overnight": bool(data.pop("overnight_checkout", False)),
                "status": data.get("status"),
            }
        else:
            data.pop("correction_reason", None)
            data.pop("corrected_check_in", None)
            data.pop("corrected_check_out", None)
            data.pop("overnight_checkout", None)
            context.metadata["_manual_correction"] = None

        for k in _CLIENT_DERIVED_ATTENDANCE_FIELDS:
            data.pop(k, None)
        for k in ("employeeName", "managerId"):
            data.pop(k, None)

        if has_checkin or has_checkout:
            policy, shift = _resolve_policy_and_shift(instance.employee, instance.date)
            if has_checkin:
                _validate_punch_within_shift_window(context, instance.employee, instance.date, shift, att=instance)
                if policy and getattr(policy, "require_selfie_on_punch", False) and not selfie_url:
                    raise ValidationError("A live selfie is required by your attendance policy to punch in.")
            if policy and getattr(policy, "block_mock_gps", False):
                if is_mock_loc or (loc_accuracy is not None and float(loc_accuracy) <= 0):
                    raise ValidationError("Mock or spoofed GPS location detected. Disable mock location to punch.")
            _validate_geofence(policy, loc, employee=instance.employee, target_date=instance.date, att_status=instance.status)

        context.metadata["_pending_selfie_url"] = selfie_url
        context.metadata["_pending_mock_loc"] = is_mock_loc
        context.metadata["_pending_loc_acc"] = float(loc_accuracy) if loc_accuracy is not None else None

        from .models import AttendancePunch
        open_punch = AttendancePunch.objects.filter(attendance=instance, is_open=True).first()
        if has_checkin:
            if open_punch:
                raise ValidationError("An open session already exists. Please check out or resume work first.")
            context.metadata["_pending_punch_action"] = "check_in"
        elif has_checkout:
            if not open_punch:
                raise ValidationError("No open check-in session found to check out.")
            context.metadata["_pending_punch_action"] = "check_out"
        elif has_start_break:
            if not open_punch or getattr(open_punch, "punch_type", "work") != "work":
                raise ValidationError("You can only start a break while punched in and working.")
            context.metadata["_pending_punch_action"] = "start_break"
        elif has_end_break:
            if not open_punch or getattr(open_punch, "punch_type", "work") != "break":
                raise ValidationError("No active break found to resume from.")
            context.metadata["_pending_punch_action"] = "end_break"
        else:
            context.metadata["_pending_punch_action"] = None
        context.metadata["_pending_punch_loc"] = loc
        return data

    def before_delete(self, context, instance):
        _assert_attendance_unlocked(instance.date, employee=instance.employee_id, context=context)

    def after_update(self, context, instance):
        action = context.metadata.get("_pending_punch_action")
        if action in ("check_in", "check_out", "start_break", "end_break"):
            from .models import Attendance, AttendancePunch
            tenant_tz = _get_tenant_tz(context)
            loc = context.metadata.get("_pending_punch_loc") or {}
            now = timezone.now()
            with transaction.atomic():
                att = Attendance.objects.select_for_update().get(pk=instance.pk)
                open_punch = (
                    AttendancePunch.objects.select_for_update()
                    .filter(attendance=att, is_open=True)
                    .first()
                )
                if action == "check_in":
                    if open_punch:
                        raise ValueError("An open session already exists. Please check out first.")
                    AttendancePunch.objects.create(
                        attendance=att,
                        tenant_id=getattr(context, "tenant_id", None),
                        check_in=now,
                        punch_type="work",
                        is_open=True,
                        selfie_url=context.metadata.get("_pending_selfie_url"),
                        is_mock_location=bool(context.metadata.get("_pending_mock_loc", False)),
                        location_accuracy_m=context.metadata.get("_pending_loc_acc"),
                        check_in_location=loc,
                    )
                elif action == "check_out":
                    if not open_punch:
                        raise ValueError("No open check-in session found to check out.")
                    open_punch.check_out = now
                    open_punch.is_open = None
                    open_punch.check_out_location = loc
                    open_punch.save(update_fields=["check_out", "is_open", "check_out_location"])
                elif action == "start_break":
                    if not open_punch or getattr(open_punch, "punch_type", "work") != "work":
                        raise ValueError("No active work session found to pause.")
                    open_punch.check_out = now
                    open_punch.is_open = None
                    open_punch.check_out_location = loc
                    open_punch.save(update_fields=["check_out", "is_open", "check_out_location"])
                    AttendancePunch.objects.create(
                        attendance=att,
                        tenant_id=getattr(context, "tenant_id", None),
                        check_in=now,
                        punch_type="break",
                        is_open=True,
                        check_in_location=loc,
                    )
                elif action == "end_break":
                    if not open_punch or getattr(open_punch, "punch_type", "work") != "break":
                        raise ValueError("No active break found to resume from.")
                    open_punch.check_out = now
                    open_punch.is_open = None
                    open_punch.check_out_location = loc
                    open_punch.save(update_fields=["check_out", "is_open", "check_out_location"])
                    AttendancePunch.objects.create(
                        attendance=att,
                        tenant_id=getattr(context, "tenant_id", None),
                        check_in=now,
                        punch_type="work",
                        is_open=True,
                        selfie_url=context.metadata.get("_pending_selfie_url"),
                        is_mock_location=bool(context.metadata.get("_pending_mock_loc", False)),
                        location_accuracy_m=context.metadata.get("_pending_loc_acc"),
                        check_in_location=loc,
                    )
                _sync_attendance_from_punches(att, tenant_tz)

        manual_corr = context.metadata.get("_manual_correction")
        if isinstance(manual_corr, dict):
            from .models import Attendance, AttendancePunch
            tenant_tz = _get_tenant_tz(context, employee=instance.employee)
            with transaction.atomic():
                att = Attendance.objects.select_for_update().get(pk=instance.pk)
                snap = dict(att.rules_snapshot) if isinstance(att.rules_snapshot, dict) else {}
                edits = list(snap.get("manual_edits") or [])
                prev_ci = att.check_in.strftime("%H:%M") if att.check_in else None
                prev_co = att.check_out.strftime("%H:%M") if att.check_out else None
                prev_hrs = float(att.work_hours or 0.0)
                prev_status = att.status

                ci_str = str(manual_corr.get("check_in") or "").strip()
                co_str = str(manual_corr.get("check_out") or "").strip()
                ci_t = datetime.time.fromisoformat(ci_str[:8]) if ci_str else att.check_in
                co_t = datetime.time.fromisoformat(co_str[:8]) if co_str else att.check_out

                ci_dt = datetime.datetime.combine(att.date, ci_t, tzinfo=tenant_tz) if ci_t else None
                co_dt = None
                if co_t:
                    end_date = att.date
                    if manual_corr.get("overnight") or (ci_t and co_t <= ci_t):
                        end_date = att.date + datetime.timedelta(days=1)
                    co_dt = datetime.datetime.combine(end_date, co_t, tzinfo=tenant_tz)

                if ci_dt and co_dt and co_dt >= ci_dt:
                    work_hours = round((co_dt - ci_dt).total_seconds() / 3600.0, 2)
                else:
                    work_hours = prev_hrs

                full_hrs = float(snap.get("full_day_threshold_hours") or 8.0)
                overtime_hours = max(0.0, round(work_hours - full_hrs, 2)) if (snap.get("overtime_enabled", True) and co_dt) else 0.0
                actor = getattr(context, "user", None)
                actor_name = (
                    f"{getattr(actor, 'first_name', '')} {getattr(actor, 'last_name', '')}".strip()
                    or getattr(actor, "username", None)
                    or "HR Admin"
                )
                edits.append({
                    "edited_at": timezone.now().isoformat(),
                    "actor_id": getattr(actor, "id", None),
                    "actor_name": actor_name,
                    "reason": manual_corr.get("reason"),
                    "raw_check_in": prev_ci,
                    "raw_check_out": prev_co,
                    "new_check_in": ci_t.strftime("%H:%M") if ci_t else None,
                    "new_check_out": co_t.strftime("%H:%M") if co_t else None,
                    "previous_status": prev_status,
                    "new_status": manual_corr.get("status") or att.status,
                })
                snap["manual_edits"] = edits[-25:]

                att.check_in = ci_t
                att.check_out = co_t
                att.check_in_at = ci_dt
                att.check_out_at = co_dt
                att.work_hours = work_hours
                att.overtime_hours = overtime_hours
                if manual_corr.get("status"):
                    att.status = manual_corr["status"]
                att.rules_snapshot = snap
                att.save(update_fields=[
                    "check_in", "check_out", "check_in_at", "check_out_at",
                    "work_hours", "overtime_hours", "status", "rules_snapshot",
                ])
                # Close any still-open punch session cleanly when HR sets check_out
                if co_dt:
                    AttendancePunch.objects.filter(attendance=att, is_open=True).update(
                        check_out=co_dt, is_open=None
                    )
                instance = att
        return instance

    def before_read(self, context, queryset):
        from .models import AttendancePunch, Regularization
        pag = getattr(context, "pagination", None) or {}
        limit = min(int(pag.get("limit", 100) or 100), 500)
        offset = max(int(pag.get("offset", 0) or 0), 0)
        att_ids = list(queryset.values_list("id", flat=True)[offset : offset + limit])
        punches_map = {aid: [] for aid in att_ids}
        reg_map = {}
        if att_ids:
            for p in AttendancePunch.objects.filter(attendance_id__in=att_ids, status=1).order_by("check_in"):
                punches_map.setdefault(p.attendance_id, []).append(p)
            for r in Regularization.objects.filter(attendanceId_id__in=att_ids, status="Approved").order_by("-id"):
                if r.attendanceId_id not in reg_map:
                    reg_map[r.attendanceId_id] = r
        if isinstance(getattr(context, "metadata", None), dict):
            context.metadata["_att_punches_by_id"] = punches_map
            context.metadata["_att_approved_regs_by_id"] = reg_map
        return queryset

    def after_read(self, context, data):
        if not isinstance(data, dict) or not data.get("id"):
            return data

        from .models import AttendancePunch
        tenant_tz = _get_tenant_tz(context)
        att_id = data["id"]

        meta = getattr(context, "metadata", None) or {}
        preloaded_punches = meta.get("_att_punches_by_id")
        if isinstance(preloaded_punches, dict) and att_id in preloaded_punches:
            punches_qs = preloaded_punches[att_id]
        else:
            punches_qs = AttendancePunch.objects.filter(attendance_id=att_id, status=1).order_by("check_in")
        punches_list = []
        caller_id = getattr(getattr(context, "user", None), "id", None)
        emp_id = data.get("employee") or data.get("employee_id")
        can_view_loc = getattr(context, "is_superadmin", False) or (
            caller_id is not None and emp_id is not None and str(emp_id) == str(caller_id)
        )
        if not can_view_loc:
            from populate_core.policy.engine import PolicyEngine
            can_view_loc = PolicyEngine.has_capability(context, "attendance.location.view")

        break_seconds = 0
        is_on_break = False
        work_punches_ordered = []
        explicit_break_windows = []
        for p in punches_qs:
            ptype = getattr(p, "punch_type", "work") or "work"
            if ptype == "break":
                if p.is_open:
                    is_on_break = True
                if p.check_out and p.check_out >= p.check_in:
                    break_seconds += (p.check_out - p.check_in).total_seconds()
                    explicit_break_windows.append((p.check_in, p.check_out))
            else:
                work_punches_ordered.append(p)
            punches_list.append({
                "id": p.id,
                "punchType": ptype,
                "checkIn": p.check_in.astimezone(tenant_tz).isoformat(),
                "checkOut": p.check_out.astimezone(tenant_tz).isoformat() if p.check_out else None,
                "location": (p.check_in_location or {}) if can_view_loc else {},
            })

        # Automatically derive break time from gaps between consecutive work sessions
        # (handles biometric IN/OUT-only devices without double-counting explicit break rows)
        for prev_p, next_p in zip(work_punches_ordered, work_punches_ordered[1:]):
            if prev_p.check_out and next_p.check_in > prev_p.check_out:
                gap_start, gap_end = prev_p.check_out, next_p.check_in
                gap_secs = (gap_end - gap_start).total_seconds()
                already_covered = any(
                    b_start <= gap_start + datetime.timedelta(seconds=5)
                    and b_end >= gap_end - datetime.timedelta(seconds=5)
                    for b_start, b_end in explicit_break_windows
                )
                if not already_covered and gap_secs >= 60:
                    break_seconds += gap_secs

        if punches_list:
            work_only = [p for p in punches_list if p.get("punchType") != "break"]
            src_list = work_only or punches_list
            data["checkIn"] = src_list[0]["checkIn"]
            has_open_any = any(not p["checkOut"] for p in punches_list)
            closed_outs = [p["checkOut"] for p in src_list if p["checkOut"]]
            data["checkOut"] = None if has_open_any else (closed_outs[-1] if closed_outs else None)
            if data["checkOut"] is None and data.get("date"):
                preloaded_regs = meta.get("_att_approved_regs_by_id")
                if isinstance(preloaded_regs, dict) and isinstance(preloaded_punches, dict) and att_id in preloaded_punches:
                    app_reg = preloaded_regs.get(att_id)
                else:
                    from .models import Regularization
                    app_reg = Regularization.objects.filter(attendanceId_id=att_id, status="Approved").order_by("-id").first()
                if app_reg and app_reg.requestedCheckIn and app_reg.requestedCheckOut:
                    d_obj = datetime.date.fromisoformat(str(data["date"])[:10])
                    out_d = d_obj + datetime.timedelta(days=1) if app_reg.requestedCheckOut < app_reg.requestedCheckIn else d_obj
                    data["checkIn"] = _combine_local_dt(d_obj, app_reg.requestedCheckIn, tenant_tz).isoformat()
                    data["checkOut"] = _combine_local_dt(out_d, app_reg.requestedCheckOut, tenant_tz).isoformat()
                    punches_list = [p for p in punches_list if p["checkOut"]]
        else:
            # Legacy TimeField fallback using tenant timezone (handles overnight shifts)
            raw_date = data.get("date")
            raw_in = data.get("check_in")
            raw_out = data.get("check_out")
            ci_iso = None
            co_iso = None
            if raw_date and raw_in:
                d_obj = datetime.date.fromisoformat(str(raw_date)[:10])
                t_in = datetime.time.fromisoformat(str(raw_in))
                dt_in = _combine_local_dt(d_obj, t_in, tenant_tz)
                ci_iso = dt_in.isoformat()
                if raw_out:
                    t_out = datetime.time.fromisoformat(str(raw_out))
                    out_date = d_obj + datetime.timedelta(days=1) if t_out < t_in else d_obj
                    co_iso = _combine_local_dt(out_date, t_out, tenant_tz).isoformat()
                punches_list.append({
                    "id": None,
                    "punchType": "work",
                    "checkIn": ci_iso,
                    "checkOut": co_iso,
                    "location": (data.get("location") or {}) if can_view_loc else {},
                })
            data["checkIn"] = ci_iso
            data["checkOut"] = co_iso

        data["punches"] = punches_list
        data["breakMinutes"] = int(round(break_seconds / 60.0))
        data["isOnBreak"] = is_on_break
        data["workHours"] = data.get("work_hours", 0.0)
        data["overtimeHours"] = data.get("overtime_hours", 0.0)
        data["workType"] = data.get("work_type", "fixed")
        data["_id"] = att_id

        # Derive isLate from frozen rules_snapshot first (prevents retroactive drift on mid-month edits).
        is_late = bool(data.get("is_late", False) or data.get("isLate", False))
        ci_val = data.get("checkIn")
        if not is_late and ci_val:
            try:
                ci_dt = datetime.datetime.fromisoformat(str(ci_val))
                ci_local = ci_dt.astimezone(tenant_tz) if ci_dt.tzinfo else ci_dt
                target_d = datetime.date.fromisoformat(str(data.get("date"))[:10]) if data.get("date") else ci_local.date()
                snap = data.get("rules_snapshot")
                if isinstance(snap, dict) and snap.get("shift_start"):
                    raw_grace = snap.get("grace_period_mins")
                    grace_mins = int(raw_grace) if raw_grace is not None else 15
                    shift_start = datetime.time.fromisoformat(str(snap["shift_start"])[:8])
                else:
                    policy, shift = _resolve_policy_and_shift(emp_id, target_d)
                    grace_mins = (
                        int(shift.grace_period_mins)
                        if shift and shift.grace_period_mins is not None
                        else (int(policy.grace_period_mins) if policy else 15)
                    )
                    shift_start = shift.start_time if shift and shift.start_time else datetime.time(9, 0)
                cutoff_dt = datetime.datetime.combine(target_d, shift_start, tzinfo=tenant_tz) + datetime.timedelta(minutes=grace_mins)
                is_late = ci_local > cutoff_dt
            except Exception:
                pass
        data["isLate"] = is_late
        return data


@register_service("attendance_punch")
class AttendancePunchService(BaseService):
    def check_permission(self, context):
        if getattr(context, "is_superadmin", False):
            return True
        if not getattr(context, "user", None) or not getattr(context.user, "is_authenticated", False):
            return False
        return None

    def get_policy_scope(self, context):
        tenant_id = getattr(context, "tenant_id", None)
        base_q = models.Q(status=1)
        if tenant_id:
            base_q &= models.Q(tenant_id=tenant_id) | models.Q(tenant_id__isnull=True)

        if getattr(context, "is_superadmin", False):
            return base_q

        from populate_core.policy.engine import PolicyEngine
        if PolicyEngine.has_capability(context, "attendance_punch.all"):
            return base_q

        return base_q & (
            models.Q(attendance__employee=context.user)
            | models.Q(attendance__employee__reporting_manager=context.user)
            | models.Q(attendance__employee__team_lead=context.user)
        )

    def before_create(self, context, data):
        from .models import Attendance
        att_id = data.get("attendance") or data.get("attendance_id")
        if not att_id:
            raise ValueError("attendance is required.")
        att = Attendance.objects.filter(pk=att_id).first()
        if not att:
            raise ValueError("Attendance record not found.")
        _assert_attendance_unlocked(att.date, employee=att.employee_id, context=context)
        if not getattr(context, "is_superadmin", False) and att.employee_id != context.user.id:
            raise AuthorizationError("Cannot create punch for another employee.", code="FORBIDDEN", status_code=403)
        data["tenant_id"] = getattr(context, "tenant_id", None)
        data["check_in"] = timezone.now()
        data.pop("check_out", None)
        data["is_open"] = True
        return data

    def before_update(self, context, instance, data):
        _assert_attendance_unlocked(instance.attendance.date, employee=instance.attendance.employee_id, context=context)
        if isinstance(data, dict) and ("attendance" in data or "attendance_id" in data):
            target_att_id = data.get("attendance_id") or data.get("attendance")
            if hasattr(target_att_id, "pk"):
                target_att_id = target_att_id.pk
            if target_att_id and str(target_att_id) != str(instance.attendance_id):
                from .models import Attendance
                target_att = Attendance.objects.filter(pk=target_att_id).first()
                if not target_att:
                    raise ValidationError("Target attendance record was not found.")
                _assert_attendance_unlocked(target_att.date, employee=target_att.employee_id, context=context)
                if not getattr(context, "is_superadmin", False) and target_att.employee_id != instance.attendance.employee_id:
                    raise AuthorizationError("Cannot move a punch to another employee's attendance record.")
        from populate_core.policy.engine import PolicyEngine
        is_hr = getattr(context, "is_superadmin", False) or PolicyEngine.has_capability(context, "attendance.all")
        if not is_hr and instance.attendance.employee_id != context.user.id:
            raise AuthorizationError("Cannot modify another employee's punch.", code="FORBIDDEN", status_code=403)
        data.pop("check_in", None)
        if "check_out" in data or "checkOut" in data:
            data.pop("checkOut", None)
            data["check_out"] = timezone.now()
            data["is_open"] = None
        return data

    def before_delete(self, context, instance):
        _assert_attendance_unlocked(instance.attendance.date, employee=instance.attendance.employee_id, context=context)

    def after_create(self, context, instance):
        if instance.attendance_id:
            _sync_attendance_from_punches(instance.attendance, _get_tenant_tz(context))
        return instance

    def after_update(self, context, instance):
        if instance.attendance_id:
            _sync_attendance_from_punches(instance.attendance, _get_tenant_tz(context))
        return instance


def _first_non_null(mapping, *keys):
    for k in keys:
        if k in mapping and mapping[k] is not None:
            return mapping[k]
    return None


def _get_leave_read_cache(context):
    cache = context.metadata.get("_att_read_cache")
    if cache is not None:
        return cache

    from django.contrib.auth import get_user_model
    from .models import Leave, LeavePolicy, LeaveTransaction, LeaveType

    User = get_user_model()
    users_map = {}
    user_org_map = {}
    for u in User.objects.values("id", "first_name", "last_name", "username", "email", "role_id", "department_id", "designation_id"):
        full = f"{u['first_name'] or ''} {u['last_name'] or ''}".strip()
        users_map[u["id"]] = full or u["username"] or u["email"] or "Employee"
        user_org_map[u["id"]] = {
            "role_id": u["role_id"],
            "department_id": u["department_id"],
            "designation_id": u["designation_id"],
        }

    lt_map = {
        lt["id"]: lt
        for lt in LeaveType.objects.values("id", "name", "max_days_per_year", "max_days_per_month")
    }

    today = timezone.now().astimezone(_get_tenant_tz(context)).date()
    tx_by_pair = {}
    for tx in (
        LeaveTransaction.objects.filter(status=1)
        .filter(models.Q(expiryDate__isnull=True) | models.Q(expiryDate__gte=today))
        .values("employeeId_id", "leaveTypeId_id", "type", "quantity")
    ):
        key = (tx["employeeId_id"], tx["leaveTypeId_id"])
        tx_by_pair.setdefault(key, []).append(tx)

    pending_by_pair = {}
    for lv in Leave.objects.filter(status="Pending").values("employeeId_id", "leaveTypeId_id", "totalDays"):
        key = (lv["employeeId_id"], lv["leaveTypeId_id"])
        pending_by_pair[key] = pending_by_pair.get(key, 0.0) + float(lv["totalDays"] or 0.0)

    active_policies = []
    for pol in (
        LeavePolicy.objects.prefetch_related(
            "applicable_roles",
            "applicable_departments",
            "applicable_designations",
        )
        .filter(is_active=True, status=1, effective_from__lte=today)
        .filter(models.Q(effective_to__isnull=True) | models.Q(effective_to__gte=today))
        .order_by("-version", "-effective_from", "-id")
    ):
        all_roles = list(pol.applicable_roles.all())
        all_depts = list(pol.applicable_departments.all())
        all_desgs = list(pol.applicable_designations.all())
        active_policies.append({
            "id": pol.pk,
            "name": pol.name,
            "version": int(pol.version or 0),
            "effective_from": pol.effective_from,
            "leaves_config": pol.leaves_config,
            "has_role_scope": bool(all_roles),
            "has_dept_scope": bool(all_depts),
            "has_desg_scope": bool(all_desgs),
            "role_ids": {r.pk for r in all_roles if r.status == 1 and getattr(r, "is_active", True)},
            "dept_ids": {d.pk for d in all_depts if d.status == 1},
            "desg_ids": {g.pk for g in all_desgs if g.status == 1},
        })

    cache = {
        "users": users_map,
        "user_org": user_org_map,
        "leave_types": lt_map,
        "tx_by_pair": tx_by_pair,
        "pending_by_pair": pending_by_pair,
        "active_policies": active_policies,
    }
    context.metadata["_att_read_cache"] = cache
    return cache


def _is_unpaid_lt_dict(lt):
    if not lt:
        return False
    name_l = (lt.get("name") or "").lower()
    if "unpaid" in name_l or "lop" in name_l or "loss of pay" in name_l:
        return True
    return float(lt.get("max_days_per_year") or 0.0) <= 0.0 and float(lt.get("max_days_per_month") or 0.0) <= 0.0


def _compute_balance_from_cache(cache, emp_id, lt_pk):
    lt = cache["leave_types"].get(lt_pk)
    if not lt or _is_unpaid_lt_dict(lt):
        return None
    txs = cache["tx_by_pair"].get((emp_id, lt_pk), [])
    if any(t["type"] == "LEAVE_CREDIT" for t in txs):
        net_tx = sum(float(t["quantity"]) for t in txs)
    else:
        org = cache.get("user_org", {}).get(emp_id, {})
        best_score = None
        best_entry = None
        lt_name_l = (lt.get("name") or "").strip().lower()
        lt_id_str = str(lt_pk)
        for pol in cache.get("active_policies", []):
            r_ids, d_ids, g_ids = pol["role_ids"], pol["dept_ids"], pol["desg_ids"]
            if pol["has_role_scope"] and org.get("role_id") not in r_ids:
                continue
            if pol["has_dept_scope"] and org.get("department_id") not in d_ids:
                continue
            if pol["has_desg_scope"] and org.get("designation_id") not in g_ids:
                continue
            cfg = pol.get("leaves_config")
            if not isinstance(cfg, list):
                continue
            entry = None
            for item in cfg:
                if not isinstance(item, dict):
                    continue
                raw_lt = _first_non_null(item, "leave_type_id", "leaveTypeId", "leaveType", "leave_type")
                if isinstance(raw_lt, dict):
                    raw_lt = raw_lt.get("id") or raw_lt.get("_id")
                if raw_lt is not None and str(raw_lt).strip() == lt_id_str:
                    entry = item
                    break
                raw_name = _first_non_null(item, "leave_type_name", "leaveName", "name")
                if raw_name and str(raw_name).strip().lower() == lt_name_l:
                    entry = item
                    break
            if entry is None:
                continue
            score = (
                (4 if g_ids else 0) + (2 if r_ids else 0) + (1 if d_ids else 0),
                pol["version"],
                pol["effective_from"],
                pol["id"],
            )
            if best_score is None or score > best_score:
                best_score = score
                best_entry = entry

        pol_year = (
            _safe_quota_float(_first_non_null(best_entry, "max_days_per_year", "maxDaysPerYear"))
            if best_entry is not None
            else None
        )
        base_quota = pol_year if pol_year is not None else float(lt.get("max_days_per_year") or 0.0)
        net_tx = base_quota + sum(float(t["quantity"]) for t in txs)

    pending_days = float(cache.get("pending_by_pair", {}).get((emp_id, lt_pk), 0.0))
    return round(net_tx - pending_days, 2)


def _is_leave_approver(context):
    if getattr(context, "is_superadmin", False):
        return True
    from populate_core.policy.engine import PolicyEngine
    return (
        PolicyEngine.has_capability(context, "leave.update")
        or PolicyEngine.has_capability(context, "leave.all")
        or PolicyEngine.has_capability(context, "leave.approve")
    )


def _is_unpaid_leave_type(lt):
    if not lt:
        return False
    name_l = (lt.name or "").lower()
    if "unpaid" in name_l or "lop" in name_l or "loss of pay" in name_l:
        return True
    return float(lt.max_days_per_year or 0.0) <= 0.0 and float(lt.max_days_per_month or 0.0) <= 0.0


def _resolve_employee_name(emp_val):
    from django.contrib.auth import get_user_model
    User = get_user_model()
    if isinstance(emp_val, dict):
        bi = emp_val.get("basicInfo") or {}
        fn = bi.get("firstName") or emp_val.get("first_name") or emp_val.get("firstName") or ""
        ln = bi.get("lastName") or emp_val.get("last_name") or emp_val.get("lastName") or ""
        full = f"{fn} {ln}".strip()
        if full:
            return full
        return emp_val.get("username") or emp_val.get("email") or "Employee"
    if emp_val:
        u = User.objects.filter(pk=emp_val).only("first_name", "last_name", "username", "email").first()
        if u:
            full = f"{u.first_name or ''} {u.last_name or ''}".strip()
            return full or u.username or u.email or "Employee"
    return "Employee"


def _extract_leave_config_entry(policy, lt):
    """Find matching leave quota entry inside LeavePolicy.leaves_config (supports snake_case and legacy camelCase)."""
    cfg = getattr(policy, "leaves_config", None)
    if not isinstance(cfg, list) or not lt:
        return None
    lt_id_str = str(lt.pk)
    lt_name_l = (lt.name or "").strip().lower()
    for item in cfg:
        if not isinstance(item, dict):
            continue
        raw_lt = _first_non_null(item, "leave_type_id", "leaveTypeId", "leaveType", "leave_type")
        if isinstance(raw_lt, dict):
            raw_lt = raw_lt.get("id") or raw_lt.get("_id")
        if raw_lt is not None and str(raw_lt).strip() == lt_id_str:
            return item
        raw_name = _first_non_null(item, "leave_type_name", "leaveName", "name")
        if raw_name and str(raw_name).strip().lower() == lt_name_l:
            return item
    return None


def _safe_quota_float(raw_val):
    if raw_val is None or isinstance(raw_val, bool):
        return None
    try:
        val = float(raw_val)
    except (TypeError, ValueError):
        return None
    if not math.isfinite(val) or val < 0:
        return None
    return val


def _resolve_leave_policy_details(emp_id, lt=None, target_date=None):
    """Resolve effective LeavePolicy details for an employee:
    returns (max_days_per_year, max_days_per_month, policy_name, sandwich_rule_enabled).
    Specificity: designation (4) > role (2) > department (1) > company-wide (0),
    then -version, -effective_from, -id.
    """
    from django.contrib.auth import get_user_model
    from .models import LeavePolicy

    if not emp_id:
        return None, None, None, False
    eff_date = target_date or datetime.date.today()
    emp = (
        get_user_model()
        .objects.filter(pk=emp_id)
        .only("id", "role_id", "department_id", "designation_id")
        .first()
    )
    if emp is None:
        return None, None, None, False

    policies = list(
        LeavePolicy.objects.prefetch_related(
            "applicable_roles",
            "applicable_departments",
            "applicable_designations",
        )
        .filter(
            is_active=True,
            status=1,
            effective_from__lte=eff_date,
        )
        .filter(models.Q(effective_to__isnull=True) | models.Q(effective_to__gte=eff_date))
        .order_by("-version", "-effective_from", "-id")
    )

    best_score = None
    best_entry = None
    best_policy = None

    for pol in policies:
        all_roles = list(pol.applicable_roles.all())
        all_depts = list(pol.applicable_departments.all())
        all_desgs = list(pol.applicable_designations.all())
        role_ids = {r.pk for r in all_roles if r.status == 1 and getattr(r, "is_active", True)}
        dept_ids = {d.pk for d in all_depts if d.status == 1}
        desg_ids = {g.pk for g in all_desgs if g.status == 1}

        if all_roles and emp.role_id not in role_ids:
            continue
        if all_depts and emp.department_id not in dept_ids:
            continue
        if all_desgs and emp.designation_id not in desg_ids:
            continue

        entry = _extract_leave_config_entry(pol, lt) if lt else None
        if lt and entry is None:
            continue

        score = (
            (4 if desg_ids else 0) + (2 if role_ids else 0) + (1 if dept_ids else 0),
            int(pol.version or 0),
            pol.effective_from,
            int(pol.pk or 0),
        )
        if best_score is None or score > best_score:
            best_score = score
            best_entry = entry
            best_policy = pol

    if best_policy is None:
        return None, None, None, False

    sandwich_enabled = bool(getattr(best_policy, "sandwich_rule_enabled", False))
    if best_entry is None:
        return None, None, best_policy.name, sandwich_enabled

    max_year = _safe_quota_float(
        _first_non_null(best_entry, "max_days_per_year", "maxDaysPerYear")
    )
    max_month = _safe_quota_float(
        _first_non_null(best_entry, "max_days_per_month", "maxDaysPerMonth")
    )
    return max_year, max_month, best_policy.name, sandwich_enabled


def _resolve_leave_policy_quota(emp_id, lt, target_date=None):
    """Resolve effective (max_days_per_year, max_days_per_month, policy_name) from active LeavePolicy."""
    max_year, max_month, pol_name, _ = _resolve_leave_policy_details(emp_id, lt, target_date=target_date)
    return max_year, max_month, pol_name


def _compute_available_leave_balance(emp_id, lt, exclude_leave_id=None, target_date=None):
    from .models import Leave, LeaveTransaction
    if not lt or _is_unpaid_leave_type(lt):
        return None
    today = target_date or datetime.date.today()
    txs = list(
        LeaveTransaction.objects.filter(
            employeeId_id=emp_id,
            leaveTypeId_id=lt.pk,
            status=1,
        )
        .filter(models.Q(expiryDate__isnull=True) | models.Q(expiryDate__gte=today))
        .values("type", "quantity")
    )
    if any(t["type"] == "LEAVE_CREDIT" for t in txs):
        net_tx = sum(float(t["quantity"]) for t in txs)
    else:
        pol_year, _, _ = _resolve_leave_policy_quota(emp_id, lt, target_date=today)
        base_year = pol_year if pol_year is not None else float(lt.max_days_per_year or 0.0)
        net_tx = base_year + sum(float(t["quantity"]) for t in txs)

    pending_qs = Leave.objects.filter(
        employeeId_id=emp_id,
        leaveTypeId_id=lt.pk,
        status="Pending",
    )
    if exclude_leave_id is not None:
        pending_qs = pending_qs.exclude(pk=exclude_leave_id)
    pending_days = sum(float(d or 0.0) for d in pending_qs.values_list("totalDays", flat=True))
    return round(net_tx - pending_days, 2)


def _resolve_week_off_map_for_range(emp_id, start_date, end_date):
    """Prefetch PolicyAssignment + fallback AttendancePolicy ONCE for [start_date..end_date]
    and resolve effective week-off weekday sets purely in memory (zero per-day DB queries).
    Preserves intentional empty list [] (7-day workweek); falls back to {6} when no policy exists.
    """
    from django.contrib.auth import get_user_model
    from .models import AttendancePolicy, PolicyAssignment

    emp_obj = (
        get_user_model()
        .objects.filter(pk=emp_id)
        .only("id", "department_id", "role_id", "designation_id")
        .first()
    )
    scope_q = models.Q(scope_type="company", scope_id__isnull=True)
    if emp_obj is not None:
        if getattr(emp_obj, "id", None):
            scope_q |= models.Q(scope_type="employee", scope_id=emp_obj.id)
        if getattr(emp_obj, "designation_id", None):
            scope_q |= models.Q(scope_type="designation", scope_id=emp_obj.designation_id)
        if getattr(emp_obj, "role_id", None):
            scope_q |= models.Q(scope_type="role", scope_id=emp_obj.role_id)
        if getattr(emp_obj, "department_id", None):
            scope_q |= models.Q(scope_type="department", scope_id=emp_obj.department_id)

    assignments = list(
        PolicyAssignment.objects.select_related("policy")
        .filter(
            scope_q,
            is_active=True,
            status=1,
            policy__status=1,
            effective_from__lte=end_date,
        )
        .filter(models.Q(effective_to__isnull=True) | models.Q(effective_to__gte=start_date))
        .order_by("-priority", "-effective_from", "-id")
    )
    fallback_policy = None
    if not assignments or any(pa.effective_from > start_date or pa.effective_to is not None for pa in assignments):
        fallback_policy = AttendancePolicy.objects.filter(status=1).order_by("-id").first()
    fallback_week_off = (
        set(_safe_week_off_days(getattr(fallback_policy, "week_off_days", None)))
        if fallback_policy is not None
        else {6}
    )

    week_off_by_date = {}
    curr = start_date
    while curr <= end_date:
        matched_set = None
        for pa in assignments:
            if pa.effective_from <= curr and (pa.effective_to is None or pa.effective_to >= curr):
                matched_set = set(_safe_week_off_days(getattr(pa.policy, "week_off_days", None)))
                break
        week_off_by_date[curr] = matched_set if matched_set is not None else fallback_week_off
        curr += datetime.timedelta(days=1)
    return week_off_by_date


def _get_employee_doj(emp_id):
    import logging
    from django.contrib.auth import get_user_model

    user = get_user_model().objects.filter(pk=emp_id).only("id", "doj").first()
    user_doj = getattr(user, "doj", None) if user else None
    prof_doj = None
    if user is not None:
        prof = getattr(user, "professionalInfo", None)
        prof_doj = getattr(prof, "doj", None) if prof else None
    if isinstance(user_doj, datetime.datetime):
        user_doj = user_doj.date()
    if isinstance(prof_doj, datetime.datetime):
        prof_doj = prof_doj.date()
    if user_doj is not None and prof_doj is not None and user_doj != prof_doj:
        logging.getLogger("attendance").warning(
            f"DOJ mismatch for employee #{emp_id}: User.doj={user_doj} vs ProfessionalInfo.doj={prof_doj}; using User.doj."
        )
    return user_doj if user_doj is not None else prof_doj


def _get_effective_holiday_dates(start_date, end_date, employee_id=None):
    from .models import Holiday, HolidayOverride
    holiday_dates = set(
        Holiday.objects.filter(status=1, date__range=(start_date, end_date)).values_list("date", flat=True)
    )
    if not holiday_dates:
        return holiday_dates
    overrides = HolidayOverride.objects.filter(
        status=1,
        override_type="WORKING_DAY",
        effective_date__range=(start_date, end_date),
    )
    for ov in overrides:
        if ov.scope == "GLOBAL":
            holiday_dates.discard(ov.effective_date)
        elif ov.scope == "EMPLOYEE" and employee_id is not None and str(ov.target_id or "") == str(employee_id):
            holiday_dates.discard(ov.effective_date)
    return holiday_dates


def _has_approval_policy_for_update(context, model_aliases):
    """Allows update when caller's role has 'approve' AccessPolicy on the request model."""
    if getattr(context, "is_superadmin", False):
        return True
    user = getattr(context, "user", None)
    role_id = getattr(user, "role_id", None)
    if not user or not getattr(user, "is_authenticated", False) or not role_id:
        return None
    if getattr(context, "action", None) not in ("update", "bulk-update"):
        return None
    body = getattr(context, "data", None) or {}
    if isinstance(body, dict) and body.get("status") not in ("Approved", "Rejected"):
        return None
    from populate_core.models import AccessPolicy
    for pol in AccessPolicy.objects.filter(role_id=role_id, status=1, model_name__in=model_aliases):
        acts = {str(a).lower().strip() for a in (pol.actions or [])}
        if "approve" in acts or "update" in acts:
            return True
    return None


@register_service("leave")
class LeaveService(BaseService):
    def check_permission(self, context):
        return _has_approval_policy_for_update(context, ("leave", "leaves"))
    def get_policy_scope(self, context):
        if getattr(context, "is_superadmin", False):
            return models.Q()
        from populate_core.policy.engine import PolicyEngine
        if PolicyEngine.has_capability(context, "attendance.all"):
            return models.Q()
        return (
            models.Q(employeeId=context.user)
            | models.Q(employeeId__reporting_manager=context.user)
            | models.Q(employeeId__team_lead=context.user)
        )

    def before_create(self, context, data):
        if data.get("approvals") or data.get("currentStepIndex") is not None:
            _require_att_feature(context, "multi_tier_leave")
        start_date_raw = data.get("startDate")
        end_date_raw = data.get("endDate")
        if not start_date_raw or not end_date_raw:
            raise ValidationError("startDate and endDate are required.")

        start_date = (
            datetime.date.fromisoformat(str(start_date_raw)[:10])
            if isinstance(start_date_raw, str)
            else start_date_raw
        )
        end_date = (
            datetime.date.fromisoformat(str(end_date_raw)[:10])
            if isinstance(end_date_raw, str)
            else end_date_raw
        )

        if end_date < start_date:
            raise ValidationError("End date must be on or after start date.")
        if (end_date - start_date).days > 365:
            raise ValidationError("A single leave request cannot exceed 366 days.")

        from django.contrib.auth import get_user_model
        from .models import Holiday, Leave, LeaveTransaction, LeaveType

        emp_id = data.get("employeeId") or getattr(context.user, "id", None)
        if not emp_id:
            raise ValidationError("employeeId is required.")
        _assert_attendance_unlocked(start_date, end_date, employee=emp_id, context=context)
        caller_id = getattr(getattr(context, "user", None), "id", None)
        if caller_id and str(emp_id) != str(caller_id):
            from populate_core.policy.engine import PolicyEngine
            can_impersonate = bool(
                getattr(context, "is_superadmin", False)
                or PolicyEngine.has_capability(context, "leave.approve")
                or PolicyEngine.has_capability(context, "leave.manage")
                or PolicyEngine.has_capability(context, "attendance.all")
            )
            if not can_impersonate:
                raise AuthorizationError("You cannot submit leave requests on behalf of another employee.")
        data["employeeId_id"] = emp_id

        is_half_day = bool(data.pop("isHalfDay", False) or data.pop("halfDay", False))
        half_session = str(data.pop("halfDaySession", "") or "").strip().lower()

        # Server-side enforcement: no past-date leave, no same-day full-day leave, no passed half
        tenant_tz = _get_tenant_tz(context)
        now_local = timezone.now().astimezone(tenant_tz)
        today_local = now_local.date()
        if start_date < today_local:
            raise ValidationError("Leave cannot be applied for past dates. Use Regularization instead.")
        if start_date == today_local:
            if not is_half_day or start_date != end_date:
                raise ValidationError("Full-day leave cannot be applied for today. Choose a future date or a half day.")
            if now_local.hour >= 18:
                raise ValidationError("Both halves for today have already passed. Select a future date.")
            if half_session == "first_half" and now_local.hour >= 13:
                raise ValidationError("First half has already passed today. You can only apply for the second half.")

        with transaction.atomic():
            # Serialize concurrent leave submissions for the same employee
            User = get_user_model()
            User.objects.select_for_update().filter(pk=emp_id).first()

            # Reject leave applied before the employee's date of joining (if configured)
            emp_doj = _get_employee_doj(emp_id)
            if emp_doj is not None and start_date < emp_doj:
                raise ValidationError(
                    f"Leave cannot be applied before your date of joining ({emp_doj.isoformat()})."
                )

            # Check for overlapping active leaves
            overlapping = Leave.objects.filter(
                employeeId_id=emp_id,
                status__in=["Pending", "Approved"],
                startDate__lte=end_date,
                endDate__gte=start_date
            ).exists()

            if overlapping:
                raise ValidationError("An overlapping leave request already exists for this date range.")

            # Exclude configured week-off days (per-day effective AttendancePolicy) and Holidays
            holiday_dates = _get_effective_holiday_dates(start_date, end_date, employee_id=emp_id)
            week_off_map = _resolve_week_off_map_for_range(emp_id, start_date, end_date)
            working_dates = []
            non_working_dates = []
            curr = start_date
            while curr <= end_date:
                week_off = week_off_map.get(curr, {6})
                if curr.weekday() not in week_off and curr not in holiday_dates:
                    working_dates.append(curr)
                else:
                    non_working_dates.append(curr)
                curr += datetime.timedelta(days=1)

            working_days = len(working_dates)
            if working_days <= 0:
                raise ValidationError("Selected range contains only week-offs or holidays.")

            leave_type_id = data.get("leaveTypeId") or data.get("leaveTypeId_id")
            lt = None
            if leave_type_id:
                lt_pk = leave_type_id.id if hasattr(leave_type_id, "id") else leave_type_id
                lt = LeaveType.objects.filter(pk=lt_pk).first()

            _, _, _, sandwich_enabled = _resolve_leave_policy_details(emp_id, lt, target_date=start_date)
            sandwiched_dates = []
            if sandwich_enabled and not (is_half_day and start_date == end_date) and len(working_dates) >= 2:
                first_work = working_dates[0]
                last_work = working_dates[-1]
                sandwiched_dates = [d for d in non_working_dates if first_work < d < last_work]

            sandwich_days = float(len(sandwiched_dates))
            requested_by_month = {}
            for wd in working_dates + sandwiched_dates:
                ym = (wd.year, wd.month)
                requested_by_month[ym] = requested_by_month.get(ym, 0.0) + 1.0

            if is_half_day and start_date == end_date and working_days == 1:
                total_days = 0.5
                requested_by_month[(start_date.year, start_date.month)] = 0.5
            else:
                total_days = float(working_days) + sandwich_days

            # Validate LeaveTransaction + Pending balance unless unpaid/LOP or controlled emergency override
            is_emergency = bool(data.get("isEmergency") or data.get("is_emergency"))
            if is_emergency:
                if not str(data.get("reason") or "").strip():
                    raise ValidationError("A medical or emergency reason is required for emergency leave.")
                data["isEmergency"] = True
            if leave_type_id:
                if lt and not data.get("leaveName"):
                    data["leaveName"] = lt.name
                available = _compute_available_leave_balance(emp_id, lt, target_date=start_date)
                if not is_emergency and available is not None and total_days > available:
                    raise ValidationError(
                        f"Insufficient leave balance ({available:.1f} days available, {total_days:.1f} requested)."
                    )
                if not is_emergency and lt and not _is_unpaid_leave_type(lt):
                    import calendar
                    for (yr, mo), req_in_mo in sorted(requested_by_month.items()):
                        mo_last = calendar.monthrange(yr, mo)[1]
                        mo_start = datetime.date(yr, mo, 1)
                        mo_end = datetime.date(yr, mo, mo_last)
                        _, pol_month, pol_name = _resolve_leave_policy_quota(emp_id, lt, target_date=mo_start)
                        if pol_month is not None:
                            max_month = pol_month
                            has_explicit_cap = True
                        else:
                            max_month = float(lt.max_days_per_month or 0.0)
                            has_explicit_cap = max_month > 0.0
                        if has_explicit_cap:
                            mo_holidays = _get_effective_holiday_dates(mo_start, mo_end, employee_id=emp_id)
                            mo_week_offs = _resolve_week_off_map_for_range(emp_id, mo_start, mo_end)
                            used_in_month = 0.0
                            for prev_lv in Leave.objects.filter(
                                employeeId_id=emp_id,
                                leaveTypeId_id=lt.pk,
                                status__in=["Pending", "Approved"],
                                startDate__lte=mo_end,
                                endDate__gte=mo_start,
                            ).only("startDate", "endDate", "totalDays"):
                                if prev_lv.startDate >= mo_start and prev_lv.endDate <= mo_end:
                                    used_in_month += float(prev_lv.totalDays or 0.0)
                                else:
                                    s_d = max(prev_lv.startDate, mo_start)
                                    e_d = min(prev_lv.endDate, mo_end)
                                    c_d = s_d
                                    while c_d <= e_d:
                                        if c_d.weekday() not in mo_week_offs.get(c_d, {6}) and c_d not in mo_holidays:
                                            used_in_month += 1.0
                                        c_d += datetime.timedelta(days=1)
                            if used_in_month + req_in_mo > max_month:
                                source_note = f" under policy '{pol_name}'" if pol_name else ""
                                raise ValidationError(
                                    f"Monthly limit exceeded for {lt.name} in {yr}-{mo:02d}{source_note} "
                                    f"({max_month:.1f} days/month max, {used_in_month:.1f} already used/pending, {req_in_mo:.1f} requested)."
                                )

        data["totalDays"] = total_days
        data["sandwichDays"] = sandwich_days
        data["status"] = "Pending"
        return data

    def before_update(self, context, instance, data):
        if isinstance(data, dict) and (data.get("approvals") or data.get("currentStepIndex") is not None or len(getattr(instance, "approvals", None) or []) > 1):
            _require_att_feature(context, "multi_tier_leave")
        _assert_attendance_unlocked(instance.startDate, instance.endDate, employee=instance.employeeId_id, context=context)
        if isinstance(data, dict) and any(k in data for k in ("startDate", "endDate", "employeeId", "employeeId_id")):
            new_start = data.get("startDate", instance.startDate)
            new_end = data.get("endDate", instance.endDate)
            new_emp = data.get("employeeId_id") or data.get("employeeId") or instance.employeeId_id
            _assert_attendance_unlocked(new_start, new_end, employee=new_emp, context=context)
        return _guard_request_mutation(context, instance, data)

    def before_delete(self, context, instance):
        _assert_attendance_unlocked(instance.startDate, instance.endDate, employee=instance.employeeId_id, context=context)

    def after_create(self, context, instance):
        # Hold per-employee row lock inside transaction.atomic() to serialize concurrent requests.
        # P0 FIX: Perform instance.delete() and raise ValidationError OUTSIDE transaction.atomic()
        # so the DELETE actually commits instead of being rolled back into a zombie Pending record.
        should_reject = False
        reject_msg = ""
        if instance.leaveTypeId_id and not _is_unpaid_leave_type(instance.leaveTypeId) and not getattr(instance, "isEmergency", False):
            from django.contrib.auth import get_user_model
            from .models import Leave, LeaveTransaction
            User = get_user_model()
            today = timezone.now().astimezone(_get_tenant_tz(context)).date()
            with transaction.atomic():
                User.objects.select_for_update().filter(pk=instance.employeeId_id).first()
                lt = instance.leaveTypeId
                txs = list(
                    LeaveTransaction.objects.filter(
                        employeeId_id=instance.employeeId_id,
                        leaveTypeId_id=lt.pk,
                        status=1,
                    )
                    .filter(models.Q(expiryDate__isnull=True) | models.Q(expiryDate__gte=today))
                    .values("type", "quantity")
                )
                if any(t["type"] == "LEAVE_CREDIT" for t in txs):
                    net_tx = sum(float(t["quantity"]) for t in txs)
                else:
                    pol_year, _, _ = _resolve_leave_policy_quota(
                        instance.employeeId_id, lt, target_date=instance.startDate or today
                    )
                    base_year = pol_year if pol_year is not None else float(lt.max_days_per_year or 0.0)
                    net_tx = base_year + sum(float(t["quantity"]) for t in txs)

                cumulative_pending = sum(
                    float(d or 0.0)
                    for d in Leave.objects.filter(
                        employeeId_id=instance.employeeId_id,
                        leaveTypeId_id=lt.pk,
                        status="Pending",
                        pk__lte=instance.pk,
                    ).values_list("totalDays", flat=True)
                )
                if cumulative_pending > net_tx:
                    should_reject = True
                    reject_msg = f"Insufficient leave balance ({net_tx:.1f} days available)."
        if should_reject:
            instance.delete()
            raise ValidationError(reject_msg)
        _notify_request_submitted(
            context,
            instance,
            "Leave",
            f"{instance.startDate} to {instance.endDate}",
        )
        return instance

    def after_read(self, context, data):
        if not isinstance(data, dict):
            return data
        cache = _get_leave_read_cache(context)
        emp_val = data.get("employeeId") or data.get("employeeId_id")
        emp_pk = emp_val.get("id") if isinstance(emp_val, dict) else emp_val
        if not data.get("employeeName"):
            if isinstance(emp_val, dict):
                data["employeeName"] = _resolve_employee_name(emp_val)
            elif emp_pk in cache["users"]:
                data["employeeName"] = cache["users"][emp_pk]
            else:
                data["employeeName"] = "Employee"

        lt_val = data.get("leaveTypeId") or data.get("leaveTypeId_id")
        lt_pk = lt_val.get("id") if isinstance(lt_val, dict) else lt_val
        if isinstance(lt_val, dict) and lt_val.get("name"):
            data["leaveName"] = lt_val["name"]
        elif lt_pk and not data.get("leaveName") and lt_pk in cache["leave_types"]:
            data["leaveName"] = cache["leave_types"][lt_pk]["name"]

        if emp_pk and lt_pk and _is_leave_approver(context):
            data["availableBalance"] = _compute_balance_from_cache(cache, emp_pk, lt_pk)
        return data

    def after_update(self, context, instance):
        from .models import LeaveTransaction, Attendance
        if instance.status == "Approved":
            with transaction.atomic():
                already_debited = LeaveTransaction.objects.filter(
                    sourceId=instance.id,
                    sourceModel="leaves",
                    type="LEAVE_DEBIT"
                ).exists()

                if not already_debited:
                    LeaveTransaction.objects.create(
                        employeeId=instance.employeeId,
                        leaveTypeId=instance.leaveTypeId,
                        type="LEAVE_DEBIT",
                        sourceId=instance.id,
                        sourceModel="leaves",
                        quantity=-abs(instance.totalDays),
                        description=f"Approved leave from {instance.startDate} to {instance.endDate}"
                    )

                curr_date = instance.startDate
                while curr_date <= instance.endDate:
                    Attendance.objects.update_or_create(
                        employee=instance.employeeId,
                        date=curr_date,
                        defaults={"status": "On Leave"}
                    )
                    curr_date += datetime.timedelta(days=1)

        elif instance.status in ("Cancelled", "Rejected"):
            with transaction.atomic():
                debit_tx = LeaveTransaction.objects.filter(
                    sourceId=instance.id,
                    sourceModel="leaves",
                    type="LEAVE_DEBIT"
                ).first()
                already_reversed = LeaveTransaction.objects.filter(
                    sourceId=instance.id,
                    sourceModel="leaves",
                    type="LEAVE_REVERSAL"
                ).exists()
                if debit_tx and not already_reversed:
                    LeaveTransaction.objects.create(
                        employeeId=instance.employeeId,
                        leaveTypeId=instance.leaveTypeId,
                        type="LEAVE_REVERSAL",
                        sourceId=instance.id,
                        sourceModel="leaves",
                        quantity=abs(debit_tx.quantity),
                        description=f"Reversal for {instance.status.lower()} leave from {instance.startDate} to {instance.endDate}"
                    )
                    Attendance.objects.filter(
                        employee=instance.employeeId,
                        date__range=(instance.startDate, instance.endDate),
                        status="On Leave",
                    ).delete()

        _notify_request_decision(
            context,
            instance,
            "Leave",
            f"{instance.startDate} to {instance.endDate}",
        )
        return instance


def _require_att_feature(context, feature_key: str | None) -> None:
    if feature_key:
        from control_plane.licensing import require_feature
        require_feature(context, "attendance", feature_key)


_ALLOWED_REQUEST_TRANSITIONS = {
    "Pending": {"Approved", "Rejected", "Cancelled"},
    "Approved": {"Cancelled"},
    "Rejected": set(),
    "Cancelled": set(),
}


def _send_attendance_notification(recipient_id, sender_id, title, message, path="/attendance/leave-regularization", ntype="attendance_request"):
    if not recipient_id:
        return
    try:
        from notifications.models import Notification
        Notification.objects.create(
            recipient_id=recipient_id,
            sender_id=sender_id,
            type=ntype,
            title=title[:255],
            message=message,
            path=path,
        )
    except Exception:
        pass


def _notify_request_submitted(context, instance, kind_label, summary_str):
    try:
        emp_id = getattr(instance, "employeeId_id", None)
        if not emp_id:
            return
        from django.contrib.auth import get_user_model
        User = get_user_model()
        emp = User.objects.select_related("professionalInfo").filter(pk=emp_id).first()
        if not emp:
            return
        prof = getattr(emp, "professionalInfo", None)
        manager_id = getattr(prof, "reporting_manager_id", None) or getattr(emp, "reporting_manager_id", None) or getattr(prof, "team_lead_id", None) or getattr(emp, "team_lead_id", None)
        if manager_id and str(manager_id) != str(emp_id):
            emp_name = f"{getattr(emp, 'first_name', '') or ''} {getattr(emp, 'last_name', '') or ''}".strip() or getattr(emp, "username", None) or "Employee"
            _send_attendance_notification(
                recipient_id=manager_id,
                sender_id=emp_id,
                title=f"New {kind_label} Request",
                message=f"{emp_name} submitted a {kind_label.lower()} request ({summary_str}).",
                path="/attendance/pending-approvals",
                ntype="attendance_request",
            )
    except Exception:
        pass


def _notify_request_decision(context, instance, kind_label, summary_str):
    meta = getattr(context, "metadata", None) or {}
    if meta.get("_status_changed_to") not in ("Approved", "Rejected"):
        return
    emp_id = getattr(instance, "employeeId_id", None)
    if not emp_id:
        return
    sender_id = getattr(getattr(context, "user", None), "id", None)
    _send_attendance_notification(
        recipient_id=emp_id,
        sender_id=sender_id,
        title=f"{kind_label} Request {instance.status}",
        message=f"Your {kind_label.lower()} request ({summary_str}) was {instance.status.lower()}.",
        path="/attendance/leave-regularization",
        ntype="attendance_decision",
    )


def _guard_request_mutation(context, instance, data, employee_field="employeeId_id"):
    """Enforce valid status transitions, block self-approval/self-rejection, and record reviewer remarks."""
    if not isinstance(data, dict):
        return data
    comment = data.pop("approverComment", None)
    if comment is None:
        comment = data.pop("reviewerRemarks", None)
    if comment is None:
        comment = data.pop("rejectionReason", None)

    new_status = data.get("status")
    current_status = getattr(instance, "status", None)
    if new_status and new_status != current_status:
        allowed = _ALLOWED_REQUEST_TRANSITIONS.get(current_status, set())
        if new_status not in allowed:
            raise ValidationError(f"Illegal status transition from '{current_status}' to '{new_status}'.")
        owner_id = getattr(instance, employee_field, None)
        caller_id = getattr(getattr(context, "user", None), "id", None)
        if new_status in ("Approved", "Rejected") and owner_id is not None and caller_id is not None:
            is_sa = getattr(context, "is_superadmin", False)
            if str(owner_id) == str(caller_id) and not is_sa:
                raise AuthorizationError("You cannot approve or reject your own request.")
            if not is_sa:
                from populate_core.policy.engine import PolicyEngine
                if not PolicyEngine.has_capability(context, "attendance.all"):
                    from users.models import User
                    owner = User.objects.select_related("professionalInfo").filter(pk=owner_id).first()
                    prof = getattr(owner, "professionalInfo", None) if owner else None
                    rm_id = getattr(prof, "reporting_manager_id", None)
                    tl_id = getattr(prof, "team_lead_id", None)
                    if str(caller_id) not in {str(rm_id), str(tl_id)}:
                        raise AuthorizationError("Only the employee's reporting manager, team lead, or HR admin can approve or reject this request.")
            if isinstance(getattr(context, "metadata", None), dict):
                context.metadata["_status_changed_to"] = new_status
            if hasattr(instance, "approvals"):
                existing_approvals = list(getattr(instance, "approvals", None) or [])
                existing_approvals.append({
                    "action": new_status,
                    "comment": str(comment or "").strip(),
                    "by": caller_id,
                    "at": timezone.now().isoformat(),
                })
                data["approvals"] = existing_approvals
    return data


class _AttendanceTierGateMixin:
    """Enforces declarative attendance tier feature gating on read & write operations."""
    feature_key: str | None = None

    def before_read(self, context, filters):
        _require_att_feature(context, self.feature_key)
        return super().before_read(context, filters)

    def before_create(self, context, data):
        _require_att_feature(context, self.feature_key)
        return data

    def before_update(self, context, instance, data):
        _require_att_feature(context, self.feature_key)
        return data

    def before_delete(self, context, instance):
        _require_att_feature(context, self.feature_key)


@register_service("regularization")
class RegularizationService(_AttendanceTierGateMixin, BaseService):
    feature_key = "regularization"

    def check_permission(self, context):
        return _has_approval_policy_for_update(context, ("regularization", "regularizations"))

    def get_policy_scope(self, context):
        if getattr(context, "is_superadmin", False):
            return models.Q()
        from populate_core.policy.engine import PolicyEngine
        if PolicyEngine.has_capability(context, "attendance.all"):
            return models.Q()
        return (
            models.Q(employeeId=context.user)
            | models.Q(employeeId__reporting_manager=context.user)
            | models.Q(employeeId__team_lead=context.user)
        )

    def before_create(self, context, data):
        _require_att_feature(context, self.feature_key)
        caller_id = getattr(getattr(context, "user", None), "id", None)
        att_id = data.get("attendanceId") or data.get("attendanceId_id")
        from .models import Attendance, Regularization

        if not att_id:
            req_date_raw = data.get("requestDate")
            target_emp_id = data.get("employeeId") or data.get("employeeId_id") or caller_id
            if not req_date_raw or not target_emp_id:
                raise ValidationError("Either attendanceId or requestDate is required for punch regularization.")
            if caller_id is not None and not getattr(context, "is_superadmin", False):
                from populate_core.policy.engine import PolicyEngine
                if not PolicyEngine.has_capability(context, "attendance.all") and str(target_emp_id) != str(caller_id):
                    raise AuthorizationError("You can only submit regularization requests for your own attendance record.")
            req_date = datetime.date.fromisoformat(str(req_date_raw)[:10]) if isinstance(req_date_raw, str) else req_date_raw
            _assert_attendance_unlocked(req_date, employee=target_emp_id, context=context)
            att, _ = Attendance.objects.get_or_create(
                employee_id=target_emp_id,
                date=req_date,
                defaults={"status": "Absent"},
            )
            att_id = att.pk
            data["attendanceId_id"] = att_id
        else:
            att = Attendance.objects.filter(pk=att_id).first()
            if not att:
                raise ValidationError("Referenced attendance record was not found.")
            _assert_attendance_unlocked(att.date, employee=att.employee_id, context=context)
            if data.get("requestDate"):
                _assert_attendance_unlocked(data["requestDate"], employee=att.employee_id, context=context)

        if caller_id is not None and not getattr(context, "is_superadmin", False):
            from populate_core.policy.engine import PolicyEngine
            if not PolicyEngine.has_capability(context, "attendance.all"):
                if str(att.employee_id) != str(caller_id):
                    raise AuthorizationError("You can only submit regularization requests for your own attendance record.")
                data["employeeId_id"] = caller_id

        pending = Regularization.objects.filter(
            attendanceId_id=att_id,
            status="Pending"
        ).exists()

        if pending:
            raise ValidationError("A pending regularization request already exists for this attendance record.")

        # Normalize ISO datetime strings to TimeField format (HH:MM:SS) for older/mobile clients
        tenant_tz = _get_tenant_tz(context)
        for tf_key in ("originalCheckIn", "originalCheckOut", "requestedCheckIn", "requestedCheckOut"):
            val = data.get(tf_key)
            if isinstance(val, str) and "T" in val:
                try:
                    dt = datetime.datetime.fromisoformat(val.replace("Z", "+00:00"))
                    dt_local = dt.astimezone(tenant_tz) if dt.tzinfo else dt
                    data[tf_key] = dt_local.strftime("%H:%M:%S")
                except ValueError:
                    pass

        reg_emp_id = data.get("employeeId_id") or data.get("employeeId") or caller_id
        reg_date = data.get("requestDate") or (att.date if att else None)
        if reg_date and (data.get("requestedCheckIn") or data.get("requestedCheckOut")):
            _validate_regularization_against_shift(
                reg_emp_id,
                reg_date,
                data.get("requestedCheckIn"),
                data.get("requestedCheckOut"),
            )

        data["status"] = "Pending"
        return data

    def before_update(self, context, instance, data):
        super().before_update(context, instance, data)
        _assert_attendance_unlocked(instance.requestDate, employee=instance.employeeId_id, context=context)
        if instance.attendanceId_id:
            _assert_attendance_unlocked(instance.attendanceId.date, employee=instance.employeeId_id, context=context)
        if isinstance(data, dict):
            new_emp = data.get("employeeId_id") or data.get("employeeId") or instance.employeeId_id
            if data.get("requestDate"):
                _assert_attendance_unlocked(data["requestDate"], employee=new_emp, context=context)
            elif new_emp != instance.employeeId_id:
                _assert_attendance_unlocked(instance.requestDate, employee=new_emp, context=context)
            new_att_id = data.get("attendanceId_id") or data.get("attendanceId")
            if hasattr(new_att_id, "pk"):
                new_att_id = new_att_id.pk
            if new_att_id and str(new_att_id) != str(instance.attendanceId_id):
                from .models import Attendance
                new_att = Attendance.objects.filter(pk=new_att_id).first()
                if new_att:
                    _assert_attendance_unlocked(new_att.date, employee=new_att.employee_id, context=context)
        return _guard_request_mutation(context, instance, data)

    def before_delete(self, context, instance):
        super().before_delete(context, instance)
        _assert_attendance_unlocked(instance.requestDate, employee=instance.employeeId_id, context=context)
        if instance.attendanceId_id:
            _assert_attendance_unlocked(instance.attendanceId.date, employee=instance.employeeId_id, context=context)

    def after_read(self, context, data):
        if isinstance(data, dict) and not data.get("employeeName"):
            emp_val = data.get("employeeId") or data.get("employeeId_id")
            emp_key = emp_val.get("id") or emp_val.get("_id") if isinstance(emp_val, dict) else emp_val
            meta = getattr(context, "metadata", None)
            cache = meta.setdefault("_reg_emp_names", {}) if isinstance(meta, dict) else {}
            if emp_key in cache:
                data["employeeName"] = cache[emp_key]
            else:
                resolved = _resolve_employee_name(emp_val)
                if emp_key is not None and isinstance(meta, dict):
                    cache[emp_key] = resolved
                data["employeeName"] = resolved
        return data

    def after_create(self, context, instance):
        _notify_request_submitted(
            context,
            instance,
            "Regularization",
            f"{instance.requestDate}",
        )
        return instance

    def after_update(self, context, instance):
        if instance.status == "Approved" and instance.attendanceId:
            from .models import Attendance, AttendancePunch
            tenant_tz = _get_tenant_tz(context)
            with transaction.atomic():
                att = Attendance.objects.select_for_update().get(pk=instance.attendanceId.pk)
                dt_in = _combine_local_dt(instance.requestDate, instance.requestedCheckIn, tenant_tz)
                out_date = (
                    instance.requestDate + datetime.timedelta(days=1)
                    if instance.requestedCheckOut < instance.requestedCheckIn
                    else instance.requestDate
                )
                dt_out = _combine_local_dt(out_date, instance.requestedCheckOut, tenant_tz)

                # Update first punch or create a regularized punch so punches remain source of truth
                punch = AttendancePunch.objects.filter(attendance=att, status=1).order_by("check_in").first()
                if punch:
                    punch.check_in = dt_in
                    punch.check_out = dt_out
                    punch.is_open = None
                    punch.save(update_fields=["check_in", "check_out", "is_open"])
                    # Supersede any other punches (e.g. dangling open sessions) so _sync_attendance_from_punches
                    # never leaves check_out=None or double-counts hours.
                    AttendancePunch.objects.filter(attendance=att, status=1).exclude(pk=punch.pk).update(
                        status=0,
                        is_open=None,
                    )
                else:
                    AttendancePunch.objects.create(
                        attendance=att,
                        tenant_id=getattr(context, "tenant_id", None),
                        check_in=dt_in,
                        check_out=dt_out,
                        is_open=None,
                    )

                if att.status not in ("On Leave", "Work From Home"):
                    att.status = "Present"
                    att.save(update_fields=["status"])
                _sync_attendance_from_punches(att, tenant_tz)

        _notify_request_decision(
            context,
            instance,
            "Regularization",
            f"{instance.requestDate}",
        )
        return instance


@register_service("comp_off_request")
class CompOffService(_AttendanceTierGateMixin, BaseService):
    feature_key = "comp_off"

    def check_permission(self, context):
        return _has_approval_policy_for_update(context, ("comp_off_request", "comp_off_requests"))

    def get_policy_scope(self, context):
        if getattr(context, "is_superadmin", False):
            return models.Q()
        from populate_core.policy.engine import PolicyEngine
        if PolicyEngine.has_capability(context, "attendance.all"):
            return models.Q()
        return (
            models.Q(employeeId=context.user)
            | models.Q(employeeId__reporting_manager=context.user)
            | models.Q(employeeId__team_lead=context.user)
        )

    def before_create(self, context, data):
        super().before_create(context, data)
        caller_id = getattr(getattr(context, "user", None), "id", None)
        emp_id = data.get("employeeId") or data.get("employeeId_id") or caller_id
        if caller_id and emp_id and str(emp_id) != str(caller_id):
            from populate_core.policy.engine import PolicyEngine
            if not (getattr(context, "is_superadmin", False) or PolicyEngine.has_capability(context, "attendance.all")):
                raise AuthorizationError("You cannot submit comp-off requests for another employee.")
        data["employeeId_id"] = emp_id
        if data.get("workedDate"):
            _assert_attendance_unlocked(data["workedDate"], employee=emp_id, context=context)
        # Normalize ISO datetime strings to TimeField format (HH:MM:SS) for older/mobile clients
        tenant_tz = _get_tenant_tz(context)
        for tf_key in ("originalCheckIn", "originalCheckOut", "requestedCheckIn", "requestedCheckOut"):
            val = data.get(tf_key)
            if isinstance(val, str) and "T" in val:
                try:
                    dt = datetime.datetime.fromisoformat(val.replace("Z", "+00:00"))
                    dt_local = dt.astimezone(tenant_tz) if dt.tzinfo else dt
                    data[tf_key] = dt_local.strftime("%H:%M:%S")
                except ValueError:
                    pass

        reg_emp_id = data.get("employeeId_id") or data.get("employeeId") or caller_id
        reg_date = data.get("workedDate") or data.get("startDate") or data.get("requestDate")
        if reg_date and (data.get("requestedCheckIn") or data.get("requestedCheckOut")):
            _validate_regularization_against_shift(
                reg_emp_id,
                reg_date,
                data.get("requestedCheckIn"),
                data.get("requestedCheckOut"),
            )

        data["status"] = "Pending"
        return data

    def before_update(self, context, instance, data):
        super().before_update(context, instance, data)
        _assert_attendance_unlocked(instance.workedDate, employee=instance.employeeId_id, context=context)
        if isinstance(data, dict) and any(k in data for k in ("workedDate", "employeeId", "employeeId_id")):
            new_date = data.get("workedDate") or instance.workedDate
            new_emp = data.get("employeeId_id") or data.get("employeeId") or instance.employeeId_id
            _assert_attendance_unlocked(new_date, employee=new_emp, context=context)
        return _guard_request_mutation(context, instance, data)

    def before_delete(self, context, instance):
        super().before_delete(context, instance)
        _assert_attendance_unlocked(instance.workedDate, employee=instance.employeeId_id, context=context)

    def after_create(self, context, instance):
        _notify_request_submitted(
            context,
            instance,
            "Comp-Off",
            f"{instance.workedDate}",
        )
        return instance

    def after_update(self, context, instance):
        from .models import LeaveTransaction
        if instance.status == "Approved":
            policy, _ = _resolve_policy_and_shift(instance.employeeId, instance.workedDate)
            full_day_hrs = policy.full_day_threshold_hours if policy else 8.0
            half_day_hrs = policy.half_day_threshold_hours if policy else 4.0

            worked = float(instance.hoursWorked or 0.0)
            if worked >= full_day_hrs:
                credit_qty = 1.0
            elif worked >= half_day_hrs:
                credit_qty = 0.5
            else:
                credit_qty = 0.0

            if credit_qty > 0.0:
                with transaction.atomic():
                    already_credited = LeaveTransaction.objects.filter(
                        sourceId=instance.id,
                        sourceModel="comp_off_requests",
                        type="COMPOFF_CREDIT"
                    ).exists()

                    if not already_credited:
                        expiry = instance.expiryDate or (instance.workedDate + datetime.timedelta(days=90))
                        LeaveTransaction.objects.create(
                            employeeId=instance.employeeId,
                            type="COMPOFF_CREDIT",
                            sourceId=instance.id,
                            sourceModel="comp_off_requests",
                            quantity=credit_qty,
                            expiryDate=expiry,
                            description=f"Comp-off credit ({credit_qty}d) for worked date: {instance.workedDate}"
                        )
        elif instance.status in ("Cancelled", "Rejected"):
            with transaction.atomic():
                credit_tx = LeaveTransaction.objects.filter(
                    sourceId=instance.id,
                    sourceModel="comp_off_requests",
                    type="COMPOFF_CREDIT"
                ).first()
                already_reversed = LeaveTransaction.objects.filter(
                    sourceId=instance.id,
                    sourceModel="comp_off_requests",
                    type="COMPOFF_REVERSAL"
                ).exists()
                if credit_tx and not already_reversed:
                    LeaveTransaction.objects.create(
                        employeeId=instance.employeeId,
                        type="COMPOFF_REVERSAL",
                        sourceId=instance.id,
                        sourceModel="comp_off_requests",
                        quantity=-abs(credit_tx.quantity),
                        description=f"Reversal for {instance.status.lower()} comp-off: {instance.workedDate}"
                    )

        _notify_request_decision(
            context,
            instance,
            "Comp-Off",
            f"{instance.workedDate}",
        )
        return instance


@register_service("wfh_request")
class WFHService(_AttendanceTierGateMixin, BaseService):
    feature_key = "wfh"

    def check_permission(self, context):
        return _has_approval_policy_for_update(context, ("wfh_request", "wfh_requests"))

    def get_policy_scope(self, context):
        if getattr(context, "is_superadmin", False):
            return models.Q()
        from populate_core.policy.engine import PolicyEngine
        if PolicyEngine.has_capability(context, "attendance.all"):
            return models.Q()
        return (
            models.Q(employeeId=context.user)
            | models.Q(employeeId__reporting_manager=context.user)
            | models.Q(employeeId__team_lead=context.user)
        )

    def before_create(self, context, data):
        super().before_create(context, data)
        caller_id = getattr(getattr(context, "user", None), "id", None)
        emp_id = data.get("employeeId") or data.get("employeeId_id") or caller_id
        if caller_id and emp_id and str(emp_id) != str(caller_id):
            from populate_core.policy.engine import PolicyEngine
            if not (getattr(context, "is_superadmin", False) or PolicyEngine.has_capability(context, "attendance.all")):
                raise AuthorizationError("You cannot submit WFH requests for another employee.")
        data["employeeId_id"] = emp_id
        if data.get("startDate") or data.get("endDate"):
            wfh_start = data.get("startDate") or data.get("endDate")
            wfh_end = data.get("endDate") or data.get("startDate")
            _assert_attendance_unlocked(wfh_start, wfh_end, employee=emp_id, context=context)
        # Normalize ISO datetime strings to TimeField format (HH:MM:SS) for older/mobile clients
        tenant_tz = _get_tenant_tz(context)
        for tf_key in ("originalCheckIn", "originalCheckOut", "requestedCheckIn", "requestedCheckOut"):
            val = data.get(tf_key)
            if isinstance(val, str) and "T" in val:
                try:
                    dt = datetime.datetime.fromisoformat(val.replace("Z", "+00:00"))
                    dt_local = dt.astimezone(tenant_tz) if dt.tzinfo else dt
                    data[tf_key] = dt_local.strftime("%H:%M:%S")
                except ValueError:
                    pass

        reg_emp_id = data.get("employeeId_id") or data.get("employeeId") or caller_id
        reg_date = data.get("workedDate") or data.get("startDate") or data.get("requestDate")
        if reg_date and (data.get("requestedCheckIn") or data.get("requestedCheckOut")):
            _validate_regularization_against_shift(
                reg_emp_id,
                reg_date,
                data.get("requestedCheckIn"),
                data.get("requestedCheckOut"),
            )

        data["status"] = "Pending"
        return data

    def before_update(self, context, instance, data):
        super().before_update(context, instance, data)
        _assert_attendance_unlocked(instance.startDate, instance.endDate, employee=instance.employeeId_id, context=context)
        if isinstance(data, dict) and any(k in data for k in ("startDate", "endDate", "employeeId", "employeeId_id")):
            new_start = data.get("startDate", instance.startDate)
            new_end = data.get("endDate", instance.endDate)
            new_emp = data.get("employeeId_id") or data.get("employeeId") or instance.employeeId_id
            _assert_attendance_unlocked(new_start, new_end, employee=new_emp, context=context)
        return _guard_request_mutation(context, instance, data)

    def before_delete(self, context, instance):
        super().before_delete(context, instance)
        _assert_attendance_unlocked(instance.startDate, instance.endDate, employee=instance.employeeId_id, context=context)

    def after_create(self, context, instance):
        _notify_request_submitted(
            context,
            instance,
            "WFH",
            f"{instance.startDate} to {instance.endDate}",
        )
        return instance

    def after_update(self, context, instance):
        if instance.status == "Approved":
            from .models import Attendance
            curr_date = instance.startDate
            while curr_date <= instance.endDate:
                Attendance.objects.update_or_create(
                    employee=instance.employeeId,
                    date=curr_date,
                    defaults={"status": "Work From Home"}
                )
                curr_date += datetime.timedelta(days=1)

        _notify_request_decision(
            context,
            instance,
            "WFH",
            f"{instance.startDate} to {instance.endDate}",
        )
        return instance


@register_service("leave_transaction")
class LeaveTransactionService(BaseService):
    def check_permission(self, context):
        if getattr(context, "is_superadmin", False):
            return True
        if not getattr(context, "user", None) or not getattr(context.user, "is_authenticated", False):
            return False
        if getattr(context, "action", None) == "read":
            return True
        return None

    def get_policy_scope(self, context):
        if getattr(context, "is_superadmin", False):
            return models.Q()
        from populate_core.policy.engine import PolicyEngine
        if PolicyEngine.has_capability(context, "attendance.all"):
            return models.Q()
        return models.Q(employeeId=context.user)

    def before_create(self, context, data):
        from django.contrib.auth import get_user_model
        from .models import LeaveType

        emp_raw = data.get("employeeId") or data.get("employee_id") or data.get("employee")
        emp_id = emp_raw.id if hasattr(emp_raw, "id") else emp_raw
        if not emp_id or not get_user_model().objects.filter(pk=emp_id, is_active=True, status=1).exists():
            raise ValidationError("A valid active employee is required.")
        data["employeeId_id"] = int(emp_id)

        lt_raw = data.get("leaveTypeId") or data.get("leaveTypeId_id") or data.get("leave_type_id")
        lt_id = lt_raw.id if hasattr(lt_raw, "id") else lt_raw
        if not lt_id or not LeaveType.objects.filter(pk=lt_id, status=1).exists():
            raise ValidationError("A valid active leave type is required.")
        data["leaveTypeId_id"] = int(lt_id)

        tx_type = str(data.get("type") or "").strip()
        allowed_types = {"credit", "debit", "adjustment_credit", "adjustment_debit", "carry_forward"}
        if tx_type not in allowed_types:
            raise ValidationError("Invalid leave transaction type.")
        data["type"] = tx_type

        qty = _safe_quota_float(data.get("quantity"))
        if qty is None or qty <= 0:
            raise ValidationError("Adjustment quantity must be greater than 0.")
        data["quantity"] = qty

        reason = str(data.get("description") or "").strip()
        if tx_type in {"adjustment_credit", "adjustment_debit"} and not reason:
            raise ValidationError("A reason is required for manual balance adjustments.")
        data["description"] = reason
        data["status"] = 1
        return data


# ============================================================================
# 6. PERMISSION & HOLIDAY OVERRIDE SERVICES
# ============================================================================

@register_service("permission_transaction")
class PermissionTransactionService(_AttendanceTierGateMixin, BaseService):
    feature_key = "short_permissions"

    def check_permission(self, context):
        if context.is_superadmin:
            return True

        if not getattr(context, "user", None) or not getattr(context.user, "is_authenticated", False):
            return False

        return None

    def get_policy_scope(self, context):
        if context.is_superadmin:
            return None

        from populate_core.policy.engine import PolicyEngine
        if PolicyEngine.has_capability(context, "permission_transaction.all"):
            return models.Q(lifecycle_status=1)

        user = context.user
        return models.Q(lifecycle_status=1) & (
            models.Q(employee=user)
            | models.Q(employee__reporting_manager=user)
            | models.Q(employee__team_lead=user)
        )

    def before_create(self, context, data):
        _require_att_feature(context, self.feature_key)
        target_emp_id = data.get("employee") or data.get("employee_id") or data.get("employeeId")

        from populate_core.policy.engine import PolicyEngine
        has_manage = context.is_superadmin or PolicyEngine.has_capability(context, "permission_transaction.create")

        if not has_manage or not target_emp_id:
            emp_pk = context.user.id
        else:
            emp_pk = target_emp_id if not hasattr(target_emp_id, "id") else target_emp_id.id

        data["employee_id"] = emp_pk

        if not data.get("date"):
            raise ValueError("date is required for permission transaction.")
        _assert_attendance_unlocked(data["date"], employee=emp_pk, context=context)
        if not data.get("duration_minutes") and not data.get("durationMinutes"):
            raise ValueError("duration_minutes is required.")

        raw_mins = data.get("duration_minutes") or data.get("durationMinutes")
        try:
            dur_mins = int(raw_mins)
        except (TypeError, ValueError):
            raise ValidationError("duration_minutes must be a positive integer.")
        if dur_mins <= 0:
            raise ValidationError("duration_minutes must be greater than zero.")

        data["duration_minutes"] = dur_mins
        data["status"] = data.get("status", "AutoConsumed")
        data["lifecycle_status"] = 1

        if data["status"] in ("Approved", "AutoConsumed", "Pending"):
            from .models import PermissionBalance, PermissionTransaction
            tx_date_raw = data["date"]
            tx_date = (
                datetime.date.fromisoformat(str(tx_date_raw)[:10])
                if isinstance(tx_date_raw, str)
                else tx_date_raw
            )
            hours_requested = float(dur_mins) / 60.0
            bal = PermissionBalance.objects.filter(
                employee_id=emp_pk,
                year=tx_date.year,
                month=tx_date.month,
                status=1,
            ).first()
            if bal is not None:
                rem = float(bal.remaining_hours or 0.0)
            else:
                policy, _ = _resolve_policy_and_shift(emp_pk, tx_date)
                rem = float(policy.permission_quota_hours) if policy else 2.0
            pending_mins = sum(
                int(m or 0)
                for m in PermissionTransaction.objects.filter(
                    employee_id=emp_pk,
                    date__year=tx_date.year,
                    date__month=tx_date.month,
                    status="Pending",
                    lifecycle_status=1,
                ).values_list("duration_minutes", flat=True)
            )
            effective_rem = max(0.0, rem - (pending_mins / 60.0))
            if hours_requested > effective_rem:
                raise ValidationError(
                    f"Insufficient monthly permission quota ({effective_rem:.2f}h remaining, {hours_requested:.2f}h requested)."
                )
        return data

    def before_update(self, context, instance, data):
        super().before_update(context, instance, data)
        _assert_attendance_unlocked(instance.date, employee=instance.employee_id, context=context)
        if isinstance(data, dict) and any(k in data for k in ("date", "employee", "employee_id", "employeeId")):
            new_date = data.get("date") or instance.date
            new_emp = data.get("employee_id") or data.get("employee") or data.get("employeeId") or instance.employee_id
            _assert_attendance_unlocked(new_date, employee=new_emp, context=context)
        return data

    def before_delete(self, context, instance):
        super().before_delete(context, instance)
        _assert_attendance_unlocked(instance.date, employee=instance.employee_id, context=context)

    def after_create(self, context, instance):
        # Auto-debit permission balance for employee for this year/month atomically
        if instance.status in ("Approved", "AutoConsumed"):
            from .models import PermissionBalance
            tx_date = instance.date
            hours_debited = instance.duration_minutes / 60.0
            policy, _ = _resolve_policy_and_shift(instance.employee, tx_date)
            quota_hrs = float(policy.permission_quota_hours) if policy else 2.0

            with transaction.atomic():
                bal = (
                    PermissionBalance.objects.select_for_update()
                    .filter(employee=instance.employee, year=tx_date.year, month=tx_date.month)
                    .first()
                )
                if bal is None:
                    bal = PermissionBalance.objects.create(
                        employee=instance.employee,
                        year=tx_date.year,
                        month=tx_date.month,
                        granted_hours=quota_hrs,
                        used_hours=0.0,
                        remaining_hours=quota_hrs,
                        status=1,
                    )
                total_quota = float(bal.granted_hours) + float(bal.carried_forward_hours)
                if float(bal.used_hours) + hours_debited > total_quota:
                    raise ValidationError(
                        f"Insufficient monthly permission quota ({max(0.0, total_quota - float(bal.used_hours)):.2f}h remaining)."
                    )
                bal.used_hours = float(bal.used_hours) + hours_debited
                bal.remaining_hours = max(0.0, total_quota - bal.used_hours)
                bal.save()

        return instance


@register_service("permission_balance")
class PermissionBalanceService(_AttendanceTierGateMixin, BaseService):
    feature_key = "short_permissions"

    def check_permission(self, context):
        if context.is_superadmin:
            return True

        if not getattr(context, "user", None) or not getattr(context.user, "is_authenticated", False):
            return False

        return None

    def get_policy_scope(self, context):
        if context.is_superadmin:
            return None

        from populate_core.policy.engine import PolicyEngine
        if PolicyEngine.has_capability(context, "permission_balance.all"):
            return models.Q(status=1)

        user = context.user
        return models.Q(status=1) & (
            models.Q(employee=user)
            | models.Q(employee__reporting_manager=user)
            | models.Q(employee__team_lead=user)
        )

    @staticmethod
    def _month_bounds(year, month):
        import calendar
        y = int(year)
        m = int(month)
        last_day = calendar.monthrange(y, m)[1]
        return datetime.date(y, m, 1), datetime.date(y, m, last_day)

    def before_create(self, context, data):
        super().before_create(context, data)
        emp = data.get("employee") or data.get("employee_id") or getattr(context.user, "id", None)
        if data.get("year") and data.get("month"):
            m_start, m_end = self._month_bounds(data["year"], data["month"])
            _assert_attendance_unlocked(m_start, m_end, employee=emp, context=context)
        return data

    def before_update(self, context, instance, data):
        super().before_update(context, instance, data)
        m_start, m_end = self._month_bounds(instance.year, instance.month)
        _assert_attendance_unlocked(m_start, m_end, employee=instance.employee_id, context=context)
        return data

    def before_delete(self, context, instance):
        super().before_delete(context, instance)
        m_start, m_end = self._month_bounds(instance.year, instance.month)
        _assert_attendance_unlocked(m_start, m_end, employee=instance.employee_id, context=context)


@register_service("holiday_override")
class HolidayOverrideService(_AttendanceTierGateMixin, BaseService):
    feature_key = "holiday_overrides"

    def check_permission(self, context):
        if context.is_superadmin:
            return True

        if not getattr(context, "user", None) or not getattr(context.user, "is_authenticated", False):
            return False

        return None


@register_service("shift")
class ShiftService(_AttendanceTierGateMixin, BaseService):
    feature_key = "shift_rosters"


def _parse_iso_date(raw_val, field_name):
    import re
    from django.utils import timezone

    if isinstance(raw_val, datetime.datetime):
        if timezone.is_aware(raw_val):
            return timezone.localtime(raw_val).date()
        return raw_val.date()
    if isinstance(raw_val, datetime.date):
        return raw_val
    if isinstance(raw_val, str):
        text = raw_val.strip()
        if not text:
            return None
        # Strict YYYY-MM-DD (rejects week dates like 2026-W52-4, compact 20261224, or trailing garbage).
        if re.fullmatch(r"\d{4}-\d{2}-\d{2}", text):
            try:
                return datetime.date.fromisoformat(text)
            except ValueError:
                raise ValidationError(f"Invalid {field_name}. Use YYYY-MM-DD format.")
        if "T" in text or " " in text:
            try:
                dt = datetime.datetime.fromisoformat(text.replace("Z", "+00:00"))
                if timezone.is_aware(dt):
                    return timezone.localtime(dt).date()
                return dt.date()
            except ValueError:
                raise ValidationError(f"Invalid {field_name}. Use YYYY-MM-DD format.")
        raise ValidationError(f"Invalid {field_name}. Use YYYY-MM-DD format.")
    raise ValidationError(f"Invalid {field_name}. Use YYYY-MM-DD format.")


def _parse_binary_status(raw_status, field_name="status"):
    if isinstance(raw_status, (bool, float)):
        raise ValidationError(f"{field_name} must be 0 or 1.")
    if isinstance(raw_status, int):
        parsed = raw_status
    elif isinstance(raw_status, str) and raw_status.strip() in ("0", "1"):
        parsed = int(raw_status.strip())
    else:
        raise ValidationError(f"{field_name} must be 0 or 1.")
    if parsed not in (0, 1):
        raise ValidationError(f"{field_name} must be 0 or 1.")
    return parsed


def _parse_strict_bool(raw_val, field_name="is_active"):
    if isinstance(raw_val, bool):
        return raw_val
    raise ValidationError(f"{field_name} must be a boolean.")


@register_service("shift_assignment")
class ShiftAssignmentService(_AttendanceTierGateMixin, BaseService):
    feature_key = "shift_rosters"

    def get_policy_scope(self, context):
        if getattr(context, "is_superadmin", False):
            return models.Q()
        from populate_core.policy.engine import PolicyEngine
        if PolicyEngine.has_capability(context, "attendance.all") or PolicyEngine.has_capability(context, "shift_rosters.manage"):
            return models.Q()
        return (
            models.Q(employeeId=context.user)
            | models.Q(employeeId__reporting_manager=context.user)
            | models.Q(employeeId__team_lead=context.user)
        )

    @staticmethod
    def _extract_fk_id(data, field_name, instance=None, label=None):
        fk_key = f"{field_name}_id"
        if field_name in data:
            raw_val = data.get(field_name)
        elif fk_key in data:
            raw_val = data.get(fk_key)
        elif instance is not None:
            return getattr(instance, fk_key, None)
        else:
            raw_val = None

        if isinstance(raw_val, models.Model):
            return raw_val.pk
        if isinstance(raw_val, dict):
            raw_val = raw_val.get("id") or raw_val.get("_id")
        if raw_val is None or isinstance(raw_val, bool) or str(raw_val).strip() == "":
            raise ValidationError(f"{label or field_name} is required.")
        try:
            pk = int(raw_val)
            if pk <= 0:
                raise ValueError
            return pk
        except (TypeError, ValueError):
            raise ValidationError(f"{label or field_name} must be a valid positive ID.")

    @staticmethod
    def _format_employee_label(emp_obj, emp_id):
        if emp_obj is None:
            return f"Employee #{emp_id}"
        full = f"{getattr(emp_obj, 'first_name', '') or ''} {getattr(emp_obj, 'last_name', '') or ''}".strip()
        return full or getattr(emp_obj, "email", None) or getattr(emp_obj, "username", None) or f"Employee #{emp_id}"

    def _validate_and_normalize(self, data, instance=None):
        from django.contrib.auth import get_user_model
        from .models import Shift

        emp_id = self._extract_fk_id(data, "employeeId", instance=instance, label="employeeId")
        shift_id = self._extract_fk_id(data, "shiftId", instance=instance, label="shiftId")

        User = get_user_model()
        emp_obj = User.objects.filter(pk=emp_id).only(
            "id", "first_name", "last_name", "email", "username", "is_active"
        ).first()
        if emp_obj is None:
            raise ValidationError(f"Employee #{emp_id} does not exist.")
        if (instance is None or instance.employeeId_id != emp_id) and not getattr(emp_obj, "is_active", True):
            raise ValidationError(
                f"Cannot assign shift to inactive employee ({self._format_employee_label(emp_obj, emp_id)})."
            )

        shift_obj = Shift.objects.filter(pk=shift_id, is_active=True, status=1).only("id", "name").first()
        if shift_obj is None:
            raise ValidationError(f"Selected shift (#{shift_id}) does not exist or is inactive.")

        raw_start = data.get("start_date", instance.start_date if instance else None)
        if raw_start is None or (isinstance(raw_start, str) and not raw_start.strip()):
            raise ValidationError("start_date is required.")
        start_date = _parse_iso_date(raw_start, "start_date")

        raw_end = data.get("end_date", instance.end_date if instance else None)
        end_date = None if raw_end is None else _parse_iso_date(raw_end, "end_date")
        if end_date is not None and end_date < start_date:
            raise ValidationError("end_date cannot be earlier than start_date.")

        raw_active = _parse_strict_bool(
            data.get("is_active", instance.is_active if instance else True),
            "is_active",
        )
        next_status = _parse_binary_status(data.get("status", instance.status if instance else 1))

        # Canonicalize FK keys so populate_core persists cleanly whether caller sent id or _id.
        data.pop("employeeId_id", None)
        data.pop("shiftId_id", None)
        data["employeeId"] = emp_obj
        data["shiftId"] = shift_obj
        data["start_date"] = start_date
        data["end_date"] = end_date
        data["is_active"] = raw_active
        data["status"] = next_status
        return data, emp_obj

    def _assert_no_overlap(
        self,
        emp_obj,
        start_date,
        end_date,
        exclude_pk=None,
        ignore_open_ended_before=False,
    ):
        from .models import ShiftAssignment

        qs = ShiftAssignment.objects.select_related("shiftId").filter(
            employeeId_id=emp_obj.pk,
            is_active=True,
            status=1,
        )
        if exclude_pk is not None:
            qs = qs.exclude(pk=exclude_pk)
        if end_date is not None:
            qs = qs.filter(start_date__lte=end_date)
        qs = qs.filter(models.Q(end_date__isnull=True) | models.Q(end_date__gte=start_date))
        if ignore_open_ended_before:
            qs = qs.exclude(start_date__lt=start_date, end_date__isnull=True)

        conflict = qs.order_by("start_date", "id").first()
        if conflict is not None:
            emp_label = self._format_employee_label(emp_obj, emp_obj.pk)
            end_label = conflict.end_date.isoformat() if conflict.end_date else "ongoing"
            shift_label = conflict.shiftId.name if conflict.shiftId_id else "existing shift"
            raise ValidationError(
                f"{emp_label} already has an overlapping shift ({shift_label}: "
                f"{conflict.start_date.isoformat()} to {end_label}). "
                f"Pick a later start date or close the existing assignment first."
            )

    def before_create(self, context, data):
        from django.contrib.auth import get_user_model
        from .models import ShiftAssignment

        data, emp_obj = self._validate_and_normalize(data)
        _assert_attendance_unlocked(
            data["start_date"],
            data["end_date"] or datetime.date.max,
            employee=emp_obj,
            context=context,
        )
        if data["is_active"] and data["status"] == 1:
            # P1-1: Reject duplicate active rows for the same employee in a single bulk batch
            # regardless of row order (forward, reversed, or identical start_date).
            meta = getattr(context, "metadata", None)
            if isinstance(meta, dict):
                seen = meta.setdefault("_shift_assign_seen_emp_ids", set())
                if emp_obj.pk in seen:
                    emp_label = self._format_employee_label(emp_obj, emp_obj.pk)
                    raise ValidationError(
                        f"Duplicate shift assignment for {emp_label} in the same batch. "
                        f"Submit only one active shift change per employee at a time."
                    )
                seen.add(emp_obj.pk)

            # P0-1 & P0-2: Lock employee row, validate overlap, and close prior open-ended rows
            # INSIDE the same transaction as the insert (rolls back atomically on any batch failure).
            with transaction.atomic():
                get_user_model().objects.select_for_update().filter(pk=emp_obj.pk).first()
                self._assert_no_overlap(
                    emp_obj,
                    data["start_date"],
                    data["end_date"],
                    ignore_open_ended_before=True,
                )
                prev_end = data["start_date"] - datetime.timedelta(days=1)
                (
                    ShiftAssignment.objects.select_for_update()
                    .filter(
                        employeeId_id=emp_obj.pk,
                        is_active=True,
                        status=1,
                        start_date__lt=data["start_date"],
                        end_date__isnull=True,
                    )
                    .update(end_date=prev_end)
                )
        return data

    def before_update(self, context, instance, data):
        from django.contrib.auth import get_user_model

        _assert_attendance_unlocked(
            instance.start_date,
            instance.end_date or datetime.date.max,
            employee=instance.employeeId_id,
            context=context,
        )
        data, emp_obj = self._validate_and_normalize(data, instance=instance)
        _assert_attendance_unlocked(
            data["start_date"],
            data["end_date"] or datetime.date.max,
            employee=emp_obj,
            context=context,
        )
        if data["is_active"] and data["status"] == 1:
            with transaction.atomic():
                get_user_model().objects.select_for_update().filter(pk=emp_obj.pk).first()
                self._assert_no_overlap(
                    emp_obj,
                    data["start_date"],
                    data["end_date"],
                    exclude_pk=instance.pk,
                )
        return data

    def before_delete(self, context, instance):
        super().before_delete(context, instance)
        _assert_attendance_unlocked(
            instance.start_date,
            instance.end_date or datetime.date.max,
            employee=instance.employeeId_id,
            context=context,
        )

    @staticmethod
    def _notify_shift_assigned(context, instance, is_update=False):
        if not getattr(instance, "is_active", True) or getattr(instance, "status", 1) != 1:
            return
        emp_id = getattr(instance, "employeeId_id", None)
        if not emp_id:
            return
        caller_id = getattr(getattr(context, "user", None), "id", None)
        shift_name = getattr(getattr(instance, "shiftId", None), "name", None) or "Assigned Shift"
        start_str = instance.start_date.isoformat() if getattr(instance, "start_date", None) else ""
        end_str = f" to {instance.end_date.isoformat()}" if getattr(instance, "end_date", None) else " onwards"
        action_word = "updated" if is_update else "assigned"
        _send_attendance_notification(
            recipient_id=emp_id,
            sender_id=caller_id,
            title=f"Shift {action_word.capitalize()}: {shift_name}",
            message=f"Your shift has been {action_word} to {shift_name} ({start_str}{end_str}).",
            path="/attendance?tab=schedule",
            ntype="attendance_shift",
        )

    def after_create(self, context, instance):
        self._notify_shift_assigned(context, instance, is_update=False)
        return instance

    def after_update(self, context, instance):
        self._notify_shift_assigned(context, instance, is_update=True)
        return instance


@register_service("attendance_policy")
class AttendancePolicyService(_AttendanceTierGateMixin, BaseService):
    feature_key = "attendance_policies"

    @staticmethod
    def _validate_policy_payload(data, instance=None):
        def _finite_float(key, default_val, min_val=None, max_val=None, allow_zero=True):
            raw = data.get(key, getattr(instance, key, default_val) if instance else default_val)
            if isinstance(raw, bool):
                raise ValidationError(f"{key} must be a valid number, not a boolean.")
            try:
                val = float(raw)
            except (TypeError, ValueError):
                raise ValidationError(f"{key} must be a valid number.")
            if not math.isfinite(val):
                raise ValidationError(f"{key} must be a finite number.")
            if allow_zero and min_val is not None and val < min_val:
                raise ValidationError(f"{key} must be at least {min_val}.")
            if not allow_zero and min_val is not None and val <= min_val:
                raise ValidationError(f"{key} must be greater than {min_val}.")
            if max_val is not None and val > max_val:
                raise ValidationError(f"{key} cannot exceed {max_val}.")
            return val

        half_day = _finite_float("half_day_threshold_hours", 4.0, min_val=0.0, max_val=24.0, allow_zero=False)
        full_day = _finite_float("full_day_threshold_hours", 8.0, min_val=0.0, max_val=24.0, allow_zero=False)
        if full_day <= half_day:
            raise ValidationError("full_day_threshold_hours must be greater than half_day_threshold_hours.")

        if "permission_quota_hours" in data or instance is None:
            data["permission_quota_hours"] = _finite_float("permission_quota_hours", 2.0, min_val=0.0, max_val=40.0)
        if "overtime_multiplier" in data or instance is None:
            data["overtime_multiplier"] = _finite_float("overtime_multiplier", 1.5, min_val=1.0, max_val=5.0)
        if "leave_encashment_max_days" in data or instance is None:
            data["leave_encashment_max_days"] = _finite_float("leave_encashment_max_days", 0.0, min_val=0.0, max_val=365.0)

        if "week_off_days" in data:
            raw_days = data.get("week_off_days")
            if raw_days is None:
                data["week_off_days"] = []
            elif not isinstance(raw_days, list):
                raise ValidationError("week_off_days must be a list of weekday integers (0=Mon .. 6=Sun).")
            else:
                cleaned = []
                for item in raw_days:
                    if isinstance(item, bool) or not isinstance(item, int) or not (0 <= item <= 6):
                        raise ValidationError("week_off_days entries must be integers between 0 (Mon) and 6 (Sun).")
                    if item not in cleaned:
                        cleaned.append(item)
                data["week_off_days"] = cleaned

        if "half_day_threshold_hours" in data or instance is None:
            data["half_day_threshold_hours"] = half_day
        if "full_day_threshold_hours" in data or instance is None:
            data["full_day_threshold_hours"] = full_day
        return data

    def before_create(self, context, data):
        return self._validate_policy_payload(data)

    def before_update(self, context, instance, data):
        return self._validate_policy_payload(data, instance=instance)


@register_service("policy_assignment")
class PolicyAssignmentService(_AttendanceTierGateMixin, BaseService):
    feature_key = "attendance_policies"

    @staticmethod
    def _parse_date(raw_val, field_name):
        return _parse_iso_date(raw_val, field_name)

    def _validate_and_normalize(self, data, instance=None):
        from .models import PolicyAssignment

        scope_type = str(
            data.get("scope_type", instance.scope_type if instance else "company")
        ).strip().lower()
        if scope_type not in PolicyAssignment.SCOPE_PRIORITY:
            raise ValidationError(
                f"Invalid scope_type '{scope_type}'. Must be one of: {', '.join(PolicyAssignment.SCOPE_PRIORITY.keys())}."
            )
        data["scope_type"] = scope_type
        data["priority"] = PolicyAssignment.SCOPE_PRIORITY[scope_type]

        if scope_type == "company":
            data["scope_id"] = None
        else:
            raw_scope_id = data.get("scope_id", instance.scope_id if instance else None)
            if raw_scope_id is None or str(raw_scope_id).strip() == "":
                raise ValidationError(f"scope_id is required when scope_type is '{scope_type}'.")
            try:
                scope_id = int(raw_scope_id)
                if scope_id <= 0:
                    raise ValueError
            except (TypeError, ValueError):
                raise ValidationError("scope_id must be a positive integer.")
            data["scope_id"] = scope_id

        raw_from = data.get("effective_from", instance.effective_from if instance else None)
        if raw_from is None or (isinstance(raw_from, str) and not raw_from.strip()):
            raise ValidationError("effective_from date is required.")
        eff_from = self._parse_date(raw_from, "effective_from")
        data["effective_from"] = eff_from

        raw_to = data.get("effective_to", instance.effective_to if instance else None)
        eff_to = None if raw_to is None else self._parse_date(raw_to, "effective_to")
        data["effective_to"] = eff_to

        if eff_to is not None and eff_to < eff_from:
            raise ValidationError("effective_to cannot be earlier than effective_from.")

        data["is_active"] = _parse_strict_bool(
            data.get("is_active", instance.is_active if instance else True),
            "is_active",
        )
        data["status"] = _parse_binary_status(data.get("status", instance.status if instance else 1))

        return data

    @staticmethod
    def _assert_no_overlap(scope_type, scope_id, eff_from, eff_to, exclude_pk=None, ignore_open_ended_before=False):
        from .models import PolicyAssignment

        qs = PolicyAssignment.objects.filter(
            scope_type=scope_type,
            scope_id=scope_id,
            is_active=True,
            status=1,
        )
        if exclude_pk is not None:
            qs = qs.exclude(pk=exclude_pk)
        if eff_to is not None:
            qs = qs.filter(effective_from__lte=eff_to)
        qs = qs.filter(models.Q(effective_to__isnull=True) | models.Q(effective_to__gte=eff_from))
        if ignore_open_ended_before:
            qs = qs.exclude(effective_from__lt=eff_from, effective_to__isnull=True)
        if qs.exists():
            raise ValidationError(
                "An active policy assignment already overlaps this date range for the same scope. Close or adjust the existing assignment first."
            )

    @staticmethod
    def _assert_policy_scope_unlocked(scope_type, scope_id, eff_from, eff_to, context):
        kwargs = {
            "start_date": eff_from,
            "end_date": eff_to or datetime.date.max,
            "context": context,
        }
        if scope_type == "department" and scope_id is not None:
            kwargs["department_id"] = scope_id
        elif scope_type == "employee" and scope_id is not None:
            kwargs["employee"] = scope_id
        _assert_attendance_unlocked(**kwargs)

    def before_create(self, context, data):
        data = self._validate_and_normalize(data)
        self._assert_policy_scope_unlocked(
            data["scope_type"],
            data["scope_id"],
            data["effective_from"],
            data["effective_to"],
            context,
        )
        if data["is_active"] and data["status"] == 1:
            # Validate no overlapping closed/same-day/future assignments WITHOUT mutating DB yet.
            self._assert_no_overlap(
                data["scope_type"],
                data["scope_id"],
                data["effective_from"],
                data["effective_to"],
                ignore_open_ended_before=True,
            )
        return data

    def after_create(self, context, instance):
        from .models import PolicyAssignment

        # Safely close prior open-ended assignment post-commit inside an atomic row lock.
        if instance.is_active and instance.status == 1:
            prev_end = instance.effective_from - datetime.timedelta(days=1)
            with transaction.atomic():
                (
                    PolicyAssignment.objects.select_for_update()
                    .filter(
                        scope_type=instance.scope_type,
                        scope_id=instance.scope_id,
                        is_active=True,
                        status=1,
                        effective_from__lt=instance.effective_from,
                        effective_to__isnull=True,
                    )
                    .exclude(pk=instance.pk)
                    .update(effective_to=prev_end)
                )
        return instance

    def before_update(self, context, instance, data):
        self._assert_policy_scope_unlocked(
            instance.scope_type,
            instance.scope_id,
            instance.effective_from,
            instance.effective_to,
            context,
        )
        data = self._validate_and_normalize(data, instance=instance)
        self._assert_policy_scope_unlocked(
            data["scope_type"],
            data["scope_id"],
            data["effective_from"],
            data["effective_to"],
            context,
        )
        if data["is_active"] and data["status"] == 1:
            self._assert_no_overlap(
                data["scope_type"],
                data["scope_id"],
                data["effective_from"],
                data["effective_to"],
                exclude_pk=instance.pk,
            )
        return data

    def before_delete(self, context, instance):
        super().before_delete(context, instance)
        self._assert_policy_scope_unlocked(
            instance.scope_type,
            instance.scope_id,
            instance.effective_from,
            instance.effective_to,
            context,
        )


@register_service("holiday")
class HolidayService(_AttendanceTierGateMixin, BaseService):
    feature_key = "holiday_calendar"

    @staticmethod
    def _validate_unique_scope(data, instance=None):
        from .models import Holiday

        target_date = data.get("date", instance.date if instance else None)
        if not target_date:
            return
        if "branch" in data:
            branch_val = data.get("branch")
            branch_id = branch_val.id if hasattr(branch_val, "id") else branch_val
        elif "branch_id" in data:
            branch_id = data.get("branch_id")
        else:
            branch_id = instance.branch_id if instance else None

        qs = Holiday.objects.filter(status=1, date=target_date)
        if instance is not None:
            qs = qs.exclude(pk=instance.pk)
        if branch_id:
            conflict = qs.filter(models.Q(branch_id=branch_id) | models.Q(branch__isnull=True)).first()
        else:
            conflict = qs.first()
        if conflict is not None:
            scope_lbl = conflict.branch.name if conflict.branch_id else "All Branches"
            raise ValidationError(
                f"A holiday '{conflict.name}' already exists on {target_date} ({scope_lbl})."
            )

    def before_create(self, context, data):
        super().before_create(context, data)
        if data.get("date"):
            _assert_attendance_unlocked(data["date"], context=context)
        self._validate_unique_scope(data)
        return data

    def before_update(self, context, instance, data):
        super().before_update(context, instance, data)
        _assert_attendance_unlocked(instance.date, context=context)
        if isinstance(data, dict) and data.get("date"):
            _assert_attendance_unlocked(data["date"], context=context)
        if isinstance(data, dict):
            self._validate_unique_scope(data, instance=instance)
        return data

    def before_delete(self, context, instance):
        super().before_delete(context, instance)
        _assert_attendance_unlocked(instance.date, context=context)


@register_service("leave_type")
class LeaveTypeService(_AttendanceTierGateMixin, BaseService):
    feature_key = "basic_leave"

    @staticmethod
    def _validate_leave_type(data, instance=None):
        max_month = _safe_quota_float(
            data.get("max_days_per_month", instance.max_days_per_month if instance else None)
        )
        max_year = _safe_quota_float(
            data.get("max_days_per_year", instance.max_days_per_year if instance else None)
        )
        if max_month is not None and max_year is not None and max_year > 0 and max_month > max_year:
            raise ValidationError("Max days per month cannot exceed annual quota (max days per year).")
        return data

    def before_create(self, context, data):
        return self._validate_leave_type(data)

    def before_update(self, context, instance, data):
        return self._validate_leave_type(data, instance=instance)

    def before_delete(self, context, instance):
        from .models import Leave, LeavePolicy

        lt_id = getattr(instance, "id", None)
        lt_name = (getattr(instance, "name", "") or "").strip().lower()
        blocking_policies = []
        for pol in LeavePolicy.objects.filter(status=1).only("id", "name", "leaves_config"):
            cfg = pol.leaves_config if isinstance(pol.leaves_config, list) else []
            for item in cfg:
                if not isinstance(item, dict):
                    continue
                raw_lt = _first_non_null(item, "leave_type_id", "leaveTypeId", "leaveType", "leave_type")
                if isinstance(raw_lt, dict):
                    raw_lt = raw_lt.get("id") or raw_lt.get("_id")
                raw_name = _first_non_null(item, "leave_type_name", "leaveName", "name")
                matched_id = raw_lt is not None and str(raw_lt).isdigit() and int(raw_lt) == int(lt_id or 0)
                matched_name = bool(lt_name and raw_name and str(raw_name).strip().lower() == lt_name)
                if matched_id or matched_name:
                    blocking_policies.append(pol.name)
                    break

        if blocking_policies:
            listed = ", ".join(blocking_policies[:5])
            suffix = f" (+{len(blocking_policies) - 5} more)" if len(blocking_policies) > 5 else ""
            raise ValidationError(
                f"Cannot delete '{instance.name}' because it is used in leave policy: {listed}{suffix}. Remove it from those policies first."
            )

        in_use_requests = Leave.objects.filter(metaStatus=1, leaveTypeId=instance).count()
        if in_use_requests:
            raise ValidationError(
                f"Cannot delete '{instance.name}' because {in_use_requests} leave request(s) reference it."
            )


@register_service("leave_policy")
class LeavePolicyService(_AttendanceTierGateMixin, BaseService):
    feature_key = "basic_leave"

    @staticmethod
    def _validate_policy_data(data, instance=None):
        raw_from = data.get("effective_from", instance.effective_from if instance else None)
        if raw_from is None or (isinstance(raw_from, str) and not raw_from.strip()):
            raise ValidationError("effective_from date is required.")
        eff_from = _parse_iso_date(raw_from, "effective_from")
        data["effective_from"] = eff_from

        raw_to = data.get("effective_to", instance.effective_to if instance else None)
        eff_to = None if raw_to is None else _parse_iso_date(raw_to, "effective_to")
        if eff_to is not None and eff_to < eff_from:
            raise ValidationError("effective_to cannot be earlier than effective_from.")
        data["effective_to"] = eff_to

        data["is_active"] = _parse_strict_bool(
            data.get("is_active", instance.is_active if instance else True),
            "is_active",
        )
        data["status"] = _parse_binary_status(data.get("status", instance.status if instance else 1))

        for src_key, m2m_key in (
            ("role_ids", "applicable_roles"),
            ("department_ids", "applicable_departments"),
            ("designation_ids", "applicable_designations"),
        ):
            if src_key in data:
                raw_ids = data.pop(src_key)
                if isinstance(raw_ids, list):
                    data[m2m_key] = [int(x) for x in raw_ids if str(x).strip().isdigit()]

        if "leaves_config" in data:
            from .models import LeaveType

            cfg = data.get("leaves_config")
            if not isinstance(cfg, list):
                raise ValidationError("leaves_config must be a list of leave quota entries.")
            seen_lt_keys = set()
            lt_rows = list(LeaveType.objects.filter(status=1).values_list("id", "name"))
            valid_lt_ids = {lt_id for lt_id, _ in lt_rows}
            valid_lt_names = {(n or "").strip().lower() for _, n in lt_rows}
            normalized_cfg = []
            for item in cfg:
                if not isinstance(item, dict):
                    raise ValidationError("Each leaves_config entry must be an object.")
                raw_lt = _first_non_null(item, "leave_type_id", "leaveTypeId", "leaveType", "leave_type")
                if isinstance(raw_lt, dict):
                    raw_lt = raw_lt.get("id") or raw_lt.get("_id")
                raw_name = _first_non_null(item, "leave_type_name", "leaveName", "name")

                lt_key = None
                if raw_lt is not None:
                    if isinstance(raw_lt, bool):
                        raise ValidationError("leaves_config.leave_type_id cannot be a boolean.")
                    try:
                        lt_pk = int(raw_lt)
                        if lt_pk <= 0:
                            raise ValueError
                    except (TypeError, ValueError):
                        raise ValidationError("leaves_config.leave_type_id must be a positive integer.")
                    if lt_pk not in valid_lt_ids:
                        raise ValidationError(f"leaves_config references nonexistent or inactive leave_type_id #{lt_pk}.")
                    lt_key = f"id:{lt_pk}"
                elif raw_name is not None and str(raw_name).strip():
                    norm_name = str(raw_name).strip().lower()
                    if norm_name not in valid_lt_names:
                        raise ValidationError(f"leaves_config references nonexistent or inactive leave type '{raw_name}'.")
                    lt_key = f"name:{norm_name}"
                else:
                    raise ValidationError("Each leaves_config entry must specify leave_type_id or leave_type_name.")

                if lt_key in seen_lt_keys:
                    raise ValidationError("leaves_config contains duplicate entries for the same leave type.")
                seen_lt_keys.add(lt_key)

                item_copy = dict(item)
                for qkey in (
                    "max_days_per_year",
                    "maxDaysPerYear",
                    "max_days_per_month",
                    "maxDaysPerMonth",
                    "carry_forward_limit",
                    "carryForwardLimit",
                    "max_continuous_days",
                    "maxContinuousDays",
                ):
                    if qkey in item_copy and item_copy[qkey] is not None and item_copy[qkey] != "":
                        parsed_q = _safe_quota_float(item_copy[qkey])
                        if parsed_q is None:
                            raise ValidationError(f"leaves_config.{qkey} must be a non-negative finite number.")
                        item_copy[qkey] = parsed_q

                yr_q = _first_non_null(item_copy, "max_days_per_year", "maxDaysPerYear")
                mo_q = _first_non_null(item_copy, "max_days_per_month", "maxDaysPerMonth")
                cf_cap = _first_non_null(item_copy, "carry_forward_limit", "carryForwardLimit")
                cont_q = _first_non_null(item_copy, "max_continuous_days", "maxContinuousDays")
                if yr_q is not None and yr_q > 0:
                    if mo_q is not None and mo_q > yr_q:
                        raise ValidationError("Monthly cap cannot exceed annual quota in leaves_config.")
                    if cf_cap is not None and cf_cap > yr_q:
                        raise ValidationError("Carry-forward limit cannot exceed annual quota in leaves_config.")
                    if cont_q is not None and cont_q > yr_q:
                        raise ValidationError("Max continuous days cannot exceed annual quota in leaves_config.")
                normalized_cfg.append(item_copy)
            data["leaves_config"] = normalized_cfg
        return data

    def before_create(self, context, data):
        return self._validate_policy_data(data)

    def before_update(self, context, instance, data):
        return self._validate_policy_data(data, instance=instance)


@register_service("attendance_lock")
class AttendanceLockService(BaseService):
    def check_permission(self, context):
        if getattr(context, "is_superadmin", False):
            return True
        if not getattr(context, "user", None) or not getattr(context, "user", None).is_authenticated:
            return False
        if getattr(context, "action", None) == "read":
            return True
        return None

    def get_policy_scope(self, context):
        tenant_id = getattr(context, "tenant_id", None)
        base_q = models.Q(status=1)
        if tenant_id:
            base_q &= models.Q(tenant_id=str(tenant_id)) | models.Q(tenant_id__isnull=True)
        if getattr(context, "is_superadmin", False):
            return base_q
        from populate_core.policy.engine import PolicyEngine
        if PolicyEngine.has_capability(context, "attendance.all") or PolicyEngine.has_capability(context, "attendance_lock.read"):
            return base_q
        dept_id = getattr(context.user, "department_id", None)
        return base_q & models.Q(is_active=True) & (models.Q(department__isnull=True) | models.Q(department_id=dept_id))

    @staticmethod
    def _require_lock_admin(context):
        if getattr(context, "is_superadmin", False):
            return
        from populate_core.policy.engine import PolicyEngine
        if PolicyEngine.has_capability(context, "attendance.all") or PolicyEngine.has_capability(context, "attendance_lock.manage"):
            return
        raise AuthorizationError("Only HR admins can manage attendance lock periods.")

    @staticmethod
    def _assert_no_overlap(start_date, end_date, dept_id, tenant_id=None, exclude_pk=None):
        from .models import AttendanceLock
        qs = AttendanceLock.objects.select_for_update().filter(
            status=1,
            is_active=True,
            start_date__lte=end_date,
            end_date__gte=start_date,
        )
        if tenant_id:
            qs = qs.filter(models.Q(tenant_id=str(tenant_id)) | models.Q(tenant_id__isnull=True))
        if exclude_pk is not None:
            qs = qs.exclude(pk=exclude_pk)
        if dept_id is not None:
            qs = qs.filter(models.Q(department__isnull=True) | models.Q(department_id=dept_id))
        conflict = qs.order_by("start_date", "id").first()
        if conflict:
            raise ValidationError(
                f"Overlaps with existing active lock ({conflict.start_date} to {conflict.end_date})."
            )

    def before_create(self, context, data):
        self._require_lock_admin(context)
        start_date = _parse_iso_date(data.get("start_date"), "start_date")
        end_date = _parse_iso_date(data.get("end_date"), "end_date")
        if start_date is None or end_date is None:
            raise ValidationError("start_date and end_date are required.")
        if end_date < start_date:
            raise ValidationError("end_date must be on or after start_date.")
        if (end_date - start_date).days > 366:
            raise ValidationError("A single attendance lock period cannot exceed 367 days.")

        raw_dept = data.pop("department", None)
        if raw_dept is None:
            raw_dept = data.pop("department_id", None)
        dept_id = None
        if raw_dept is not None and str(raw_dept).strip() != "":
            try:
                dept_id = int(raw_dept.pk if hasattr(raw_dept, "pk") else raw_dept)
                if dept_id <= 0:
                    raise ValueError
            except (TypeError, ValueError):
                raise ValidationError("department must be a valid positive integer.")
            from users.models import Department
            if not Department.objects.filter(pk=dept_id).exists():
                raise ValidationError(f"Department #{dept_id} does not exist.")

        tenant_id = getattr(context, "tenant_id", None)
        with transaction.atomic():
            self._assert_no_overlap(start_date, end_date, dept_id, tenant_id=tenant_id)

        data["tenant_id"] = str(tenant_id) if tenant_id else None
        data["start_date"] = start_date
        data["end_date"] = end_date
        data["department_id"] = dept_id
        data["reason"] = str(data.get("reason") or "")[:255]
        data["locked_by_id"] = getattr(getattr(context, "user", None), "id", None)
        data["is_active"] = True
        data["status"] = 1
        data.pop("locked_at", None)
        data.pop("unlocked_by", None)
        data.pop("unlocked_by_id", None)
        data.pop("unlocked_at", None)
        return data

    def before_update(self, context, instance, data):
        self._require_lock_admin(context)
        for immutable_key in (
            "start_date",
            "end_date",
            "department",
            "department_id",
            "locked_by",
            "locked_by_id",
            "locked_at",
            "status",
            "tenant_id",
        ):
            if immutable_key in data:
                raise ValidationError(
                    "Lock dates, status, and department scope cannot be modified after creation. Unlock via is_active=false instead."
                )

        if "reason" in data:
            data["reason"] = str(data.get("reason") or "")[:255]

        data.pop("unlocked_by", None)
        data.pop("unlocked_by_id", None)
        data.pop("unlocked_at", None)

        if "is_active" in data:
            new_active = _parse_strict_bool(data["is_active"], "is_active")
            data["is_active"] = new_active
            if instance.is_active and not new_active:
                data["unlocked_by_id"] = getattr(getattr(context, "user", None), "id", None)
                data["unlocked_at"] = timezone.now()
            elif not instance.is_active and new_active:
                with transaction.atomic():
                    self._assert_no_overlap(
                        instance.start_date,
                        instance.end_date,
                        instance.department_id,
                        tenant_id=instance.tenant_id or getattr(context, "tenant_id", None),
                        exclude_pk=instance.pk,
                    )
                data["unlocked_by_id"] = None
                data["unlocked_at"] = None
        return data

    def before_delete(self, context, instance):
        self._require_lock_admin(context)
        if instance.is_active:
            raise ValidationError("Unlock the attendance period before deleting the lock record.")


# ============================================================================
# 11. OPTIONAL HOLIDAYS, OVERTIME APPROVALS & SHIFT SWAPS
# ============================================================================

@register_service("holiday_selection")
class HolidaySelectionService(_AttendanceTierGateMixin, BaseService):
    def get_policy_scope(self, context):
        if getattr(context, "is_superadmin", False):
            return models.Q()
        from populate_core.policy.engine import PolicyEngine
        if PolicyEngine.has_capability(context, "attendance.all"):
            return models.Q()
        return models.Q(employeeId=context.user)

    def before_create(self, context, data):
        from .models import AttendancePolicy, Holiday, HolidaySelection
        emp_id = data.get("employeeId") or getattr(context.user, "id", None)
        hol_id = data.get("holidayId") or data.get("holidayId_id")
        if not emp_id or not hol_id:
            raise ValidationError("employeeId and holidayId are required.")
        hol = Holiday.objects.filter(pk=hol_id, status=1).first()
        if not hol or not hol.is_optional:
            raise ValidationError("Only active optional/floating holidays can be selected.")
        yr = int(data.get("year") or hol.date.year)
        if HolidaySelection.objects.filter(employeeId_id=emp_id, holidayId_id=hol.pk, status=1).exists():
            raise ValidationError("You have already selected this optional holiday.")

        policy = AttendancePolicy.objects.filter(status=1).order_by("-id").first()
        max_opt = int(getattr(policy, "max_optional_holidays", 0) or 0)
        if max_opt > 0:
            used = HolidaySelection.objects.filter(employeeId_id=emp_id, year=yr, status=1).count()
            if used >= max_opt:
                raise ValidationError(f"Optional holiday quota ({max_opt} per year) reached.")

        data["employeeId_id"] = emp_id
        data["holidayId_id"] = hol.pk
        data["year"] = yr
        data["status"] = 1
        return data


@register_service("overtime_request")
class OvertimeRequestService(_AttendanceTierGateMixin, BaseService):
    def check_permission(self, context):
        if getattr(context, "is_superadmin", False):
            return True
        if not getattr(context, "user", None) or not getattr(context.user, "is_authenticated", False):
            return False
        return None

    def get_policy_scope(self, context):
        if getattr(context, "is_superadmin", False):
            return models.Q()
        from populate_core.policy.engine import PolicyEngine
        if PolicyEngine.has_capability(context, "attendance.all"):
            return models.Q()
        return (
            models.Q(employeeId=context.user)
            | models.Q(employeeId__reporting_manager=context.user)
            | models.Q(employeeId__team_lead=context.user)
        )

    def before_create(self, context, data):
        from .models import Attendance, OvertimeRequest
        emp_id = data.get("employeeId") or getattr(context.user, "id", None)
        ot_date_raw = data.get("date")
        if not emp_id or not ot_date_raw:
            raise ValidationError("employeeId and date are required.")
        ot_date = datetime.date.fromisoformat(str(ot_date_raw)[:10]) if isinstance(ot_date_raw, str) else ot_date_raw
        _assert_attendance_unlocked(ot_date, employee=emp_id, context=context)

        att = Attendance.objects.filter(employee_id=emp_id, date=ot_date).first()
        ot_hrs = float(data.get("overtime_hours") or (att.overtime_hours if att else 0) or 0)
        if ot_hrs <= 0:
            raise ValidationError("Overtime hours must be greater than 0.")
        if OvertimeRequest.objects.filter(employeeId_id=emp_id, date=ot_date, status__in=["Pending", "Approved"], meta_status=1).exists():
            raise ValidationError("An overtime request already exists for this date.")

        data["employeeId_id"] = emp_id
        data["attendanceId_id"] = att.pk if att else data.get("attendanceId")
        data["date"] = ot_date
        data["overtime_hours"] = round(ot_hrs, 2)
        data["status"] = "Pending"
        return data

    def before_update(self, context, instance, data):
        _assert_attendance_unlocked(instance.date, employee=instance.employeeId_id, context=context)
        return _guard_request_mutation(context, instance, data)

    def after_update(self, context, instance):
        _notify_request_decision(context, instance, "Overtime", f"{instance.date} ({instance.overtime_hours}h)")
        return instance


@register_service("shift_swap_request")
class ShiftSwapRequestService(_AttendanceTierGateMixin, BaseService):
    def check_permission(self, context):
        if getattr(context, "is_superadmin", False):
            return True
        if not getattr(context, "user", None) or not getattr(context.user, "is_authenticated", False):
            return False
        return None

    def get_policy_scope(self, context):
        if getattr(context, "is_superadmin", False):
            return models.Q()
        from populate_core.policy.engine import PolicyEngine
        if PolicyEngine.has_capability(context, "attendance.all"):
            return models.Q()
        return (
            models.Q(employeeId=context.user)
            | models.Q(targetEmployeeId=context.user)
            | models.Q(employeeId__reporting_manager=context.user)
            | models.Q(employeeId__team_lead=context.user)
        )

    def before_create(self, context, data):
        from .models import ShiftSwapRequest
        emp_id = data.get("employeeId") or getattr(context.user, "id", None)
        target_id = data.get("targetEmployeeId") or data.get("targetEmployeeId_id")
        swap_date_raw = data.get("swap_date")
        if not emp_id or not target_id or not swap_date_raw:
            raise ValidationError("employeeId, targetEmployeeId, and swap_date are required.")
        if str(emp_id) == str(target_id):
            raise ValidationError("Cannot swap a shift with yourself.")
        swap_date = datetime.date.fromisoformat(str(swap_date_raw)[:10]) if isinstance(swap_date_raw, str) else swap_date_raw
        _assert_attendance_unlocked(swap_date, employee=emp_id, context=context)
        if ShiftSwapRequest.objects.filter(employeeId_id=emp_id, swap_date=swap_date, status="Pending", meta_status=1).exists():
            raise ValidationError("A pending shift swap request already exists for this date.")

        data["employeeId_id"] = emp_id
        data["targetEmployeeId_id"] = target_id
        data["swap_date"] = swap_date
        data["status"] = "Pending"
        return data

    def before_update(self, context, instance, data):
        _assert_attendance_unlocked(instance.swap_date, employee=instance.employeeId_id, context=context)
        return _guard_request_mutation(context, instance, data)

    def after_update(self, context, instance):
        meta = getattr(context, "metadata", None) or {}
        if meta.get("_status_changed_to") == "Approved":
            from .models import ShiftAssignment
            if instance.targetShiftId_id:
                ShiftAssignment.objects.create(
                    employeeId_id=instance.employeeId_id,
                    shiftId_id=instance.targetShiftId_id,
                    start_date=instance.swap_date,
                    end_date=instance.swap_date,
                    is_active=True,
                    status=1,
                )
            if instance.requesterShiftId_id:
                ShiftAssignment.objects.create(
                    employeeId_id=instance.targetEmployeeId_id,
                    shiftId_id=instance.requesterShiftId_id,
                    start_date=instance.swap_date,
                    end_date=instance.swap_date,
                    is_active=True,
                    status=1,
                )
        _notify_request_decision(context, instance, "Shift Swap", f"{instance.swap_date}")
        return instance


@register_service("shift_rotation")
class ShiftRotationService(_AttendanceTierGateMixin, BaseService):
    feature_key = "shift_rosters"

    def check_permission(self, context):
        if getattr(context, "is_superadmin", False):
            return True
        if not getattr(context, "user", None) or not getattr(context.user, "is_authenticated", False):
            return False
        return None

    def before_create(self, context, data):
        from .models import Shift

        name = str(data.get("name") or "").strip()
        if not name:
            raise ValidationError("Rotation rule name is required.")
        seq = data.get("shift_sequence") or []
        if not isinstance(seq, list) or len(seq) < 2:
            raise ValidationError("Select at least 2 shifts in sequence for a rotation rule.")
        try:
            clean_seq = [int(sid) for sid in seq]
        except (TypeError, ValueError):
            raise ValidationError("shift_sequence must contain valid shift IDs.")
        valid_ids = set(Shift.objects.filter(id__in=clean_seq, is_active=True, status=1).values_list("id", flat=True))
        if len(valid_ids) != len(set(clean_seq)):
            raise ValidationError("One or more selected shifts do not exist or are inactive.")

        interval = int(data.get("interval_days") or 7)
        if interval < 1 or interval > 90:
            raise ValidationError("interval_days must be between 1 and 90.")

        start_raw = data.get("start_date")
        if not start_raw:
            raise ValidationError("start_date is required.")
        start_date = _parse_iso_date(start_raw, "start_date")

        data["name"] = name
        data["shift_sequence"] = clean_seq
        data["interval_days"] = interval
        data["start_date"] = start_date
        data["is_active"] = bool(data.get("is_active", True))
        data["status"] = 1 if data["is_active"] else 0
        return data


def _resolve_carry_forward_rule(emp_id, lt, target_date):
    """Return (carry_forward_enabled: bool, carry_forward_limit: float|None) from active policy or LeaveType."""
    from .models import LeavePolicy

    eff_date = target_date or datetime.date.today()
    max_year, _, pol_name, _ = _resolve_leave_policy_details(emp_id, lt, target_date=eff_date)
    cf_enabled = bool(getattr(lt, "carry_forward", False))
    cf_limit = None
    if pol_name:
        pol = LeavePolicy.objects.filter(name=pol_name, status=1, is_active=True).order_by("-version", "-id").first()
        if pol:
            entry = _extract_leave_config_entry(pol, lt)
            if isinstance(entry, dict):
                raw_cf = _first_non_null(entry, "carryForward", "carry_forward")
                if raw_cf is not None:
                    cf_enabled = bool(raw_cf)
                raw_lim = _first_non_null(entry, "carry_forward_limit", "carryForwardLimit")
                if raw_lim is not None and raw_lim != "":
                    cf_limit = _safe_quota_float(raw_lim)
    return max_year, cf_enabled, cf_limit


def execute_leave_rollover(from_year, to_year, dry_run=True, actor=None):
    """Compute (and optionally apply) year-end carry-forward leave balance rollover."""
    from django.contrib.auth import get_user_model
    from django.db import transaction
    from .models import Leave, LeaveTransaction, LeaveType

    from_year = int(from_year)
    to_year = int(to_year)
    if to_year != from_year + 1:
        raise ValidationError("Target year must be the next calendar year after From year.")

    year_start = datetime.date(from_year, 1, 1)
    year_end = datetime.date(from_year, 12, 31)
    UserModel = get_user_model()
    employees = list(UserModel.objects.filter(is_active=True, status=1).only("id", "first_name", "last_name", "email"))
    leave_types = [lt for lt in LeaveType.objects.filter(status=1, is_active=True) if not _is_unpaid_leave_type(lt)]

    existing_keys = set(
        LeaveTransaction.objects.filter(
            status=1,
            type="carry_forward",
            sourceModel="leave_rollover",
            sourceId=to_year,
        ).values_list("employeeId_id", "leaveTypeId_id")
    )

    preview_rows = []
    tx_to_create = []
    emp_seen = set()
    total_carried = 0.0
    total_lapsed = 0.0

    for emp in employees:
        emp_name = f"{emp.first_name or ''} {emp.last_name or ''}".strip() or emp.email or f"Employee #{emp.id}"
        for lt in leave_types:
            if (emp.id, lt.id) in existing_keys:
                continue
            pol_year, cf_enabled, cf_limit = _resolve_carry_forward_rule(emp.id, lt, year_end)
            base_quota = pol_year if pol_year is not None else float(getattr(lt, "max_days_per_year", 0) or 0)

            txs = LeaveTransaction.objects.filter(
                status=1,
                employeeId_id=emp.id,
                leaveTypeId_id=lt.id,
                created_at__date__gte=year_start,
                created_at__date__lte=year_end,
            )
            credits = sum(float(t.quantity or 0) for t in txs if t.type in ("credit", "carry_forward", "adjustment_credit"))
            debits = sum(float(t.quantity or 0) for t in txs if t.type in ("debit", "adjustment_debit"))
            approved_days = (
                Leave.objects.filter(
                    metaStatus=1,
                    employeeId_id=emp.id,
                    leaveTypeId_id=lt.id,
                    status="Approved",
                    startDate__gte=year_start,
                    startDate__lte=year_end,
                ).aggregate(total=models.Sum("totalDays"))["total"]
                or 0.0
            )
            remaining = max(0.0, round(base_quota + credits - float(approved_days) - debits, 2))
            if remaining <= 0:
                continue

            if not cf_enabled or (cf_limit is not None and cf_limit <= 0):
                carried = 0.0
            elif cf_limit is not None:
                carried = round(min(remaining, cf_limit), 2)
            else:
                carried = remaining
            lapsed = round(max(0.0, remaining - carried), 2)

            emp_seen.add(emp.id)
            total_carried = round(total_carried + carried, 2)
            total_lapsed = round(total_lapsed + lapsed, 2)
            if len(preview_rows) < 250:
                preview_rows.append({
                    "employee_id": emp.id,
                    "employee_name": emp_name,
                    "leave_type_id": lt.id,
                    "leave_type_name": lt.name,
                    "remaining_days": remaining,
                    "carried_days": carried,
                    "lapsed_days": lapsed,
                })
            if not dry_run and carried > 0:
                tx_to_create.append(
                    LeaveTransaction(
                        employeeId_id=emp.id,
                        leaveTypeId_id=lt.id,
                        type="carry_forward",
                        sourceModel="leave_rollover",
                        sourceId=to_year,
                        quantity=carried,
                        description=f"Year-end carry-forward from {from_year} to {to_year}",
                        status=1,
                    )
                )

    if not dry_run and tx_to_create:
        with transaction.atomic():
            LeaveTransaction.objects.bulk_create(tx_to_create)

    return {
        "from_year": from_year,
        "to_year": to_year,
        "dry_run": bool(dry_run),
        "employees_processed": len(emp_seen),
        "total_days_carried": total_carried,
        "total_days_lapsed": total_lapsed,
        "preview_rows": preview_rows,
    }


@register_service("leave_rollover")
class LeaveRolloverService(_AttendanceTierGateMixin, BaseService):
    feature_key = "basic_leave"

    def before_create(self, context, data):
        from_year = data.get("from_year")
        to_year = data.get("to_year")
        if not from_year or not to_year:
            raise ValidationError("Both from_year and to_year are required.")
        dry_run = bool(data.get("dry_run", True))
        actor = getattr(context, "user", None)
        summary = execute_leave_rollover(from_year, to_year, dry_run=dry_run, actor=actor)
        data.update(summary)
        if actor and getattr(actor, "is_authenticated", False):
            data["executed_by"] = actor
        data["status"] = 1
        return data
