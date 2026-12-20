import React, { useState, useEffect } from 'react';
import { usePrefs } from '../../i18n/prefs';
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

function defaultRateDateFrom() {
  return toDateInputValue(new Date());
}

function defaultRateDateTo() {
  const date = new Date();
  date.setFullYear(date.getFullYear() + 1);
  return toDateInputValue(date);
}

export function ManageRoomsModal({
  isOpen,
  open,
  onClose,
  hotel,
  onUpdated
}) {
  const isModalOpen = open !== undefined ? Boolean(open) : Boolean(isOpen);
  const toast = useToast();
  const { lang } = usePrefs();

  const [rooms, setRooms] = useState([]);
  const [rates, setRates] = useState([]);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  // Add Room form state
  const [isAddingRoom, setIsAddingRoom] = useState(false);
  const [roomName, setRoomName] = useState('');
  const [roomView, setRoomView] = useState('');
  const [roomBeds, setRoomBeds] = useState('');
  const [roomOccupancy, setRoomOccupancy] = useState('');
  const [roomUnits, setRoomUnits] = useState('');
  const [isSubmittingRoom, setIsSubmittingRoom] = useState(false);

  // Add Rate form state
  const [addingRateForRoomId, setAddingRateForRoomId] = useState(null);
  const [rateName, setRateName] = useState('');
  const [rateMealPlan, setRateMealPlan] = useState('bb');
  const [ratePriceUsd, setRatePriceUsd] = useState('');
  const [rateSupplierCostUsd, setRateSupplierCostUsd] = useState('');
  const [rateDateFrom, setRateDateFrom] = useState(defaultRateDateFrom);
  const [rateDateTo, setRateDateTo] = useState(defaultRateDateTo);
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
      setIsAddingRoom(false);
      setAddingRateForRoomId(null);
    }
  }, [isModalOpen, hotel?.id]);

  if (!isModalOpen || !hotel) return null;

  const handleCreateRoom = async e => {
    e.preventDefault();
    if (!roomName.trim()) {
      setErrorMsg('يرجى كتابة اسم الغرفة.');
      return;
    }
    // Occupancy and unit count must be entered explicitly; no invented
    // defaults (2 guests / 10 units) are written to the server.
    const occupancy = roomOccupancy === '' ? NaN : Number(roomOccupancy);
    if (!Number.isInteger(occupancy) || occupancy < 1) {
      setErrorMsg('أدخل سعة الغرفة (عدد البالغين، رقم صحيح من 1 فأكثر) قبل الحفظ.');
      return;
    }
    const unitsTotal = roomUnits === '' ? NaN : Number(roomUnits);
    if (!Number.isInteger(unitsTotal) || unitsTotal < 1) {
      setErrorMsg('أدخل إجمالي عدد وحدات الغرفة (رقم صحيح من 1 فأكثر) قبل الحفظ.');
      return;
    }
    setIsSubmittingRoom(true);
    setErrorMsg('');

    try {
      const newRoom = await catalogAdminApi.createRoom({
        hotel_id: hotel.id,
        name: roomName.trim(),
        ...(roomView.trim() ? { view_type: roomView.trim() } : {}),
        ...(roomBeds.trim() ? { beds: roomBeds.trim() } : {}),
        occupancy,
        units_total: unitsTotal,
        active: true,
      });

      toast({ ar: `تمت إضافة الغرفة «${newRoom.name}» بنجاح.`, en: `Room “${newRoom.name}” added successfully.` });
      setRoomName('');
      setRoomView('');
      setRoomBeds('');
      setRoomOccupancy('');
      setRoomUnits('');
      setIsAddingRoom(false);
      await loadData();
      onUpdated?.();
    } catch (err) {
      setErrorMsg(errorText(err, lang, 'فشل إضافة الغرفة على الخادم.'));
    } finally {
      setIsSubmittingRoom(false);
    }
  };

  const handleCreateRate = async (e, roomId) => {
    e.preventDefault();
    if (!rateName.trim()) {
      setErrorMsg('يرجى كتابة اسم خطة السعر.');
      return;
    }
    if (ratePriceUsd === '' || !(Number(ratePriceUsd) > 0)) {
      setErrorMsg('أدخل سعر بيع الغرفة بالدولار (أكبر من صفر) قبل الحفظ.');
      return;
    }
    // Supplier cost is an explicit required field, never a silent zero.
    if (rateSupplierCostUsd === '' || !(Number(rateSupplierCostUsd) > 0)) {
      setErrorMsg('أدخل تكلفة المورّد لخطة السعر بالدولار (أكبر من صفر) قبل الحفظ.');
      return;
    }
    if (!rateDateFrom || !rateDateTo) {
      setErrorMsg('حدد تاريخ بداية ونهاية صلاحية خطة السعر.');
      return;
    }
    if (rateDateTo < rateDateFrom) {
      setErrorMsg('تاريخ نهاية صلاحية خطة السعر لا يمكن أن يكون قبل تاريخ البداية.');
      return;
    }
    setIsSubmittingRate(true);
    setErrorMsg('');

    try {
      const newRate = await catalogAdminApi.createRoomRate({
        room_id: roomId,
        name: rateName.trim(),
        date_from: rateDateFrom,
        date_to: rateDateTo,
        // Schema enum is lowercase (ro/bb/hb/fb/ai); labels stay as shown.
        meal_plan: String(rateMealPlan).toLowerCase(),
        price_usd: Number(ratePriceUsd),
        supplier_cost_usd: Number(rateSupplierCostUsd),
        active: true,
      });

      toast({ ar: `تمت إضافة سعر «${newRate.name}» بنجاح.`, en: `Rate “${newRate.name}” added successfully.` });
      setRateName('');
      setRatePriceUsd('');
      setRateSupplierCostUsd('');
      setAddingRateForRoomId(null);
      await loadData();
      onUpdated?.();
    } catch (err) {
      setErrorMsg(errorText(err, lang, 'فشل إضافة سعر الغرفة على الخادم.'));
    } finally {
      setIsSubmittingRate(false);
    }
  };

  // API 162: attach a photo/video to a room.
  const handleRoomMediaUpload = async (room, e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      await catalogAdminApi.uploadRoomMedia(room.id, file, file.name);
      toast({ ar: `رُفعت وسائط ${room.name} إلى الخادم.`, en: `${room.name} media uploaded to the server.` });
      await loadData();
      onUpdated?.();
    } catch (err) {
      setErrorMsg(errorText(err, lang, 'تعذر رفع وسائط الغرفة.'));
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

  const mealPlanLabels = {
    ro: 'إقامة فقط (بدون وجبات)',
    bb: 'شامل الإفطار (BB)',
    hb: 'نصف إقامة (إفطار وعشاء)',
    fb: 'إقامة كاملة (3 وجبات)',
    ai: 'شامل كلياً (All Inclusive)',
  };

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
          {!isAddingRoom && (
            <button
              type="button"
              className="button primary"
              style={{ fontSize: 12, padding: '6px 12px' }}
              onClick={() => setIsAddingRoom(true)}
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

        {/* Add Room Box */}
        {isAddingRoom && (
          <div style={{ background: 'var(--panel-alt, rgba(0,0,0,0.03))', border: '1px solid var(--border)', borderRadius: 10, padding: 16, marginBottom: 20 }}>
            <h4 style={{ margin: '0 0 12px', fontSize: 14 }}>إضافة غرفة جديدة إلى {hotel.name}</h4>
            <form onSubmit={handleCreateRoom} className="ops-form-grid">
              <label className="ops-field wide">
                <span>اسم الغرفة<span className="required-mark">*</span></span>
                <input
                  type="text"
                  value={roomName}
                  onChange={e => setRoomName(e.target.value)}
                  placeholder="مثال: غرفة ديلوكس مزدوجة مع إطلالة"
                  required
                />
              </label>

              <label className="ops-field">
                <span>نوع الإطلالة</span>
                <input
                  type="text"
                  value={roomView}
                  onChange={e => setRoomView(e.target.value)}
                  placeholder="إطلالة بحر، إطلالة مدينة..."
                />
              </label>

              <label className="ops-field">
                <span>نوع الأسرّة</span>
                <input
                  type="text"
                  value={roomBeds}
                  onChange={e => setRoomBeds(e.target.value)}
                  placeholder="سرير كينج، سريران منفصلان..."
                />
              </label>

              <label className="ops-field">
                <span>السعة (بالغين)<span className="required-mark">*</span></span>
                <NumberInput
                  allowDecimals={false}
                  min={1}
                  max={10}
                  value={roomOccupancy}
                  onChange={e => setRoomOccupancy(e.target.value)}
                  placeholder="مثال: 2"
                  required
                />
              </label>

              <label className="ops-field">
                <span>إجمالي الغرف المتاحة<span className="required-mark">*</span></span>
                <NumberInput
                  allowDecimals={false}
                  min={1}
                  max={500}
                  value={roomUnits}
                  onChange={e => setRoomUnits(e.target.value)}
                  placeholder="مثال: 10"
                  required
                />
              </label>

              <div className="ops-form-actions wide" style={{ marginTop: 12, display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
                <button
                  type="button"
                  className="button secondary"
                  onClick={() => setIsAddingRoom(false)}
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  className="button primary"
                  disabled={isSubmittingRoom}
                >
                  {isSubmittingRoom ? 'جاري الإضافة...' : 'حفظ الغرفة على السيرفر'}
                </button>
              </div>
            </form>
          </div>
        )}

        {/* Loading state */}
        {isLoading ? (
          <DetailSkeleton sections={2} label="جاري تحميل الغرف والأسعار..." />
        ) : rooms.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '40px 20px', background: 'var(--panel-alt, rgba(0,0,0,0.02))', borderRadius: 10, border: '1px dashed var(--border)' }}>
            <p style={{ margin: '0 0 12px', color: 'var(--muted)', fontSize: 13 }}>
              لا توجد غرف مسجلة لهذا الفندق في قاعدة البيانات حتى الآن.
            </p>
            {!isAddingRoom && (
              <button
                type="button"
                className="button primary"
                onClick={() => setIsAddingRoom(true)}
              >
                + أضف أول غرفة الآن
              </button>
            )}
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            {rooms.map(room => {
              const roomRates = rates.filter(r => Number(r.room_id) === Number(room.id));
              const isAddingRate = addingRateForRoomId === room.id;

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
                        <span>سعة: {room.occupancy != null ? `${room.occupancy} أفراد` : 'غير محددة'} · </span>
                        <span>إجمالي الوحدات: {room.units_total != null ? room.units_total : 'غير محدد'}</span>
                      </div>
                    </div>

                    <div style={{ display: 'flex', gap: 8 }}>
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
                        onClick={() => {
                          setAddingRateForRoomId(isAddingRate ? null : room.id);
                          setRateName(`خطة سعر ${room.name}`);
                        }}
                      >
                        {isAddingRate ? 'إلغاء' : '+ إضافة سعر'}
                      </button>
                      <label className="button secondary" style={{ fontSize: 11, padding: '4px 8px', cursor: 'pointer' }}>
                        رفع صورة
                        <input
                          type="file"
                          accept="image/jpeg,image/png,image/webp,video/mp4,video/webm"
                          style={{ display: 'none' }}
                          onChange={e => handleRoomMediaUpload(room, e)}
                        />
                      </label>
                    </div>
                  </div>

                  {/* Add Rate Form for this room */}
                  {isAddingRate && (
                    <div style={{ background: 'var(--panel-alt, rgba(0,0,0,0.04))', border: '1px solid var(--border)', borderRadius: 8, padding: 12, marginBottom: 12 }}>
                      <h5 style={{ margin: '0 0 10px', fontSize: 13 }}>إضافة خطة سعر للغرفة</h5>
                      <form onSubmit={e => handleCreateRate(e, room.id)} className="ops-form-grid">
                        <label className="ops-field wide">
                          <span>اسم خطة السعر<span className="required-mark">*</span></span>
                          <input
                            type="text"
                            value={rateName}
                            onChange={e => setRateName(e.target.value)}
                            placeholder="مثال: سعر شامل الإفطار لشخصين"
                            required
                          />
                        </label>

                        <label className="ops-field">
                          <span>نظام الوجبات</span>
                          <select
                            value={rateMealPlan}
                            onChange={e => setRateMealPlan(e.target.value)}
                          >
                            <option value="bb">شامل الإفطار (BB)</option>
                            <option value="ro">إقامة فقط (RO)</option>
                            <option value="hb">نصف إقامة (HB)</option>
                            <option value="fb">إقامة كاملة (FB)</option>
                            <option value="ai">شامل كلياً (AI)</option>
                          </select>
                        </label>

                        <label className="ops-field">
                          <span>سعر البيع للعميل ($ دولار)<span className="required-mark">*</span></span>
                          <NumberInput
                            min={1}
                            value={ratePriceUsd}
                            onChange={e => setRatePriceUsd(e.target.value)}
                            placeholder="مثال: 100"
                            required
                          />
                        </label>

                        <label className="ops-field">
                          <span>صلاحية السعر من<span className="required-mark">*</span></span>
                          <input
                            type="date"
                            value={rateDateFrom}
                            max={rateDateTo || undefined}
                            onChange={e => setRateDateFrom(e.target.value)}
                            required
                          />
                        </label>

                        <label className="ops-field">
                          <span>صلاحية السعر إلى<span className="required-mark">*</span></span>
                          <input
                            type="date"
                            value={rateDateTo}
                            min={rateDateFrom || undefined}
                            onChange={e => setRateDateTo(e.target.value)}
                            required
                          />
                        </label>

                        <label className="ops-field">
                          <span>تكلفة المورّد ($ دولار)<span className="required-mark">*</span></span>
                          <NumberInput
                            min={0.01}
                            value={rateSupplierCostUsd}
                            onChange={e => setRateSupplierCostUsd(e.target.value)}
                            placeholder="مثال: 70"
                            required
                          />
                        </label>

                        <div className="ops-form-actions wide" style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 8 }}>
                          <button
                            type="button"
                            className="button secondary"
                            onClick={() => setAddingRateForRoomId(null)}
                          >
                            إلغاء
                          </button>
                          <button
                            type="submit"
                            className="button primary"
                            disabled={isSubmittingRate}
                          >
                            {isSubmittingRate ? 'جاري الحفظ...' : 'حفظ السعر'}
                          </button>
                        </div>
                      </form>
                    </div>
                  )}

                  {/* Room Rates List */}
                  <div>
                    <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--muted)', display: 'block', marginBottom: 6 }}>
                      خطط الأسعار والتوافر ({roomRates.length}):
                    </span>
                    {roomRates.length === 0 ? (
                      <p style={{ margin: 0, fontSize: 12, color: 'var(--muted)', fontStyle: 'italic' }}>
                        لا توجد خطط أسعار مسجلة لهذه الغرفة بعد.
                      </p>
                    ) : (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                        {roomRates.map(rate => (
                          <div
                            key={rate.id}
                            style={{
                              display: 'flex',
                              justifyContent: 'space-between',
                              alignItems: 'center',
                              padding: '8px 12px',
                              background: 'var(--panel-alt, rgba(0,0,0,0.02))',
                              borderRadius: 6,
                              fontSize: 12,
                              border: '1px solid var(--border)',
                            }}
                          >
                            <div>
                              <strong>{rate.name}</strong> ·{' '}
                              <span style={{ color: 'var(--muted)' }}>
                                {mealPlanLabels[String(rate.meal_plan || '').toLowerCase()] || rate.meal_plan || 'إقامة فقط'}
                              </span>
                              {rate.date_from && rate.date_to && (
                                <div style={{ color: 'var(--muted)', marginTop: 2 }}>
                                  الصلاحية: {rate.date_from} إلى {rate.date_to}
                                </div>
                              )}
                            </div>

                            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                              <span style={{ fontWeight: 700, color: 'var(--c-10b981)' }}>
                                {rate.price_usd} $
                              </span>
                              {rate.supplier_cost_usd > 0 && (
                                <span style={{ color: 'var(--muted)', fontSize: 11 }}>
                                  (التكلفة: {rate.supplier_cost_usd} $)
                                </span>
                              )}
                              <button
                                type="button"
                                style={{
                                  background: 'none',
                                  border: 'none',
                                  color: rate.active === false ? 'var(--c-10b981)' : 'var(--c-ef4444)',
                                  cursor: 'pointer',
                                  fontSize: 11,
                                  textDecoration: 'underline',
                                }}
                                onClick={() => handleToggleRateActive(rate)}
                              >
                                {rate.active === false ? 'تفعيل' : 'تعطيل'}
                              </button>
                            </div>
                          </div>
                        ))}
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

