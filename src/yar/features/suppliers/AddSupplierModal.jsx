import React, { useState } from 'react';
import { usePrefs } from '../../i18n/prefs';
import { errorText } from '../../i18n/errorText';
import { suppliersApi } from '../../services/api/suppliersApi';
import { useToast } from '../../components/ui/Toast';
import { NumberInput } from '../../components/ui/NumberInput';

export function AddSupplierModal({ onClose, onCreated }) {
  const toast = useToast();
  const { lang } = usePrefs();

  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [serviceType, setServiceType] = useState('flight');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [priority, setPriority] = useState(1);
  const [integration, setIntegration] = useState('manual');
  const [channel, setChannel] = useState('manual');
  const [coverageCities, setCoverageCities] = useState('');
  const [environment, setEnvironment] = useState('test');
  const [notes, setNotes] = useState('');
  const [capabilities, setCapabilities] = useState('');
  const [connectionState, setConnectionState] = useState('unconfigured');
  const [fieldErrors, setFieldErrors] = useState({});
  const [active, setActive] = useState(true);
  const [operatingEnabled, setOperatingEnabled] = useState(true);

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const handleSubmit = async e => {
    e.preventDefault();
    setErrorMsg('');

    const errors = {};
    if (!name.trim()) errors.name = 'اسم المورّد مطلوب.';
    if (email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      errors.email = 'أدخل بريدًا إلكترونيًا صحيحًا.';
    }
    if (phone.trim() && !/^\+(964|20)\d{9,10}$/.test(phone.trim().replace(/[\s-]/g, ''))) {
      errors.phone = 'أدخل رقم هاتف بصيغة دولية صحيحة مثل +9647xxxxxxxxx أو +201xxxxxxxxx.';
    }
    if (priority !== '' && (!Number.isInteger(Number(priority)) || Number(priority) < 0)) {
      errors.priority = 'الأولوية يجب أن تكون صفرًا أو أكبر.';
    }
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) return;

    setSubmitting(true);
    try {
      const res = await suppliersApi.createSupplier({
        name: name.trim(),
        code: code.trim() || undefined,
        service_type: serviceType,
        email: email.trim() || undefined,
        phone: phone.trim() || undefined,
        priority: priority === '' ? undefined : Number(priority),
        integration,
        channel,
        coverage_cities: coverageCities.trim() || undefined,
        environment,
        notes: notes.trim() || undefined,
        capabilities: capabilities.trim() ? capabilities.split(',').map(item => item.trim()).filter(Boolean) : undefined,
        connection_state: connectionState,
        active,
        operating_enabled: operatingEnabled,
      });

      toast({ ar: 'تم إنشاء المورّد بنجاح على الخادم.', en: 'Supplier created successfully on the server.' });
      onCreated?.(res);
      onClose();
    } catch (err) {
      setErrorMsg(errorText(err, lang, 'تعذر إنشاء المورّد على الخادم.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="ops-supplier-create-modal">
      <p className="ops-note" style={{ marginBottom: 16 }}>
        إنشاء حساب مورّد جديد على الخادم.
      </p>

      {errorMsg && (
        <div className="ops-form-error wide" role="alert" style={{ marginBottom: 16 }}>
          {errorMsg}
        </div>
      )}

      <form className="ops-form-grid" onSubmit={handleSubmit} noValidate>
        <label className="ops-field wide">
          <span>اسم المورّد<span className="required-mark">*</span></span>
          <input
            type="text"
            value={name}
            onChange={e => setName(e.target.value)}
            placeholder="مثال: شركة أفق للطيران"
            disabled={submitting}
          />
          {fieldErrors.name && <small className="ops-field-error" role="alert">{fieldErrors.name}</small>}
        </label>

        <label className="ops-field">
          <span>كود المورّد</span>
          <input
            type="text"
            value={code}
            onChange={e => setCode(e.target.value)}
            placeholder={lang === 'en' ? 'Example: SUP-001' : 'مثال: SUP-001'}
            disabled={submitting}
          />
        </label>

        <label className="ops-field">
          <span>نوع الخدمة</span>
          <select value={serviceType} onChange={e => setServiceType(e.target.value)} disabled={submitting}>
            <option value="flight">طيران</option>
            <option value="hotel">فنادق</option>
            <option value="car">سيارات</option>
            <option value="transfer">نقل واستقبال</option>
            <option value="tour">جولات سياحية</option>
            <option value="package">باقات سفر</option>
          </select>
        </label>

        <label className="ops-field">
          <span>البريد الإلكتروني</span>
          <input
            type="email"
            value={email}
            onChange={e => setEmail(e.target.value)}
            placeholder="supplier@example.com"
            disabled={submitting}
          />
          {fieldErrors.email && <small className="ops-field-error" role="alert">{fieldErrors.email}</small>}
        </label>

        <label className="ops-field">
          <span>رقم الهاتف</span>
          <input
            type="tel"
            value={phone}
            onChange={e => setPhone(e.target.value)}
            placeholder="+9647xxxxxxxxx"
            disabled={submitting}
          />
          {fieldErrors.phone && <small className="ops-field-error" role="alert">{fieldErrors.phone}</small>}
        </label>

        <label className="ops-field">
          <span>طريقة الربط</span>
          <select value={integration} onChange={e => setIntegration(e.target.value)} disabled={submitting}>
            <option value="manual">يدوي</option>
            <option value="api">واجهة برمجية</option>
          </select>
        </label>

        <label className="ops-field">
          <span>القناة</span>
          <select value={channel} onChange={e => setChannel(e.target.value)} disabled={submitting}>
            <option value="manual">يدوي</option>
            <option value="gds">GDS</option>
            <option value="ndc">NDC</option>
            <option value="other">أخرى</option>
          </select>
        </label>

        <label className="ops-field">
          <span>بيئة التشغيل</span>
          <select value={environment} onChange={e => setEnvironment(e.target.value)} disabled={submitting}>
            <option value="test">بيئة تجريبية</option>
            <option value="production">بيئة الإنتاج</option>
          </select>
        </label>

        <label className="ops-field">
          <span>الأولوية</span>
          <NumberInput
            allowDecimals={false}
            min="0"
            value={priority}
            onChange={e => setPriority(e.target.value)}
            disabled={submitting}
          />
          {fieldErrors.priority && <small className="ops-field-error" role="alert">{fieldErrors.priority}</small>}
        </label>

        <label className="ops-field wide">
          <span>المدن المغطاة (اختياري)</span>
          <input
            type="text"
            value={coverageCities}
            onChange={e => setCoverageCities(e.target.value)}
            placeholder="مثال: بغداد، أربيل، النجف، طهران"
            disabled={submitting}
          />
        </label>

        <label className="ops-field">
          <span>القدرات (اختياري)</span>
          <input
            type="text"
            value={capabilities}
            onChange={e => setCapabilities(e.target.value)}
            placeholder="مثال: بحث، حجز، إصدار"
            disabled={submitting}
          />
        </label>

        <label className="ops-field">
          <span>حالة الاتصال</span>
          <select value={connectionState} onChange={e => setConnectionState(e.target.value)} disabled={submitting}>
            <option value="unconfigured">غير مهيأ</option>
            <option value="manual">يدوي</option>
            <option value="disabled">معطّل</option>
          </select>
        </label>

        <label className="ops-field wide">
          <span>ملاحظات إضافية</span>
          <textarea
            rows="2"
            value={notes}
            onChange={e => setNotes(e.target.value)}
            placeholder={lang === 'en' ? 'Any notes about the supplier or operating agreement...' : 'أي ملاحظات حول المورّد أو اتفاقية التشغيل...'}
            disabled={submitting}
          />
        </label>

        <div style={{ display: 'flex', gap: 10, marginTop: 12 }} className="wide">
          <label className="ops-field" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <input type="checkbox" checked={active} onChange={e => setActive(e.target.checked)} />
          <span>المورّد مفعّل</span>
        </label>
        <label className="ops-field" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <input type="checkbox" checked={operatingEnabled} onChange={e => setOperatingEnabled(e.target.checked)} />
          <span>التشغيل مفعّل</span>
        </label>
        <button type="submit" className="button primary" style={{ flex: 1 }} disabled={submitting}>
            {submitting ? 'جاري الحفظ على الخادم...' : 'حفظ المورّد الجديد'}
          </button>
          <button type="button" className="button secondary" onClick={onClose} disabled={submitting}>
            إلغاء
          </button>
        </div>
      </form>
    </div>
  );
}

export default AddSupplierModal;

