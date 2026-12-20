/**
 * YAR Odoo 18 Admin App Content (CMS) & Media API client
 * Endpoints:
 * - GET   /api/v1/admin/app-content                       (API 095)
 * - POST  /api/v1/admin/app-content                       (API 096)
 * - GET   /api/v1/admin/app-content/{record_id}           (API 097)
 * - POST  /api/v1/admin/app-content/{record_id}/archive   (API 098)
 * - POST  /api/v1/admin/app-content/{record_id}/broadcast (API 099)
 * - POST  /api/v1/admin/app-content/{record_id}/discard   (API 100)
 * - PATCH /api/v1/admin/app-content/{record_id}/draft     (API 101)
 * - PATCH /api/v1/admin/app-content/{record_id}/order     (API 102)
 * - POST  /api/v1/admin/app-content/{record_id}/publish   (API 103)
 * - POST  /api/v1/admin/app-content/{record_id}/restore   (API 104)
 * - POST  /api/v1/admin/media                             (API 105)
 * - POST  /api/v1/admin/media/{media_id}/publish          (API 106)
 * - GET   /api/v1/admin/media                             (API 159)
 */

import { getApiBaseUrl, fetchWithAuth, ApiAuthError, parseApiResponse, withAcceptLanguage } from './authApi';
import { normalizeRichTextFields } from '../../lib/richText';

export type CmsKind =
  | 'home'
  | 'banners'
  | 'destinations'
  | 'notifications'
  | 'faqs'
  | 'support'
  | 'page';

export interface CmsItem {
  id: number;
  key?: string;
  kind: CmsKind | string;
  language?: 'ar' | 'en';
  order: number;
  archived?: boolean;
  revision: number;
  state?: 'draft' | 'changes' | 'published' | 'scheduled' | 'expired' | 'archived';
  published?: Record<string, any> | null;
  draft?: Record<string, any> | null;
  published_at?: string | null;
  [key: string]: unknown;
}

export interface AppContentItem {
  id: number;
  key?: string;
  kind: string;
  order?: number;
  language?: 'ar' | 'en';
  payload?: Record<string, unknown>;
  [key: string]: unknown;
}

export interface MediaItem {
  id: number;
  name?: string;
  url?: string;
  public?: boolean;
  mime_type?: string;
  [key: string]: unknown;
}

const ALLOWED_FIELDS: Record<string, string[]> = {
  home: ['title', 'tagline'],
  banners: ['title', 'body', 'image', 'imageAlt', 'buttonLabel', 'target', 'packageId', 'nights', 'startDate', 'endDate'],
  destinations: ['city', 'title', 'body', 'image', 'imageAlt'],
  notifications: ['title', 'body', 'category', 'audience', 'target', 'startDate', 'endDate'],
  faqs: ['category', 'question', 'answer'],
  support: ['title', 'body', 'whatsapp', 'phone', 'buttonLabel', 'message', 'hours'],
  page: ['slug', 'title', 'excerpt', 'body_html', 'body_sections', 'metadata', 'startDate', 'endDate'],
};

/**
 * Strip any unknown keys so every CmsPayload_* schema (additionalProperties: false) passes cleanly.
 * Empty strings are omitted entirely: several fields are enums (category/audience/target/nights)
 * or `format: "date"`, and sending `""` for them is outside the schema and fails with 400.
 * Visible select defaults are written into form state by ContentEditorDrawer, so a field the
 * editor sees as chosen is sent explicitly instead of relying on this omission.
 */
export function sanitizeCmsPayload(kind: string, raw: Record<string, any> = {}): Record<string, any> {
  const allowed = ALLOWED_FIELDS[kind] || [];
  const out: Record<string, any> = {};
  for (const k of allowed) {
    const val = raw[k];
    if (val === undefined || val === null) continue;
    if (typeof val === 'string' && val.trim() === '') continue;
    out[k] = val;
  }
  return out;
}

async function parseEnvelope<T>(res: Response, fallbackMsg: string): Promise<T> {
  return normalizeRichTextFields(await parseApiResponse<T>(res, fallbackMsg));
}

