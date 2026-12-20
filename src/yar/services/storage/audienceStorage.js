import { audienceData as D, behaviorData as B } from '../models';
import { UNAVAILABLE_NOTICE, unavailableError, purgeLegacyBusinessData } from './unavailable';

// Server-only audience/behavior access. Reports come from the backend
// (audience API 115, behavior API 118, insights API 168-171); this module
// holds no audience records of its own, so reports over its empty dataset
// are empty and status writes fail explicitly. Suspending a customer
// account has no dedicated endpoint in the collection (nearest: users
// API 094 for staff/admin accounts, customers API 205-206 are read-only).
purgeLegacyBusinessData();

const EMPTY_AUDIENCE = { users: [], sessions: [] };
const EMPTY_BEHAVIOR = { sessions: [], events: [], campaigns: [], offers: [] };

class AudienceStorage {
  constructor() {
    this.today = D.today();
    this.data = EMPTY_AUDIENCE;
    this.statuses = {};
    this.notice = UNAVAILABLE_NOTICE;
    this.listeners = new Set();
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

  setStatus() {
    throw unavailableError('تغيير حالة حسابات الجمهور غير متاح حاليًا؛ لا توجد نقطة نهاية مخصصة في الكوليكشن.');
  }

  getEffectiveStatus(user) {
    return user?.status || 'active';
  }

  getAllStatuses() {
    return {};
  }

  getRawData() {
    return this.data;
  }

  getBehaviorData() {
    return EMPTY_BEHAVIOR;
  }

  // Compatibility alias for existing callers; returns the same empty,
  // server-less dataset (never generated records).
  getBehaviorFixture() {
    return this.getBehaviorData();
  }

  getUsers(filters = {}) {
    return D.listUsers(this.data, filters);
  }

  getUserDetail(userId) {
    return D.userDetail(this.data, userId);
  }

  getAudienceReport(period) {
    return D.report(this.data, period);
  }

  getBehaviorReport(filters) {
    return B.report(this.getBehaviorData(), filters);
  }
}

export const audienceStorage = new AudienceStorage();
export default audienceStorage;
