// Browser/SSR-safe normalization; number structure is not proof of ownership.
export const PHONE_RULES = {
 '+964': {
  code: '+964',
  placeholder: '783 140 0500',
  pattern: /^\+9647[3-9]\d{8}$/,
  hintAr: 'رقم عراقي: 10 أرقام تبدأ بـ 73–79 (أو 11 بالصفر 07)',
  hintEn: 'Iraqi mobile: 10 digits starting with 73–79 (or 11 with leading 0)',
  errorAr: 'أدخل رقم هاتف عراقي صحيح (10 أرقام تبدأ بـ 73–79 أو 11 رقماً تبدأ بـ 07).',
  errorEn: 'Enter a valid Iraqi mobile number (10 digits starting with 73–79, or 11 with leading 0).',
 },
 '+20': {
  code: '+20',
  placeholder: '101 234 5678',
  pattern: /^\+201[0125]\d{8}$/,
  hintAr: 'رقم مصري: 10 أرقام تبدأ بـ 10 أو 11 أو 12 أو 15 (أو 11 بالصفر 01)',
  hintEn: 'Egyptian mobile: 10 digits starting with 10, 11, 12 or 15 (or 11 with leading 0)',
  errorAr: 'أدخل رقم هاتف مصري صحيح (10 أرقام تبدأ بـ 10 أو 11 أو 12 أو 15، أو 11 رقماً تبدأ بـ 01).',
  errorEn: 'Enter a valid Egyptian mobile number (10 digits starting with 10, 11, 12 or 15, or 11 with leading 0).',
 },
 '+98': {
  code: '+98',
  placeholder: '912 123 4567',
  pattern: /^\+989\d{9}$/,
  hintAr: 'رقم إيراني: 10 أرقام تبدأ بـ 9 (أو 11 بالصفر 09)',
  hintEn: 'Iranian mobile: 10 digits starting with 9 (or 11 with leading 0)',
  errorAr: 'أدخل رقم هاتف إيراني صحيح (10 أرقام تبدأ بـ 9 أو 11 رقماً تبدأ بـ 09).',
  errorEn: 'Enter a valid Iranian mobile number (10 digits starting with 9, or 11 with leading 0).',
 },
};

export function getPhoneRule(country = '+964') {
 return PHONE_RULES[country] || null;
}

function phoneError(ar, en) {
 const err = new Error(en);
 err.ar = ar;
 err.en = en;
 return err;
}

export function normalizePhone(value, country = '+964') {
 const digits = String(value || '').trim().replace(/[٠-٩]/g, d => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))).replace(/[۰-۹]/g, d => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)));
 if (/[^\d\s+().-]/.test(digits) || /\+.*\+/.test(digits)) throw phoneError('أدخل رقم هاتف صحيحاً.', 'Enter a valid mobile number.');
 let phone = digits.replace(/[\s().-]/g, '');
 if (phone.startsWith('00')) phone = '+' + phone.slice(2);
 if (!phone.startsWith('+')) {
  if (country === '+964' && phone.startsWith('964')) phone = '+' + phone;
  else if (country === '+20' && phone.startsWith('20') && phone.length === 12) phone = '+' + phone;
  else if (country === '+98' && phone.startsWith('98')) phone = '+' + phone;
  else phone = country + phone.replace(/^0/, '');
 }
 if (phone.startsWith('+964')) {
  if (!PHONE_RULES['+964'].pattern.test(phone)) throw phoneError(PHONE_RULES['+964'].errorAr, PHONE_RULES['+964'].errorEn);
 } else if (phone.startsWith('+20')) {
  if (!PHONE_RULES['+20'].pattern.test(phone)) throw phoneError(PHONE_RULES['+20'].errorAr, PHONE_RULES['+20'].errorEn);
 } else if (phone.startsWith('+98')) {
  if (!PHONE_RULES['+98'].pattern.test(phone)) throw phoneError(PHONE_RULES['+98'].errorAr, PHONE_RULES['+98'].errorEn);
 } else if (!/^\+[1-9]\d{7,14}$/.test(phone)) {
  throw phoneError('أدخل رقم هاتف صحيحاً.', 'Enter a valid mobile number.');
 }
 return phone;
}
/**
 * Normalize without a selected country: E.164, bare dial code, local
 * 01.../07.../09... and selector-local 1.../7.../9... input all produce
 * the dial code exactly once. This is the single path shared by staff
 * creation (API 093) and OTP request/verify (API 005/006), so the phone
 * stored at creation and the phone sent on resend can never diverge.
 */
