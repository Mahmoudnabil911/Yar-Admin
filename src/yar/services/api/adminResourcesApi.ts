/**
 * YAR admin resources that previously had no dashboard page.
 * Endpoints (OpenAPI collection numbering):
 * - GET/POST/PATCH /api/v1/admin/airports              (API 087-089)
 * - GET/POST/PATCH /api/v1/admin/payment-instructions  (API 059-061)
 * - GET/POST/PATCH /api/v1/admin/promotions            (API 196-198)
 * - GET/POST/PATCH /api/v1/admin/coupons               (API 193-195)
 * - GET            /api/v1/admin/coupons/{id}/usage    (API 212)
 * - GET/POST/PATCH /api/v1/admin/room-seasons          (API 184-186)
 * - GET/POST/PATCH /api/v1/admin/room-availability     (API 187-189)
 * - GET/PATCH      /api/v1/admin/app-versions          (API 200-201)
 * - GET/POST/PATCH /api/v1/admin/content               (API 108-110, legacy website pages)
 *
 * API 084-086 (/admin/pricing-rules) is intentionally NOT wired here: it is a
 * strict subset of commercial-rules (API 190-192, kind=markup) which the
 * pricing page already manages with name/dates/priority/supplier on top.
 * A second page would create two competing markup sources with no documented
 * precedence between them.
 */

import { getApiBaseUrl, fetchWithAuth, parseApiResponse } from './authApi';
import { normalizeRichTextFields } from '../../lib/richText';

export type AdminResourceKey =
  | 'airports'
  | 'payment-instructions'
  | 'promotions'
  | 'coupons'
  | 'room-seasons'
  | 'room-availability'
  | 'content';

export interface AdminResourceItem {
  id: number;
  active?: boolean;
  published?: boolean;
  [key: string]: unknown;
}

export interface AdminResourceList {
  items: AdminResourceItem[];
  total?: number;
  limit?: number;
  offset?: number;
}

export interface CouponUsageItem {
  booking_id?: number;
  reference?: string | false;
  customer_id?: number | false;
  state?: string | false;
  discount_iqd?: number;
  [key: string]: unknown;
}

export interface CouponUsage {
  coupon_id?: number;
  used?: number;
  usage_limit?: number | false;
  items: CouponUsageItem[];
  limit?: number;
  offset?: number;
}

export type AppPlatform = 'android' | 'ios';

export interface AppVersionPolicy {
  id?: number;
  platform: AppPlatform;
  latest_version?: string | false;
  minimum_version?: string | false;
  store_url?: string | false;
  message_ar?: string | false;
  message_en?: string | false;
  active?: boolean;
  revision?: number;
  [key: string]: unknown;
}

export interface AppVersionPolicyPayload {
  latest_version?: string;
  minimum_version?: string;
  store_url?: string;
  message_ar?: string;
  message_en?: string;
  active?: boolean;
  /** Current revision; 0 creates the policy (API 201). */
  revision: number;
}

// Resources whose GET documents limit/offset pagination in the collection.
// airports and payment-instructions document no parameters and return the
// latest 100 records, so no query string is invented for them.
const PAGINATED: ReadonlySet<AdminResourceKey> = new Set([
  'promotions',
  'coupons',
  'room-seasons',
  'room-availability',
]);

export function isPaginatedResource(resource: AdminResourceKey): boolean {
  return PAGINATED.has(resource);
}

async function request<T>(url: string, init: RequestInit, fallbackMsg: string): Promise<T> {
  const res = await fetchWithAuth(url, init);
  return normalizeRichTextFields(await parseApiResponse<T>(res, fallbackMsg));
}

export const adminResourcesApi = {
  async list(
    resource: AdminResourceKey,
    limit = 100,
    offset = 0
  ): Promise<AdminResourceList> {
    const base = `${getApiBaseUrl()}/api/v1/admin/${resource}`;
    const url = PAGINATED.has(resource)
      ? `${base}?limit=${Math.min(100, Math.max(1, limit))}&offset=${Math.max(0, offset)}`
      : base;
    const data = await request<Partial<AdminResourceList>>(
      url,
      { method: 'GET' },
      'تعذر جلب البيانات من الخادم.'
    );
    return {
      items: Array.isArray(data?.items) ? data.items : [],
      total: typeof data?.total === 'number' ? data.total : undefined,
      limit: typeof data?.limit === 'number' ? data.limit : undefined,
      offset: typeof data?.offset === 'number' ? data.offset : undefined,
    };
  },

  async create(
    resource: AdminResourceKey,
    payload: Record<string, unknown>
  ): Promise<{ id: number }> {
    return request<{ id: number }>(
      `${getApiBaseUrl()}/api/v1/admin/${resource}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(normalizeRichTextFields(payload)),
      },
      'تعذر إنشاء السجل على الخادم.'
    );
  },

  async update(
    resource: AdminResourceKey,
    recordId: number | string,
    payload: Record<string, unknown>
  ): Promise<{ id: number }> {
    return request<{ id: number }>(
      `${getApiBaseUrl()}/api/v1/admin/${resource}/${encodeURIComponent(recordId)}`,
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(normalizeRichTextFields(payload)),
      },
      'تعذر تعديل السجل على الخادم.'
    );
  },

  /** API 212 | Coupon redemption history. */
  async couponUsage(couponId: number | string, limit = 100, offset = 0): Promise<CouponUsage> {
    const data = await request<Partial<CouponUsage>>(
      `${getApiBaseUrl()}/api/v1/admin/coupons/${encodeURIComponent(couponId)}/usage` +
        `?limit=${Math.min(100, Math.max(1, limit))}&offset=${Math.max(0, offset)}`,
      { method: 'GET' },
      'تعذر جلب سجل استخدام الكوبون من الخادم.'
    );
    return { ...data, items: Array.isArray(data?.items) ? data.items : [] };
  },

  /** API 200 | List app update policies (including inactive ones). */
  async listAppVersions(): Promise<AppVersionPolicy[]> {
    const data = await request<{ items?: AppVersionPolicy[] }>(
      `${getApiBaseUrl()}/api/v1/admin/app-versions`,
      { method: 'GET' },
      'تعذر جلب سياسات تحديث التطبيق من الخادم.'
    );
    return Array.isArray(data?.items) ? data.items : [];
  },

  /** API 201 | Create (revision 0) or change a platform policy. */
  async updateAppVersion(
    platform: AppPlatform,
    payload: AppVersionPolicyPayload
  ): Promise<AppVersionPolicy> {
    return request<AppVersionPolicy>(
      `${getApiBaseUrl()}/api/v1/admin/app-versions/${encodeURIComponent(platform)}`,
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(normalizeRichTextFields(payload)),
      },
      'تعذر حفظ سياسة تحديث التطبيق على الخادم.'
    );
  },
};
