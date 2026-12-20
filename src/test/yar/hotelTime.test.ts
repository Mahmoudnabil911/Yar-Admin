import { describe, expect, it } from 'vitest';
import { normalizeHotelTime } from '../../yar/services/hotelTime';

describe('normalizeHotelTime', () => {
  it('turns bare hour numbers seen from the server into HH:mm', () => {
    expect(normalizeHotelTime(1)).toBe('01:00');
    expect(normalizeHotelTime(11)).toBe('11:00');
    expect(normalizeHotelTime('14')).toBe('14:00');
  });
  it('turns decimal hours into HH:mm', () => {
    expect(normalizeHotelTime(14.5)).toBe('14:30');
  });
  it('pads and trims HH:mm strings', () => {
    expect(normalizeHotelTime('9:05')).toBe('09:05');
    expect(normalizeHotelTime('14:00:00')).toBe('14:00');
  });
  it('converts 12-hour text', () => {
    expect(normalizeHotelTime('2:30 PM')).toBe('14:30');
    expect(normalizeHotelTime('12:00 AM')).toBe('00:00');
  });
  it('returns empty for missing or invalid values instead of inventing a time', () => {
    expect(normalizeHotelTime(false)).toBe('');
    expect(normalizeHotelTime(null)).toBe('');
    expect(normalizeHotelTime(undefined)).toBe('');
    expect(normalizeHotelTime('')).toBe('');
    expect(normalizeHotelTime('25:00')).toBe('');
    expect(normalizeHotelTime(99)).toBe('');
    expect(normalizeHotelTime('whenever')).toBe('');
  });
});
