// Persisted language + theme preferences. The inline boot script in __root.tsx applies
// them before first paint (no flash of the wrong theme/direction).
import { useSyncExternalStore } from 'react';

export const LANG_KEY = 'YAR_ADMIN_LANG';
export const THEME_KEY = 'YAR_ADMIN_THEME';

const listeners = new Set();
const read = () => {
  if (typeof window === 'undefined') return { lang: 'ar', theme: 'light' };
  const lang = localStorage.getItem(LANG_KEY) === 'en' ? 'en' : 'ar';
  const stored = localStorage.getItem(THEME_KEY);
  const theme = stored === 'dark' || stored === 'light'
    ? stored
    : (window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
  return { lang, theme };
};
let state = read();
function syncFromStorage() {
  const next = read();
  if (next.lang === state.lang && next.theme === state.theme) return;
  state = next;
  applyPrefs(state);
  listeners.forEach(l => l());
}
if (typeof window !== 'undefined') {
  // Same-tab changes announced by other code, plus cross-tab sync via `storage`
  // (fired only in the *other* tabs), so every open tab follows one language.
  window.addEventListener('yar-preferences', syncFromStorage);
  window.addEventListener('storage', e => {
    if (!e.key || e.key === LANG_KEY || e.key === THEME_KEY) syncFromStorage();
  });
}
const SERVER = { lang: 'ar', theme: 'light' };

export function applyPrefs(s = state, opts) {
  if (typeof document === 'undefined') return;
  const html = document.documentElement;
  html.lang = s.lang;
  html.dir = s.lang === 'ar' ? 'rtl' : 'ltr';
  html.classList.toggle('dark', s.theme === 'dark');
  html.style.colorScheme = s.theme;
  // Only own the title on admin screens; public pages set their own titles
  // and must not be overwritten when the language toggles there.
  if (opts?.title !== false && ['', 'YAR Admin', 'لوحة إدارة YAR'].includes(document.title)) {
    document.title = s.lang === 'en' ? 'YAR Admin' : 'لوحة إدارة YAR';
  }
}

export const prefs = {
  get: () => state,
  subscribe(l) { listeners.add(l); return () => listeners.delete(l); },
  set(patch) {
    state = { ...state, ...patch };
    if (patch.lang) localStorage.setItem(LANG_KEY, patch.lang);
    if (patch.theme) localStorage.setItem(THEME_KEY, patch.theme);
    applyPrefs(state);
    listeners.forEach(l => l());
    if (typeof window !== 'undefined') window.dispatchEvent(new Event('yar-preferences'));
  },
};

/** Current UI language outside React (API headers, imperative helpers). */
export const currentLang = () => state.lang;

export function usePrefs() {
  return useSyncExternalStore(prefs.subscribe, prefs.get, () => SERVER);
}

/**
 * The one bilingual-pair helper: `const t = useT(); t('حفظ', 'Save')`.
 * Re-renders with the language because it subscribes to the prefs store.
 * For values stored before render (toasts, confirm dialogs) pass an
 * `{ ar, en }` pair instead and resolve it at display time with
 * `localized()` from translator.js.
 */
export function useT() {
  const { lang } = usePrefs();
  return (ar, en) => (lang === 'ar' ? ar : en);
}

export const BOOT_SCRIPT = `(function(){try{var l=localStorage.getItem('${LANG_KEY}')==='en'?'en':'ar';var s=localStorage.getItem('${THEME_KEY}');var t=s==='dark'||s==='light'?s:(matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light');var h=document.documentElement;h.lang=l;h.dir=l==='ar'?'rtl':'ltr';if(t==='dark')h.classList.add('dark');h.style.colorScheme=t;document.title=l==='en'?'YAR Admin':'لوحة إدارة YAR';}catch(e){}})();`;

/** Locale for dates/numbers in the UI; stored values are never changed. Timezone stays Asia/Baghdad. */
export function uiLocale() {
  return state.lang === 'en' ? 'en-GB' : 'ar-IQ';
}
