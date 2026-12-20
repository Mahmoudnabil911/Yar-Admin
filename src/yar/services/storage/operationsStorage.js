import { assignmentUsers } from '../../accounts/repository';
import { assertCan, actor } from '../../auth/access';
import { operationsModel as M } from '../models';
import { bookingsApi } from '../api/bookingsApi';
import { isAuthenticated } from '../api/authApi';
import { UNAVAILABLE_NOTICE, unavailableError, purgeLegacyBusinessData } from './unavailable';

// Server-only operations access. Bookings are loaded from the backend
// (API 038) into memory by syncFromBackend(); nothing is persisted in the
// browser and no records are invented. Writes go through the bookings /
// finance / supplier endpoints (API 039-049, 052-058, 062-066) from the
// feature pages, so the legacy local mutations below fail explicitly.
purgeLegacyBusinessData();

const clone = v => JSON.parse(JSON.stringify(v));

class OperationsStorage {
  constructor() {
    this.records = [];
    this.ledger = [];
    this.notice = UNAVAILABLE_NOTICE;
    this.listeners = new Set();
  }

  getContext(staffId = '', staffName = '') {
    const a = actor();
    return {
      providers: [],
      staff: assignmentUsers(),
      at: new Date().toISOString(),
      staffId: staffId || a.staffId || '',
      staffName: staffName || a.staffName || '',
    };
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

  getBookings() {
    return clone(this.records);
  }

  getCreditLedger() {
    return clone(this.ledger);
  }

  getBooking(id) {
    return clone(this.records.find(r => r.id === id || r.rawId === id || String(r.rawId) === String(id)) || null);
  }

  commit() {
    throw unavailableError('حفظ العمليات يتم على الخادم فقط، وهذا المسار غير مربوط بنقطة نهاية.');
  }

  createBooking() {
    assertCan('booking.create');
    throw unavailableError('إنشاء الحجوزات يتم على الخادم فقط (API 039)، وهذا المسار غير مربوط بنقطة نهاية.');
  }

  updateDetails() {
    assertCan('booking.edit');
    throw unavailableError('تعديل الحجوزات يتم على الخادم فقط (API 158)، وهذا المسار غير مربوط بنقطة نهاية.');
  }

  transitionStatus() {
    assertCan('booking.transition');
    throw unavailableError('تغيير مرحلة الحجز يتم على الخادم فقط (API 045)، وهذا المسار غير مربوط بنقطة نهاية.');
  }

  assignStaff() {
    assertCan('booking.assign');
    throw unavailableError('تعيين الحجز لموظف يتم على الخادم فقط (API 042)، وهذا المسار غير مربوط بنقطة نهاية.');
  }

  addNote() {
    assertCan('booking.note');
    throw unavailableError('ملاحظات الحجوزات تُحفظ على الخادم فقط (API 047)، وهذا المسار غير مربوط بنقطة نهاية.');
  }

  attachDocument() {
    assertCan('booking.edit');
    throw unavailableError('إرفاق مستندات الحجز يتم على الخادم فقط، وهذا المسار غير مربوط بنقطة نهاية.');
  }

  recordPayment() {
    assertCan('payment.collect');
    throw unavailableError('تسجيل التحصيل يتم على الخادم فقط (API 053)، وهذا المسار غير مربوط بنقطة نهاية.');
  }

  reviewPayment() {
    assertCan('payment.review');
    throw unavailableError('اعتماد إيصالات التحصيل يتم على الخادم فقط (API 055)، وهذا المسار غير مربوط بنقطة نهاية.');
  }

  recordRefund() {
    assertCan('payment.refund');
    throw unavailableError('الاسترداد يتم على الخادم فقط (API 057-058)، وهذا المسار غير مربوط بنقطة نهاية.');
  }

  settleSupplier() {
    assertCan('supplier.settle');
    throw unavailableError('تسوية المورّد تتم على الخادم فقط، وهذا المسار غير مربوط بنقطة نهاية.');
  }

  depositSupplierCredit() {
    assertCan('supplier.topup');
    throw unavailableError('شحن رصيد المورّد يتم على الخادم فقط (API 064)، وهذا المسار غير مربوط بنقطة نهاية.');
  }

  issueWithSupplierCredit() {
    assertCan('booking.issue');
    throw unavailableError('إصدار الحجز يتم على الخادم فقط (API 043)، وهذا المسار غير مربوط بنقطة نهاية.');
  }

  restoreSupplierCredit() {
    assertCan('supplier.return');
    throw unavailableError('إرجاع مبلغ للمورّد يتم على الخادم فقط (API 063)، وهذا المسار غير مربوط بنقطة نهاية.');
  }

  filter(filters) {
    return M.filter(this.records, filters);
  }

  report(filters) {
    return M.report(this.records, filters);
  }

  csv(rows) {
    return M.csv(rows);
  }

  async syncFromBackend(force = false) {
    if (!isAuthenticated()) {
      this.records = [];
      this.ledger = [];
      this.notice = UNAVAILABLE_NOTICE;
      return null;
    }
    try {
      const res = await bookingsApi.listBookings({ limit: 100 }, force);
      if (res && Array.isArray(res.items)) {
        this.records = res.items.map(r => bookingsApi.mapRecordToRow(r));
        this.notice = '';
        this.notify();
      }
      return res;
    } catch {
      // A failed load must not present older records as live data.
      this.records = [];
      this.ledger = [];
      this.notice = UNAVAILABLE_NOTICE;
      this.notify();
      return null;
    }
  }
}

export const operationsStorage = new OperationsStorage();
export default operationsStorage;
