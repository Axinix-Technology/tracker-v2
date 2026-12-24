from django.conf import settings
from django.core.validators import RegexValidator
from django.db import models
from django.utils import timezone
from populate_core.registry import register_model


# ============================================================================
# 1. TENANT (MULTI-TENANT DIRECTORY)
# ============================================================================

@register_model(
    "tenant",
    table_type="system",
    aliases=["tenants"],
    search_fields=["tenant_id", "name", "subdomain"],
    status_field="lifecycle_status",
    public_fields=["tenant_id", "name", "subdomain", "plan", "status"]
)
class Tenant(models.Model):
    tenant_id = models.CharField(max_length=64, unique=True, db_index=True)
    name = models.CharField(max_length=255, db_index=True)
    subdomain = models.CharField(max_length=128, unique=True, db_index=True)
    database_name = models.CharField(max_length=128, unique=True)
    plan = models.CharField(max_length=64, default="Enterprise")
    status = models.CharField(max_length=32, default="Active", db_index=True)  # Active, Suspended, Provisioning, Deleted
    enabled_modules = models.JSONField(
        default=list,
        help_text="e.g. ['hrms', 'attendance', 'payroll', 'billing', 'crm', 'recruitment']"
    )
    settings = models.JSONField(default=dict)
    task_key_prefix = models.CharField(
        max_length=10,
        default="AXN",
        validators=[RegexValidator(r"^[A-Z0-9]{2,10}$", "task_key_prefix must be 2-10 uppercase letters or digits.")],
    )
    storage_used_bytes = models.BigIntegerField(default=0)
    lifecycle_status = models.SmallIntegerField(default=1, db_index=True)
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "control_plane_tenants"
        indexes = [
            models.Index(fields=["status", "subdomain"]),
            models.Index(fields=["lifecycle_status", "status"]),
        ]
        ordering = ["name"]

    def __str__(self):
        return f"{self.name} [{self.subdomain}] ({self.status})"


# ============================================================================
# 2. USER LOGIN (CENTRALIZED CREDENTIAL & ROUTING DIRECTORY)
# ============================================================================

