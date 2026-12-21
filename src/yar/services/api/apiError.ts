export type ApiLang = 'ar' | 'en';

export class ApiAuthError extends Error {
  readonly code: string;
  readonly ar: string;
  readonly en: string;
  readonly status: number;
  readonly fieldErrors?: Record<string, string>;

  constructor(
    ar: string,
    en: string,
    code = 'api_error',
    status = 400,
    fieldErrors?: Record<string, string>
  ) {
    super(en || ar);
    this.name = 'ApiAuthError';
    this.code = code;
    this.ar = ar;
    this.en = en;
    this.status = status;
    if (fieldErrors && Object.keys(fieldErrors).length > 0) {
      this.fieldErrors = fieldErrors;
    }
  }
}

function isSensitiveOrHtml(text: string): boolean {
  const lower = text.toLowerCase();
  return (
    lower.includes('<!doctype') ||
    lower.includes('<html') ||
    lower.includes('traceback (most recent call last)') ||
    lower.includes('sqlalchemy.') ||
    lower.includes('psycopg2.') ||
    lower.includes('odoo.exceptions') ||
    /\bat\s+[\w.$]+\s*\([^)]*:\d+:\d+\)/.test(text)
  );
}

function pickLocalized(val: unknown): { ar?: string; en?: string } {
  if (!val) return {};
  if (typeof val === 'string') {
    const trimmed = val.trim();
    if (!trimmed || isSensitiveOrHtml(trimmed)) return {};
    return { ar: trimmed, en: trimmed };
  }
  if (typeof val === 'object' && !Array.isArray(val)) {
    const obj = val as Record<string, unknown>;
    const ar = typeof obj.ar === 'string' && obj.ar.trim() && !isSensitiveOrHtml(obj.ar) ? obj.ar.trim() : undefined;
    const en = typeof obj.en === 'string' && obj.en.trim() && !isSensitiveOrHtml(obj.en) ? obj.en.trim() : undefined;
    if (ar || en) return { ar, en };
    if (typeof obj.message === 'string' || (obj.message && typeof obj.message === 'object')) {
      return pickLocalized(obj.message);
    }
  }
  return {};
}

function extractFieldErrors(errorsVal: unknown): {
  fieldErrors: Record<string, string>;
  summaryAr: string[];
  summaryEn: string[];
} {
  const fieldErrors: Record<string, string> = {};
  const summaryAr: string[] = [];
  const summaryEn: string[] = [];

  if (!errorsVal) return { fieldErrors, summaryAr, summaryEn };

  if (Array.isArray(errorsVal)) {
    for (const item of errorsVal) {
      if (typeof item === 'string' && item.trim() && !isSensitiveOrHtml(item)) {
        summaryAr.push(item.trim());
        summaryEn.push(item.trim());
      } else if (item && typeof item === 'object') {
        const rec = item as Record<string, unknown>;
        const field =
          typeof rec.field === 'string'
            ? rec.field
            : Array.isArray(rec.loc)
              ? String(rec.loc[rec.loc.length - 1] ?? '')
              : '';
        const msg = pickLocalized(rec.message ?? rec.msg ?? rec.detail ?? rec.error);
        const textAr = msg.ar || msg.en || '';
        const textEn = msg.en || msg.ar || '';
        if (field && (textAr || textEn)) {
          fieldErrors[field] = textAr || textEn;
        }
        if (textAr) summaryAr.push(field ? `${field}: ${textAr}` : textAr);
        if (textEn) summaryEn.push(field ? `${field}: ${textEn}` : textEn);
      }
    }
    return { fieldErrors, summaryAr, summaryEn };
  }

  if (typeof errorsVal === 'object') {
    for (const [field, raw] of Object.entries(errorsVal as Record<string, unknown>)) {
      if (Array.isArray(raw)) {
        const first = raw.map((x) => pickLocalized(x)).find((m) => m.ar || m.en);
        if (first) {
          const val = first.ar || first.en || '';
          fieldErrors[field] = val;
          summaryAr.push(first.ar || val);
          summaryEn.push(first.en || val);
        }
      } else {
        const loc = pickLocalized(raw);
        if (loc.ar || loc.en) {
          fieldErrors[field] = loc.ar || loc.en || '';
          if (loc.ar) summaryAr.push(loc.ar);
          if (loc.en) summaryEn.push(loc.en);
        }
      }
    }
  }

  return { fieldErrors, summaryAr, summaryEn };
}

