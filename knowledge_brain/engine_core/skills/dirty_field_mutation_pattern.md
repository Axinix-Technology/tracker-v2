# Dirty-Field Mutation & Partial Update Pattern

## Purpose
Establishes the standard implementation pattern for frontend form updates and backend processing where only modified (dirty) fields are transmitted and persisted.

## When to use
- Every edit form across the application (e.g. Tasks, Tickets, Quotations, Roles, Company Settings, Master Data).
- High-frequency models with numerous columns, text/JSON blobs, or heavy indexes.
- Systems requiring concurrency protection to avoid clobbering concurrent user edits.

## Scope and assumptions
- Frontend: React / Vite utilizing `buildDirtyPatch` (`Frontend/src/utils/formPatch.js`) and `useGenericAPI` / `PopulateApi.update(model, id, changedFields)`.
- Backend: Django with `populate_core` (`UpdateExecutor` uses `instance.save(update_fields=...)`).

## Prerequisites
- Original entity state must be stored in component state or a ref upon fetch (`initialData` / `baselineRef`).
- Inputs must be controlled components or tracked via form state.

## Procedure

### 1. Frontend State Capture
Upon loading the existing entity from the API, store an immutable snapshot of normalized initial values:
```javascript
const loaded = {
  title: item.title || '',
  order: String(item.order ?? 1),
  status: item.status ?? 1,
};
setInitialData(loaded);
```

### 2. Computing the Changed (Dirty) Fields
During `handleSubmit`, compare each current value with `initialData` (or call `buildDirtyPatch(baseline, current)`). Only append modified attributes to the payload:
```javascript
const changedFields = {};

if (title.trim() !== initialData.title) {
  changedFields.title = title.trim();
}

const normOrder = parseInt(order, 10) || 1;
if (normOrder !== (parseInt(initialData.order, 10) || 1)) {
  changedFields.order = normOrder;
}

if (Number(status) !== Number(initialData.status)) {
  changedFields.status = Number(status);
}

// Guard: Early exit if no attributes changed (do NOT fall back to full payload)
if (Object.keys(changedFields).length === 0) {
  toast.info('No changes detected to update.');
  return;
}
```

### 3. Payload Transmission
Send `changedFields` directly via `PopulateApi.update` / `useGenericAPI`:
```javascript
await updateItem('model_name', id, changedFields);
```
Never wrap the payload in an artificial `{ data }` key.

### 4. Backend Processing & Minimal Lock Window
In `populate_core`, `UpdateExecutor` automatically extracts the dirty keys and calls:
```python
locked_instance.save(update_fields=list(dict.fromkeys(updated_fields)))
```
This generates a targeted SQL update:
```sql
UPDATE table SET order = %s, updated_at = %s WHERE id = %s;
```

## Benefits & Performance Impact
1. **Database I/O & Row Lock Ceiling**: `update_fields` generates targeted column updates. Unmodified columns, text/blob fields, and unmodified indexes are never touched, ensuring row lock duration remains strictly under 10ms.
2. **Network Bandwidth Optimization**: Reduces JSON transfer size on large models.
3. **Backend Validation Efficiency**: Skips type-coercion, regex verification, and foreign-key resolution for untouched fields.
4. **Concurrency Safety**: Prevents race conditions where two simultaneous users inadvertently overwrite each other's edits to different fields on the same record.

## Security and safety constraints
- Never skip backend validation on changed fields.
- Required fields must still be validated if they are part of the mutation payload.
- Server-generated timestamps (`updated_at`) and derived totals/numbers must always be handled automatically by the backend.

## Verification
1. Inspect the browser Network tab: verify the Request Payload contains ONLY the changed keys (e.g. `{"order": 9}`).
2. Verify Django query log: confirm `UPDATE ... SET ...` touches only the changed columns.

## Common failure modes
- **Fallback to full payload**: Falling back to `cleanData` when `changedKeys.length === 0` defeats dirty-field safety.
- **Wrapping in `{ data }`**: Wrapping the payload in `{ data: changedFields }` prevents `DynamicModelValidator` from identifying target columns.
- **Comparing unnormalized types**: Comparing numeric strings (`"2"`) to integers (`2`) falsely flags unchanged values as dirty. Always normalize types before comparison.

## References
- [`Frontend/src/utils/formPatch.js`](../../../Frontend/src/utils/formPatch.js)
- [`Frontend/src/components/Common/FormRenderer.jsx`](../../../Frontend/src/components/Common/FormRenderer.jsx)
- [`Frontend/src/components/MasterData/MasterDataFormView.jsx`](../../../Frontend/src/components/MasterData/MasterDataFormView.jsx)

## Maintenance
Maintained by Axinix Commercial Engineering Team. Adopted into tracker-v2: November 2026.
