import datetime
import io
import zipfile
from xml.sax.saxutils import escape

from django.http import HttpResponse
from rest_framework.permissions import IsAuthenticated
from rest_framework.views import APIView

from populate_core.audit.helpers import record_audit_log
from populate_core.conf import conf
from populate_core.response.exceptions import PopulateEngineError, ValidationError
from populate_core.response.normalizer import error_response


def _sanitize_filename(raw_filename: str) -> str:
    clean = "".join(c for c in str(raw_filename or "export") if c.isalnum() or c in ("-", "_")).strip()
    return clean or "export"


def _sanitize_excel_value(val):
    if val is None:
        return ""
    if isinstance(val, str) and val and val[0] in ("=", "+", "-", "@", "\t", "\r"):
        return "'" + val
    return val


def _build_column_definitions(columns: list, rows_data: list) -> list[dict]:
    if columns:
        defs = []
        for idx, col in enumerate(columns):
            if isinstance(col, dict):
                key = col.get("key") or col.get("field") or col.get("accessorKey") or str(idx)
                header = col.get("header") or col.get("label") or col.get("title") or str(key)
            else:
                key = str(col)
                header = str(col)
            defs.append({"key": key, "header": header})
        return defs
    if rows_data and isinstance(rows_data[0], dict):
        return [{"key": k, "header": str(k)} for k in rows_data[0].keys()]
    return []


def _col_letter(idx: int) -> str:
    """Convert 1-based column index to Excel column letters (1 -> A, 27 -> AA)."""
    letters = []
    while idx > 0:
        idx, rem = divmod(idx - 1, 26)
        letters.append(chr(65 + rem))
    return "".join(reversed(letters))


def _build_minimal_xlsx(sheet_name: str, col_defs: list[dict], rows_data: list) -> bytes:
    """Zero-dependency OOXML .xlsx generator fallback when openpyxl is not installed."""
    safe_sheet = escape((sheet_name or "Report")[:31])
    sheet_rows = []

    header_cells = []
    for c_idx, col in enumerate(col_defs, start=1):
        ref = f"{_col_letter(c_idx)}1"
        val = escape(str(_sanitize_excel_value(col["header"])))
        header_cells.append(f'<c r="{ref}" t="inlineStr"><is><t>{val}</t></is></c>')
    sheet_rows.append(f'<row r="1">{"".join(header_cells)}</row>')

    for r_idx, row in enumerate(rows_data, start=2):
        cells = []
        for c_idx, col in enumerate(col_defs, start=1):
            ref = f"{_col_letter(c_idx)}{r_idx}"
            if isinstance(row, dict):
                raw_val = row.get(col["key"])
                if raw_val is None and col["header"] in row:
                    raw_val = row.get(col["header"])
            elif isinstance(row, (list, tuple)):
                try:
                    raw_val = row[int(col["key"])]
                except (ValueError, IndexError):
                    raw_val = ""
            else:
                raw_val = ""

            val = _sanitize_excel_value(raw_val)
            if isinstance(val, (int, float)) and not isinstance(val, bool):
                cells.append(f'<c r="{ref}"><v>{val}</v></c>')
            else:
                cells.append(f'<c r="{ref}" t="inlineStr"><is><t>{escape(str(val))}</t></is></c>')
        sheet_rows.append(f'<row r="{r_idx}">{"".join(cells)}</row>')

    worksheet_xml = (
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
        '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">'
        f'<sheetData>{"".join(sheet_rows)}</sheetData>'
        '</worksheet>'
    )
    content_types = (
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
        '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'
        '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'
        '<Default Extension="xml" ContentType="application/xml"/>'
        '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>'
        '<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>'
        '</Types>'
    )
    rels = (
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
        '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
        '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>'
        '</Relationships>'
    )
    wb_xml = (
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
        '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" '
        'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">'
        f'<sheets><sheet name="{safe_sheet}" sheetId="1" r:id="rId1"/></sheets>'
        '</workbook>'
    )
    wb_rels = (
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
        '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
        '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>'
        '</Relationships>'
    )

    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as zf:
        zf.writestr("[Content_Types].xml", content_types)
        zf.writestr("_rels/.rels", rels)
        zf.writestr("xl/workbook.xml", wb_xml)
        zf.writestr("xl/_rels/workbook.xml.rels", wb_rels)
        zf.writestr("xl/worksheets/sheet1.xml", worksheet_xml)
    return buf.getvalue()