export function normalizePhoneAuto(value) {
 const compact = String(value || '').trim()
  .replace(/[٠-٩]/g, d => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
  .replace(/[۰-۹]/g, d => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)))
  .replace(/[\s().-]/g, '');
 const international = compact.startsWith('00') ? '+' + compact.slice(2) : compact;
 if (international.startsWith('+964')) return normalizePhone(international, '+964');
 if (international.startsWith('+20')) return normalizePhone(international, '+20');
 if (international.startsWith('+98')) return normalizePhone(international, '+98');
 if (/^9647\d{9}$/.test(international)) return normalizePhone(international, '+964');
 if (/^201[0125]\d{8}$/.test(international)) return normalizePhone(international, '+20');
 if (/^989\d{9}$/.test(international)) return normalizePhone(international, '+98');
 if (/^01[0125]\d{8}$/.test(international) || /^1[0125]\d{8}$/.test(international)) return normalizePhone(international, '+20');
 if (/^07\d{9}$/.test(international) || /^7\d{9}$/.test(international)) return normalizePhone(international, '+964');
 if (/^09\d{9}$/.test(international) || /^9\d{9}$/.test(international)) return normalizePhone(international, '+98');
 throw phoneError('أدخل رقم هاتف مصري أو عراقي صحيحاً.', 'Enter a valid Egyptian or Iraqi mobile number.');
}

const SUPPORTED_DIAL_CODES = ['+964', '+98', '+20'];

function asciiDigits(value) {
 return String(value || '').replace(/[٠-٩]/g, d => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))).replace(/[۰-۹]/g, d => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)));
}

/** Dial code embedded in a full international value, if it is a supported one. */
export function phoneDialCode(value) {
 const compact = asciiDigits(value).trim().replace(/[\s().-]/g, '');
 const international = compact.startsWith('00') ? '+' + compact.slice(2) : compact;
 for (const code of SUPPORTED_DIAL_CODES) {
  if (international.startsWith(code)) return code;
  // Bare dial code without '+': unambiguous at full length for these countries.
  const bare = code.slice(1);
  if (international.startsWith(bare) && international.length === bare.length + 10) return code;
 }
 return null;
}

/**
 * Local part shown next to the country selector. A stored/pasted E.164 value
 * such as +201014861696 displays as 1014861696 so the dial code never appears
 * twice; plain local input is returned untouched while typing.
 */
export function localPhoneValue(value, country = '+964') {
 const raw = asciiDigits(value);
 const code = phoneDialCode(raw) || (SUPPORTED_DIAL_CODES.includes(country) ? country : null);
 if (!code) return raw;
 const compact = raw.trim().replace(/[\s().-]/g, '');
 const international = compact.startsWith('00') ? '+' + compact.slice(2) : compact;
 if (international.startsWith(code)) return international.slice(code.length);
 const bare = code.slice(1);
 if (international.startsWith(bare) && international.length === bare.length + 10) return international.slice(bare.length);
 return raw;
}

export function iraqiPhone(value) { const phone = normalizePhone(value); if (!phone.startsWith('+964')) throw new Error('Enter a valid Iraqi mobile number.'); return phone; }
export function formatPhone(value) { try { const p=normalizePhone(value);return p.startsWith('+964')?`${p.slice(0,4)} ${p.slice(4,7)} ${p.slice(7,10)} ${p.slice(10)}`:p; } catch { return value || '—'; } }
export function reviewPhones(users) {
 const normalized=users.map(u=>{try{return {...u,phoneE164:iraqiPhone(u.phoneE164 || u.phone),phoneReviewRequired:false};}catch{return {...u,phoneE164:null,phoneReviewRequired:true};}});
 return normalized.map(u=>normalized.filter(v=>u.phoneE164 && v.phoneE164===u.phoneE164).length>1?{...u,phoneReviewRequired:true}:u);
}