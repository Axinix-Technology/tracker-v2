import json
import re
from django.db import connections
from django.http import StreamingHttpResponse
from django.utils import timezone
from rest_framework import status
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from populate_core.registry.model_registry import ModelRegistry

from .licensing import count_active_seats
from .models import License, Tenant
from .registry import get_module_for_model, is_core_model, is_platform_model


def _require_platform_operator(request):
    user = getattr(request, "user", None)
    if not user or not getattr(user, "is_authenticated", False):
        return Response(
            {"success": False, "error": "Authentication required."},
            status=status.HTTP_401_UNAUTHORIZED,
        )
    if getattr(user, "plane", None) != "platform" and not getattr(user, "is_root_admin", False):
        return Response(
            {"success": False, "error": "Platform Control Plane access required."},
            status=status.HTTP_403_FORBIDDEN,
        )
    return None


class AdminUsageMetricsView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        denied = _require_platform_operator(request)
        if denied:
            return denied

        now = timezone.now()
        tenants_qs = Tenant.objects.using("default").exclude(status="Deleted").order_by("name")
        licenses_by_tenant = {
            lic.tenant_id: lic
            for lic in License.objects.using("default").all()
        }

        total_tenants = 0
        active_tenants = 0
        suspended_tenants = 0
        active_users = 0
        total_capacity_users = 0

        license_breakdown = {"Valid": 0, "GracePeriod": 0, "Expired": 0}
        billing_cycle_breakdown = {"Annual": 0, "Monthly": 0, "Lifetime": 0}
        payment_status_breakdown = {"Paid": 0, "PastDue": 0, "Unpaid": 0}
        tenant_rows = []

        for t in tenants_qs:
            total_tenants += 1
            if t.status == "Active":
                active_tenants += 1
            elif t.status == "Suspended":
                suspended_tenants += 1

            lic = licenses_by_tenant.get(t.id)
            seat_limit = (lic.seat_limit if lic else None) or (t.settings or {}).get("maxUsers") or 25
            total_capacity_users += int(seat_limit)
            active_users += count_active_seats(t, lock_rows=False)

            if lic:
                if lic.status in ("Suspended", "Revoked", "Deactivated") or (lic.expires_at and lic.expires_at < now):
                    if lic.grace_ends_at and lic.grace_ends_at >= now:
                        license_breakdown["GracePeriod"] += 1
                    else:
                        license_breakdown["Expired"] += 1
                else:
                    license_breakdown["Valid"] += 1
                payment_status = "Paid" if lic.status == "Active" else "Unpaid"
            else:
                license_breakdown["Expired"] += 1
                payment_status = "Unpaid"

            payment_status_breakdown[payment_status] = payment_status_breakdown.get(payment_status, 0) + 1

            billing_cycle = (t.settings or {}).get("billingCycle") or "Annual"
            if billing_cycle in billing_cycle_breakdown:
                billing_cycle_breakdown[billing_cycle] += 1
            else:
                billing_cycle_breakdown["Annual"] += 1

            tenant_rows.append({
                "_id": t.id,
                "name": t.name,
                "slug": t.subdomain or t.tenant_id,
                "status": t.status,
                "billingCycle": billing_cycle,
                "licenseExpiredAt": lic.expires_at.isoformat() if lic and lic.expires_at else None,
                "paymentStatus": payment_status,
                "maxUsers": int(seat_limit),
            })

        return Response({
            "success": True,
            "metrics": {
                "totalTenants": total_tenants,
                "activeTenants": active_tenants,
                "suspendedTenants": suspended_tenants,
                "activeUsers": active_users,
                "totalCapacityUsers": total_capacity_users,
                "licenseBreakdown": license_breakdown,
                "billingCycleBreakdown": billing_cycle_breakdown,
                "paymentStatusBreakdown": payment_status_breakdown,
                "tenants": tenant_rows,
            },
        })


