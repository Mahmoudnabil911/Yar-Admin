import React, { useState, useEffect } from 'react';
import { usePrefs } from '../../i18n/prefs';
import { errorText } from '../../i18n/errorText';
import { Drawer } from '../../components/ui/Drawer';
import { useToast } from '../../components/ui/Toast';
import { NumberInput } from '../../components/ui/NumberInput';
import { catalogAdminApi } from '../../services/api/catalogAdminApi';
import { suppliersApi } from '../../services/api/suppliersApi';
import { normalizeHotelTime } from '../../services/hotelTime';

// Every Admin_hotels field the collection documents (API 070/071), except
// facilities/gallery_details whose object shape is not documented — those
// stay "غير متاح حاليًا" instead of guessing keys the app may not read.
const TEXT_FIELDS = [
  ['name_en', 'الاسم بالإنجليزية', 'text', 'ltr'],
  ['code', 'رمز الفندق الداخلي', 'text', 'ltr'],
  ['hotel_type', 'نوع الفندق', 'text'],
  ['city', 'المدينة', 'text'],
  ['area', 'المنطقة / الحي', 'text'],
  ['country', 'الدولة', 'text'],
  ['address', 'العنوان التفصيلي', 'text', null, true],
  ['landmarks', 'معالم قريبة', 'text', null, true],
  ['phone', 'هاتف / واتساب الفندق', 'tel', 'ltr'],
  ['website', 'الموقع الإلكتروني', 'url', 'ltr'],
  ['maps_url', 'رابط الخرائط', 'url', 'ltr'],
  ['reception_hours', 'ساعات الاستقبال', 'text'],
  ['description', 'وصف الفندق بالعربية', 'textarea', null, true],
  ['description_en', 'وصف الفندق بالإنجليزية', 'textarea', 'ltr', true],
  ['cancellation_policy', 'سياسة الإلغاء', 'textarea', null, true],
  ['property_policies', 'سياسات المنشأة', 'textarea', null, true],
  ['children_policy', 'سياسة الأطفال', 'textarea', null, true],
  ['extra_bed_policy', 'سياسة السرير الإضافي', 'textarea', null, true],
  ['pet_policy', 'سياسة الحيوانات الأليفة', 'textarea', null, true],
  ['smoking_policy', 'سياسة التدخين', 'textarea', null, true],
];

const NUMBER_FIELDS = [
  ['min_check_in_age', 'الحد الأدنى لعمر تسجيل الدخول', 0, 99, false],
  ['latitude', 'خط العرض (latitude)', -90, 90, true],
  ['longitude', 'خط الطول (longitude)', -180, 180, true],
];

const clean = value => (value === false || value === null || value === undefined ? '' : String(value));

