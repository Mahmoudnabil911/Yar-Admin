import React, { useState, useEffect } from 'react';
import { usePrefs } from '../../i18n/prefs';
import { errorText } from '../../i18n/errorText';
import {
  AirTripType, CabinType, MaxStopsQuantity, PricingSourceType, RequestOption, SearchLocationType,
  AirQueueStatus, ticketIssuanceOf, isTicketed, priceChanged, Gender, PassengerType, PassengerTitle, SeatPreference, MealPreference,
} from '../../integrations/partocrs';
import { isAuthenticated } from '../../services/api/authApi';
import { flightsApi } from '../../services/api/flightsApi';
import { NumberInput } from '../../components/ui/NumberInput';

const STATUS_AR = {
  [AirQueueStatus.Booked]: 'محجوز (غير صادر)', [AirQueueStatus.Pending]: 'معلّق', [AirQueueStatus.Waitlist]: 'قائمة انتظار',
  [AirQueueStatus.TicketinProcess]: 'الإصدار قيد المعالجة', [AirQueueStatus.Ticketed]: 'صادر', [AirQueueStatus.Cancelled]: 'ملغي',
  [AirQueueStatus.Exception]: 'استثناء',
};
const ISSUANCE_AR = { not_requested: 'لم يُطلب الإصدار', in_process: 'قيد الإصدار', ticketed: 'صادرة', voided_or_cancelled: 'ملغاة / مبطلة', exception: 'استثناء' };
const total = it => it?.AirItineraryPricingInfo?.ItinTotalFare?.TotalFare;
const cur = it => it?.AirItineraryPricingInfo?.ItinTotalFare?.Currency || '';
const fmtTime = s => (s ? s.slice(11, 16) : '—');
const isoDate = d => d.toISOString().slice(0, 10);
const todayIso = () => isoDate(new Date());
const futureIso = days => isoDate(new Date(Date.now() + days * 24 * 60 * 60 * 1000));
const emptyTraveler = () => ({
  first: '', last: '', passport: '', dob: '', gender: '', title: '',
  nationality: '', passportCountry: '', passportExpiry: '',
});

