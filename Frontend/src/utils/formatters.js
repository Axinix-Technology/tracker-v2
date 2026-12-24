/**
 * Shared display formatters and user-safe error helpers.
 * Enforces Axinix Commercial Engineering Rules §12 (NULL/Zero display) and §14 (Safe user errors).
 */

/**
 * Rule §12 Display Convention for numeric quantities/amounts:
 * - null / undefined / NaN -> "-"
 * - actual numeric 0 -> "" (blank)
 * - non-zero -> locale formatted string
 */
export function formatDisplayNumber(value, options = {}) {
  if (value === null || value === undefined || value === '') return '-';
  const num = Number(value);
  if (Number.isNaN(num)) return '-';
  if (num === 0) return '';
  return num.toLocaleString('en-IN', options);
}

/**
 * Rule §12 Display Convention for currency fields:
 * - null / undefined / NaN -> "-"
 * - actual numeric 0 -> "" (blank)
 * - non-zero -> INR currency string
 */
export function formatDisplayCurrency(value, currency = 'INR', maximumFractionDigits = 0) {
  if (value === null || value === undefined || value === '') return '-';
  const num = Number(value);
  if (Number.isNaN(num)) return '-';
  if (num === 0) return '';
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency,
    maximumFractionDigits,
  }).format(num);
}

/**
 * Rule §14 User-facing error sanitization:
 * Never expose traceIds, raw stack traces, SQL/schema details, or raw technical errors.
 */
export function getUserFriendlyError(err, fallback = 'Something went wrong. Please try again.') {
  const apiMessage =
    err?.response?.data?.error?.message ||
    (typeof err?.response?.data?.error === 'string' ? err.response.data.error : null) ||
    err?.response?.data?.message;

  const candidate = apiMessage || (typeof err === 'string' ? err : null);
  if (!candidate || typeof candidate !== 'string') return fallback;

  const looksTechnical =
    /traceback|exception|sql|mongoose|sqlite|mysql|pymysql|syntaxerror|typeerror|referenceerror|econnrefused|network error|status code \d{3}|doesn't exist|does not exist|\(\d{4},\s*["']|table\s+['"`]?[\w.]+['"`]?/i.test(
      candidate
    );
  if (looksTechnical) return fallback;

  return candidate.trim() || fallback;
}
