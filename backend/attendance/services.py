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
)


def _get_tenant_tz(context):
    tz_name = "Asia/Kolkata"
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


def _resolve_policy_and_shift(employee, target_date):
    from .models import AttendancePolicy, Shift, ShiftAssignment
    policy = AttendancePolicy.objects.filter(status=1).order_by("-id").first()
    shift = None
    if employee is not None and target_date is not None:
        assign = (
            ShiftAssignment.objects.select_related("shiftId")
            .filter(
                employeeId=employee,
                is_active=True,
                status=1,
                start_date__lte=target_date,
            )
            .filter(models.Q(end_date__isnull=True) | models.Q(end_date__gte=target_date))
            .order_by("-start_date")
            .first()
        )
        if assign:
            shift = assign.shiftId
    if shift is None:
        shift = Shift.objects.filter(is_active=True, status=1).order_by("id").first()
    return policy, shift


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
    policy, shift = _resolve_policy_and_shift(att.employee, att.date)

    full_day_hrs = policy.full_day_threshold_hours if policy else 8.0
    half_day_hrs = policy.half_day_threshold_hours if policy else 4.0

    overtime_hours = max(0.0, round(work_hours - full_day_hrs, 2)) if last_out else 0.0
    update_fields = ["check_in", "check_out", "check_in_at", "check_out_at", "work_hours", "overtime_hours"]

    if last_out and att.status not in ("On Leave", "Work From Home"):
        if 0 < work_hours < half_day_hrs:
            att.status = "Half Day"
        else:
            att.status = "Present"
        update_fields.append("status")

    att.check_in_at = first_in
    att.check_out_at = last_out
    att.check_in = first_in.astimezone(tenant_tz).time()
    att.check_out = last_out.astimezone(tenant_tz).time() if last_out else None
    att.work_hours = work_hours
    att.overtime_hours = overtime_hours
    att.save(update_fields=update_fields)
    return att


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
            | models.Q(employee__professionalInfo__reporting_manager=context.user)
            | models.Q(employee__professionalInfo__team_lead=context.user)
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
        elif "employee" in data and "employee_id" not in data:
            emp = data["employee"]
            data["employee_id"] = emp.id if hasattr(emp, "id") else emp

        if has_checkin_intent:
            target_date = data.get("date") or timezone.now().date()
            if isinstance(target_date, str):
                target_date = datetime.date.fromisoformat(target_date[:10])
            emp_ref = data.get("employee_id") or getattr(context.user, "id", None)
            policy, _ = _resolve_policy_and_shift(emp_ref, target_date)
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
        return instance

    def before_update(self, context, instance, data):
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

        if "workType" in data and "work_type" not in data:
            data["work_type"] = data.pop("workType")

        for k in _CLIENT_DERIVED_ATTENDANCE_FIELDS:
            data.pop(k, None)
        for k in ("employeeName", "managerId"):
            data.pop(k, None)

        if has_checkin or has_checkout:
            policy, _ = _resolve_policy_and_shift(instance.employee, instance.date)
            _validate_geofence(policy, loc, employee=instance.employee, target_date=instance.date, att_status=instance.status)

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
                        check_in_location=loc,
                    )
                _sync_attendance_from_punches(att, tenant_tz)
        return instance

    def after_read(self, context, data):
        if not isinstance(data, dict) or not data.get("id"):
            return data

        from .models import AttendancePunch
        tenant_tz = _get_tenant_tz(context)
        att_id = data["id"]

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

        # Derive isLate dynamically from assigned Shift + grace_period_mins (fallback AttendancePolicy)
        is_late = bool(data.get("is_late", False) or data.get("isLate", False))
        ci_val = data.get("checkIn")
        if not is_late and ci_val:
            try:
                ci_dt = datetime.datetime.fromisoformat(str(ci_val))
                ci_local = ci_dt.astimezone(tenant_tz) if ci_dt.tzinfo else ci_dt
                target_d = datetime.date.fromisoformat(str(data.get("date"))[:10]) if data.get("date") else ci_local.date()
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
            | models.Q(attendance__employee__professionalInfo__reporting_manager=context.user)
            | models.Q(attendance__employee__professionalInfo__team_lead=context.user)
        )

    def before_create(self, context, data):
        from .models import Attendance
        att_id = data.get("attendance") or data.get("attendance_id")
        if not att_id:
            raise ValueError("attendance is required.")
        att = Attendance.objects.filter(pk=att_id).first()
        if not att:
            raise ValueError("Attendance record not found.")
        if not getattr(context, "is_superadmin", False) and att.employee_id != context.user.id:
            raise AuthorizationError("Cannot create punch for another employee.", code="FORBIDDEN", status_code=403)
        data["tenant_id"] = getattr(context, "tenant_id", None)
        data["check_in"] = timezone.now()
        data.pop("check_out", None)
        data["is_open"] = True
        return data

    def before_update(self, context, instance, data):
        if not getattr(context, "is_superadmin", False) and instance.attendance.employee_id != context.user.id:
            raise AuthorizationError("Cannot modify another employee's punch.", code="FORBIDDEN", status_code=403)
        data.pop("check_in", None)
        if "check_out" in data or "checkOut" in data:
            data.pop("checkOut", None)
            data["check_out"] = timezone.now()
            data["is_open"] = None
        return data

    def after_create(self, context, instance):
        if instance.attendance_id:
            _sync_attendance_from_punches(instance.attendance, _get_tenant_tz(context))
        return instance

    def after_update(self, context, instance):
        if instance.attendance_id:
            _sync_attendance_from_punches(instance.attendance, _get_tenant_tz(context))
        return instance


