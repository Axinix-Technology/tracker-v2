# WorkHub Attendance — Biometric Device API Integration Guide

Connect **any** biometric machine, RFID reader, or local attendance sync script to WorkHub using a single webhook endpoint and your organization's integration token. No vendor-specific SDKs or plugins are required.

---

## How Breaks Are Handled Automatically (IN / OUT Only)

Biometric devices only know **Check In** and **Check Out** — they do not have a "Break" button. WorkHub handles this automatically:

```
09:02 AM  IN   (work session #1 starts)
01:05 PM  OUT  (work session #1 ends)
          ── 40 min gap ──  → Automatically counted as Break
01:45 PM  IN   (work session #2 starts)
06:15 PM  OUT  (work session #2 ends)
```

- **First In:** `09:02 AM`
- **Last Out:** `06:15 PM`
- **Break:** `40m` *(any gap ≥ 60s between an `OUT` and the next `IN` on the same day)*
- **Worked:** `8h 33m` *(total of work sessions only)*
- **Duplicate scan protection:** Repeated scans within **60 seconds** are automatically ignored so an accidental double-tap never creates a fake break.

---

## 1. Endpoint & Authentication

- **Method:** `POST`
- **URL:** `https://<your-workhub-domain>/api/attendance/biometric/punch/`
- **Header:**
  ```http
  Content-Type: application/json
  X-Integration-Key: <your-tenant-integration-token>
  ```

> **Security:** Keep `X-Integration-Key` secret. Never place it in browser-side JavaScript or public repositories. Each token is strictly scoped to one tenant.

---

## 2. Supported Request Body

```json
{
  "employee_email": "alice@company.com",
  "action": "toggle",
  "timestamp": "2026-12-23T09:02:00+05:30",
  "device_id": "main-lobby-reader-1"
}
```

| Field | Required | Description |
|---|---|---|
| `employee_email` | Yes *(or `employee_id`)* | Employee's email registered in WorkHub. |
| `employee_id` | Yes *(or `employee_email`)* | WorkHub numeric user ID. |
| `action` | Optional | `check_in`, `check_out`, or `toggle` *(default)*. Use `toggle` if your reader only sends a raw scan without direction. |
| `timestamp` | Optional | ISO-8601 timestamp with timezone. Defaults to server time. |
| `device_id` | Optional | Short identifier for your device/gate (stored in audit metadata). |

---

## 3. Quick Test (`curl`)

```bash
curl -X POST https://<your-workhub-domain>/api/attendance/biometric/punch/ \
  -H "Content-Type: application/json" \
  -H "X-Integration-Key: YOUR_TOKEN_HERE" \
  -d '{
    "employee_email": "alice@company.com",
    "action": "toggle",
    "device_id": "front-door-01"
  }'
```

### Common Error Codes

| HTTP Status | Meaning | How to Fix |
|---|---|---|
| `401` | Missing or invalid `X-Integration-Key` | Check that the integration is active and the header spelling is exact. |
| `400` | Invalid `action` or `timestamp` | Use `check_in`, `check_out`, or `toggle` and ISO-8601 timestamps. |
| `404` | Employee not found | Verify `employee_email` or `employee_id` exists in your tenant. |
| `409` | State conflict (e.g. double `check_in` when already inside) | Send alternating `check_in` / `check_out`, or use `toggle`. |
