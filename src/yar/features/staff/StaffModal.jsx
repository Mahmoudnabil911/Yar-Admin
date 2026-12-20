import { usePrefs } from '../../i18n/prefs';
import { errorText } from '../../i18n/errorText';
import React, { useState, useEffect } from 'react';
import Drawer from '../../components/ui/Drawer';
import { Icon } from '../../components/ui/Icon';
import { passwordPolicy } from '../../accounts/repository';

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
  }, [staffMember, isOpen]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!formData.name.trim()) {
      setError('أدخل اسم الموظف.');
      return;
    }
    if (!isEdit && !formData.phone.trim()) {
      setError('أدخل رقم هاتف الموظف.');
      return;
    }
    if (!isEdit) {
      try {
        passwordPolicy(formData.password);
      } catch {
        setError('كلمة المرور يجب أن تكون 10 أحرف على الأقل وتتضمن حرفًا ورقمًا.');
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
        phone: formData.phone.trim(),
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
      <form className="stf-form" onSubmit={handleSubmit}>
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
                  {formData.role ? `دور حالي غير معروف (${formData.role})` : 'بدون دور محدد'}
                </option>
              )}
              <option value="admin">مدير النظام (admin)</option>
              <option value="booking_employee">موظف حجوزات (booking_employee)</option>
            </select>
            {isEdit && <small className="stf-note">تغيير الدور غير متاح حاليًا من الخادم.</small>}
          </label>

          <label className="stf-field">
            الحالة
            <select
              value={formData.status}
              disabled={!isEdit}
              onChange={e => setFormData({ ...formData, status: e.target.value })}
            >
              <option value="active">نشط</option>
              <option value="inactive">موقوف</option>
            </select>
          </label>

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
                <input
                  required
                  dir="ltr"
                  type="password"
                  autoComplete="new-password"
                  minLength={12}
                  value={formData.password}
                  onChange={e => setFormData({ ...formData, password: e.target.value })}
                />
                <small className="stf-note">12 حرفًا على الأقل تتضمن أحرفًا وأرقامًا. قد يطلب الخادم التحقق عبر OTP بعد الإنشاء.</small>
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
