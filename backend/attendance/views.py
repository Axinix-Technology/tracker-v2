"""
Self-Service Biometric Device Punch Webhook
===========================================
Organizations connect any biometric device or sync script using their
tenant-scoped `X-Integration-Key` (managed via existing ExternalIntegration).
No vendor-specific SDKs are required.

Hardening guarantees:
- Strict tenant license verification (`attendance` module must be enabled).
- Rate limiting via DRF `ScopedRateThrottle` (`biometric_punch`).
- Night-shift support (looks back up to 18 hours on previous day for open session).
- Rejects reversed timestamps (`check_out < check_in`) and far-future timestamps.
- 60-second duplicate-scan debounce.
"""

import datetime
from zoneinfo import ZoneInfo

from django.contrib.auth import get_user_model
from django.db import transaction
from django.utils import timezone
from rest_framework import status
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.views import APIView

from .models import Attendance, AttendancePunch
from .services import _sync_attendance_from_punches

_ALLOWED_ACTIONS = ("check_in", "check_out", "toggle")
_DEBOUNCE_SECONDS = 60
_NIGHT_SHIFT_LOOKBACK_HOURS = 18
_MAX_FUTURE_SKEW_SECONDS = 300


def _parse_event_timestamp(raw_ts):
    if not raw_ts:
        return timezone.now()
    try:
        dt = datetime.datetime.fromisoformat(str(raw_ts).replace("Z", "+00:00"))
        if dt.tzinfo is None:
            dt = dt.replace(tzinfo=datetime.timezone.utc)
        return dt
    except (TypeError, ValueError):
        return None


def _tenant_has_attendance_module(tenant):
    modules = getattr(tenant, "enabled_modules", None) or []
    return any(str(m).strip().lower() in ("attendance", "all", "*") for m in modules)


