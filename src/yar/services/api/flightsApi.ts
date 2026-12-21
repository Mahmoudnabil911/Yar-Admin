/**
 * YAR Odoo 18 Flight / PartoCRS API client
 * Endpoints:
 * - GET  /api/v1/health                      (API 001 | صحة النظام)
 * - GET  /api/v1/flights/status              (API 127 | حالة ربط الطيران)
 * - GET  /api/v1/app/airports                (API 018 | بحث المطارات)
 * - POST /api/v1/flights/<op>                (APIs 128-150 | عمليات الطيران)
 */

import { getApiBaseUrl, fetchWithAuth, ApiAuthError, parseApiResponse } from './authApi';

export interface FlightStatusData {
  provider?: string;
  provider_version?: string;
  flights_configured: boolean;
  flight_search_enabled: boolean;
  flight_booking_enabled: boolean;
  flight_ticketing_enabled: boolean;
  cancellation_and_refunds_enabled: boolean;
  live_results: boolean;
  environment: string;
  required_to_enable?: string[];
  supported_operations?: string[];
  [key: string]: unknown;
}

export interface AirportItem {
  id?: number;
  code: string;
  name?: string;
  city?: string;
  country?: string;
  [key: string]: unknown;
}

const OPERATION_PATH_MAP: Record<string, string> = {
  AirAveragePrice: '/api/v1/flights/AirAveragePrice',
  AirFareAnywhereSearch: '/api/v1/flights/AirFareAnywhereSearch',
  AirFareFamily: '/api/v1/flights/AirFareFamily',
  AirFareLookUp: '/api/v1/flights/AirFareLookUp',
  AirFareLookUpBulk: '/api/v1/flights/AirFareLookUpBulk',
  AirFareLookUpCalendar: '/api/v1/flights/AirFareLookUpCalendar',
  AirSplittedSearch: '/api/v1/flights/AirSplittedSearch',
  AirTravelRestriction: '/api/v1/flights/AirTravelRestriction',
  AirAddBookingNotes: '/api/v1/flights/AirAddBookingNotes',
  AirMessageAlert: '/api/v1/flights/AirMessageAlert',
  AirBaggages: '/api/v1/flights/baggage',
  AirLowFareSearch: '/api/v1/flights/search',
  AirRules: '/api/v1/flights/rules',
  AirRevalidate: '/api/v1/flights/revalidate',
  AirBook: '/api/v1/flights/book',
  AirBookingData: '/api/v1/flights/booking-data',
  AirCancel: '/api/v1/flights/cancel',
  AirRefund: '/api/v1/flights/refund',
  AirRefundDisplay: '/api/v1/flights/refund-display',
  AirOrderTicket: '/api/v1/flights/ticket',
  AirPayLaterDetail: '/api/v1/flights/AirPayLaterDetail',
  AirRefundOfflineRequest: '/api/v1/flights/AirRefundOfflineRequest',
  UpdateAirBookingData: '/api/v1/flights/UpdateAirBookingData',
};

async function parseEnvelope<T>(res: Response, fallbackMsg: string): Promise<T> {
  return parseApiResponse<T>(res, fallbackMsg);
}

export interface ServiceHealthData {
  success?: boolean;
  service?: string;
  api_version?: string;
  status?: string;
}

export const flightsApi = {
  /**
   * API 001 | Service health | صحة النظام
   * GET /api/v1/health — public, no JWT, plain (non-envelope) response.
   */
  async getServiceHealth(): Promise<ServiceHealthData> {
    const res = await fetch(`${getApiBaseUrl()}/api/v1/health`, { method: 'GET' });
    if (!res.ok) throw new Error('تعذر التحقق من صحة النظام.');
    return (await res.json()) as ServiceHealthData;
  },

  /**
   * API 127 | PartoCRS flight availability status | حالة ربط الطيران
   * GET /api/v1/flights/status
   */
  async getFlightStatus(): Promise<FlightStatusData> {
    const res = await fetchWithAuth(`${getApiBaseUrl()}/api/v1/flights/status`, {
      method: 'GET',
    });
    return parseEnvelope<FlightStatusData>(res, 'تعذر التحقق من حالة ربط الطيران.');
  },

  /**
   * API 018 | Airport lookup | بحث المطارات
   * GET /api/v1/app/airports
   */
  async searchAirports(q = '', limit = 50, offset = 0): Promise<{ items: AirportItem[]; results_are_flights?: boolean }> {
    const params = new URLSearchParams();
    if (q) params.set('q', q);
    params.set('limit', String(limit));
    params.set('offset', String(offset));
    const res = await fetchWithAuth(`${getApiBaseUrl()}/api/v1/app/airports?${params.toString()}`, {
      method: 'GET',
    });
    const data = await parseEnvelope<{ items?: AirportItem[]; results_are_flights?: boolean }>(
      res,
      'تعذر جلب قائمة المطارات.'
    );
    return {
      items: Array.isArray(data?.items) ? data.items : [],
      results_are_flights: data?.results_are_flights,
    };
  },

  /**
   * APIs 128-150 | Execute a documented PartoCRS flight operation on the backend.
   * Unknown operations are rejected here instead of being sent to a generic route.
   */
  async callPartoOperation<T = any>(operation: string, payload: Record<string, unknown>): Promise<T> {
    const path = OPERATION_PATH_MAP[operation];
    if (!path) {
      throw new Error('عملية الطيران غير متاحة حاليًا.');
    }
    const res = await fetchWithAuth(`${getApiBaseUrl()}${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    return parseEnvelope<T>(res, `تعذر تنفيذ عملية الطيران (${operation}).`);
  },
};

