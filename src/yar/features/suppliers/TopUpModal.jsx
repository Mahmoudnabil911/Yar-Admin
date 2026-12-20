import React, { useState } from 'react';
import { usePrefs } from '../../i18n/prefs';
import { errorText } from '../../i18n/errorText';
import { suppliersApi } from '../../services/api/suppliersApi';
import { useToast } from '../../components/ui/Toast';
import { NumberInput } from '../../components/ui/NumberInput';

export function TopUpModal({ initialProviderId = '', providers = [], onClose, onDone }) {
  const toast = useToast();
  const { lang } = usePrefs();

  // ONLY real providers passed from API
  const availableProviders = Array.isArray(providers) ? providers : [];

  const [providerId, setProviderId] = useState(String(initialProviderId || ''));
  // Supplier accounts are funded in USD only (API 064); no currency field.
  const [amount, setAmount] = useState('');
  const [reference, setReference] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);
  const msg = (ar, en) => (lang === 'ar' ? ar : en);

  const handleSubmit = async e => {
    e.preventDefault();
    setErrorMsg('');
    // API 064 contract: supplier required, amount_usd a positive number,
    // reference required and unique. Validated in-form (bilingual) instead
    // of native browser bubbles.
    const numAmount = Number(amount);
    const errors = {};
    if (!providerId) errors.providerId = msg('اختر المورّد.', 'Choose the supplier.');
    if (!String(amount).trim() || !Number.isFinite(numAmount) || numAmount <= 0)
      errors.amount = msg('أدخل مبلغ إيداع موجبًا بالدولار.', 'Enter a positive top-up amount in USD.');
    if (!reference.trim())
      errors.reference = msg('أدخل مرجع إيداع الرصيد، ويجب أن يكون فريدًا.', 'Enter the top-up reference; it must be unique.');
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) return;
    try {

      setSubmitting(true);
      // The topup schema accepts only amount_usd and reference; there is
      // deliberately no note field in this form.
      await suppliersApi.topUpSupplier(providerId, {
        amount_usd: numAmount,
        reference: reference.trim(),
      });

      toast({ ar: 'تم شحن رصيد المورّد بنجاح.', en: 'Supplier balance topped up successfully.' });
      onDone?.(providerId);
      onClose();
    } catch (err) {
      setErrorMsg(errorText(err, lang, 'تعذر شحن رصيد المورد.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="ops-deposit-modal">
      <p className="ops-note" style={{ marginBottom: 16 }}>
        إضافة رصيد بالدولار لحساب المورّد في سجلات النظام.
      </p>

      {errorMsg && (
        <div className="ops-form-error wide" role="alert" style={{ marginBottom: 16 }}>
          {errorMsg}
        </div>
      )}

      {availableProviders.length === 0 ? (
        <div className="ops-form-error wide" style={{ marginBottom: 16 }}>
          لا يوجد موردون مسجلون على الخادم حالياً. يرجى إضافة مورّد أولاً باستخدام زر «إضافة مورّد».
        </div>
      ) : (
        <form className="ops-form-grid" onSubmit={handleSubmit} noValidate>
          <label className="ops-field wide">
            <span>المورّد<span className="required-mark">*</span></span>
            <select value={providerId} onChange={e => { setProviderId(e.target.value); setFieldErrors(f => ({ ...f, providerId: '' })); }} aria-invalid={Boolean(fieldErrors.providerId)} disabled={submitting}>
              <option value="">اختر المورّد</option>
              {availableProviders.map(p => (
                <option key={p.id} value={String(p.id)}>{p.name}</option>
              ))}
            </select>
            {fieldErrors.providerId && <small className="ops-field-error" role="alert">{fieldErrors.providerId}</small>}
          </label>

          <label className="ops-field wide">
            <span>مبلغ الإيداع بالدولار الأمريكي USD ($)<span className="required-mark">*</span></span>
            <NumberInput
              min={0.01}
              value={amount}
              onChange={e => { setAmount(e.target.value); setFieldErrors(f => ({ ...f, amount: '' })); }}
              placeholder="مثال: 1,000"
              aria-invalid={Boolean(fieldErrors.amount)}
              disabled={submitting}
            />
            {fieldErrors.amount && <small className="ops-field-error" role="alert">{fieldErrors.amount}</small>}
          </label>

          <label className="ops-field wide">
            <span>مرجع الإيداع<span className="required-mark">*</span></span>
            <input
              type="text"
              value={reference}
              onChange={e => { setReference(e.target.value); setFieldErrors(f => ({ ...f, reference: '' })); }}
              placeholder="مثال: BANK-DEP-9921"
              aria-invalid={Boolean(fieldErrors.reference)}
              disabled={submitting}
            />
            {fieldErrors.reference && <small className="ops-field-error" role="alert">{fieldErrors.reference}</small>}
          </label>

          <p className="ops-note wide">
            رصيد المورّد بالدولار الأمريكي (USD) فقط. شحن الرصيد يرفع الرصيد المتاح لإصدار التذاكر وتأكيد الخدمات.
          </p>

          <button type="submit" className="button primary wide" style={{ marginTop: 10 }} disabled={submitting}>
            {submitting ? 'جاري شحن الرصيد...' : 'تسجيل شحن الرصيد'}
          </button>
        </form>
      )}
    </div>
  );
}

export default TopUpModal;
