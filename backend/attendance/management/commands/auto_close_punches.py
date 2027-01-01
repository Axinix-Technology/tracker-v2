import datetime
from django.core.management.base import BaseCommand
from django.db import transaction
from django.utils import timezone

from attendance.models import Attendance, AttendancePunch
from attendance.services import (
    _get_tenant_tz,
    _resolve_policy_and_shift,
    _sync_attendance_from_punches,
)


class Command(BaseCommand):
    help = "Auto-closes open attendance punches past shift end + policy auto_checkout_grace_mins."

    def handle(self, *args, **options):
        now_utc = timezone.now()
        open_punches = list(
            AttendancePunch.objects.select_related("attendance__employee", "attendance__employee__branch")
            .filter(is_open=True, status=1, punch_type="work")
        )
        closed_count = 0

        for punch in open_punches:
            att = punch.attendance
            emp = att.employee
            policy, shift = _resolve_policy_and_shift(emp, att.date)
            if not policy or not getattr(policy, "auto_checkout_enabled", False):
                continue
            if not shift or not getattr(shift, "end_time", None):
                continue

            tz = _get_tenant_tz(None, employee=emp)
            end_date = (
                att.date + datetime.timedelta(days=1)
                if shift.end_time <= shift.start_time
                else att.date
            )
            grace_mins = int(getattr(policy, "auto_checkout_grace_mins", 60) or 60)
            shift_end_dt = datetime.datetime.combine(end_date, shift.end_time, tzinfo=tz)
            cutoff_dt = shift_end_dt + datetime.timedelta(minutes=grace_mins)

            if now_utc.astimezone(tz) >= cutoff_dt:
                with transaction.atomic():
                    locked_att = Attendance.objects.select_for_update().get(pk=att.pk)
                    punch.check_out = shift_end_dt
                    punch.is_open = None
                    punch.auto_closed = True
                    punch.save(update_fields=["check_out", "is_open", "auto_closed"])
                    _sync_attendance_from_punches(locked_att, tz)
                closed_count += 1

        self.stdout.write(self.style.SUCCESS(f"Auto-closed {closed_count} open punch session(s)."))