class AdminDbUtilizationView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        denied = _require_platform_operator(request)
        if denied:
            return denied

        tenants_qs = Tenant.objects.using("default").exclude(status="Deleted").order_by("name")
        db_names = [t.database_name for t in tenants_qs if t.database_name]

        schema_stats = {}
        if db_names:
            placeholders = ", ".join(["%s"] * len(db_names))
            sql = (
                "SELECT table_schema, "
                "ROUND(COALESCE(SUM(data_length + index_length), 0) / 1024 / 1024, 2) AS size_mb, "
                "COUNT(*) AS table_count "
                f"FROM information_schema.TABLES WHERE table_schema IN ({placeholders}) "
                "GROUP BY table_schema"
            )
            try:
                with connections["default"].cursor() as cursor:
                    cursor.execute(sql, db_names)
                    for row in cursor.fetchall():
                        schema_stats[row[0]] = {
                            "storageMB": float(row[1] or 0),
                            "tableCount": int(row[2] or 0),
                        }
            except Exception:
                schema_stats = {}

        total_storage_mb = 0.0
        tenant_rows = []
        for t in tenants_qs:
            stats = schema_stats.get(t.database_name, {"storageMB": 0.0, "tableCount": 0})
            total_storage_mb += stats["storageMB"]
            tenant_rows.append({
                "_id": t.id,
                "name": t.name,
                "slug": t.subdomain or t.tenant_id,
                "dbName": t.database_name,
                "storageMB": stats["storageMB"],
                "tableCount": stats["tableCount"],
                "status": "Provisioned" if stats["tableCount"] > 0 else "Unprovisioned",
            })

        return Response({
            "success": True,
            "summary": {
                "totalTenants": len(tenant_rows),
                "totalStorageMB": round(total_storage_mb, 2),
                "activeConnections": len(connections.databases),
            },
            "tenants": tenant_rows,
        })


class AdminErrorLogsView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        denied = _require_platform_operator(request)
        if denied:
            return denied

        search = (request.query_params.get("search") or "").strip().lower()
        try:
            limit = min(max(int(request.query_params.get("limit", 100)), 1), 200)
        except (TypeError, ValueError):
            limit = 100

        logs = []
        total_logs = 0
        policy_403 = 0
        server_500 = 0

        try:
            from populate_core.audit.models import AuditLog
            qs = AuditLog.objects.using("default").filter(status_code__gte=400).order_by("-created_at")
            if search:
                from django.db.models import Q
                qs = qs.filter(
                    Q(path__icontains=search)
                    | Q(request_id__icontains=search)
                    | Q(error_message__icontains=search)
                )
            total_logs = qs.count()
            policy_403 = qs.filter(status_code=403).count()
            server_500 = qs.filter(status_code__gte=500).count()
            for item in qs[:limit]:
                logs.append({
                    "_id": item.id,
                    "createdAt": item.created_at.isoformat() if item.created_at else None,
                    "requestId": getattr(item, "request_id", None) or "-",
                    "method": getattr(item, "method", "GET"),
                    "route": getattr(item, "path", "/"),
                    "message": getattr(item, "error_message", None) or f"HTTP {getattr(item, 'status_code', 500)}",
                    "stack": getattr(item, "stack_trace", None) or "",
                })
        except Exception:
            logs = []

        return Response({
            "success": True,
            "summary": {
                "totalLogs": total_logs,
                "policyRejections403": policy_403,
                "serverErrors500": server_500,
            },
            "logs": logs,
        })


class AdminModelsView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        denied = _require_platform_operator(request)
        if denied:
            return denied

        registry = ModelRegistry.get_all()
        models_list = []
        for model_key, entry in sorted(registry.items()):
            model_cls = getattr(entry, "model_class", None) or entry
            meta = getattr(model_cls, "_meta", None)
            field_count = len(meta.get_fields()) if meta else 0
            display_name = (
                str(getattr(meta, "verbose_name", "") or model_key).replace("_", " ").title()
            )
            if is_platform_model(model_key):
                module_name = "control_plane"
            elif is_core_model(model_key):
                module_name = "core"
            else:
                module_name = get_module_for_model(model_key) or "unassigned"

            doc_text = (getattr(model_cls, "__doc__", None) or "").strip().splitlines()
            description = doc_text[0].strip() if doc_text else ""

            models_list.append({
                "modelName": model_key,
                "displayName": display_name,
                "module": module_name,
                "fieldCount": field_count,
                "description": description,
            })

        return Response({
            "success": True,
            "count": len(models_list),
            "models": models_list,
        })


