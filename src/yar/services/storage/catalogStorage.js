import { assertCan } from '../../auth/access';
import { catalogTypes } from '../models';
import { UNAVAILABLE_NOTICE, unavailableError, purgeLegacyBusinessData } from './unavailable';

// Server-only catalog access. Records are loaded by the feature pages from
// the backend (hotels API 069-077, services API 078-083, suppliers
// API 067-068/062, providers status API 117) and passed in as external
// records. This module keeps no catalog copy of its own: without server
// records it reports an empty, unavailable state, and writes that are not
// wired to an endpoint fail explicitly instead of saving locally.
purgeLegacyBusinessData();

export const statusLabels = { published: 'منشور', draft: 'مسودة', archived: 'مؤرشف' };

export function photoAllowed(value) {
  if(typeof value==='string'&&/^data:image\/(webp|png|jpeg);base64,[A-Za-z0-9+/=]+$/.test(value)&&value.length<=2000000)return true;
  if (typeof value !== 'string' || value.length > 3000) return false;
  // Server-served media paths are fine; anything else must be an http(s) URL.
  if (/^\/(api\/v1\/media\/|assets\/)/.test(value)) return true;
  try {
    const url = new URL(value);
    return ['http:', 'https:'].includes(url.protocol) && !url.username && !url.password;
  } catch {
    return false;
  }
}

export function safePhotos(value) {
  return (Array.isArray(value) ? value : []).filter(photoAllowed).slice(0, 12);
}

export function generatedId() {
  return 'option-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 9);
}

export function normalized(value) {
  return String(value || '').toLowerCase().replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي');
}

export function sanitize(record, fields = []) {
  const result = {};
  for (const field of fields) {
    const value = record?.[field.key];
    if (field.type === 'repeat') {
      result[field.key] = (Array.isArray(value) ? value : []).slice(0, field.maxItems || 20).map(row => sanitize(row, field.fields));
    } else if (field.type === 'photos') {
      result[field.key] = safePhotos(value);
    } else if (field.type === 'codes') {
      result[field.key] = [...new Set((Array.isArray(value) ? value : []).filter(v => typeof v === 'string' && /^[a-z0-9_:-]{1,60}$/i.test(v)))].slice(0, 120);
    } else if (field.type === 'checkbox') {
      result[field.key] = !!value;
    } else if (field.type === 'number') {
      result[field.key] = value === '' || value == null ? null : Number.isFinite(Number(value)) ? Number(value) : null;
    } else {
      result[field.key] = field.generated ? String(value || generatedId()).slice(0, 90) : String(value ?? '').slice(0, 12000);
    }
  }
  return result;
}


class CatalogStorage {
  constructor() {
    this.catalogs = Object.fromEntries(Object.keys(catalogTypes).map(key => [key, []]));
    this.storageNotice = UNAVAILABLE_NOTICE;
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

  getRecords(key) {
    return [...(this.catalogs[key] || [])];
  }

  blankRecord(key) {
    const base = sanitize({}, catalogTypes[key].fields);
    base.status = 'draft';
    return base;
  }

  validatePhotos(record, fields) {
    for (const field of fields) {
      const value = record[field.key];
      if (field.type === 'photos' && (value.length > 12 || value.some(src => !photoAllowed(src)))) {
        return 'استخدم رابط صورة http أو https دون بيانات دخول، حتى 12 صورة لكل معرض.';
      }
      if (field.type === 'repeat') {
        for (const row of value || []) {
          const error = this.validatePhotos(row, field.fields);
          if (error) return error;
        }
      }
    }
    return '';
  }

  saveRecord() {
    assertCan('catalog.manage');
    throw unavailableError('حفظ سجلات الكتالوج يتم على الخادم فقط، وهذا المسار غير مربوط بنقطة نهاية.');
  }

  async saveForm(key, record, form) {
    assertCan('catalog.manage');
    if (!(form instanceof FormData)) throw new Error('Expected multipart form');
    throw unavailableError('حفظ سجلات الكتالوج يتم على الخادم فقط، وهذا المسار غير مربوط بنقطة نهاية.');
  }

  archiveRecord() {
    assertCan('catalog.manage');
    throw unavailableError('أرشفة سجلات الكتالوج تتم على الخادم فقط، وهذا المسار غير مربوط بنقطة نهاية.');
  }

  updateProvider() {
    assertCan('catalog.manage');
    throw unavailableError('تحديث إعدادات المزوّد يتم على الخادم فقط؛ حالة الربط من API 117 ولا توجد نقطة نهاية لتعديل التشغيل/البيئة/البديل.');
  }
}

export const catalogStorage = new CatalogStorage();
export default catalogStorage;
