# Unverified Assumptions — Workhub Analysis Ledger

| ID | Statement | Why Assumed | How to Verify | Status |
|---|---|---|---|---|
| A-ATT-001 | Database `AccessPolicy` rows restrict `Leave`, `Regularization`, `WFHRequest`, and `CompOffRequest` by employee/manager at runtime | `services.py` omits `get_policy_scope` on these 4 models and delegates to `PolicyEngine` | Inspect MySQL `access_policies` table or run API tests as non-admin employee | unverified |
| A-ATT-002 | `populate_core` translates camelCase payload keys (`startDate`, `employeeId`) to snake_case or model field names seamlessly | `Frontend` sends camelCase keys while `Attendance` uses snake_case (`check_in`, `check_out`) | Run live `POST /api/populate/create/attendances` or inspect `populate_core` serializer source in `.venv` | unverified |
| A-ATT-003 | `Module.price_per_user_monthly = Decimal("25.00")` in `seed_workhub_modules.py` is INR (₹25/user/mo), not USD ($25/user/mo) | Model has no currency field; ₹25 aligns with Indian SMB pricing while $25 would be 10x Zoho People | Confirm with product owner or commercial pricing sheet | unverified |
