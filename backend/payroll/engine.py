
"""
Deterministic India-First Payroll Calculation Engine & Attendance Bridge (Stage 4)
================================================================================
- All monetary arithmetic uses `Decimal` rounded `ROUND_HALF_UP` to 2 decimal places.
- Attendance -> Payroll bridge is strictly guarded by `is_model_entitled("attendance", ...)`
  so Payroll degrades gracefully when `attendance` is not subscribed.
- Statutory scope (India-first): PF (Employee 12% + Employer 12% capped at ceiling),
  ESI (Employee 0.75% + Employer 3.25% when gross <= 21,000), PT (slab), and TDS.
"""

import calendar
import datetime
from decimal import Decimal, ROUND_HALF_UP
from typing import Any


def _q2(val: Any) -> Decimal:
    return Decimal(str(val or "0")).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)


def _is_attendance_entitled(context: Any = None) -> bool:
    tenant_id = getattr(context, "tenant_id", None) or getattr(getattr(context, "user", None), "tenant_id", None)
    if not tenant_id:
        return False
    try:
        from control_plane.licensing import LicenseEnforcement
        from control_plane.models import Tenant
        from control_plane.registry import is_model_entitled

        tenant = Tenant.objects.using("default").filter(tenant_id=tenant_id).first()
        if not tenant:
            return False
        state = LicenseEnforcement.evaluate_license_state(tenant)
        return is_model_entitled("attendance", state.get("enabled_modules") or [])
    except Exception:
        return False


def _get_employee_doj(employee_id: int) -> datetime.date | None:
    try:
        from django.contrib.auth import get_user_model

        user = get_user_model().objects.filter(pk=employee_id).only("id", "doj").first()
        doj = getattr(user, "doj", None) if user else None
        if doj is None and user is not None:
            prof = getattr(user, "professionalInfo", None)
            doj = getattr(prof, "doj", None) if prof else None
        return doj
    except Exception:
        return None


def aggregate_attendance_for_payroll(
    employee_id: int,
    month: int,
    year: int,
    context: Any = None,
) -> dict[str, Decimal] | None:
    """
    Read-only Attendance -> Payroll aggregation bridge.
    Returns None when `attendance` module is unsubscribed.
    Respects employee `doj` for mid-month joiner proration and per-day frozen
    `rules_snapshot` (`overtime_enabled` / `overtime_multiplier`).
    """
    if not _is_attendance_entitled(context):
        return None

    try:
        from attendance.models import Attendance
    except Exception:
        return None

    last_day_int = calendar.monthrange(int(year), int(month))[1]
    days_in_month = Decimal(last_day_int)
    month_start = datetime.date(int(year), int(month), 1)
    month_end = datetime.date(int(year), int(month), last_day_int)

    doj = _get_employee_doj(employee_id)
    if doj is not None and doj > month_end:
        return {
            "working_days": days_in_month,
            "eligible_days": Decimal("0.00"),
            "pre_joining_days": days_in_month,
            "present_days": Decimal("0.00"),
            "leave_days": Decimal("0.00"),
            "lop_days": Decimal("0.00"),
            "overtime_hours": Decimal("0.00"),
            "overtime_weighted_hours": Decimal("0.00"),
        }

    if doj is not None and month_start < doj <= month_end:
        pre_joining_days = Decimal((doj - month_start).days)
        eligible_days = days_in_month - pre_joining_days
        query_start = doj
    else:
        pre_joining_days = Decimal("0.00")
        eligible_days = days_in_month
        query_start = month_start

    rows = Attendance.objects.filter(
        employee_id=employee_id,
        date__gte=query_start,
        date__lte=month_end,
    )

    present_days = Decimal("0.00")
    leave_days = Decimal("0.00")
    lop_days = Decimal("0.00")
    overtime_hours = Decimal("0.00")
    overtime_weighted_hours = Decimal("0.00")

    for row in rows:
        st = (getattr(row, "status", "") or "").strip().lower()
        if st in ("present", "wfh", "late", "on duty", "holiday", "weekend"):
            present_days += Decimal("1.00")
        elif st in ("half day", "half_day"):
            present_days += Decimal("0.50")
            lop_days += Decimal("0.50")
        elif st in ("leave", "on leave"):
            leave_days += Decimal("1.00")
        elif st in ("absent", "lop"):
            lop_days += Decimal("1.00")

        ot = getattr(row, "overtime_hours", None) or getattr(row, "ot_hours", None) or 0
        if ot:
            ot_dec = Decimal(str(ot))
            snap = getattr(row, "rules_snapshot", None)
            if isinstance(snap, dict) and snap:
                if snap.get("overtime_enabled") is False:
                    continue
                raw_mult = snap.get("overtime_multiplier")
                mult = Decimal(str(raw_mult)) if raw_mult is not None else Decimal("1.00")
            else:
                mult = Decimal("1.00")
            overtime_hours += ot_dec
            overtime_weighted_hours += ot_dec * mult

    return {
        "working_days": days_in_month,
        "eligible_days": _q2(eligible_days),
        "pre_joining_days": _q2(pre_joining_days),
        "present_days": _q2(present_days),
        "leave_days": _q2(leave_days),
        "lop_days": _q2(lop_days),
        "overtime_hours": _q2(overtime_hours),
        "overtime_weighted_hours": _q2(overtime_weighted_hours),
    }


