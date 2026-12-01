# Transaction Lock Contention on High-Frequency Order Checkout

## Symptom
Under concurrent mutation or checkout/billing requests, API requests hang or fail with database lock wait timeouts or deadlock errors (`Error 1213`).

## Root cause / pattern
Performing network I/O, heavy external requests, or long computations while holding row-level database locks inside `transaction.atomic()` or `select_for_update()`.

## Where it can occur
High-concurrency modules such as `billing` (sequential invoice/quotation numbering, payment reconciliation), `assets` (category sequence & stock ledger updates), and `attendance` (leave debit synchronization).

## Prevention rule
1. Never perform network I/O or heavy non-DB compute inside a database transaction lock window.
2. Execute all validations, price/math checks, and preparatory steps before acquiring row locks.
3. Keep database lock holding duration strictly under 10 milliseconds.
4. For sequential counters or balance reconciliation (e.g. `PaymentService.after_create` updating `Invoice`), acquire `select_for_update()` strictly around the short balance update and defer secondary audit/ledger writes or notifications cleanly via `transaction.on_commit(...)`.

## Verification steps
Execute concurrent order/invoice/payment creation requests and verify transactions complete without lock timeouts or duplicate sequence collisions.

## Code references
- [`backend/billing/services.py`](../../../backend/billing/services.py)
- [`backend/assets/services.py`](../../../backend/assets/services.py)
- [`backend/attendance/services.py`](../../../backend/attendance/services.py)

## Related modules
- [Billing Module Brain](../../Billing/MODULE_BRAIN.md)
- [Assets Module Brain](../../Assets/MODULE_BRAIN.md)
- [Attendance Module Brain](../../Attendance/MODULE_BRAIN.md)

## Confidence and status
Confirmed. Prevention rule enforced across Axinix platforms.
