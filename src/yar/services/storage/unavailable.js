// Business data lives on the backend only. When a screen has no server
// records to show (or a write has no wired endpoint), the storage layer
// reports an explicit unavailable state instead of inventing local data.
export const UNAVAILABLE_NOTICE = 'غير متاح حاليًا: لا توجد بيانات من الخادم لعرضها هنا.';

export function unavailableError(detail = '') {
  const error = new Error(detail ? `غير متاح حاليًا: ${detail}` : UNAVAILABLE_NOTICE);
  error.code = 'unavailable';
  return error;
}

// Remove business data persisted by older builds. Only UI preferences
// (language/theme), the login session and the remembered sign-in
// identifier may stay in localStorage.
const KEPT_KEYS = new Set([
  'YAR_ADMIN_LANG',
  'YAR_ADMIN_THEME',
  'YAR_ADMIN_SESSION_V1',
  'YAR_ADMIN_REMEMBER_USERNAME',
  'YAR_ADMIN_REMEMBER_PHONE',
]);

export function purgeLegacyBusinessData() {
  try {
    const keys = [];
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key && key.startsWith('YAR_ADMIN_') && !KEPT_KEYS.has(key)) keys.push(key);
    }
    for (const key of keys) localStorage.removeItem(key);
  } catch {
    // Storage may be unavailable (SSR/tests); nothing to purge then.
  }
}