class TenantProvisionStreamView(APIView):
    """SSE endpoint for the Platform Admin Tenant Provisioning Wizard."""
    permission_classes = [IsAuthenticated]

    def post(self, request):
        denied = _require_platform_operator(request)
        if denied:
            return denied

        body = request.data if isinstance(request.data, dict) else {}
        name = str(body.get("name") or "").strip()
        raw_slug = str(body.get("slug") or name).lower().strip()
        slug = re.sub(r"[^a-z0-9-]", "", raw_slug.replace(" ", "-"))
        db_slug = slug.replace("-", "_")
        owner_email = str(body.get("ownerEmail") or "").strip().lower()
        owner_name = str(body.get("ownerName") or "Admin").strip()
        password = str(body.get("password") or "").strip()
        plan = str(body.get("plan") or "Standard").strip()
        seat_limit = int(body.get("maxUsers") or 25)
        enabled_modules = body.get("enabledModules") or ["attendance"]
        settings_payload = body.get("settings") if isinstance(body.get("settings"), dict) else {}

        if not name or not slug or not owner_email or not password:
            return Response(
                {"success": False, "error": "Organization name, slug, owner email, and password are required."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        if Tenant.objects.using("default").filter(tenant_id=slug).exists():
            return Response(
                {"success": False, "error": f"Tenant slug '{slug}' already exists."},
                status=status.HTTP_409_CONFLICT,
            )

        db_name = f"tracker_tenant_{db_slug}"[:60]

        def event_stream():
            def emit(event_name, payload):
                return f"event: {event_name}\ndata: {json.dumps(payload)}\n\n"

            try:
                yield emit("progress", {"step": 1, "status": "completed", "detail": f"Validated {name} ({slug})"})
                yield emit("progress", {"step": 2, "status": "completed", "detail": f"Modules: {', '.join(enabled_modules)}"})

                tenant = Tenant.objects.using("default").create(
                    tenant_id=slug,
                    name=name,
                    subdomain=slug,
                    database_name=db_name,
                    plan=plan,
                    status="Provisioning",
                    enabled_modules=list(enabled_modules),
                    settings={
                        **settings_payload,
                        "company_name": body.get("legalName") or name,
                        "maxUsers": seat_limit,
                        "billingCycle": body.get("billingCycle") or "Annual",
                    },
                    lifecycle_status=1,
                )
                yield emit("progress", {"step": 3, "status": "completed", "detail": f"Created tenant record {slug}"})

                from .provisioning import TenantProvisioningService
                yield emit("progress", {"step": 4, "status": "running", "detail": f"Provisioning database {db_name}..."})

                first_name = owner_name.split(" ")[0] or "Admin"
                last_name = " ".join(owner_name.split(" ")[1:]).strip()
                run = TenantProvisioningService.provision(
                    tenant=tenant,
                    admin_email=owner_email,
                    admin_password=password,
                    admin_first_name=first_name,
                    admin_last_name=last_name,
                    plan=plan,
                    seat_limit=seat_limit,
                    enabled_modules=list(enabled_modules),
                    actor=getattr(request.user, "username", "RootAdmin"),
                )
                for st in range(4, 10):
                    yield emit("progress", {"step": st, "status": "completed", "runId": str(run.id)})

                yield emit("complete", {
                    "tenantId": tenant.tenant_id,
                    "name": tenant.name,
                    "slug": tenant.subdomain,
                    "databaseName": tenant.database_name,
                    "runId": str(run.id),
                })
            except Exception as exc:
                yield emit("error", {"error": str(exc)})

        resp = StreamingHttpResponse(event_stream(), content_type="text/event-stream")
        resp["Cache-Control"] = "no-cache"
        resp["X-Accel-Buffering"] = "no"
        return resp
