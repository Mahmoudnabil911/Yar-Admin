// Pure helpers for the automatic system-reset flow (API 213-215).
// Kept separate from the modal so the state/error handling is unit-testable
// without rendering or touching the network.

export const RESET_LOGIN_NOTICE_KEY = 'YAR_RESET_LOGIN_NOTICE';
export const RESET_POLL_INTERVAL_MS = 5000;
// The status endpoint can briefly report `idle` right after the reset is
// queued, before the worker picks the request up. Treat that as "still
// running" for a short grace period instead of declaring it expired.
export const RESET_IDLE_GRACE_MS = 30000;

const SESSION_REVOKED_CODES = new Set([
  'no_token',
  'no_refresh_token',
  'session_revoked',
  'token_revoked',
  'invalid_token',
  'unauthorized',
]);

/** True when the reset has revoked our session and we must sign in again. */
export function isResetSessionRevoked(err) {
  if (!err) return false;
  if (err.status === 401) return true;
  return SESSION_REVOKED_CODES.has(String(err.code || '').toLowerCase());
}

/**
 * True for failures expected while the service pauses during the reset:
 * network drops, timeouts, rate limiting and gateway/service errors.
 * These must never surface as scary errors; polling simply continues.
 */
export function isResetTransientError(err) {
  if (!err || isResetSessionRevoked(err)) return false;
  const status = Number(err.status) || 0;
  if (!status) return true; // network-level failure / aborted fetch
  if ([408, 425, 429, 500, 502, 503, 504].includes(status)) return true;
  return ['timeout', 'network_error', 'bad_gateway', 'service_unavailable', 'parse_error']
    .includes(String(err.code || '').toLowerCase());
}

export const RESET_TERMINAL_STATES = ['done', 'failed', 'expired'];

/**
 * Normalize a raw status payload into one of:
 * queued | done | failed | expired.
 * Unknown/running states stay `queued`; a lingering `idle` past the grace
 * period means the queued request is gone, so it reads as `expired`.
 */
export function normalizeResetState(data, elapsedMs = 0) {
  const raw = String(data?.state || '').toLowerCase();
  if (RESET_TERMINAL_STATES.includes(raw)) return raw;
  if (raw === 'idle' && elapsedMs > RESET_IDLE_GRACE_MS) return 'expired';
  return 'queued';
}

function countsOf(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  const out = {};
  for (const [key, raw] of Object.entries(value)) {
    const num = Number(raw);
    if (Number.isFinite(num) && num > 0) out[key] = num;
  }
  return out;
}

const totalOf = (obj) => Object.values(obj).reduce((sum, v) => sum + v, 0);

/**
 * Human-readable summary for the `done` state. Prefers the server report;
 * if the report carries no counts, falls back to the preview counts and
 * says so via `source: 'preview'` so the UI can label them honestly.
 */
export function resetReportSummary(report, preview) {
  const rep = report && typeof report === 'object' && !Array.isArray(report) ? report : {};
  let deleted = countsOf(rep.deleted ?? rep.deleted_counts ?? rep.counts);
  let protectedCounts = countsOf(rep.protected_counts ?? rep.protected);
  let source = 'report';
  if (totalOf(deleted) === 0 && totalOf(protectedCounts) === 0 && preview) {
    deleted = countsOf(preview.counts);
    protectedCounts = countsOf(preview.protected_counts);
    source = 'preview';
  }
  return {
    source,
    deleted,
    protectedCounts,
    deletedTotal: totalOf(deleted),
    protectedTotal: totalOf(protectedCounts),
    preservedAdminId: rep.preserved_admin_id ?? null,
    sessionsRevoked: typeof rep.sessions_revoked === 'boolean' ? rep.sessions_revoked : null,
    sequencesReset: typeof rep.sequences_reset === 'boolean' ? rep.sequences_reset : null,
    backupReference: typeof rep.backup_reference === 'string' && rep.backup_reference
      ? rep.backup_reference
      : null,
  };
}

/** Extract a readable failure message from a reset report, if present. */
export function resetReportMessage(report) {
  const rep = report && typeof report === 'object' && !Array.isArray(report) ? report : {};
  for (const key of ['error', 'message', 'reason', 'detail']) {
    const value = rep[key];
    if (typeof value === 'string' && value.trim()) {
      const text = value.trim();
      return { ar: text, en: text };
    }
    if (value && typeof value === 'object') {
      const ar = typeof value.ar === 'string' ? value.ar.trim() : '';
      const en = typeof value.en === 'string' ? value.en.trim() : '';
      if (ar || en) return { ar: ar || en, en: en || ar };
    }
  }
  return null;
}
