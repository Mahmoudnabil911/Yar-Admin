import { describe, it, expect } from 'vitest';
import { COUNTRIES, findCountry, filterCountries } from '@/yar/accounts/countries';
import { localPhoneValue, normalizePhone, normalizePhoneAuto, phoneDialCode } from '@/yar/accounts/phone';
import { formatInternationalPhone, isVerificationRequiredError } from '@/yar/auth/LoginScreen';

describe('Country code and flag registry', () => {
  it('only includes Iraq (+964), Egypt (+20) and Iran (+98)', () => {
    expect(COUNTRIES).toHaveLength(3);
    expect(COUNTRIES.map(c => c.iso)).toEqual(['IQ', 'EG', 'IR']);
    expect(COUNTRIES.map(c => c.code)).toEqual(['+964', '+20', '+98']);
  });

  it('MUST NOT include Israel (IL / +972) anywhere in the list', () => {
    const israelByIso = COUNTRIES.find(c => c.iso === 'IL');
    const israelByCode = COUNTRIES.find(c => c.code === '+972');
    const israelByName = COUNTRIES.find(c => c.name.includes('إسرائيل') || c.nameEn.toLowerCase().includes('israel'));

    expect(israelByIso).toBeUndefined();
    expect(israelByCode).toBeUndefined();
    expect(israelByName).toBeUndefined();
  });

  it('finds country correctly by code or ISO, defaulting to Iraq', () => {
    expect(findCountry('+98').iso).toBe('IR');
    expect(findCountry('IR').code).toBe('+98');
    expect(findCountry('').iso).toBe('IQ');
    expect(findCountry(null).iso).toBe('IQ');
  });

  it('filters countries by dial code with or without plus sign', () => {
    const byPlus = filterCountries('+964');
    expect(byPlus.map(c => c.iso)).toContain('IQ');

    const withoutPlus = filterCountries('964');
    expect(withoutPlus.map(c => c.iso)).toContain('IQ');

    const iranByCode = filterCountries('98');
    expect(iranByCode.map(c => c.iso)).toContain('IR');
  });

  it('filters countries by Arabic and English names', () => {
    const iraqAr = filterCountries('عراق');
    expect(iraqAr.map(c => c.iso)).toContain('IQ');

    const iranAr = filterCountries('إيران');
    expect(iranAr.map(c => c.iso)).toContain('IR');

    const iranEn = filterCountries('iran');
    expect(iranEn.map(c => c.iso)).toContain('IR');
  });

  it('filters countries by ISO code', () => {
    const iran = filterCountries('IR');
    expect(iran.map(c => c.iso)).toContain('IR');
  });

  it('never returns Israel when searching', () => {
    expect(filterCountries('israel')).toHaveLength(0);
    expect(filterCountries('إسرائيل')).toHaveLength(0);
    expect(filterCountries('972')).toHaveLength(0);
    expect(filterCountries('+972')).toHaveLength(0);
    expect(filterCountries('IL')).toHaveLength(0);
  });

  describe('formatInternationalPhone', () => {
    it('formats phone numbers into standard E.164 without spaces or leading zero', () => {
      expect(formatInternationalPhone('+20', '1027197422')).toBe('+201027197422');
      expect(formatInternationalPhone('+20', '01027197422')).toBe('+201027197422');
      expect(formatInternationalPhone('+20', '010 2719 7422')).toBe('+201027197422');
      expect(formatInternationalPhone('+964', '0783 140 0500')).toBe('+9647831400500');
      expect(formatInternationalPhone('+964', '+9647831400500')).toBe('+9647831400500');
      expect(formatInternationalPhone('+20', '+20 1027197422')).toBe('+201027197422');
      // Regression: bare dial code must not be prefixed a second time.
      expect(formatInternationalPhone('+20', '201027197422')).toBe('+201027197422');
      expect(formatInternationalPhone('+964', '9647831400500')).toBe('+9647831400500');
      expect(formatInternationalPhone('+20', '+201014861696')).toBe('+201014861696');
    });
  });

  describe('localPhoneValue shown next to the country selector', () => {
    it('strips a stored or pasted dial code so it never appears twice', () => {
      expect(localPhoneValue('+201014861696', '+20')).toBe('1014861696');
      expect(localPhoneValue('+20 101 486 1696', '+20')).toBe('1014861696');
      expect(localPhoneValue('201014861696', '+20')).toBe('1014861696');
      expect(localPhoneValue('00201014861696', '+20')).toBe('1014861696');
      expect(localPhoneValue('+9647831400500', '+964')).toBe('7831400500');
      expect(localPhoneValue('+989123456789', '+98')).toBe('9123456789');
    });

    it('leaves plain local input untouched while typing', () => {
      expect(localPhoneValue('1014861696', '+20')).toBe('1014861696');
      expect(localPhoneValue('01014861696', '+20')).toBe('01014861696');
      expect(localPhoneValue('101', '+20')).toBe('101');
      expect(localPhoneValue('', '+20')).toBe('');
    });

    it('round-trips display value back to a single E.164 code', () => {
      const shown = localPhoneValue('+201014861696', '+20');
      expect(normalizePhone(shown, '+20')).toBe('+201014861696');
      expect(phoneDialCode('+201014861696')).toBe('+20');
      expect(phoneDialCode('1014861696')).toBeNull();
    });
  });

  describe('normalizePhoneAuto shared by staff creation and OTP resend', () => {
    it('produces one E.164 form from every accepted input shape', () => {
      for (const input of ['1012345678', '01012345678', '0101 234 5678', '+201012345678', '201012345678', '00201012345678']) {
        expect(normalizePhoneAuto(input)).toBe('+201012345678');
      }
      for (const input of ['7831400500', '07831400500', '+9647831400500', '9647831400500']) {
        expect(normalizePhoneAuto(input)).toBe('+9647831400500');
      }
      expect(() => normalizePhoneAuto('101234567')).toThrow();
      expect(() => normalizePhoneAuto('01312345678')).toThrow();
    });
  });

  describe('normalizePhone for Iraq (+964), Egypt (+20) and Iran (+98)', () => {
    it('validates Egyptian mobile numbers (10 digits starting 10/11/12/15, or 11 with leading 0)', () => {
      expect(normalizePhone('0101 234 5678', '+20')).toBe('+201012345678');
      expect(normalizePhone('1012345678', '+20')).toBe('+201012345678');
      expect(normalizePhone('+201512345678', '+20')).toBe('+201512345678');
      expect(normalizePhone('201112345678', '+20')).toBe('+201112345678');
      expect(() => normalizePhone('01312345678', '+20')).toThrow();
      expect(() => normalizePhone('0101234567', '+20')).toThrow();
    });

    it('validates Iraqi mobile numbers (10 digits starting 73-79, or 11 with leading 0)', () => {
      expect(normalizePhone('0783 140 0500', '+964')).toBe('+9647831400500');
      expect(normalizePhone('7831400500', '+964')).toBe('+9647831400500');
      expect(() => normalizePhone('07123456789', '+964')).toThrow();
      expect(() => normalizePhone('0783140050', '+964')).toThrow();
    });

    it('validates Iranian mobile numbers (10 digits starting 9, or 11 with leading 0)', () => {
      expect(normalizePhone('0912 345 6789', '+98')).toBe('+989123456789');
      expect(normalizePhone('9123456789', '+98')).toBe('+989123456789');
      expect(normalizePhone('989123456789', '+98')).toBe('+989123456789');
      expect(() => normalizePhone('08123456789', '+98')).toThrow();
      expect(() => normalizePhone('0912345678', '+98')).toThrow();
    });
  });
});



describe('unverified staff login flow', () => {
  it('routes verification errors to the OTP screen', () => {
    expect(isVerificationRequiredError({ status: 403, code: 'forbidden_role', en: 'Insufficient permission / phone not verified' })).toBe(true);
    expect(isVerificationRequiredError({ code: 'verification_required' })).toBe(true);
    expect(isVerificationRequiredError({ status: 401, code: 'invalid_credentials', en: 'Invalid credentials' })).toBe(false);
  });
});
