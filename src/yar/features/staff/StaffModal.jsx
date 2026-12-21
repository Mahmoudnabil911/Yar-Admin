import { usePrefs, useT } from '../../i18n/prefs';
import { Eye, EyeOff } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { errorText } from '../../i18n/errorText';
import React, { useState, useEffect } from 'react';
import Drawer from '../../components/ui/Drawer';
import { Icon } from '../../components/ui/Icon';
import { passwordPolicy } from '../../accounts/repository';
import { normalizePhoneAuto } from '../../accounts/phone';

const emptyForm = {
  id: '',
  name: '',
  role: 'booking_employee',
  status: 'active',
  phone: '',
  email: '',
  password: '',
};

export default function StaffModal({ isOpen, onClose, staffMember, onSave }) {
  const { lang } = usePrefs();
  const t = useT();
  const [showPassword, setShowPassword] = useState(false);
  const [formData, setFormData] = useState(emptyForm);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const isEdit = Boolean(formData.id);

  useEffect(() => {
    if (!isOpen) return;
    setFormData(staffMember ? {
      id: staffMember.id || '',
      name: staffMember.name || '',
      role: staffMember.role || '',
      status: staffMember.active === false ? 'inactive' : 'active',
      phone: '',
      email: '',
      password: '',
    } : emptyForm);
    setError('');
    setSaving(false);
    setShowPassword(false);
  }, [staffMember, isOpen]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!formData.name.trim()) {
      setError('أدخل اسم الموظف.');
      return;
    }
    let normalizedPhone = '';
    if (!isEdit) {
      try {
        normalizedPhone = normalizePhoneAuto(formData.phone);
      } catch {
        setError('أدخل رقم هاتف عراقي أو مصري صحيح.');
        return;
      }
    }
    if (!isEdit && formData.email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(formData.email.trim())) {
      setError('أدخل بريدًا إلكترونيًا صحيحًا.');
      return;
    }
    if (!isEdit) {
      try {
        passwordPolicy(formData.password);
      } catch {
        setError('كلمة المرور يجب أن تكون 12 حرفًا على الأقل وتتضمن حرفًا ورقمًا.');
        return;
      }
    }
    setSaving(true);
    setError('');
    try {
      await onSave({
        id: formData.id,
        name: formData.name.trim(),
        role: formData.role,
        active: formData.status === 'active',
        phone: normalizedPhone,
        email: formData.email.trim(),
        password: formData.password,
      });
    } catch (err) {
      setError(errorText(err, lang, 'تعذر حفظ الموظف على الخادم.'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Drawer
      isOpen={isOpen}
      onClose={onClose}
      title={isEdit ? 'تعديل الموظف' : 'إضافة موظف'}
      badgeText="الموظفون والصلاحيات · الخادم"
    >
      <form className="stf-form" noValidate onSubmit={handleSubmit}>
        {error && (
          <div className="stf-error" role="alert" tabIndex="-1">
            {error}
          </div>
        )}

        <div className="stf-form-grid">
          <label className="stf-field stf-wide">
            <span>اسم الموظف<span className="required-mark">*</span></span>
            <input
              required
              minLength={2}
              maxLength={80}
              value={formData.name}
              onChange={e => setFormData({ ...formData, name: e.target.value })}
              placeholder="اسم واضح لإسناد الطلبات"
            />
          </label>

          <label className="stf-field">
            الدور
            <select
              value={formData.role}
              disabled={isEdit}
              onChange={e => setFormData({ ...formData, role: e.target.value })}
            >
              {!['admin', 'booking_employee'].includes(formData.role) && (
                <option value={formData.role}>
                  {formData.role ? 'دور حالي غير معروف' : 'بدون دور محدد'}
                </option>
              )}
              <option value="admin">مدير النظام</option>
              <option value="booking_employee">موظف حجوزات</option>
            </select>
            {isEdit && <small className="stf-note">تغيير الدور غير متاح حاليًا من الخادم.</small>}
          </label>

          {isEdit && (<label className="stf-field">
            الحالة
            <select
              value={formData.status}
              disabled={!isEdit}
              onChange={e => setFormData({ ...formData, status: e.target.value })}
            >
              <option value="active">نشط</option>
              <option value="inactive">موقوف</option>
            </select>
          </label>)}

          {!isEdit && (
            <>
              <label className="stf-field">
                <span>رقم الهاتف<span className="required-mark">*</span></span>
                <input
                  required
                  dir="ltr"
                  type="tel"
                  autoComplete="off"
                  value={formData.phone}
                  onChange={e => setFormData({ ...formData, phone: e.target.value })}
                />
              </label>
              <label className="stf-field">
                البريد الإلكتروني
                <input
                  dir="ltr"
                  type="email"
                  autoComplete="off"
                  value={formData.email}
                  onChange={e => setFormData({ ...formData, email: e.target.value })}
                />
              </label>
              <label className="stf-field stf-wide">
                <span>كلمة المرور<span className="required-mark">*</span></span>
                <div className="account-password">
                  <input
                    required
                    dir="ltr"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    minLength={12}
                    value={formData.password}
                    onChange={e => setFormData({ ...formData, password: e.target.value })}
                  />
                  <Button
                    variant="ghost"
                    size="icon"
                    type="button"
                    aria-label={showPassword ? t('إخفاء كلمة المرور', 'Hide Password') : t('إظهار كلمة المرور', 'Show Password')}
                    title={showPassword ? t('إخفاء كلمة المرور', 'Hide Password') : t('إظهار كلمة المرور', 'Show Password')}
                    onClick={() => setShowPassword(v => !v)}
                  >
                    {showPassword ? <EyeOff /> : <Eye />}
                  </Button>
                </div>
                <small className="stf-note">12 حرفًا على الأقل تتضمن أحرفًا وأرقامًا. الحساب يبدأ غير مفعّل ويحتاج تحقق OTP عبر واتساب قبل تسجيل الدخول.</small>
              </label>
            </>
          )}
        </div>

        <fieldset className="stf-permissions">
          <legend>صلاحيات الدور</legend>
          <p>
            {formData.role === 'admin'
              ? 'مدير النظام: وصول كامل لكل الصفحات، الموظفين، الاسترداد وتعديل أرصدة المورّدين.'
              : 'موظف الحجوزات: نظرة عامة، الحجوزات والطلبات، وأرصدة المورّدين (عرض فقط). لا يسجّل استردادًا ولا يشحن أو يعيد رصيد المورّد.'}
          </p>
        </fieldset>

        <p className="stf-note">الحفظ يتم على الخادم مباشرة.</p>

        <div className="stf-form-actions">
          <button className="button primary" type="submit" disabled={saving}>
            <Icon name="check" />
            {saving ? 'جاري الحفظ...' : 'حفظ الموظف'}
          </button>
          <button className="button secondary" type="button" onClick={onClose} disabled={saving}>
            إلغاء
          </button>
        </div>
      </form>
    </Drawer>
  );
}