/** PartoCRS flight integration panel — checks live API 127 status when authenticated and uses backend APIs when enabled. */
export default function PartoFlightPanel({ flightStatus: propFlightStatus = null }) {
  const { lang } = usePrefs();
  const [liveStatus, setLiveStatus] = useState(propFlightStatus);
  const [airports, setAirports] = useState([]);
  const [trip, setTrip] = useState('oneway');
  const [legs, setLegs] = useState([{ from: '', to: '', date: '' }, { from: '', to: '', date: '' }]);
  const [adults, setAdults] = useState(1);
  const [results, setResults] = useState([]);
  const [searchId, setSearchId] = useState(null);
  const [selected, setSelected] = useState(null);
  const [rules, setRules] = useState(null);
  const [reval, setReval] = useState(null);
  const [accepted, setAccepted] = useState(false);
  const [travelers, setTravelers] = useState([emptyTraveler()]);
  const [contact, setContact] = useState({ phone: '', email: '' });
  const [booking, setBooking] = useState(null);
  const [log, setLog] = useState([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (propFlightStatus !== null) {
      setLiveStatus(propFlightStatus);
      return;
    }
    // API 127 is the server source of truth for flight availability.
    flightsApi.getFlightStatus()
      .then(data => setLiveStatus(data))
      .catch(() => setLiveStatus(null));
  }, [propFlightStatus]);

  const hasAuth = isAuthenticated();
  const backendEnabled = Boolean(hasAuth && liveStatus?.flights_configured && liveStatus?.flight_search_enabled);

  useEffect(() => {
    if (!backendEnabled) return;
    flightsApi.searchAirports('', 100)
      .then(res => setAirports(res.items || []))
      .catch(() => {});
  }, [backendEnabled]);
  const adultsCount = Math.min(9, Math.max(1, Number(adults) || 1));

  // One distinct traveler record per adult; never duplicate a single traveler.
  useEffect(() => {
    setTravelers(prev => Array.from({ length: adultsCount }, (_, i) => prev[i] || emptyTraveler()));
  }, [adultsCount]);

  const updateTraveler = (index, field, value) =>
    setTravelers(prev => prev.map((t, i) => (i === index ? { ...t, [field]: value } : t)));

  const callFlightOp = async (opName, request) => {
    if (!backendEnabled) {
      throw new Error('خدمة الطيران غير متاحة حاليًا؛ لم يُرسل أي طلب بحث أو حجز أو إصدار.');
    }
    const data = await flightsApi.callPartoOperation(opName, request);
    return { data };
  };

  const push = (op, res) => setLog(l => [{ op, ok: res.data?.Success !== false, at: new Date().toISOString(), msg: res.data?.Error?.Message || '' }, ...l].slice(0, 12));
  const activeLegs = trip === 'oneway' ? legs.slice(0, 1) : legs;

  const search = async e => {
    e.preventDefault();
    if (!backendEnabled) {
      setError('خدمة الطيران غير متاحة حاليًا؛ البحث والحجز والإصدار معطّلة ولا تُرسل أي بيانات.');
      return;
    }
    const today = todayIso();
    for (const leg of activeLegs) {
      if (!/^[A-Z]{3}$/.test(leg.from) || !/^[A-Z]{3}$/.test(leg.to)) {
        setError('أدخل رمز مطار صحيحًا من 3 أحرف لكل مقطع.');
        return;
      }
      if (!leg.date || leg.date < today) {
        setError('اختر تاريخ سفر اليوم أو بعده؛ لا يمكن البحث بتواريخ منتهية.');
        return;
      }
    }
    if (activeLegs.length > 1 && activeLegs.some((leg, i) => i > 0 && leg.date < activeLegs[i - 1].date)) {
      setError('رتّب تواريخ المقاطع بحيث لا يسبق مقطعٌ المقطعَ الذي قبله.');
      return;
    }
    setError(''); setSelected(null); setReval(null); setBooking(null); setRules(null); setBusy(true);
    try {
      const res = await callFlightOp('AirLowFareSearch', {
        PricingSourceType: PricingSourceType.All, RequestOption: RequestOption.Fifty,
        AdultCount: adultsCount, ChildCount: 0, InfantCount: 0, IsGenuine: false,
        TravelPreference: { CabinType: CabinType.Y, MaxStopsQuantity: MaxStopsQuantity.All, AirTripType: trip === 'round' ? AirTripType.Return : trip === 'multi' ? AirTripType.OpenJaw : AirTripType.OneWay },
        OriginDestinationInformations: activeLegs.map(l => ({ OriginLocationCode: l.from, DestinationLocationCode: l.to, DepartureDateTime: `${l.date}T00:00:00`, OriginType: SearchLocationType.Airport, DestinationType: SearchLocationType.Airport })),
      });
      push('AirLowFareSearch', res);
      setSearchId(res.data?.SearchId ?? null);
      setResults(res.data?.PricedItineraries || []);
    } catch (err) {
      setError(errorText(err, lang, 'تعذر تنفيذ البحث عن الرحلات.'));
    } finally {
      setBusy(false);
    }
  };

  const choose = async it => {
    setSelected(it); setReval(null); setAccepted(false); setBooking(null);
    try {
      const [r, b] = await Promise.all([
        callFlightOp('AirRules', { FareSourceCode: it.FareSourceCode }),
        callFlightOp('AirBaggages', { FareSourceCode: it.FareSourceCode }),
      ]);
      push('AirRules', r); push('AirBaggages', b);
      setRules({ rules: r.data?.FareRules || [], baggage: b.data?.BaggageInfoes || [] });
    } catch (err) {
      setError(errorText(err, lang, 'تعذر جلب القواعد والأمتعة.'));
    }
  };

  const revalidate = async () => {
    const before = total(selected);
    try {
      const res = await callFlightOp('AirRevalidate', { FareSourceCode: selected.FareSourceCode });
      push('AirRevalidate', res);
      if (!res.data?.Success) return setError(res.data?.Error?.Message || 'Revalidation failed');
      const after = total(res.data.PricedItinerary);
      setReval({ before, after, changed: priceChanged(before, after) });
    } catch (err) {
      setError(errorText(err, lang, 'تعذر إعادة التحقق من السعر.'));
    }
  };

  const book = async () => {
    setError('');
    if (!backendEnabled) {
      setError('خدمة الطيران غير متاحة حاليًا؛ لا يمكن إنشاء حجز أو إصدار تذكرة من هذه اللوحة.');
      return;
    }
    // No placeholder traveler/contact data: every field sent to the supplier
    // must be typed in for this booking, one distinct record per adult.
    if (!/^\+?[0-9\s-]{7,}$/.test(contact.phone.trim()) || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contact.email.trim())) {
      setError('أدخل رقم هاتف وبريدًا إلكترونيًا حقيقيين لجهة اتصال الحجز.');
      return;
    }
    const today = todayIso();
    const passportNumbers = new Set();
    for (let i = 0; i < travelers.length; i += 1) {
      const t = travelers[i];
      const label = `المسافر ${i + 1}`;
      if (!t.first.trim() || !t.last.trim() || !t.passport.trim() || !t.dob || t.gender === '' || t.title === ''
        || !/^[A-Z]{2}$/.test(t.nationality) || !/^[A-Z]{2}$/.test(t.passportCountry) || !t.passportExpiry) {
        setError(`أكمل بيانات ${label} كلها كما في جواز السفر (الاسم، الجواز، الميلاد، الجنس، اللقب، الجنسية، بلد الجواز وانتهاؤه).`);
        return;
      }
      if (t.dob >= today) {
        setError(`تاريخ ميلاد ${label} يجب أن يكون في الماضي.`);
        return;
      }
      if (t.passportExpiry <= today) {
        setError(`جواز سفر ${label} منتهٍ أو ينتهي اليوم؛ أدخل جوازًا ساريًا.`);
        return;
      }
      const passportKey = t.passport.trim().toUpperCase();
      if (passportNumbers.has(passportKey)) {
        setError('رقم الجواز مكرر بين المسافرين؛ أدخل بيانات كل مسافر على حدة ولا تكرر نفس المسافر.');
        return;
      }
      passportNumbers.add(passportKey);
    }
    try {
      const res = await callFlightOp('AirBook', {
        FareSourceCode: selected.FareSourceCode, ClientUniqueId: `YAR-${Date.now()}`,
        TravelerInfo: {
          PhoneNumber: contact.phone.trim(), Email: contact.email.trim(),
          AirTravelers: travelers.map(t => ({
            DateOfBirth: `${t.dob}T00:00:00`, Gender: Number(t.gender), PassengerType: PassengerType.Adt,
            PassengerName: { PassengerFirstName: t.first.trim(), PassengerMiddleName: '', PassengerLastName: t.last.trim(), PassengerTitle: Number(t.title) },
            Passport: { PassportNumber: t.passport.trim(), Country: t.passportCountry, ExpiryDate: `${t.passportExpiry}T00:00:00` },
            NationalId: '', Nationality: t.nationality, SeatPreference: SeatPreference.Any, MealPreference: MealPreference.Any,
          })),
        },
      });
      push('AirBook', res);
      if (!res.data?.Success) return setError(res.data?.Error?.Message || 'Booking failed');
      setBooking({ UniqueId: res.data.UniqueId, ClientUniqueId: null, Status: res.data.Status, TktTimeLimit: res.data.TktTimeLimit, warnings: res.data.WarningMessage || [] });
    } catch (err) {
      setError(errorText(err, lang, 'تعذر إنشاء الحجز.'));
    }
  };

  const op = async (name, req, after) => {
    try {
      const res = await callFlightOp(name, req);
      push(name, res);
      if (res.data?.Success === false) setError(res.data?.Error?.Message || `${name} failed`); else setError('');
      after?.(res.data);
    } catch (err) {
      setError(errorText(err, lang, `${name} failed`));
    }
  };
  const refresh = () => op('AirBookingData', { UniqueId: booking.UniqueId }, d => setBooking(b => ({ ...b, Status: d.Status ?? b.Status, ClientUniqueId: d.ClientUniqueId ?? b.ClientUniqueId })));

  const statusChipText = backendEnabled
    ? 'متصل ومفعّل على الخادم'
    : 'غير متاح حاليًا';

  const statusNoteText = backendEnabled
    ? `بوابة ${liveStatus?.provider || 'PartoCRS'} مفعّلة وجاهزة لتنفيذ البحث والحجز عبر الخادم.`
    : liveStatus
    ? 'تم التحقق من حالة الخادم: خدمة الطيران غير متاحة حاليًا. البحث والحجز والإصدار معطّلة، ولا تُرسل أي بيانات مسافرين من هذه اللوحة حتى يفعّل الخادم الخدمة.'
    : 'خدمة الطيران غير متاحة حاليًا، ولم تصل حالة مؤكدة من الخادم. البحث والحجز والإصدار معطّلة، ولا تُرسل أي بيانات مسافرين من هذه اللوحة.';

  return (
    <section className="panel parto-panel" aria-labelledby="parto-title">
      <div className="panel-heading compact">
        <div>
          <div className="section-kicker">PartoCRS · طيران فقط</div>
          <h2 id="parto-title">{hasAuth ? 'بوابة ربط الطيران المباشر' : 'مسار الطيران المستقبلي'}</h2>
        </div>
        <span className="perm-chip">{statusChipText}</span>
      </div>
      <p className="ops-note">{statusNoteText}</p>

      <form className="ops-form-grid" onSubmit={search}>
        <fieldset disabled={!backendEnabled || busy} style={{ display: 'contents' }}>
        <label className="ops-field">
          <span>نوع الرحلة</span>
          <select value={trip} onChange={e => setTrip(e.target.value)}>
            <option value="oneway">ذهاب فقط</option>
            <option value="round">ذهاب وعودة</option>
            <option value="multi">وجهات متعددة</option>
          </select>
        </label>
        <label className="ops-field">
          <span>البالغون</span>
          <NumberInput allowDecimals={false} min="1" max="9" value={adults} onChange={e => setAdults(e.target.value)} />
        </label>
        {activeLegs.map((l, i) => (
          <div className="wide parto-leg" key={i}>
            <label className="ops-field">
              <span>من (مطار المغادرة)</span>
              <input
                aria-label="من"
                list="parto-airports-list"
                placeholder="رمز المطار"
                value={l.from}
                maxLength={3}
                onChange={e => setLegs(ls => ls.map((x, j) => (j === i ? { ...x, from: e.target.value.toUpperCase() } : x)))}
              />
            </label>
            <label className="ops-field">
              <span>إلى (مطار الوصول)</span>
              <input
                aria-label="إلى"
                list="parto-airports-list"
                placeholder="رمز المطار"
                value={l.to}
                maxLength={3}
                onChange={e => setLegs(ls => ls.map((x, j) => (j === i ? { ...x, to: e.target.value.toUpperCase() } : x)))}
              />
            </label>
            <label className="ops-field">
              <span>تاريخ السفر</span>
              <input
                aria-label="التاريخ"
                type="date"
                min={todayIso()}
                value={l.date}
                onChange={e => setLegs(ls => ls.map((x, j) => (j === i ? { ...x, date: e.target.value } : x)))}
              />
            </label>
          </div>
        ))}
        {airports.length > 0 && (
          <datalist id="parto-airports-list">
            {airports.map(a => (
              <option key={a.code || a.id} value={a.code}>
                {[a.city, a.name, a.country].filter(Boolean).join(' · ')}
              </option>
            ))}
          </datalist>
        )}
        {trip === 'multi' && (
          <button type="button" className="button secondary" onClick={() => setLegs(ls => [...ls, { from: ls.at(-1).to, to: '', date: ls.at(-1).date }])}>إضافة مقطع</button>
        )}
        <button className="button primary wide" type="submit" disabled={!backendEnabled || busy}>
          {busy ? 'جاري البحث...' : backendEnabled ? 'بحث الرحلات' : 'البحث غير متاح حاليًا'}
        </button>
        </fieldset>
      </form>

      {searchId && <p className="ops-note">SearchId: <bdi>{searchId}</bdi></p>}
      {results.length > 0 && (
        <div className="parto-results">
          {results.map(it => (
            <button type="button" key={it.FareSourceCode} className={`parto-result ${selected?.FareSourceCode === it.FareSourceCode ? 'selected' : ''}`} onClick={() => choose(it)}>
              <strong><bdi>{it.ValidatingAirlineCode}</bdi> · <bdi>{total(it)?.toFixed(2)} {cur(it)}</bdi></strong>
              {(it.OriginDestinationOptions || []).map((o, k) => (
                <small key={k}>
                  {(o.FlightSegments || []).map(s => (
                    <bdi key={s.FlightNumber}>{s.DepartureAirportLocationCode} {fmtTime(s.DepartureDateTime)} → {s.ArrivalAirportLocationCode} {fmtTime(s.ArrivalDateTime)} · {s.FlightNumber} · {s.StopQuantity ? `${s.StopQuantity} توقف` : 'مباشر'} · {o.JourneyDurationPerMinute} min · {s.Baggage}</bdi>
                  ))}
                </small>
              ))}
              <small>FareSourceCode: <bdi>{it.FareSourceCode}</bdi></small>
            </button>
          ))}
        </div>
      )}

      {selected && (
        <div className="parto-step">
          <h3>القواعد والأمتعة</h3>
          {rules?.rules.map((r, i) => <p className="ops-note" key={i}>{(r.RuleDetails || []).map(d => `${d.Category}: ${d.Rules}`).join(' · ')}</p>)}
          {rules?.baggage.map((b, i) => <p className="ops-note" key={`b${i}`}><bdi>{b.Departure}→{b.Arrival}: {b.Baggage}</bdi></p>)}
          <button type="button" className="button secondary" onClick={revalidate}>إعادة التحقق من السعر (AirRevalidate)</button>
          {reval && reval.changed && (
            <div className="perm-note" role="alert">
              تغيّر السعر: <bdi>{reval.before?.toFixed(2)}</bdi> ← <bdi>{reval.after?.toFixed(2)}</bdi>
              <label className="inline-check"><input type="checkbox" checked={accepted} onChange={e => setAccepted(e.target.checked)} /> <span>أوافق على السعر الجديد</span></label>
            </div>
          )}
          {reval && !reval.changed && <p className="ops-note" role="status">السعر مؤكد دون تغيير.</p>}
          {reval && (
            <div className="ops-form-grid">
              <p className="ops-note wide">
                أدخل بيانات حقيقية لكل مسافر كما في جواز السفر؛ لا توجد بيانات تجريبية جاهزة، ولا يُكرَّر نفس المسافر لبقية البالغين.
              </p>
              <label className="ops-field"><span>هاتف جهة الاتصال</span><input dir="ltr" value={contact.phone} onChange={e => setContact({ ...contact, phone: e.target.value })} /></label>
              <label className="ops-field"><span>بريد جهة الاتصال</span><input dir="ltr" type="email" value={contact.email} onChange={e => setContact({ ...contact, email: e.target.value })} /></label>
              {travelers.map((t, i) => (
                <fieldset key={i} className="wide parto-traveler" disabled={!backendEnabled || busy}>
                  <legend>{`المسافر ${i + 1}`}</legend>
                  <div className="ops-form-grid">
                    <label className="ops-field"><span>الاسم الأول</span><input value={t.first} onChange={e => updateTraveler(i, 'first', e.target.value)} /></label>
                    <label className="ops-field"><span>اسم العائلة</span><input value={t.last} onChange={e => updateTraveler(i, 'last', e.target.value)} /></label>
                    <label className="ops-field"><span>رقم الجواز</span><input dir="ltr" value={t.passport} onChange={e => updateTraveler(i, 'passport', e.target.value)} /></label>
                    <label className="ops-field"><span>تاريخ الميلاد</span><input type="date" max={todayIso()} value={t.dob} onChange={e => updateTraveler(i, 'dob', e.target.value)} /></label>
                    <label className="ops-field"><span>الجنس</span>
                      <select value={t.gender} onChange={e => updateTraveler(i, 'gender', e.target.value)}>
                        <option value="">اختر</option>
                        <option value={Gender.Male}>ذكر</option>
                        <option value={Gender.Female}>أنثى</option>
                      </select>
                    </label>
                    <label className="ops-field"><span>اللقب</span>
                      <select value={t.title} onChange={e => updateTraveler(i, 'title', e.target.value)}>
                        <option value="">اختر</option>
                        <option value={PassengerTitle.Mr}>Mr</option>
                        <option value={PassengerTitle.Mrs}>Mrs</option>
                        <option value={PassengerTitle.Ms}>Ms</option>
                        <option value={PassengerTitle.Miss}>Miss</option>
                        <option value={PassengerTitle.Mstr}>Mstr</option>
                      </select>
                    </label>
                    <label className="ops-field"><span>الجنسية (رمز بلد)</span><input dir="ltr" maxLength={2} placeholder="رمز البلد" value={t.nationality} onChange={e => updateTraveler(i, 'nationality', e.target.value.toUpperCase())} /></label>
                    <label className="ops-field"><span>بلد إصدار الجواز (رمز بلد)</span><input dir="ltr" maxLength={2} placeholder="رمز البلد" value={t.passportCountry} onChange={e => updateTraveler(i, 'passportCountry', e.target.value.toUpperCase())} /></label>
                    <label className="ops-field"><span>انتهاء الجواز</span><input type="date" min={futureIso(1)} value={t.passportExpiry} onChange={e => updateTraveler(i, 'passportExpiry', e.target.value)} /></label>
                  </div>
                </fieldset>
              ))}
              <button type="button" className="button primary wide" disabled={!backendEnabled || busy || (reval.changed && !accepted)} onClick={book}>
                {backendEnabled ? 'إنشاء حجز (AirBook)' : 'الحجز غير متاح حاليًا'}
              </button>
            </div>
          )}
        </div>
      )}

      {booking && (
        <div className="parto-step">
          <h3>حالة الحجز</h3>
          <dl className="parto-status">
            <div><dt>UniqueId</dt><dd><bdi>{booking.UniqueId}</bdi></dd></div>
            <div><dt>حالة المورّد</dt><dd>{STATUS_AR[booking.Status] ?? booking.Status}</dd></div>
            <div><dt>إصدار التذكرة</dt><dd>{ISSUANCE_AR[ticketIssuanceOf(booking.Status)]}</dd></div>
            <div><dt>مهلة الإصدار</dt><dd><bdi>{booking.TktTimeLimit}</bdi></dd></div>
          </dl>
          {booking.warnings.map(w => <p key={w} className="ops-note">{w}</p>)}
          <div className="parto-actions">
            <button type="button" className="button primary" disabled={!backendEnabled || booking.Status !== AirQueueStatus.Booked} onClick={() => op('AirOrderTicket', { UniqueId: booking.UniqueId }, d => setBooking(b => ({ ...b, Status: d.Status ?? b.Status })))}>طلب الإصدار (AirOrderTicket)</button>
            <button type="button" className="button secondary" disabled={!backendEnabled} onClick={refresh}>تحديث الحالة (AirBookingData)</button>
            <button type="button" className="button secondary" disabled={!backendEnabled || booking.Status !== AirQueueStatus.Booked} onClick={() => op('AirCancel', { UniqueId: booking.UniqueId }, d => d.Success && setBooking(b => ({ ...b, Status: AirQueueStatus.Cancelled })))}>إلغاء الحجز (AirCancel)</button>
            <button type="button" className="button secondary" disabled={!backendEnabled || !isTicketed(booking.Status)} onClick={() => op('AirRefundDisplay', { UniqueId: booking.UniqueId })}>أهلية الاسترداد (AirRefundDisplay)</button>
          </div>
        </div>
      )}

      {error && <div className="ops-form-error" role="alert">{error}</div>}
      {log.length > 0 && (
        <ol className="parto-log" aria-label="سجل العمليات">
          {log.map((l, i) => <li key={i}><bdi>{l.op}</bdi> · {l.ok ? 'OK' : 'FAIL'} {l.msg && `· ${l.msg}`}</li>)}
        </ol>
      )}
    </section>
  );
}
