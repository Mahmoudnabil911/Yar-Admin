import { describe, it, expect } from 'vitest';
import {
  RESET_IDLE_GRACE_MS,
  isResetSessionRevoked,
  isResetTransientError,
  normalizeResetState,
  resetReportMessage,
  resetReportSummary,
} from '@/yar/components/layout/resetFlow';

describe('automatic reset flow helpers', () => {
  it('treats 401 and revoked-session codes as session ended', () => {
    expect(isResetSessionRevoked({ status: 401, code: 'unauthorized' })).toBe(true);
    expect(isResetSessionRevoked({ status: 400, code: 'no_refresh_token' })).toBe(true);
    expect(isResetSessionRevoked({ status: 503, code: 'service_unavailable' })).toBe(false);
    expect(isResetSessionRevoked(null)).toBe(false);
  });

  it('treats service-pause failures as transient, not scary errors', () => {
    expect(isResetTransientError(new Error('Failed to fetch'))).toBe(true);
    expect(isResetTransientError({ status: 502, code: 'bad_gateway' })).toBe(true);
    expect(isResetTransientError({ status: 503, code: 'service_unavailable' })).toBe(true);
    expect(isResetTransientError({ status: 408, code: 'timeout' })).toBe(true);
    expect(isResetTransientError({ status: 429, code: 'rate_limited' })).toBe(true);
    expect(isResetTransientError({ status: 401, code: 'unauthorized' })).toBe(false);
    expect(isResetTransientError({ status: 400, code: 'invalid_request' })).toBe(false);
  });

  it('normalizes queued/terminal states and lingering idle', () => {
    expect(normalizeResetState({ state: 'queued' })).toBe('queued');
    expect(normalizeResetState({ state: 'done' })).toBe('done');
    expect(normalizeResetState({ state: 'failed' })).toBe('failed');
    expect(normalizeResetState({ state: 'expired' })).toBe('expired');
    expect(normalizeResetState({ state: 'idle' }, 1000)).toBe('queued');
    expect(normalizeResetState({ state: 'idle' }, RESET_IDLE_GRACE_MS + 1)).toBe('expired');
    expect(normalizeResetState(null)).toBe('queued');
    expect(normalizeResetState({ state: 'running' })).toBe('queued');
  });

  it('summarizes the done report without raw JSON', () => {
    const summary = resetReportSummary(
      {
        deleted: { 'yar.booking': 5, 'yar.hotel': 3, 'yar.coupon': 0 },
        protected_counts: { 'res.users': 1, 'res.company': 1 },
        preserved_admin_id: 2,
        sessions_revoked: true,
        sequences_reset: true,
        backup_reference: 'backup-2026-12-21',
      },
      { counts: { 'yar.booking': 99 }, protected_counts: {} },
    );
    expect(summary.source).toBe('report');
    expect(summary.deletedTotal).toBe(8);
    expect(summary.protectedTotal).toBe(2);
    expect(summary.deleted).not.toHaveProperty('yar.coupon');
    expect(summary.preservedAdminId).toBe(2);
    expect(summary.sessionsRevoked).toBe(true);
    expect(summary.backupReference).toBe('backup-2026-12-21');
  });

  it('falls back to preview counts, labelled as preview, when report is empty', () => {
    const summary = resetReportSummary({}, {
      counts: { 'yar.booking': 4 },
      protected_counts: { 'res.users': 2 },
    });
    expect(summary.source).toBe('preview');
    expect(summary.deletedTotal).toBe(4);
    expect(summary.protectedTotal).toBe(2);
  });

  it('extracts a readable failure message from the report', () => {
    expect(resetReportMessage({ error: { ar: 'فشل الحذف', en: 'Reset failed' } }))
      .toEqual({ ar: 'فشل الحذف', en: 'Reset failed' });
    expect(resetReportMessage({ reason: 'worker stopped' }))
      .toEqual({ ar: 'worker stopped', en: 'worker stopped' });
    expect(resetReportMessage({})).toBeNull();
    expect(resetReportMessage(null)).toBeNull();
  });
});
