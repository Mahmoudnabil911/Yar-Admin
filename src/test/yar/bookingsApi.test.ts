import { describe, it, expect, vi, beforeEach } from 'vitest';
import { bookingsApi } from '@/yar/services/api/bookingsApi';

describe('bookingsApi client (API 038, 039, 040, 041, 042)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('lists bookings with pagination parameters (API 038)', async () => {
    const mockBookingsData = {
      items: [
        {
          id: 101,
          reference: 'YAR-2026-001',
          service_type: 'hotel',
          state: 'confirmed',
          total_iqd: 250000,
          currency: 'IQD',
          customer_name: 'Ali Ahmed',
        },
      ],
      total: 1,
    };

    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        success: true,
        data: mockBookingsData,
        message: { ar: 'تمت العملية بنجاح', en: 'Operation completed' },
        error: null,
      }),
    });

    const res = await bookingsApi.listBookings({ limit: 20, offset: 0 });
    expect(res.items).toHaveLength(1);
    expect(res.items[0].reference).toBe('YAR-2026-001');
    expect(global.fetch).toHaveBeenCalledWith(
      expect.stringContaining('/api/v1/bookings?limit=20&offset=0'),
      expect.any(Object)
    );
  });

  it('creates an idempotent booking with request_key (API 039)', async () => {
    const mockCreated = {
      id: 102,
      reference: 'YAR-BK-102',
      service_type: 'hotel',
      state: 'pending',
      total_iqd: 150000,
      currency: 'IQD',
    };

    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 201,
      json: async () => ({
        success: true,
        data: mockCreated,
        message: { ar: 'تم إنشاء الحجز بنجاح', en: 'Booking created' },
        error: null,
      }),
    });

    const res = await bookingsApi.createBooking({
      service_type: 'hotel',
      customer_id: 27,
      quantity: 1,
      adults: 2,
      children: 0,
      hotel_rate_id: 17,
      checkin: '2026-12-24',
      checkout: '2026-12-29',
      passenger_details: [
        { first_name: 'Ali', last_name: 'Ahmed', nationality: 'IQ', date_of_birth: '1990-01-01', gender: 'male', relationship: 'self' },
        { first_name: 'Sara', last_name: 'Ahmed', nationality: 'IQ', date_of_birth: '1992-02-02', gender: 'female', relationship: 'spouse' },
      ],
    });

    expect(res.id).toBe(102);
    expect(res.state).toBe('pending');
    expect(global.fetch).toHaveBeenCalledWith(
      expect.stringContaining('/api/v1/bookings'),
      expect.objectContaining({
        method: 'POST',
        headers: expect.objectContaining({
          'Idempotency-Key': expect.any(String),
        }),
      })
    );
    const [, init] = (global.fetch as any).mock.calls[0];
    const body = JSON.parse(init.body);
    // Amended API 039 hotel contract: hotel_rate_id only (no service_id),
    // quantity = rooms, checkin/checkout, request_key matches the header.
    expect(body).toEqual({
      request_key: init.headers['Idempotency-Key'],
      service_type: 'hotel',
      customer_id: 27,
      quantity: 1,
      adults: 2,
      children: 0,
      passenger_details: [
        { first_name: 'Ali', last_name: 'Ahmed', nationality: 'IQ', date_of_birth: '1990-01-01', gender: 'male', relationship: 'self' },
        { first_name: 'Sara', last_name: 'Ahmed', nationality: 'IQ', date_of_birth: '1992-02-02', gender: 'female', relationship: 'spouse' },
      ],
      hotel_rate_id: 17,
      checkin: '2026-12-24',
      checkout: '2026-12-29',
    });
  });

  it('sends only the amended API 039 fields per service_type (API 039)', async () => {
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 201,
      json: async () => ({
        success: true,
        data: { id: 103, reference: 'YAR-BK-103', service_type: 'package', state: 'pending', total_iqd: 1000, currency: 'IQD' },
        message: { ar: 'تم إنشاء الحجز بنجاح', en: 'Booking created' },
        error: null,
      }),
    });
    const passenger = { first_name: 'Ali', last_name: 'Ahmed', nationality: 'IQ', date_of_birth: '1990-01-01', gender: 'male', relationship: 'self', phone: '07700000000' };

    // Package: quantity = adults + children, service_option_id, no dates;
    // stray fields and passenger phone never reach the server.
    await bookingsApi.createBooking({
      service_type: 'package',
      customer_id: 27,
      quantity: 3,
      adults: 2,
      children: 1,
      service_id: 5,
      service_option_id: 9,
      passenger_details: [passenger, passenger, passenger],
      checkin: '2026-12-24',
      departure_at: '2026-12-24T09:00:00+03:00',
      hotel_rate_id: 17,
    } as never);
    let body = JSON.parse((global.fetch as any).mock.calls[0][1].body);
    expect(Object.keys(body).sort()).toEqual([
      'adults', 'children', 'customer_id', 'passenger_details', 'quantity',
      'request_key', 'service_id', 'service_option_id', 'service_type',
    ]);
    expect(body.passenger_details).toHaveLength(3);
    expect(body.passenger_details[0]).not.toHaveProperty('phone');

    // Tour/transfer keep departure_at with offset; car keeps its fields
    // and return_at, but no departure_at/checkin/checkout.
    await bookingsApi.createBooking({
      service_type: 'tour', customer_id: 27, quantity: 1, adults: 1, children: 0,
      service_id: 6, departure_at: '2026-12-24T09:00:00+03:00',
      passenger_details: [passenger], service_option_id: 9, return_at: '2026-12-25T09:00:00+03:00',
    } as never);
    body = JSON.parse((global.fetch as any).mock.calls[1][1].body);
    expect(body.departure_at).toBe('2026-12-24T09:00:00+03:00');
    expect(body).not.toHaveProperty('service_option_id');
    expect(body).not.toHaveProperty('return_at');

    await bookingsApi.createBooking({
      service_type: 'car', customer_id: 27, quantity: 1, adults: 1, children: 0,
      service_id: 7, car_city: 'Baghdad', car_trip_type: 'roundtrip', car_rate_id: 3,
      return_at: '2026-12-25T09:00:00+03:00', passenger_details: [passenger],
      departure_at: '2026-12-24T09:00:00+03:00', checkin: '2026-12-24', checkout: '2026-12-25',
    } as never);
    body = JSON.parse((global.fetch as any).mock.calls[2][1].body);
    expect(body).toMatchObject({ car_city: 'Baghdad', car_trip_type: 'roundtrip', car_rate_id: 3, return_at: '2026-12-25T09:00:00+03:00' });
    expect(body).not.toHaveProperty('departure_at');
    expect(body).not.toHaveProperty('checkin');
    expect(body).not.toHaveProperty('checkout');
  });

  it('fetches single booking details (API 040)', async () => {
    const mockDetail = {
      id: 101,
      reference: 'YAR-2026-001',
      service_type: 'hotel',
      state: 'confirmed',
      total_iqd: 250000,
      currency: 'IQD',
    };

    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        success: true,
        data: mockDetail,
        message: { ar: 'تمت العملية بنجاح', en: 'Operation completed' },
        error: null,
      }),
    });

    const res = await bookingsApi.getBooking(101);
    expect(res.id).toBe(101);
    expect(res.state).toBe('confirmed');
    expect(global.fetch).toHaveBeenCalledWith(
      expect.stringContaining('/api/v1/bookings/101'),
      expect.any(Object)
    );
  });

  it('cancels an unissued booking (API 041)', async () => {
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        success: true,
        data: { id: 101, state: 'cancelled' },
        message: { ar: 'تم الإلغاء بنجاح', en: 'Cancelled' },
        error: null,
      }),
    });

    const res = await bookingsApi.cancelBooking(101, 'طلب العميل');
    expect(res.state).toBe('cancelled');
    expect(global.fetch).toHaveBeenCalledWith(
      expect.stringContaining('/api/v1/bookings/101/cancel'),
      expect.objectContaining({
        method: 'POST',
      })
    );
  });

  it('assigns booking to staff (API 042)', async () => {
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        success: true,
        data: { id: 101, assigned_to: 5 },
        message: { ar: 'تم التعيين بنجاح', en: 'Assigned' },
        error: null,
      }),
    });

    const res = await bookingsApi.assignBooking(101, 5);
    expect(res.assigned_to).toBe(5);
    expect(global.fetch).toHaveBeenCalledWith(
      expect.stringContaining('/api/v1/bookings/101/assign'),
      expect.objectContaining({
        method: 'PATCH',
      })
    );
  });
});

