/**
 * YAR Odoo 18 Admin Catalog & Users API client
 * Endpoints:
 * - GET  /api/v1/admin/hotels          (API 069 | عرض الفنادق)
 * - POST /api/v1/admin/hotels          (API 070 | إنشاء فندق)
 * - GET  /api/v1/admin/rooms           (API 072 | عرض الغرف)
 * - POST /api/v1/admin/rooms           (API 073 | إنشاء غرفة)
 * - GET  /api/v1/admin/room-rates      (API 075 | عرض أسعار وتوافر الغرف)
 * - POST /api/v1/admin/room-rates      (API 076 | إنشاء سعر وتوافر الغرفة)
 * - GET  /api/v1/admin/services        (API 078 | عرض الباقات والنقل والجولات والسيارات)
 * - POST /api/v1/admin/services        (API 079 | إنشاء خدمة جديدة)
 * - GET  /api/v1/admin/service-options (API 081 | عرض خيارات الخدمات)
 * - POST /api/v1/admin/hotels/{id}/media (API 161 | رفع صورة/فيديو فندق)
 * - POST /api/v1/admin/rooms/{id}/media  (API 162 | رفع صورة/فيديو غرفة)
 */

import { getApiBaseUrl, fetchWithAuth, ApiAuthError, parseApiResponse } from './authApi';
import { normalizeHotelTime } from '../hotelTime';
import { normalizeRichTextFields } from '../../lib/richText';

export interface AdminHotelItem {
  id: number;
  name: string;
  city?: string | false;
  country?: string | false;
  address?: string | false;
  description?: string | false;
  stars?: number;
  facilities?: Record<string, unknown> | false;
  // Schema: array of image/media URI strings (max 30).
  gallery?: string[] | false;
  // Schema says string, but live records return bare numbers (1, 11);
  // always pass through normalizeHotelTime before display or edit.
  check_in_time?: string | number | false;
  check_out_time?: string | number | false;
  cancellation_policy?: string | false;
  active?: boolean;
  published?: boolean;
  supplier_id?: number | false;
  video_url?: string | false;
  name_en?: string | false;
  code?: string | false;
  hotel_type?: string | false;
  area?: string | false;
  maps_url?: string | false;
  landmarks?: string | false;
  description_en?: string | false;
  website?: string | false;
  phone?: string | false;
  reception_hours?: string | false;
  property_policies?: string | false;
  children_policy?: string | false;
  extra_bed_policy?: string | false;
  pet_policy?: string | false;
  smoking_policy?: string | false;
  latitude?: number | false;
  longitude?: number | false;
  min_check_in_age?: number | false;
  [key: string]: unknown;
}

export interface AdminRoomItem {
  id: number;
  hotel_id: number;
  name: string;
  code?: string | false;
  description?: string | false;
  view_type?: string | false;
  beds?: string | false;
  occupancy?: number;
  units_total?: number;
  amenities?: Record<string, unknown> | false;
  // Schema: array of image/media URI strings (max 30).
  gallery?: string[] | false;
  cancellation_policy?: string | false;
  active?: boolean;
  name_en?: string | false;
  category?: string | false;
  size?: number | false;
  max_adults?: number | false;
  max_children?: number | false;
  standard_adults?: number | false;
  extra_adult_allowed?: boolean;
  extra_child_allowed?: boolean;
  extra_bed_available?: boolean;
  baby_cot_available?: boolean;
  private_bathroom?: boolean;
  smoking_allowed?: boolean;
  [key: string]: unknown;
}

export interface AdminRoomRateItem {
  id: number;
  room_id?: number;
  name?: string;
  date_from?: string | false;
  date_to?: string | false;
  meal_plan?: string | false;
  price_usd?: number;
  supplier_cost_usd?: number;
  refundability?: string | false;
  cancellation_policy?: string | false;
  min_stay_nights?: number | string | false;
  active?: boolean;
  name_en?: string | false;
  rate_type?: string | false;
  second_meal?: string | false;
  price_basis?: string | false;
  included_guests?: number | false;
  extra_adult_charge_usd?: number | false;
  child_charge_usd?: number | false;
  extra_bed_charge_usd?: number | false;
  extra_adult_cost_usd?: number | false;
  child_cost_usd?: number | false;
  extra_bed_cost_usd?: number | false;
  hotel_name?: string;
  [key: string]: unknown;
}

