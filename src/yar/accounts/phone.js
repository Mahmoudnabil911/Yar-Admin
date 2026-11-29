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
  else if (country === '+98' && phone.startsWith('98')) phone = '+' + phone;
  else phone = country + phone.replace(/^0/, '');
 }
 if (phone.startsWith('+964')) {
  if (!PHONE_RULES['+964'].pattern.test(phone)) throw phoneError(PHONE_RULES['+964'].errorAr, PHONE_RULES['+964'].errorEn);
 } else if (phone.startsWith('+98')) {
  if (!PHONE_RULES['+98'].pattern.test(phone)) throw phoneError(PHONE_RULES['+98'].errorAr, PHONE_RULES['+98'].errorEn);
 } else if (!/^\+[1-9]\d{7,14}$/.test(phone)) {
  throw phoneError('أدخل رقم هاتف صحيحاً.', 'Enter a valid mobile number.');
 }
 return phone;
}
export function iraqiPhone(value) { const phone = normalizePhone(value); if (!phone.startsWith('+964')) throw new Error('Enter a valid Iraqi mobile number.'); return phone; }
export function formatPhone(value) { try { const p=normalizePhone(value);return p.startsWith('+964')?`${p.slice(0,4)} ${p.slice(4,7)} ${p.slice(7,10)} ${p.slice(10)}`:p; } catch { return value || '—'; } }
export function reviewPhones(users) {
 const normalized=users.map(u=>{try{return {...u,phoneE164:iraqiPhone(u.phoneE164 || u.phone),phoneReviewRequired:false};}catch{return {...u,phoneE164:null,phoneReviewRequired:true};}});
 return normalized.map(u=>normalized.filter(v=>u.phoneE164 && v.phoneE164===u.phoneE164).length>1?{...u,phoneReviewRequired:true}:u);
}