export function extractApiError(
  payload: unknown,
  status: number,
  fallbackAr: string,
  fallbackEn?: string
): ApiAuthError {
  const rec = payload && typeof payload === 'object' ? (payload as Record<string, unknown>) : {};
  const dataRec = rec.data && typeof rec.data === 'object' ? (rec.data as Record<string, unknown>) : {};
  const errRec = rec.error && typeof rec.error === 'object' ? (rec.error as Record<string, unknown>) : {};

  const code =
    (typeof errRec.code === 'string' && errRec.code) ||
    (typeof dataRec.code === 'string' && dataRec.code) ||
    `http_${status}`;

  // Collect field/validation errors from any nested structure
  const rawErrors = rec.errors ?? dataRec.errors ?? errRec.errors ?? (Array.isArray(rec.detail) ? rec.detail : undefined);
  const { fieldErrors, summaryAr, summaryEn } = extractFieldErrors(rawErrors);
  // Booking-style errors carry error.field + error.reason; surface them so
  // a generic 400 still tells the user which field the server rejected.
  if (typeof errRec.field === 'string' && errRec.field && !fieldErrors[errRec.field]) {
    fieldErrors[errRec.field] = typeof errRec.reason === 'string' && errRec.reason ? errRec.reason : code;
  }

  // Priority order for backend message:
  // 1. envelope.message (bilingual object or string)
  // 2. envelope.data.message
  // 3. envelope.error.message or envelope.error (string)
  // 4. envelope.data.error
  // 5. envelope.detail (string)
  // 6. validation errors summary
  const candidates = [
    pickLocalized(rec.message),
    pickLocalized(dataRec.message),
    pickLocalized(rec.error),
    pickLocalized(dataRec.error),
    pickLocalized(rec.detail),
  ];

  let ar = '';
  let en = '';
  for (const c of candidates) {
    if (!ar && c.ar) ar = c.ar;
    if (!en && c.en) en = c.en;
  }

  if (!ar && summaryAr.length > 0) ar = summaryAr.join(' • ');
  if (!en && summaryEn.length > 0) en = summaryEn.join(' • ');

  // If only one language was returned by the backend, preserve it for both rather than replacing with a generic fallback
  if (ar && !en) en = ar;
  if (en && !ar) ar = en;

  if (!ar) ar = fallbackAr;
  if (!en) en = fallbackEn || fallbackAr;

  return new ApiAuthError(ar, en, code, status, fieldErrors);
}

