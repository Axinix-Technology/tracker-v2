import datetime
from django.core.management.base import BaseCommand

from attendance.models import LeaveRolloverRun
from attendance.services import execute_leave_rollover


class Command(BaseCommand):
    help = "Run or preview year-end carry-forward leave balance rollover."

    def add_arguments(self, parser):
        current_year = datetime.date.today().year
        parser.add_argument("--from-year", type=int, default=current_year - 1)
        parser.add_argument("--to-year", type=int, default=current_year)
        parser.add_argument("--apply", action="store_true", help="Persist carry_forward transactions (default is dry-run).")

    def handle(self, *args, **options):
        from_year = options["from_year"]
        to_year = options["to_year"]
        dry_run = not options["apply"]

        summary = execute_leave_rollover(from_year, to_year, dry_run=dry_run)
        LeaveRolloverRun.objects.create(**summary)
        mode = "DRY RUN" if dry_run else "APPLIED"
        self.stdout.write(
            self.style.SUCCESS(
                f"[{mode}] {from_year} -> {to_year}: "
                f"{summary['employees_processed']} employee(s), "
                f"{summary['total_days_carried']}d carried, "
                f"{summary['total_days_lapsed']}d lapsed."
            )
        )