export interface AdminServiceItem {
  id: number;
  name: string;
  service_type: 'package' | 'tour' | 'transfer' | 'car' | string;
  city?: string;
  price_usd?: number;
  supplier_cost_usd?: number;
  supplier_id?: number | false;
  capacity?: number;
  car_model?: string | false;
  luggage_capacity?: number;
  fleet_units?: number;
  media?: string[];
  attributes?: Record<string, unknown> | false;
  active?: boolean;
  published?: boolean;
  description?: string | false;
  pickup_location?: string | false;
  dropoff_location?: string | false;
  duration_minutes?: number | false;
  duration_days?: number | false;
  inventory_units?: number | false;
  destinations?: string | false;
  departure_schedule?: string | false;
  inclusions?: string | false;
  exclusions?: string | false;
  itinerary?: string | false;
  duration_notes?: string | false;
  price_basis?: string | false;
  minimum_guests?: number | false;
  [key: string]: unknown;
}

export interface AdminCarCityRateItem {
  id: number;
  service_id: number;
  city: string;
  pickup_price_usd: number;
  roundtrip_price_usd: number;
  pickup_supplier_cost_usd?: number;
  roundtrip_supplier_cost_usd?: number;
  active?: boolean;
  [key: string]: unknown;
}

export interface AdminServiceOptionItem {
  id: number;
  service_id?: number;
  name: string;
  position?: number | false;
  nights?: number | false;
  hotel_id?: number | false;
  supplier_id?: number | false;
  price_usd?: number;
  supplier_cost_usd?: number | false;
  capacity?: number | false;
  active?: boolean;
  [key: string]: unknown;
}

async function handleResponse<T>(res: Response, fallbackMsg: string): Promise<T> {
  // Odoo HTML fields arrive wrapped in <p> tags; show clean text everywhere.
  return normalizeRichTextFields(await parseApiResponse<T>(res, fallbackMsg));
}

// Admin_* write schemas are additionalProperties: false. Every create/update
// body is filtered through the documented field list so UI-only keys
// (id, hotel_name, status labels, ...) can never reach the server.
const HOTEL_FIELDS = [
  'name', 'city', 'country', 'address', 'description', 'stars', 'facilities',
  'gallery', 'check_in_time', 'check_out_time', 'cancellation_policy',
  'published', 'active', 'supplier_id', 'video_url', 'name_en', 'code',
  'hotel_type', 'area', 'maps_url', 'landmarks', 'description_en', 'website',
  'phone', 'reception_hours', 'property_policies', 'children_policy',
  'extra_bed_policy', 'pet_policy', 'smoking_policy', 'latitude', 'longitude',
  'min_check_in_age', 'gallery_details',
] as const;
const ROOM_FIELDS = [
  'hotel_id', 'name', 'code', 'description', 'view_type', 'beds', 'occupancy',
  'units_total', 'amenities', 'gallery', 'cancellation_policy', 'active',
  'name_en', 'category', 'beds_detail', 'size', 'max_adults', 'max_children',
  'standard_adults', 'extra_adult_allowed', 'extra_child_allowed',
  'extra_bed_available', 'baby_cot_available', 'private_bathroom',
  'smoking_allowed', 'gallery_details',
] as const;
const ROOM_RATE_FIELDS = [
  'room_id', 'name', 'date_from', 'date_to', 'meal_plan', 'price_usd',
  'supplier_cost_usd', 'refundability', 'cancellation_policy',
  'min_stay_nights', 'active', 'name_en', 'rate_type', 'second_meal',
  'price_basis', 'included_guests', 'extra_adult_charge_usd',
  'child_charge_usd', 'extra_bed_charge_usd', 'extra_adult_cost_usd',
  'child_cost_usd', 'extra_bed_cost_usd', 'meal_details',
] as const;
const SERVICE_FIELDS = [
  'name', 'service_type', 'description', 'city', 'pickup_location',
  'dropoff_location', 'duration_minutes', 'capacity', 'price_usd',
  'supplier_cost_usd', 'supplier_id', 'media', 'attributes', 'published',
  'active', 'car_model', 'luggage_capacity', 'fleet_units', 'inventory_units',
  'destinations', 'duration_days', 'departure_schedule', 'inclusions',
  'exclusions', 'itinerary', 'duration_notes', 'price_basis', 'minimum_guests',
] as const;
const SERVICE_OPTION_FIELDS = [
  'service_id', 'name', 'position', 'nights', 'hotel_id', 'supplier_id',
  'price_usd', 'supplier_cost_usd', 'capacity', 'options', 'active',
] as const;
const CAR_CITY_RATE_FIELDS = [
  'service_id', 'city', 'pickup_price_usd', 'roundtrip_price_usd',
  'pickup_supplier_cost_usd', 'roundtrip_supplier_cost_usd', 'active',
] as const;

