import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { useT, usePrefs } from '../../i18n/prefs';
import { errorText } from '../../i18n/errorText';
import { systemResetApi, RESET_CONFIRMATION_PHRASE } from '../../services/api/systemResetApi';

// Full-database reset (API 213-215), main admin only. Two explicit steps:
// preview counts first, then type the phrase + admin password to execute.
// Never auto-retries the execute call.

const MODEL_LABELS = {
  'yar.booking': ['الحجوزات', 'Bookings'],
  'yar.booking.timeline': ['الخط الزمني للحجوزات', 'Booking timeline'],
  'yar.payment': ['المدفوعات', 'Payments'],
  'yar.refund': ['المبالغ المستردة', 'Refunds'],
  'yar.supplier': ['الموردون', 'Suppliers'],
  'yar.supplier.ledger': ['دفتر الموردين', 'Supplier ledger'],
  'yar.hotel': ['الفنادق', 'Hotels'],
  'yar.hotel.room': ['غرف الفنادق', 'Hotel rooms'],
  'yar.hotel.rate': ['خطط أسعار الغرف', 'Room rate plans'],
  'yar.room.availability': ['توافر الغرف', 'Room availability'],
  'yar.room.season': ['مواسم الغرف', 'Room seasons'],
  'yar.service': ['الخدمات', 'Services'],
  'yar.service.option': ['خيارات الخدمات', 'Service options'],
  'yar.car.city.rate': ['أسعار السيارات بالمدينة', 'Car city rates'],
  'yar.promotion': ['العروض', 'Promotions'],
  'yar.coupon': ['الكوبونات', 'Coupons'],
  'yar.airport': ['المطارات', 'Airports'],
  'yar.fx.rate': ['أسعار الصرف', 'FX rates'],
  'yar.commercial.rule': ['قواعد التسعير', 'Pricing rules'],
  'yar.app.content': ['محتوى التطبيق', 'App content'],
  'yar.app.media': ['وسائط التطبيق', 'App media'],
  'yar.payment.instruction': ['تعليمات الدفع', 'Payment instructions'],
  'yar.notification': ['الإشعارات', 'Notifications'],
  'yar.inquiry': ['رسائل العملاء', 'Customer inquiries'],
  'yar.inquiry.message': ['رسائل الاستفسارات', 'Inquiry messages'],
  'yar.traveler': ['المسافرون', 'Travelers'],
  'yar.favorite': ['المفضلة', 'Favorites'],
  'yar.event': ['الأحداث', 'Events'],
  'yar.app.event': ['أحداث التطبيق', 'App events'],
  'yar.insights.session': ['جلسات التحليلات', 'Insights sessions'],
  'yar.ai.conversation': ['محادثات المساعد', 'Assistant conversations'],
  'yar.ai.message': ['رسائل المساعد', 'Assistant messages'],
  'yar.ai.result': ['نتائج المساعد', 'Assistant results'],
  'yar.ai.learning.run': ['تشغيلات تعلّم المساعد', 'Assistant learning runs'],
  'yar.ai.provider.usage': ['استخدام مزودي المساعد', 'Assistant provider usage'],
  'yar.ai.knowledge.version': ['إصدارات معرفة المساعد', 'Assistant knowledge versions'],
  'yar.ai.language.pattern': ['أنماط لغة المساعد', 'Assistant language patterns'],
  'yar.ai.learning.sample': ['عينات تعلّم المساعد', 'Assistant learning samples'],
  'yar.auth.otp': ['رموز التحقق', 'OTP codes'],
  'yar.auth.session': ['جلسات الدخول', 'Auth sessions'],
  'yar.auth.throttle': ['سجلات تحديد المحاولات', 'Rate-limit records'],
  'yar.audit': ['سجل التدقيق', 'Audit log'],
  'res.users': ['المستخدمون', 'Users'],
  'res.partner': ['جهات الاتصال', 'Contacts'],
  'res.company': ['الشركات', 'Companies'],
  'ir.attachment': ['المرفقات', 'Attachments'],
};

const labelFor = (key, lang) => {
  const pair = MODEL_LABELS[key];
  if (pair) return lang === 'ar' ? pair[0] : pair[1];
  const pretty = key.replace(/^(yar|res|ir)\./, '').replace(/[._]/g, ' ');
  return pretty.charAt(0).toUpperCase() + pretty.slice(1);
};