describe('bookingsApi.mapRecordToRow honesty', () => {
  const base = {
    id: 55,
    reference: 'YAR-BK-55',
    service_type: 'hotel',
    state: 'pending',
    total_iqd: 100000,
    currency: 'IQD' as const,
  };

  it('never invents a booking date from fx_date or today', () => {
    const row = bookingsApi.mapRecordToRow({ ...base, fx_date: '2026-12-20' } as never);
    expect(row.date).toBe('');
  });

  it('uses created_at when the server sends it', () => {
    const row = bookingsApi.mapRecordToRow({ ...base, created_at: '2026-12-19T10:00:00' } as never);
    expect(row.date).toBe('2026-12-19');
  });

  it('does not label the booking id as a customer id', () => {
    const row = bookingsApi.mapRecordToRow({ ...base } as never);
    expect(row.customer).toBe('عميل غير محدد');
  });

  it('a zero-total booking is not automatically paid', () => {
    const row = bookingsApi.mapRecordToRow({ ...base, total_iqd: 0, collected_iqd: 0, due_iqd: 0 } as never);
    expect(row.payment).toBe('pending');
  });

  it('unknown server state and missing service type pass through', () => {
    const row = bookingsApi.mapRecordToRow({ ...base, state: 'on_hold', service_type: undefined } as never);
    expect(row.status).toBe('on_hold');
    expect(row.service).toBe('');
  });

  it('keeps supplier cost labelled USD next to the IQD total', () => {
    const row = bookingsApi.mapRecordToRow({ ...base, supplier_cost_usd: 70 } as never);
    expect(row.pricing?.cost).toBe(70);
    expect((row.pricing as { costCurrency?: string })?.costCurrency).toBe('USD');
    expect(row.pricing?.currency).toBe('IQD');
  });
});