function pickFields(
  payload: Record<string, unknown>,
  fields: readonly string[],
): Record<string, unknown> {
  const body: Record<string, unknown> = {};
  for (const field of fields) {
    const value = payload[field];
    if (value === undefined) continue;
    // Odoo false placeholders for optional relations are not valid ids.
    if (value === false && field.endsWith('_id')) continue;
    body[field] = value;
  }
  if (Array.isArray(body.gallery)) {
    body.gallery = (body.gallery as unknown[]).filter(
      (uri) => typeof uri === 'string' && uri.trim(),
    );
  }
  if (typeof body.meal_plan === 'string') {
    body.meal_plan = body.meal_plan.toLowerCase();
  }
  // Hotel times are written as "HH:mm" only; a numeric or free-text value
  // from a form is normalized here so the server never stores 1/11 again.
  for (const key of ['check_in_time', 'check_out_time'] as const) {
    if (key in body) {
      const normalized = normalizeHotelTime(body[key]);
      if (normalized) body[key] = normalized;
      else delete body[key];
    }
  }
  return normalizeRichTextFields(body);
}

interface CachedItem<T> {
  data: T;
  time: number;
}
const catalogCache = new Map<string, CachedItem<unknown>>();
const catalogInFlight = new Map<string, Promise<unknown>>();

export function invalidateCatalogCache(): void {
  catalogCache.clear();
  catalogInFlight.clear();
}

async function fetchCatalogWithDeduplication<T>(
  cacheKey: string,
  fetcher: () => Promise<T>,
  ttlMs = 10000,
  force = false
): Promise<T> {
  if (!force) {
    const cached = catalogCache.get(cacheKey) as CachedItem<T> | undefined;
    if (cached && Date.now() - cached.time < ttlMs) {
      return cached.data;
    }
    const inFlight = catalogInFlight.get(cacheKey) as Promise<T> | undefined;
    if (inFlight) {
      return inFlight;
    }
  }

  const promise = fetcher().then((data) => {
    catalogCache.set(cacheKey, { data, time: Date.now() });
    return data;
  }).finally(() => {
    catalogInFlight.delete(cacheKey);
  });

  catalogInFlight.set(cacheKey, promise);
  return promise;
}

