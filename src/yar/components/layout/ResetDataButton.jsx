import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Eye, EyeOff, RefreshCw } from 'lucide-react';
import { useT, usePrefs } from '../../i18n/prefs';
import { errorText } from '../../i18n/errorText';
import { systemResetApi, RESET_CONFIRMATION_PHRASE } from '../../services/api/systemResetApi';
import { logout } from '../../accounts/repository';
import { useSession } from '../../auth/useSession';
import { roleCan } from '../../auth/access';
import {
  RESET_LOGIN_NOTICE_KEY,
  RESET_POLL_INTERVAL_MS,
  RESET_TERMINAL_STATES,
  isResetSessionRevoked,
  isResetTransientError,
  normalizeResetState,
  resetReportMessage,
  resetReportSummary,
} from './resetFlow';

// Full-database reset (API 213-215), main admin only. Two explicit steps:
// preview counts first, then type the phrase + admin password to execute.
// Never auto-retries the execute call. After queueing, status is polled
// automatically every 5s; transient failures while the service pauses are
// tolerated silently, and a revoked session (401) returns the admin to
// sign-in with an explanatory notice.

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
  statusPanel: { display: 'flex', gap: 14, alignItems: 'flex-start', border: '1px solid var(--border)', background: 'var(--bg)', borderRadius: 12, padding: '16px 18px', marginBottom: 14 },
  statusDone: { borderColor: 'color-mix(in srgb, var(--green) 45%, transparent)', background: 'color-mix(in srgb, var(--green) 8%, transparent)' },
  statusFailed: { borderColor: 'color-mix(in srgb, var(--danger) 45%, transparent)', background: 'color-mix(in srgb, var(--danger) 8%, transparent)' },
  statusIcon: { width: 34, height: 34, borderRadius: '50%', display: 'grid', placeItems: 'center', fontWeight: 800, fontSize: 17, flexShrink: 0 },
  statusText: { margin: '6px 0 0', lineHeight: 1.9 },
  notice: { margin: '0 0 4px', padding: '10px 14px', borderRadius: 10, border: '1px solid var(--border)', background: 'var(--bg)', fontWeight: 600, lineHeight: 1.8 },
};

