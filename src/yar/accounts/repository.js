// Server-backed account session for the admin dashboard.
//
// Accounts, roles and permissions live on the backend only:
// - sign-in: API 004, current user: API 012, sign-out: API 011
// - staff/admin accounts: API 092 (list), 093 (create), 094 (update)
// - account audit: API 207, notifications: API 124-125
// - password change: API 208, password recovery: API 008 + 007
// The only thing kept in localStorage is the login session profile
// (who is signed in, with the role the server reported). No local
// accounts, credentials, notifications or audit records are stored.
import { iraqiPhone } from './phone';
import { authApi, clearStoredTokens, getAccessToken } from '../services/api/authApi';
import { usersAdminApi } from '../services/api/usersAdminApi';
import { purgeLegacyBusinessData } from '../services/storage/unavailable';

export { authApi };
// Legacy key name kept only so older imports keep resolving; account
// records are never written under it any more (and old copies are purged).
export const ACCOUNT_KEY = 'YAR_ADMIN_ACCOUNTS_V2';
const SESSION_KEY = 'YAR_ADMIN_SESSION_V1';
const listeners = new Set();
const emit = () => listeners.forEach(f => f());
export const subscribeAccounts = f => { listeners.add(f); return () => listeners.delete(f); };
if (typeof window !== 'undefined') window.addEventListener('storage', e => { if (e.key === SESSION_KEY) emit(); });
purgeLegacyBusinessData();

const norm = s => String(s || '').trim().toLowerCase();
const unavailable = detail => {
  const error = new Error(`غير متاح حاليًا: ${detail}`);
  error.code = 'unavailable';
  return error;
};

export function passwordPolicy(password) {
  if (!password || password.length < 10 || !/[a-zA-Z]/.test(password) || !/\d/.test(password)) {
    throw new Error('Use at least 10 characters, including a letter and a number.');
  }
}

// Kept for compatibility with older imports. Passwords are verified by
// the server (API 004); the dashboard never hashes or stores credentials.
export async function hashPassword() {
  throw unavailable('كلمات المرور تُدار على الخادم فقط.');
}

function sessionProfile(apiUser) {
  const role = apiUser?.role === 'admin' ? 'admin'
    : apiUser?.role === 'booking_employee' ? 'booking_employee' : null;
  if (!apiUser?.id || !role) return null;
  const phone = typeof apiUser.phone === 'string' && apiUser.phone !== 'false' ? apiUser.phone : '';
  return {
    id: String(apiUser.id),
    staffId: String(apiUser.id),
    name: apiUser.name || '',
    username: '',
    email: typeof apiUser.email === 'string' && apiUser.email !== 'false' ? apiUser.email : '',
    phone,
    phoneE164: phone,
    phoneReviewRequired: !phone,
    role,
    status: apiUser.active === false ? 'inactive' : 'active',
    mustChangePassword: false,
    sessionVersion: 1,
    expiresAt: Date.now() + 12 * 3600000,
  };
}

export function syncUserSession(apiUser) {
  const profile = sessionProfile(apiUser);
  if (!profile || profile.status !== 'active') return null;
  const existing = currentAccount();
  if (existing && existing.id === profile.id && existing.name === profile.name && existing.role === profile.role) {
    return existing;
  }
  try { localStorage.setItem(SESSION_KEY, JSON.stringify(profile)); } catch { /* session stays in tokens only */ }
  emit();
  return currentAccount();
}

export function currentAccount() {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const profile = JSON.parse(raw);
    if (!profile?.id || !['admin', 'booking_employee'].includes(profile.role)) return null;
    if (profile.status !== 'active' || Date.now() > profile.expiresAt) return null;
    return { ...profile, staffId: String(profile.id) };
  } catch {
    return null;
  }
}

function requireUser(admin = false) {
  const u = currentAccount();
  if (!u || u.mustChangePassword || (admin && u.role !== 'admin')) throw new Error('Access denied.');
  return u;
}

// Assignable staff come from the server (API 090 / API 092) through the
// feature pages. Synchronously, only the signed-in server user is known.
export function assignmentUsers() {
  const u = currentAccount();
  if (!u) return [];
  return [{
    id: u.id,
    name: u.name,
    role: u.role === 'booking_employee' ? 'bookings' : u.role,
    status: u.status,
    permissions: u.role === 'admin' ? ['bookings', 'staff'] : ['bookings'],
  }];
}

