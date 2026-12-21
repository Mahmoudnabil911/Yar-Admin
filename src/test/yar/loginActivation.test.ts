import { describe, expect, it, vi } from 'vitest';
import { runActivationFlow } from '@/yar/auth/LoginScreen';
import { authApi } from '@/yar/services/api/authApi';

describe('dashboard account activation flow', () => {
  it('reports a post-activation sign-in failure separately from activation', async () => {
    const loginError = Object.assign(new Error('Invalid credentials'), {
      ar: 'بيانات الدخول غير صحيحة',
      en: 'Invalid credentials',
      code: 'invalid_credentials',
      status: 401,
    });
    const verifyOtp = vi.fn().mockResolvedValue(true);
    const signIn = vi.fn().mockRejectedValue(loginError);

    await expect(runActivationFlow({
      phone: '+201012345678',
      code: '123456',
      password: 'wrong-password',
      verifyOtp,
      signIn,
    })).resolves.toEqual({ status: 'login-failed', error: loginError });
    expect(verifyOtp).toHaveBeenCalledWith('+201012345678', '123456');
    expect(signIn).toHaveBeenCalledWith('+201012345678', 'wrong-password');
  });

  it('does not attempt sign-in when OTP verification fails', async () => {
    const verifyOtp = vi.fn().mockRejectedValue(new Error('Invalid or expired OTP'));
    const signIn = vi.fn();

    await expect(runActivationFlow({
      phone: '+201012345678',
      code: '123456',
      password: 'password1234',
      verifyOtp,
      signIn,
    })).rejects.toThrow('Invalid or expired OTP');
    expect(signIn).not.toHaveBeenCalled();
  });

  it('activates without automatic sign-in when no password was entered', async () => {
    const verifyOtp = vi.fn().mockResolvedValue(true);
    const signIn = vi.fn();

    await expect(runActivationFlow({
      phone: '+201012345678',
      code: '123456',
      password: '',
      verifyOtp,
      signIn,
    })).resolves.toEqual({ status: 'activated' });
    expect(signIn).not.toHaveBeenCalled();
  });

  it('sends API 005 resend with the same E.164 phone used at staff creation', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      status: 200,
      ok: true,
      json: async () => ({
        success: true,
        data: { request_accepted: true },
        message: { ar: 'تمت العملية بنجاح', en: 'Operation completed' },
        error: null,
      }),
    } as Response);

    // Selector-local, local-with-zero and E.164 input all send one form.
    await authApi.requestOtp('1012345678');
    await authApi.requestOtp('01012345678');
    await authApi.requestOtp('+201012345678');
    for (const call of fetchSpy.mock.calls) {
      expect(call[0]).toContain('/api/v1/auth/otp/request');
      expect(call[1]).toMatchObject({
        method: 'POST',
        body: JSON.stringify({ phone: '+201012345678' }),
      });
    }
    fetchSpy.mockRestore();
  });

  it('sends the API 006 phone/code contract and rejects verified=false', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce({
      status: 200,
      ok: true,
      json: async () => ({
        success: true,
        data: { verified: false },
        message: { ar: 'تمت العملية بنجاح', en: 'Operation completed' },
        error: null,
      }),
    } as Response);

    await expect(authApi.verifyOtp('+201012345678', '123456')).rejects.toMatchObject({
      code: 'invalid_otp',
      ar: 'رمز التحقق غير صحيح أو منتهي.',
    });
    expect(fetchSpy).toHaveBeenCalledWith(
      expect.stringContaining('/api/v1/auth/otp/verify'),
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({ phone: '+201012345678', code: '123456' }),
      }),
    );
    fetchSpy.mockRestore();
  });
});