export function ResetDataButton() {
  const t = useT(); const { lang } = usePrefs();
  const session = useSession();
  const isAdmin = roleCan(session?.mustChangePassword ? null : session?.role, 'system.reset');
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState('idle'); // idle|preview|confirm|queued
  const [preview, setPreview] = useState(null);
  const [phrase, setPhrase] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [status, setStatus] = useState(null);
  const [connectionLost, setConnectionLost] = useState(false);
  const [checkingStatus, setCheckingStatus] = useState(false);
  // Result of the last manual "refresh status" click, so every click has a
  // visible outcome even when the state itself has not changed.
  const [statusNotice, setStatusNotice] = useState(null); // {kind, at}
  const [lastCheckedAt, setLastCheckedAt] = useState(null);
  const pollRef = useRef(null);
  const inFlightRef = useRef(null);
  const redirectingRef = useRef(false);
  const startedAtRef = useRef(0);

  const stopPolling = useCallback(() => {
    if (pollRef.current) { clearInterval(pollRef.current); pollRef.current = null; }
  }, []);
  useEffect(() => stopPolling, [stopPolling]);

  const resetState = status
    ? normalizeResetState(status, Date.now() - startedAtRef.current)
    : 'queued';
  const isRunning = step === 'queued' && resetState === 'queued';

  // The reset revokes every session, including ours. Clear the local
  // session and land on the sign-in screen with an explanatory notice
  // instead of leaving the admin staring at a dead modal.
  const goToLogin = useCallback((notice) => {
    if (redirectingRef.current) return;
    redirectingRef.current = true;
    stopPolling();
    try { sessionStorage.setItem(RESET_LOGIN_NOTICE_KEY, notice); } catch { /* ignore */ }
    try { logout(); } catch { /* local cleanup is best-effort */ }
    window.location.replace('/login');
  }, [stopPolling]);

  const close = () => {
    if (busy || isRunning || redirectingRef.current) return;
    stopPolling();
    setOpen(false); setStep('idle'); setPreview(null);
    setPhrase(''); setPassword(''); setError(''); setStatus(null);
    setConnectionLost(false); setStatusNotice(null); setLastCheckedAt(null);
  };

  const loadPreview = async () => {
    if (!isAdmin) return;
    setBusy(true); setError('');
    try {
      const data = await systemResetApi.preview();
      setPreview(data); setStep('confirm');
    } catch (err) {
      setError(errorText(err, lang, { ar: 'تعذر تحميل معاينة الحذف.', en: 'Could not load the reset preview.' }));
    } finally { setBusy(false); }
  };

  const restartPreview = () => {
    stopPolling();
    setStatus(null); setConnectionLost(false); setStatusNotice(null);
    setLastCheckedAt(null); setPhrase(''); setPassword(''); setError('');
    setStep('preview');
    loadPreview();
  };

  // One status check (API 215). Automatic polls stay silent on transient
  // failures while the service pauses; a manual click always reports its
  // outcome. A revoked session (401) sends the admin back to sign-in.
  const refreshStatus = useCallback((options = {}) => {
    const manual = Boolean(options?.manual);
    if (redirectingRef.current) return Promise.resolve(null);
    if (inFlightRef.current) {
      if (!manual) return inFlightRef.current;
      setStatusNotice({ kind: 'checking', at: Date.now() });
      setCheckingStatus(true);
      return inFlightRef.current.then((data) => {
        if (!redirectingRef.current) {
          setStatusNotice({
            kind: data ? normalizeResetState(data, Date.now() - startedAtRef.current) : 'service-paused',
            at: Date.now(),
          });
        }
        return data;
      }).finally(() => setCheckingStatus(false));
    }
    if (manual) {
      setStatusNotice({ kind: 'checking', at: Date.now() });
      setCheckingStatus(true);
    }
    const run = (async () => {
      try {
        const data = await systemResetApi.status();
        const state = normalizeResetState(data, Date.now() - startedAtRef.current);
        setStatus(data);
        setConnectionLost(false);
        setError('');
        setLastCheckedAt(Date.now());
        if (RESET_TERMINAL_STATES.includes(state)) stopPolling();
        if (manual) setStatusNotice({ kind: state, at: Date.now() });
        return data;
      } catch (err) {
        if (isResetSessionRevoked(err)) {
          setStatusNotice({ kind: 'session-ended', at: Date.now() });
          goToLogin('in-progress');
          return null;
        }
        // Expected while the service stops during the reset (or any other
        // poll failure): keep polling quietly, no scary error banner.
        setConnectionLost(true);
        setLastCheckedAt(Date.now());
        if (manual) {
          setStatusNotice({
            kind: isResetTransientError(err) ? 'service-paused' : 'check-failed',
            at: Date.now(),
          });
        }
        return null;
      } finally {
        if (manual) setCheckingStatus(false);
        inFlightRef.current = null;
      }
    })();
    inFlightRef.current = run;
    return run;
  }, [goToLogin, stopPolling]);

  const execute = async () => {
    if (!isAdmin) return;
    if (phrase !== RESET_CONFIRMATION_PHRASE || !password || !preview?.confirmation_token) return;
    setBusy(true); setError('');
    try {
      await systemResetApi.execute(preview.confirmation_token, password);
      setPassword('');
      startedAtRef.current = Date.now();
      setStatus({ state: 'queued', report: {} });
      setConnectionLost(false);
      setStatusNotice(null);
      setLastCheckedAt(null);
      setStep('queued');
      stopPolling();
      pollRef.current = setInterval(() => { refreshStatus(); }, RESET_POLL_INTERVAL_MS);
      refreshStatus();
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
  const fmtTime = (ts) => new Date(ts).toLocaleTimeString(lang === 'ar' ? 'ar-EG' : 'en-US', { hour: '2-digit', minute: '2-digit', second: '2-digit' });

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

  const summary = resetState === 'done' ? resetReportSummary(status?.report, preview) : null;
  const failureMessage = resetState === 'failed' ? resetReportMessage(status?.report) : null;

  const noticeText = (notice) => {
    if (!notice) return '';
    const time = fmtTime(notice.at);
    switch (notice.kind) {
      case 'checking':
        return t('جاري التحقق من حالة الحذف الآن…', 'Checking the reset status now…');
      case 'queued':
        return t(`تم التحقق في ${time}: الحذف ما زال جاريًا، وسنواصل المتابعة تلقائيًا.`, `Checked at ${time}: deletion is still in progress; we will keep following up automatically.`);
      case 'service-paused':
        return t(`تم التحقق في ${time}: الخدمة متوقفة مؤقتًا أثناء الحذف، وسنواصل التحقق تلقائيًا. لا حاجة لإعادة المحاولة.`, `Checked at ${time}: the service is paused during deletion; we will keep checking automatically. No need to retry.`);
      case 'check-failed':
        return t(`تم التحقق في ${time}: تعذر جلب الحالة هذه المرة، وسنواصل التحقق تلقائيًا.`, `Checked at ${time}: status could not be fetched this time; we will keep checking automatically.`);
      case 'done':
        return t(`تم التحقق في ${time}: اكتمل حذف البيانات.`, `Checked at ${time}: data deletion is complete.`);
      case 'failed':
        return t(`تم التحقق في ${time}: لم يكتمل الحذف.`, `Checked at ${time}: deletion did not complete.`);
      case 'expired':
        return t(`تم التحقق في ${time}: انتهت صلاحية طلب الحذف.`, `Checked at ${time}: the reset request has expired.`);
      case 'session-ended':
        return t('انتهت جلستك بسبب الحذف. جاري الانتقال لتسجيل الدخول…', 'Your session ended because of the reset. Redirecting to sign-in…');
      default:
        return '';
    }
  };

  const renderStatus = () => {
    if (resetState === 'done' && summary) {
      const facts = [];
      if (summary.preservedAdminId != null) {
        facts.push([t('حساب المدير الرئيسي', 'Main admin account'), t('محفوظ ولم يُحذف', 'Preserved, not deleted')]);
      }
      if (summary.sessionsRevoked != null) {
        facts.push([t('جلسات الدخول', 'Sign-in sessions'), summary.sessionsRevoked ? t('تم إلغاؤها', 'Revoked') : t('لم تُلغَ', 'Not revoked')]);
      }
      if (summary.sequencesReset != null) {
        facts.push([t('تسلسلات الترقيم', 'Numbering sequences'), summary.sequencesReset ? t('أُعيد ضبطها', 'Reset') : t('لم تُضبط', 'Not reset')]);
      }
      if (summary.backupReference) {
        facts.push([t('مرجع النسخة الاحتياطية', 'Backup reference'), summary.backupReference]);
      }
      return (
        <>
          <div style={{ ...S.statusPanel, ...S.statusDone }} role="status">
            <span style={{ ...S.statusIcon, background: 'color-mix(in srgb, var(--green) 16%, transparent)', color: 'var(--green)' }} aria-hidden="true">✓</span>
            <div>
              <strong>{t('اكتمل حذف البيانات', 'Data deletion complete')}</strong>
              <p style={S.statusText}>{t('سجّل الدخول من جديد بحساب المدير الرئيسي للبدء من لوحة نظيفة.', 'Sign in again with the main admin account to start from a clean dashboard.')}</p>
            </div>
          </div>
          {summary.source === 'preview' && (
            <p style={S.note}>{t('لم يُرجع الخادم أعدادًا تفصيلية، فالملخص التالي من معاينة ما قبل التنفيذ.', 'The server returned no detailed counts, so the summary below is from the pre-reset preview.')}</p>
          )}
          <div style={S.totals}>
            <div style={S.totalCard(true)}>
              <div style={S.totalNum(true)}>{fmt(summary.deletedTotal)}</div>
              <div style={S.totalLabel}>{t('سجل تم حذفه', 'records deleted')}</div>
            </div>
            <div style={S.totalCard(false)}>
              <div style={S.totalNum(false)}>{fmt(summary.protectedTotal)}</div>
              <div style={S.totalLabel}>{t('سجل محمي بقي كما هو', 'protected records kept')}</div>
            </div>
          </div>
          <h4 style={{ ...S.sectionTitle, marginTop: 0 }}>{t('تفاصيل ما تم حذفه', 'What was deleted')}</h4>
          {renderCounts(summary.deleted, 'لا بيانات', 'No data')}
          <h4 style={S.sectionTitle}>{t('محمي وبقي كما هو', 'Protected and kept')}</h4>
          {renderCounts(summary.protectedCounts, 'لا شيء', 'Nothing')}
          {facts.length > 0 && (
            <>
              <h4 style={S.sectionTitle}>{t('ملخص التنفيذ', 'Execution summary')}</h4>
              <div style={S.grid}>
                {facts.map(([label, value]) => (
                  <div key={label} style={S.row}>
                    <div style={S.rowName}>{label}</div>
                    <div style={{ fontWeight: 600, textAlign: 'end' }}>{value}</div>
                  </div>
                ))}
              </div>
            </>
          )}
        </>
      );
    }
    if (resetState === 'failed') {
      return (
        <div style={{ ...S.statusPanel, ...S.statusFailed }} role="alert">
          <span style={{ ...S.statusIcon, background: 'color-mix(in srgb, var(--danger) 14%, transparent)', color: 'var(--danger)' }} aria-hidden="true">!</span>
          <div>
            <strong>{t('لم يكتمل حذف البيانات', 'Data deletion did not complete')}</strong>
            {failureMessage && <p style={S.statusText}>{lang === 'ar' ? failureMessage.ar : failureMessage.en}</p>}
            <p style={S.statusText}>{t('الخطوة التالية: أعد المعاينة للتحقق من الحالة الحالية قبل أي محاولة جديدة، وإذا تكرر الفشل تواصل مع فريق الباك إند ولا تعيد التنفيذ قبل التأكد.', 'Next step: reload the preview to verify the current state before any new attempt. If it keeps failing, contact the backend team and do not re-run it before confirming.')}</p>
          </div>
        </div>
      );
    }
    if (resetState === 'expired') {
      return (
        <div style={{ ...S.statusPanel, ...S.statusFailed }} role="alert">
          <span style={{ ...S.statusIcon, background: 'color-mix(in srgb, var(--danger) 14%, transparent)', color: 'var(--danger)' }} aria-hidden="true">!</span>
          <div>
            <strong>{t('انتهت صلاحية طلب الحذف', 'The reset request has expired')}</strong>
            <p style={S.statusText}>{t('الخطوة التالية: أعد المعاينة للحصول على رمز تأكيد جديد، ثم أكّد الحذف من جديد إذا كنت ما زلت تريده.', 'Next step: reload the preview to get a fresh confirmation token, then confirm the reset again if you still want it.')}</p>
          </div>
        </div>
      );
    }
    return (
      <div style={S.statusPanel} role="status">
        <span className="yar-spinner" style={{ width: 24, height: 24, flexShrink: 0 }} aria-hidden="true" />
        <div>
          <strong>{t('جارٍ حذف البيانات…', 'Deleting data…')}</strong>
          <p style={S.statusText}>
            {connectionLost
              ? t('الخدمة متوقفة مؤقتًا أثناء الحذف، وهذا متوقع. سنواصل التحقق تلقائيًا كل 5 ثوانٍ، وعند إلغاء جلستك سننقلك لتسجيل الدخول تلقائيًا.', 'The service is paused during deletion, which is expected. We will keep checking automatically every 5 seconds, and when your session is revoked we will take you to sign-in automatically.')
              : t('تمت جدولة الحذف ويجري تنفيذه. قد تتوقف الخدمة مؤقتًا، ونتحقق من الحالة تلقائيًا كل 5 ثوانٍ، وعند إلغاء جلستك سننقلك لتسجيل الدخول تلقائيًا.', 'Deletion is queued and running. The service may pause briefly; we check the status automatically every 5 seconds, and when your session is revoked we will take you to sign-in automatically.')}
          </p>
          {lastCheckedAt && (
            <p style={{ ...S.statusText, color: 'var(--muted)' }}>
              {t(`آخر تحقق: ${fmtTime(lastCheckedAt)}`, `Last checked: ${fmtTime(lastCheckedAt)}`)}
            </p>
          )}
        </div>
      </div>
    );
  };

  // Main admin only (API 213-215): employees never see the button or modal.
  if (!isAdmin) return null;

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
              <p style={S.subtitle}>
                {step === 'queued'
                  ? t('نتابع حالة الحذف تلقائيًا، ولا تحتاج لفعل أي شيء.', 'We follow the reset status automatically; you do not need to do anything.')
                  : t('إجراء نهائي لا يمكن التراجع عنه، وللمدير الرئيسي فقط. راجع الأعداد ثم أكّد بالعبارة وكلمة المرور.', 'A permanent, irreversible action for the main admin only. Review the counts, then confirm with the phrase and your password.')}
              </p>
            </div>

            <div style={S.body}>
              {error && step !== 'queued' && <p role="alert" style={S.error}>{error}</p>}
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
                  {renderStatus()}
                  {statusNotice && (
                    <p role="status" aria-live="polite" style={S.notice}>{noticeText(statusNotice)}</p>
                  )}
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
                  <p style={S.note}>{t('رمز التأكيد صالح 5 دقائق. بعد التنفيذ قد تتوقف الخدمة مؤقتًا، وسنتابع الحالة وننقلك لتسجيل الدخول تلقائيًا.', 'Confirmation token is valid for 5 minutes. After execution the service may pause briefly; we will follow the status and take you to sign-in automatically.')}</p>
                </>
              )}
              <div style={S.actions}>
                {step !== 'queued' && (
                  <button type="button" className="button" onClick={close} disabled={busy}>{t('إلغاء', 'Cancel')}</button>
                )}
                {step === 'queued' && isRunning && (
                  <button
                    type="button"
                    className="button"
                    onClick={() => refreshStatus({ manual: true })}
                    disabled={checkingStatus}
                    aria-busy={checkingStatus}
                    style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}
                  >
                    <RefreshCw size={16} className={checkingStatus ? 'animate-spin' : undefined} aria-hidden="true" />
                    {checkingStatus ? t('جاري التحقق…', 'Checking…') : t('تحديث الحالة', 'Refresh status')}
                  </button>
                )}
                {step === 'queued' && resetState === 'done' && (
                  <button type="button" className="button primary" onClick={() => goToLogin('done')}>
                    {t('تسجيل الدخول من جديد', 'Sign in again')}
                  </button>
                )}
                {step === 'queued' && (resetState === 'failed' || resetState === 'expired') && (
                  <>
                    <button type="button" className="button" onClick={close}>{t('إغلاق', 'Close')}</button>
                    <button type="button" className="button primary" onClick={restartPreview} disabled={busy}>
                      {t('إعادة المعاينة', 'Reload preview')}
                    </button>
                  </>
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
