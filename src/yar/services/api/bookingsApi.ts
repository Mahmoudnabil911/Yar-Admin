/**
 * YAR Odoo 18 Bookings API client
 * Endpoints:
 * - GET   /api/v1/bookings                  (API 038 | List bookings by role)
 * - POST  /api/v1/bookings                  (API 039 | Create idempotent priced booking)
 * - GET   /api/v1/bookings/:id              (API 040 | Read booking details)
 * - POST  /api/v1/bookings/:id/cancel       (API 041 | Cancel eligible unissued booking)
 * - PATCH /api/v1/bookings/:id/assign       (API 042 | Assign booking to staff)
 */

import { getApiBaseUrl, fetchWithAuth, ApiAuthError, parseApiResponse } from './authApi';

export interface BookingCustomer {
  id?: number | string;
  name: string;
  phone?: string;
  email?: string;
}

export interface BookingPricing {
  total: number;
  currency: 'IQD' | 'USD';
  paid?: number;
  balance?: number;
  cost?: number;
  margin?: number;
}

export interface BookingRecord {
  id: number;
  reference: string;
  service_type: 'hotel' | 'package' | 'car' | 'transfer' | 'tour' | 'flight';
  state: 'pending' | 'processing' | 'confirmed' | 'issued' | 'cancelled';
  quantity?: number;
  adults?: number;
  children?: number;
  customer_id?: number;
  customer_name?: string;
  customer_phone?: string;
  service_id?: number | null;
  service_option_id?: number | null;
  hotel_rate_id?: number | null;
  total_iqd: number;
  currency: 'IQD';
  fx_rate_snapshot?: number;
  fx_date?: string;
  collected_iqd?: number;
  refunded_iqd?: number;
  due_iqd?: number;
  provider_reference?: string | null;
  ticket_reference?: string | null;
  supplier_id?: number | null;
  supplier_cost_usd?: number | null;
  supplier_currency?: 'USD';
  assigned_to?: number | null;
  created_at?: string;
  [key: string]: unknown;
}

export interface BookingItem extends Partial<BookingRecord> {
  id: number | string;
  customer?: BookingCustomer | string;
  service?: 'flight' | 'hotel' | 'package' | 'car' | 'transfer' | 'tour';
  route?: string;
  status?: 'draft' | 'awaiting' | 'processing' | 'confirmed' | 'issued' | 'cancelled';
  payment_status?: 'unpaid' | 'partial' | 'paid' | 'refunded';
  pricing?: BookingPricing;
  amount?: number;
  date?: string;
  assigned?: string;
  provider?: string;
  rawId?: number;
}

export interface ListBookingsParams {
  limit?: number;
  // API 038 documents only `limit`; offset is sent for paging and the
  // caller detects a repeated page if the server ignores it.
  offset?: number;
}

interface CachedBookings {
  data: ListBookingsData;
  time: number;
}

const bookingsCache = new Map<string, CachedBookings>();
const inFlightRequests = new Map<string, Promise<ListBookingsData>>();

export function invalidateBookingsCache(): void {
  bookingsCache.clear();
  inFlightRequests.clear();
}

export interface ListBookingsData {
  items: BookingRecord[];
  total?: number;
}

export interface CreateBookingPayload {
  service_type: 'hotel' | 'package' | 'car' | 'transfer' | 'tour';
  service_id?: number;
  service_option_id?: number;
  hotel_rate_id?: number;
  checkin?: string;
  checkout?: string;
  quantity?: number;
  adults?: number;
  children?: number;
  departure_at?: string;
  return_at?: string;
  request_key?: string;
  customer_id?: number;
  car_city?: string;
  car_trip_type?: 'pickup' | 'roundtrip';
  car_rate_id?: number;
  luggage_count?: number;
  extra_beds?: number;
  coupon_code?: string;
  passenger_details?: Array<Record<string, unknown>>;
}

export interface UpdateBookingPayload {
  route_description?: string;
  provider_reference?: string;
  passenger_details?: Array<{
    first_name?: string;
    last_name?: string;
    nationality?: string;
    date_of_birth?: string;
    gender?: string;
    relationship?: string;
  }>;
  service_details?: {
    operational_note?: string;
    pickup_note?: string;
    dropoff_note?: string;
  };
}

async function handleBookingResponse<T>(res: Response): Promise<T> {
  return parseApiResponse<T>(
    res,
    'حدث خطأ في استرجاع الحجوزات.',
    'Failed to process bookings request.'
  );
}

function generateRequestKey(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'req_' + Math.random().toString(36).substring(2, 12) + Date.now().toString(36);
}

