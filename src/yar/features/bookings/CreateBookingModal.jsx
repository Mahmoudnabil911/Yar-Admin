import React, { useState, useEffect } from 'react';
import { usePrefs } from '../../i18n/prefs';
import { errorText } from '../../i18n/errorText';
import { useToast } from '../../components/ui/Toast';
import { Drawer } from '../../components/ui/Drawer';
import { NumberInput } from '../../components/ui/NumberInput';
import { bookingsApi } from '../../services/api/bookingsApi';
import { catalogAdminApi } from '../../services/api/catalogAdminApi';
import { audienceApi } from '../../services/api/audienceApi';

function toLocalDateTimeInput(date) {
  const pad = value => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function toLocalDateInput(date) {
  const pad = value => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

// API 039 passenger_details element; name/date_of_birth/gender are entered
// by the user (never invented), nationality/relationship have the
// contract defaults and stay editable.
function emptyPassenger(index) {
  return {
    first_name: '',
    last_name: '',
    nationality: 'IQ',
    date_of_birth: '',
    gender: '',
    relationship: index === 0 ? 'self' : 'spouse',
  };
}

// datetime-local value -> ISO with the Asia/Baghdad offset (+03:00),
// as API 039 requires for departure_at/return_at.
function toBaghdadIso(value) {
  const v = String(value || '').trim();
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(v)) return `${v}:00+03:00`;
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}$/.test(v)) return `${v}+03:00`;
  return v;
}

