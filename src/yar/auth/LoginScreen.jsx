import React, { useState, useEffect } from 'react';
import YarLogo from '@/components/YarLogo';
import { Button } from '@/components/ui/button';
import { Eye, EyeOff, ArrowUpRight, CheckCircle2 } from 'lucide-react';
import { auth } from './access';
import { Field, PasswordField } from '../accounts/AccountUI';
import { useT } from '../i18n/prefs';
import { errorText } from '../i18n/errorText';
import { usePrefs } from '../i18n/prefs';
import PhoneField from '../accounts/PhoneField';
import { iraqiPhone, localPhoneValue, normalizePhone } from '../accounts/phone';
import { authApi } from '../services/api/authApi';
import { RESET_LOGIN_NOTICE_KEY } from '../components/layout/resetFlow';

export function formatInternationalPhone(countryCode, input) {
  // Single normalization path: local, bare dial-code and E.164 input all
  // produce the dial code exactly once (e.g. +20 + 2010... never duplicates).
  return normalizePhone(input, countryCode || '+964');
}

export function isVerificationRequiredError(err) {
  const text = `${err?.code || ''} ${err?.ar || ''} ${err?.en || ''} ${err?.message || ''}`.toLowerCase();
  return err?.status === 403 || /verification_required|phone_not_verified|not_verified|account_inactive|phone not verified|not verified|unverified|غير مفع|لم يتم التحقق|تحقق.*واتساب|whatsapp verification/.test(text);
}

/**
 * Activation and automatic sign-in are separate backend steps (API 006 then
 * API 004). A sign-in failure after a successful OTP verification must not
 * be reported as an activation failure: the account is already active and
 * the OTP has been consumed, so the caller routes the user to sign-in.
 */
export async function runActivationFlow({ phone, code, password, verifyOtp, signIn }) {
  await verifyOtp(phone, code);
  if (!password) return { status: 'activated' };
  try {
    await signIn(phone, password);
    return { status: 'signed-in' };
  } catch (error) {
    return { status: 'login-failed', error };
  }
}

