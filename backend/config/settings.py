import os
import sys
from pathlib import Path
from django.core.exceptions import ImproperlyConfigured
try:
    from dotenv import load_dotenv
    load_dotenv(Path(__file__).resolve().parent.parent / ".env")
except ImportError:
    pass

BASE_DIR = Path(__file__).resolve().parent.parent

DEBUG = os.getenv('DEBUG', 'True').strip().lower() in ('true', '1', 'yes')
SECRET_KEY = os.getenv('SECRET_KEY', 'django-insecure-tracker-v2-axinix-core-dev-key')

if not DEBUG and (not SECRET_KEY or SECRET_KEY.startswith('django-insecure-') or len(SECRET_KEY) < 32):
    raise ImproperlyConfigured(
        "Production mode (DEBUG=False) requires a strong SECRET_KEY (>= 32 chars, non-insecure) in environment."
    )

if not DEBUG and ('test' not in sys.argv):
    _lic_priv = os.getenv('LICENSE_SIGNING_PRIVATE_KEY', '').strip()
    _lic_pub = os.getenv('LICENSE_PUBLIC_KEY', '').strip()
    if not _lic_priv or not _lic_pub:
        raise ImproperlyConfigured(
            "Production mode (DEBUG=False) requires LICENSE_SIGNING_PRIVATE_KEY and LICENSE_PUBLIC_KEY in environment."
        )

_default_hosts = '*' if DEBUG else 'UNIO.axinixtechnologies.com,www.axinixtechnologies.com,axinixtechnologies.com'
ALLOWED_HOSTS = [h.strip() for h in os.getenv('ALLOWED_HOSTS', _default_hosts).split(',') if h.strip()]

INSTALLED_APPS = [
    'django.contrib.admin',
    'django.contrib.auth',
    'django.contrib.contenttypes',
    'django.contrib.sessions',
    'django.contrib.messages',
    'django.contrib.staticfiles',
    'corsheaders',
    'rest_framework',
    'rest_framework.authtoken',
    'populate_core',           # <--- Standalone Kernel package installed via pip
    'users',                   # <--- Core: Users, Roles, Org structure, Clients
    'tasks',                   # <--- Product: Tasks & Agile Project Tracker
    'tickets',                 # <--- Product: Helpdesk & Ticket System
    'attendance',              # <--- Product: Attendance & Shift Suite
    'notifications',           # <--- Core: Notifications & Receptionists
    'dashboard',               # <--- Core: Dashboard Layouts & Widgets
    'feed',                    # <--- Product: Social Feed & Team Collaboration
    'assets',                  # <--- Product: Asset Management & Equipment Lifecycle
    'hr',                      # <--- Product: Employee Documents, Policies & Progression
    'payroll',                 # <--- Product: Compensation, Payroll Runs, Payslips & Expenses
    'billing',                 # <--- Product: Client Invoicing, Quotations, OA, Payments & Double-Entry Ledgers
    'crm',                     # <--- Product: CRM Pipeline, Leads, Deals, Activities & Meetings
    'recruitment',             # <--- Product: Job Postings, Candidate Tracking & Employee Onboarding
    'system',                  # <--- Platform: Status Master, Email Config, Release Notes, Resources & Workflows
    'contributions',           # <--- Product: Work Contributions, Follow-ups & Shareholder Equity
    'control_plane.apps.ControlPlaneConfig', # <--- Control Plane: Multi-Tenant Provisioning, User Logins & Module Entitlements
    'saas_billing.apps.SaasBillingConfig', # <--- Platform: Commercial SaaS Subscription Billing (COD & Adapters)
]

MIDDLEWARE = [
    'corsheaders.middleware.CorsMiddleware',
    'django.middleware.security.SecurityMiddleware',
    'django.contrib.sessions.middleware.SessionMiddleware',
    'django.middleware.common.CommonMiddleware',
    'django.middleware.csrf.CsrfViewMiddleware',
    'django.contrib.auth.middleware.AuthenticationMiddleware',
    'control_plane.middleware.TenantIsolationMiddleware',
    'control_plane.hardening.ApiHardeningMiddleware',
    'populate_core.middleware.ApiAuditLogMiddleware',
    'django.contrib.messages.middleware.MessageMiddleware',
    'django.middleware.clickjacking.XFrameOptionsMiddleware',
]

ROOT_URLCONF = 'config.urls'

