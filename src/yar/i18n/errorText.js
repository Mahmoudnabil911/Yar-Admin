// The one way to turn an error into display text in the current language.
// Backend errors carry { ar, en } (see services/api/apiError.ts); when the
// backend sent a single language it is shown as-is in both languages — we
// never invent a translation for server text. Plain Errors whose message is
// in the other language fall back to the caller's bilingual fallback.
import { tr } from './translator';

const AR = /[\u0600-\u06FF]/;

// Known English-only messages (local validation / legacy endpoints) → Arabic.
const errors = {
 'Incorrect mobile number or password.': 'رقم الهاتف أو كلمة المرور غير صحيحة.',
 'Enter a valid Iraqi mobile number.': 'أدخل رقم هاتف عراقي صحيحًا يبدأ بـ 07 أو +964.',
 'Enter a valid mobile number.': 'أدخل رقم هاتف صحيحًا.',
 'Mobile number is already in use.': 'رقم الهاتف مستخدم لحساب آخر.',
 'Enter a full name and a valid optional email.': 'أدخل الاسم الكامل وبريدًا صحيحًا إن أضفته.',
 'Incorrect username or password.': 'اسم المستخدم أو كلمة المرور غير صحيحة.',
 'Current password is incorrect.': 'كلمة المرور الحالية غير صحيحة.',
 'Passwords must match.': 'كلمتا المرور غير متطابقتين.',
 'Choose a different new password.': 'اختر كلمة مرور جديدة مختلفة.',
 'Use at least 12 characters, including a letter and a number.': 'استخدم 12 حرفًا على الأقل تتضمن حرفًا ورقمًا.',
 'Username or email is already in use.': 'اسم المستخدم أو البريد مستخدم بالفعل.',
 'Enter a full name, a valid username and email.': 'أدخل الاسم واسم المستخدم والبريد الإلكتروني بشكل صحيح.',
 'Cannot deactivate or demote the last active administrator.': 'لا يمكن إيقاف أو تغيير دور آخر مدير نظام نشط.',
 'This account is inactive. Contact your administrator.': 'الحساب موقوف. تواصل مع مدير النظام.',
 'Access denied.': 'غير مسموح بهذا الإجراء.',
 'Invalid credentials': 'بيانات الدخول غير صحيحة.',
 'Invalid or expired OTP': 'رمز التحقق غير صحيح أو منتهي.',
 'Invalid or expired token': 'الجلسة غير صالحة أو منتهية.',
 'Invalid request': 'الطلب غير صحيح.',
 'Enter a full name.': 'أدخل الاسم الكامل.',
 'Choose a supported role.': 'اختر دورًا مدعومًا.',
 'Expected multipart form': 'صيغة الطلب غير صحيحة.',
 'Too many attempts; try later': 'طلبات كثيرة، يرجى المحاولة لاحقاً.',
};

const CODE_MESSAGES = {
 conflict: ['رقم الهاتف أو الحساب مسجل بالفعل مسبقاً.', 'This phone number or account is already registered.'],
 invalid_request: ['الطلب غير صحيح. راجع البيانات المدخلة وحاول مجددًا.', 'Invalid request. Review the entered data and try again.'],
 rate_limited: ['طلبات كثيرة، يرجى الانتظار دقيقة والمحاولة لاحقاً.', 'Too many attempts; please wait a minute and try again.'],
 otp_delivery_failed: ['تعذر إرسال رمز التحقق عبر واتساب حالياً، يرجى التأكد من أن الرقم مسجل على واتساب والمحاولة لاحقاً.', 'WhatsApp verification code could not be sent; please make sure this number is on WhatsApp and try again later.'],
 invalid_mobile: ['رقم الهاتف غير صحيح، يرجى التأكد من الرمز الدولي ورقم الهاتف.', 'Invalid mobile number; please check the number and country code.'],
 bad_gateway: ['تعذر الاتصال بالخادم حالياً، يرجى المحاولة بعد قليل.', 'Could not reach server; please try again shortly.'],
};

function fallbackText(fallback, lang) {
  if (!fallback) return '';
  if (typeof fallback === 'object') return (lang === 'ar' ? fallback.ar : fallback.en) || fallback.ar || fallback.en || '';
  return tr(fallback, lang);
}

/**
 * errorText(err, lang, fallback?) — fallback is an Arabic string (translated
 * via the dictionary in English) or an { ar, en } pair, used when the error
 * carries no usable message in the current language.
 */
function withDiagnostics(text, error, lang) {
  const parts = [];
  if (error?.fieldErrors && typeof error.fieldErrors === 'object') {
    for (const [field, message] of Object.entries(error.fieldErrors)) {
      if (message && !String(text).includes(String(message))) parts.push(`${field}: ${message}`);
    }
  }
  if (error?.code && error.code !== 'api_error') parts.push(`code: ${error.code}`);
  if (error?.status) parts.push(`HTTP ${error.status}`);
  if (!parts.length) return text;
  return `${text} (${parts.join(' · ')})`;
}

function errorTextInner(error, lang, fallback) {
  if (!error) return fallbackText(fallback, lang);
  if (typeof error === 'string') return error;
  const backendMsg = lang === 'ar' ? (error.ar || error.en) : (error.en || error.ar);
  if (backendMsg && !['Operation conflict', 'Invalid request', 'An error occurred during the request.'].includes(backendMsg)) {
    return backendMsg;
  }
  const code = error.code === 'conflict' || error.message === 'Operation conflict' || error.en === 'Operation conflict'
    ? 'conflict' : error.code;
  if (CODE_MESSAGES[code]) return CODE_MESSAGES[code][lang === 'ar' ? 0 : 1];
  const message = error.message || '';
  if (lang === 'ar') {
    if (error.ar) return error.ar;
    if (errors[message]) return errors[message];
    if (message && AR.test(message)) return message;
    return fallbackText(fallback, lang) || message || 'تعذر تنفيذ الإجراء. يرجى مراجعة البيانات والمحاولة مجددًا.';
  }
  if (error.en) return error.en;
  if (message && !AR.test(message)) return message;
  return fallbackText(fallback, lang) || message || 'Action could not be completed.';
}

const GENERIC = ['الطلب غير صحيح', 'Invalid request', 'تعذر تنفيذ الإجراء', 'Action could not be completed'];
export function errorText(error, lang, fallback) {
  const text = errorTextInner(error, lang, fallback);
  const isGeneric = GENERIC.some(prefix => String(text).startsWith(prefix));
  return isGeneric || error?.fieldErrors ? withDiagnostics(text, error, lang) : text;
}