const jsonInit = (method: string, body: unknown): RequestInit => ({
  method,
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(normalizeRichTextFields(body)),
});

export const appContentApi = {
  /** API 095 | GET /api/v1/admin/app-content */
  async listContent(kind?: CmsKind, lang: 'ar' | 'en' = 'ar'): Promise<{ items: CmsItem[] }> {
    const params = new URLSearchParams();
    if (kind) params.set('kind', kind);
    if (lang) params.set('lang', lang);
    const qs = params.toString() ? `?${params.toString()}` : '';
    const res = await fetchWithAuth(`${getApiBaseUrl()}/api/v1/admin/app-content${qs}`, {
      method: 'GET',
    });
    const data = await parseEnvelope<{ items?: CmsItem[] }>(res, 'تعذر جلب محتوى التطبيق من الخادم.');
    return { items: Array.isArray(data?.items) ? data.items : [] };
  },

  /** API 096 | POST /api/v1/admin/app-content */
  async createDraft(payload: {
    kind: CmsKind | string;
    key?: string;
    language?: 'ar' | 'en';
    order?: number;
    payload: Record<string, any>;
  }): Promise<CmsItem> {
    const body: Record<string, unknown> = {
      kind: payload.kind,
      language: payload.language || 'ar',
      payload: sanitizeCmsPayload(payload.kind, payload.payload),
    };
    if (payload.key) body.key = payload.key;
    if (payload.order != null) body.order = Number(payload.order);
    const res = await fetchWithAuth(
      `${getApiBaseUrl()}/api/v1/admin/app-content`,
      jsonInit('POST', body)
    );
    return parseEnvelope<CmsItem>(res, 'تعذر إنشاء مسودة المحتوى على الخادم.');
  },

  /** API 097 | GET /api/v1/admin/app-content/{record_id} */
  async getContent(recordId: number | string): Promise<CmsItem> {
    const res = await fetchWithAuth(
      `${getApiBaseUrl()}/api/v1/admin/app-content/${encodeURIComponent(recordId)}`,
      { method: 'GET' }
    );
    return parseEnvelope<CmsItem>(res, 'تعذر جلب تفاصيل المحتوى.');
  },

  /** API 101 | PATCH /api/v1/admin/app-content/{record_id}/draft */
  async updateDraft(
    recordId: number | string,
    kind: string,
    revision: number,
    payload: Record<string, any>
  ): Promise<CmsItem> {
    const res = await fetchWithAuth(
      `${getApiBaseUrl()}/api/v1/admin/app-content/${encodeURIComponent(recordId)}/draft`,
      jsonInit('PATCH', {
        revision: Number(revision),
        payload: sanitizeCmsPayload(kind, payload),
      })
    );
    return parseEnvelope<CmsItem>(res, 'تعذر حفظ مسودة المحتوى على الخادم.');
  },

  /** API 103 | POST /api/v1/admin/app-content/{record_id}/publish */
  async publish(recordId: number | string, revision: number): Promise<CmsItem> {
    const res = await fetchWithAuth(
      `${getApiBaseUrl()}/api/v1/admin/app-content/${encodeURIComponent(recordId)}/publish`,
      jsonInit('POST', { revision: Number(revision) })
    );
    return parseEnvelope<CmsItem>(res, 'تعذر نشر المحتوى على الخادم.');
  },

  /** API 098 | POST /api/v1/admin/app-content/{record_id}/archive */
  async archive(recordId: number | string, revision: number): Promise<CmsItem> {
    const res = await fetchWithAuth(
      `${getApiBaseUrl()}/api/v1/admin/app-content/${encodeURIComponent(recordId)}/archive`,
      jsonInit('POST', { revision: Number(revision) })
    );
    return parseEnvelope<CmsItem>(res, 'تعذر أرشفة المحتوى على الخادم.');
  },

  /** API 104 | POST /api/v1/admin/app-content/{record_id}/restore */
  async restore(recordId: number | string, revision: number): Promise<CmsItem> {
    const res = await fetchWithAuth(
      `${getApiBaseUrl()}/api/v1/admin/app-content/${encodeURIComponent(recordId)}/restore`,
      jsonInit('POST', { revision: Number(revision) })
    );
    return parseEnvelope<CmsItem>(res, 'تعذر استعادة المحتوى على الخادم.');
  },

  /** API 100 | POST /api/v1/admin/app-content/{record_id}/discard */
  async discardDraft(recordId: number | string, revision: number): Promise<CmsItem> {
    const res = await fetchWithAuth(
      `${getApiBaseUrl()}/api/v1/admin/app-content/${encodeURIComponent(recordId)}/discard`,
      jsonInit('POST', { revision: Number(revision) })
    );
    return parseEnvelope<CmsItem>(res, 'تعذر تجاهل المسودة على الخادم.');
  },

  /** API 102 | PATCH /api/v1/admin/app-content/{record_id}/order */
  async reorder(recordId: number | string, revision: number, order: number): Promise<CmsItem> {
    const res = await fetchWithAuth(
      `${getApiBaseUrl()}/api/v1/admin/app-content/${encodeURIComponent(recordId)}/order`,
      jsonInit('PATCH', { revision: Number(revision), order: Number(order) })
    );
    return parseEnvelope<CmsItem>(res, 'تعذر تحديث ترتيب المحتوى على الخادم.');
  },

  /** API 099 | POST /api/v1/admin/app-content/{record_id}/broadcast */
  async broadcast(recordId: number | string): Promise<Record<string, unknown>> {
    const res = await fetchWithAuth(
      `${getApiBaseUrl()}/api/v1/admin/app-content/${encodeURIComponent(recordId)}/broadcast`,
      jsonInit('POST', {})
    );
    return parseEnvelope<Record<string, unknown>>(res, 'تعذر إرسال الإشعار العام.');
  },

  /** API 159 | GET /api/v1/admin/media */
  async listMedia(): Promise<{ items: MediaItem[] }> {
    const res = await fetchWithAuth(`${getApiBaseUrl()}/api/v1/admin/media`, { method: 'GET' });
    const data = await parseEnvelope<{ items?: MediaItem[] }>(res, 'تعذر جلب مكتبة الوسائط.');
    return { items: Array.isArray(data?.items) ? data.items : [] };
  },

  /** API 105 | POST /api/v1/admin/media (multipart FormData) */
  async uploadMedia(file: File | Blob, name?: string): Promise<MediaItem> {
    const fd = new FormData();
    fd.append('file', file);
    if (name) fd.append('name', name);
    const res = await fetchWithAuth(`${getApiBaseUrl()}/api/v1/admin/media`, {
      method: 'POST',
      body: fd,
    });
    return parseEnvelope<MediaItem>(res, 'تعذر رفع الملف إلى الخادم.');
  },

  /** API 020 | GET /api/v1/app/content/{kind} (Public) */
  async getPublicContentSection(
    kind: 'home' | 'banners' | 'destinations' | 'notifications' | 'faqs' | 'support' | 'page',
    lang: 'ar' | 'en' = 'ar'
  ): Promise<{ items: AppContentItem[] }> {
    const qs = new URLSearchParams({ lang });
    const res = await fetch(
      `${getApiBaseUrl()}/api/v1/app/content/${encodeURIComponent(kind)}?${qs.toString()}`,
      { method: 'GET', headers: withAcceptLanguage() }
    );
    const data = await parseEnvelope<{ items?: AppContentItem[] }>(
      res,
      'تعذر جلب المحتوى المنشور من الخادم.'
    );
    return { items: Array.isArray(data?.items) ? data.items : [] };
  },

  /** API 106 | POST /api/v1/admin/media/{media_id}/publish */
  async publishMedia(mediaId: number | string, isPublic = true): Promise<Record<string, unknown>> {
    const res = await fetchWithAuth(
      `${getApiBaseUrl()}/api/v1/admin/media/${encodeURIComponent(mediaId)}/publish`,
      jsonInit('POST', { public: Boolean(isPublic) })
    );
    return parseEnvelope<Record<string, unknown>>(res, 'تعذر تحديث حالة نشر الصورة.');
  },
};

