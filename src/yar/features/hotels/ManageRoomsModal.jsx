import React, { useState, useEffect } from 'react';
import { usePrefs, useT } from '../../i18n/prefs';
import { CalendarRange } from 'lucide-react';
import { useConfirm } from '../../components/ui/ConfirmDialog';
import { GalleryThumbs } from './GalleryThumbs';
import { errorText } from '../../i18n/errorText';
import { Drawer } from '../../components/ui/Drawer';
import { useToast } from '../../components/ui/Toast';
import { NumberInput } from '../../components/ui/NumberInput';
import { catalogAdminApi } from '../../services/api/catalogAdminApi';
import { DetailSkeleton } from '../../components/ui/Skeleton';

function toDateInputValue(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

const clean = value => (value === false || value === null || value === undefined ? '' : String(value));

// Admin_rooms text/number/boolean fields documented in the collection
// (API 073/074). amenities/beds_detail/gallery_details shapes are not
// documented, so they stay "غير متاح حاليًا" instead of guessed keys.
const ROOM_TEXT_FIELDS = [
  ['name_en', 'الاسم بالإنجليزية', 'ltr'],
  ['code', 'رمز الغرفة (SKU)', 'ltr'],
  ['category', 'فئة الغرفة'],
  ['view_type', 'نوع الإطلالة'],
  ['beds', 'نوع الأسرّة'],
  ['description', 'وصف الغرفة', null, true],
  ['cancellation_policy', 'سياسة إلغاء الغرفة', null, true],
];
const ROOM_NUMBER_FIELDS = [
  ['size', 'المساحة (م²)', true],
  ['max_adults', 'أقصى عدد بالغين', false],
  ['max_children', 'أقصى عدد أطفال', false],
  ['standard_adults', 'عدد البالغين الأساسي', false],
];
const ROOM_BOOLEAN_FIELDS = [
  ['extra_adult_allowed', 'يُسمح ببالغ إضافي'],
  ['extra_child_allowed', 'يُسمح بطفل إضافي'],
  ['extra_bed_available', 'سرير إضافي متاح'],
  ['baby_cot_available', 'سرير أطفال متاح'],
  ['private_bathroom', 'حمّام خاص'],
  ['smoking_allowed', 'يُسمح بالتدخين'],
];

// Admin_room_rates fields (API 076/077). meal_details shape is not
// documented and stays unavailable.
const RATE_TEXT_FIELDS = [
  ['name_en', 'اسم الخطة بالإنجليزية', 'ltr'],
  ['rate_type', 'نوع الخطة'],
  ['second_meal', 'الوجبة الثانية'],
  ['cancellation_policy', 'سياسة إلغاء الخطة', null, true],
];
const RATE_NUMBER_FIELDS = [
  ['min_stay_nights', 'الحد الأدنى للإقامة (ليالٍ)', false],
  ['included_guests', 'ضيوف مشمولون في السعر', false],
  ['extra_adult_charge_usd', 'رسوم بالغ إضافي ($)', true],
  ['child_charge_usd', 'رسوم طفل ($)', true],
  ['extra_bed_charge_usd', 'رسوم سرير إضافي ($)', true],
  ['extra_adult_cost_usd', 'تكلفة بالغ إضافي ($)', true],
  ['child_cost_usd', 'تكلفة طفل ($)', true],
  ['extra_bed_cost_usd', 'تكلفة سرير إضافي ($)', true],
];

const MEAL_PLAN_LABELS = {
  ro: 'إقامة فقط (RO)',
  bb: 'شامل الإفطار (BB)',
  hb: 'نصف إقامة (HB)',
  fb: 'إقامة كاملة (FB)',
  ai: 'شامل كلياً (AI)',
};
const REFUNDABILITY_LABELS = {
  refundable: 'قابل للاسترداد',
  non_refundable: 'غير قابل للاسترداد',
  conditional: 'استرداد مشروط',
  unknown: 'غير معروف',
};
const PRICE_BASIS_LABELS = {
  per_room_night: 'للغرفة / ليلة',
  per_person_night: 'للشخص / ليلة',
  per_room_stay: 'للغرفة / إقامة كاملة',
};
const MEAL_PLAN_LABELS_EN = {
  ro: 'Room only (RO)',
  bb: 'Bed & breakfast (BB)',
  hb: 'Half board (HB)',
  fb: 'Full board (FB)',
  ai: 'All inclusive (AI)',
};
const REFUNDABILITY_LABELS_EN = {
  refundable: 'Refundable',
  non_refundable: 'Non-refundable',
  conditional: 'Conditional refund',
  unknown: 'Unknown',
};
const PRICE_BASIS_LABELS_EN = {
  per_room_night: 'Per room / night',
  per_person_night: 'Per person / night',
  per_room_stay: 'Per room / full stay',
};

const emptyRoomForm = () => ({
  name: '', occupancy: '', units_total: '', text: {}, numbers: {}, booleans: {},
});
const emptyRateForm = () => ({
  name: '',
  meal_plan: 'bb',
  price_usd: '',
  supplier_cost_usd: '',
  date_from: toDateInputValue(new Date()),
  date_to: toDateInputValue(new Date(new Date().setFullYear(new Date().getFullYear() + 1))),
  refundability: '',
  price_basis: '',
  text: {},
  numbers: {},
});

export function ManageRoomsModal({
  isOpen,
  open,
  onClose,
  hotel,
  onUpdated
}) {
  const isModalOpen = open !== undefined ? Boolean(open) : Boolean(isOpen);
  const toast = useToast();
  const confirm = useConfirm();
  const t = useT();
  const { lang } = usePrefs();
  const [deletingPhoto, setDeletingPhoto] = useState('');

  const [rooms, setRooms] = useState([]);
  const [rates, setRates] = useState([]);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const [roomForm, setRoomForm] = useState(emptyRoomForm);
  const [editingRoomId, setEditingRoomId] = useState(null);
  const [isRoomFormOpen, setIsRoomFormOpen] = useState(false);
  const [isSubmittingRoom, setIsSubmittingRoom] = useState(false);

  const [rateForm, setRateForm] = useState(emptyRateForm);
  const [rateRoomId, setRateRoomId] = useState(null);
  const [editingRateId, setEditingRateId] = useState(null);
  const [isSubmittingRate, setIsSubmittingRate] = useState(false);

  const loadData = async () => {
    if (!hotel?.id) return;
    setIsLoading(true);
    setErrorMsg('');
    try {
      const [roomsRes, ratesRes] = await Promise.all([
        catalogAdminApi.getRooms(),
        catalogAdminApi.getRoomRates(),
      ]);
      const hotelRooms = (roomsRes.items || []).filter(r => Number(r.hotel_id) === Number(hotel.id));
      setRooms(hotelRooms);
      setRates(ratesRes.items || []);
    } catch (err) {
      setErrorMsg(errorText(err, lang, 'فشل تحميل بيانات الغرف والأسعار.'));
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (isModalOpen && hotel?.id) {
      loadData();
      setIsRoomFormOpen(false);
      setEditingRoomId(null);
      setRateRoomId(null);
      setEditingRateId(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isModalOpen, hotel?.id]);

  if (!isModalOpen || !hotel) return null;

  const openAddRoom = () => {
    setRoomForm(emptyRoomForm());
    setEditingRoomId(null);
    setIsRoomFormOpen(true);
  };

  const openEditRoom = room => {
    const text = {};
    for (const [key] of ROOM_TEXT_FIELDS) text[key] = clean(room[key]);
    const numbers = {};
    for (const [key] of ROOM_NUMBER_FIELDS) numbers[key] = clean(room[key]);
    const booleans = {};
    for (const [key] of ROOM_BOOLEAN_FIELDS) booleans[key] = room[key] === true;
    setRoomForm({
      name: room.name || '',
      occupancy: clean(room.occupancy),
      units_total: clean(room.units_total),
      text, numbers, booleans,
    });
    setEditingRoomId(room.id);
    setIsRoomFormOpen(true);
  };

  const handleSaveRoom = async e => {
    e.preventDefault();
    if (!roomForm.name.trim()) {
      setErrorMsg('يرجى كتابة اسم الغرفة.');
      return;
    }
    // Occupancy and unit count must be entered explicitly; no invented
    // defaults (2 guests / 10 units) are written to the server.
    const occupancy = roomForm.occupancy === '' ? NaN : Number(roomForm.occupancy);
    if (!Number.isInteger(occupancy) || occupancy < 1) {
      setErrorMsg('أدخل السعة الإجمالية للغرفة (occupancy، رقم صحيح من 1 فأكثر) قبل الحفظ.');
      return;
    }
    const unitsTotal = roomForm.units_total === '' ? NaN : Number(roomForm.units_total);
    if (!Number.isInteger(unitsTotal) || unitsTotal < 1) {
      setErrorMsg('أدخل إجمالي عدد وحدات الغرفة (رقم صحيح من 1 فأكثر) قبل الحفظ.');
      return;
    }
    const payload = {
      name: roomForm.name.trim(),
      occupancy,
      units_total: unitsTotal,
    };
    const editingRoom = rooms.find(r => Number(r.id) === Number(editingRoomId));
    for (const [key] of ROOM_TEXT_FIELDS) {
      const value = String(roomForm.text[key] ?? '').trim();
      if (value) payload[key] = value;
      else if (editingRoom && clean(editingRoom[key])) payload[key] = '';
    }
    for (const [key, label, allowDecimals] of ROOM_NUMBER_FIELDS) {
      const raw = String(roomForm.numbers[key] ?? '').trim();
      if (!raw) continue;
      const value = Number(raw);
      if (!Number.isFinite(value) || value < 0 || (!allowDecimals && !Number.isInteger(value))) {
        setErrorMsg(`قيمة غير صحيحة في حقل «${label}».`);
        return;
      }
      payload[key] = value;
    }
    for (const [key] of ROOM_BOOLEAN_FIELDS) {
      payload[key] = Boolean(roomForm.booleans[key]);
    }
    setIsSubmittingRoom(true);
    setErrorMsg('');
    try {
      if (editingRoomId) {
        await catalogAdminApi.updateRoom(editingRoomId, payload);
        toast({ ar: `تم تحديث الغرفة «${payload.name}» بنجاح.`, en: `Room “${payload.name}” updated successfully.` });
      } else {
        const newRoom = await catalogAdminApi.createRoom({
          hotel_id: hotel.id,
          ...payload,
          active: true,
        });
        toast({ ar: `تمت إضافة الغرفة «${newRoom.name}» بنجاح.`, en: `Room “${newRoom.name}” added successfully.` });
      }
      setIsRoomFormOpen(false);
      setEditingRoomId(null);
      await loadData();
      onUpdated?.();
    } catch (err) {
      setErrorMsg(errorText(err, lang, 'فشل حفظ الغرفة على الخادم.'));
    } finally {
      setIsSubmittingRoom(false);
    }
  };

  const openAddRate = room => {
    setRateForm({ ...emptyRateForm(), name: `خطة سعر ${room.name}` });
    setEditingRateId(null);
    setRateRoomId(rateRoomId === room.id && !editingRateId ? null : room.id);
  };

  const openEditRate = rate => {
    const text = {};
    for (const [key] of RATE_TEXT_FIELDS) text[key] = clean(rate[key]);
    const numbers = {};
    for (const [key] of RATE_NUMBER_FIELDS) numbers[key] = clean(rate[key]);
    setRateForm({
      name: rate.name || '',
      meal_plan: String(rate.meal_plan || 'bb').toLowerCase(),
      price_usd: clean(rate.price_usd),
      supplier_cost_usd: clean(rate.supplier_cost_usd),
      date_from: clean(rate.date_from),
      date_to: clean(rate.date_to),
      refundability: clean(rate.refundability),
      price_basis: clean(rate.price_basis),
      text, numbers,
    });
    setEditingRateId(rate.id);
    setRateRoomId(rate.room_id);
  };

  const handleSaveRate = async (e, roomId) => {
    e.preventDefault();
    if (!rateForm.name.trim()) {
      setErrorMsg('يرجى كتابة اسم خطة السعر.');
      return;
    }
    if (rateForm.price_usd === '' || !(Number(rateForm.price_usd) > 0)) {
      setErrorMsg('أدخل سعر بيع الغرفة بالدولار (أكبر من صفر) قبل الحفظ.');
      return;
    }
    // Supplier cost is an explicit required field, never a silent zero.
    if (rateForm.supplier_cost_usd === '' || !(Number(rateForm.supplier_cost_usd) > 0)) {
      setErrorMsg('أدخل تكلفة المورّد لخطة السعر بالدولار (أكبر من صفر) قبل الحفظ.');
      return;
    }
    if (!rateForm.date_from || !rateForm.date_to) {
      setErrorMsg('حدد تاريخ بداية ونهاية صلاحية خطة السعر.');
      return;
    }
    if (rateForm.date_to < rateForm.date_from) {
      setErrorMsg('تاريخ نهاية صلاحية خطة السعر لا يمكن أن يكون قبل تاريخ البداية.');
      return;
    }
    const payload = {
      name: rateForm.name.trim(),
      date_from: rateForm.date_from,
      date_to: rateForm.date_to,
      // Schema enum is lowercase (ro/bb/hb/fb/ai); labels stay as shown.
      meal_plan: String(rateForm.meal_plan).toLowerCase(),
      price_usd: Number(rateForm.price_usd),
      supplier_cost_usd: Number(rateForm.supplier_cost_usd),
    };
    if (rateForm.refundability) payload.refundability = rateForm.refundability;
    if (rateForm.price_basis) payload.price_basis = rateForm.price_basis;
    const editingRate = rates.find(r => Number(r.id) === Number(editingRateId));
    for (const [key] of RATE_TEXT_FIELDS) {
      const value = String(rateForm.text[key] ?? '').trim();
      if (value) payload[key] = value;
      else if (editingRate && clean(editingRate[key])) payload[key] = '';
    }
    for (const [key, label, allowDecimals] of RATE_NUMBER_FIELDS) {
      const raw = String(rateForm.numbers[key] ?? '').trim();
      if (!raw) continue;
      const value = Number(raw);
      const min = key === 'min_stay_nights' || key === 'included_guests' ? 1 : 0;
      if (!Number.isFinite(value) || value < min || (!allowDecimals && !Number.isInteger(value))) {
        setErrorMsg(`قيمة غير صحيحة في حقل «${label}».`);
        return;
      }
      payload[key] = value;
    }
    setIsSubmittingRate(true);
    setErrorMsg('');
    try {
      if (editingRateId) {
        await catalogAdminApi.updateRoomRate(editingRateId, payload);
        toast({ ar: `تم تحديث خطة السعر «${payload.name}» بنجاح.`, en: `Rate plan “${payload.name}” updated successfully.` });
      } else {
        const newRate = await catalogAdminApi.createRoomRate({
          room_id: roomId,
          ...payload,
          active: true,
        });
        toast({ ar: `تمت إضافة سعر «${newRate.name}» بنجاح.`, en: `Rate “${newRate.name}” added successfully.` });
      }
      setRateRoomId(null);
      setEditingRateId(null);
      await loadData();
      onUpdated?.();
    } catch (err) {
      setErrorMsg(errorText(err, lang, 'فشل حفظ سعر الغرفة على الخادم.'));
    } finally {
      setIsSubmittingRate(false);
    }
  };

  // API 162: attach photos to a room (one request per file).
  const handleRoomMediaUpload = async (room, e) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (!files.length) return;
    try {
      for (const file of files) {
        await catalogAdminApi.uploadRoomMedia(room.id, file, file.name);
      }
      toast({ ar: `رُفعت وسائط ${room.name} إلى الخادم.`, en: `${room.name} media uploaded to the server.` });
      await loadData();
      onUpdated?.();
    } catch (err) {
      setErrorMsg(errorText(err, lang, 'تعذر رفع وسائط الغرفة.'));
    }
  };

  // No DELETE media endpoint exists in the collection; a photo is removed
  // by PATCHing the room (API 074) with its documented `gallery` list
  // minus that photo. The file itself stays in the media library.
  const handleDeleteRoomPhoto = async (room, photos, src) => {
    const ok = await confirm({
      title: { ar: 'حذف صورة الغرفة', en: 'Delete room photo' },
      message: {
        ar: 'ستُزال هذه الصورة من صور الغرفة، وتقدر ترفع صورة جديدة مكانها بعد الحذف.',
        en: 'This photo will be removed from the room photos. You can upload a new one in its place afterwards.',
      },
      confirmLabel: { ar: 'حذف الصورة', en: 'Delete photo' },
      danger: true,
    });
    if (!ok) return;
    setDeletingPhoto(src);
    setErrorMsg('');
    try {
      await catalogAdminApi.updateRoom(room.id, { gallery: photos.filter(photo => photo !== src) });
      toast({ ar: 'حُذفت صورة الغرفة.', en: 'Room photo deleted.' });
      await loadData();
      onUpdated?.();
    } catch (err) {
      setErrorMsg(errorText(err, lang, 'تعذر حذف صورة الغرفة.'));
    } finally {
      setDeletingPhoto('');
    }
  };

  const handleToggleRoomActive = async room => {
    try {
      const nextActive = !room.active;
      await catalogAdminApi.updateRoom(room.id, { active: nextActive });
      toast(nextActive ? { ar: `تم تفعيل ${room.name}.`, en: `${room.name} enabled.` } : { ar: `تم تعطيل ${room.name}.`, en: `${room.name} disabled.` });
      await loadData();
      onUpdated?.();
    } catch (err) {
      toast(errorText(err, lang, 'تعذر تغيير حالة الغرفة.'));
    }
  };

  const handleToggleRateActive = async rate => {
    try {
      const nextActive = !rate.active;
      await catalogAdminApi.updateRoomRate(rate.id, { active: nextActive });
      toast(nextActive ? { ar: 'تم تفعيل خطة السعر.', en: 'Rate plan enabled.' } : { ar: 'تم تعطيل خطة السعر.', en: 'Rate plan disabled.' });
      await loadData();
      onUpdated?.();
    } catch (err) {
      toast(errorText(err, lang, 'تعذر تغيير حالة السعر.'));
    }
  };

  const renderRoomForm = () => (
    <div style={{ background: 'var(--panel-alt, rgba(0,0,0,0.03))', border: '1px solid var(--border)', borderRadius: 10, padding: 16, marginBottom: 20 }}>
      <h4 style={{ margin: '0 0 12px', fontSize: 14 }}>
        {editingRoomId ? 'تعديل الغرفة' : `إضافة غرفة جديدة إلى ${hotel.name}`}
      </h4>
      <form onSubmit={handleSaveRoom} className="ops-form-grid">
        <label className="ops-field wide">
          <span>اسم الغرفة بالعربية<span className="required-mark">*</span></span>
          <input
            type="text"
            value={roomForm.name}
            onChange={e => setRoomForm(prev => ({ ...prev, name: e.target.value }))}
            placeholder="مثال: غرفة ديلوكس مزدوجة مع إطلالة"
            required
          />
        </label>
        <label className="ops-field">
          <span>السعة الإجمالية (occupancy)<span className="required-mark">*</span></span>
          <NumberInput
            allowDecimals={false}
            min={1}
            max={50}
            value={roomForm.occupancy}
            onChange={e => setRoomForm(prev => ({ ...prev, occupancy: e.target.value }))}
            placeholder="مثال: 2"
            required
          />
        </label>
        <label className="ops-field">
          <span>إجمالي وحدات الغرفة<span className="required-mark">*</span></span>
          <NumberInput
            allowDecimals={false}
            min={1}
            max={500}
            value={roomForm.units_total}
            onChange={e => setRoomForm(prev => ({ ...prev, units_total: e.target.value }))}
            placeholder="مثال: 10"
            required
          />
        </label>
        {ROOM_TEXT_FIELDS.map(([key, label, dir, wide]) => (
          <label key={key} className={`ops-field${wide ? ' wide' : ''}`}>
            <span>{label}</span>
            {wide ? (
              <textarea
                rows={2}
                value={roomForm.text[key] || ''}
                onChange={e => setRoomForm(prev => ({ ...prev, text: { ...prev.text, [key]: e.target.value } }))}
              />
            ) : (
              <input
                type="text"
                dir={dir || undefined}
                value={roomForm.text[key] || ''}
                onChange={e => setRoomForm(prev => ({ ...prev, text: { ...prev.text, [key]: e.target.value } }))}
              />
            )}
          </label>
        ))}
        {ROOM_NUMBER_FIELDS.map(([key, label, allowDecimals]) => (
          <label key={key} className="ops-field">
            <span>{label}</span>
            <NumberInput
              allowDecimals={allowDecimals}
              min={0}
              value={roomForm.numbers[key] || ''}
              onChange={e => setRoomForm(prev => ({ ...prev, numbers: { ...prev.numbers, [key]: e.target.value } }))}
            />
          </label>
        ))}
        <div className="ops-field wide" style={{ display: 'flex', flexWrap: 'wrap', gap: 16 }}>
          {ROOM_BOOLEAN_FIELDS.map(([key, label]) => (
            <label key={key} style={{ display: 'flex', alignItems: 'center', gap: 6, cursor: 'pointer', fontSize: 12 }}>
              <input
                type="checkbox"
                checked={Boolean(roomForm.booleans[key])}
                onChange={e => setRoomForm(prev => ({ ...prev, booleans: { ...prev.booleans, [key]: e.target.checked } }))}
              />
              <span>{label}</span>
            </label>
          ))}
        </div>
        <p className="ops-note wide" style={{ fontSize: 12, color: 'var(--muted)' }}>
          مرافق الغرفة التفصيلية (amenities) وتفاصيل الأسرّة غير متاح حاليًا لأن شكلها في التوثيق غير محدد.
        </p>
        <div className="ops-form-actions wide" style={{ marginTop: 12, display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
          <button type="button" className="button secondary" onClick={() => { setIsRoomFormOpen(false); setEditingRoomId(null); }}>
            إلغاء
          </button>
          <button type="submit" className="button primary" disabled={isSubmittingRoom}>
            {isSubmittingRoom ? 'جاري الحفظ...' : editingRoomId ? 'حفظ تعديلات الغرفة' : 'حفظ الغرفة على السيرفر'}
          </button>
        </div>
      </form>
    </div>
  );

  const renderRateForm = room => (
    <div style={{ background: 'var(--panel-alt, rgba(0,0,0,0.04))', border: '1px solid var(--border)', borderRadius: 8, padding: 12, marginBottom: 12 }}>
      <h5 style={{ margin: '0 0 10px', fontSize: 13 }}>
        {editingRateId ? 'تعديل خطة السعر' : 'إضافة خطة سعر للغرفة'}
      </h5>
      <form onSubmit={e => handleSaveRate(e, room.id)} className="ops-form-grid">
        <label className="ops-field wide">
          <span>اسم خطة السعر<span className="required-mark">*</span></span>
          <input
            type="text"
            value={rateForm.name}
            onChange={e => setRateForm(prev => ({ ...prev, name: e.target.value }))}
            placeholder="مثال: سعر شامل الإفطار لشخصين"
            required
          />
        </label>
        <label className="ops-field">
          <span>نظام الوجبات (meal_plan)</span>
          <select
            value={rateForm.meal_plan}
            onChange={e => setRateForm(prev => ({ ...prev, meal_plan: e.target.value }))}
          >
            {Object.entries(MEAL_PLAN_LABELS).map(([value, label]) => (
              <option key={value} value={value}>{label}</option>
            ))}
          </select>
        </label>
        <label className="ops-field">
          <span>قابلية الاسترداد</span>
          <select
            value={rateForm.refundability}
            onChange={e => setRateForm(prev => ({ ...prev, refundability: e.target.value }))}
          >
            <option value="">غير محددة</option>
            {Object.entries(REFUNDABILITY_LABELS).map(([value, label]) => (
              <option key={value} value={value}>{label}</option>
            ))}
          </select>
        </label>
        <label className="ops-field">
          <span>أساس السعر (price_basis)</span>
          <select
            value={rateForm.price_basis}
            onChange={e => setRateForm(prev => ({ ...prev, price_basis: e.target.value }))}
          >
            <option value="">غير محدد</option>
            {Object.entries(PRICE_BASIS_LABELS).map(([value, label]) => (
              <option key={value} value={value}>{label}</option>
            ))}
          </select>
        </label>
        <label className="ops-field">
          <span>سعر البيع للعميل ($ دولار)<span className="required-mark">*</span></span>
          <NumberInput
            min={0.01}
            value={rateForm.price_usd}
            onChange={e => setRateForm(prev => ({ ...prev, price_usd: e.target.value }))}
            placeholder="مثال: 100"
            required
          />
        </label>
        <label className="ops-field">
          <span>تكلفة المورّد ($ دولار)<span className="required-mark">*</span></span>
          <NumberInput
            min={0.01}
            value={rateForm.supplier_cost_usd}
            onChange={e => setRateForm(prev => ({ ...prev, supplier_cost_usd: e.target.value }))}
            placeholder="مثال: 70"
            required
          />
        </label>
        <label className="ops-field">
          <span>صلاحية السعر من<span className="required-mark">*</span></span>
          <input
            type="date"
            value={rateForm.date_from}
            max={rateForm.date_to || undefined}
            onChange={e => setRateForm(prev => ({ ...prev, date_from: e.target.value }))}
            required
          />
        </label>
        <label className="ops-field">
          <span>صلاحية السعر إلى<span className="required-mark">*</span></span>
          <input
            type="date"
            value={rateForm.date_to}
            min={rateForm.date_from || undefined}
            onChange={e => setRateForm(prev => ({ ...prev, date_to: e.target.value }))}
            required
          />
        </label>
        {RATE_TEXT_FIELDS.map(([key, label, dir, wide]) => (
          <label key={key} className={`ops-field${wide ? ' wide' : ''}`}>
            <span>{label}</span>
            {wide ? (
              <textarea
                rows={2}
                value={rateForm.text[key] || ''}
                onChange={e => setRateForm(prev => ({ ...prev, text: { ...prev.text, [key]: e.target.value } }))}
              />
            ) : (
              <input
                type="text"
                dir={dir || undefined}
                value={rateForm.text[key] || ''}
                onChange={e => setRateForm(prev => ({ ...prev, text: { ...prev.text, [key]: e.target.value } }))}
              />
            )}
          </label>
        ))}
        {RATE_NUMBER_FIELDS.map(([key, label, allowDecimals]) => (
          <label key={key} className="ops-field">
            <span>{label}</span>
            <NumberInput
              allowDecimals={allowDecimals}
              min={0}
              value={rateForm.numbers[key] || ''}
              onChange={e => setRateForm(prev => ({ ...prev, numbers: { ...prev.numbers, [key]: e.target.value } }))}
            />
          </label>
        ))}
        <div className="ops-form-actions wide" style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 8 }}>
          <button
            type="button"
            className="button secondary"
            onClick={() => { setRateRoomId(null); setEditingRateId(null); }}
          >
            إلغاء
          </button>
          <button type="submit" className="button primary" disabled={isSubmittingRate}>
            {isSubmittingRate ? 'جاري الحفظ...' : editingRateId ? 'حفظ تعديلات السعر' : 'حفظ السعر'}
          </button>
        </div>
      </form>
    </div>
  );

  return (
    <Drawer
      open={isModalOpen}
      onClose={onClose}
      eyebrow="إدارة الغرف والأسعار"
      title={`غرف وأسعار: ${hotel.name}`}
    >
      <div className="ops-create-modal" style={{ padding: '4px 0' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
          <p className="ops-note" style={{ margin: 0, fontSize: 13, color: 'var(--muted)' }}>
            الغرف والأسعار المسجلة في خادم Odoo الخاصة بفندق <strong>{hotel.name}</strong>.
          </p>
          {!isRoomFormOpen && (
            <button
              type="button"
              className="button primary"
              style={{ fontSize: 12, padding: '6px 12px' }}
              onClick={openAddRoom}
            >
              + إضافة غرفة جديدة
            </button>
          )}
        </div>

        {errorMsg && (
          <div className="ops-form-error wide" role="alert" style={{ marginBottom: 16, padding: '10px 14px', background: 'rgba(239, 68, 68, 0.1)', border: '1px solid var(--c-ef4444)', borderRadius: 8, color: 'var(--c-ef4444)', fontSize: 13 }}>
            <strong>خطأ: </strong> {errorMsg}
          </div>
        )}

        {isRoomFormOpen && renderRoomForm()}

        {isLoading ? (
          <DetailSkeleton sections={2} label="جاري تحميل الغرف والأسعار..." />
        ) : rooms.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '40px 20px', background: 'var(--panel-alt, rgba(0,0,0,0.02))', borderRadius: 10, border: '1px dashed var(--border)' }}>
            <p style={{ margin: '0 0 12px', color: 'var(--muted)', fontSize: 13 }}>
              لا توجد غرف مسجلة لهذا الفندق في قاعدة البيانات حتى الآن.
            </p>
            {!isRoomFormOpen && (
              <button
                type="button"
                className="button primary"
                onClick={openAddRoom}
              >
                + أضف أول غرفة الآن
              </button>
            )}
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            {rooms.map(room => {
              const roomRates = rates.filter(r => Number(r.room_id) === Number(room.id));
              const isRateFormOpen = Number(rateRoomId) === Number(room.id);

              return (
                <div
                  key={room.id}
                  style={{
                    border: '1px solid var(--border)',
                    borderRadius: 10,
                    padding: 16,
                    background: room.active === false ? 'rgba(0,0,0,0.02)' : 'var(--panel)',
                    opacity: room.active === false ? 0.7 : 1,
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 12 }}>
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <strong style={{ fontSize: 15 }}>{room.name}</strong>
                        <span style={{ fontSize: 11, padding: '2px 8px', borderRadius: 12, background: 'var(--panel-alt, rgba(0,0,0,0.06))', color: 'var(--muted)' }}>
                          معرّف #{room.id}
                        </span>
                        {room.active === false && (
                          <span style={{ fontSize: 11, padding: '2px 8px', borderRadius: 12, background: 'rgba(239, 68, 68, 0.1)', color: 'var(--c-ef4444)' }}>
                            معطلة
                          </span>
                        )}
                      </div>
                      <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 4 }}>
                        {room.view_type && <span>{room.view_type} · </span>}
                        {room.beds && <span>{room.beds} · </span>}
                        <span>سعة إجمالية: {room.occupancy != null && room.occupancy !== false ? room.occupancy : 'غير محددة'} · </span>
                        {room.max_adults != null && room.max_adults !== false && <span>بالغون حتى {room.max_adults} · </span>}
                        {room.max_children != null && room.max_children !== false && <span>أطفال حتى {room.max_children} · </span>}
                        <span>إجمالي الوحدات: {room.units_total != null && room.units_total !== false ? room.units_total : 'غير محدد'}</span>
                      </div>
                    </div>

                    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                      <button
                        type="button"
                        className="button secondary"
                        style={{ fontSize: 11, padding: '4px 8px' }}
                        onClick={() => openEditRoom(room)}
                      >
                        تعديل الغرفة
                      </button>
                      <button
                        type="button"
                        className="button secondary"
                        style={{ fontSize: 11, padding: '4px 8px' }}
                        onClick={() => handleToggleRoomActive(room)}
                      >
                        {room.active === false ? 'تفعيل' : 'تعطيل'}
                      </button>
                      <button
                        type="button"
                        className="button primary"
                        style={{ fontSize: 11, padding: '4px 8px' }}
                        onClick={() => openAddRate(room)}
                      >
                        {isRateFormOpen && !editingRateId ? 'إلغاء' : '+ إضافة سعر'}
                      </button>
                      <label className="button secondary" style={{ fontSize: 11, padding: '4px 8px', cursor: 'pointer' }}>
                        رفع صورة
                        <input
                          type="file"
                          multiple
                          accept="image/jpeg,image/png,image/webp"
                          style={{ display: 'none' }}
                          onChange={e => handleRoomMediaUpload(room, e)}
                        />
                      </label>
                    </div>
                  </div>

                  {(() => {
                    const roomPhotos = [...new Set(
                      [room.gallery, room.images, room.photos]
                        .flatMap(list => (Array.isArray(list) ? list : []))
                        .filter(src => typeof src === 'string' && src.trim()),
                    )];
                    return (
                      <GalleryThumbs
                        photos={roomPhotos}
                        altBase={room.name}
                        deletingSrc={deletingPhoto}
                        onDelete={src => handleDeleteRoomPhoto(room, roomPhotos, src)}
                      />
                    );
                  })()}
                  <p style={{ margin: '8px 0 0', fontSize: 12, color: 'var(--muted)' }}>
                    صورة الغرفة تظهر في تفاصيل الفندق بالتطبيق؛ صورة كارت الفندق تُرفع من تعديل الفندق نفسه.
                  </p>

                  {isRateFormOpen && renderRateForm(room)}

                  <div style={{ marginTop: 16, paddingTop: 14, borderTop: '1px solid var(--border)' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10 }}>
                      <span style={{ fontSize: 13, fontWeight: 700 }}>
                        {t('خطط الأسعار والتوافر', 'Rate plans & availability')}
                      </span>
                      <span style={{ fontSize: 11, fontWeight: 700, padding: '1px 8px', borderRadius: 999, background: 'var(--panel-alt, rgba(0,0,0,0.06))', border: '1px solid var(--border)', color: 'var(--muted)' }}>
                        {roomRates.length}
                      </span>
                    </div>
                    {roomRates.length === 0 ? (
                      <p style={{ margin: 0, padding: '14px 12px', textAlign: 'center', fontSize: 12, color: 'var(--muted)', border: '1px dashed var(--border)', borderRadius: 10 }}>
                        {t('لا توجد خطط أسعار مسجلة لهذه الغرفة بعد.', 'No rate plans registered for this room yet.')}
                      </p>
                    ) : (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                        {roomRates.map(rate => {
                          const mealKey = String(rate.meal_plan || '').toLowerCase();
                          const chips = [
                            (lang === 'en' ? MEAL_PLAN_LABELS_EN[mealKey] : MEAL_PLAN_LABELS[mealKey]) || rate.meal_plan,
                            rate.refundability
                              ? (lang === 'en' ? REFUNDABILITY_LABELS_EN[rate.refundability] : REFUNDABILITY_LABELS[rate.refundability]) || rate.refundability
                              : null,
                            rate.price_basis
                              ? (lang === 'en' ? PRICE_BASIS_LABELS_EN[rate.price_basis] : PRICE_BASIS_LABELS[rate.price_basis]) || rate.price_basis
                              : null,
                            rate.min_stay_nights != null && rate.min_stay_nights !== false
                              ? t(`حد أدنى ${rate.min_stay_nights} ليالٍ`, `Min. stay ${rate.min_stay_nights} nights`)
                              : null,
                          ].filter(Boolean);
                          return (
                            <div
                              key={rate.id}
                              style={{
                                display: 'grid',
                                gap: 10,
                                padding: '14px 16px',
                                background: 'var(--panel-alt, rgba(0,0,0,0.02))',
                                borderRadius: 12,
                                border: '1px solid var(--border)',
                                borderInlineStart: '3px solid var(--gold, #ba9450)',
                                opacity: rate.active === false ? 0.65 : 1,
                              }}
                            >
                              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12, flexWrap: 'wrap' }}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', minWidth: 0 }}>
                                  <strong style={{ fontSize: 14 }}>{rate.name}</strong>
                                  {rate.active === false && (
                                    <span style={{ fontSize: 11, padding: '2px 8px', borderRadius: 999, background: 'rgba(239, 68, 68, 0.1)', color: 'var(--c-ef4444)' }}>
                                      {t('معطلة', 'Disabled')}
                                    </span>
                                  )}
                                </div>
                                <div style={{ textAlign: 'end' }}>
                                  <div style={{ fontSize: 18, fontWeight: 800, lineHeight: 1.2, color: 'var(--c-10b981)' }}>
                                    <span dir="ltr">{rate.price_usd} $</span>
                                  </div>
                                  {rate.supplier_cost_usd > 0 && (
                                    <div style={{ fontSize: 11, color: 'var(--muted)', marginTop: 2 }}>
                                      {t('التكلفة', 'Cost')}: <span dir="ltr">{rate.supplier_cost_usd} $</span>
                                    </div>
                                  )}
                                </div>
                              </div>

                              {chips.length > 0 && (
                                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                                  {chips.map((chip, i) => (
                                    <span
                                      key={i}
                                      style={{
                                        fontSize: 11,
                                        padding: '3px 9px',
                                        borderRadius: 999,
                                        border: '1px solid var(--border)',
                                        background: 'var(--panel, transparent)',
                                        color: 'var(--muted)',
                                      }}
                                    >
                                      {chip}
                                    </span>
                                  ))}
                                </div>
                              )}

                              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
                                {rate.date_from && rate.date_to ? (
                                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12, color: 'var(--muted)' }}>
                                    <CalendarRange size={14} aria-hidden="true" />
                                    {t('الصلاحية', 'Validity')}:
                                    <span dir="ltr" style={{ unicodeBidi: 'isolate' }}>{rate.date_from} → {rate.date_to}</span>
                                  </span>
                                ) : <span />}
                                <span style={{ display: 'inline-flex', gap: 8 }}>
                                  <button
                                    type="button"
                                    className="button secondary"
                                    style={{ fontSize: 11, padding: '5px 14px', minHeight: 30 }}
                                    onClick={() => openEditRate(rate)}
                                  >
                                    {t('تعديل', 'Edit')}
                                  </button>
                                  <button
                                    type="button"
                                    className="button secondary"
                                    style={{
                                      fontSize: 11,
                                      padding: '5px 14px',
                                      minHeight: 30,
                                      color: rate.active === false ? 'var(--c-10b981)' : 'var(--c-ef4444)',
                                    }}
                                    onClick={() => handleToggleRateActive(rate)}
                                  >
                                    {rate.active === false ? t('تفعيل', 'Enable') : t('تعطيل', 'Disable')}
                                  </button>
                                </span>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        <div style={{ marginTop: 24, display: 'flex', justifyContent: 'flex-end' }}>
          <button type="button" className="button secondary" onClick={onClose}>
            إغلاق
          </button>
        </div>
      </div>
    </Drawer>
  );
}

export default ManageRoomsModal;
