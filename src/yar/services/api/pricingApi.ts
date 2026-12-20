/**
 * YAR Odoo 18 Admin Pricing & Commercial Rules API client
 * Endpoints:
 * - GET   /api/v1/admin/commercial-rules              (API 190 | عرض قواعد التسعير التجارية)
 * - POST  /api/v1/admin/commercial-rules              (API 191 | إنشاء قواعد التسعير التجارية)
 * - PATCH /api/v1/admin/commercial-rules/{record_id}  (API 192 | تعديل قواعد التسعير التجارية)
 * - POST  /api/v1/admin/pricing-preview               (API 116 | معاينة هامش وتسعير خدمة)
 */

import { getApiBaseUrl, fetchWithAuth, ApiAuthError, parseApiResponse } from './authApi';

export interface CommercialRuleItem {
  id: number;
  name: string;
  kind: 'markup' | 'discount';
  service_type?: 'all' | 'hotel' | 'car' | 'package' | 'tour' | 'transfer' | 'flight' | string;
  supplier_id?: number | null | false;
  date_from?: string | false;
  date_to?: string | false;
  percent?: number;
  fixed_iqd?: number;
  priority?: number;
  active?: boolean;
  [key: string]: unknown;
}

export interface CreateCommercialRulePayload {
  name: string;
  kind: 'markup' | 'discount';
  service_type?: 'all' | 'hotel' | 'car' | 'package' | 'tour' | 'transfer' | 'flight' | string;
  supplier_id?: number | null;
  date_from: string;
  date_to: string;
  percent?: number;
  fixed_iqd?: number;
  priority?: number;
  active?: boolean;
}

export interface PricingPreviewPayload {
  service_type: 'hotel' | 'flight' | 'package' | 'car' | 'transfer' | 'tour' | string;
  selling_base_usd: number;
  supplier_id?: number;
  coupon_code?: string;
}

// API 191/192 schema fields only (additionalProperties: false).
function sanitizeRulePayload(
  payload: Partial<CreateCommercialRulePayload>,
): Record<string, unknown> {
  const body: Record<string, unknown> = {};
  for (const key of [
    'name', 'kind', 'service_type', 'supplier_id', 'date_from', 'date_to',
    'percent', 'fixed_iqd', 'priority', 'active',
  ] as const) {
    if (payload[key] !== undefined) body[key] = payload[key];
  }
  return body;
}

async function parseEnvelope<T>(res: Response, fallbackMsg: string): Promise<T> {
  return parseApiResponse<T>(res, fallbackMsg);
}

export const pricingApi = {
  /**
   * API 190 | List commercial-rules | عرض قواعد التسعير التجارية
   * GET /api/v1/admin/commercial-rules?limit=100&offset=0
   */
  async listCommercialRules(limit = 100, offset = 0): Promise<{ items: CommercialRuleItem[] }> {
    const safeLimit = Math.min(100, Math.max(1, limit));
    const res = await fetchWithAuth(
      `${getApiBaseUrl()}/api/v1/admin/commercial-rules?limit=${safeLimit}&offset=${offset}`,
      { method: 'GET' }
    );
    const data = await parseEnvelope<{ items?: CommercialRuleItem[] }>(
      res,
      'تعذر جلب قواعد الأسعار والخصومات من الخادم.'
    );
    return { items: Array.isArray(data?.items) ? data.items : [] };
  },

  /**
   * API 191 | Create commercial-rules | إنشاء قواعد التسعير التجارية
   * POST /api/v1/admin/commercial-rules
   */
  async createCommercialRule(payload: CreateCommercialRulePayload): Promise<CommercialRuleItem> {
    const res = await fetchWithAuth(`${getApiBaseUrl()}/api/v1/admin/commercial-rules`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(sanitizeRulePayload(payload)),
    });
    const data = await parseEnvelope<{ id?: number } | number>(
      res,
      'تعذر إنشاء قاعدة التسعير على الخادم.'
    );
    const id = typeof data === 'object' && data !== null && 'id' in data ? Number(data.id) : Number(data);
    return { ...payload, id };
  },

  /**
   * API 192 | Update or archive commercial-rules | تعديل قواعد التسعير التجارية
   * PATCH /api/v1/admin/commercial-rules/{record_id}
   */
  async updateCommercialRule(
    recordId: number | string,
    payload: Partial<CreateCommercialRulePayload>
  ): Promise<{ id: number }> {
    const res = await fetchWithAuth(
      `${getApiBaseUrl()}/api/v1/admin/commercial-rules/${encodeURIComponent(recordId)}`,
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(sanitizeRulePayload(payload)),
      }
    );
    return parseEnvelope<{ id: number }>(res, 'تعذر تعديل قاعدة التسعير على الخادم.');
  },

  /**
   * API 116 | Preview service markup and IQD price | معاينة هامش وتسعير خدمة
   * POST /api/v1/admin/pricing-preview
   */
  async previewPrice(payload: PricingPreviewPayload): Promise<Record<string, unknown>> {
    const body: Record<string, unknown> = {
      service_type: payload.service_type,
      selling_base_usd: payload.selling_base_usd,
    };
    if (payload.supplier_id != null) body.supplier_id = payload.supplier_id;
    if (payload.coupon_code) body.coupon_code = payload.coupon_code;
    const res = await fetchWithAuth(`${getApiBaseUrl()}/api/v1/admin/pricing-preview`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    return parseEnvelope<Record<string, unknown>>(res, 'تعذر معاينة السعر من الخادم.');
  },
};