export async function parseApiResponse<T>(
  res: Response,
  fallbackAr = 'تعذر إتمام الطلب.',
  fallbackEn?: string
): Promise<T> {
  const defaultEn = fallbackEn || fallbackAr;
  let rawText = '';
  let json: Record<string, unknown> | null = null;

  if (typeof res.text === 'function') {
    try {
      rawText = await res.text();
    } catch {
      if (res.status === 502 || res.status === 504) {
        throw new ApiAuthError(
          'الخادم غير متاح حالياً أو يواجه ضغطاً، يرجى المحاولة بعد دقيقة.',
          'Server is temporarily busy or unavailable; please retry in a minute.',
          'bad_gateway',
          res.status
        );
      }
      if (res.status === 503) {
        throw new ApiAuthError(
          'الخدمة مشغولة حالياً، يرجى الانتظار قليلاً والمحاولة مجدداً.',
          'Service temporarily busy, please try again in a moment.',
          'service_unavailable',
          res.status
        );
      }
      throw new ApiAuthError(
        'تعذر قراءة استجابة الخادم.',
        'Could not read server response.',
        'parse_error',
        res.status
      );
    }
  } else if (typeof res.json === 'function') {
    try {
      const parsed = await res.json();
      if (parsed && typeof parsed === 'object') {
        json = parsed as Record<string, unknown>;
      }
    } catch {
      if (res.status === 502 || res.status === 504) {
        throw new ApiAuthError(
          'الخادم غير متاح حالياً أو يواجه ضغطاً، يرجى المحاولة بعد دقيقة.',
          'Server is temporarily busy or unavailable; please retry in a minute.',
          'bad_gateway',
          res.status
        );
      }
      if (res.status === 503) {
        throw new ApiAuthError(
          'الخدمة مشغولة حالياً، يرجى الانتظار قليلاً والمحاولة مجدداً.',
          'Service temporarily busy, please try again in a moment.',
          'service_unavailable',
          res.status
        );
      }
      throw new ApiAuthError(
        'تعذر معالجة استجابة الخادم.',
        'Server response could not be parsed.',
        'parse_error',
        res.status
      );
    }
  }
  if (!json && rawText && rawText.trim()) {
    try {
      const parsed = JSON.parse(rawText);
      if (parsed && typeof parsed === 'object') {
        json = parsed as Record<string, unknown>;
      }
    } catch {
      // Plain-text response
      if (!res.ok) {
        if (res.status === 502 || res.status === 504) {
          throw new ApiAuthError(
            'الخادم غير متاح حالياً أو يواجه ضغطاً، يرجى المحاولة بعد دقيقة.',
            'Server is temporarily busy or unavailable; please retry in a minute.',
            'bad_gateway',
            res.status
          );
        }
        if (res.status === 503) {
          throw new ApiAuthError(
            'الخدمة مشغولة حالياً، يرجى الانتظار قليلاً والمحاولة مجدداً.',
            'Service temporarily busy, please try again in a moment.',
            'service_unavailable',
            res.status
          );
        }
        const trimmed = rawText.trim();
        if (trimmed && !isSensitiveOrHtml(trimmed)) {
          const safeText = trimmed.length > 300 ? `${trimmed.slice(0, 300)}...` : trimmed;
          throw new ApiAuthError(safeText, safeText, `http_${res.status}`, res.status);
        }
        throw new ApiAuthError(fallbackAr, defaultEn, `http_${res.status}`, res.status);
      }
    }
  }

  if (!json) {
    if (!res.ok) {
      if (res.status === 502 || res.status === 504) {
        throw new ApiAuthError(
          'الخادم غير متاح حالياً أو يواجه ضغطاً، يرجى المحاولة بعد دقيقة.',
          'Server is temporarily busy or unavailable; please retry in a minute.',
          'bad_gateway',
          res.status
        );
      }
      if (res.status === 503) {
        throw new ApiAuthError(
          'الخدمة مشغولة حالياً، يرجى الانتظار قليلاً والمحاولة مجدداً.',
          'Service temporarily busy, please try again in a moment.',
          'service_unavailable',
          res.status
        );
      }
      throw new ApiAuthError(fallbackAr, defaultEn, `http_${res.status}`, res.status);
    }
    return undefined as T;
  }

  const isFailed = !res.ok || json.success === false || Boolean(json.error);
  if (isFailed) {
    throw extractApiError(json, res.status, fallbackAr, defaultEn);
  }

  return ('data' in json ? json.data : json) as T;
}

export function normalizeFetchError(err: unknown): ApiAuthError {
  if (err instanceof ApiAuthError) return err;
  const name = err && typeof err === 'object' ? (err as { name?: string }).name : '';
  if (name === 'AbortError') {
    return new ApiAuthError(
      'انتهت مهلة الاتصال بالخادم، يرجى المحاولة مرة أخرى.',
      'Request timed out. Please try again.',
      'timeout',
      408
    );
  }
  return new ApiAuthError(
    'تعذر الاتصال بالشبكة، يرجى التحقق من اتصال الإنترنت والمحاولة مجدداً.',
    'Network error. Please check your connection and try again.',
    'network_error',
    0
  );
}

export function getApiErrorMessage(
  err: unknown,
  lang?: ApiLang,
  fallback?: string
): string {
  const activeLang: ApiLang =
    lang ||
    (typeof document !== 'undefined' && document.documentElement?.lang === 'en' ? 'en' : 'ar');
  if (!err) return fallback || '';
  if (typeof err === 'string') return err;
  const rec = err as { ar?: string; en?: string; message?: string };
  if (activeLang === 'ar') {
    if (rec.ar) return rec.ar;
    if (rec.message && !/^https?:\/\//i.test(rec.message)) return rec.message;
    if (rec.en) return rec.en;
  } else {
    if (rec.en) return rec.en;
    if (rec.message && !/^https?:\/\//i.test(rec.message)) return rec.message;
    if (rec.ar) return rec.ar;
  }
  return fallback || (activeLang === 'ar' ? 'تعذر إتمام الطلب.' : 'Request could not be completed.');
}
