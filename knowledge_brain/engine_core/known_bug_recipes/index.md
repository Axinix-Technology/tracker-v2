# Known Bug Recipes Index

Alphabetical index of reusable Axinix engineering bug patterns and preventative recipes.

- [Empty State Flash Race Condition](empty_state_flash_race_condition.md) — Prevent false empty states flashing before API call resolution.
- [Main-Thread Button Press Stutter](main_thread_button_press_stutter.md) — Prevent JavaScript thread lag on button click feedback (<2ms compositor rule).
- [Read-Only Model Policy Trap in Populate Core](read_only_model_policy_trap.md) — Prevent unwanted mutation locks on dynamically managed models.
- [Soft-Delete Index Trap on Active Rows](soft_delete_index_trap.md) — Prevent full table scans on low-cardinality status queries.
- [Transaction Lock Contention on High-Frequency Order Checkout](transaction_lock_contention.md) — Prevent database deadlocks and timeouts during high-concurrency order creation.
- [Vite Dynamic Import Navigation Lag](vite_dynamic_import_navigation_lag.md) — Prevent network waterfall delays and mid-navigation pauses during client-side routing.