export default function LoginScreen({ initialMode }) {
  const t = useT(), { lang } = usePrefs();

  // If user is already authenticated with an active session, redirect straight to dashboard
  useEffect(() => {
    if (typeof window !== 'undefined') {
      const activeUser = auth.get();
      if (activeUser && activeUser.status === 'active') {
        window.location.replace('/dashboard');
      }
    }
  }, []);

  // There is no registration on the admin screen: registering creates a
  // customer account, which never grants dashboard access. A /register visit
  // therefore lands on sign-in with an explanatory notice instead of a form.
  const registerRequested = initialMode === 'register' || (typeof window !== 'undefined' && (
    window.location.pathname === '/register' ||
    new URLSearchParams(window.location.search).get('mode') === 'register'
  ));

  const [mode, setMode] = useState(
    initialMode && initialMode !== 'register' ? initialMode : 'login',
  ); // 'login' | 'verify' | 'forgot' | 'forgot_confirm'

  useEffect(() => {
    if (initialMode && initialMode !== 'register' && initialMode !== mode) {
      setMode(initialMode);
      setError('');
      setStatusMsg('');
      setPassword('');
      setConfirmPassword('');
      setOtpCode('');
    }
  }, [initialMode]);
  const [identifier, setIdentifier] = useState(
    (typeof localStorage !== 'undefined' && localStorage.getItem('YAR_ADMIN_REMEMBER_PHONE')) || ''
  );
  const [countryCode, setCountryCode] = useState('+964');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [show, setShow] = useState(false);
  const [remember, setRemember] = useState(false);
  const [error, setError] = useState('');
  const [statusMsg, setStatusMsg] = useState(() => {
    // Notice left by the automatic data-reset flow when it revoked the
    // session and sent the admin back here.
    try {
      const notice = sessionStorage.getItem(RESET_LOGIN_NOTICE_KEY);
      if (notice === 'done') {
        return t('اكتمل حذف كل البيانات وتم إلغاء جلستك. سجّل الدخول من جديد بحساب المدير الرئيسي.', 'All data was deleted and your session was revoked. Sign in again with the main admin account.');
      }
      if (notice === 'in-progress') {
        return t('حذف كل البيانات جارٍ أو اكتمل وتم إلغاء جلستك. انتظر قليلًا ثم سجّل الدخول من جديد بحساب المدير الرئيسي.', 'Data deletion is in progress or complete and your session was revoked. Wait a moment, then sign in again with the main admin account.');
      }
    } catch { /* ignore */ }
    return '';
  });

  useEffect(() => {
    try { sessionStorage.removeItem(RESET_LOGIN_NOTICE_KEY); } catch { /* ignore */ }
  }, []);
  const [busy, setBusy] = useState(false);
  const [resendIn, setResendIn] = useState(0);

  useEffect(() => {
    if (!resendIn) return undefined;
    const timer = setTimeout(() => setResendIn((value) => Math.max(0, value - 1)), 1000);
    return () => clearTimeout(timer);
  }, [resendIn]);

  function phoneForOtp() {
    return normalizePhone(identifier, countryCode);
  }

  function openVerify() {
    setError('');
    setOtpCode('');
    try {
      const phone = phoneForOtp();
      const code = phone.startsWith('+20') ? '+20' : phone.startsWith('+98') ? '+98' : '+964';
      setCountryCode(code);
      setIdentifier(localPhoneValue(phone, code));
    } catch { /* keep entered value so the user can correct it */ }
    setMode('verify');
  }

  function resetState() {
    setError('');
    setStatusMsg('');
    setPassword('');
    setConfirmPassword('');
    setOtpCode('');
  }

  async function handleLogin(e) {
    e.preventDefault();
    setError('');
    setStatusMsg('');
    setBusy(true);
    try {
      await auth.signIn(identifier, password);
      if (remember) {
        let phoneToRemember = identifier.trim().toLowerCase();
        if (!['admin', 'booking'].includes(phoneToRemember)) {
          try {
            phoneToRemember = iraqiPhone(identifier);
          } catch {
            phoneToRemember = identifier.trim();
          }
        }
        localStorage.setItem('YAR_ADMIN_REMEMBER_PHONE', phoneToRemember);
      } else {
        localStorage.removeItem('YAR_ADMIN_REMEMBER_PHONE');
      }
      window.location.replace('/dashboard');
    } catch (err) {
      if (isVerificationRequiredError(err)) {
        openVerify();
        setStatusMsg(t('حسابك بانتظار تفعيل رقم الهاتف. أدخل رمز التحقق المرسل عبر واتساب.', 'Your account is awaiting phone verification. Enter the WhatsApp verification code.'));
      } else {
        setError(errorText(err, lang));
        setPassword('');
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleResendOtp() {
    setError('');
    setStatusMsg('');
    setBusy(true);
    try {
      const phone = phoneForOtp();
      setIdentifier(localPhoneValue(phone, countryCode));
      await authApi.requestOtp(phone);
      setResendIn(60);
      setStatusMsg(t('إذا كان الحساب بانتظار التحقق، فسيصلك رمز جديد عبر واتساب. وإذا كنت فعّلت الحساب من قبل فلن يصلك رمز جديد؛ ارجع وسجّل الدخول، أو استخدم نسيت كلمة المرور.', 'If the account is awaiting verification, a new WhatsApp code will be sent. If you already activated the account, no new code will arrive; go back and sign in, or use Forgot password.'));
    } catch (err) {
      setError(`${t('تعذر إرسال رمز التحقق.', 'Could not send the verification code.')} ${errorText(err, lang)}`);
    } finally {
      setBusy(false);
    }
  }

  async function handleVerify(e) {
    e.preventDefault();
    setError('');
    setStatusMsg('');
    if (!/^\d{6}$/.test(otpCode.trim())) {
      setError(t('أدخل رمز التحقق المكوّن من 6 أرقام.', 'Enter the 6-digit verification code.'));
      return;
    }
    let phone;
    try {
      phone = phoneForOtp();
    } catch (err) {
      setError(errorText(err, lang));
      return;
    }
    setBusy(true);
    try {
      setIdentifier(localPhoneValue(phone, countryCode));
      const result = await runActivationFlow({
        phone,
        code: otpCode.trim(),
        password,
        verifyOtp: (phoneNumber, code) => authApi.verifyOtp(phoneNumber, code),
        signIn: (phoneNumber, passwordValue) => auth.signIn(phoneNumber, passwordValue),
      });
      setOtpCode('');
      if (result.status === 'signed-in') {
        setPassword('');
        window.location.replace('/dashboard');
        return;
      }
      setMode('login');
      setIdentifier(phone);
      setPassword('');
      if (result.status === 'login-failed') {
        setStatusMsg(t(
          'تم تفعيل الحساب بنجاح، لكن تعذر تسجيل الدخول التلقائي. أدخل كلمة المرور الصحيحة لتسجيل الدخول.',
          'Account activated successfully, but automatic sign-in failed. Enter the correct password to sign in.',
        ));
        setError(errorText(result.error, lang));
        return;
      }
      setStatusMsg(t('تم تفعيل الحساب بنجاح. سجّل الدخول الآن.', 'Account activated successfully. Sign in now.'));
    } catch (err) {
      // Only API 006 (or phone normalization above) can reach this branch;
      // label it as an activation failure, never as a sign-in failure.
      setError(`${t('تعذر تفعيل الحساب.', 'Could not activate the account.')} ${errorText(err, lang)}`);
    } finally {
      setBusy(false);
    }
  }

  async function handleForgot(e) {
    e.preventDefault();
    setError('');
    setStatusMsg('');
    setBusy(true);
    try {
      const formattedPhone = formatInternationalPhone(countryCode, identifier);
      await authApi.requestPasswordReset(formattedPhone);
      setIdentifier(localPhoneValue(formattedPhone, countryCode));
      setOtpCode('');
      setPassword('');
      setConfirmPassword('');
      setStatusMsg(
        t(
          'تم إرسال رمز التحقق عبر واتساب لإعادة تعيين كلمة المرور.',
          'A verification code has been sent via WhatsApp to reset your password.'
        )
      );
      setMode('forgot_confirm');
    } catch (err) {
      setError(errorText(err, lang));
    } finally {
      setBusy(false);
    }
  }

  async function handleConfirmReset(e) {
    e.preventDefault();
    setError('');
    setStatusMsg('');

    if (password.length < 12 || !/[A-Za-z]/.test(password) || !/\d/.test(password)) {
      setError(t('يجب أن تتكون كلمة المرور من 12 خانة على الأقل، وتحتوي على أحرف وأرقام.', 'Password must be at least 12 characters and include letters and numbers.'));
      return;
    }
    if (password !== confirmPassword) {
      setError(t('كلمتا المرور غير متطابقتين.', 'Passwords must match.'));
      return;
    }

    setBusy(true);
    try {
      const formattedPhone = formatInternationalPhone(countryCode, identifier);
      await authApi.confirmPasswordReset(formattedPhone, otpCode.trim(), password);
      setMode('login');
      setOtpCode('');
      setPassword('');
      setConfirmPassword('');
      setStatusMsg(
        t(
          'تم تحديث كلمة المرور بنجاح. يمكنك الآن تسجيل الدخول بكلمة المرور الجديدة.',
          'Password updated successfully. You can now sign in with your new password.'
        )
      );
    } catch (err) {
      setError(errorText(err, lang));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="login-account" data-no-translate>
      <YarLogo lang={lang} className="login-logo" />

      {/* Titles */}
      {mode === 'login' && (
        <>
          <h1>{t('تسجيل الدخول', 'Sign In')}</h1>
          <p>{t('أدخل اسم المستخدم أو رقم الهاتف وكلمة المرور للوصول إلى لوحة التحكم', 'Enter your username or mobile number and password to access the dashboard.')}</p>
          {registerRequested && (
            <p role="status">
              {t(
                'إنشاء الحساب مخصص لعملاء تطبيق YAR ولا يمنح دخول لوحة الإدارة. دخول اللوحة للموظفين المصرّح لهم فقط، وتُنشأ حساباتهم من داخل اللوحة.',
                'Account registration is for YAR app customers and does not grant dashboard access. Dashboard access is for authorized staff only, whose accounts are created inside the dashboard.',
              )}
            </p>
          )}
        </>
      )}

      {mode === 'forgot' && (
        <>
          <h1>{t('نسيت كلمة المرور؟', 'Forgot Your Password?')}</h1>
          <p>{t('أدخل رقم الهاتف المرتبط بحسابك لإرسال رمز التحقق عبر واتساب لإعادة تعيين كلمة المرور', 'Enter the mobile number associated with your account to receive a WhatsApp verification code to reset your password')}</p>
        </>
      )}

      {mode === 'verify' && (
        <>
          <h1>{t('تفعيل الحساب', 'Activate Account')}</h1>
          <p>{t('أدخل رقم الهاتف ورمز التحقق المرسل عبر واتساب لتفعيل حسابك الجديد', 'Enter your mobile number and the WhatsApp verification code to activate your new account')}</p>
        </>
      )}

      {mode === 'forgot_confirm' && (
        <>
          <h1>{t('إعادة تعيين كلمة المرور', 'Reset Password')}</h1>
          <p>{t('أدخل رمز التحقق المرسل عبر واتساب وكلمة المرور الجديدة', 'Enter the verification code sent via WhatsApp and your new password')}</p>
        </>
      )}

      {/* Status & Error messages */}
      {statusMsg && (
        <p role="status" style={{ color: 'var(--public-gold)', fontWeight: 500, display: 'flex', alignItems: 'center', gap: 6 }}>
          <CheckCircle2 size={16} />
          {statusMsg}
        </p>
      )}
      {error && <p role="alert" style={{ color: 'var(--destructive)', margin: '8px 0' }}>{error}</p>}

      {/* Forms */}
      {mode === 'login' && (
        <form onSubmit={handleLogin} className="account-form">
          <Field
            label={t('اسم المستخدم أو رقم الهاتف', 'Username or Mobile Number')}
            autoComplete="username"
            value={identifier}
            onChange={(e) => setIdentifier(e.target.value)}
            required
          />
          <div className="account-password">
            <Field
              label={t('كلمة المرور', 'Password')}
              type={show ? 'text' : 'password'}
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
            <Button
              variant="ghost"
              size="icon"
              type="button"
              aria-label={show ? t('إخفاء كلمة المرور', 'Hide Password') : t('إظهار كلمة المرور', 'Show Password')}
              onClick={() => setShow(!show)}
            >
              {show ? <EyeOff /> : <Eye />}
            </Button>
          </div>
          <label className="account-check">
            <input
              type="checkbox"
              checked={remember}
              onChange={(e) => setRemember(e.target.checked)}
            />
            {t('تذكر رقم الهاتف', 'Remember Mobile Number')}
          </label>
          <Button disabled={busy} type="submit">
            {busy ? t('جاري المعالجة…', 'Processing…') : t('تسجيل الدخول', 'Sign In')}
            <ArrowUpRight />
          </Button>
        </form>
      )}

      {mode === 'verify' && (
        <form onSubmit={handleVerify} className="account-form">
          <PhoneField
            label={t('رقم الهاتف', 'Mobile Number')}
            value={identifier}
            onChange={(e) => setIdentifier(e.target.value)}
            country={countryCode}
            onCountryChange={setCountryCode}
            lang={lang}
            required
          />
          <Field
            label={t('رمز التحقق (OTP)', 'Verification Code (OTP)')}
            type="text"
            inputMode="numeric"
            autoComplete="one-time-code"
            placeholder="123456"
            value={otpCode}
            onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
            required
          />
          <PasswordField
            label={t('كلمة المرور (اختياري لتسجيل الدخول التلقائي)', 'Password (optional for automatic sign-in)')}
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
          <Button disabled={busy} type="submit">
            {busy ? t('جاري المعالجة…', 'Processing…') : t('تفعيل الحساب وتسجيل الدخول', 'Activate Account and Sign In')}
            <ArrowUpRight />
          </Button>
          <Button variant="link" type="button" disabled={busy || resendIn > 0} onClick={handleResendOtp} style={{ color: 'var(--ink)' }}>
            {resendIn > 0 ? t(`إعادة إرسال الرمز بعد ${resendIn} ثانية`, `Resend code in ${resendIn} seconds`) : t('إعادة إرسال رمز التحقق', 'Resend Verification Code')}
          </Button>
        </form>
      )}

      {mode === 'forgot' && (
        <form onSubmit={handleForgot} className="account-form">
          <PhoneField
            label={t('رقم الهاتف', 'Mobile Number')}
            value={identifier}
            onChange={(e) => setIdentifier(e.target.value)}
            country={countryCode}
            onCountryChange={setCountryCode}
            lang={lang}
            required
          />
          <Button disabled={busy} type="submit">
            {busy ? t('جاري المعالجة…', 'Processing…') : t('إرسال الطلب', 'Submit Request')}
            <ArrowUpRight />
          </Button>
        </form>
      )}

      {mode === 'forgot_confirm' && (
        <form onSubmit={handleConfirmReset} className="account-form">
          <Field
            label={t('رمز التحقق (OTP)', 'Verification Code (OTP)')}
            type="text"
            inputMode="numeric"
            autoComplete="one-time-code"
            placeholder="123456"
            value={otpCode}
            onChange={(e) => setOtpCode(e.target.value)}
            required
          />
          <PasswordField
            label={t('كلمة المرور الجديدة', 'New Password')}
            autoComplete="new-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />
          <PasswordField
            label={t('تأكيد كلمة المرور الجديدة', 'Confirm New Password')}
            autoComplete="new-password"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            required
          />
          <small style={{ color: 'var(--muted)' }}>
            {t('12 إلى 128 حرفًا، تشمل حروفًا وأرقامًا.', '12 to 128 characters, including letters and numbers.')}
          </small>
          <Button disabled={busy} type="submit">
            {busy ? t('جاري الحفظ…', 'Saving…') : t('تأكيد وإعادة التعيين', 'Confirm & Reset Password')}
            <ArrowUpRight />
          </Button>
        </form>
      )}

      {/* Navigation links between modes */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginBlockStart: 12 }}>
        {mode === 'login' && (
          <>
            <Button
              variant="link"
              type="button"
              style={{ color: 'var(--ink)' }}
              onClick={openVerify}
            >
              {t('حساب جديد؟ فعّله برمز التحقق', 'New account? Activate it with a verification code')}
            </Button>
            <Button
              variant="link"
              type="button"
              style={{ color: 'var(--ink)' }}
              onClick={() => {
                resetState();
                setMode('forgot');
              }}
            >
              {t('نسيت كلمة المرور؟', 'Forgot Password?')}
            </Button>
          </>
        )}

        {mode !== 'login' && (
          <Button
            variant="link"
            type="button"
            style={{ color: 'var(--ink)' }}
            onClick={() => {
              resetState();
              setMode('login');
              if (typeof window !== 'undefined' && window.location.pathname === '/register') {
                window.history.pushState({}, '', '/login');
              }
            }}
          >
            {t('العودة لتسجيل الدخول', 'Back to Sign In')}
          </Button>
        )}
      </div>
    </div>
  );
}
