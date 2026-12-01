#!/usr/bin/env bash
# Staging Smoke & Security Verification Script
# Usage:
#   MARKETING_URL=https://www.staging.axinixtechnologies.com \
#   APEX_URL=http://staging.axinixtechnologies.com \
#   WORKHUB_URL=https://workhub.staging.axinixtechnologies.com \
#   API_URL=https://api.staging.axinixtechnologies.com \
#   TEST_USER=<username> TEST_PASS=<password> ./scripts/staging-verify.sh
#
# Before running on the staging host, validate Nginx config syntax:
#   sudo nginx -t && sudo systemctl reload nginx

set -euo pipefail

MARKETING_URL="${MARKETING_URL:-https://www.axinixtechnologies.com}"
APEX_URL="${APEX_URL:-http://axinixtechnologies.com}"
WORKHUB_URL="${WORKHUB_URL:-https://workhub.axinixtechnologies.com}"
API_URL="${API_URL:-https://api.axinixtechnologies.com}"

pass() { echo "[PASS] $1"; }
fail() { echo "[FAIL] $1"; exit 1; }

echo "=== 1. Apex -> www 301 Redirect ==="
APEX_HDRS="$(curl -sSI "${APEX_URL}/")"
echo "${APEX_HDRS}" | grep -qiE "^HTTP/.* (301|308)" || fail "Apex did not return 301/308"
echo "${APEX_HDRS}" | grep -qiE "^location: https://www\." || fail "Apex did not redirect to https://www."
pass "Apex redirects to https://www."

echo "=== 2. Real 404 on Unknown Marketing Path ==="
STATUS_404="$(curl -sS -o /dev/null -w "%{http_code}" "${MARKETING_URL}/nonexistent-audit-path-check")"
[ "${STATUS_404}" = "404" ] || fail "Expected 404 on unknown marketing path, got ${STATUS_404}"
pass "Marketing returns real HTTP 404"

echo "=== 3. Workhub X-Robots-Tag noindex + HSTS ==="
WH_HDRS="$(curl -sSI "${WORKHUB_URL}/")"
echo "${WH_HDRS}" | grep -qi "x-robots-tag:.*noindex" || fail "Missing X-Robots-Tag noindex on Workhub"
echo "${WH_HDRS}" | grep -qi "strict-transport-security:" || fail "Missing HSTS on Workhub"
pass "Workhub enforces X-Robots-Tag noindex and HSTS"

echo "=== 4. Marketing HSTS & CSP Headers ==="
MKT_HDRS="$(curl -sSI "${MARKETING_URL}/")"
echo "${MKT_HDRS}" | grep -qi "strict-transport-security:" || fail "Missing HSTS on Marketing"
echo "${MKT_HDRS}" | grep -qi "content-security-policy:" || fail "Missing CSP on Marketing"
pass "Marketing enforces HSTS and CSP"

echo "=== 5. /api/health/ and /api/version/ ==="
HEALTH_JSON="$(curl -fsS "${API_URL}/api/health/")"
echo "${HEALTH_JSON}" | grep -q '"status":"healthy"' || echo "${HEALTH_JSON}" | grep -q '"status": "healthy"' || fail "/api/health/ not healthy: ${HEALTH_JSON}"
VERSION_JSON="$(curl -fsS "${API_URL}/api/version/")"
echo "${VERSION_JSON}" | grep -q '"version"' || fail "/api/version/ missing version: ${VERSION_JSON}"
pass "Health and Version endpoints OK (${VERSION_JSON})"

echo "=== 6. CORS Preflight (Workhub -> API) ==="
CORS_HDRS="$(curl -sSI -X OPTIONS "${API_URL}/api/auth/login/" \
  -H "Origin: ${WORKHUB_URL}" \
  -H "Access-Control-Request-Method: POST" \
  -H "Access-Control-Request-Headers: authorization,content-type")"
echo "${CORS_HDRS}" | grep -qi "access-control-allow-origin: ${WORKHUB_URL}" || fail "CORS ACAO mismatch"
echo "${CORS_HDRS}" | grep -qi "access-control-allow-credentials: true" || fail "CORS ACAC not true"
pass "CORS preflight from Workhub to API OK"

echo "=== 7. Cookie Flags & Login Flow ==="
if [ -n "${TEST_USER:-}" ] && [ -n "${TEST_PASS:-}" ]; then
  LOGIN_RESP="$(curl -sS -D - -X POST "${API_URL}/api/auth/login/" \
    -H "Origin: ${WORKHUB_URL}" \
    -H "Content-Type: application/json" \
    -d "{\"username\":\"${TEST_USER}\",\"password\":\"${TEST_PASS}\"}")"
  echo "${LOGIN_RESP}" | grep -q '"accessToken"' || fail "Login did not return accessToken"
  if echo "${LOGIN_RESP}" | grep -qi "^set-cookie:"; then
    echo "${LOGIN_RESP}" | grep -qi "SameSite=" || fail "Set-Cookie missing SameSite"
  fi
  pass "Login flow (and cookie flags if set) OK"
else
  echo "[SKIP] Set TEST_USER and TEST_PASS to verify live login flow."
fi

echo "ALL STAGING CHECKS PASSED."
