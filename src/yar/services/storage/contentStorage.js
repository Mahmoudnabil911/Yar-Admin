import { assertCan } from '../../auth/access';
import { UNAVAILABLE_NOTICE, unavailableError, purgeLegacyBusinessData } from './unavailable';

// Server-only content access. CMS records come from the backend
// (API 095-104) and are handled by the content page; this module keeps no
// local copy, so without server records it is empty and writes fail
// explicitly instead of saving in the browser.
purgeLegacyBusinessData();

class ContentStorage {
  constructor() {
    this.records = [];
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

  getRecords() {
    return [];
  }

  getSingleton() {
    return null;
  }

  commit() {
    assertCan('content.manage');
    throw unavailableError('حفظ المحتوى يتم على الخادم فقط (API 095-104)، وهذا المسار غير مربوط بنقطة نهاية.');
  }

  saveDraft() { this.commit(); }
  publish() { this.commit(); }
  discardDraft() { this.commit(); }
  archive() { this.commit(); }
  restoreItem() { this.commit(); }
  move() { this.commit(); }
}

export const contentStorage = new ContentStorage();
export default contentStorage;
