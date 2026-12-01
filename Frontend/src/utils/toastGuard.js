import toast from 'react-hot-toast';

let initialized = false;
let lastApiErrorTs = 0;

/**
 * Called by shared API hooks (e.g. useGenericAPI) right before showing an API error toast
 * so immediate secondary catch-block toasts ("Failed to fetch ...") are suppressed.
 */
export function markApiErrorToast() {
  lastApiErrorTs = Date.now();
}

/**
 * Globally deduplicates react-hot-toast notifications in one place:
 * 1. Assigns a deterministic toast ID per message so StrictMode / parallel calls never duplicate.
 * 2. Suppresses secondary catch-block error toasts fired within 250ms of an API hook error toast.
 */
export function initToastGuard() {
  if (initialized) return;
  initialized = true;

  const origError = toast.error.bind(toast);
  const origSuccess = toast.success.bind(toast);

  toast.error = (message, opts = {}) => {
    const isSecondaryCatchToast =
      !opts?.id?.startsWith('api-err:') &&
      !opts?.force &&
      Date.now() - lastApiErrorTs < 250;

    if (isSecondaryCatchToast) {
      return undefined;
    }

    const msgKey = typeof message === 'string' ? message : 'error';
    return origError(message, {
      id: opts?.id || `err:${msgKey}`,
      ...opts,
    });
  };

  toast.success = (message, opts = {}) => {
    const msgKey = typeof message === 'string' ? message : 'success';
    return origSuccess(message, {
      id: opts?.id || `ok:${msgKey}`,
      ...opts,
    });
  };
}