TEMPLATES = [
    {
        'BACKEND': 'django.template.backends.django.DjangoTemplates',
        'DIRS': [],
        'APP_DIRS': True,
        'OPTIONS': {
            'context_processors': [
                'django.template.context_processors.debug',
                'django.template.context_processors.request',
                'django.contrib.auth.context_processors.auth',
                'django.contrib.messages.context_processors.messages',
            ],
        },
    },
]

WSGI_APPLICATION = 'config.wsgi.application'

USE_SQLITE = os.getenv('USE_SQLITE', 'False').strip().lower() in ('true', '1', 'yes')

if USE_SQLITE:
    DATABASES = {
        'default': {
            'ENGINE': 'django.db.backends.sqlite3',
            'NAME': BASE_DIR / os.getenv('DB_NAME', 'tracker_v2_dev.sqlite3'),
        }
    }
else:
    DATABASES = {
        'default': {
            'ENGINE': 'django.db.backends.mysql',
            'NAME': os.getenv('MYSQL_DATABASE', 'UNIO_db'),
            'USER': os.getenv('MYSQL_USER', 'root'),
            'PASSWORD': os.getenv('MYSQL_PASSWORD', 'root@123'),
            'HOST': os.getenv('MYSQL_HOST', '127.0.0.1'),
            'PORT': os.getenv('MYSQL_PORT', '3306'),
            'OPTIONS': {
                'charset': 'utf8mb4',
                'init_command': "SET sql_mode='STRICT_TRANS_TABLES'",
            },
        }
    }

AUTH_PASSWORD_VALIDATORS = [
    {'NAME': 'django.contrib.auth.password_validation.UserAttributeSimilarityValidator'},
    {'NAME': 'django.contrib.auth.password_validation.MinimumLengthValidator'},
    {'NAME': 'django.contrib.auth.password_validation.CommonPasswordValidator'},
    {'NAME': 'django.contrib.auth.password_validation.NumericPasswordValidator'},
]

LANGUAGE_CODE = 'en-us'
TIME_ZONE = 'UTC'
USE_I18N = True
USE_TZ = True
STATIC_URL = 'static/'
STATIC_ROOT = os.getenv('STATIC_ROOT', str(BASE_DIR / 'staticfiles'))
MEDIA_URL = '/media/'
MEDIA_ROOT = os.getenv('MEDIA_ROOT', str(BASE_DIR / 'media'))
DEFAULT_AUTO_FIELD = 'django.db.models.BigAutoField'

REDIS_URL = os.getenv('REDIS_URL', '').strip()
_web_concurrency = int(os.getenv('WEB_CONCURRENCY', '1') or '1')
if _web_concurrency > 1 and not REDIS_URL:
    _msg = (
        f"WEB_CONCURRENCY={_web_concurrency} > 1 requires REDIS_URL; LocMemCache, "
        "in-memory PolicyEngine cache, and ThreadPoolExecutor JobQueue are single-worker only."
    )
    if not DEBUG and ('test' not in sys.argv):
        raise ImproperlyConfigured(_msg)
    import warnings
    warnings.warn(_msg, RuntimeWarning)

if REDIS_URL:
    CACHES = {
        'default': {
            'BACKEND': 'django.core.cache.backends.redis.RedisCache',
            'LOCATION': REDIS_URL,
        }
    }
else:
    CACHES = {
        'default': {
            'BACKEND': 'django.core.cache.backends.locmem.LocMemCache',
        }
    }

AUTH_USER_MODEL = 'users.User'

REST_FRAMEWORK = {
    'DEFAULT_AUTHENTICATION_CLASSES': [
        'users.authentication.DualTokenAndBearerAuthentication',
        'rest_framework.authentication.TokenAuthentication',
        'rest_framework.authentication.SessionAuthentication',
    ],
    'DEFAULT_PERMISSION_CLASSES': [
        'rest_framework.permissions.IsAuthenticated',
    ],
    'DEFAULT_THROTTLE_CLASSES': [
        'rest_framework.throttling.ScopedRateThrottle',
    ],
    'DEFAULT_THROTTLE_RATES': {
        'auth_login': os.getenv('RATE_LIMIT_LOGIN', '20/min'),
        'auth_password': os.getenv('RATE_LIMIT_PASSWORD', '10/min'),
        'license_ops': os.getenv('RATE_LIMIT_LICENSE', '30/min'),
        'biometric_punch': os.getenv('RATE_LIMIT_BIOMETRIC', '120/min'),
    },
}