export const catalogAdminApi = {
  /**
   * API 069 | عرض الفنادق
   */
  async getHotels(force = false): Promise<{ items: AdminHotelItem[] }> {
    return fetchCatalogWithDeduplication('hotels', async () => {
      const baseUrl = getApiBaseUrl();
      const res = await fetchWithAuth(`${baseUrl}/api/v1/admin/hotels`, {
        method: 'GET',
      });
      return await handleResponse<{ items: AdminHotelItem[] }>(res, 'فشل جلب قائمة الفنادق.');
    }, 10000, force);
  },

  /**
   * API 070 | إنشاء الفنادق | POST /api/v1/admin/hotels
   */
  async createHotel(
    payload: Partial<AdminHotelItem> & { name: string },
  ): Promise<AdminHotelItem> {
    invalidateCatalogCache();
    const baseUrl = getApiBaseUrl();
    // Only fields the caller actually set are sent; active/published are
    // explicit form choices, never invented here.
    const body = pickFields(
      Object.fromEntries(
        Object.entries(payload).filter(([, v]) => v !== '' && v !== null),
      ) as Record<string, unknown>,
      HOTEL_FIELDS,
    );

    const res = await fetchWithAuth(`${baseUrl}/api/v1/admin/hotels`, {
      method: 'POST',
      body: JSON.stringify(body),
    });
    const data = await handleResponse<{ id: number } | number>(res, 'فشل إنشاء الفندق على الخادم.');
    const id = typeof data === 'object' && data !== null && 'id' in data ? data.id : (data as number);
    return { ...payload, id };
  },

  /**
   * API 071 | تعديل الفنادق | PATCH /api/v1/admin/hotels/{record_id}
   */
  async updateHotel(recordId: number, payload: Partial<AdminHotelItem>): Promise<{ id: number }> {
    invalidateCatalogCache();
    const baseUrl = getApiBaseUrl();
    const res = await fetchWithAuth(`${baseUrl}/api/v1/admin/hotels/${recordId}`, {
      method: 'PATCH',
      body: JSON.stringify(pickFields(payload as Record<string, unknown>, HOTEL_FIELDS)),
    });
    return await handleResponse<{ id: number }>(res, 'فشل تعديل بيانات الفندق على الخادم.');
  },

  /**
   * API 072 | عرض غرف الفنادق | GET /api/v1/admin/rooms
   */
  async getRooms(params?: { hotel_id?: number }, force = false): Promise<{ items: AdminRoomItem[] }> {
    // API 072 documents no query parameters; filter client-side instead of
    // sending an undocumented hotel_id.
    const data = await fetchCatalogWithDeduplication('rooms', async () => {
      const baseUrl = getApiBaseUrl();
      const res = await fetchWithAuth(`${baseUrl}/api/v1/admin/rooms`, {
        method: 'GET',
      });
      return await handleResponse<{ items: AdminRoomItem[] }>(res, 'فشل جلب الغرف.');
    }, 10000, force);
    if (params?.hotel_id) {
      return {
        items: (data.items || []).filter(
          (room) => Number(room.hotel_id) === Number(params.hotel_id),
        ),
      };
    }
    return data;
  },

  /**
   * API 073 | إنشاء غرف الفنادق | POST /api/v1/admin/rooms
   */
  async createRoom(
    payload: Partial<AdminRoomItem> & { hotel_id: number; name: string },
  ): Promise<AdminRoomItem> {
    invalidateCatalogCache();
    const baseUrl = getApiBaseUrl();
    // occupancy/units_total must come from the form; no invented 2/10.
    const body = pickFields(
      Object.fromEntries(
        Object.entries(payload).filter(([, v]) => v !== '' && v !== null),
      ) as Record<string, unknown>,
      ROOM_FIELDS,
    );

    const res = await fetchWithAuth(`${baseUrl}/api/v1/admin/rooms`, {
      method: 'POST',
      body: JSON.stringify(body),
    });
    const data = await handleResponse<{ id: number } | number>(res, 'فشل إنشاء الغرفة على الخادم.');
    const id = typeof data === 'object' && data !== null && 'id' in data ? data.id : (data as number);
    return { ...payload, id };
  },

  /**
   * API 074 | تعديل غرف الفنادق | PATCH /api/v1/admin/rooms/{record_id}
   */
  async updateRoom(recordId: number, payload: Partial<AdminRoomItem>): Promise<{ id: number }> {
    invalidateCatalogCache();
    const baseUrl = getApiBaseUrl();
    const res = await fetchWithAuth(`${baseUrl}/api/v1/admin/rooms/${recordId}`, {
      method: 'PATCH',
      body: JSON.stringify(pickFields(payload as Record<string, unknown>, ROOM_FIELDS)),
    });
    return await handleResponse<{ id: number }>(res, 'فشل تعديل بيانات الغرفة على الخادم.');
  },

  /**
   * API 075 | عرض أسعار وتوافر الغرف | GET /api/v1/admin/room-rates
   */
  async getRoomRates(params?: { room_id?: number }, force = false): Promise<{ items: AdminRoomRateItem[] }> {
    // API 075 documents no query parameters; filter client-side.
    const data = await fetchCatalogWithDeduplication('rates', async () => {
      const baseUrl = getApiBaseUrl();
      const res = await fetchWithAuth(`${baseUrl}/api/v1/admin/room-rates`, {
        method: 'GET',
      });
      return await handleResponse<{ items: AdminRoomRateItem[] }>(res, 'فشل جلب أسعار الغرف.');
    }, 10000, force);
    if (params?.room_id) {
      return {
        items: (data.items || []).filter(
          (rate) => Number(rate.room_id) === Number(params.room_id),
        ),
      };
    }
    return data;
  },

  /**
   * API 076 | إنشاء أسعار وتوافر الغرف | POST /api/v1/admin/room-rates
   */
  async createRoomRate(
    payload: Partial<AdminRoomRateItem> & {
      room_id: number;
      name: string;
      price_usd: number;
    },
  ): Promise<AdminRoomRateItem> {
    invalidateCatalogCache();
    const baseUrl = getApiBaseUrl();
    const body = pickFields(
      Object.fromEntries(
        Object.entries(payload).filter(([, v]) => v !== '' && v !== null),
      ) as Record<string, unknown>,
      ROOM_RATE_FIELDS,
    );

    const res = await fetchWithAuth(`${baseUrl}/api/v1/admin/room-rates`, {
      method: 'POST',
      body: JSON.stringify(body),
    });
    const data = await handleResponse<{ id: number } | number>(res, 'فشل إنشاء سعر الغرفة على الخادم.');
    const id = typeof data === 'object' && data !== null && 'id' in data ? data.id : (data as number);
    return { ...payload, id };
  },

  /**
   * API 077 | تعديل أسعار وتوافر الغرف | PATCH /api/v1/admin/room-rates/{record_id}
   */
  async updateRoomRate(recordId: number, payload: Partial<AdminRoomRateItem>): Promise<{ id: number }> {
    invalidateCatalogCache();
    const baseUrl = getApiBaseUrl();
    const res = await fetchWithAuth(`${baseUrl}/api/v1/admin/room-rates/${recordId}`, {
      method: 'PATCH',
      body: JSON.stringify(pickFields(payload as Record<string, unknown>, ROOM_RATE_FIELDS)),
    });
    return await handleResponse<{ id: number }>(res, 'فشل تعديل سعر الغرفة على الخادم.');
  },

  /**
   * API 078 | عرض الباقات والنقل والجولات والسيارات
   */
  async getServices(force = false): Promise<{ items: AdminServiceItem[] }> {
    return fetchCatalogWithDeduplication('services', async () => {
      const baseUrl = getApiBaseUrl();
      const res = await fetchWithAuth(`${baseUrl}/api/v1/admin/services`, {
        method: 'GET',
      });
      return await handleResponse<{ items: AdminServiceItem[] }>(res, 'فشل جلب قائمة الخدمات.');
    }, 10000, force);
  },

  /**
   * API 079 | إنشاء خدمة جديدة
   */
  async createService(
    payload: Partial<AdminServiceItem> & {
      name: string;
      service_type: 'package' | 'tour' | 'transfer' | 'car' | string;
      price_usd: number;
    },
  ): Promise<AdminServiceItem> {
    invalidateCatalogCache();
    const baseUrl = getApiBaseUrl();
    const res = await fetchWithAuth(`${baseUrl}/api/v1/admin/services`, {
      method: 'POST',
      body: JSON.stringify(pickFields(payload as Record<string, unknown>, SERVICE_FIELDS)),
    });
    const data = await handleResponse<{ id: number } | number>(res, 'فشل إنشاء الخدمة على الخادم.');
    const id = typeof data === 'object' && data !== null && 'id' in data ? data.id : (data as number);
    return { ...payload, id };
  },

  /**
   * API 080 | تعديل الباقات والنقل والجولات والسيارات | PATCH /api/v1/admin/services/{record_id}
   */
  async updateService(recordId: number, payload: Partial<AdminServiceItem>): Promise<{ id: number }> {
    invalidateCatalogCache();
    const baseUrl = getApiBaseUrl();
    const res = await fetchWithAuth(`${baseUrl}/api/v1/admin/services/${recordId}`, {
      method: 'PATCH',
      body: JSON.stringify(pickFields(payload as Record<string, unknown>, SERVICE_FIELDS)),
    });
    return await handleResponse<{ id: number }>(res, 'فشل تعديل بيانات الخدمة على الخادم.');
  },

  /**
   * API 180 | رفع وإرفاق صورة أو فيديو للخدمة | POST /api/v1/admin/services/{record_id}/media
   */
  async uploadServiceMedia(recordId: number, file: File | Blob, name?: string): Promise<unknown> {
    invalidateCatalogCache();
    const baseUrl = getApiBaseUrl();
    const form = new FormData();
    form.append('file', file);
    if (name) form.append('name', name);
    const res = await fetchWithAuth(`${baseUrl}/api/v1/admin/services/${recordId}/media`, {
      method: 'POST',
      body: form,
    });
    return await handleResponse<unknown>(res, 'فشل رفع صورة الخدمة على الخادم.');
  },

  /** API 161 | POST /api/v1/admin/hotels/{record_id}/media (multipart) */
  async uploadHotelMedia(recordId: number, file: File | Blob, name?: string): Promise<unknown> {
    invalidateCatalogCache();
    const form = new FormData();
    form.append('file', file);
    if (name) form.append('name', name.slice(0, 120));
    const res = await fetchWithAuth(
      `${getApiBaseUrl()}/api/v1/admin/hotels/${encodeURIComponent(recordId)}/media`,
      { method: 'POST', body: form },
    );
    return await handleResponse<unknown>(res, 'فشل رفع صورة الفندق على الخادم.');
  },

  /** API 162 | POST /api/v1/admin/rooms/{record_id}/media (multipart) */
  async uploadRoomMedia(recordId: number, file: File | Blob, name?: string): Promise<unknown> {
    invalidateCatalogCache();
    const form = new FormData();
    form.append('file', file);
    if (name) form.append('name', name.slice(0, 120));
    const res = await fetchWithAuth(
      `${getApiBaseUrl()}/api/v1/admin/rooms/${encodeURIComponent(recordId)}/media`,
      { method: 'POST', body: form },
    );
    return await handleResponse<unknown>(res, 'فشل رفع صورة الغرفة على الخادم.');
  },

  /**
   * API 181 | عرض أسعار السيارات حسب المدينة | GET /api/v1/admin/car-city-rates
   */
  async getCarCityRates(
    params?: { limit?: number; offset?: number },
    force = false
  ): Promise<{ items: AdminCarCityRateItem[] }> {
    const query = new URLSearchParams();
    if (params?.limit != null) query.set('limit', String(params.limit));
    if (params?.offset != null) query.set('offset', String(params.offset));
    const qs = query.toString();
    const cacheKey = `car_city_rates:${qs}`;
    return fetchCatalogWithDeduplication(cacheKey, async () => {
      const baseUrl = getApiBaseUrl();
      const url = `${baseUrl}/api/v1/admin/car-city-rates${qs ? `?${qs}` : ''}`;
      const res = await fetchWithAuth(url, { method: 'GET' });
      return await handleResponse<{ items: AdminCarCityRateItem[] }>(
        res,
        'فشل جلب أسعار السيارات حسب المدينة.'
      );
    }, 10000, force);
  },

  /**
   * API 182 | إنشاء أسعار السيارات حسب المدينة | POST /api/v1/admin/car-city-rates
   */
  async createCarCityRate(payload: {
    service_id: number;
    city: string;
    pickup_price_usd: number;
    roundtrip_price_usd: number;
    pickup_supplier_cost_usd: number;
    roundtrip_supplier_cost_usd: number;
    active?: boolean;
  }): Promise<AdminCarCityRateItem> {
    invalidateCatalogCache();
    const baseUrl = getApiBaseUrl();
    const res = await fetchWithAuth(`${baseUrl}/api/v1/admin/car-city-rates`, {
      method: 'POST',
      body: JSON.stringify(pickFields(payload as Record<string, unknown>, CAR_CITY_RATE_FIELDS)),
    });
    const data = await handleResponse<{ id: number } | number>(res, 'فشل إضافة سعر المدينة للسيارة.');
    const id = typeof data === 'object' && data !== null && 'id' in data ? data.id : (data as number);
    return { ...payload, id };
  },

  /**
   * API 183 | تعديل أسعار السيارات حسب المدينة | PATCH /api/v1/admin/car-city-rates/{record_id}
   */
  async updateCarCityRate(
    recordId: number,
    payload: Partial<AdminCarCityRateItem>
  ): Promise<{ id: number }> {
    invalidateCatalogCache();
    const baseUrl = getApiBaseUrl();
    const res = await fetchWithAuth(`${baseUrl}/api/v1/admin/car-city-rates/${recordId}`, {
      method: 'PATCH',
      body: JSON.stringify(pickFields(payload as Record<string, unknown>, CAR_CITY_RATE_FIELDS)),
    });
    return await handleResponse<{ id: number }>(res, 'فشل تعديل سعر المدينة للسيارة.');
  },

  /**
   * API 081 | عرض خيارات الخدمات
   */
  async getServiceOptions(force = false): Promise<{ items: AdminServiceOptionItem[] }> {
    return fetchCatalogWithDeduplication('service_options', async () => {
      const baseUrl = getApiBaseUrl();
      const res = await fetchWithAuth(`${baseUrl}/api/v1/admin/service-options`, {
        method: 'GET',
      });
      return await handleResponse<{ items: AdminServiceOptionItem[] }>(res, 'فشل جلب خيارات الخدمات.');
    }, 10000, force);
  },

  /**
   * API 082 | إنشاء خيارات الخدمات | POST /api/v1/admin/service-options
   */
  async createServiceOption(
    payload: Partial<AdminServiceOptionItem> & {
      service_id: number;
      name: string;
      price_usd: number;
      options?: Record<string, unknown>;
    },
  ): Promise<AdminServiceOptionItem> {
    invalidateCatalogCache();
    const baseUrl = getApiBaseUrl();
    const res = await fetchWithAuth(`${baseUrl}/api/v1/admin/service-options`, {
      method: 'POST',
      body: JSON.stringify(pickFields(payload as Record<string, unknown>, SERVICE_OPTION_FIELDS)),
    });
    const data = await handleResponse<{ id: number } | number>(res, 'فشل إنشاء خيار الخدمة على الخادم.');
    const id = typeof data === 'object' && data !== null && 'id' in data ? data.id : (data as number);
    return { ...payload, id };
  },

  /**
   * API 083 | تعديل خيارات الخدمات | PATCH /api/v1/admin/service-options/{record_id}
   */
  async updateServiceOption(recordId: number, payload: Partial<AdminServiceOptionItem>): Promise<{ id: number }> {
    invalidateCatalogCache();
    const baseUrl = getApiBaseUrl();
    const res = await fetchWithAuth(`${baseUrl}/api/v1/admin/service-options/${recordId}`, {
      method: 'PATCH',
      body: JSON.stringify(pickFields(payload as Record<string, unknown>, SERVICE_OPTION_FIELDS)),
    });
    return await handleResponse<{ id: number }>(res, 'فشل تعديل خيار الخدمة على الخادم.');
  },

};