export function CreateBookingModal({ isOpen, open, onClose, onCreated, onSuccess }) {
  const isModalOpen = open !== undefined ? Boolean(open) : Boolean(isOpen);
  const toast = useToast();
  const { lang } = usePrefs();

  const [serviceType, setServiceType] = useState('package');
  const [customerId, setCustomerId] = useState('');

  // Available data from Odoo backend
  const [usersList, setUsersList] = useState([]);
  const [roomRates, setRoomRates] = useState([]);
  const [servicesList, setServicesList] = useState([]);
  const [optionsList, setOptionsList] = useState([]);
  const [carCityRates, setCarCityRates] = useState([]);
  const [roomsList, setRoomsList] = useState([]);
  const [hotelsList, setHotelsList] = useState([]);
  const [carCity, setCarCity] = useState('');
  const [carTripType, setCarTripType] = useState('pickup');
  const [isLoadingCatalog, setIsLoadingCatalog] = useState(false);
  const [roomRatesError, setRoomRatesError] = useState('');
  const [catalogLoadError, setCatalogLoadError] = useState('');

  // Hotel specific fields
  const [hotelRateId, setHotelRateId] = useState('');
  const [checkin, setCheckin] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 1);
    return toLocalDateInput(d);
  });
  const [checkout, setCheckout] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 4);
    return toLocalDateInput(d);
  });

  // Services / Packages / Cars / Tours / Transfers
  const [serviceId, setServiceId] = useState('');
  const [serviceOptionId, setServiceOptionId] = useState('');
  const [departureAt, setDepartureAt] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 2);
    d.setHours(9, 0, 0, 0);
    return toLocalDateTimeInput(d);
  });
  const [returnAt, setReturnAt] = useState('');

  // Common counters
  const [quantity, setQuantity] = useState(1);
  const [adults, setAdults] = useState(2);
  const [children, setChildren] = useState(0);
  // One passenger_details entry per traveller (adults + children).
  const [passengers, setPassengers] = useState(() => [emptyPassenger(0), emptyPassenger(1)]);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  // Fetch live catalog items and users when modal opens
  useEffect(() => {
    if (!isModalOpen) return;
    let cancelled = false;

    async function loadBackendData() {
      setIsLoadingCatalog(true);
      try {
        const [usersRes, ratesRes, servicesRes, optionsRes, carRatesRes, roomsRes, hotelsRes] = await Promise.allSettled([
          audienceApi.getCustomers({ limit: 100, offset: 0, active: true }),
          catalogAdminApi.getRoomRates(),
          catalogAdminApi.getServices(),
          catalogAdminApi.getServiceOptions(),
          catalogAdminApi.getCarCityRates(),
          catalogAdminApi.getRooms(),
          catalogAdminApi.getHotels(),
        ]);

        if (!cancelled) {
          const failures = [usersRes, ratesRes, servicesRes, optionsRes, carRatesRes, roomsRes, hotelsRes].filter(result => result.status === 'rejected');
          setCatalogLoadError(failures.length ? 'تعذر تحميل بعض بيانات العملاء أو الخدمات. أعد المحاولة قبل إنشاء الحجز.' : '');
          if (usersRes.status === 'fulfilled' && Array.isArray(usersRes.value?.items)) {
            const verifiedCustomers = usersRes.value.items.filter(user => user.verified === true && user.active !== false);
            setUsersList(verifiedCustomers);
            setCustomerId(current => verifiedCustomers.some(user => String(user.id) === String(current)) ? current : '');
          }
          if (ratesRes.status === 'fulfilled' && Array.isArray(ratesRes.value?.items)) {
            const activeRates = ratesRes.value.items.filter(rate => rate.active !== false && rate.published !== false);
            setRoomRates(activeRates);
            setRoomRatesError('');
            setHotelRateId(current => activeRates.some(rate => String(rate.id) === String(current)) ? current : '');
          } else if (ratesRes.status === 'rejected') {
            setRoomRates([]);
            setHotelRateId('');
            setRoomRatesError(ratesRes.reason instanceof Error ? ratesRes.reason.message : 'تعذر تحميل أسعار الغرف.');
          }
          if (servicesRes.status === 'fulfilled' && Array.isArray(servicesRes.value?.items)) {
            setServicesList(servicesRes.value.items);
          }
          if (optionsRes.status === 'fulfilled' && Array.isArray(optionsRes.value?.items)) {
            setOptionsList(optionsRes.value.items);
          }
          if (carRatesRes.status === 'fulfilled' && Array.isArray(carRatesRes.value?.items)) {
            setCarCityRates(carRatesRes.value.items.filter(rate => rate.active !== false));
          }
          if (roomsRes.status === 'fulfilled' && Array.isArray(roomsRes.value?.items)) {
            setRoomsList(roomsRes.value.items);
          }
          if (hotelsRes.status === 'fulfilled' && Array.isArray(hotelsRes.value?.items)) {
            setHotelsList(hotelsRes.value.items);
          }
        }
      } catch (err) {
        console.warn('Could not load backend options:', err);
      } finally {
        if (!cancelled) setIsLoadingCatalog(false);
      }
    }

    loadBackendData();
    return () => { cancelled = true; };
  }, [isModalOpen]);

  useEffect(() => {
    const count = Math.max(1, (Number(adults) || 0) + (Number(children) || 0));
    setPassengers(current => {
      if (current.length === count) return current;
      if (current.length > count) return current.slice(0, count);
      return [
        ...current,
        ...Array.from({ length: count - current.length }, (_, i) => emptyPassenger(current.length + i)),
      ];
    });
  }, [adults, children]);

  // Update selected serviceId when serviceType changes
  useEffect(() => {
    const matching = servicesList.filter(s => s.service_type === serviceType && s.active !== false && s.published !== false);
    setServiceId(current => matching.some(service => String(service.id) === String(current)) ? current : '');
  }, [serviceType, servicesList]);

  if (!isModalOpen) return null;

  const updatePassenger = (index, field, value) => {
    setPassengers(current => current.map((passenger, i) => (
      i === index ? { ...passenger, [field]: value } : passenger
    )));
  };

  const handleReloadRoomRates = async () => {
    setIsLoadingCatalog(true);
    setRoomRatesError('');
    try {
      const result = await catalogAdminApi.getRoomRates(undefined, true);
      const activeRates = (result.items || []).filter(rate => rate.active !== false && rate.published !== false);
      setRoomRates(activeRates);
      setHotelRateId('');
    } catch (err) {
      setRoomRatesError(errorText(err, lang, 'تعذر تحميل أسعار الغرف.'));
    } finally {
      setIsLoadingCatalog(false);
    }
  };

  const handleSubmit = async e => {
    e.preventDefault();
    setErrorMsg('');
    setIsSubmitting(true);

    try {
      const adultsCount = Number(adults);
      const childrenCount = Number(children);
      if (!Number.isInteger(adultsCount) || adultsCount < 1) {
        throw new Error('عدد البالغين يجب أن يكون 1 على الأقل.');
      }
      if (!Number.isInteger(childrenCount) || childrenCount < 0) {
        throw new Error('عدد الأطفال لا يمكن أن يكون سالباً.');
      }

      // customer_id is required for a staff booking (API 039).
      const parsedCustomerId = parseInt(String(customerId || '').trim(), 10);
      if (!customerId || Number.isNaN(parsedCustomerId) || parsedCustomerId <= 0
        || !usersList.some(user => String(user.id) === String(parsedCustomerId))) {
        throw new Error('اختر عميلاً موثقاً من القائمة؛ رقم العميل (customer_id) مطلوب لحجز الموظف ولا يمكن الحفظ بدونه.');
      }

      // passenger_details: exactly adults + children entries, each with
      // first_name, last_name, nationality, date_of_birth, gender and
      // relationship. No phone/passport, no invented values.
      const travellerCount = adultsCount + childrenCount;
      if (passengers.length !== travellerCount) {
        throw new Error('عدد بيانات المسافرين يجب أن يساوي عدد البالغين + الأطفال.');
      }
      const passengerDetails = passengers.map((passenger, index) => {
        const label = `المسافر ${index + 1}`;
        const firstName = passenger.first_name.trim();
        const lastName = passenger.last_name.trim();
        const nationality = passenger.nationality.trim().toUpperCase();
        const dateOfBirth = passenger.date_of_birth.trim();
        if (!firstName) throw new Error(`${label}: اكتب الاسم الأول.`);
        if (!lastName) throw new Error(`${label}: اكتب اسم العائلة.`);
        const dobParts = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateOfBirth);
        const dobDate = dobParts
          ? new Date(Date.UTC(Number(dobParts[1]), Number(dobParts[2]) - 1, Number(dobParts[3])))
          : null;
        if (!dobDate
          || dobDate.getUTCFullYear() !== Number(dobParts[1])
          || dobDate.getUTCMonth() !== Number(dobParts[2]) - 1
          || dobDate.getUTCDate() !== Number(dobParts[3])
          || dateOfBirth > toLocalDateInput(new Date())) {
          throw new Error(`${label}: اكتب تاريخ ميلاد صحيحاً بصيغة YYYY-MM-DD ولا يكون في المستقبل.`);
        }
        if (passenger.gender !== 'male' && passenger.gender !== 'female') {
          throw new Error(`${label}: اختر الجنس.`);
        }
        if (!/^[A-Z]{2}$/.test(nationality)) {
          throw new Error(`${label}: اكتب الجنسية برمز من حرفين مثل IQ.`);
        }
        if (passenger.relationship !== 'self' && passenger.relationship !== 'spouse') {
          throw new Error(`${label}: اختر العلاقة (self أو spouse).`);
        }
        return {
          first_name: firstName,
          last_name: lastName,
          nationality,
          date_of_birth: dateOfBirth,
          gender: passenger.gender,
          relationship: passenger.relationship,
        };
      });

      const base = {
        service_type: serviceType,
        customer_id: parsedCustomerId,
        adults: adultsCount,
        children: childrenCount,
        passenger_details: passengerDetails,
      };
      let payload;

      if (serviceType === 'hotel') {
        if (!roomRates.some(rate => String(rate.id) === String(hotelRateId))) throw new Error('اختر سعر غرفة موجوداً من القائمة أو أعد تحميل أسعار الغرف.');
        if (!checkin || !checkout) throw new Error('يرجى تحديد تاريخ الوصول والمغادرة.');
        if (checkin >= checkout) throw new Error('تاريخ المغادرة يجب أن يكون بعد تاريخ الوصول.');
        // Hotel: hotel_rate_id only (no service_id/service_option_id),
        // quantity = number of rooms, checkin/checkout dates.
        payload = {
          ...base,
          quantity: Math.max(1, Number(quantity) || 1),
          hotel_rate_id: parseInt(hotelRateId, 10),
          checkin,
          checkout,
        };
      } else if (serviceType === 'package') {
        if (!serviceId) throw new Error('يرجى اختيار الخدمة المطلوبة.');
        if (!serviceOptionId) throw new Error('يرجى اختيار خيار الباقة (service_option_id مطلوب لحجز الباقة).');
        const chosenOption = optionsList.find(o => String(o.id) === String(serviceOptionId));
        if (!chosenOption || String(chosenOption.service_id) !== String(serviceId)) {
          throw new Error('الخيار المحدد لا يتبع الخدمة المختارة؛ أعد اختيار الخيار.');
        }
        // Package: quantity = adults + children, no dates in the contract.
        payload = {
          ...base,
          quantity: travellerCount,
          service_id: parseInt(serviceId, 10),
          service_option_id: parseInt(serviceOptionId, 10),
        };
      } else if (serviceType === 'tour') {
        if (!serviceId) throw new Error('يرجى اختيار الخدمة المطلوبة.');
        if (!departureAt) throw new Error('يرجى تحديد موعد الانطلاق.');
        // Tour: quantity = adults + children, departure_at ISO +03:00.
        payload = {
          ...base,
          quantity: travellerCount,
          service_id: parseInt(serviceId, 10),
          departure_at: toBaghdadIso(departureAt),
        };
      } else if (serviceType === 'car') {
        if (!serviceId) throw new Error('يرجى اختيار الخدمة المطلوبة.');
        const service = servicesList.find(item => String(item.id) === String(serviceId));
        const serviceRates = carCityRates.filter(item => String(item.service_id) === String(serviceId));
        const rate = serviceRates.find(item => String(item.city) === String(carCity))
          || (serviceRates.length === 1 ? serviceRates[0] : null);
        if (!rate && !service?.city) throw new Error('لا يوجد سعر مدينة مسجل لهذه السيارة؛ أضف سعر مدينة أولاً.');
        if (!rate && serviceRates.length > 1) throw new Error('اختر مدينة السيارة من القائمة.');
        if (carTripType === 'roundtrip' && !returnAt) {
          throw new Error('يرجى تحديد موعد العودة لرحلة الذهاب والعودة.');
        }
        payload = {
          ...base,
          quantity: Math.max(1, Number(quantity) || 1),
          service_id: parseInt(serviceId, 10),
          car_city: rate?.city || service.city,
          car_trip_type: carTripType,
          ...(rate ? { car_rate_id: rate.id } : {}),
          ...(carTripType === 'roundtrip' ? { return_at: toBaghdadIso(returnAt) } : {}),
        };
      } else {
        // transfer
        if (!serviceId) throw new Error('يرجى اختيار الخدمة المطلوبة.');
        if (!departureAt) throw new Error('يرجى تحديد موعد الانطلاق.');
        payload = {
          ...base,
          quantity: Math.max(1, Number(quantity) || 1),
          service_id: parseInt(serviceId, 10),
          departure_at: toBaghdadIso(departureAt),
        };
      }

      // Execute live creation via API 039
      const createdRecord = await bookingsApi.createBooking(payload);

      toast({ ar: `تم إنشاء الحجز على السيرفر بنجاح برقم ${createdRecord.reference || createdRecord.id}.`, en: `Booking created on the server successfully (${createdRecord.reference || createdRecord.id}).` });
      window.dispatchEvent(new CustomEvent('yar:bookings-updated', { detail: createdRecord }));
      (onSuccess || onCreated)?.(createdRecord);
      onClose();
    } catch (err) {
      setErrorMsg(errorText(err, lang, 'حدث خطأ أثناء إرسال الحجز إلى الخادم.'));
    } finally {
      setIsSubmitting(false);
    }
  };

  const matchingServices = servicesList.filter(s => s.service_type === serviceType && s.active !== false && s.published !== false);
  const matchingOptions = optionsList.filter(o => String(o.service_id) === String(serviceId) && o.active !== false && o.published !== false);

  const serviceTypeLabels = {
    package: 'باقة سفر متكاملة',
    tour: 'جولة سياحية',
    transfer: 'نقل واستقبال',
    car: 'تأجير سيارة',
    hotel: 'حجز فندقي',
  };

  return (
    <Drawer
      open={isModalOpen}
      onClose={onClose}
      eyebrow="حجز جديد"
      title="إدخال حجز جديد"
    >
      <div className="ops-create-modal" style={{ padding: '4px 0' }}>
        <p className="ops-note" style={{ marginBottom: 16, fontSize: 13, lineHeight: 1.6, color: 'var(--muted)' }}>
          يتم تسجيل الحجز مباشرة في قاعدة البيانات، وتُحسب الأسعار وسعر صرف العملات والخصومات آلياً.
        </p>

        {errorMsg && (
          <div className="ops-form-error wide" role="alert" style={{ marginBottom: 16, padding: '10px 14px', background: 'rgba(239, 68, 68, 0.1)', border: '1px solid var(--c-ef4444)', borderRadius: 8, color: 'var(--c-ef4444)', fontSize: 13 }}>
            <strong>خطأ: </strong> {errorMsg}
          </div>
        )}
        {catalogLoadError && <div className="ops-form-error wide" role="alert" style={{ marginBottom: 16 }}>{catalogLoadError}</div>}

        <form className="ops-form-grid" onSubmit={handleSubmit}>
          {/* Service Type */}
          <label className="ops-field wide">
            <span>نوع الخدمة<span className="required-mark">*</span></span>
            <select
              value={serviceType}
              onChange={e => setServiceType(e.target.value)}
              style={{ fontWeight: 600 }}
            >
              <option value="package">باقة سفر متكاملة</option>
              <option value="hotel">حجز فندقي</option>
              <option value="tour">جولة سياحية</option>
              <option value="transfer">نقل واستقبال</option>
              <option value="car">تأجير سيارة</option>
            </select>
          </label>

          {/* Customer Dropdown */}
          <label className="ops-field wide">
            <span>حساب العميل الموثق<span className="required-mark">*</span></span>
            <select
              value={customerId}
              onChange={e => setCustomerId(e.target.value)}
              required
            >
              <option value="">-- اختر عميلاً موثقاً --</option>
              {usersList.map(u => (
                <option key={u.id} value={u.id}>
                  {u.name}
                </option>
              ))}
            </select>
            <small style={{ color: 'var(--muted)', fontSize: 11, marginTop: 4 }}>
              رقم العميل (customer_id) مطلوب لحجز الموظف، ولا يمكن الحفظ بدونه.
            </small>
          </label>

          {/* Hotel Specific Fields */}
          {serviceType === 'hotel' ? (
            <>
              <div className="ops-field wide" style={{ marginBottom: 8 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                  <span style={{ fontWeight: 600 }}>سعر الغرفة<span className="required-mark">*</span></span>
                </div>

                {roomRates.length > 0 ? (
                  <select
                    value={hotelRateId}
                    onChange={e => setHotelRateId(e.target.value)}
                    required
                  >
                    <option value="">-- اختر الغرفة من القائمة --</option>
                    {roomRates.map(r => {
                      const room = roomsList.find(item => String(item.id) === String(r.room_id));
                      const hotel = hotelsList.find(item => String(item.id) === String(room?.hotel_id));
                      const parts = [
                        hotel?.name,
                        room?.name,
                        r.name || 'خطة سعر',
                        r.meal_plan ? String(r.meal_plan).toUpperCase() : null,
                        r.date_from && r.date_to ? `${r.date_from} ← ${r.date_to}` : null,
                        r.price_usd ? `${r.price_usd} دولار` : null,
                      ].filter(Boolean);
                      return (
                        <option key={r.id} value={r.id}>
                          {parts.join(' · ')}
                        </option>
                      );
                    })}
                  </select>
                ) : (
                  <div>
                    <small style={{ color: 'var(--c-ef4444)', fontSize: 11, marginTop: 4, display: 'block' }}>
                      {roomRatesError || 'لا توجد أسعار غرف محمّلة. يجب اختيار سعر غرفة موجود على الخادم؛ لا يمكن إدخال رقم يدوي.'}
                    </small>
                    {roomRatesError && <button type="button" className="quiet-button" onClick={handleReloadRoomRates} disabled={isLoadingCatalog}>
                      {isLoadingCatalog ? 'جاري إعادة التحميل...' : 'إعادة تحميل أسعار الغرف'}
                    </button>}
                  </div>
                )}
              </div>

              <label className="ops-field">
                <span>تاريخ الوصول<span className="required-mark">*</span></span>
                <input
                  type="date"
                  value={checkin}
                  onChange={e => setCheckin(e.target.value)}
                  required
                />
              </label>

              <label className="ops-field">
                <span>تاريخ المغادرة<span className="required-mark">*</span></span>
                <input
                  type="date"
                  value={checkout}
                  onChange={e => setCheckout(e.target.value)}
                  required
                />
              </label>
            </>
          ) : (
            /* Service / Package / Tour / Transfer / Car Fields */
            <>
              <div className="ops-field wide" style={{ marginBottom: 8 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                  <span style={{ fontWeight: 600 }}>الخدمة المطلوبة<span className="required-mark">*</span></span>
                </div>

                {matchingServices.length > 0 ? (
                  <select
                    value={serviceId}
                    onChange={e => { setServiceId(e.target.value); setServiceOptionId(''); setCarCity(''); }}
                    required
                  >
                    <option value="">-- اختر الخدمة من القائمة --</option>
                    {matchingServices.map(s => (
                      <option key={s.id} value={s.id}>
                        {s.name} {s.city ? `· ${s.city}` : ''} {s.price_usd ? `(${s.price_usd} دولار)` : ''}
                      </option>
                    ))}
                  </select>
                ) : (
                  <div>
                    <small style={{ color: 'var(--c-ef4444)', fontSize: 11, marginTop: 4, display: 'block' }}>
                      لا توجد خدمة نشطة من نوع «{serviceTypeLabels[serviceType]}» في الخادم. أضف الخدمة من إدارة الخدمات ثم أعد المحاولة.
                    </small>
                  </div>
                )}
              </div>

              {/* Service Option Dropdown: package only, required by API 039 */}
              {serviceType === 'package' && (
              <label className="ops-field wide">
                <span>خيار الباقة<span className="required-mark">*</span></span>
                {matchingOptions.length > 0 ? (
                  <select
                    value={serviceOptionId}
                    onChange={e => setServiceOptionId(e.target.value)}
                    required
                  >
                    <option value="">-- اختر خيار الباقة --</option>
                    {matchingOptions.map(o => (
                      <option key={o.id} value={o.id}>
                        {o.name} {o.price_usd ? `(+${o.price_usd} دولار)` : ''}
                      </option>
                    ))}
                  </select>
                ) : (
                  <span className="ops-note">لا توجد خيارات نشطة لهذه الباقة، وخيار الباقة مطلوب لإنشاء الحجز.</span>
                )}
              </label>
              )}

              {serviceType === 'car' && (
                <>
                  <label className="ops-field">
                    <span>مدينة السيارة<span className="required-mark">*</span></span>
                    <select value={carCity} onChange={e => setCarCity(e.target.value)}>
                      <option value="">-- اختر المدينة --</option>
                      {Array.from(new Set(
                        carCityRates
                          .filter(rate => String(rate.service_id) === String(serviceId))
                          .map(rate => rate.city)
                          .filter(Boolean),
                      )).map(city => (
                        <option key={city} value={city}>{city}</option>
                      ))}
                    </select>
                  </label>
                  <label className="ops-field">
                    <span>نوع الرحلة<span className="required-mark">*</span></span>
                    <select value={carTripType} onChange={e => setCarTripType(e.target.value)}>
                      <option value="pickup">استقبال / توصيل (pickup)</option>
                      <option value="roundtrip">ذهاب وعودة (roundtrip)</option>
                    </select>
                  </label>
                </>
              )}

              {(serviceType === 'tour' || serviceType === 'transfer') && (
                <label className="ops-field">
                  <span>موعد الانطلاق (بتوقيت بغداد)<span className="required-mark">*</span></span>
                  <input
                    type="datetime-local"
                    value={departureAt}
                    onChange={e => setDepartureAt(e.target.value)}
                    required
                  />
                </label>
              )}

              {serviceType === 'car' && carTripType === 'roundtrip' && (
                <label className="ops-field">
                  <span>موعد العودة (بتوقيت بغداد)<span className="required-mark">*</span></span>
                  <input
                    type="datetime-local"
                    value={returnAt}
                    onChange={e => setReturnAt(e.target.value)}
                    required
                  />
                </label>
              )}
            </>
          )}

          {/* Counts: quantity is rooms (hotel) or units (car/transfer);
              package/tour quantity is derived as adults + children. */}
          {(serviceType === 'hotel' || serviceType === 'car' || serviceType === 'transfer') && (
            <label className="ops-field">
              <span>{serviceType === 'hotel' ? 'عدد الغرف' : 'الكمية'}<span className="required-mark">*</span></span>
              <NumberInput
                allowDecimals={false}
                min="1"
                max="20"
                value={quantity}
                onChange={e => setQuantity(Number(e.target.value))}
                required
              />
            </label>
          )}

          <label className="ops-field">
            <span>عدد البالغين<span className="required-mark">*</span></span>
            <NumberInput
              allowDecimals={false}
              min="1"
              max="50"
              value={adults}
              onChange={e => setAdults(Number(e.target.value))}
              required
            />
          </label>

          <label className="ops-field">
            <span>عدد الأطفال</span>
            <NumberInput
              allowDecimals={false}
              min="0"
              max="20"
              value={children}
              onChange={e => setChildren(Number(e.target.value))}
            />
          </label>

          {/* Passenger details: one entry per traveller (adults + children) */}
          <div className="ops-field wide">
            <span style={{ fontWeight: 600 }}>
              بيانات المسافرين ({passengers.length})<span className="required-mark">*</span>
            </span>
            <small style={{ color: 'var(--muted)', fontSize: 11, marginTop: 4, display: 'block' }}>
              لكل مسافر: الاسم الأول واسم العائلة وتاريخ الميلاد والجنس إلزامية، والجنسية افتراضياً IQ والعلاقة افتراضياً self للأول وspouse للباقين، ويمكن تعديلهما.
            </small>
            {passengers.map((passenger, index) => (
              <fieldset key={index} style={{ border: '1px solid var(--border)', borderRadius: 8, padding: 12, marginTop: 12 }}>
                <legend style={{ fontSize: 12, fontWeight: 600, padding: '0 6px' }}>المسافر {index + 1}</legend>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 12 }}>
                  <label className="ops-field">
                    <span>الاسم الأول<span className="required-mark">*</span></span>
                    <input type="text" value={passenger.first_name} onChange={e => updatePassenger(index, 'first_name', e.target.value)} required />
                  </label>
                  <label className="ops-field">
                    <span>اسم العائلة<span className="required-mark">*</span></span>
                    <input type="text" value={passenger.last_name} onChange={e => updatePassenger(index, 'last_name', e.target.value)} required />
                  </label>
                  <label className="ops-field">
                    <span>تاريخ الميلاد<span className="required-mark">*</span></span>
                    <input type="date" value={passenger.date_of_birth} onChange={e => updatePassenger(index, 'date_of_birth', e.target.value)} required />
                  </label>
                  <label className="ops-field">
                    <span>الجنس<span className="required-mark">*</span></span>
                    <select value={passenger.gender} onChange={e => updatePassenger(index, 'gender', e.target.value)} required>
                      <option value="">-- اختر الجنس --</option>
                      <option value="male">ذكر (male)</option>
                      <option value="female">أنثى (female)</option>
                    </select>
                  </label>
                  <label className="ops-field">
                    <span>الجنسية<span className="required-mark">*</span></span>
                    <input type="text" dir="ltr" maxLength="2" value={passenger.nationality} onChange={e => updatePassenger(index, 'nationality', e.target.value.toUpperCase())} required />
                  </label>
                  <label className="ops-field">
                    <span>العلاقة<span className="required-mark">*</span></span>
                    <select value={passenger.relationship} onChange={e => updatePassenger(index, 'relationship', e.target.value)} required>
                      <option value="self">المسافر نفسه (self)</option>
                      <option value="spouse">زوج/زوجة (spouse)</option>
                    </select>
                  </label>
                </div>
              </fieldset>
            ))}
          </div>

          {/* Submit Buttons */}
          <div className="ops-form-actions wide" style={{ marginTop: 20, display: 'flex', gap: 12, justifyContent: 'flex-end' }}>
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
              {isSubmitting ? 'جاري الحفظ...' : 'تأكيد وحفظ الحجز'}
            </button>
          </div>
        </form>
      </div>
    </Drawer>
  );
}

export default CreateBookingModal;