def _compute_monthly_pt(gross: Decimal) -> Decimal:
    if gross > Decimal("15000.00"):
        return Decimal("200.00")
    if gross > Decimal("10000.00"):
        return Decimal("150.00")
    return Decimal("0.00")


def _compute_monthly_tds(gross: Decimal) -> Decimal:
    annual = gross * Decimal("12")
    if annual <= Decimal("700000.00"):
        return Decimal("0.00")
    tax = Decimal("0.00")
    slabs = (
        (Decimal("300000.00"), Decimal("700000.00"), Decimal("0.05")),
        (Decimal("700000.00"), Decimal("1000000.00"), Decimal("0.10")),
        (Decimal("1000000.00"), Decimal("1200000.00"), Decimal("0.15")),
        (Decimal("1200000.00"), Decimal("1500000.00"), Decimal("0.20")),
        (Decimal("1500000.00"), None, Decimal("0.30")),
    )
    for low, high, rate in slabs:
        if annual <= low:
            continue
        taxable = (min(annual, high) - low) if high is not None else (annual - low)
        tax += taxable * rate
    return _q2(tax / Decimal("12"))


def compute_payroll_for_employee(
    employee_id: int,
    month: int,
    year: int,
    attendance_override: dict[str, Any] | None = None,
    context: Any = None,
) -> dict[str, Any]:
    """
    Compute deterministic monthly payroll for `employee_id` from active `SalaryStructure`
    and Attendance bridge (if subscribed) or provided/default attendance metrics.
    """
    from payroll.models import SalaryStructure

    last_day = calendar.monthrange(int(year), int(month))[1]
    month_start = datetime.date(int(year), int(month), 1)
    month_end = datetime.date(int(year), int(month), last_day)

    ss = (
        SalaryStructure.objects.filter(
            employee_id=employee_id,
            status=1,
            effective_from__lte=month_end,
        )
        .filter(models_q_effective_to(month_start))
        .order_by("-version", "-effective_from")
        .first()
    )
    if ss is None:
        raise ValueError(f"No active SalaryStructure found for employee #{employee_id} for {month}/{year}.")

    bridge = aggregate_attendance_for_payroll(employee_id, month, year, context=context)
    override = attendance_override or {}

    working_days = _q2(override.get("working_days") or (bridge["working_days"] if bridge else last_day))
    if working_days <= Decimal("0.00"):
        working_days = _q2(last_day)

    lop_days = _q2(override.get("lop_days") if override.get("lop_days") is not None else (bridge["lop_days"] if bridge else 0))
    leave_days = _q2(override.get("leave_days") if override.get("leave_days") is not None else (bridge["leave_days"] if bridge else 0))
    present_days = _q2(
        override.get("present_days")
        if override.get("present_days") is not None
        else (bridge["present_days"] if bridge else max(Decimal("0.00"), working_days - lop_days - leave_days))
    )
    overtime_hours = _q2(
        override.get("overtime_hours")
        if override.get("overtime_hours") is not None
        else (bridge["overtime_hours"] if bridge else 0)
    )
    overtime_weighted_hours = _q2(
        override.get("overtime_weighted_hours")
        if override.get("overtime_weighted_hours") is not None
        else (
            override.get("overtime_hours")
            if override.get("overtime_hours") is not None
            else (
                bridge.get("overtime_weighted_hours", bridge["overtime_hours"])
                if bridge
                else 0
            )
        )
    )

    eligible_days = _q2(
        override.get("eligible_days")
        if override.get("eligible_days") is not None
        else (bridge.get("eligible_days", working_days) if bridge else working_days)
    )
    paid_days = max(Decimal("0.00"), min(working_days, eligible_days - lop_days))
    proration = paid_days / working_days

    monthly_ctc = _q2(Decimal(str(ss.ctc or "0")) / Decimal("12"))
    raw_earnings = list(ss.earnings or [])
    earned_breakdown: dict[str, str] = {}

    if raw_earnings:
        for item in raw_earnings:
            name = str(item.get("name") or "Component")
            amt = _q2(Decimal(str(item.get("amount") or "0")) * proration)
            earned_breakdown[name] = str(amt)
    else:
        earned_breakdown["Basic"] = str(_q2(monthly_ctc * Decimal("0.50") * proration))
        earned_breakdown["HRA"] = str(_q2(monthly_ctc * Decimal("0.20") * proration))
        earned_breakdown["Special Allowance"] = str(_q2(monthly_ctc * Decimal("0.30") * proration))

    overtime_rate = _q2(getattr(ss, "overtime_rate", 0))
    overtime_pay = _q2(overtime_weighted_hours * overtime_rate)
    if overtime_pay > Decimal("0.00"):
        earned_breakdown["Overtime Pay"] = str(overtime_pay)

    gross_salary = _q2(sum(Decimal(v) for v in earned_breakdown.values()))
    earned_basic = _q2(earned_breakdown.get("Basic") or (gross_salary * Decimal("0.50")))

    # Statutory deductions (India-first: PF, ESI, PT, TDS)
    deduction_breakdown: dict[str, str] = {}
    pf_pct = Decimal(str(getattr(ss, "pf_employee_percent", 12) or 0)) / Decimal("100")
    pf_ceiling = Decimal(str(getattr(ss, "pf_ceiling", 15000) or 0))
    pf_wage = min(earned_basic, pf_ceiling) if pf_ceiling > Decimal("0") else earned_basic
    pf_emp = _q2(pf_wage * pf_pct)
    pf_employer = _q2(pf_wage * pf_pct)
    if pf_emp > Decimal("0.00"):
        deduction_breakdown["PF"] = str(pf_emp)

    esi_emp = Decimal("0.00")
    esi_employer = Decimal("0.00")
    if getattr(ss, "esi_applicable", False) and gross_salary > Decimal("0.00") and gross_salary <= Decimal("21000.00"):
        esi_emp = _q2(gross_salary * Decimal("0.0075"))
        esi_employer = _q2(gross_salary * Decimal("0.0325"))
        deduction_breakdown["ESI"] = str(esi_emp)

    pt = _compute_monthly_pt(gross_salary)
    if pt > Decimal("0.00"):
        deduction_breakdown["PT"] = str(pt)

    tds = _compute_monthly_tds(gross_salary)
    if tds > Decimal("0.00"):
        deduction_breakdown["TDS"] = str(tds)

    for item in list(ss.deductions or []):
        name = str(item.get("name") or "Deduction")
        amt = _q2(item.get("amount") or "0")
        if amt > Decimal("0.00"):
            deduction_breakdown[name] = str(amt)

    total_deductions = _q2(sum(Decimal(v) for v in deduction_breakdown.values()))
    net_salary = max(Decimal("0.00"), _q2(gross_salary - total_deductions))

    return {
        "salary_structure": ss,
        "working_days": working_days,
        "present_days": present_days,
        "leave_days": leave_days,
        "lop_days": lop_days,
        "overtime_hours": overtime_hours,
        "overtime_pay": overtime_pay,
        "earned_breakdown": earned_breakdown,
        "deduction_breakdown": deduction_breakdown,
        "gross_salary": gross_salary,
        "net_salary": net_salary,
        "pf_employer_contribution": pf_employer,
        "esi_employer_contribution": esi_employer,
    }


