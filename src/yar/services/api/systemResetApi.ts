/**
 * API 213-215 | System reset (full database wipe, main admin only)
 * 213 POST /api/v1/admin/system/reset/preview — counts + confirmation token (300s)
 * 214 POST /api/v1/admin/system/reset — queue the reset (202)
 * 215 GET  /api/v1/admin/system/reset/status — idle/queued/done/failed/expired
 */
import { getApiBaseUrl, fetchWithAuth, parseApiResponse } from './authApi';

export const RESET_CONFIRMATION_PHRASE = 'RESET_YAR_DATABASE';

export interface ResetPreview {
  counts: Record<string, number>;
  protected_counts: Record<string, number>;
  confirmation_phrase: string;
  confirmation_token: string;
  [key: string]: unknown;
}

export interface ResetStatus {
  state: 'idle' | 'queued' | 'done' | 'failed' | 'expired' | string;
  report?: unknown;
  [key: string]: unknown;
}

async function call<T>(path: string, init: RequestInit): Promise<T> {
  const res = await fetchWithAuth(`${getApiBaseUrl()}${path}`, {
    ...init,
    headers: { 'Content-Type': 'application/json', ...(init.headers || {}) },
  });
  const body = await parseApiResponse(res);
  return (body?.data ?? body) as T;
}

export const systemResetApi = {
  preview(): Promise<ResetPreview> {
    return call('/api/v1/admin/system/reset/preview', { method: 'POST', body: JSON.stringify({ scope: 'full' }) });
  },
  execute(confirmationToken: string, adminPassword: string): Promise<unknown> {
    return call('/api/v1/admin/system/reset', {
      method: 'POST',
      body: JSON.stringify({
        scope: 'full',
        confirmation: RESET_CONFIRMATION_PHRASE,
        confirmation_token: confirmationToken,
        admin_password: adminPassword,
      }),
    });
  },
  status(): Promise<ResetStatus> {
    return call('/api/v1/admin/system/reset/status', { method: 'GET' });
  },
};
