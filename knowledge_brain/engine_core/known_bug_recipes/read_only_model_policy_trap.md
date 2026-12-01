# Read-Only Model Policy Trap in Populate Core

## Symptom
Client receives an HTTP 403 or API error response:
```json
{
  "success": false,
  "code": "READ_ONLY_MODEL",
  "message": "Model '<model_name>' is read-only. Updates are forbidden."
}
```
when attempting to create (`POST /api/populate/create/<model>`), update (`POST /api/populate/update/<model>/<id>`), or delete (`POST /api/populate/delete/<model>/<id>`) an entity.

## Root Cause / Pattern
In `Axinix-Core` (`populate_core/conf.py`), the default configuration defines:
```python
DEFAULTS = {
    "READ_ONLY_MODELS": ["capability", "sidebar", "status_config"],
    ...
}
```
The create, update, and delete pipeline stages check:
```python
if conf.is_model_in_policy("READ_ONLY_MODELS", context.model_name):
    raise PermissionDenied(f"Model '{context.model_name}' is read-only. Updates are forbidden.")
```
If an application needs administrative users to manage navigation menus, statuses, or capabilities via the UI, leaving the default in place blocks all mutation calls.

## Where It Can Occur
- Navigation menu management (`sidebar` model).
- Custom workflow status configuration (`status_config` model).
- Permission or capability master configuration (`capability` model).

## Prevention Rule
In the Django project's `backend/config/settings.py`, explicitly override `POPULATE_CONFIG['READ_ONLY_MODELS']` to specify only those models that must strictly remain immutable across the runtime:
```python
POPULATE_CONFIG = {
    ...
    # Override only models that must remain immutable at runtime
    'READ_ONLY_MODELS': ['capability', 'status_config'],
}
```
Domain-level permission checks (e.g. only superadmins can edit navigation or status configs) should be enforced inside `<app>/services.py` (`get_policy_scope`, `before_update`, `before_create`) rather than relying on an accidental blanket default lock.

## Verification Steps
1. Run Python check:
```python
from populate_core.conf import PopulateConfig
assert not PopulateConfig.is_model_in_policy("READ_ONLY_MODELS", "sidebar")
```
2. Test mutation API call (`POST /api/populate/update/sidebar/<id>`).
3. Ensure the Django server has restarted so the updated `settings.py` is loaded.

## Code References
- [`backend/config/settings.py`](../../../backend/config/settings.py) (`POPULATE_CONFIG`)
- [`backend/system/services.py`](../../../backend/system/services.py)

## Related Modules
- [Core Module Brain](../../Core/MODULE_BRAIN.md)
- [System Module Brain](../../System/MODULE_BRAIN.md)

## Confidence and Status
Confirmed. Verified against Axinix-Core engine source code.
