# Empty State Flash Race Condition

## Symptom
Upon navigating to a page or changing filter criteria (e.g. date picker, tenant selector, search query), the screen briefly flashes an empty state ("No Records Found" / empty inbox icon) for 100ms–300ms before showing the loading skeleton or displaying the actual fetched data.

## Root cause / pattern
This is caused by evaluating emptiness based purely on array length (`data.length === 0`) while `loading` state is either initialized to `false` or decoupled from the API lifecycle.

1. **Initial Mount Lag**: `const [data, setData] = useState([])` and `const [loading, setLoading] = useState(false)`. Because `useEffect` runs asynchronously *after* the initial paint, the component renders frame 1 with `loading: false` and `data: []`, immediately triggering the empty state condition.
2. **Filter Mutation Reset**: When filters update, developers frequently write:
   ```javascript
   setData([]);
   setLoading(true);
   fetchData();
   ```
   If unbatched or if a render cycle fires between state dispatches, the empty state flashes.
3. **Unhandled Error States**: When an API request fails, setting `setLoading(false)` without capturing `error` causes the view to fall through to `data.length === 0`, misinforming the user that no records exist when in fact a network or 500 error occurred.

## Where it can occur
Every asynchronous table, grid, card list, or dashboard widget (including `TableGenerator.jsx`, `MasterDataListView.jsx`, `crm/*/index.jsx`, `assets/*.jsx`).

## Prevention rule
1. **Explicit 4-State Cycle**: Strictly manage asynchronous views with an explicit state machine:
   - `LOADING` ──► Render ONLY Skeleton or Spinner. Takes absolute precedence over empty state.
   - `ERROR`   ──► Render Error banner/card with Retry CTA.
   - `EMPTY`   ──► Valid ONLY when `status === 'SUCCESS' && data.length === 0`.
   - `DATA`    ──► Render table or data cards.
2. **Enforce `<DataStateView>` Wrapper**:
   Wrap all dynamic views in a standardized `DataStateView` component:
   ```jsx
   <DataStateView
     loading={loading}
     error={error}
     isEmpty={entries.length === 0}
     skeleton={<TableSkeleton rows={6} />}
     emptyView={<EmptyState message="No records found." />}
     onRetry={fetchData}
   >
     <Table columns={columns} data={entries} />
   </DataStateView>
   ```

## Verification steps
1. Throttle network to "Slow 3G" in Browser DevTools.
2. Navigate to any list view. Verify that skeleton rows or loading indicators render immediately on frame 1 without any flash of "No Records Found".
3. Trigger filter updates and verify existing data remains visible or smoothly transitions to skeleton without empty-state flicker.

## Code references
- [`Frontend/src/components/Common/TableGenerator.jsx`](../../../Frontend/src/components/Common/TableGenerator.jsx)
- [`Frontend/src/components/MasterData/MasterDataListView.jsx`](../../../Frontend/src/components/MasterData/MasterDataListView.jsx)

## Related modules
- [Frontend Core Module Brain](../../Frontend_Core/MODULE_BRAIN.md)
- [Billing Module Brain](../../Billing/MODULE_BRAIN.md)

## Confidence and status
Confirmed. Mandatory UI state architecture across all Axinix web applications.