export function legacyUsers() {
  return [];
}

export async function login(identifier, password) {
  if (String(identifier || '').includes('@')) {
    throw new Error('Enter a valid Iraqi mobile number.');
  }
  const trimmed = String(identifier || '').trim();
  const isPhone = /^\+?[0-9\s()-]{7,}$/.test(trimmed);
  const payload = isPhone ? { login: trimmed, phone: trimmed, password } : { login: trimmed, password };
  const tokens = await authApi.login(payload);
  const account = tokens?.user ? syncUserSession(tokens.user) : null;
  if (!account) {
    clearStoredTokens();
    try { localStorage.removeItem(SESSION_KEY); } catch { /* ignore */ }
    const roleErr = new Error('Access denied.');
    roleErr.ar = 'هذا الحساب لا يملك صلاحية الدخول إلى لوحة الإدارة.';
    throw roleErr;
  }
  return account;
}

export function logout() {
  const token = getAccessToken();
  clearStoredTokens();
  if (token) authApi.logout(token).catch(() => {});
  try { localStorage.removeItem(SESSION_KEY); } catch { /* ignore */ }
  emit();
}

// Synchronous list accessors kept for compatibility: the server lists are
// asynchronous (API 092 / API 207) and loaded by the users page, so these
// report an explicit empty state instead of local records.
export function listUsers() {
  requireUser(true);
  return [];
}

export function listRequests() {
  requireUser(true);
  return [];
}

export function listAudit() {
  requireUser();
  return [];
}

export async function saveUser(input, password, confirmation) {
  requireUser(true);
  const data = { ...(input || {}) };
  if (String(data.name || '').trim().length < 2) throw new Error('Enter a full name.');
  if (!['admin', 'booking_employee'].includes(data.role)) throw new Error('Choose a supported role.');
  if (data.id) {
    // API 094: name / active / role only; phone and password are not
    // editable through this endpoint.
    const res = await usersAdminApi.updateUser(data.id, {
      name: data.name.trim(),
      active: data.status === 'active',
      role: data.role,
    });
    emit();
    return { ...data, id: String(res?.id ?? data.id) };
  }
  const phone = iraqiPhone(data.phoneE164 || data.phone);
  if (!password || password !== confirmation) throw new Error('Passwords must match.');
  passwordPolicy(password);
  const res = await usersAdminApi.createUser({
    role: data.role,
    name: data.name.trim(),
    phone,
    password,
    email: norm(data.email) || undefined,
  });
  emit();
  return { ...data, id: String(res?.id ?? ''), phone, phoneE164: phone, status: 'active' };
}

export async function changePassword(current, password, confirm) {
  requireUser();
  passwordPolicy(password);
  if (password !== confirm) throw new Error('Passwords must match.');
  if (password === current) throw new Error('Choose a different new password.');
  // API 208; the server revokes sessions, so sign in again afterwards.
  const res = await authApi.changePassword(current, password);
  if (res?.login_required) logout();
}

export function requestReset(identifier) {
  // API 008 sends the recovery code over WhatsApp; confirmation is API 007.
  const trimmed = String(identifier || '').trim();
  if (!/^\+?[0-9\s()-]{7,}$/.test(trimmed)) return Promise.resolve();
  return authApi.requestPasswordReset(trimmed).then(() => undefined);
}

export async function resolveReset() {
  requireUser(true);
  throw unavailable('لا توجد نقطة نهاية في الكوليكشن لاعتماد إعادة تعيين كلمة مرور مستخدم آخر؛ الاستعادة تتم برمز واتساب (API 008 ثم 007).');
}

export async function resetUser() {
  requireUser(true);
  throw unavailable('لا توجد نقطة نهاية في الكوليكشن لإعادة تعيين كلمة مرور مستخدم آخر؛ الاستعادة تتم برمز واتساب (API 008 ثم 007).');
}

// Notifications come from the server (API 124-125) in the notification
// bell; there is no local notification store any more.
export function notifications() {
  requireUser();
  return [];
}

export function markRead() {
  requireUser();
}

// The daily FX reminder was a local notification. There is no endpoint to
// create one, so this is an explicit no-op: the FX panel itself shows
// whether today's server rate is missing.
export function ensureRateReminder() {}

// Operation notifications are created by the server (API 124); nothing is
// published locally when bookings change.
export function publishOperation() {}
