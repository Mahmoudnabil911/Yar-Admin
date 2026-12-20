import { assertCan } from '../../auth/access';
import { pricingEngine as E } from '../models';
import { UNAVAILABLE_NOTICE, unavailableError, purgeLegacyBusinessData } from './unavailable';

// Server-only pricing rules. Rules come from the backend (API 084-086,
// commercial rules API 190-192, preview API 116) and are handled by the
// pricing page; this module keeps no local copy, so without server rules
// it is empty and writes fail explicitly instead of saving in the browser.
// The pure normalize/validate helpers below operate on server records.
purgeLegacyBusinessData();

export function normalize(source) {
  const rule = source && typeof source === 'object' ? source : {};
  return {
    id: String(rule.id ?? '').trim().slice(0, 90),
    kind: String(rule.kind ?? ''),
    name: String(rule.name ?? '').trim().slice(0, 80),
    service: String(rule.service ?? ''),
    providerId: String(rule.providerId ?? ''),
    currency: String(rule.currency ?? ''),
    mode: String(rule.mode ?? ''),
    value: rule.value === '' || rule.value == null ? NaN : Number(rule.value),
    startDate: String(rule.startDate ?? '').trim(),
    endDate: String(rule.endDate ?? '').trim(),
    enabled: rule.enabled === true,
    // Priority and the preserved second value (percent+fixed) must
    // survive normalization or saving would silently reset them.
    priority: rule.priority === '' || rule.priority == null ? NaN : Number(rule.priority),
    percentValue: Number(rule.percentValue) || 0,
    fixedValue: Number(rule.fixedValue) || 0,
    ...E.normalizeFlightScope(rule)
  };
}

export function structuralError(rule) {
  const references = rule.providerId !== 'all' ? [{ id: rule.providerId, serviceType: rule.service, status: 'published' }] : [];
  return E.validate(rule, [], references);
}


class PricingStorage {
  constructor() {
    this.rules = [];
    this.deleted = null;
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

  getRules() {
    return [];
  }

  getProviders() {
    return [];
  }

  getCalculationRules() {
    return [];
  }

  calculate(simContext) {
    return E.calculate([], simContext, []);
  }

  saveRule() {
    assertCan('pricing.manage');
    throw unavailableError('حفظ قواعد التسعير يتم على الخادم فقط (API 084-086)، وهذا المسار غير مربوط بنقطة نهاية.');
  }

  toggleRule() {
    assertCan('pricing.manage');
    throw unavailableError('تفعيل قواعد التسعير يتم على الخادم فقط (API 086)، وهذا المسار غير مربوط بنقطة نهاية.');
  }

  deleteRule() {
    assertCan('pricing.manage');
    throw unavailableError('حذف قواعد التسعير يتم على الخادم فقط، وهذا المسار غير مربوط بنقطة نهاية.');
  }

  undoDelete() {
    assertCan('pricing.manage');
    throw unavailableError('استعادة قواعد التسعير المحذوفة غير متاحة حاليًا.');
  }

  restoreDeleted() {
    return this.undoDelete();
  }
}

export const pricingStorage = new PricingStorage();
export default pricingStorage;
