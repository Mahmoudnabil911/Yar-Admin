/**
 * YAR Odoo 18 Reports & Overview API client
 * API 113 | Booking aggregates by state/service | تحليلات الحجوزات
 * API 114 | Dashboard booking summary | ملخص الحجوزات للوحة الإدارة
 */

import { getApiBaseUrl, fetchWithAuth, parseApiResponse } from './authApi';

// API 114 documents `data` as a bare object with no named keys, so every
// field is optional here and the UI renders whatever scalars the server
// actually returns instead of assuming key names.
export interface DashboardSummaryData {
  booking_count?: number;
  pending_count?: number;
  issued_count?: number;
  sales_total_iqd?: number;
  supplier_cost_total_usd?: number;
  [key: string]: unknown;
}

export interface BookingsReportParams {
  date_from?: string;
  date_to?: string;
  supplier_id?: number;
  staff_user_id?: number;
  service_type?: string;
  state?: string;
}

export interface BookingsReportData {
  count?: number;
  by_state: {
    pending?: number;
    processing?: number;
    confirmed?: number;
    issued?: number;
    cancelled?: number;
    [key: string]: number | undefined;
  };
  by_service: {
    flight?: number;
    hotel?: number;
    package?: number;
    car?: number;
    transfer?: number;
    tour?: number;
    [key: string]: number | undefined;
  };
  sales_iqd?: number;
  supplier_cost_usd?: number;
  collected_iqd?: number;
  [key: string]: unknown;
}

export interface DashboardSummaryResponse {
  success: boolean;
  data: DashboardSummaryData;
  message: {
    ar: string;
    en: string;
  };
  error: { code: string } | null;
  time_zone?: string;
}

async function handleReportsResponse<T>(res: Response): Promise<T> {
  return parseApiResponse<T>(
    res,
    'حدث خطأ في جلب تقرير الحجوزات.',
    'Failed to fetch dashboard booking summary.'
  );
}

let overviewPromise: Promise<DashboardSummaryData> | null = null;
let cachedOverview: DashboardSummaryData | null = null;
let lastOverviewTime = 0;

const bookingsReportCache = new Map<string, { data: BookingsReportData; time: number }>();
const bookingsReportInFlight = new Map<string, Promise<BookingsReportData>>();

export const reportsApi = {
  /**
   * API 114 | Dashboard booking summary | ملخص الحجوزات للوحة الإدارة
   * GET /api/v1/reports/overview
   */
  async getDashboardSummary(force = false): Promise<DashboardSummaryData> {
    if (!force && cachedOverview && (Date.now() - lastOverviewTime < 10000)) {
      return cachedOverview;
    }

    if (!force && overviewPromise) {
      return overviewPromise;
    }

    overviewPromise = (async () => {
      const baseUrl = getApiBaseUrl();
      const res = await fetchWithAuth(`${baseUrl}/api/v1/reports/overview`, {
        method: 'GET',
      });
      const data = await handleReportsResponse<DashboardSummaryData>(res);
      cachedOverview = data;
      lastOverviewTime = Date.now();
      return data;
    })().finally(() => {
      overviewPromise = null;
    });

    return overviewPromise;
  },

  /**
   * API 113 | Booking aggregates by state/service | تحليلات الحجوزات
   * GET /api/v1/reports/bookings
   */
  async getBookingsReport(
    params: BookingsReportParams = {},
    force = false,
  ): Promise<BookingsReportData> {
    // Only the query parameters documented for API 113 are sent.
    const query = new URLSearchParams();
    if (params.date_from) query.set('date_from', params.date_from);
    if (params.date_to) query.set('date_to', params.date_to);
    if (params.supplier_id != null) query.set('supplier_id', String(params.supplier_id));
    if (params.staff_user_id != null) query.set('staff_user_id', String(params.staff_user_id));
    if (params.service_type) query.set('service_type', params.service_type);
    if (params.state) query.set('state', params.state);
    const qs = query.toString();
    const cacheKey = qs || '__all__';

    if (!force) {
      const cached = bookingsReportCache.get(cacheKey);
      if (cached && Date.now() - cached.time < 10000) return cached.data;
      const inFlight = bookingsReportInFlight.get(cacheKey);
      if (inFlight) return inFlight;
    }

    const promise = (async () => {
      const baseUrl = getApiBaseUrl();
      const res = await fetchWithAuth(
        `${baseUrl}/api/v1/reports/bookings${qs ? `?${qs}` : ''}`,
        { method: 'GET' },
      );
      const data = await handleReportsResponse<BookingsReportData>(res);
      bookingsReportCache.set(cacheKey, { data, time: Date.now() });
      return data;
    })().finally(() => {
      bookingsReportInFlight.delete(cacheKey);
    });
    bookingsReportInFlight.set(cacheKey, promise);
    return promise;
  },
};