const S = {
  overlay: { position: 'fixed', inset: 0, background: 'rgba(4, 18, 13, .62)', backdropFilter: 'blur(3px)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000, padding: 16 },
  card: { background: 'var(--white)', color: 'var(--ink)', border: '1px solid var(--border)', borderRadius: 16, width: 'min(640px, 94vw)', maxHeight: '90vh', display: 'flex', flexDirection: 'column', overflow: 'hidden', boxShadow: '0 24px 60px rgba(4, 18, 13, .35)', fontSize: 13 },
  header: { padding: '20px 24px 14px', borderBottom: '1px solid var(--border)' },
  title: { margin: 0, fontSize: 18, fontWeight: 700, display: 'flex', alignItems: 'center', gap: 10 },
  warnIcon: { width: 34, height: 34, borderRadius: 10, background: 'color-mix(in srgb, var(--danger) 14%, transparent)', color: 'var(--danger)', display: 'grid', placeItems: 'center', fontSize: 18, flexShrink: 0 },
  subtitle: { margin: '8px 0 0', color: 'var(--muted)', lineHeight: 1.8 },
  body: { padding: '16px 24px', overflowY: 'auto', minHeight: 0 },
  totals: { display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginBottom: 16 },
  totalCard: (danger) => ({ border: `1px solid ${danger ? 'color-mix(in srgb, var(--danger) 45%, transparent)' : 'var(--border)'}`, background: danger ? 'color-mix(in srgb, var(--danger) 8%, transparent)' : 'var(--bg)', borderRadius: 12, padding: '12px 16px' }),
  totalNum: (danger) => ({ fontSize: 26, fontWeight: 700, lineHeight: 1.2, color: danger ? 'var(--danger)' : 'var(--ink)' }),
  totalLabel: { color: 'var(--muted)', fontSize: 12 },
  sectionTitle: { margin: '14px 0 8px', fontSize: 13, fontWeight: 700 },
  grid: { display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))', gap: 8 },
  row: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, border: '1px solid var(--border)', borderRadius: 10, padding: '8px 12px', background: 'var(--bg)' },
  rowName: { fontWeight: 600, lineHeight: 1.5 },
  rowKey: { color: 'var(--muted)', fontSize: 11, direction: 'ltr', unicodeBidi: 'isolate' },
  rowCount: { fontWeight: 700, fontSize: 15, fontVariantNumeric: 'tabular-nums' },
  footer: { padding: '16px 24px 20px', borderTop: '1px solid var(--border)', background: 'var(--white)' },
  field: { display: 'block', marginBottom: 12, fontWeight: 600 },
  input: { display: 'block', width: '100%', boxSizing: 'border-box', marginTop: 6, padding: '10px 12px', border: '1px solid var(--border)', borderRadius: 9, background: 'var(--bg)', color: 'var(--ink)', fontSize: 13 },
  note: { color: 'var(--muted)', lineHeight: 1.8, margin: '0 0 14px' },
  actions: { display: 'flex', gap: 10, justifyContent: 'flex-end', flexWrap: 'wrap' },
  error: { margin: '0 0 12px', padding: '10px 14px', borderRadius: 10, background: 'color-mix(in srgb, var(--danger) 10%, transparent)', color: 'var(--danger)', fontWeight: 600, lineHeight: 1.8 },
};