def _get_leave_read_cache(context):
    cache = context.metadata.get("_att_read_cache")
    if cache is not None:
        return cache

    from django.contrib.auth import get_user_model
    from .models import LeaveTransaction, LeaveType

    User = get_user_model()
    users_map = {}
    for u in User.objects.values("id", "first_name", "last_name", "username", "email"):
        full = f"{u['first_name'] or ''} {u['last_name'] or ''}".strip()
        users_map[u["id"]] = full or u["username"] or u["email"] or "Employee"

    lt_map = {
        lt["id"]: lt
        for lt in LeaveType.objects.values("id", "name", "max_days_per_year", "max_days_per_month")
    }

    today = datetime.date.today()
    tx_by_pair = {}
    for tx in (
        LeaveTransaction.objects.filter(status=1)
        .filter(models.Q(expiryDate__isnull=True) | models.Q(expiryDate__gte=today))
        .values("employeeId_id", "leaveTypeId_id", "type", "quantity")
    ):
        key = (tx["employeeId_id"], tx["leaveTypeId_id"])
        tx_by_pair.setdefault(key, []).append(tx)

    cache = {"users": users_map, "leave_types": lt_map, "tx_by_pair": tx_by_pair}
    context.metadata["_att_read_cache"] = cache
    return cache


def _compute_balance_from_cache(cache, emp_id, lt_pk):
    txs = cache["tx_by_pair"].get((emp_id, lt_pk), [])
    if any(t["type"] == "LEAVE_CREDIT" for t in txs):
        return round(sum(float(t["quantity"]) for t in txs), 2)
    lt = cache["leave_types"].get(lt_pk)
    base_quota = float(lt["max_days_per_year"]) if lt else 0.0
    return round(base_quota + sum(float(t["quantity"]) for t in txs), 2)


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


def _compute_available_leave_balance(emp_id, lt, exclude_leave_id=None):
    from .models import Leave, LeaveTransaction
    if not lt or _is_unpaid_leave_type(lt):
        return None
    today = datetime.date.today()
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
        net_tx = float(lt.max_days_per_year or 0.0) + sum(float(t["quantity"]) for t in txs)

    pending_qs = Leave.objects.filter(
        employeeId_id=emp_id,
        leaveTypeId_id=lt.pk,
        status="Pending",
    )
    if exclude_leave_id is not None:
        pending_qs = pending_qs.exclude(pk=exclude_leave_id)
    pending_days = sum(float(d or 0.0) for d in pending_qs.values_list("totalDays", flat=True))
    return round(net_tx - pending_days, 2)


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


