/**
 * YAR Odoo 18 Auth API client (OpenAPI 3.0.1 - yar_core v18.0.2.3.0)
 * Base URL: https://yar-odoo.samaalrosha.com
 */
import { ApiAuthError, parseApiResponse, normalizeFetchError } from './apiError';
// @ts-expect-error -- plain JS module from the YAR app
import { currentLang } from '../../i18n/prefs.js';
// @ts-expect-error -- plain JS module from the YAR app
import { normalizePhoneAuto } from '../../accounts/phone.js';

/** Tell the backend which UI language is active (single-language replies
 *  are then shown as-is; see i18n/errorText.js). Caller headers win. */
export function withAcceptLanguage(headers: Record<string, string> = {}): Record<string, string> {
  if (headers['Accept-Language'] || headers['accept-language']) return headers;
  return { ...headers, 'Accept-Language': currentLang() };
}
export { ApiAuthError, parseApiResponse, normalizeFetchError, getApiErrorMessage } from './apiError';

export interface BilingualMessage {
  ar: string;
  en: string;
}

export interface ApiError {
  code: string;
}

export interface ApiEnvelope<T> {
  success: boolean;
  data: T | null;
  message: BilingualMessage;
  error: ApiError | null;
}

export interface YarUser {
  id: number | string;
  name: string;
  phone: string | false | null;
  role: 'admin' | 'booking_employee' | 'customer';
  verified: boolean;
  email?: string;
}

export interface AuthTokens {
  access_token: string;
  refresh_token: string;
  token_type: string;
  expires_in: number;
  user: YarUser;
}

export interface LoginPayload {
  login?: string;
  phone?: string;
  password?: string;
}

export interface OtpRequestPayload {
  phone: string;
}

export interface OtpVerifyPayload {
  phone: string;
  code: string;
}

export interface PasswordRequestPayload {
  phone: string;
}

export interface PasswordConfirmPayload {
  phone: string;
  code: string;
  new_password: string;
}

export interface RegisterPayload {
  name: string;
  phone: string;
  password: string;
  email?: string;
}

export interface GenericDataResponse {
  [key: string]: unknown;
}

export interface StoredAuthTokens extends AuthTokens {
  saved_at?: number;
  expires_at?: number;
}

export const TOKENS_KEY = 'YAR_AUTH_TOKENS_V1';

