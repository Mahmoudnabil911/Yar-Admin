import { subscribeAccounts } from '../../accounts/repository';
import { assertCan, appRoleOf } from '../../auth/access';
import { UNAVAILABLE_NOTICE, unavailableError, purgeLegacyBusinessData } from './unavailable';

// Server-only staff access. Accounts come from the backend (users
// API 092-094, assignable staff API 090) and are handled by the users
// page; this module keeps no local roster, so without server records it
// is empty and writes fail explicitly instead of saving in the browser.
purgeLegacyBusinessData();

class StaffStorage {
  constructor() {
    this.staff = [];
    this.logs = [];
    this.notice = UNAVAILABLE_NOTICE;
    this.listeners = new Set();
    subscribeAccounts(() => this.notify());
  }

  subscribe(listener) {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  notify() {
    for (const listener of this.listeners) {
      try { listener(); } catch (err) { console.error(err); }
    }
  }

  getStaff() {
    return [];
  }

  getLogs() {
    return [];
  }

  /** Prevent removing/disabling the last active administrator. */
  guardLastAdmin(nextStaff) {
    if (!nextStaff.some(s => s.status === 'active' && appRoleOf(s) === 'admin')) {
      throw new Error('لا يمكن إيقاف أو تغيير دور آخر مدير نظام نشط.');
    }
  }

  upsert(candidate) {
    assertCan('staff.manage');
    const next = this.staff.filter(s => s.id !== candidate.id).concat([{ ...candidate, status: candidate.status || 'active' }]);
    this.guardLastAdmin(next);
    throw unavailableError('حفظ حسابات الموظفين يتم على الخادم فقط (API 093-094)، وهذا المسار غير مربوط بنقطة نهاية.');
  }

  setStatus(id, status) {
    assertCan('staff.manage');
    this.guardLastAdmin(this.staff.map(s => (s.id === id ? { ...s, status } : s)));
    throw unavailableError('تغيير حالة حسابات الموظفين يتم على الخادم فقط (API 094)، وهذا المسار غير مربوط بنقطة نهاية.');
  }
}

export const staffStorage = new StaffStorage();
export default staffStorage;
