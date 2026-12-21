/**
 * YAR Odoo 18 Admin Users & Audit API client
 * Endpoints:
 * - GET   /api/v1/admin/users                (API 092 | عرض حسابات النظام)
 * - POST  /api/v1/admin/users                (API 093 | إنشاء موظف أو مدير عبر OTP)
 * - PATCH /api/v1/admin/users/{user_id}      (API 094 | تعديل بيانات المستخدم)
 * - GET   /api/v1/admin/account-audit/{id}   (API 207 | سجل تدقيق الحساب)
 * - GET   /api/v1/admin/otp/status           (API 091 | حالة إعداد واتساب/OTP)
 */

import { getApiBaseUrl, fetchWithAuth, ApiAuthError, parseApiResponse } from './authApi';
// @ts-expect-error -- plain JS module from the YAR app
import { normalizePhoneAuto } from '../../accounts/phone.js';

export interface BackendAdminUser {
  id: number;
  name: string;
  email?: string | false;
  phone?: string | false;
  role?: 'admin' | 'booking_employee' | 'customer' | string;
  active?: boolean;
  verified?: boolean;
  last_login?: string | null;
  created_at?: string | null;
  created_by?: string | null;
  [key: string]: unknown;
}

export interface CreateStaffUserPayload {
  role: 'admin' | 'booking_employee';
  name: string;
  phone: string;
  password: string;
  email?: string;
}

export interface UpdateStaffUserPayload {
  name?: string;
  active?: boolean;
  role?: string;
}

export interface AccountAuditItem {
  id?: number | string;
  action?: string;
  event?: string;
  description?: string;
  created_at?: string;
  at?: string;
  actor?: string;
  [key: string]: unknown;
}

async function parseEnvelope<T>(res: Response, fallbackMsg: string): Promise<T> {
  return parseApiResponse<T>(res, fallbackMsg);
}

export interface OtpStatusData {
  provider?: string;
  configured?: boolean;
  otp_valid_seconds?: number;
  resend_cooldown_seconds?: number;
  max_verify_attempts?: number;
  challenges?: Array<Record<string, unknown>>;
  [key: string]: unknown;
}

export const usersAdminApi = {
  /** API 091 | GET /api/v1/admin/otp/status */
  async getOtpStatus(): Promise<OtpStatusData> {
    const res = await fetchWithAuth(`${getApiBaseUrl()}/api/v1/admin/otp/status`, {
      method: 'GET',
    });
    return parseEnvelope<OtpStatusData>(res, 'تعذر جلب حالة إعداد واتساب وOTP من الخادم.');
  },
  /** API 092 | GET /api/v1/admin/users */
  async listUsers(): Promise<{ items: BackendAdminUser[] }> {
    const res = await fetchWithAuth(`${getApiBaseUrl()}/api/v1/admin/users`, {
      method: 'GET',
    });
    const data = await parseEnvelope<{ items?: BackendAdminUser[] }>(
      res,
      'تعذر جلب قائمة الموظفين والمستخدمين من الخادم.'
    );
    return { items: Array.isArray(data?.items) ? data.items : [] };
  },

  /** API 093 | POST /api/v1/admin/users */
  async createUser(payload: CreateStaffUserPayload): Promise<{ id: number; verification_required?: boolean }> {
    const body: Record<string, unknown> = {
      role: payload.role,
      name: String(payload.name || '').trim(),
      // Same E.164 normalization as OTP request (API 005): local 01.../07...
      // input is stored/sent as +201.../+9647... with the code exactly once.
      phone: normalizePhoneAuto(payload.phone),
      password: payload.password,
    };
    const email = String(payload.email || '').trim();
    if (email) body.email = email;

    const res = await fetchWithAuth(`${getApiBaseUrl()}/api/v1/admin/users`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    return parseEnvelope<{ id: number; verification_required?: boolean }>(
      res,
      'تعذر إنشاء حساب الموظف على الخادم.'
    );
  },

  /** API 094 | PATCH /api/v1/admin/users/{user_id} */
  async updateUser(
    userId: number | string,
    payload: UpdateStaffUserPayload
  ): Promise<{ id: number; active?: boolean; role?: unknown }> {
    const body: Record<string, unknown> = {};
    if (payload.name !== undefined) body.name = String(payload.name).trim();
    if (payload.active !== undefined) body.active = Boolean(payload.active);
    if (payload.role === 'admin' || payload.role === 'booking_employee') {
      body.role = payload.role;
    }

    const res = await fetchWithAuth(
      `${getApiBaseUrl()}/api/v1/admin/users/${encodeURIComponent(userId)}`,
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      }
    );
    return parseEnvelope<{ id: number; active?: boolean; role?: unknown }>(
      res,
      'تعذر تعديل بيانات المستخدم على الخادم.'
    );
  },

  /** API 207 | GET /api/v1/admin/account-audit/{user_id} */
  async getAccountAudit(
    userId: number | string
  ): Promise<{ items: AccountAuditItem[]; total: number; last_login?: string | null }> {
    const res = await fetchWithAuth(
      `${getApiBaseUrl()}/api/v1/admin/account-audit/${encodeURIComponent(userId)}`,
      { method: 'GET' }
    );
    const data = await parseEnvelope<{
      items?: AccountAuditItem[];
      total?: number;
      last_login?: string | null;
    }>(res, 'تعذر جلب سجل تدقيق الحساب من الخادم.');
    return {
      items: Array.isArray(data?.items) ? data.items : [],
      total: Number(data?.total || 0),
      last_login: data?.last_login ?? null,
    };
  },
};

