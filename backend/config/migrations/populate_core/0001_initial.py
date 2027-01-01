"""
Unified initial schema for populate_core v1.1.0:
- Core models: Capability, GeneralSettings, AccessPolicy, AuditLog, Sidebar
- Workflow v1.0.3 base models: GenericWorkflow, WorkflowStep, WorkflowTransition
"""
import django.db.models.deletion
from django.conf import settings
from django.db import migrations, models


class Migration(migrations.Migration):

    initial = True

    dependencies = [
        ('users', '0001_initial'),
        migrations.swappable_dependency(settings.AUTH_USER_MODEL),
    ]

    operations = [
        migrations.CreateModel(
            name='Capability',
            fields=[
                ('id', models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name='ID')),
                ('key', models.CharField(db_index=True, help_text='e.g. auth.users.read, tasks.create', max_length=150, unique=True)),
                ('action', models.CharField(blank=True, db_index=True, help_text='e.g. read, create, update, delete', max_length=50, null=True)),
                ('label', models.CharField(max_length=150)),
                ('description', models.TextField(blank=True, null=True)),
                ('module', models.CharField(db_index=True, default='core', max_length=50)),
                ('type', models.CharField(choices=[('ui', 'UI Visibility'), ('business', 'Business Gate')], default='ui', max_length=30)),
                ('status', models.SmallIntegerField(choices=[(1, 'Active'), (0, 'Inactive')], db_index=True, default=1)),
                ('created_at', models.DateTimeField(auto_now_add=True)),
                ('updated_at', models.DateTimeField(auto_now=True)),
            ],
            options={
                'verbose_name': 'Capability',
                'verbose_name_plural': 'Capabilities',
                'db_table': 'capabilities',
                'ordering': ['module', 'key'],
            },
        ),
        migrations.CreateModel(
            name='GeneralSettings',
            fields=[
                ('id', models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name='ID')),
                ('timezone', models.CharField(default='Asia/Kolkata', max_length=64)),
                ('timezone_offset', models.IntegerField(default=330, help_text='Minutes offset from UTC e.g. +330 for IST')),
                ('country_code', models.CharField(default='IN', max_length=4)),
                ('currency', models.CharField(default='INR', max_length=8)),
                ('currency_symbol', models.CharField(default='₹', max_length=8)),
                ('date_format', models.CharField(default='YYYY-MM-DD', max_length=32)),
                ('time_format', models.CharField(default='12h', max_length=16)),
                ('fiscal_year_start', models.PositiveSmallIntegerField(default=4, help_text='Starting month of fiscal year (1-12)')),
                ('default_locale', models.CharField(default='ta-IN', max_length=16)),
                ('status', models.SmallIntegerField(choices=[(1, 'Active'), (0, 'Inactive')], db_index=True, default=1)),
                ('created_at', models.DateTimeField(auto_now_add=True)),
                ('updated_at', models.DateTimeField(auto_now=True)),
            ],
            options={
                'verbose_name': 'General Settings',
                'verbose_name_plural': 'General Settings',
                'db_table': 'general_settings',
            },
        ),
        migrations.CreateModel(
            name='AccessPolicy',
            fields=[
                ('id', models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name='ID')),
                ('model_name', models.CharField(db_index=True, help_text='Target registered model', max_length=100)),
                ('actions', models.JSONField(default=list, help_text="e.g. ['read', 'create', 'update', 'delete', 'report']")),
                ('allow_access', models.JSONField(blank=True, default=dict, help_text="e.g. {'read': ['*'], 'create': ['name', 'rate']}")),
                ('forbidden_access', models.JSONField(blank=True, default=dict, help_text="e.g. {'read': ['password']}")),
                ('conditions', models.JSONField(blank=True, default=dict, help_text='ABAC conditions')),
                ('registry', models.JSONField(blank=True, default=list)),
                ('status', models.SmallIntegerField(choices=[(1, 'Active'), (0, 'Inactive')], db_index=True, default=1)),
                ('created_at', models.DateTimeField(auto_now_add=True)),
                ('updated_at', models.DateTimeField(auto_now=True)),
                ('role', models.ForeignKey(db_column='role_id', on_delete=django.db.models.deletion.CASCADE, related_name='access_policies', to='users.role')),
            ],
            options={
                'verbose_name': 'Access Policy',
                'verbose_name_plural': 'Access Policies',
                'db_table': 'access_policies',
                'indexes': [models.Index(fields=['role_id', 'model_name', 'status'], name='access_poli_role_id_a10651_idx')],
                'unique_together': {('role', 'model_name')},
            },
        ),
        migrations.CreateModel(
            name='AuditLog',
            fields=[
                ('id', models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name='ID')),
                ('request_id', models.CharField(blank=True, db_index=True, help_text='Unique request correlation ID', max_length=100, null=True)),
                ('user_name', models.CharField(blank=True, max_length=150, null=True)),
                ('action', models.CharField(blank=True, db_index=True, default='CREATE', help_text='CREATE, UPDATE, DELETE, LOGIN, LOGOUT, READ, EXPORT, PRINT', max_length=50)),
                ('entity', models.CharField(blank=True, db_index=True, default='core', help_text='e.g. user, task, document, setting', max_length=100, null=True)),
                ('entity_id', models.CharField(blank=True, db_index=True, max_length=100, null=True)),
                ('module', models.CharField(blank=True, db_index=True, default='core', help_text='e.g. auth, tasks, core', max_length=100, null=True)),
                ('description', models.TextField(blank=True, help_text='Human-readable activity summary', null=True)),
                ('details', models.TextField(blank=True, null=True)),
                ('changes', models.JSONField(blank=True, default=dict)),
                ('ip_address', models.GenericIPAddressField(blank=True, null=True)),
                ('user_agent', models.CharField(blank=True, max_length=255, null=True)),
                ('path', models.CharField(blank=True, help_text='Request endpoint path', max_length=255, null=True)),
                ('method', models.CharField(blank=True, help_text='HTTP method e.g. GET, POST', max_length=20, null=True)),
                ('status_code', models.IntegerField(blank=True, help_text='HTTP response status code', null=True)),
                ('created_at', models.DateTimeField(auto_now_add=True, db_index=True)),
                ('user', models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.SET_NULL, related_name='audit_logs', to=settings.AUTH_USER_MODEL)),
            ],
            options={
                'verbose_name': 'Audit Log',
                'verbose_name_plural': 'Audit Logs',
                'db_table': 'audit_logs',
                'ordering': ['-created_at'],
                'indexes': [models.Index(fields=['request_id'], name='audit_logs_request_298ea7_idx'), models.Index(fields=['action', 'created_at'], name='audit_logs_action_391715_idx'), models.Index(fields=['entity', 'created_at'], name='audit_logs_entity_a83371_idx'), models.Index(fields=['module', 'created_at'], name='audit_logs_module_cb850a_idx')],
            },
        ),
        migrations.CreateModel(
            name='Sidebar',
            fields=[
                ('id', models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name='ID')),
                ('title', models.CharField(max_length=100)),
                ('icon', models.CharField(blank=True, help_text='e.g. LayoutDashboard, FolderTree, Package', max_length=100, null=True)),
                ('icon_package', models.CharField(default='lucide', max_length=50)),
                ('main_route', models.CharField(blank=True, db_index=True, help_text='e.g. /dashboard, /settings', max_length=200, null=True)),
                ('visibility', models.CharField(choices=[('protected', 'Protected'), ('public', 'Public')], db_index=True, default='protected', max_length=20)),
                ('module_key', models.CharField(db_index=True, default='core', help_text='e.g. core, system, auth', max_length=50)),
                ('model_name', models.CharField(blank=True, db_index=True, help_text='Target registered model for access policy read gate', max_length=100, null=True)),
                ('has_children', models.BooleanField(default=False)),
                ('is_parent', models.BooleanField(default=False)),
                ('order', models.IntegerField(db_index=True, default=0)),
                ('badge', models.CharField(blank=True, max_length=30, null=True)),
                ('status', models.SmallIntegerField(choices=[(1, 'Active'), (0, 'Inactive')], db_index=True, default=1)),
                ('created_at', models.DateTimeField(auto_now_add=True)),
                ('updated_at', models.DateTimeField(auto_now=True)),
                ('capabilities', models.ManyToManyField(blank=True, related_name='sidebars', to='populate_core.capability')),
                ('parent', models.ForeignKey(blank=True, db_column='parent_id', null=True, on_delete=django.db.models.deletion.CASCADE, related_name='children', to='populate_core.sidebar')),
            ],
            options={
                'verbose_name': 'Sidebar Item',
                'verbose_name_plural': 'Sidebar Items',
                'db_table': 'sidebars',
                'ordering': ['order', 'id'],
                'indexes': [models.Index(fields=['status', 'order'], name='sidebars_status_91c8de_idx'), models.Index(fields=['parent_id', 'status'], name='sidebars_parent__10c061_idx'), models.Index(fields=['module_key', 'status'], name='sidebars_module__2afd25_idx'), models.Index(fields=['model_name', 'status'], name='sidebars_model_n_7a2429_idx')],
            },
        ),
        migrations.CreateModel(
            name='GenericWorkflow',
            fields=[
                ('id', models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name='ID')),
                ('name', models.CharField(max_length=100, unique=True)),
                ('model_name', models.CharField(db_index=True, max_length=100)),
                ('description', models.TextField(blank=True, null=True)),
                ('is_active', models.BooleanField(db_index=True, default=True)),
                ('status', models.SmallIntegerField(db_index=True, default=1)),
                ('created_at', models.DateTimeField(auto_now_add=True)),
                ('updated_at', models.DateTimeField(auto_now=True)),
            ],
            options={
                'db_table': 'populate_workflows',
                'verbose_name': 'Generic Workflow',
                'verbose_name_plural': 'Generic Workflows',
            },
        ),
        migrations.CreateModel(
            name='WorkflowStep',
            fields=[
                ('id', models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name='ID')),
                ('step_order', models.PositiveSmallIntegerField(default=1)),
                ('name', models.CharField(max_length=100)),
                ('required_capability', models.CharField(blank=True, db_index=True, max_length=150, null=True)),
                ('actor_field', models.CharField(blank=True, max_length=100, null=True)),
                ('prevent_self_approval', models.BooleanField(default=True)),
                ('owner_field', models.CharField(default='owner_id', max_length=100)),
                ('timeout_hours', models.PositiveIntegerField(default=24)),
                ('status', models.SmallIntegerField(db_index=True, default=1)),
                ('created_at', models.DateTimeField(auto_now_add=True)),
                ('workflow', models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name='steps', to='populate_core.genericworkflow')),
            ],
            options={
                'db_table': 'populate_workflow_steps',
                'ordering': ['workflow', 'step_order'],
                'unique_together': {('workflow', 'step_order')},
            },
        ),
        migrations.CreateModel(
            name='WorkflowTransition',
            fields=[
                ('id', models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name='ID')),
                ('from_status', models.IntegerField()),
                ('to_status', models.IntegerField()),
                ('action_intent', models.CharField(max_length=100)),
                ('required_capability', models.CharField(blank=True, max_length=150, null=True)),
                ('requires_superadmin', models.BooleanField(default=False)),
                ('status', models.SmallIntegerField(db_index=True, default=1)),
                ('created_at', models.DateTimeField(auto_now_add=True)),
                ('workflow', models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name='transitions', to='populate_core.genericworkflow')),
            ],
            options={
                'db_table': 'populate_workflow_transitions',
                'unique_together': {('workflow', 'from_status', 'to_status', 'action_intent')},
            },
        ),
    ]