export function getStoredTokens(): StoredAuthTokens | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(TOKENS_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function setStoredTokens(tokens: AuthTokens): void {
  if (typeof window === 'undefined') return;
  const expiresIn = typeof tokens.expires_in === 'number' && tokens.expires_in > 0 ? tokens.expires_in : 900;
  const enriched: StoredAuthTokens = {
    ...tokens,
    saved_at: Date.now(),
    // Mark token expired 60 seconds earlier than 900s to proactively refresh before server rejects it
    expires_at: Date.now() + Math.max(60, expiresIn - 60) * 1000,
  };
  localStorage.setItem(TOKENS_KEY, JSON.stringify(enriched));
}

export function clearStoredTokens(): void {
  clearInFlightRequests();
  if (typeof window === 'undefined') return;
  cachedMeUser = null;
  lastMeTime = 0;
  mePromise = null;
  localStorage.removeItem(TOKENS_KEY);
}

export function getAccessToken(): string | null {
  return getStoredTokens()?.access_token || null;
}

export function getRefreshToken(): string | null {
  return getStoredTokens()?.refresh_token || null;
}

export function isAccessTokenExpired(): boolean {
  const stored = getStoredTokens();
  if (!stored || !stored.access_token) return true;
  if (stored.expires_at && Date.now() >= stored.expires_at) return true;
  return false;
}

export function isAuthenticated(): boolean {
  return Boolean(getAccessToken() || getRefreshToken());
}

let refreshPromise: Promise<AuthTokens> | null = null;

/**
 * Concurrency-safe singleton token refresh.
 * Because Odoo implements single-use rotating refresh tokens (replay revokes session),
 * all concurrent 401 requests MUST share the same in-flight refresh promise!
 */
export async function requestTokenRefresh(overrideRefreshToken?: string): Promise<AuthTokens> {
  if (refreshPromise) {
    return refreshPromise;
  }

  const refreshToken = overrideRefreshToken || getRefreshToken();
  if (!refreshToken) {
    clearStoredTokens();
    throw new ApiAuthError('جلسة التجديد منتهية أو غير صالحة.', 'Refresh token missing.', 'no_refresh_token', 401);
  }

  refreshPromise = (async () => {
    try {
      const baseUrl = getApiBaseUrl();
      const res = await fetch(`${baseUrl}/api/v1/auth/refresh`, {
        method: 'POST',
        headers: withAcceptLanguage({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({ refresh_token: refreshToken }),
      });

      const nextTokens = await handleResponse<AuthTokens>(res);
      setStoredTokens(nextTokens);
      return nextTokens;
    } catch (err) {
      clearStoredTokens();
      throw err;
    } finally {
      refreshPromise = null;
    }
  })();

  return refreshPromise;
}

// ---------------------------------------------------------------------------
// Backoff helper — exponential delay with jitter.
// attempt=0 → ~400ms, attempt=1 → ~800ms, attempt=2 → ~1600ms (capped 3s)
// ---------------------------------------------------------------------------
function _backoffDelay(attempt: number): number {
  const base = Math.min(400 * Math.pow(2, attempt), 3000);
  return base + Math.random() * 200;
}

/**
 * Universal authenticated fetch wrapper.
 * 1. Attaches Authorization: Bearer <token>.
 * 2. Proactively refreshes if token is expired or close to expiring (within 60s).
 * 3. Enforces an internal 10s timeout per attempt so requests never hang indefinitely in (pending).
 * 4. Intercepts 401 responses, executes single-flight token rotation, and replays once.
 * 5. Retries GET/HEAD requests up to 3× on 502/503/504 (gateway errors), 429, or network drops/timeouts.
 * 6. Deduplicates concurrent in-flight GET/HEAD requests so parallel component mounts or React StrictMode
 *    never trigger duplicate HTTP calls in the Network tab.
 */
const inFlightGets = new Map<string, Promise<Response>>();

export function clearInFlightRequests(): void {
  inFlightGets.clear();
}

export async function fetchWithAuth(url: string, options: RequestInit = {}): Promise<Response> {
  let token = getAccessToken();
  const refreshToken = getRefreshToken();

  // Proactive refresh if access token expired but we have a valid refresh token
  if ((!token || isAccessTokenExpired()) && refreshToken) {
    try {
      const refreshed = await requestTokenRefresh();
      token = refreshed.access_token;
    } catch {
      // Proactive refresh failed; proceed and let server respond
    }
  }

  const buildHeaders = (authToken: string | null): Record<string, string> => {
    const h: Record<string, string> = {};
    if (options.headers instanceof Headers) {
      options.headers.forEach((v, k) => { h[k] = v; });
    } else if (Array.isArray(options.headers)) {
      options.headers.forEach(([k, v]) => { h[k] = v; });
    } else if (options.headers && typeof options.headers === 'object') {
      Object.assign(h, options.headers);
    }

    if (authToken && !h['Authorization'] && !h['authorization']) {
      h['Authorization'] = `Bearer ${authToken}`;
    }
    if (!h['Content-Type'] && !h['content-type'] && !(options.body instanceof FormData)) {
      h['Content-Type'] = 'application/json';
    }
    return withAcceptLanguage(h);
  };

  const method = (options.method || 'GET').toUpperCase();
  // Only retry idempotent reads — never replay POSTs / mutations
  const canRetry = (method === 'GET' || method === 'HEAD') && !options.body;
  const MAX_ATTEMPTS = canRetry ? 4 : 1; // 1 initial + up to 3 retries for reads

  // In-flight GET request deduplication:
  // If an identical GET/HEAD request is already in-flight, await the same promise
  // and return a cloned Response. This completely prevents duplicate requests in the Network tab.
  const canDedupe = canRetry && !options.signal;
  const dedupeKey = canDedupe ? `${method}:${url}:${token || ''}:${currentLang()}` : null;

  if (dedupeKey && inFlightGets.has(dedupeKey)) {
    const existing = inFlightGets.get(dedupeKey)!;
    const cachedRes = await existing;
    return typeof cachedRes.clone === 'function' ? cachedRes.clone() : cachedRes;
  }

  const send = (authToken: string | null) => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 10000);
    if (options.signal) {
      if (options.signal.aborted) {
        controller.abort();
      } else {
        options.signal.addEventListener('abort', () => controller.abort(), { once: true });
      }
    }
    return fetch(url, {
      ...options,
      headers: buildHeaders(authToken),
      signal: controller.signal,
    }).finally(() => clearTimeout(timer));
  };

      const performFetch = async (): Promise<Response> => {
        let res: Response;
        for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
          try {
            res = await send(token);
          } catch (networkErr) {
            // Network-level failure, socket drop, or 10s timeout
            if (!canRetry || attempt >= MAX_ATTEMPTS - 1) {
              if (options.signal?.aborted) throw networkErr;
              throw normalizeFetchError(networkErr);
            }
            await new Promise(r => setTimeout(r, _backoffDelay(attempt)));
            continue;
          }

        // 401 → rotate token once (not counted as a retry attempt)
        if (res.status === 401 && getRefreshToken()) {
          try {
            const refreshed = await requestTokenRefresh();
            token = refreshed.access_token;
            res = await send(token);
          } catch {
            // Refresh failed; return 401 so caller handles it
          }
          break;
        }

        // Success or non-retryable client errors → return immediately
        if (res.ok || (res.status >= 400 && res.status < 500 && res.status !== 429)) break;

          // 429 Rate-limited — respect Retry-After header
          if (res.status === 429 && canRetry && attempt < MAX_ATTEMPTS - 1) {
            const retryAfterSec = Number(res.headers.get('Retry-After') || 2);
            await new Promise(r => setTimeout(r, retryAfterSec * 1000));
            continue;
          }

          // 502 / 503 / 504 — transient gateway errors, back off and retry
          if ((res.status === 502 || res.status === 503 || res.status === 504) && canRetry && attempt < MAX_ATTEMPTS - 1) {
            await new Promise(r => setTimeout(r, _backoffDelay(attempt)));
            continue;
          }

          // Any other status or last attempt — break
          break;
        }

        return res!;
      };

      if (dedupeKey) {
        const fetchPromise = performFetch().finally(() => {
          // Keep entry in map for a brief micro-window (100ms) to absorb rapid StrictMode remounts, then release
          setTimeout(() => {
            inFlightGets.delete(dedupeKey);
          }, 100);
        });
        inFlightGets.set(dedupeKey, fetchPromise);
        const res = await fetchPromise;
        return typeof res.clone === 'function' ? res.clone() : res;
      }

      return performFetch();
    }

    const DEFAULT_BASE_URL = 'https://yar-odoo.samaalrosha.com';

    export function getApiBaseUrl(): string {
      // In Node/Vitest test environments, relative URLs cause undici fetch errors.
      if (typeof process !== 'undefined' && process.env?.NODE_ENV === 'test') {
        return DEFAULT_BASE_URL;
      }
      if (typeof window === 'undefined') {
        return DEFAULT_BASE_URL;
      }
      const metaEnv = typeof import.meta !== 'undefined' ? (import.meta as ImportMeta & { env?: Record<string, string> }).env : undefined;
      const envVal = metaEnv?.VITE_API_BASE_URL;
      return envVal !== undefined ? envVal : DEFAULT_BASE_URL;
    }

    async function fetchPublic(url: string, init: RequestInit): Promise<Response> {
      try {
        const headers = withAcceptLanguage(
          init.headers && typeof init.headers === 'object' && !Array.isArray(init.headers) && !(init.headers instanceof Headers)
            ? (init.headers as Record<string, string>)
            : {}
        );
        return await fetch(url, { ...init, headers });
      } catch (err) {
        throw normalizeFetchError(err);
      }
    }

    async function handleResponse<T>(res: Response): Promise<T> {
      return parseApiResponse<T>(
        res,
        'تعذر إتمام الطلب.',
        'Request could not be completed.'
      );
    }

    let mePromise: Promise<YarUser> | null = null;
    let cachedMeUser: YarUser | null = null;
    let lastMeTime = 0;

    export const authApi = {
      /**
       * API 004 | JWT login for admin, employee or customer | تسجيل الدخول وإصدار JWT
       * POST /api/v1/auth/login
       */
      async login(payload: LoginPayload): Promise<AuthTokens> {
        const baseUrl = getApiBaseUrl();
        const res = await fetchPublic(`${baseUrl}/api/v1/auth/login`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });

        const tokens = await handleResponse<AuthTokens>(res);
        setStoredTokens(tokens);
        return tokens;
      },

      /**
       * API 012 | Read authenticated user role | بيانات المستخدم الحالي
       * GET /api/v1/auth/me
       */
      async getMe(overrideToken?: string, force = false): Promise<YarUser> {
        if (!overrideToken && !force && cachedMeUser && (Date.now() - lastMeTime < 30000)) {
          return cachedMeUser;
        }

        if (!overrideToken && mePromise) {
          return mePromise;
        }

        const run = async (): Promise<YarUser> => {
          const baseUrl = getApiBaseUrl();
          const url = `${baseUrl}/api/v1/auth/me`;
          let res: Response;

          if (overrideToken) {
            res = await fetch(url, {
              method: 'GET',
              headers: withAcceptLanguage({
                'Content-Type': 'application/json',
                Authorization: `Bearer ${overrideToken}`,
              }),
            });
          } else {
            res = await fetchWithAuth(url, {
              method: 'GET',
            });
          }

          const user = await handleResponse<YarUser>(res);
          cachedMeUser = user;
          lastMeTime = Date.now();
          return user;
        };

        if (overrideToken) {
          return run();
        }

        mePromise = run().finally(() => {
          mePromise = null;
        });

        return mePromise;
      },

      /**
       * API 009 | Rotate refresh token | تجديد الجلسة بتدوير Refresh Token
       * POST /api/v1/auth/refresh
       */
      async refreshToken(overrideRefreshToken?: string): Promise<AuthTokens> {
        return await requestTokenRefresh(overrideRefreshToken);
      },

      /**
       * API 011 | Revoke current JWT session | إنهاء الجلسة
       * POST /api/v1/auth/logout
       */
      async logout(overrideToken?: string): Promise<boolean> {
        const token = overrideToken || getAccessToken();
        const baseUrl = getApiBaseUrl();

        try {
          if (token) {
            await fetch(`${baseUrl}/api/v1/auth/logout`, {
              method: 'POST',
              body: JSON.stringify({}),
              headers: withAcceptLanguage({
                'Content-Type': 'application/json',
                Authorization: `Bearer ${token}`,
              }),
            });
          }
        } catch (err) {
          // Ensure local cleanup even if network fails
          console.warn('[Auth] Server logout request failed:', err);
        } finally {
          clearStoredTokens();
        }

        return true;
      },

      /**
       * Request or resend verification OTP
       * POST /api/v1/auth/otp/request
       */
      async requestOtp(phone: string): Promise<boolean> {
        // API 005 contract: E.164 (+201.../+9647...), dial code exactly once.
        phone = normalizePhoneAuto(phone);
        const baseUrl = getApiBaseUrl();
        const res = await fetchPublic(`${baseUrl}/api/v1/auth/otp/request`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ phone }),
        });
        const data = await handleResponse<{ request_accepted?: boolean }>(res);
        return Boolean(data?.request_accepted);
      },

      /**
       * Verify WhatsApp OTP and activate account
       * POST /api/v1/auth/otp/verify
       */
      async verifyOtp(phone: string, code: string): Promise<boolean> {
        phone = normalizePhoneAuto(phone);
        const baseUrl = getApiBaseUrl();
        const res = await fetchPublic(`${baseUrl}/api/v1/auth/otp/verify`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ phone, code }),
        });
        const data = await handleResponse<{ verified?: boolean } | null>(res);
        if (data?.verified === false) {
          throw new ApiAuthError(
            'رمز التحقق غير صحيح أو منتهي.',
            'Invalid or expired OTP',
            'invalid_otp',
            400
          );
        }
        return true;
      },

      /**
       * Request password recovery via WhatsApp
       * POST /api/v1/auth/password/request
       */
      async requestPasswordReset(phone: string): Promise<boolean> {
        phone = normalizePhoneAuto(phone);
        const baseUrl = getApiBaseUrl();
        const res = await fetchPublic(`${baseUrl}/api/v1/auth/password/request`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ phone }),
        });
        const data = await handleResponse<{ request_accepted?: boolean }>(res);
        return Boolean(data?.request_accepted);
      },

      /**
       * Confirm password reset OTP
       * POST /api/v1/auth/password/confirm
       */
      async confirmPasswordReset(phone: string, code: string, newPassword: string): Promise<boolean> {
        phone = normalizePhoneAuto(phone);
        const baseUrl = getApiBaseUrl();
        const res = await fetchPublic(`${baseUrl}/api/v1/auth/password/confirm`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            phone,
            code,
            new_password: newPassword,
          }),
        });
        await handleResponse<GenericDataResponse | null>(res);
        return true;
      },

      /**
       * Register customer and send WhatsApp OTP
       * POST /api/v1/auth/register
       */
      async register(payload: RegisterPayload): Promise<GenericDataResponse | null> {
        const baseUrl = getApiBaseUrl();
        const res = await fetchPublic(`${baseUrl}/api/v1/auth/register`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
        return await handleResponse<GenericDataResponse | null>(res);
      },

      /**
       * API 013 | Issue single-use WebSocket ticket | تذكرة اتصال Socket
       * POST /api/v1/auth/socket-ticket
       */
      async getSocketTicket(): Promise<GenericDataResponse | null> {
        const baseUrl = getApiBaseUrl();
        const res = await fetchWithAuth(`${baseUrl}/api/v1/auth/socket-ticket`, {
          method: 'POST',
          body: JSON.stringify({}),
        });
        return await handleResponse<GenericDataResponse | null>(res);
      },

      /**
       * API 208 | Change own password and revoke sessions | تغيير كلمة المرور
       * POST /api/v1/auth/password/change
       */
      async changePassword(
        oldPassword: string,
        newPassword: string
      ): Promise<{ password_changed?: boolean; login_required?: boolean }> {
        const baseUrl = getApiBaseUrl();
        const res = await fetchWithAuth(`${baseUrl}/api/v1/auth/password/change`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            old_password: oldPassword,
            new_password: newPassword,
          }),
        });
        const data = await handleResponse<{ password_changed?: boolean; login_required?: boolean }>(res);
        if (data?.login_required) {
          clearStoredTokens();
        }
        return data || { password_changed: true };
      },
    };
