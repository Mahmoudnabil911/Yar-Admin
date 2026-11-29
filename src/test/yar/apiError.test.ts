import { describe, it, expect } from 'vitest';
import {
  ApiAuthError,
  parseApiResponse,
  extractApiError,
  normalizeFetchError,
  getApiErrorMessage,
} from '../../yar/services/api/apiError';
import { errorText } from '../../yar/accounts/AccountUI';

describe('Backend Error Message Extraction & Formatting', () => {
  it('preserves bilingual message object { ar, en }', async () => {
    const res = new Response(
      JSON.stringify({
        success: false,
        message: {
          ar: 'لا تملك صلاحية تنفيذ هذا الإجراء.',
          en: 'You do not have permission to perform this action.',
        },
        error: { code: 'forbidden' },
      }),
      { status: 403, headers: { 'Content-Type': 'application/json' } }
    );

    await expect(parseApiResponse(res, 'fallback')).rejects.toMatchObject({
      ar: 'لا تملك صلاحية تنفيذ هذا الإجراء.',
      en: 'You do not have permission to perform this action.',
      code: 'forbidden',
      status: 403,
    });
  });

  it('preserves plain string message in response.message', async () => {
    const res = new Response(
      JSON.stringify({
        success: false,
        message: 'You do not have permission to perform this action.',
      }),
      { status: 403, headers: { 'Content-Type': 'application/json' } }
    );

    try {
      await parseApiResponse(res, 'Generic fallback');
      expect.unreachable('Should have thrown');
    } catch (err) {
      expect(err).toBeInstanceOf(ApiAuthError);
      expect(getApiErrorMessage(err, 'en')).toBe('You do not have permission to perform this action.');
      expect(getApiErrorMessage(err, 'ar')).toBe('You do not have permission to perform this action.');
    }
  });

  it('extracts nested response.data.message and response.data.error', () => {
    const err1 = extractApiError(
      { success: false, data: { message: 'Room is no longer available' } },
      409,
      'fallback'
    );
    expect(err1.en).toBe('Room is no longer available');
    expect(err1.ar).toBe('Room is no longer available');

    const err2 = extractApiError(
      { success: false, data: { error: 'Insufficient supplier balance' } },
      422,
      'fallback'
    );
    expect(err2.en).toBe('Insufficient supplier balance');
  });

  it('extracts field validation errors from response.errors object and array', () => {
    const errObj = extractApiError(
      {
        success: false,
        errors: {
          phone: ['رقم الهاتف غير صالح'],
          amount_iqd: ['المبلغ يجب أن يكون أكبر من صفر'],
        },
      },
      422,
      'fallback'
    );
    expect(errObj.fieldErrors).toEqual({
      phone: 'رقم الهاتف غير صالح',
      amount_iqd: 'المبلغ يجب أن يكون أكبر من صفر',
    });
    expect(errObj.ar).toContain('رقم الهاتف غير صالح');

    const errArr = extractApiError(
      {
        detail: [{ loc: ['body', 'email'], msg: 'Invalid email address' }],
      },
      422,
      'fallback'
    );
    expect(errArr.fieldErrors).toEqual({ email: 'Invalid email address' });
    expect(errArr.en).toContain('Invalid email address');
  });

  it('reads plain-text error responses without replacing with generic parse error', async () => {
    const res = new Response('Too many requests from this IP', {
      status: 429,
      headers: { 'Content-Type': 'text/plain' },
    });

    await expect(parseApiResponse(res, 'fallback')).rejects.toMatchObject({
      ar: 'Too many requests from this IP',
      en: 'Too many requests from this IP',
      status: 429,
    });
  });

  it('never exposes HTML or stack traces to end users', async () => {
    const res = new Response(
      '<!DOCTYPE html><html><body>Traceback (most recent call last): File "app.py"</body></html>',
      { status: 500, headers: { 'Content-Type': 'text/html' } }
    );

    await expect(parseApiResponse(res, 'تعذر إتمام الطلب.', 'Request failed.')).rejects.toMatchObject({
      ar: 'تعذر إتمام الطلب.',
      en: 'Request failed.',
      status: 500,
    });
  });

  it('normalizes network and timeout errors separately', () => {
    const abortErr = new DOMException('The operation was aborted', 'AbortError');
    const timeoutApiErr = normalizeFetchError(abortErr);
    expect(timeoutApiErr.code).toBe('timeout');
    expect(timeoutApiErr.status).toBe(408);

    const netErr = new TypeError('Failed to fetch');
    const netApiErr = normalizeFetchError(netErr);
    expect(netApiErr.code).toBe('network_error');
    expect(netApiErr.status).toBe(0);
  });

  it('errorText does not override specific backend messages on conflict or invalid_request', () => {
    const err = new ApiAuthError(
      'رقم الهاتف مستخدم لحساب موظف آخر.',
      'Phone is already used by another staff member.',
      'conflict',
      409
    );
    expect(errorText(err, 'ar')).toBe('رقم الهاتف مستخدم لحساب موظف آخر.');
    expect(errorText(err, 'en')).toBe('Phone is already used by another staff member.');
  });
});