@register_model(
    "user_login",
    table_type="system",
    aliases=["user_logins", "userlogins"],
    search_fields=["email"],
    status_field="is_active",
    public_fields=[]
)
class UserLogin(models.Model):
    email = models.EmailField(db_index=True)
    tenant = models.ForeignKey(
        Tenant,
        on_delete=models.CASCADE,
        related_name="user_logins",
        db_index=True
    )
    user_id = models.IntegerField(db_index=True, help_text="Primary key of user inside tenant database")
    is_superadmin = models.BooleanField(default=False)
    is_active = models.BooleanField(default=True, db_index=True)
    last_login = models.DateTimeField(null=True, blank=True)
    lifecycle_status = models.SmallIntegerField(default=1, db_index=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "control_plane_user_logins"
        unique_together = ("email", "tenant")
        indexes = [
            models.Index(fields=["email", "is_active"]),
            models.Index(fields=["tenant", "is_active"]),
        ]

    def __str__(self):
        return f"{self.email} -> {self.tenant.subdomain} (User #{self.user_id})"


# ============================================================================
# 3. MODULE (GLOBAL MODULE ENTITLEMENT CATALOG)
# ============================================================================

@register_model(
    "module",
    table_type="system",
    aliases=["modules"],
    search_fields=["module_id", "name", "category"],
    status_field="is_active",
    public_fields=[
        "module_id",
        "name",
        "description",
        "category",
        "icon",
        "price_per_user_monthly",
        "currency",
        "features",
        "prerequisites",
        "collections",
        "is_active",
    ]
)
class Module(models.Model):
    module_id = models.CharField(max_length=64, unique=True, db_index=True)
    name = models.CharField(max_length=128)
    category = models.CharField(max_length=64, default="Operations", db_index=True)
    icon = models.CharField(max_length=64, default="Box")
    price_per_user_monthly = models.DecimalField(max_digits=10, decimal_places=2, default=30.00)
    currency = models.CharField(max_length=8, blank=True, null=True)
    description = models.TextField(blank=True, null=True)
    features = models.JSONField(
        default=list,
        help_text="Key bullet points for storefront marketing"
    )
    prerequisites = models.JSONField(
        default=list,
        help_text="e.g. ['attendance'] required before payroll"
    )
    collections = models.JSONField(
        default=list,
        help_text="Registered model names granted under this module"
    )
    is_active = models.BooleanField(default=True, db_index=True)
    lifecycle_status = models.SmallIntegerField(default=1, db_index=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "control_plane_modules"
        ordering = ["name"]

    def __str__(self):
        return f"{self.name} [{self.module_id}]"


# ============================================================================
# 4. PROVISIONING RUN (TENANT DATABASE MIGRATION & PROVISIONING LOG)
# ============================================================================

@register_model(
    "provisioning_run",
    table_type="system",
    aliases=["provisioning_runs", "provisioningruns"],
    search_fields=["database_name", "error_message"],
    status_field="lifecycle_status",
    public_fields=[]
)
class ProvisioningRun(models.Model):
    tenant = models.ForeignKey(
        Tenant,
        on_delete=models.CASCADE,
        related_name="provisioning_runs",
        db_index=True
    )
    database_name = models.CharField(max_length=128)
    status = models.CharField(max_length=32, default="Pending", db_index=True)  # Pending, In Progress, Completed, Failed
    steps_completed = models.JSONField(default=list)
    error_message = models.TextField(blank=True, null=True)
    initiated_by = models.CharField(max_length=128, default="System")
    started_at = models.DateTimeField(default=timezone.now, db_index=True)
    completed_at = models.DateTimeField(null=True, blank=True)
    lifecycle_status = models.SmallIntegerField(default=1, db_index=True)

    class Meta:
        db_table = "control_plane_provisioning_runs"
        indexes = [
            models.Index(fields=["tenant", "status"]),
            models.Index(fields=["started_at", "status"]),
        ]
        ordering = ["-started_at"]

    def __str__(self):
        return f"Provisioning for {self.tenant.subdomain} - {self.status}"


# ============================================================================
# 5. PLATFORM ROLE (PLATFORM CONTROL PLANE RBAC)
# ============================================================================

@register_model(
    "platform_role",
    table_type="system",
    aliases=["platform_roles", "platformroles"],
    search_fields=["role_id", "name"],
    status_field="lifecycle_status",
    public_fields=["role_id", "name", "description", "is_root_admin", "is_active"]
)
class PlatformRole(models.Model):
    role_id = models.CharField(max_length=64, unique=True, db_index=True)  # e.g. root_admin, management_viewer, support_engineer
    name = models.CharField(max_length=128, db_index=True)
    description = models.CharField(max_length=255, blank=True, null=True)
    is_root_admin = models.BooleanField(default=False, db_index=True)      # ONLY True for Root Admin
    permissions = models.JSONField(
        default=dict,
        help_text="e.g. {'tenants': ['read'], 'metrics': ['read'], 'modules': ['read']} or {'*': ['*']}"
    )
    is_active = models.BooleanField(default=True, db_index=True)
    lifecycle_status = models.SmallIntegerField(default=1, db_index=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "control_plane_platform_roles"
        ordering = ["name"]

    def __str__(self):
        return f"{self.name} [{self.role_id}] (Root={self.is_root_admin})"


# ============================================================================
# 6. PLATFORM USER (DEDICATED PLATFORM CONTROL PLANE OPERATORS)
# ============================================================================

@register_model(
    "platform_user",
    table_type="system",
    aliases=["platform_users", "platformusers"],
    search_fields=["username", "email", "first_name", "last_name"],
    status_field="is_active",
    public_fields=["id", "username", "email", "first_name", "last_name", "role", "is_active"]
)
class PlatformUser(models.Model):
    email = models.EmailField(unique=True, db_index=True)
    username = models.CharField(max_length=150, unique=True, db_index=True)
    password = models.CharField(max_length=255)
    first_name = models.CharField(max_length=150, blank=True, null=True)
    last_name = models.CharField(max_length=150, blank=True, null=True)
    role = models.ForeignKey(
        PlatformRole,
        on_delete=models.PROTECT,
        related_name="platform_users",
        db_index=True
    )
    is_active = models.BooleanField(default=True, db_index=True)
    last_login = models.DateTimeField(null=True, blank=True)
    lifecycle_status = models.SmallIntegerField(default=1, db_index=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "control_plane_platform_users"
        ordering = ["username"]

    def __str__(self):
        return f"{self.username} ({self.email}) [{self.role.name}]"

    def check_password(self, raw_password):
        from django.contrib.auth.hashers import check_password
        return check_password(raw_password, self.password)

    def set_password(self, raw_password):
        from django.contrib.auth.hashers import make_password
        self.password = make_password(raw_password)

    @property
    def is_authenticated(self):
        return True

    @property
    def is_anonymous(self):
        return False


# ============================================================================
# 7. RETENTION POLICY (STORAGE & DATA RETENTION RULES)
# ============================================================================

@register_model(
    "retention_policy",
    table_type="system",
    aliases=["retention_policies", "retentionpolicies"],
    search_fields=["policy_id", "module_id"],
    status_field="lifecycle_status",
    public_fields=["policy_id", "module_id", "grace_period_days", "storage_backend", "is_auto_purge_enabled"]
)
class RetentionPolicy(models.Model):
    policy_id = models.CharField(max_length=64, unique=True, db_index=True)
    module_id = models.CharField(max_length=64, default="all", db_index=True)
    grace_period_days = models.PositiveIntegerField(default=90)
    notification_days = models.JSONField(
        default=list,
        help_text="Days prior to purge to send notification emails e.g. [60, 80, 89]"
    )
    storage_backend = models.CharField(max_length=32, default="local")  # local, s3, r2
    archive_tier = models.CharField(max_length=32, default="cold_zip")   # cold_zip, glacier, coldline
    is_auto_purge_enabled = models.BooleanField(default=True, db_index=True)
    is_active = models.BooleanField(default=True, db_index=True)
    lifecycle_status = models.SmallIntegerField(default=1, db_index=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "control_plane_retention_policies"
        ordering = ["module_id"]

    def __str__(self):
        return f"RetentionPolicy [{self.module_id}] - {self.grace_period_days}d"


# ============================================================================
# 8. RETENTION EVENT (DEGRADED MODULE LIFECYCLE & PURGE LEDGER)
# ============================================================================

@register_model(
    "retention_event",
    table_type="system",
    aliases=["retention_events", "retentionevents"],
    search_fields=["module_id", "status"],
    status_field="lifecycle_status",
    public_fields=[
        "id", "tenant", "module_id", "status", "degraded_at",
        "purge_scheduled_at", "reclaimed_bytes", "purged_at"
    ]
)
class RetentionEvent(models.Model):
    tenant = models.ForeignKey(
        Tenant,
        on_delete=models.CASCADE,
        related_name="retention_events",
        db_index=True
    )
    module_id = models.CharField(max_length=64, db_index=True)
    status = models.CharField(
        max_length=32,
        default="Scheduled",
        db_index=True
    )  # Scheduled, Notified, Archived, Purged, Cancelled
    degraded_at = models.DateTimeField(default=timezone.now, db_index=True)
    purge_scheduled_at = models.DateTimeField(db_index=True)
    notifications_sent = models.JSONField(default=list)
    archive_file_url = models.CharField(max_length=512, blank=True, null=True)
    reclaimed_bytes = models.BigIntegerField(default=0)
    reclaimed_files_count = models.PositiveIntegerField(default=0)
    reclaimed_db_rows_count = models.PositiveIntegerField(default=0)
    purged_at = models.DateTimeField(null=True, blank=True)
    initiated_by = models.CharField(max_length=64, default="System_Automated")
    lifecycle_status = models.SmallIntegerField(default=1, db_index=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "control_plane_retention_events"
        indexes = [
            models.Index(fields=["tenant", "module_id", "status"]),
            models.Index(fields=["purge_scheduled_at", "status"]),
        ]
        ordering = ["-purge_scheduled_at"]

    def __str__(self):
        return f"{self.tenant.subdomain} [{self.module_id}] - {self.status}"


# ============================================================================
# 9. LICENSE (SIGNED ENTITLEMENT, SEAT & VALIDITY LEDGER)
# ============================================================================

@register_model(
    "license",
    table_type="system",
    aliases=["licenses"],
    search_fields=["license_key", "plan", "status"],
    status_field="status",
    public_fields=[],
)
class License(models.Model):
    tenant = models.OneToOneField(
        Tenant,
        on_delete=models.CASCADE,
        related_name="license",
        db_index=True,
    )
    license_key = models.CharField(max_length=64, unique=True, db_index=True)
    jti = models.CharField(max_length=64, unique=True, db_index=True)
    token_version = models.PositiveIntegerField(default=1)
    plan = models.CharField(max_length=64, default="Standard", db_index=True)
    seat_limit = models.PositiveIntegerField(default=25)
    enabled_modules = models.JSONField(default=list)
    module_entitlements = models.JSONField(default=dict)
    is_trial = models.BooleanField(default=False, db_index=True)
    status = models.CharField(
        max_length=32,
        default="Active",
        db_index=True,
    )  # Active, Trial, Grace, Expired, Suspended, Revoked, Deactivated
    issued_at = models.DateTimeField(default=timezone.now)
    valid_from = models.DateTimeField(default=timezone.now)
    expires_at = models.DateTimeField(db_index=True)
    grace_period_days = models.PositiveIntegerField(default=7)
    grace_until = models.DateTimeField(null=True, blank=True)
    trial_ends_at = models.DateTimeField(null=True, blank=True)
    signed_token = models.TextField(blank=True, default="")
    activated_at = models.DateTimeField(null=True, blank=True)
    last_heartbeat_at = models.DateTimeField(null=True, blank=True)
    suspended_at = models.DateTimeField(null=True, blank=True)
    suspension_reason = models.CharField(max_length=255, blank=True, default="")
    revoked_at = models.DateTimeField(null=True, blank=True)
    revocation_reason = models.CharField(max_length=255, blank=True, default="")
    deactivated_at = models.DateTimeField(null=True, blank=True)
    issued_by = models.CharField(max_length=128, default="System")
    lifecycle_status = models.SmallIntegerField(default=1, db_index=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "control_plane_licenses"
        indexes = [
            models.Index(fields=["status", "expires_at"]),
            models.Index(fields=["tenant", "status"]),
        ]
        ordering = ["-issued_at"]

    def __str__(self):
        return f"License[{self.license_key}] {self.tenant.tenant_id} ({self.plan}, {self.status})"


# ============================================================================
# 8. EXTERNAL WEBSITE INTEGRATION (PER-TENANT HEADLESS WEBSITE BRIDGE)
# ============================================================================

@register_model(
    "external_integration",
    table_type="system",
    aliases=["external_integrations"],
    search_fields=["website_name", "website_base_url", "default_lead_source"],
    status_field="is_active",
    public_fields=[],
)
class ExternalIntegration(models.Model):
    tenant = models.ForeignKey(
        Tenant,
        null=True,
        blank=True,
        on_delete=models.CASCADE,
        related_name="external_integrations",
        db_index=True,
    )
    website_name = models.CharField(max_length=128, default="Corporate Website")
    website_base_url = models.URLField(max_length=512, help_text="e.g. https://client-website.com")
    allowed_origins = models.JSONField(default=list, help_text="List of CORS origins allowed for this website")
    api_key = models.CharField(max_length=128, unique=True, db_index=True)
    api_key_hash = models.CharField(max_length=64, blank=True, default="", db_index=True)
    api_key_prefix = models.CharField(max_length=32, blank=True, default="")
    api_key_last_used_at = models.DateTimeField(null=True, blank=True)
    careers_enabled = models.BooleanField(default=True)
    crm_inquiries_enabled = models.BooleanField(default=True)
    default_lead_source = models.CharField(max_length=64, default="External Website")
    is_active = models.BooleanField(default=True, db_index=True)
    last_sync_at = models.DateTimeField(null=True, blank=True)
    total_inquiries_received = models.PositiveIntegerField(default=0)
    total_applications_received = models.PositiveIntegerField(default=0)
    lifecycle_status = models.SmallIntegerField(default=1, db_index=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "control_plane_external_integrations"
        indexes = [
            models.Index(fields=["api_key", "is_active"]),
            models.Index(fields=["api_key_hash", "is_active"]),
            models.Index(fields=["tenant", "is_active"]),
        ]
        ordering = ["-created_at"]

    @staticmethod
    def hash_api_key(raw_key: str) -> str:
        import hashlib
        return hashlib.sha256(str(raw_key or "").strip().encode("utf-8")).hexdigest()

    @staticmethod
    def build_key_prefix(raw_key: str) -> str:
        cleaned = str(raw_key or "").strip()
        if len(cleaned) <= 10:
            return f"{cleaned[:3]}••••" if cleaned else ""
        return f"{cleaned[:10]}••••{cleaned[-4:]}"

    def set_api_key(self, raw_key: str) -> None:
        digest = self.hash_api_key(raw_key)
        self.api_key_hash = digest
        self.api_key_prefix = self.build_key_prefix(raw_key)
        self.api_key = f"sha256:{digest[:32]}"

    def save(self, *args, **kwargs):
        # Never persist raw plaintext keys or hash empty/whitespace-only values.
        raw_key = str(self.api_key or "").strip()
        if raw_key and not raw_key.startswith("sha256:"):
            self.api_key_hash = self.hash_api_key(raw_key)
            self.api_key_prefix = self.build_key_prefix(raw_key)
            self.api_key = f"sha256:{self.api_key_hash[:32]}"
        elif not raw_key and self.api_key_hash:
            self.api_key = f"sha256:{self.api_key_hash[:32]}"
        elif not raw_key:
            self.api_key = ""
        super().save(*args, **kwargs)

    def __str__(self):
        tenant_label = self.tenant.subdomain if self.tenant else "default"
        return f"ExternalIntegration[{tenant_label}] -> {self.website_base_url}"


# ============================================================================
# 9. COMMERCIAL LICENSING & SUBSCRIPTION MODELS (BLUEPRINT §6)
# ============================================================================

@register_model(
    "module_tier",
    table_type="system",
    aliases=["module_tiers"],
    search_fields=["module_id", "tier", "display_name"],
    status_field="is_active",
    public_fields=[],
)
class ModuleTier(models.Model):
    module_id = models.CharField(max_length=64, db_index=True)
    tier = models.CharField(max_length=32, db_index=True)
    display_name = models.CharField(max_length=128, blank=True, default="")
    base_seats = models.PositiveIntegerField(default=25)
    extra_seat_inr = models.PositiveIntegerField(null=True, blank=True)
    storage_limit_gb = models.PositiveIntegerField(default=15)
    monthly_inr = models.PositiveIntegerField(null=True, blank=True)
    half_yearly_inr = models.PositiveIntegerField(null=True, blank=True)
    yearly_inr = models.PositiveIntegerField(null=True, blank=True)
    setup_fee_inr = models.PositiveIntegerField(default=4999)
    features = models.JSONField(default=list)
    is_active = models.BooleanField(default=True, db_index=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "control_plane_module_tiers"
        unique_together = [("module_id", "tier")]
        ordering = ["module_id", "monthly_inr"]

    def __str__(self):
        return f"{self.module_id}:{self.tier}"


@register_model(
    "billing_cycle",
    table_type="system",
    aliases=["billing_cycles"],
    search_fields=["code", "label"],
    status_field="is_active",
    public_fields=[],
)
class BillingCycle(models.Model):
    code = models.CharField(max_length=32, unique=True, db_index=True)
    label = models.CharField(max_length=64)
    days = models.PositiveIntegerField(unique=True)
    discount_percent = models.PositiveIntegerField(default=0)
    is_active = models.BooleanField(default=True, db_index=True)

    class Meta:
        db_table = "control_plane_billing_cycles"
        ordering = ["days"]

    def __str__(self):
        return f"{self.label} ({self.days}d)"


@register_model(
    "bundle_rule",
    table_type="system",
    aliases=["bundle_rules"],
    search_fields=["code", "name"],
    status_field="is_active",
    public_fields=[],
)
class BundleRule(models.Model):
    code = models.CharField(max_length=64, unique=True, db_index=True)
    name = models.CharField(max_length=128)
    module_ids = models.JSONField(default=list)
    min_modules = models.PositiveIntegerField(default=2)
    discount_percent = models.PositiveIntegerField(default=12)
    is_cross_product = models.BooleanField(default=False)
    is_active = models.BooleanField(default=True, db_index=True)

    class Meta:
        db_table = "control_plane_bundle_rules"
        ordering = ["min_modules", "code"]

    def __str__(self):
        return f"{self.name} (-{self.discount_percent}%)"


@register_model(
    "tenant_module_subscription",
    table_type="system",
    aliases=["tenant_module_subscriptions"],
    search_fields=["module_id", "tier", "status"],
    status_field="status",
    public_fields=[],
)
class TenantModuleSubscription(models.Model):
    tenant = models.ForeignKey(
        Tenant,
        on_delete=models.CASCADE,
        related_name="module_subscriptions",
        db_index=True,
    )
    module_id = models.CharField(max_length=64, db_index=True)
    tier = models.CharField(max_length=32, default="standard")
    billing_cycle = models.ForeignKey(
        BillingCycle,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
    )
    seat_limit = models.PositiveIntegerField(default=25)
    storage_limit_gb = models.PositiveIntegerField(default=15)
    status = models.CharField(max_length=32, default="Active", db_index=True)
    started_at = models.DateTimeField(default=timezone.now)
    expires_at = models.DateTimeField(db_index=True)
    auto_renew = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "control_plane_tenant_module_subscriptions"
        unique_together = [("tenant", "module_id")]
        indexes = [
            models.Index(fields=["tenant", "status", "expires_at"]),
        ]

    def __str__(self):
        return f"{self.tenant.tenant_id}:{self.module_id} ({self.tier})"