class BiometricPunchAPIView(APIView):
    """
    POST /api/attendance/biometric/punch/
    Header: X-Integration-Key: <tenant-integration-token>
    Body: {
      "employee_email": "alice@company.com",  // or "employee_id"
      "action": "check_in" | "check_out" | "toggle", // optional; defaults to "toggle"
      "timestamp": "2026-12-23T09:02:00+05:30",      // optional; defaults to server now
      "device_id": "lobby-door-1"                    // optional metadata
    }
    Note: Biometric machines only emit IN/OUT scans. Any gap (>= 60s) between an
    OUT and the next IN on the same day is automatically calculated as Break time.
    """

    permission_classes = [AllowAny]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "biometric_punch"

    def post(self, request):
        integration = getattr(request, "external_integration", None)
        if not integration or not getattr(integration, "is_active", False):
            return Response(
                {"success": False, "error": "Valid X-Integration-Key header is required."},
                status=status.HTTP_401_UNAUTHORIZED,
            )

        tenant = getattr(integration, "tenant", None)
        if not tenant or getattr(tenant, "status", "") != "Active":
            return Response(
                {"success": False, "error": "Tenant subscription is not active."},
                status=status.HTTP_403_FORBIDDEN,
            )
        if not _tenant_has_attendance_module(tenant):
            return Response(
                {"success": False, "error": "Attendance module is not enabled for this tenant."},
                status=status.HTTP_403_FORBIDDEN,
            )

        payload = request.data if isinstance(request.data, dict) else {}
        action = str(payload.get("action") or "toggle").strip().lower()
        if action not in _ALLOWED_ACTIONS:
            return Response(
                {
                    "success": False,
                    "error": f"Invalid action. Must be one of: {', '.join(_ALLOWED_ACTIONS)}.",
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        event_dt = _parse_event_timestamp(payload.get("timestamp"))
        if event_dt is None:
            return Response(
                {"success": False, "error": "Invalid timestamp. Use ISO-8601 format."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        now_dt = timezone.now()
        if (event_dt - now_dt).total_seconds() > _MAX_FUTURE_SKEW_SECONDS:
            return Response(
                {"success": False, "error": "Timestamp cannot be in the future."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        User = get_user_model()
        emp_id = payload.get("employee_id")
        emp_email = str(payload.get("employee_email") or "").strip().lower()
        employee = None
        if emp_id:
            employee = User.objects.filter(pk=emp_id).first()
        elif emp_email:
            employee = User.objects.filter(email__iexact=emp_email).first()

        if not employee:
            return Response(
                {"success": False, "error": "Employee not found. Provide valid employee_email or employee_id."},
                status=status.HTTP_404_NOT_FOUND,
            )

        tz_name = (
            (tenant.settings or {}).get("timezone", "Asia/Kolkata")
            if isinstance(getattr(tenant, "settings", None), dict)
            else "Asia/Kolkata"
        )
        try:
            tenant_tz = ZoneInfo(tz_name)
        except Exception:
            tenant_tz = ZoneInfo("UTC")

        local_date = event_dt.astimezone(tenant_tz).date()
        device_meta = {
            "source": "biometric_api",
            "device_id": str(payload.get("device_id") or "")[:64],
            "integration_id": getattr(integration, "id", None),
        }

        with transaction.atomic():
            from .services import _find_active_attendance_lock

            tenant_id_str = str(tenant.tenant_id)
            today_open = (
                AttendancePunch.objects.select_for_update()
                .filter(attendance__employee=employee, attendance__date=local_date, is_open=True)
                .first()
            )

            # Night-shift lookback: if no open punch today, check yesterday's record (<= 18h ago)
            # before evaluating today's lock so an overnight shift can still close on yesterday.
            att = None
            open_punch = today_open
            if not open_punch and action in ("check_out", "toggle"):
                prev_date = local_date - datetime.timedelta(days=1)
                prev_att = Attendance.objects.select_for_update().filter(employee=employee, date=prev_date).first()
                if prev_att:
                    prev_open = (
                        AttendancePunch.objects.select_for_update()
                        .filter(attendance=prev_att, is_open=True)
                        .first()
                    )
                    if prev_open and 0 <= (event_dt - prev_open.check_in).total_seconds() <= _NIGHT_SHIFT_LOOKBACK_HOURS * 3600:
                        prev_lock = _find_active_attendance_lock(prev_date, employee=employee, tenant_id=tenant_id_str)
                        if prev_lock:
                            return Response(
                                {
                                    "success": False,
                                    "error": f"Attendance is locked for {prev_lock.start_date} to {prev_lock.end_date}.",
                                },
                                status=status.HTTP_423_LOCKED,
                            )
                        att = prev_att
                        open_punch = prev_open

            if att is None:
                local_lock = _find_active_attendance_lock(local_date, employee=employee, tenant_id=tenant_id_str)
                if local_lock:
                    return Response(
                        {
                            "success": False,
                            "error": f"Attendance is locked for {local_lock.start_date} to {local_lock.end_date}.",
                        },
                        status=status.HTTP_423_LOCKED,
                    )
                att, _ = Attendance.objects.select_for_update().get_or_create(
                    employee=employee,
                    date=local_date,
                    defaults={"status": "Present", "work_type": "biometric"},
                )
                if open_punch is None:
                    open_punch = (
                        AttendancePunch.objects.select_for_update()
                        .filter(attendance=att, is_open=True)
                        .first()
                    )

            if action == "toggle":
                action = "check_out" if open_punch else "check_in"

            # Debounce accidental double-scans within 60 seconds
            last_punch = AttendancePunch.objects.filter(attendance=att, status=1).order_by("-check_in").first()
            if last_punch:
                last_ts = last_punch.check_out or last_punch.check_in
                if last_ts and abs((event_dt - last_ts).total_seconds()) < _DEBOUNCE_SECONDS:
                    return Response(
                        {
                            "success": True,
                            "ignored": True,
                            "reason": "Duplicate scan ignored within 60 seconds.",
                            "data": {"attendance_id": att.id, "status": att.status},
                        },
                        status=status.HTTP_200_OK,
                    )

            if action == "check_in":
                if open_punch:
                    return Response(
                        {"success": False, "error": "An open session already exists for this employee."},
                        status=status.HTTP_409_CONFLICT,
                    )
                AttendancePunch.objects.create(
                    attendance=att,
                    tenant_id=str(tenant.tenant_id),
                    check_in=event_dt,
                    punch_type="work",
                    is_open=True,
                    check_in_location=device_meta,
                )
            elif action == "check_out":
                if not open_punch:
                    return Response(
                        {"success": False, "error": "No open session found to check out."},
                        status=status.HTTP_409_CONFLICT,
                    )
                if event_dt < open_punch.check_in:
                    return Response(
                        {"success": False, "error": "Check-out time cannot be earlier than check-in time."},
                        status=status.HTTP_400_BAD_REQUEST,
                    )
                open_punch.check_out = event_dt
                open_punch.is_open = None
                open_punch.check_out_location = device_meta
                open_punch.save(update_fields=["check_out", "is_open", "check_out_location"])

            att = _sync_attendance_from_punches(att, tenant_tz)

        return Response(
            {
                "success": True,
                "data": {
                    "attendance_id": att.id,
                    "employee_id": employee.id,
                    "date": str(att.date),
                    "action": action,
                    "work_hours": att.work_hours,
                    "status": att.status,
                },
            },
            status=status.HTTP_200_OK,
        )