export function CreateHotelModal({
  isOpen,
  open,
  onClose,
  hotelToEdit = null,
  onSaved
}) {
  const isModalOpen = open !== undefined ? Boolean(open) : Boolean(isOpen);
  const toast = useToast();
  const { lang } = usePrefs();

  const isEditing = Boolean(hotelToEdit && hotelToEdit.id);

  const [name, setName] = useState('');
  const [fields, setFields] = useState({});
  const [numbers, setNumbers] = useState({});
  // No invented defaults: stars start unchosen and a new hotel starts
  // unpublished, exactly like packages. Active stays an explicit checkbox.
  const [stars, setStars] = useState('');
  const [checkInTime, setCheckInTime] = useState('');
  const [checkOutTime, setCheckOutTime] = useState('');
  const [supplierId, setSupplierId] = useState('');
  const [suppliers, setSuppliers] = useState([]);
  const [suppliersError, setSuppliersError] = useState('');
  const [published, setPublished] = useState(false);
  const [active, setActive] = useState(true);

  const [mediaUploading, setMediaUploading] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (!isModalOpen) return;
    let cancelled = false;
    suppliersApi.listAdminSuppliers()
      .then(res => {
        if (cancelled) return;
        const items = (res.items || []).filter(s => s.active !== false);
        setSuppliers(items);
        setSuppliersError('');
      })
      .catch(err => {
        if (!cancelled) {
          setSuppliers([]);
          setSuppliersError(errorText(err, lang, 'تعذر تحميل قائمة المورّدين من الخادم.'));
        }
      });
    return () => { cancelled = true; };
  }, [isModalOpen, lang]);

  // Populate fields when editing or opening
  useEffect(() => {
    if (hotelToEdit) {
      setName(hotelToEdit.name || '');
      const nextFields = {};
      for (const [key] of TEXT_FIELDS) nextFields[key] = clean(hotelToEdit[key]);
      setFields(nextFields);
      const nextNumbers = {};
      for (const [key] of NUMBER_FIELDS) nextNumbers[key] = clean(hotelToEdit[key]);
      setNumbers(nextNumbers);
      setStars(
        hotelToEdit.stars === false || hotelToEdit.stars === null || hotelToEdit.stars === undefined
          ? ''
          : String(hotelToEdit.stars),
      );
      // Live records may carry bare numbers (1, 11); normalize to HH:mm so
      // the time input shows a real time instead of crashing on .trim().
      setCheckInTime(normalizeHotelTime(hotelToEdit.check_in_time));
      setCheckOutTime(normalizeHotelTime(hotelToEdit.check_out_time));
      setSupplierId(hotelToEdit.supplier_id ? String(hotelToEdit.supplier_id) : '');
      setPublished(hotelToEdit.published === true);
      setActive(hotelToEdit.active !== false);
    } else {
      setName('');
      setFields({});
      setNumbers({});
      setStars('');
      setCheckInTime('');
      setCheckOutTime('');
      setSupplierId('');
      setPublished(false);
      setActive(true);
    }
    setErrorMsg('');
  }, [hotelToEdit, isModalOpen]);

  if (!isModalOpen) return null;

  // API 161: attach a photo/video to an existing hotel.
  const handleMediaUpload = async e => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !isEditing) return;
    setMediaUploading(true);
    setErrorMsg('');
    try {
      await catalogAdminApi.uploadHotelMedia(hotelToEdit.id, file, file.name);
      toast({ ar: 'رُفعت وسائط الفندق إلى الخادم.', en: 'Hotel media uploaded to the server.' });
      await onSaved?.(hotelToEdit);
    } catch (err) {
      setErrorMsg(errorText(err, lang, 'تعذر رفع وسائط الفندق.'));
    } finally {
      setMediaUploading(false);
    }
  };

  const handleSubmit = async e => {
    e.preventDefault();
    setErrorMsg('');
    setIsSubmitting(true);

    try {
      if (!name.trim()) {
        throw new Error('يرجى كتابة اسم الفندق.');
      }
      const payload = {
        name: name.trim(),
        published: Boolean(published),
        active: Boolean(active),
      };
      if (stars !== '') {
        const starsValue = Number(stars);
        if (!Number.isInteger(starsValue) || starsValue < 0 || starsValue > 5) {
          throw new Error('تصنيف النجوم يجب أن يكون من 0 إلى 5 أو اتركه فارغًا.');
        }
        payload.stars = starsValue;
      }
      // On edit, a cleared text field is sent as "" so the server actually
      // clears it; on create, empty fields are omitted.
      for (const [key] of TEXT_FIELDS) {
        const value = String(fields[key] ?? '').trim();
        if (value) payload[key] = value;
        else if (isEditing && clean(hotelToEdit[key])) payload[key] = '';
      }
      for (const [key, label, min, max, allowDecimals] of NUMBER_FIELDS) {
        const raw = String(numbers[key] ?? '').trim();
        if (!raw) continue;
        const value = Number(raw);
        if (!Number.isFinite(value) || value < min || value > max || (!allowDecimals && !Number.isInteger(value))) {
          throw new Error(`قيمة غير صحيحة في حقل «${label}».`);
        }
        payload[key] = value;
      }
      const phone = String(fields.phone ?? '').trim();
      if (phone && !/^\+?\d[\d\s-]{6,18}$/.test(phone)) {
        throw new Error('اكتب هاتف الفندق بصيغة دولية صحيحة أو اتركه فارغًا.');
      }
      // Times are sent as HH:mm only (normalizeHotelTime in the API layer
      // is the second line of defence).
      if (checkInTime) payload.check_in_time = normalizeHotelTime(checkInTime);
      if (checkOutTime) payload.check_out_time = normalizeHotelTime(checkOutTime);
      if (supplierId) payload.supplier_id = Number(supplierId);

      if (isEditing) {
        // API 071 | PATCH /api/v1/admin/hotels/{id}
        await catalogAdminApi.updateHotel(hotelToEdit.id, payload);
        toast({ ar: `تم تحديث بيانات ${payload.name} بنجاح.`, en: `${payload.name} updated successfully.` });
        await onSaved?.({ ...hotelToEdit, ...payload });
      } else {
        // API 070 | POST /api/v1/admin/hotels
        const created = await catalogAdminApi.createHotel(payload);
        toast({ ar: `تم إضافة ${created.name} إلى السيرفر بنجاح برقم #${created.id}.`, en: `${created.name} added to the server successfully (#${created.id}).` });
        await onSaved?.(created);
      }
      onClose();
    } catch (err) {
      setErrorMsg(errorText(err, lang, 'حدث خطأ أثناء حفظ الفندق على الخادم.'));
    } finally {
      setIsSubmitting(false);
    }
  };

  const supplierOptions = suppliers.filter(
    s => !s.service_type || s.service_type === 'hotel' || String(s.id) === supplierId,
  );

  return (
    <Drawer
      open={isModalOpen}
      onClose={onClose}
      eyebrow={isEditing ? 'تعديل فندق' : 'إضافة فندق'}
      title={isEditing ? `تعديل ${hotelToEdit.name}` : 'إضافة فندق جديد'}
    >
      <div className="ops-create-modal" style={{ padding: '4px 0' }}>
        <p className="ops-note" style={{ marginBottom: 16, fontSize: 13, lineHeight: 1.6, color: 'var(--muted)' }}>
          {isEditing
            ? 'تُحدث التعديلات مباشرة في قاعدة بيانات النظام عبر واجهة الربط المباشرة.'
            : 'يتم حفظ الفندق مباشرة في قاعدة بيانات النظام. الفندق الجديد يبدأ غير منشور حتى تراجعه وتنشره.'}
        </p>

        {errorMsg && (
          <div className="ops-form-error wide" role="alert" style={{ marginBottom: 16, padding: '10px 14px', background: 'rgba(239, 68, 68, 0.1)', border: '1px solid var(--c-ef4444)', borderRadius: 8, color: 'var(--c-ef4444)', fontSize: 13 }}>
            <strong>خطأ: </strong> {errorMsg}
          </div>
        )}

        {isEditing && (
          <label className="ops-field wide" style={{ marginBottom: 12 }}>
            <span>رفع صورة أو فيديو للفندق</span>
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp,video/mp4,video/webm"
              disabled={mediaUploading}
              onChange={handleMediaUpload}
            />
            {mediaUploading && <small>جاري الرفع...</small>}
          </label>
        )}
        <form className="ops-form-grid" onSubmit={handleSubmit}>
          <label className="ops-field wide">
            <span>اسم الفندق بالعربية<span className="required-mark">*</span></span>
            <input
              type="text"
              value={name}
              onChange={e => setName(e.target.value)}
              placeholder="مثال: فندق قصر الرافدين الدولي"
              required
            />
          </label>

          <label className="ops-field">
            <span>تصنيف النجوم</span>
            <select value={stars} onChange={e => setStars(e.target.value)}>
              <option value="">غير محدد</option>
              <option value="5">★★★★★ (5 نجوم)</option>
              <option value="4">★★★★ (4 نجوم)</option>
              <option value="3">★★★ (3 نجوم)</option>
              <option value="2">★★ (نجمتان)</option>
              <option value="1">★ (نجمة واحدة)</option>
              <option value="0">بدون تصنيف (0)</option>
            </select>
          </label>

          <label className="ops-field">
            <span>المورّد</span>
            <select value={supplierId} onChange={e => setSupplierId(e.target.value)}>
              <option value="">بدون مورّد</option>
              {supplierOptions.map(s => (
                <option key={s.id} value={s.id}>
                  {s.name}{s.service_type ? ` · ${s.service_type}` : ''}
                </option>
              ))}
            </select>
            {suppliersError && <small style={{ color: 'var(--c-ef4444)' }}>{suppliersError}</small>}
          </label>

          <label className="ops-field">
            <span>وقت الدخول (check-in)</span>
            <input
              type="time"
              dir="ltr"
              value={checkInTime}
              onChange={e => setCheckInTime(e.target.value)}
            />
          </label>

          <label className="ops-field">
            <span>وقت الخروج (check-out)</span>
            <input
              type="time"
              dir="ltr"
              value={checkOutTime}
              onChange={e => setCheckOutTime(e.target.value)}
            />
          </label>

          {TEXT_FIELDS.map(([key, label, type, dir, wide]) => (
            <label key={key} className={`ops-field${wide ? ' wide' : ''}`}>
              <span>{label}</span>
              {type === 'textarea' ? (
                <textarea
                  rows={3}
                  dir={dir || undefined}
                  value={fields[key] || ''}
                  onChange={e => setFields(prev => ({ ...prev, [key]: e.target.value }))}
                  style={{ width: '100%', padding: '8px 12px', borderRadius: 8, border: '1px solid var(--border)' }}
                />
              ) : (
                <input
                  type={type}
                  dir={dir || undefined}
                  value={fields[key] || ''}
                  onChange={e => setFields(prev => ({ ...prev, [key]: e.target.value }))}
                />
              )}
            </label>
          ))}

          {NUMBER_FIELDS.map(([key, label, min, max, allowDecimals]) => (
            <label key={key} className="ops-field">
              <span>{label}</span>
              <NumberInput
                allowDecimals={allowDecimals}
                min={min}
                max={max}
                value={numbers[key] || ''}
                onChange={e => setNumbers(prev => ({ ...prev, [key]: e.target.value }))}
              />
            </label>
          ))}

          <p className="ops-note wide" style={{ fontSize: 12, color: 'var(--muted)' }}>
            مرافق الفندق التفصيلية (facilities) غير متاح حاليًا في اللوحة لأن شكلها في التوثيق غير محدد؛ الصور تُرفع من زر الوسائط عند التعديل.
          </p>

          <div className="ops-field wide" style={{ display: 'flex', gap: 24, marginTop: 8 }}>
            <label style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={published}
                onChange={e => setPublished(e.target.checked)}
              />
              <span>منشور للعملاء</span>
            </label>

            <label style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={active}
                onChange={e => setActive(e.target.checked)}
              />
              <span>نشط في النظام</span>
            </label>
          </div>

          <div className="ops-form-actions wide" style={{ marginTop: 24, display: 'flex', gap: 12, justifyContent: 'flex-end' }}>
            <button
              type="button"
              className="button secondary"
              onClick={onClose}
              disabled={isSubmitting}
            >
              إلغاء
            </button>
            <button
              type="submit"
              className="button primary"
              disabled={isSubmitting}
            >
              {isSubmitting ? 'جاري الحفظ...' : isEditing ? 'حفظ التعديلات' : 'تأكيد وإضافة الفندق'}
            </button>
          </div>
        </form>
      </div>
    </Drawer>
  );
}

export default CreateHotelModal;
