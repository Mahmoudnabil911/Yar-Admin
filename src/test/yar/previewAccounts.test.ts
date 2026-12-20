import { beforeEach, it, expect, vi } from 'vitest';
import * as R from '@/yar/accounts/repository';

beforeEach(() => { localStorage.clear(); vi.restoreAllMocks(); });

it('has no local sign-in aliases: login goes to the server only', async () => {
  vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('offline'));
  await expect(R.login('admin', '123456789')).rejects.toThrow();
  await expect(R.login('booking', '123456789')).rejects.toThrow();
  expect(R.currentAccount()).toBeNull();
  expect(localStorage.getItem(R.ACCOUNT_KEY)).toBeNull();
});

it('session profile comes from the server user only', () => {
  const admin = R.syncUserSession({ id: 1, name: 'مدير النظام', phone: '+9647831400500', role: 'admin' });
  expect(admin?.role).toBe('admin');
  expect(admin?.mustChangePassword).toBe(false);
  R.logout();
  const employee = R.syncUserSession({ id: 2, name: 'موظف الحجوزات', phone: '+9647701234567', role: 'booking_employee' });
  expect(employee?.role).toBe('booking_employee');
  expect(localStorage.getItem(R.ACCOUNT_KEY)).toBeNull();
});
