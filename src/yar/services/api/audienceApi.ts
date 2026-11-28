import { getApiBaseUrl, fetchWithAuth, ApiAuthError } from './authApi';

export interface AudienceCustomer {
  id: number;
  name?: string;
  role?: string;
  phone?: string | false | null;
  active?: boolean;
  verified?: boolean;
  [key: string]: unknown;
}

export interface BehaviorReport {
  sample_size?: number | Record<string, unknown> | null;
  sample_limited?: boolean | number | string | Record<string, unknown> | null;
  event_counts?: Record<string, number | Record<string, unknown>> | null;
  top_sections?: Array<Record<string, unknown>> | Record<string, number> | null;
  synthetic_data?: boolean;
  [key: string]: unknown;
}

async function read<T>(response: Response, fallback: string): Promise<T> {
  if (!response.ok && (response.status === 502 || response.status === 504)) {
    throw new ApiAuthError(
      'الخادم غير متاح حالياً.',
      'Server unavailable.',
      'bad_gateway',
      response.status,
    );
  }
  let envelope: any;
  try {
    envelope = await response.json();
  } catch {
    throw new ApiAuthError(
      'تعذر معالجة استجابة الخادم.',
      'Could not parse server response.',
      'invalid_response',
      response.status,
    );
  }
  if (!response.ok || !envelope?.success) {
    throw new ApiAuthError(
      envelope?.message?.ar || fallback,
      envelope?.message?.en || fallback,
      envelope?.error?.code || `http_${response.status}`,
      response.status,
    );
  }
  return envelope.data as T;
}

export interface InsightsQueryParams {
  date_from?: string;
  date_to?: string;
  platform?: 'all' | 'android' | 'ios' | 'web' | string;
  service_type?: 'all' | 'hotel' | 'package' | 'car' | 'transfer' | 'tour' | 'flight' | string;
  limit?: number;
}

export interface InsightsOverviewData {
  tracked_sessions: number;
  active_registered_accounts_with_tracked_sessions: number;
  submitted_sessions_with_real_bookings: number;
  submitted_session_rate_percent: number | null;
  confirmed_sessions: number;
  new_customer_accounts?: number;
  avg_session_seconds_estimated?: number | null;
  daily: Array<{
    date: string;
    sessions: number;
    new_accounts: number;
    submitted_sessions: number;
  }>;
  funnel: Array<{
    step: number;
    key: string;
    sessions: number;
    from_previous_percent: number | null;
    from_all_percent: number | null;
  }>;
  service_activity: Array<{
    service_type: string;
    sessions: number;
    share_percent: number | null;
  }>;
  period?: { from?: string; to?: string; platform?: string };
  time_zone?: string;
}

export interface InsightsDemandData {
  search_attempts: number;
  search_sessions: number;
  unique_searchers: number;
  client_reported_zero_result_attempts: number;
  client_reported_zero_result_rate_percent: number | null;
  confirmed_search_sessions: number;
  conversion_from_search_to_confirmed_percent: number | null;
  abandoned_booking_start_sessions?: number;
  top_destinations: Array<{
    key: string;
    searches: number;
    unique_searchers: number;
    confirmed_sessions_attributed: number;
    conversion_percent: number | null;
  }>;
  top_routes: Array<{
    key: string[];
    searches: number;
    unique_searchers: number;
    confirmed_sessions_attributed: number;
    conversion_percent: number | null;
  }>;
  search_by_service?: Array<{ service_type: string; attempts: number }>;
  travel_months?: Array<{ month: string; searches: number }>;
  campaign_engagement?: Array<{
    campaign_key: string;
    impressions: number;
    clicks: number;
    ctr_percent: number | null;
  }>;
  period?: { from?: string; to?: string; platform?: string; service_type?: string };
  time_zone?: string;
}

function buildInsightsQuery(params: InsightsQueryParams = {}): string {
  const query = new URLSearchParams();
  if (params.date_from) query.set('date_from', params.date_from);
  if (params.date_to) query.set('date_to', params.date_to);
  if (params.platform && params.platform !== 'all') query.set('platform', params.platform);
  if (params.service_type && params.service_type !== 'all') query.set('service_type', params.service_type);
  if (params.limit != null) query.set('limit', String(Math.min(100, Math.max(1, params.limit))));
  return query.toString();
}

export const audienceApi = {
  async getAudience(limit = 300): Promise<{ items: AudienceCustomer[] }> {
    const query = new URLSearchParams({ limit: String(Math.min(300, Math.max(1, limit))) });
    return read(
      await fetchWithAuth(`${getApiBaseUrl()}/api/v1/admin/audience?${query.toString()}`),
      'تعذر جلب ملخص الجمهور.',
    );
  },
  async getBehaviorReport(): Promise<BehaviorReport> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 12000);
    try {
      return await read(
        await fetchWithAuth(`${getApiBaseUrl()}/api/v1/admin/reports/behavior`, {
          signal: controller.signal,
        }),
        'تعذر جلب تقرير سلوك المستخدمين.',
      );
    } catch (err: any) {
      if (err?.name === 'AbortError') {
        throw new ApiAuthError(
          'استغرق الخادم وقتاً أطول من المتوقع، يرجى إعادة المحاولة.',
          'Request timed out, please try again.',
          'timeout',
          504
        );
      }
      throw err;
    } finally {
      clearTimeout(timer);
    }
  },
  async getInsightsOverview(params: InsightsQueryParams = {}): Promise<InsightsOverviewData> {
    const qs = buildInsightsQuery(params);
    return read(
      await fetchWithAuth(`${getApiBaseUrl()}/api/v1/admin/insights/overview${qs ? `?${qs}` : ''}`),
      'تعذر جلب تقارير وتحليلات الجمهور.',
    );
  },
  async getInsightsDemand(params: InsightsQueryParams = {}): Promise<InsightsDemandData> {
    const qs = buildInsightsQuery(params);
    return read(
      await fetchWithAuth(`${getApiBaseUrl()}/api/v1/admin/insights/demand${qs ? `?${qs}` : ''}`),
      'تعذر جلب تحليلات الطلب والاهتمامات.',
    );
  },
  async exportInsightsCsv(
    params: InsightsQueryParams & { report?: 'overview' | 'demand' } = {},
  ): Promise<Blob> {
    const qs = new URLSearchParams(buildInsightsQuery(params));
    qs.set('report', params.report === 'demand' ? 'demand' : 'overview');
    const response = await fetchWithAuth(
      `${getApiBaseUrl()}/api/v1/admin/insights/export.csv?${qs.toString()}`,
    );
    if (!response.ok) {
      throw new ApiAuthError(
        'تعذر تصدير التقرير من الخادم.',
        'Failed to export insights CSV.',
        `http_${response.status}`,
        response.status,
      );
    }
    return response.blob();
  },
  async updateUser(
    id: number,
    patch: { name?: string; active?: boolean },
  ): Promise<{ id: number; role?: string; active?: boolean }> {
    return read(
      await fetchWithAuth(`${getApiBaseUrl()}/api/v1/admin/users/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        body: JSON.stringify(patch),
      }),
      'تعذر تحديث بيانات المستخدم.',
    );
  },
};
