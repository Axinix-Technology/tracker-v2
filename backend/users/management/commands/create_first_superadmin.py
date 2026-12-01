import secrets
from django.contrib.auth import get_user_model
from django.core.management.base import BaseCommand
from control_plane.licensing import ensure_test_tenant_and_license
from control_plane.models import Tenant, UserLogin
from users.models import Role


class Command(BaseCommand):
    help = "Create the first tenant SuperAdmin with a one-time random password and forced password rotation on first login."

    def add_arguments(self, parser):
        parser.add_argument("--username", required=True)
        parser.add_argument("--email", required=True)
        parser.add_argument("--tenant-id", default="axinix")
        parser.add_argument("--password", default="", help="Optional explicit password; generates a secure one-time password if omitted.")

    def handle(self, *args, **options):
        User = get_user_model()
        username = options["username"].strip()
        email = options["email"].strip()
        tenant_id = options["tenant_id"].strip()
        one_time_pw = options["password"].strip() or secrets.token_urlsafe(16)

        super_role, _ = Role.objects.get_or_create(
            name="SuperAdmin", defaults={"is_superadmin": True, "status": 1}
        )
        user, created = User.objects.get_or_create(
            username=username,
            defaults={
                "email": email,
                "role": super_role,
                "is_staff": True,
                "is_superuser": True,
                "must_change_password": True,
                "status": 1,
            },
        )
        user.set_password(one_time_pw)
        user.must_change_password = True
        user.role = super_role
        user.save()

        tenant = Tenant.objects.filter(tenant_id=tenant_id).first()
        if tenant:
            UserLogin.objects.update_or_create(
                email=email,
                tenant=tenant,
                defaults={"user_id": user.id, "is_superadmin": True, "is_active": True},
            )

        self.stdout.write(self.style.SUCCESS(
            f"{'Created' if created else 'Updated'} SuperAdmin '{username}' ({email}) with must_change_password=True."
        ))
        if not options["password"].strip():
            self.stdout.write(f"ONE_TIME_PASSWORD={one_time_pw}")
