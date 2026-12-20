// Daily USD->IQD rate, server-only: history is loaded from the backend
// (API 111) into memory and new rates are saved on the backend (API 112).
// Nothing is persisted in the browser, so a failed load shows an explicit
// unavailable state instead of an older rate presented as current.
import { assertCan, actor } from '../../auth/access';
import * as F from '../fxRate';
import { fxApi } from '../api/fxApi';
import { isAuthenticated } from '../api/authApi';
import { UNAVAILABLE_NOTICE, unavailableError, purgeLegacyBusinessData } from './unavailable';

purgeLegacyBusinessData();

const listeners = new Set();
const emit = () => listeners.forEach(l => { try { l(); } catch (e) { console.error(e); } });

let history = [];
let isSyncing = false;
let lastSyncedAt = 0;

export const fxStorage = {
  notice: UNAVAILABLE_NOTICE,
  history() { return [...history]; },
  today() { return F.baghdadDate(); },
  todayRate() { return F.rateFor(history, F.baghdadDate()); },
  latest() { return F.latestRate(history); },
  subscribe(l) { listeners.add(l); return () => listeners.delete(l); },

  setTodayRate(rate, note = '', { skipApi = false } = {}) {
    assertCan('fx.manage');
    const a = actor();
    const date = F.baghdadDate();
    // addRate validates the rate range and throws before any server write.
    const next = F.addRate(history, { rate, date, setById: a.staffId, setByName: a.staffName, note });
    const saved = next[next.length - 1];
    if (skipApi) {
      // The caller already saved this rate on the backend (API 112).
      history = next;
      fxStorage.notice = '';
      emit();
      return saved;
    }
    if (!isAuthenticated()) {
      throw unavailableError('تسجيل سعر الصرف يتم على الخادم فقط (API 112) ويتطلب تسجيل الدخول.');
    }
    // Save on the backend first; only a confirmed rate enters memory.
    fxApi.setRate(saved.rate)
      .then(() => {
        history = F.addRate(history.filter(c => c.date !== date), {
          rate: saved.rate, date, setById: a.staffId, setByName: a.staffName, note,
        });
        fxStorage.notice = '';
        emit();
      })
      .catch(() => {
        fxStorage.notice = UNAVAILABLE_NOTICE;
        emit();
      });
    return saved;
  },

  /** Whether today's rate is still missing on the server history. */
  checkReminder() {
    return F.needsDailyUpdate(history, F.baghdadDate());
  },

  /** Loads daily FX rates from the backend (API 111), once per cooldown. */
  async syncFromBackend() {
    if (isSyncing || (Date.now() - lastSyncedAt < 300000)) return;
    isSyncing = true;
    try {
      const data = await fxApi.getRates();
      lastSyncedAt = Date.now();
      if (data && Array.isArray(data.items)) {
        let current = [];
        for (const item of data.items) {
          const intRate = Math.round(Number(item.rate_iqd_per_usd) || 0);
          if (!/^\d{4}-\d{2}-\d{2}$/.test(item.date || '')) continue;
          if (intRate < F.RATE_MIN || intRate > F.RATE_MAX) continue;
          current = F.addRate(current.filter(c => c.date !== item.date), {
            rate: intRate,
            date: item.date,
            setById: String(item.set_by || ''),
            note: item.note || '',
          });
        }
        history = current;
        fxStorage.notice = history.length ? '' : UNAVAILABLE_NOTICE;
        emit();
      }
    } catch {
      // A failed load must not present an older rate as current.
      history = [];
      fxStorage.notice = UNAVAILABLE_NOTICE;
      emit();
    } finally {
      isSyncing = false;
    }
  },
};

export default fxStorage;