@register_service("leave")
class LeaveService(BaseService):
    def get_policy_scope(self, context):
        if getattr(context, "is_superadmin", False):
            return models.Q()
        from populate_core.policy.engine import PolicyEngine
        if PolicyEngine.has_capability(context, "attendance.all"):
            return models.Q()
        return (
            models.Q(employeeId=context.user)
            | models.Q(employeeId__professionalInfo__reporting_manager=context.user)
            | models.Q(employeeId__professionalInfo__team_lead=context.user)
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

        from django.contrib.auth import get_user_model
        from .models import Holiday, Leave, LeaveTransaction, LeaveType

        emp_id = data.get("employeeId") or getattr(context.user, "id", None)
        if not emp_id:
            raise ValidationError("employeeId is required.")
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

            # Check for overlapping active leaves
            overlapping = Leave.objects.filter(
                employeeId_id=emp_id,
                status__in=["Pending", "Approved"],
                startDate__lte=end_date,
                endDate__gte=start_date
            ).exists()

            if overlapping:
                raise ValidationError("An overlapping leave request already exists for this date range.")

            # Exclude weekends (Sunday) and configured Holidays (respecting active HolidayOverrides)
            holiday_dates = _get_effective_holiday_dates(start_date, end_date, employee_id=emp_id)
            working_days = 0
            curr = start_date
            while curr <= end_date:
                if curr.weekday() != 6 and curr not in holiday_dates:
                    working_days += 1
                curr += datetime.timedelta(days=1)

            if working_days <= 0:
                raise ValidationError("Selected range contains only weekends or holidays.")

            if is_half_day and start_date == end_date and working_days == 1:
                total_days = 0.5
            else:
                total_days = float(working_days)

            # Validate LeaveTransaction + Pending balance unless unpaid/LOP
            leave_type_id = data.get("leaveTypeId") or data.get("leaveTypeId_id")
            if leave_type_id:
                lt_pk = leave_type_id.id if hasattr(leave_type_id, "id") else leave_type_id
                lt = LeaveType.objects.filter(pk=lt_pk).first()
                if lt and not data.get("leaveName"):
                    data["leaveName"] = lt.name
                available = _compute_available_leave_balance(emp_id, lt)
                if available is not None and total_days > available:
                    raise ValidationError(
                        f"Insufficient leave balance ({available:.1f} days available, {total_days:.1f} requested)."
                    )

        data["totalDays"] = total_days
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

        data["status"] = "Pending"
        return data

    def before_update(self, context, instance, data):
        if isinstance(data, dict) and (data.get("approvals") or data.get("currentStepIndex") is not None or len(getattr(instance, "approvals", None) or []) > 1):
            _require_att_feature(context, "multi_tier_leave")
        return _guard_request_mutation(context, instance, data)

    def after_create(self, context, instance):
        # Hold per-employee row lock inside transaction.atomic() to serialize concurrent requests
        if instance.leaveTypeId_id and not _is_unpaid_leave_type(instance.leaveTypeId):
            from django.contrib.auth import get_user_model
            from .models import Leave, LeaveTransaction
            User = get_user_model()
            with transaction.atomic():
                User.objects.select_for_update().filter(pk=instance.employeeId_id).first()
                lt = instance.leaveTypeId
                today = datetime.date.today()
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
                    net_tx = float(lt.max_days_per_year or 0.0) + sum(float(t["quantity"]) for t in txs)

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
                    instance.delete()
                    raise ValidationError(
                        f"Insufficient leave balance ({net_tx:.1f} days available)."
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


def _guard_request_mutation(context, instance, data, employee_field="employeeId_id"):
    """Enforce valid status transitions and block self-approval/self-rejection."""
    if not isinstance(data, dict):
        return data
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

    def get_policy_scope(self, context):
        if getattr(context, "is_superadmin", False):
            return models.Q()
        from populate_core.policy.engine import PolicyEngine
        if PolicyEngine.has_capability(context, "attendance.all"):
            return models.Q()
        return (
            models.Q(employeeId=context.user)
            | models.Q(employeeId__professionalInfo__reporting_manager=context.user)
            | models.Q(employeeId__professionalInfo__team_lead=context.user)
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

        data["status"] = "Pending"
        return data

    def before_update(self, context, instance, data):
        super().before_update(context, instance, data)
        return _guard_request_mutation(context, instance, data)

    def after_read(self, context, data):
        if isinstance(data, dict) and not data.get("employeeName"):
            emp_val = data.get("employeeId") or data.get("employeeId_id")
            data["employeeName"] = _resolve_employee_name(emp_val)
        return data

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
                else:
                    AttendancePunch.objects.create(
                        attendance=att,
                        tenant_id=getattr(context, "tenant_id", None),
                        check_in=dt_in,
                        check_out=dt_out,
                        is_open=None,
                    )

                att.status = "Present"
                att.save(update_fields=["status"])
                _sync_attendance_from_punches(att, tenant_tz)

        return instance


@register_service("comp_off_request")
class CompOffService(_AttendanceTierGateMixin, BaseService):
    feature_key = "comp_off"

    def get_policy_scope(self, context):
        if getattr(context, "is_superadmin", False):
            return models.Q()
        from populate_core.policy.engine import PolicyEngine
        if PolicyEngine.has_capability(context, "attendance.all"):
            return models.Q()
        return (
            models.Q(employeeId=context.user)
            | models.Q(employeeId__professionalInfo__reporting_manager=context.user)
            | models.Q(employeeId__professionalInfo__team_lead=context.user)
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

        data["status"] = "Pending"
        return data

    def before_update(self, context, instance, data):
        super().before_update(context, instance, data)
        return _guard_request_mutation(context, instance, data)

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

        return instance


@register_service("wfh_request")
class WFHService(_AttendanceTierGateMixin, BaseService):
    feature_key = "wfh"

    def get_policy_scope(self, context):
        if getattr(context, "is_superadmin", False):
            return models.Q()
        from populate_core.policy.engine import PolicyEngine
        if PolicyEngine.has_capability(context, "attendance.all"):
            return models.Q()
        return (
            models.Q(employeeId=context.user)
            | models.Q(employeeId__professionalInfo__reporting_manager=context.user)
            | models.Q(employeeId__professionalInfo__team_lead=context.user)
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

        data["status"] = "Pending"
        return data

    def before_update(self, context, instance, data):
        super().before_update(context, instance, data)
        return _guard_request_mutation(context, instance, data)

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

        return instance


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
            | models.Q(employee__professionalInfo__reporting_manager=user)
            | models.Q(employee__professionalInfo__team_lead=user)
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
            | models.Q(employee__professionalInfo__reporting_manager=user)
            | models.Q(employee__professionalInfo__team_lead=user)
        )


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


@register_service("shift_assignment")
class ShiftAssignmentService(_AttendanceTierGateMixin, BaseService):
    feature_key = "shift_rosters"


@register_service("attendance_policy")
class AttendancePolicyService(_AttendanceTierGateMixin, BaseService):
    feature_key = "attendance_policies"


@register_service("holiday")
class HolidayService(_AttendanceTierGateMixin, BaseService):
    feature_key = "holiday_calendar"


@register_service("leave_type")
class LeaveTypeService(_AttendanceTierGateMixin, BaseService):
    feature_key = "basic_leave"


@register_service("leave_policy")
class LeavePolicyService(_AttendanceTierGateMixin, BaseService):
    feature_key = "basic_leave"