export function ResetDataButton() {
  const t = useT(); const { lang } = usePrefs();
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState('idle'); // idle|preview|confirm|queued
  const [preview, setPreview] = useState(null);
  const [phrase, setPhrase] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [status, setStatus] = useState(null);
  const pollRef = useRef(null);

  const stopPolling = () => { if (pollRef.current) { clearInterval(pollRef.current); pollRef.current = null; } };
  useEffect(() => stopPolling, []);

  const close = () => {
    if (busy) return;
    stopPolling();
    setOpen(false); setStep('idle'); setPreview(null);
    setPhrase(''); setPassword(''); setError(''); setStatus(null);
  };

  const loadPreview = async () => {
    setBusy(true); setError('');
    try {
      const data = await systemResetApi.preview();
      setPreview(data); setStep('confirm');
    } catch (err) {
      setError(errorText(err, lang, { ar: 'تعذر تحميل معاينة الحذف.', en: 'Could not load the reset preview.' }));
    } finally { setBusy(false); }
  };

  const refreshStatus = useCallback(async () => {
    try {
      const data = await systemResetApi.status();
      setStatus(data);
      if (['done', 'failed', 'expired', 'idle'].includes(data?.state)) stopPolling();
    } catch (err) {
      setError(errorText(err, lang, { ar: 'تعذر جلب حالة الحذف.', en: 'Could not fetch reset status.' }));
    }
  }, []);

  const execute = async () => {
    if (phrase !== RESET_CONFIRMATION_PHRASE || !password || !preview?.confirmation_token) return;
    setBusy(true); setError('');
    try {
      await systemResetApi.execute(preview.confirmation_token, password);
      setPassword(''); setStep('queued');
      await refreshStatus();
      stopPolling();
      pollRef.current = setInterval(refreshStatus, 5000);
    } catch (err) {
      // No automatic retry: a failed/expired token needs a fresh preview.
      setError(errorText(err, lang, { ar: 'فشل تنفيذ الحذف. أعد المعاينة وحاول مجددًا.', en: 'Reset failed. Reload the preview and try again.' }));
    } finally { setBusy(false); }
  };

  const countsList = (obj) => Object.entries(obj || {})
    .filter(([, v]) => Number(v) > 0)
    .sort((a, b) => Number(b[1]) - Number(a[1]));
  const totalOf = (obj) => countsList(obj).reduce((sum, [, v]) => sum + Number(v), 0);
  const canExecute = phrase === RESET_CONFIRMATION_PHRASE && password.length > 0 && !busy;
  const fmt = (n) => Number(n).toLocaleString(lang === 'ar' ? 'ar-EG' : 'en-US');

  const renderCounts = (obj, emptyAr, emptyEn) => {
    const list = countsList(obj);
    if (list.length === 0) return <p style={{ color: 'var(--muted)', margin: 0 }}>{t(emptyAr, emptyEn)}</p>;
    return (
      <div style={S.grid}>
        {list.map(([k, v]) => (
          <div key={k} style={S.row}>
            <div>
              <div style={S.rowName}>{labelFor(k, lang)}</div>
            </div>
            <div style={S.rowCount}>{fmt(v)}</div>
          </div>
        ))}
      </div>
    );
  };

  return (
    <>
      <button
        type="button"
        className="button danger"
        onClick={() => { setOpen(true); setStep('preview'); loadPreview(); }}
        title={t('حذف كل بيانات الداشبورد', 'Delete all dashboard data')}
        style={{ background: '#c62828', color: '#fff', fontWeight: 700, opacity: 1, cursor: 'pointer', boxShadow: '0 2px 10px rgba(198, 40, 40, .35)', transition: 'background .15s ease, transform .15s ease' }}
        onMouseEnter={(e) => { e.currentTarget.style.background = '#a51f1f'; }}
        onMouseLeave={(e) => { e.currentTarget.style.background = '#c62828'; }}
      >
        {t('حذف كل البيانات', 'Delete all data')}
      </button>
      {open && (
        <div className="modal-overlay" role="dialog" aria-modal="true" style={S.overlay}>
          <div className="modal-card" style={S.card}>
            <div style={S.header}>
              <h3 style={S.title}>
                <span style={S.warnIcon} aria-hidden="true">⚠</span>
                {t('حذف كل بيانات الداشبورد', 'Delete all dashboard data')}
              </h3>
              <p style={S.subtitle}>{t('إجراء نهائي لا يمكن التراجع عنه، وللمدير الرئيسي فقط. راجع الأعداد ثم أكّد بالعبارة وكلمة المرور.', 'A permanent, irreversible action for the main admin only. Review the counts, then confirm with the phrase and your password.')}</p>
            </div>

            <div style={S.body}>
              {error && <p role="alert" style={S.error}>{error}</p>}
              {step === 'preview' && <p style={{ color: 'var(--muted)', margin: 0 }}>{t('جاري تحميل المعاينة…', 'Loading preview…')}</p>}

              {step === 'confirm' && preview && (
                <>
                  <div style={S.totals}>
                    <div style={S.totalCard(true)}>
                      <div style={S.totalNum(true)}>{fmt(totalOf(preview.counts))}</div>
                      <div style={S.totalLabel}>{t('سجل سيتم حذفه نهائيًا', 'records will be permanently deleted')}</div>
                    </div>
                    <div style={S.totalCard(false)}>
                      <div style={S.totalNum(false)}>{fmt(totalOf(preview.protected_counts))}</div>
                      <div style={S.totalLabel}>{t('سجل محمي ولن يُحذف', 'protected records will be kept')}</div>
                    </div>
                  </div>
                  <h4 style={{ ...S.sectionTitle, marginTop: 0 }}>{t('تفاصيل ما سيتم حذفه', 'What will be deleted')}</h4>
                  {renderCounts(preview.counts, 'لا بيانات', 'No data')}
                  <h4 style={S.sectionTitle}>{t('محمي ولن يُحذف', 'Protected, will not be deleted')}</h4>
                  {renderCounts(preview.protected_counts, 'لا شيء', 'Nothing')}
                </>
              )}

              {step === 'queued' && (
                <>
                  <p style={{ marginTop: 0, lineHeight: 1.9 }}>{t('تمت جدولة الحذف. قد تتوقف الخدمة مؤقتًا وستحتاج إعادة تسجيل الدخول.', 'Reset queued. The service may pause briefly and you will need to sign in again.')}</p>
                  <p>{t('الحالة:', 'State:')} <strong>{status?.state || 'queued'}</strong></p>
                  {status?.report != null && <pre style={{ whiteSpace: 'pre-wrap', background: 'var(--bg)', border: '1px solid var(--border)', borderRadius: 10, padding: 12, direction: 'ltr', textAlign: 'left' }}>{JSON.stringify(status.report, null, 2)}</pre>}
                </>
              )}
            </div>

            <div style={S.footer}>
              {step === 'confirm' && preview && (
                <>
                  <label style={S.field}>
                    {t(`اكتب ${RESET_CONFIRMATION_PHRASE} للتأكيد`, `Type ${RESET_CONFIRMATION_PHRASE} to confirm`)}
                    <input value={phrase} onChange={(e) => setPhrase(e.target.value)} name="yar-reset-phrase-x7" autoComplete="off" autoCorrect="off" autoCapitalize="characters" spellCheck={false} placeholder={RESET_CONFIRMATION_PHRASE} dir="ltr" style={{ ...S.input, textAlign: 'left' }} />
                  </label>
                  <label style={S.field}>
                    {t('كلمة مرور المدير', 'Admin password')}
                    <span style={{ position: 'relative', display: 'block' }}>
                      <input type={showPassword ? 'text' : 'password'} value={password} onChange={(e) => setPassword(e.target.value)} name="yar-reset-secret-x7" autoComplete="new-password" style={{ ...S.input, paddingInlineEnd: 44 }} />
                      <button type="button" onClick={() => setShowPassword((v) => !v)} aria-label={showPassword ? t('إخفاء كلمة المرور', 'Hide password') : t('إظهار كلمة المرور', 'Show password')} title={showPassword ? t('إخفاء كلمة المرور', 'Hide password') : t('إظهار كلمة المرور', 'Show password')} style={{ position: 'absolute', insetInlineEnd: 6, top: '50%', transform: 'translateY(-50%)', border: 'none', background: 'transparent', cursor: 'pointer', display: 'grid', placeItems: 'center', width: 36, height: 36, padding: 0, color: 'var(--ink)' }}>{showPassword ? <EyeOff /> : <Eye />}</button>
                    </span>
                  </label>
                  {!canExecute && !busy && (
                    <p role="status" style={{ ...S.note, color: 'var(--danger)', fontWeight: 600 }}>
                      {phrase !== RESET_CONFIRMATION_PHRASE
                        ? t(`اكتب عبارة التأكيد ${RESET_CONFIRMATION_PHRASE} بالضبط لتفعيل زر الحذف.`, `Type the confirmation phrase ${RESET_CONFIRMATION_PHRASE} exactly to enable the delete button.`)
                        : t('أدخل كلمة مرور المدير لتفعيل زر الحذف.', 'Enter the admin password to enable the delete button.')}
                    </p>
                  )}
                  <p style={S.note}>{t('رمز التأكيد صالح 5 دقائق. قد تتوقف الخدمة مؤقتًا وستحتاج إعادة تسجيل الدخول بعد الحذف.', 'Confirmation token is valid for 5 minutes. The service may pause briefly and you will need to sign in again afterwards.')}</p>
                </>
              )}
              <div style={S.actions}>
                <button type="button" className="button" onClick={close} disabled={busy}>{t('إلغاء', 'Cancel')}</button>
                {step === 'queued' && (
                  <button type="button" className="button" onClick={refreshStatus}>{t('تحديث الحالة', 'Refresh status')}</button>
                )}
                {step === 'preview' && error && (
                  <button type="button" className="button" onClick={loadPreview} disabled={busy}>{t('إعادة المحاولة', 'Retry')}</button>
                )}
                {step === 'confirm' && (
                  <button type="button" className="button danger" onClick={execute} disabled={!canExecute} style={{ background: canExecute ? '#c62828' : undefined, color: '#fff', fontWeight: 700, opacity: canExecute ? 1 : 0.45, cursor: canExecute ? 'pointer' : 'not-allowed', boxShadow: canExecute ? '0 2px 10px rgba(198, 40, 40, .35)' : 'none', transition: 'background .15s ease, opacity .15s ease' }} onMouseEnter={(e) => { if (canExecute) e.currentTarget.style.background = '#a51f1f'; }} onMouseLeave={(e) => { if (canExecute) e.currentTarget.style.background = '#c62828'; }}>
                    {busy ? t('جاري التنفيذ…', 'Executing…') : t('تنفيذ الحذف نهائيًا', 'Permanently delete')}
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

export default ResetDataButton;