class ServerExcelExportView(APIView):
    """
    Server-side Excel (.xlsx) generation endpoint.
    Delegates to populate_core.views_export.ExcelExportView when openpyxl is installed,
    or falls back to the stdlib OOXML generator while preserving formula neutralization,
    bounds validation, licensing checks, and audit logging.
    """

    permission_classes = [IsAuthenticated]

    def post(self, request, *args, **kwargs):
        user = getattr(request, "user", None)
        if getattr(user, "_cross_tenant_mismatch", False):
            return error_response(
                PopulateEngineError("Cross-tenant access denied.", code="CROSS_TENANT_ACCESS_DENIED", status_code=403)
            )

        payload = request.data if request.data is not None else {}
        if not isinstance(payload, dict):
            return error_response(ValidationError("Export payload must be a JSON object."))

        raw_model = (payload.get("model") or request.query_params.get("model") or "").strip().lower()
        if not raw_model:
            return error_response(ValidationError("'model' is required for server-side export entitlement validation."))

        if getattr(user, "plane", "client") != "platform":
            from control_plane.models import Tenant
            from control_plane.licensing import LicenseEnforcement
            from control_plane.registry import get_module_for_model, is_model_entitled
            from populate_core.registry.model_registry import ModelRegistry
            from populate_core.response.exceptions import AuthorizationError

            try:
                canonical_model = ModelRegistry.get(raw_model).name
            except Exception:
                canonical_model = raw_model
            tenant_id = getattr(user, "tenant_id", None)
            tenant = Tenant.objects.using("default").filter(tenant_id=tenant_id).first() if tenant_id else None
            if tenant:
                try:
                    lic_state = LicenseEnforcement.validate_access(
                        tenant=tenant, action="read", model_name=canonical_model
                    )
                    if not is_model_entitled(canonical_model, lic_state["enabled_modules"]):
                        module_name = get_module_for_model(canonical_model) or "unknown"
                        return error_response(
                            AuthorizationError(
                                f"Organization has not subscribed to module '{module_name}'.",
                                code="MODULE_NOT_SUBSCRIBED",
                                status_code=403,
                                details={"model": canonical_model, "module": module_name},
                            )
                        )
                except PopulateEngineError as err:
                    return error_response(err)

        # Prefer populate_core's openpyxl-backed ExcelExportView when available
        try:
            import openpyxl  # noqa: F401
            from populate_core.views_export import ExcelExportView
            return ExcelExportView().post(request, *args, **kwargs)
        except ImportError:
            pass

        columns = payload.get("columns") or []
        rows_data = payload.get("data") or []
        if not isinstance(rows_data, list):
            return error_response(ValidationError("'data' must be a list of records."))

        max_rows = int(conf.get("MAX_EXPORT_ROWS", 10000))
        max_cols = int(conf.get("MAX_EXPORT_COLS", 100))
        if len(rows_data) > max_rows:
            return error_response(ValidationError(f"Export exceeds maximum allowed row limit ({max_rows})."))

        col_defs = _build_column_definitions(columns, rows_data)
        if not col_defs:
            return error_response(ValidationError("No exportable columns could be derived from payload."))
        if len(col_defs) > max_cols:
            return error_response(ValidationError(f"Export exceeds maximum allowed column limit ({max_cols})."))

        filename = _sanitize_filename(payload.get("filename") or "export")
        sheet_name = str(payload.get("sheetName") or "Report")[:31]
        xlsx_bytes = _build_minimal_xlsx(sheet_name, col_defs, rows_data)

        try:
            record_audit_log(
                request=request,
                entity=str(payload.get("entity") or "excel_export"),
                action="export",
                status_code=200,
                changes={"filename": f"{filename}.xlsx", "row_count": len(rows_data)},
            )
        except Exception:
            pass

        response = HttpResponse(
            xlsx_bytes,
            content_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        )
        ts = datetime.datetime.now(datetime.timezone.utc).strftime("%Y%m%d_%H%M%S")
        response["Content-Disposition"] = f'attachment; filename="{filename}_{ts}.xlsx"'
        return response