DATA_UPLOAD_MAX_MEMORY_SIZE = 15 * 1024 * 1024
FILE_UPLOAD_MAX_MEMORY_SIZE = 10 * 1024 * 1024

APPEND_SLASH = False

from corsheaders.defaults import default_headers

_prod_origins = [
    "https://www.axinixtechnologies.com",
    "https://axinixtechnologies.com",
    "https://UNIO.axinixtechnologies.com",
]
_env_cors = [o.strip() for o in os.getenv('CORS_ALLOWED_ORIGINS', '').split(',') if o.strip()]
if DEBUG:
    CORS_ALLOWED_ORIGINS = _prod_origins + _env_cors + [
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "http://localhost:3000",
        "http://127.0.0.1:3000",
    ]
    CORS_ALLOWED_ORIGIN_REGEXES = [
        r"^http://localhost:\d+$",
        r"^http://127\.0\.0\.1:\d+$",
    ]
else:
    CORS_ALLOWED_ORIGINS = list(dict.fromkeys(_prod_origins + _env_cors))
    CORS_ALLOWED_ORIGIN_REGEXES = []

CSRF_TRUSTED_ORIGINS = list(dict.fromkeys(
    _prod_origins + [o.strip() for o in os.getenv('CSRF_TRUSTED_ORIGINS', '').split(',') if o.strip()]
))

if not DEBUG:
    SECURE_PROXY_SSL_HEADER = ('HTTP_X_FORWARDED_PROTO', 'https')
    SESSION_COOKIE_SECURE = True
    CSRF_COOKIE_SECURE = True
    SECURE_HSTS_SECONDS = 31536000
    SECURE_HSTS_INCLUDE_SUBDOMAINS = True
    SECURE_HSTS_PRELOAD = True
    SECURE_CONTENT_TYPE_NOSNIFF = True
    X_FRAME_OPTIONS = 'DENY'
CORS_ALLOW_CREDENTIALS = True
CORS_ALLOW_HEADERS = list(default_headers) + [
    'x-device-uuid',
    'x-tenant-id',
    'x-tenant-slug',
    'x-integration-key',
    'x-request-id',
    'deviceuuid',
]

# Populated Kernel Settings
DATABASE_ROUTERS = ['populate_core.router.TenantDatabaseRouter']

MIGRATION_MODULES = {
    'populate_core': 'populate_core.modules.workflows.migrations',
}

POPULATE_CONFIG = {
    'ROLE_MODEL': 'users.Role',
    'SUPERADMIN_ROLE_FLAG': 'is_superadmin',
    'ENABLE_TENANT': os.getenv('ENABLE_TENANT', 'False').strip().lower() in ('true', '1', 'yes'),
    'ENFORCE_TENANT_ISOLATION': os.getenv('ENFORCE_TENANT_ISOLATION', os.getenv('ENABLE_TENANT', 'False')).strip().lower() in ('true', '1', 'yes'),
    'SHARED_APPS': ['control_plane', 'saas_billing', 'populate_core', 'auth', 'contenttypes', 'sessions', 'authtoken', 'admin'],
    'MAX_PREFETCH_DEPTH': 3,
    'CHILD_PAGINATION_CEILING': 50,
    'ENABLE_WORKFLOWS': True,
    'ENABLE_NOTIFICATIONS': True,
    'ENABLE_QUEUE': True,
    # Override populate_core defaults so admin-managed 'sidebar' remains mutable via service hooks
    'READ_ONLY_MODELS': ['capability', 'status_config'],
    'PUBLIC_READ_MODELS': [
        'general_settings',
        'site_section_content',
        'site_section_contents',
        'company_profile',
        'company_profiles',
        'showcase_announcement',
        'showcase_announcements',
        'showcase_stat',
        'showcase_stats',
        'showcase_solution',
        'showcase_solutions',
        'showcase_industry',
        'showcase_industries',
        'showcase_service',
        'showcase_services',
        'showcase_portfolio',
        'showcase_portfolios',
        'showcase_testimonial',
        'showcase_testimonials',
        'showcase_category',
        'showcase_categories',
        'showcase_product',
        'showcase_products',
        'job_opening',
        'job_openings',
    ],
    'PUBLIC_CREATE_MODELS': [
        'website_inquiry',
        'website_inquiries',
        'candidate',
        'candidates',
    ],
}

SILENCED_SYSTEM_CHECKS = ['populate.E002']

