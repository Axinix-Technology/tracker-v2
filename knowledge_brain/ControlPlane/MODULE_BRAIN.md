# Module Brain: Multi-Tenant Control Plane

> **Domain:** Multi-Tenant Organization Directory, Global Routing, Module Entitlements, and Provisioning Logs.  
> **App Location:** `backend_django/control_plane/`  
> **Tables:** `control_plane_tenants`, `control_plane_user_logins`, `control_plane_modules`, `control_plane_provisioning_runs`.

---

## 1. Domain Overview & Principles

The Control Plane manages platform-wide multi-tenancy, cross-tenant identity routing, and organization provisioning:
1. **Tenant (`Tenant`)**: Organization master records containing subdomain routing, tenant ID, isolated MySQL database names, active plan, and enabled modules (`enabled_modules`).
2. **User Login (`UserLogin`)**: Central authentication routing directory linking a user's global email address to their specific tenant organization and tenant database primary key (`user_id`).
3. **Module (`Module`)**: Global catalog of product modules (e.g. `hrms`, `attendance`, `payroll`, `billing`, `crm`, `recruitment`) declaring allowed collection/table keys.
4. **Provisioning Run (`ProvisioningRun`)**: Immutable audit log of database provisioning, migration executions, and tenant initialization runs.

---

## 2. Backend Models

| Model | Table | Key Fields |
|---|---|---|
| `Tenant` | `control_plane_tenants` | `tenant_id`, `name`, `subdomain`, `database_name`, `plan`, `status`, `enabled_modules`, `settings` |
| `UserLogin` | `control_plane_user_logins` | `email`, `tenant`, `user_id`, `is_superadmin`, `is_active`, `last_login` |
| `Module` | `control_plane_modules` | `module_id`, `name`, `description`, `collections`, `is_active` |
| `ProvisioningRun` | `control_plane_provisioning_runs` | `tenant`, `database_name`, `status`, `steps_completed`, `error_message`, `initiated_by`, `started_at` |

---

## 3. Services & Hook Lifecycles

### TenantService (`@register_service("tenant")`)
- **Subdomain Normalization**: Lowercases and sanitizes incoming subdomain strings (`my-company`).
- **Database Derivation**: Automatically sets `database_name = tracker_<subdomain>` if not explicitly provided.
- **Access Guard**: Organization modification requires superadmin privileges, while subdomain availability checks are publicly readable.

### UserLoginService (`@register_service("user_login")`)
- Guarantees `(email, tenant)` uniqueness and maintains cross-tenant routing pointers.

### Security & Policy Hardening
- `control_plane/policy_patch.py`: Uses schema/role permission metadata (`is_root_admin` + `role_obj.permissions` via `_platform_role_allows_read`) rather than hardcoded role-ID string lists.
- `control_plane/license_views.py`: Sanitizes `(ValueError, TypeError)` validation errors (`Invalid request parameters...`) and logs details via logger rather than leaking raw exception strings; `_audit_license_event` in `licensing.py` passes `sync=True` to `record_audit_log` for immediate compliance logging and MySQL test-transaction visibility.
- `users/views.py`: `LoginView` fails closed with HTTP 403 `TENANT_UNBOUND` when `ENABLE_TENANT=True` and a user has no active `UserLogin` mapping.
- `config/settings.py`: Registers `READ_ONLY_MODELS = ['capability', 'status_config']` inside `POPULATE_CONFIG`.