/** A booking reference (e.g. "YAR-BK-12") is display text, never an API id. */
export function bookingRawIdOf(value: unknown): number | null {
  if (value && typeof value === 'object') {
    const obj = value as Record<string, unknown>;
    return bookingRawIdOf(obj.rawId ?? obj.bookingId ?? obj.id);
  }
  const n = typeof value === 'number' ? value : /^\d+$/.test(String(value ?? '').trim()) ? Number(value) : NaN;
  return Number.isInteger(n) && n > 0 ? n : null;
}

/**
 * Every /bookings/{id} endpoint takes the numeric id (schema: integer).
 * Refuse a reference locally instead of sending it to the server.
 */
function requireBookingRawId(id: number | string): number {
  const rawId = bookingRawIdOf(id);
  if (rawId === null) {
    throw new ApiAuthError(
      'لا يمكن فتح الحجز بالمرجع وحده؛ يلزم الرقم الداخلي للحجز من الخادم.',
      'A booking reference cannot be used as the numeric booking id.',
      'booking_raw_id_required',
      400,
    );
  }
  return rawId;
}

export const bookingsApi = {
  /**
   * Helper: Map backend BookingRecord to dashboard format.
   * `id` becomes the human reference for display; the numeric server id is
   * always retained in `rawId` and is the only value sent to /bookings/{id}.
   */
  mapRecordToRow(record: BookingRecord): BookingItem {
    const stateMap: Record<string, 'awaiting' | 'processing' | 'confirmed' | 'issued' | 'cancelled'> = {
      pending: 'awaiting',
      processing: 'processing',
      confirmed: 'confirmed',
      issued: 'issued',
      cancelled: 'cancelled',
    };

    const status = stateMap[record.state] || 'awaiting';
    const isPaid = (record.due_iqd === 0 && (record.total_iqd || 0) > 0) || (record.collected_iqd || 0) >= (record.total_iqd || 0);

    const rawDate = (record as any).created_at || (record as any).create_date || (record as any).at || record.fx_date || (record as any).date || '';
    const date = typeof rawDate === 'string' && rawDate.length >= 10 ? rawDate.slice(0, 10) : new Date().toISOString().slice(0, 10);

    const customerName = record.customer_name || (record as any).name || (record.customer_id ? `عميل #${record.customer_id}` : `عميل #${record.id}`);

    return {
      ...record,
      id: record.reference || `YAR-BK-${record.id}`,
      rawId: bookingRawIdOf(record.id) ?? record.id,
      customer: customerName,
      phone: record.customer_phone || (record as any).phone || '',
      service: record.service_type || 'hotel',
      route: (record as any).route || record.reference || `طلب #${record.id}`,
      detail: (record as any).detail || `خدمة ${record.service_type || 'سياحية'}`,
      date,
      amount: record.total_iqd || 0,
      currency: 'IQD',
      status,
      payment: isPaid ? 'paid' : 'pending',
      assigned: record.assigned_to ? `#${record.assigned_to}` : '',
      assignedId: record.assigned_to ?? '',
      provider: record.supplier_id != null ? `#${record.supplier_id}` : '',
      pricing: {
        total: record.total_iqd || 0,
        currency: 'IQD',
        cost: record.supplier_cost_usd ?? null,
        paid: record.collected_iqd || 0,
        balance: record.due_iqd || 0,
      },
    };
  },

  /**
   * API 038 | List bookings by role | قائمة الحجوزات حسب الصلاحيات
   * GET /api/v1/bookings
   */
  async listBookings(params: ListBookingsParams = {}, force = false): Promise<ListBookingsData> {
    const baseUrl = getApiBaseUrl();
    const query = new URLSearchParams();
    if (params.limit != null) query.set('limit', String(params.limit));
    if (params.offset != null) query.set('offset', String(params.offset));

    const queryString = query.toString();
    const cacheKey = queryString || '__default__';

    if (!force) {
      const cached = bookingsCache.get(cacheKey);
      if (cached && Date.now() - cached.time < 30000) {
        return cached.data;
      }
      const inFlight = inFlightRequests.get(cacheKey);
      if (inFlight) {
        return inFlight;
      }
    }

    const promise = (async () => {
      const url = `${baseUrl}/api/v1/bookings${queryString ? `?${queryString}` : ''}`;
      const res = await fetchWithAuth(url, {
        method: 'GET',
      });
      const data = await handleBookingResponse<ListBookingsData>(res);
      bookingsCache.set(cacheKey, { data, time: Date.now() });
      return data;
    })().finally(() => {
      inFlightRequests.delete(cacheKey);
    });

    inFlightRequests.set(cacheKey, promise);
    return promise;
  },

  /**
   * Resolve a display reference to the numeric id by paging the list endpoint
   * past the first 100 rows. Returns null when no row carries that reference;
   * the reference itself is never sent to GET /bookings/{id}.
   */
  async findBookingRawIdByReference(reference: string): Promise<number | null> {
    const wanted = String(reference || '').trim();
    if (!wanted) return null;
    const pageSize = 100;
    const maxPages = 50;
    let previousFirstId: unknown = null;
    for (let page = 0; page < maxPages; page += 1) {
      const result = await bookingsApi.listBookings({ limit: pageSize, offset: page * pageSize });
      const items = result.items || [];
      // If the server ignores offset, every page repeats the first one.
      if (page > 0 && items.length > 0 && items[0]?.id === previousFirstId) return null;
      previousFirstId = items[0]?.id ?? null;
      const match = items.find(
        (item) => String(item.reference || '') === wanted || `YAR-BK-${item.id}` === wanted,
      );
      if (match) return bookingRawIdOf(match.id);
      if (items.length < pageSize) return null;
      if (typeof result.total === 'number' && (page + 1) * pageSize >= result.total) return null;
    }
    return null;
  },

  /**
   * API 039 | Create idempotent priced booking | إنشاء حجز بسعر الخادم
   * POST /api/v1/bookings
   */
  async createBooking(payload: CreateBookingPayload): Promise<BookingRecord> {
    invalidateBookingsCache();
    const baseUrl = getApiBaseUrl();
    const requestKey = payload.request_key || generateRequestKey();

    const headers: Record<string, string> = {
      'Idempotency-Key': requestKey,
    };

    // API 039 schema fields only (additionalProperties: false).
    const allowed = [
      'service_type', 'service_id', 'service_option_id', 'hotel_rate_id',
      'checkin', 'checkout', 'quantity', 'adults', 'children', 'departure_at',
      'return_at', 'customer_id', 'car_city', 'car_trip_type', 'car_rate_id',
      'luggage_count', 'extra_beds', 'coupon_code', 'passenger_details',
    ] as const;
    const body: Record<string, unknown> = { request_key: requestKey };
    for (const key of allowed) {
      const value = payload[key];
      if (value !== undefined && value !== '') body[key] = value;
    }

    const res = await fetchWithAuth(`${baseUrl}/api/v1/bookings`, {
      method: 'POST',
      headers,
      body: JSON.stringify(body),
    });
    const created = await handleBookingResponse<BookingRecord>(res);
    // A list request may have completed while this POST was in flight and
    // repopulated the cache with a pre-create snapshot.
    invalidateBookingsCache();
    return created;
  },

  /**
   * API 040 | Read booking details | تفاصيل الحجز
   * GET /api/v1/bookings/:id
   */
  async getBooking(id: number | string): Promise<BookingRecord> {
    const rawId = requireBookingRawId(id);
    const baseUrl = getApiBaseUrl();
    const res = await fetchWithAuth(`${baseUrl}/api/v1/bookings/${encodeURIComponent(rawId)}`, {
      method: 'GET',
    });
    return await handleBookingResponse<BookingRecord>(res);
  },

  /** API 043 | Issue an eligible paid booking and create its voucher. */
  async issueBooking(id: number | string): Promise<BookingRecord> {
    const rawId = requireBookingRawId(id);
    invalidateBookingsCache();
    const baseUrl = getApiBaseUrl();
    const res = await fetchWithAuth(`${baseUrl}/api/v1/bookings/${encodeURIComponent(rawId)}/issue`, {
      method: 'POST',
      body: JSON.stringify({}),
    });
    const record = await handleBookingResponse<BookingRecord>(res);
    invalidateBookingsCache();
    return record;
  },

  /** API 044 | Read the server workflow history. */
  async getTimeline(id: number | string): Promise<unknown[]> {
    const rawId = requireBookingRawId(id);
    const baseUrl = getApiBaseUrl();
    const res = await fetchWithAuth(`${baseUrl}/api/v1/bookings/${encodeURIComponent(rawId)}/timeline`);
    const data = await handleBookingResponse<{ items?: unknown[] }>(res);
    return Array.isArray(data?.items) ? data.items : [];
  },

  /** API 045 | Move a booking to a server supported staff workflow state. */
  async updateWorkflow(id: number | string, state: 'processing' | 'confirmed'): Promise<BookingRecord> {
    const rawId = requireBookingRawId(id);
    invalidateBookingsCache();
    const baseUrl = getApiBaseUrl();
    const res = await fetchWithAuth(`${baseUrl}/api/v1/bookings/${encodeURIComponent(rawId)}/workflow`, {
      method: 'PATCH', body: JSON.stringify({ state }),
    });
    const record = await handleBookingResponse<BookingRecord>(res);
    invalidateBookingsCache();
    return record;
  },

  /** API 046 | Read internal booking notes. */
  async getNotes(id: number | string): Promise<unknown[]> {
    const rawId = requireBookingRawId(id);
    const baseUrl = getApiBaseUrl();
    const res = await fetchWithAuth(`${baseUrl}/api/v1/bookings/${encodeURIComponent(rawId)}/notes`);
    const data = await handleBookingResponse<{ items?: unknown[] }>(res);
    return Array.isArray(data?.items) ? data.items : [];
  },

  /** API 047 | Add an internal booking note. */
  async addNote(id: number | string, body: string): Promise<unknown> {
    const rawId = requireBookingRawId(id);
    invalidateBookingsCache();
    const baseUrl = getApiBaseUrl();
    const res = await fetchWithAuth(`${baseUrl}/api/v1/bookings/${encodeURIComponent(rawId)}/notes`, {
      method: 'POST', body: JSON.stringify({ body }),
    });
    const result = await handleBookingResponse<unknown>(res);
    invalidateBookingsCache();
    return result;
  },

  /** API 049 | Read the issued voucher. */
  async getVoucher(id: number | string): Promise<unknown> {
    const rawId = requireBookingRawId(id);
    const baseUrl = getApiBaseUrl();
    const res = await fetchWithAuth(`${baseUrl}/api/v1/bookings/${encodeURIComponent(rawId)}/voucher`);
    return handleBookingResponse<unknown>(res);
  },

  /** API 158 | PATCH /api/v1/bookings/{id} operational (non-financial) edit */
  async updateBooking(
    id: number | string,
    payload: UpdateBookingPayload,
  ): Promise<BookingRecord> {
    const rawId = requireBookingRawId(id);
    invalidateBookingsCache();
    const baseUrl = getApiBaseUrl();
    const body: Record<string, unknown> = {};
    if (payload.route_description !== undefined) {
      body.route_description = payload.route_description.slice(0, 500);
    }
    if (payload.provider_reference !== undefined) {
      body.provider_reference = payload.provider_reference.slice(0, 500);
    }
    if (payload.passenger_details !== undefined) {
      body.passenger_details = payload.passenger_details;
    }
    if (payload.service_details !== undefined) {
      const details: Record<string, string> = {};
      for (const key of ['operational_note', 'pickup_note', 'dropoff_note'] as const) {
        const value = payload.service_details[key];
        if (value !== undefined) details[key] = value;
      }
      body.service_details = details;
    }
    const res = await fetchWithAuth(`${baseUrl}/api/v1/bookings/${encodeURIComponent(rawId)}`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    });
    const record = await handleBookingResponse<BookingRecord>(res);
    invalidateBookingsCache();
    return record;
  },

  /**
   * API 041 | Cancel eligible unissued booking | إلغاء حجز غير صادر
   * POST /api/v1/bookings/:id/cancel
   */
  async cancelBooking(id: number | string, reason = ''): Promise<BookingRecord> {
    const rawId = requireBookingRawId(id);
    invalidateBookingsCache();
    const baseUrl = getApiBaseUrl();
    const res = await fetchWithAuth(`${baseUrl}/api/v1/bookings/${encodeURIComponent(rawId)}/cancel`, {
      method: 'POST',
      body: JSON.stringify({ reason }),
    });
    const record = await handleBookingResponse<BookingRecord>(res);
    invalidateBookingsCache();
    return record;
  },

  /**
   * API 042 | Assign booking to staff | تعيين الحجز لموظف
   * PATCH /api/v1/bookings/:id/assign
   */
  async assignBooking(id: number | string, staffUserId: number): Promise<BookingRecord> {
    const rawId = requireBookingRawId(id);
    invalidateBookingsCache();
    const baseUrl = getApiBaseUrl();
    const res = await fetchWithAuth(`${baseUrl}/api/v1/bookings/${encodeURIComponent(rawId)}/assign`, {
      method: 'PATCH',
      body: JSON.stringify({ staff_user_id: staffUserId }),
    });
    const record = await handleBookingResponse<BookingRecord>(res);
    invalidateBookingsCache();
    return record;
  },
};
