import React, { useState, useEffect } from 'react';
import { usePrefs } from '../../i18n/prefs';
import { errorText } from '../../i18n/errorText';
import { Drawer } from '../../components/ui/Drawer';
import { useToast } from '../../components/ui/Toast';
import { NumberInput } from '../../components/ui/NumberInput';
import { catalogAdminApi } from '../../services/api/catalogAdminApi';
import { normalizeHotelTime } from '../../services/hotelTime';
import { useConfirm } from '../../components/ui/ConfirmDialog';
import { GalleryThumbs } from './GalleryThumbs';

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
  ['video_url', 'رابط فيديو الفندق', 'url', 'ltr'],
  ['gallery', 'روابط صور الفندق (رابط في كل سطر، حتى 30)', 'textarea', 'ltr', true],
];

const NUMBER_FIELDS = [
  ['min_check_in_age', 'الحد الأدنى لعمر تسجيل الدخول', 0, 99, false],
  ['latitude', 'خط العرض', -90, 90, true],
  ['longitude', 'خط الطول', -180, 180, true],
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
  const confirm = useConfirm();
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
  const [published, setPublished] = useState(false);
  const [active, setActive] = useState(true);

  const [mediaUploading, setMediaUploading] = useState(false);
  const [galleryPhotos, setGalleryPhotos] = useState([]);
  const [deletingPhoto, setDeletingPhoto] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  // Populate fields when editing or opening
  useEffect(() => {
    if (hotelToEdit) {
      setName(hotelToEdit.name || '');
      const nextFields = {};
      for (const [key] of TEXT_FIELDS) nextFields[key] = key === 'gallery' && Array.isArray(hotelToEdit.gallery) ? hotelToEdit.gallery.join('\n') : clean(hotelToEdit[key]);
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
      setPublished(hotelToEdit.published === true);
      setActive(hotelToEdit.active !== false);
      setGalleryPhotos(
        Array.isArray(hotelToEdit.gallery)
          ? hotelToEdit.gallery.filter(src => typeof src === 'string' && src.trim())
          : [],
      );
    } else {
      setName('');
      setFields({});
      setNumbers({});
      setStars('');
      setCheckInTime('');
      setCheckOutTime('');
      setPublished(false);
      setActive(true);
      setGalleryPhotos([]);
    }
    setErrorMsg('');
  }, [hotelToEdit, isModalOpen]);

  if (!isModalOpen) return null;

  // API 161: attach photos/video to an existing hotel (one request per file).
  const handleMediaUpload = async e => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (!files.length || !isEditing) return;
    setMediaUploading(true);
    setErrorMsg('');
    try {
      const uploadedUrls = [];
      for (const file of files) {
        const uploaded = await catalogAdminApi.uploadHotelMedia(hotelToEdit.id, file, file.name);
        // MediaFilePayload.url is the stable gallery link; video replaces
        // video_url instead, so only images join the thumbnails.
        if (uploaded?.url && uploaded.kind !== 'video') uploadedUrls.push(uploaded.url);
      }
      const nextGallery = [...new Set([...galleryPhotos, ...uploadedUrls])];
      if (uploadedUrls.length) {
        setGalleryPhotos(nextGallery);
        setFields(prev => ({ ...prev, gallery: nextGallery.join('\n') }));
      }
      toast({ ar: 'رُفعت وسائط الفندق إلى الخادم.', en: 'Hotel media uploaded to the server.' });
      await onSaved?.({ ...hotelToEdit, gallery: nextGallery });
    } catch (err) {
      setErrorMsg(errorText(err, lang, 'تعذر رفع وسائط الفندق.'));
    } finally {
      setMediaUploading(false);
    }
  };

  // No DELETE media endpoint exists in the collection; a photo is removed
  // by PATCHing the hotel (API 071) with its documented `gallery` list
  // minus that photo. The file itself stays in the media library.
  const handleDeleteHotelPhoto = async src => {
    const ok = await confirm({
      title: { ar: 'حذف صورة الفندق', en: 'Delete hotel photo' },
      message: {
        ar: 'ستُزال هذه الصورة من صور الفندق، وتقدر ترفع صورة جديدة مكانها بعد الحذف.',
        en: 'This photo will be removed from the hotel photos. You can upload a new one in its place afterwards.',
      },
      confirmLabel: { ar: 'حذف الصورة', en: 'Delete photo' },
      danger: true,
    });
    if (!ok) return;
    const nextGallery = galleryPhotos.filter(photo => photo !== src);
    setDeletingPhoto(src);
    setErrorMsg('');
    try {
      await catalogAdminApi.updateHotel(hotelToEdit.id, { gallery: nextGallery });
      setGalleryPhotos(nextGallery);
      setFields(prev => ({ ...prev, gallery: nextGallery.join('\n') }));
      toast({ ar: 'حُذفت صورة الفندق.', en: 'Hotel photo deleted.' });
      await onSaved?.({ ...hotelToEdit, gallery: nextGallery });
    } catch (err) {
      setErrorMsg(errorText(err, lang, 'تعذر حذف صورة الفندق.'));
    } finally {
      setDeletingPhoto('');
    }
  };

  const handleSubmit = async e => {
    e.preventDefault();
    setErrorMsg('');
    setIsSubmitting(true);

    try {
      if (!name.trim()) {
        throw new Error(lang === 'en' ? 'Enter the hotel name.' : 'يرجى كتابة اسم الفندق.');
      }
      // Odoo model constraint (not in the documented schema): creating a
      // hotel without a city returns a generic 400 invalid_request.
      if (!String(fields.city ?? '').trim()) {
        throw new Error(lang === 'en' ? 'Enter the hotel city.' : 'يرجى كتابة مدينة الفندق.');
      }
      const payload = {
        name: name.trim(),
        published: Boolean(published),
        active: Boolean(active),
      };
      if (stars !== '') {
        const starsValue = Number(stars);
        if (!Number.isInteger(starsValue) || starsValue < 0 || starsValue > 5) {
          throw new Error(lang === 'en' ? 'Stars must be 0 to 5 or left empty.' : 'تصنيف النجوم يجب أن يكون من 0 إلى 5 أو اتركه فارغًا.');
        }
        payload.stars = starsValue;
      }
      // On edit, a cleared text field is sent as "" so the server actually
      // clears it; on create, empty fields are omitted.
      for (const [key] of TEXT_FIELDS) {
        if (key === 'gallery') continue;
        const value = String(fields[key] ?? '').trim();
        if (value) payload[key] = value;
        else if (isEditing && clean(hotelToEdit[key])) payload[key] = '';
      }
      const galleryUrls = String(fields.gallery ?? '').split(/[\n,]/).map(v => v.trim()).filter(Boolean);
      if (galleryUrls.length > 30) throw new Error(lang === 'en' ? 'Gallery accepts at most 30 image links.' : 'معرض الصور يقبل 30 رابطًا كحد أقصى.');
      for (const url of galleryUrls) { try { new URL(url); } catch { throw new Error(lang === 'en' ? 'Every gallery link must be a valid URL.' : 'كل رابط في معرض الصور يجب أن يكون رابطًا صحيحًا.'); } }
      if (galleryUrls.length) payload.gallery = galleryUrls;
      else if (isEditing && Array.isArray(hotelToEdit.gallery) && hotelToEdit.gallery.length) payload.gallery = [];
      for (const key of ['website', 'maps_url', 'video_url']) {
        if (payload[key]) { try { new URL(payload[key]); } catch { throw new Error(lang === 'en' ? 'Enter a valid link or leave it empty.' : 'اكتب رابطًا صحيحًا أو اتركه فارغًا.'); } }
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
      if (phone && !/^\+(964|20)[0-9]{9,11}$/.test(phone.replace(/[\s-]/g, ''))) {
        throw new Error(lang === 'en' ? 'Hotel phone must be Iraqi (+964) or Egyptian (+20) in international format.' : 'هاتف الفندق يجب أن يكون عراقيًا (+964) أو مصريًا (+20) بالصيغة الدولية.');
      }
      if (phone) payload.phone = phone.replace(/[\s-]/g, '');
      // Times are sent as HH:mm only (normalizeHotelTime in the API layer
      // is the second line of defence).
      if (checkInTime && !/^([01]\d|2[0-3]):[0-5]\d$/.test(checkInTime)) throw new Error(lang === 'en' ? 'Check-in time must be HH:MM.' : 'وقت الدخول يجب أن يكون بصيغة ساعة:دقيقة.');
      if (checkInTime) payload.check_in_time = normalizeHotelTime(checkInTime);
      if (checkOutTime && !/^([01]\d|2[0-3]):[0-5]\d$/.test(checkOutTime)) throw new Error(lang === 'en' ? 'Check-out time must be HH:MM.' : 'وقت الخروج يجب أن يكون بصيغة ساعة:دقيقة.');
      if (checkOutTime) payload.check_out_time = normalizeHotelTime(checkOutTime);
      // Hotels need no supplier: supplier_id is never sent (API 070).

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
          <div className="ops-field wide" style={{ marginBottom: 12 }}>
            <label style={{ display: 'grid', gap: 6 }}>
              <span>رفع صورة أو فيديو للفندق</span>
              <input
                type="file"
                multiple
                accept="image/jpeg,image/png,image/webp,video/mp4,video/webm"
                disabled={mediaUploading}
                onChange={handleMediaUpload}
              />
            </label>
            {mediaUploading && <small>جاري الرفع...</small>}
            <small>دي صورة كارت الفندق في التطبيق؛ صور الغرف تُرفع من إدارة الغرف وتظهر في التفاصيل.</small>
            <GalleryThumbs
              photos={galleryPhotos}
              altBase={hotelToEdit.name}
              deletingSrc={deletingPhoto}
              onDelete={handleDeleteHotelPhoto}
            />
          </div>
        )}
        <form className="ops-form-grid" onSubmit={handleSubmit} noValidate>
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
            <span>وقت الدخول</span>
            <input
              type="time"
              dir="ltr"
              value={checkInTime}
              onChange={e => setCheckInTime(e.target.value)}
            />
          </label>

          <label className="ops-field">
            <span>وقت الخروج</span>
            <input
              type="time"
              dir="ltr"
              value={checkOutTime}
              onChange={e => setCheckOutTime(e.target.value)}
            />
          </label>

          {TEXT_FIELDS.map(([key, label, type, dir, wide]) => (
            <label key={key} className={`ops-field${wide ? ' wide' : ''}`}>
              <span>{label}{key === 'city' && <span className="required-mark">*</span>}</span>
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
            مرافق الفندق التفصيلية غير متاحة حاليًا في اللوحة لأن شكلها في التوثيق غير محدد؛ الصور تُرفع من زر الوسائط عند التعديل.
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