def models_q_effective_to(month_start: datetime.date):
    from django.db.models import Q

    return Q(effective_to__isnull=True) | Q(effective_to__gte=month_start)


def _pdf_escape(text: str) -> str:
    return str(text).replace("\\", "\\\\").replace("(", "\\(").replace(")", "\\)")


def render_payslip_pdf_bytes(payroll: Any) -> bytes:
    """
    Generate a clean single-page PDF payslip binary without external native dependencies.
    """
    emp = getattr(payroll, "employee", None)
    emp_name = getattr(emp, "username", None) or getattr(emp, "email", None) or f"Employee #{payroll.employee_id}"
    lines = [
        f"WORKHUB PAYSLIP - {payroll.month:02d}/{payroll.year}",
        f"Employee: {emp_name}",
        f"Status: {payroll.payroll_status}",
        f"Days: Working {payroll.working_days} | Present {payroll.present_days} | Leave {payroll.leave_days} | LOP {payroll.lop_days}",
        "--- Earnings ---",
    ]
    for k, v in (payroll.earned_breakdown or {}).items():
        lines.append(f"  {k}: INR {v}")
    lines.append("--- Deductions ---")
    for k, v in (payroll.deduction_breakdown or {}).items():
        lines.append(f"  {k}: INR {v}")
    lines.append(f"Gross Salary: INR {payroll.gross_salary}")
    lines.append(f"Net Salary: INR {payroll.net_salary}")

    stream_cmds = ["BT", "/F1 11 Tf", "50 760 Td", "16 TL"]
    for idx, line in enumerate(lines):
        if idx == 0:
            stream_cmds.append(f"({_pdf_escape(line)}) Tj")
        else:
            stream_cmds.append(f"T* ({_pdf_escape(line)}) Tj")
    stream_cmds.append("ET")
    stream_bytes = "\n".join(stream_cmds).encode("latin-1", errors="replace")

    objs = [
        b"1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj\n",
        b"2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj\n",
        b"3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >> endobj\n",
        f"4 0 obj << /Length {len(stream_bytes)} >> stream\n".encode("ascii") + stream_bytes + b"\nendstream endobj\n",
        b"5 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj\n",
    ]

    pdf = bytearray(b"%PDF-1.4\n")
    offsets = []
    for obj in objs:
        offsets.append(len(pdf))
        pdf.extend(obj)
    xref_pos = len(pdf)
    pdf.extend(f"xref\n0 {len(objs) + 1}\n0000000000 65535 f \n".encode("ascii"))
    for off in offsets:
        pdf.extend(f"{off:010d} 00000 n \n".encode("ascii"))
    pdf.extend(f"trailer << /Size {len(objs) + 1} /Root 1 0 R >>\nstartxref\n{xref_pos}\n%%EOF\n".encode("ascii"))
    return bytes(pdf)
