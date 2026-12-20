import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as R from '@/yar/accounts/repository.js';

beforeEach(() => { localStorage.clear(); vi.restoreAllMocks(); });

const signInAdmin = () => R.syncUserSession({ id: 1, name: 'Administrator', phone: '+9647831400500', role: 'admin' });
const signInEmployee = () => R.syncUserSession({ id: 2, name: 'Booking Employee', phone: '+9647701234567', role: 'booking_employee' });

describe('server-backed accounts and recovery', () => {
  it('keeps only the server session profile, never local account records', () => {
    signInAdmin();
    expect(R.currentAccount()?.id).toBe('1');
    expect(R.currentAccount()?.role).toBe('admin');
    expect(localStorage.getItem(R.ACCOUNT_KEY)).toBeNull();
    R.logout();
    expect(R.currentAccount()).toBeNull();
  });

  it('does not accept email login', async () => {
    await expect(R.login('admin@example.local', 'ValidPassword12')).rejects.toThrow('mobile number');
  });

  it('login without a server response never creates a session', async () => {
    vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('offline'));
    await expect(R.login('07831400500', 'ValidPassword12')).rejects.toThrow();
    expect(R.currentAccount()).toBeNull();
    expect(localStorage.getItem(R.ACCOUNT_KEY)).toBeNull();
  });

  it('never elevates a customer to an admin session', () => {
    expect(R.syncUserSession({ id: 3, name: 'Customer', phone: '+9647700000000', role: 'customer' })).toBeNull();
    expect(R.currentAccount()).toBeNull();
  });

  it('synchronous lists are explicitly empty; server lists load via API 092/207', () => {
    signInAdmin();
    expect(R.listUsers()).toEqual([]);
    expect(R.listRequests()).toEqual([]);
    expect(R.listAudit()).toEqual([]);
    expect(R.notifications()).toEqual([]);
    expect(R.legacyUsers()).toEqual([]);
  });

  it('allows only an administrator to save accounts', async () => {
    signInEmployee();
    await expect(R.saveUser({ name: 'New User', role: 'booking_employee', status: 'active' })).rejects.toThrow('Access denied');
  });

  it('requires a phone for account creation', async () => {
    signInAdmin();
    await expect(R.saveUser(
      { name: 'Missing Phone', role: 'booking_employee', status: 'active' },
      'InitialPassword12', 'InitialPassword12',
    )).rejects.toThrow('mobile number');
  });

  it('admin reset of another user is unavailable without an endpoint', async () => {
    signInAdmin();
    await expect(R.resetUser('2', 'TemporaryPassword12', 'TemporaryPassword12')).rejects.toThrow('غير متاح حاليًا');
    await expect(R.resolveReset('r1', 'TemporaryPassword12', 'TemporaryPassword12')).rejects.toThrow('غير متاح حاليًا');
  });

  it('passwords are never hashed or stored in the browser', async () => {
    await expect(R.hashPassword('EmployeePassword12')).rejects.toThrow('غير متاح حاليًا');
    signInAdmin();
    expect(JSON.stringify(localStorage)).not.toContain('EmployeePassword12');
  });
});
