import json
from django.http import JsonResponse
from rest_framework.views import APIView
from rest_framework.permissions import IsAuthenticated
from rest_framework.request import Request
from rest_framework.response import Response
from populate_core.response.exceptions import PopulateEngineError
from populate_core.audit.helpers import record_audit_log
from contributions.ai_parser import WorkStatusAIParser
from control_plane.models import Tenant
from control_plane.licensing import LicenseEnforcement, require_ai_access
from control_plane.registry import is_model_entitled


class WorkStatusAIParseView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request: Request) -> Response:
        user = request.user
        if getattr(user, "_cross_tenant_mismatch", False):
            return Response({"success": False, "error": {"code": "CROSS_TENANT_ACCESS_DENIED", "message": "Cross-tenant access denied."}}, status=403)
        tenant = Tenant.objects.using("default").filter(tenant_id=getattr(user, "tenant_id", None)).first()
        if not tenant:
            return Response({"success": False, "error": {"code": "TENANT_UNBOUND", "message": "Organization context missing."}}, status=403)
        try:
            state = LicenseEnforcement.validate_access(tenant=tenant, action="create", model_name="work_contribution")
            if not is_model_entitled("work_contribution", state["enabled_modules"]):
                return Response({"success": False, "error": {"code": "MODULE_NOT_SUBSCRIBED", "message": "Organization has not subscribed to module 'contributions'."}}, status=403)
            require_ai_access(tenant, feature_key="ai_parser")
        except PopulateEngineError as exc:
            return Response({"success": False, "error": {"code": exc.code, "message": exc.message, "details": exc.details}}, status=exc.status_code)

        data = request.data or {}
        raw_text = data.get("text", "")
        target_date = data.get("date")
        member_id = data.get("member_id")

        if not raw_text or not raw_text.strip():
            return Response({"success": False, "error": "No work status text provided."}, status=400)

        items = WorkStatusAIParser.parse_raw_text(
            raw_text=raw_text,
            default_member=member_id,
            target_date=target_date,
            tenant=tenant,
        )

        try:
            record_audit_log(
                request=request,
                entity="work_contribution",
                action="ai_parse",
                status_code=200,
                changes={"parsed_count": len(items), "target_date": target_date},
            )
        except Exception:
            pass

        return Response({
            "success": True,
            "count": len(items),
            "items": items
        })

