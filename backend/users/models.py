from django.db import models
from django.contrib.auth.models import AbstractUser
from django.db.models.signals import post_save
from django.dispatch import receiver
from populate_core.registry import register_model

@register_model("country_master", table_type="master", status_field="status", aliases=["countries", "country"])
class CountryMaster(models.Model):
    name = models.CharField(max_length=100, unique=True)
    code = models.CharField(max_length=4, unique=True, db_index=True)
    iso3 = models.CharField(max_length=3, blank=True, null=True)
    phone_code = models.CharField(max_length=10, blank=True, null=True)
    currency_code = models.CharField(max_length=10, blank=True, null=True)
    currency_symbol = models.CharField(max_length=10, blank=True, null=True)
    flag_emoji = models.CharField(max_length=10, blank=True, null=True)
    status = models.SmallIntegerField(default=1, db_index=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "country_masters"
        ordering = ["name"]

    def __str__(self):
        return self.name


@register_model("state_master", table_type="master", status_field="status", aliases=["state", "states"])
class StateMaster(models.Model):
    country = models.ForeignKey(CountryMaster, on_delete=models.PROTECT, null=True, blank=True, related_name="states")
    code = models.CharField(max_length=16, blank=True, null=True, db_index=True)
    name = models.CharField(max_length=100, db_index=True)
    is_union_territory = models.BooleanField(default=False)
    status = models.SmallIntegerField(default=1, db_index=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "state_masters"
        ordering = ["name"]
        unique_together = [("country", "name")]

    def __str__(self):
        return self.name


@register_model("city_master", table_type="master", status_field="status", aliases=["city", "cities"])
class CityMaster(models.Model):
    state = models.ForeignKey(StateMaster, on_delete=models.PROTECT, null=True, blank=True, related_name="cities")
    name = models.CharField(max_length=100, db_index=True)
    code = models.CharField(max_length=20, blank=True, null=True)
    status = models.SmallIntegerField(default=1, db_index=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "city_masters"
        ordering = ["name"]
        unique_together = [("state", "name")]

    def __str__(self):
        return self.name


@register_model("pincode_master", table_type="master", status_field="status", aliases=["pincode", "pincodes", "area_master", "areas"])
class PincodeMaster(models.Model):
    pincode = models.CharField(max_length=12, db_index=True)
    area_name = models.CharField(max_length=150)
    city = models.ForeignKey(CityMaster, on_delete=models.SET_NULL, null=True, blank=True, related_name="pincodes")
    state = models.ForeignKey(StateMaster, on_delete=models.SET_NULL, null=True, blank=True, related_name="pincodes")
    country = models.ForeignKey(CountryMaster, on_delete=models.SET_NULL, null=True, blank=True, related_name="pincodes")
    status = models.SmallIntegerField(default=1, db_index=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "pincode_masters"
        ordering = ["pincode", "area_name"]
        unique_together = [("pincode", "area_name")]

    def __str__(self):
        return f"{self.area_name} ({self.pincode})"


@register_model("role", table_type="master")
class Role(models.Model):
    name = models.CharField(max_length=64, unique=True)
    description = models.CharField(max_length=255, blank=True, null=True)
    is_superadmin = models.BooleanField(default=False, db_index=True)
    permission_version = models.PositiveIntegerField(default=1)
    status = models.SmallIntegerField(default=1, db_index=True)
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "roles"

    def __str__(self):
        return self.name


@register_model("department", table_type="master")
class Department(models.Model):
    name = models.CharField(max_length=128, unique=True)
    short_code = models.CharField(max_length=32, unique=True, blank=True, null=True)
    description = models.TextField(blank=True, null=True)
    status = models.SmallIntegerField(default=1, db_index=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "departments"

    def __str__(self):
        return self.name


@register_model("designation", table_type="master")
class Designation(models.Model):
    title = models.CharField(max_length=128, unique=True)
    description = models.TextField(blank=True, null=True)
    status = models.SmallIntegerField(default=1, db_index=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "designations"

    def __str__(self):
        return self.title


@register_model("company", table_type="master")
class Company(models.Model):
    name = models.CharField(max_length=255)
    code = models.CharField(max_length=64, unique=True, blank=True, null=True)
    email = models.EmailField(blank=True, null=True)
    phone = models.CharField(max_length=20, blank=True, null=True)
    website = models.URLField(blank=True, null=True)
    status = models.SmallIntegerField(default=1, db_index=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "companies"

    def __str__(self):
        return self.name


@register_model("branch", table_type="master", aliases=["branches"])
class Branch(models.Model):
    name = models.CharField(max_length=128, unique=True)
    code = models.CharField(max_length=32, unique=True, blank=True, null=True)
    timezone = models.CharField(max_length=64, default="Asia/Kolkata")
    address = models.CharField(max_length=255, blank=True, null=True)
    is_active = models.BooleanField(default=True, db_index=True)
    status = models.SmallIntegerField(default=1, db_index=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "branches"

    def __str__(self):
        return f"{self.name} ({self.timezone})"


@register_model("client", table_type="master", aliases=["clients"])
class Client(models.Model):
    name = models.CharField(max_length=255, unique=True)
    owner_name = models.CharField(max_length=255, blank=True, null=True)
    business_type = models.CharField(max_length=128, blank=True, null=True)
    email = models.EmailField(blank=True, null=True)
    phone = models.CharField(max_length=20, blank=True, null=True)
    status = models.SmallIntegerField(default=1, db_index=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "clients"

    def __str__(self):
        return self.name


@register_model("project_type", table_type="master", aliases=["project_types", "projecttypes"])
class ProjectType(models.Model):
    name = models.CharField(max_length=128, unique=True)
    description = models.TextField(blank=True, null=True)
    status = models.SmallIntegerField(default=1, db_index=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "project_types"

    def __str__(self):
        return self.name


@register_model("user", table_type="master", aliases=["employee", "employees"])
class User(AbstractUser):
    emp_id = models.CharField(max_length=64, unique=True, blank=True, null=True)
    role = models.ForeignKey(Role, on_delete=models.SET_NULL, null=True, blank=True, related_name="users")
    department = models.ForeignKey(Department, on_delete=models.SET_NULL, null=True, blank=True, related_name="users")
    designation = models.ForeignKey(Designation, on_delete=models.SET_NULL, null=True, blank=True, related_name="users")
    company = models.ForeignKey(Company, on_delete=models.SET_NULL, null=True, blank=True, related_name="users")
    branch = models.ForeignKey(Branch, on_delete=models.SET_NULL, null=True, blank=True, related_name="users")
    reporting_manager = models.ForeignKey("self", on_delete=models.SET_NULL, null=True, blank=True, related_name="subordinates")
    team_lead = models.ForeignKey("self", on_delete=models.SET_NULL, null=True, blank=True, related_name="team_members")
    phone = models.CharField(max_length=20, blank=True, null=True)
    profile_image = models.CharField(max_length=512, blank=True, null=True)
    gender = models.CharField(max_length=16, blank=True, null=True)
    dob = models.DateField(blank=True, null=True)
    doj = models.DateField(blank=True, null=True)
    country = models.ForeignKey(CountryMaster, on_delete=models.SET_NULL, null=True, blank=True, related_name="users")
    state = models.ForeignKey(StateMaster, on_delete=models.SET_NULL, null=True, blank=True, related_name="users")
    city = models.ForeignKey(CityMaster, on_delete=models.SET_NULL, null=True, blank=True, related_name="users")
    pincode = models.CharField(max_length=12, blank=True, null=True, db_index=True)
    address_line = models.CharField(max_length=255, blank=True, null=True)
    status = models.SmallIntegerField(default=1, db_index=True)
    is_deleted = models.BooleanField(default=False)
    must_change_password = models.BooleanField(default=False)

    class Meta:
        db_table = "users"

    def __str__(self):
        return self.username

    @property
    def is_superadmin(self):
        if self.is_superuser:
            return True
        if self.role and getattr(self.role, "is_superadmin", False):
            return True
        return False


class BasicInfo(models.Model):
    """
    Sub-entity representing employee basic info.
    Resolves dot-notation queries like 'basicInfo.firstName' from Frontend.
    """
    user = models.OneToOneField(User, on_delete=models.CASCADE, related_name="basicInfo")
    first_name = models.CharField(max_length=150, blank=True, null=True)
    last_name = models.CharField(max_length=150, blank=True, null=True)
    email = models.EmailField(blank=True, null=True)
    phone = models.CharField(max_length=20, blank=True, null=True)
    profile_image = models.CharField(max_length=512, blank=True, null=True)
    gender = models.CharField(max_length=16, blank=True, null=True)
    dob = models.DateField(blank=True, null=True)
    country = models.ForeignKey(CountryMaster, on_delete=models.SET_NULL, null=True, blank=True, related_name="basic_infos")
    state = models.ForeignKey(StateMaster, on_delete=models.SET_NULL, null=True, blank=True, related_name="basic_infos")
    city = models.ForeignKey(CityMaster, on_delete=models.SET_NULL, null=True, blank=True, related_name="basic_infos")
    pincode = models.CharField(max_length=12, blank=True, null=True)
    address_line = models.CharField(max_length=255, blank=True, null=True)
    status = models.SmallIntegerField(default=1, db_index=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "employee_basic_info"

    def __str__(self):
        return f"BasicInfo for {self.user}"

    @property
    def firstName(self):
        return self.first_name

    @property
    def lastName(self):
        return self.last_name

    @property
    def profileImage(self):
        return self.profile_image


class ProfessionalInfo(models.Model):
    """
    Sub-entity representing employee professional info.
    Resolves dot-notation queries like 'professionalInfo.department' and 'professionalInfo.designation'.
    """
    user = models.OneToOneField(User, on_delete=models.CASCADE, related_name="professionalInfo")
    emp_id = models.CharField(max_length=64, blank=True, null=True)
    role = models.ForeignKey(Role, on_delete=models.SET_NULL, null=True, blank=True, related_name="professional_infos")
    department = models.ForeignKey(Department, on_delete=models.SET_NULL, null=True, blank=True, related_name="professional_infos")
    designation = models.ForeignKey(Designation, on_delete=models.SET_NULL, null=True, blank=True, related_name="professional_infos")
    reporting_manager = models.ForeignKey(User, on_delete=models.SET_NULL, null=True, blank=True, related_name="managed_professional_infos")
    team_lead = models.ForeignKey(User, on_delete=models.SET_NULL, null=True, blank=True, related_name="lead_professional_infos")
    level = models.CharField(max_length=16, blank=True, null=True)
    doj = models.DateField(blank=True, null=True)
    status = models.SmallIntegerField(default=1, db_index=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "employee_professional_info"

    def __str__(self):
        return f"ProfessionalInfo for {self.user}"

    @property
    def empId(self):
        return self.emp_id


@receiver(post_save, sender=User)
def sync_user_sub_info(sender, instance, created, **kwargs):
    """
    Keep BasicInfo and ProfessionalInfo in sync with User model.
    """
    BasicInfo.objects.update_or_create(
        user=instance,
        defaults={
            "first_name": instance.first_name,
            "last_name": instance.last_name,
            "email": instance.email,
            "phone": instance.phone,
            "profile_image": instance.profile_image,
            "gender": instance.gender,
            "dob": instance.dob,
            "country": instance.country,
            "state": instance.state,
            "city": instance.city,
            "pincode": instance.pincode,
            "address_line": instance.address_line,
            "status": instance.status,
        }
    )
    ProfessionalInfo.objects.update_or_create(
        user=instance,
        defaults={
            "emp_id": instance.emp_id,
            "role": instance.role,
            "department": instance.department,
            "designation": instance.designation,
            "reporting_manager": instance.reporting_manager,
            "team_lead": instance.team_lead,
            "doj": instance.doj,
            "status": instance.status,
        }
    )


@register_model("financial_year", table_type="master", aliases=["financial_years", "fy"])
class FinancialYear(models.Model):
    label = models.CharField(max_length=64, unique=True)
    start_date = models.DateField(db_index=True)
    end_date = models.DateField(db_index=True)
    fy_status = models.CharField(
        max_length=24,
        default="Upcoming",
        db_index=True,
        choices=[
            ("Upcoming", "Upcoming"),
            ("Active", "Active"),
            ("Locked", "Locked"),
            ("Closed", "Closed"),
        ],
    )
    is_default_posting = models.BooleanField(default=False)
    reopen_reason = models.TextField(blank=True, default="")
    status = models.SmallIntegerField(default=1, db_index=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "financial_years"
        indexes = [
            models.Index(fields=["status", "fy_status", "start_date"]),
        ]

    def __str__(self):
        return f"{self.label} ({self.start_date} - {self.end_date})"
