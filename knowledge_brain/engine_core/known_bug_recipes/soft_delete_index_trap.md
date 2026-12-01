# Soft-Delete Index Trap on Active Rows

## Symptom
Full table scans occur on queries filtering by `status = 1` (or `lifecycle_status = 1` / `is_active = True`) as the table grows, causing slow API responses.

## Root cause / pattern
`status` is a low-cardinality column (`0` or `1`). When 95%+ of rows are active (`status = 1`), MySQL ignores single-column indexes on `status` and performs a full table scan.

## Where it can occur
Any model utilizing soft-delete or active status flags, especially tables lacking compound `Meta.indexes` (e.g. `users/models.py`, `notifications/models.py`, `dashboard/models.py`, `system/showcase_models.py`) or queries not covered by existing compound indexes.

## Prevention rule
Never rely on a standalone `db_index=True` on `status` / `lifecycle_status` / `is_active`. Always create compound indexes in `class Meta: indexes = [...]` pairing status with query keys (e.g. `[status, created_at]`, `[client, lifecycle_status]`, `[recipient, status, created_at]`).

## Verification steps
Run `EXPLAIN` on MySQL queries filtering by `status` / `lifecycle_status` to ensure a compound index lookup is used instead of full table scans.

## Code references
- [`backend/users/models.py`](../../../backend/users/models.py)
- [`backend/notifications/models.py`](../../../backend/notifications/models.py)
- [`backend/billing/models.py`](../../../backend/billing/models.py)

## Related modules
- [Users Module Brain](../../Users/MODULE_BRAIN.md)
- [Notifications Module Brain](../../Notifications/MODULE_BRAIN.md)
- [Billing Module Brain](../../Billing/MODULE_BRAIN.md)

## Confidence and status
Confirmed. Required indexing standard across Axinix platforms.
