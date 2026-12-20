import { usePrefs } from '../../i18n/prefs';
import { errorText } from '../../i18n/errorText';
import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { Icon } from '../../components/ui/Icon';
import Drawer from '../../components/ui/Drawer';
import { useToast } from '../../components/ui/Toast';
import { usersAdminApi } from '../../services/api/usersAdminApi';
import StaffModal from './StaffModal';

const roleLabels = {
  admin: 'مدير النظام',
  booking_employee: 'موظف حجوزات',
};

const normalized = value =>
  String(value ?? '').trim().toLowerCase().replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي');

function time(value) {
  if (!value) return '—';
  try {
    return new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Baghdad',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(value));
  } catch {
    return '—';
  }
}

const contactText = (value) => (typeof value === 'string' && value ? value : '—');

/**
 * Staff accounts from the server: API 092 (list), API 093 (create),
 * API 094 (update name/status), API 207 (account audit). Assigned
 * bookings have no documented per-employee endpoint, so they stay
 * unavailable.
 */
export default function StaffPage() {
  const { showToast } = useToast();
  const { lang } = usePrefs();
  const [staffList, setStaffList] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [query, setQuery] = useState('');
  const [role, setRole] = useState('all');
  const [status, setStatus] = useState('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingStaff, setEditingStaff] = useState(null);
  const [detailOpen, setDetailOpen] = useState(false);
  const [detailStaff, setDetailStaff] = useState(null);
  const [audit, setAudit] = useState(null);
  const [auditError, setAuditError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      const res = await usersAdminApi.listUsers();
      const items = Array.isArray(res?.items) ? res.items : [];
      // Customers belong to the audience page; every other account —
      // including legacy/unknown roles — stays visible for admin review
      // instead of silently disappearing.
      setStaffList(items.filter((person) => person.role !== 'customer'));
    } catch (err) {
      setStaffList([]);
      setLoadError(errorText(err, lang, 'تعذر جلب قائمة الموظفين من الخادم.'));
    } finally {
      setLoading(false);
    }
  }, [lang]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (!detailOpen || !detailStaff) return undefined;
    let cancelled = false;
    setAudit(null);
    setAuditError('');
    usersAdminApi.getAccountAudit(detailStaff.id)
      .then((res) => { if (!cancelled) setAudit(res); })
      .catch((err) => {
        if (!cancelled) setAuditError(errorText(err, lang, 'تعذر جلب سجل تدقيق الحساب من الخادم.'));
      });
    return () => { cancelled = true; };
  }, [detailOpen, detailStaff, lang]);

  const filteredStaff = useMemo(() => {
    const q = normalized(query);
    return staffList.filter(person => {
      const matchesRole = role === 'all' || person.role === role;
      const matchesStatus = status === 'all'
        || (status === 'active' ? person.active !== false : person.active === false);
      const matchesQuery = !q || normalized(
        `${person.name || ''} ${roleLabels[person.role] || person.role || ''} ${person.id} ${contactText(person.phone)} ${contactText(person.email)}`
      ).includes(q);
      return matchesRole && matchesStatus && matchesQuery;
    });
  }, [staffList, role, status, query]);

  const handleSaveStaff = async (staffData) => {
    if (staffData.id) {
      await usersAdminApi.updateUser(staffData.id, {
        name: staffData.name,
        active: staffData.active,
      });
      showToast({ ar: 'حُفظ الموظف على الخادم.', en: 'Employee saved on the server.' });
    } else {
      const created = await usersAdminApi.createUser({
        role: staffData.role,
        name: staffData.name,
        phone: staffData.phone,
        email: staffData.email || undefined,
        password: staffData.password,
      });
      showToast(created?.verification_required
        ? { ar: 'أُنشئ حساب الموظف على الخادم وبانتظار التحقق عبر OTP.', en: 'Employee account created on the server and awaiting OTP verification.' }
        : { ar: 'أُنشئ حساب الموظف على الخادم.', en: 'Employee account created on the server.' });
    }
    setModalOpen(false);
    setEditingStaff(null);
    await load();
  };

  const handleToggleStatus = async (person) => {
    const nextActive = person.active === false;
    try {
      await usersAdminApi.updateUser(person.id, { active: nextActive });
      showToast(nextActive
        ? { ar: 'أُعيد تفعيل الموظف على الخادم.', en: 'Employee reactivated on the server.' }
        : { ar: 'أُوقف الموظف على الخادم.', en: 'Employee deactivated on the server.' });
      await load();
    } catch (err) {
      showToast(errorText(err, lang, 'تعذر تحديث حالة الموظف على الخادم.'), 'error');
    }
  };

  return (
    <div className="stf-page">
      <div className="page-heading stf-heading">
        <div>
          <div className="eyebrow">تنظيم الفريق</div>
          <h1 id="staff-title" tabIndex="-1">الموظفون والصلاحيات</h1>
          <p>حسابات مديري النظام وموظفي الحجوزات من الخادم.</p>
        </div>
        <button
          type="button"
          className="button primary"
          onClick={() => { setEditingStaff(null); setModalOpen(true); }}
        >
          <Icon name="plus" />
          إضافة موظف
        </button>
      </div>

      <p className="stf-local" role="status">
        <span />
        بيانات حية من الخادم (API 092–094 و207). الطلبات المسندة لكل موظف غير متاحة حاليًا من الخادم.
      </p>

      {loadError && (
        <div className="stf-notice" role="alert">
          {loadError}
          {' '}
          <button type="button" className="quiet-button" onClick={load}>إعادة المحاولة</button>
        </div>
      )}

      <div className="stf-stats">
        <div><span>الفريق</span><strong>{staffList.length}</strong></div>
        <div><span>موظفون نشطون</span><strong>{staffList.filter(p => p.active !== false).length}</strong></div>
        <div><span>مديرو نظام نشطون</span><strong>{staffList.filter(p => p.role === 'admin' && p.active !== false).length}</strong></div>
        <div><span>موظفو حجوزات نشطون</span><strong>{staffList.filter(p => p.role === 'booking_employee' && p.active !== false).length}</strong></div>
      </div>

      <section className="panel stf-panel">
        <div className="stf-toolbar">
          <label className="stf-search">
            <Icon name="search" />
            <input
              type="search"
              aria-label="البحث في الموظفين"
              placeholder="ابحث باسم الموظف أو الدور…"
              value={query}
              onChange={e => setQuery(e.target.value)}
            />
          </label>
          <label className="stf-filter">
            الدور
            <select value={role} onChange={e => setRole(e.target.value)}>
              <option value="all">كل الأدوار</option>
              {Object.entries(roleLabels).map(([k, label]) => (
                <option key={k} value={k}>{label}</option>
              ))}
            </select>
          </label>
          <label className="stf-filter">
            الحالة
            <select value={status} onChange={e => setStatus(e.target.value)}>
              <option value="all">الكل</option>
              <option value="active">نشط</option>
              <option value="inactive">موقوف</option>
            </select>
          </label>
        </div>

        <div className="stf-table-wrap">
          {loading ? (
            <div className="stf-empty" role="status"><strong>جاري تحميل الموظفين من الخادم...</strong></div>
          ) : filteredStaff.length ? (
            <table className="stf-table">
              <thead>
                <tr>
                  <th>الموظف</th>
                  <th>الدور</th>
                  <th>الحالة</th>
                  <th>بيانات الاتصال</th>
                  <th>آخر دخول</th>
                  <th>الإجراءات</th>
                </tr>
              </thead>
              <tbody>
                {filteredStaff.map(person => (
                  <tr key={person.id}>
                    <td>
                      <div className="stf-person">
                        <span>{(person.name || '—').charAt(0)}</span>
                        <div>
                          <strong>{person.name || '—'}</strong>
                          <small><bdi>#{person.id}</bdi></small>
                        </div>
                      </div>
                    </td>
                    <td>{roleLabels[person.role] || person.role || '—'}</td>
                    <td>
                      <span className={`stf-status ${person.active === false ? 'inactive' : 'active'}`}>
                        {person.active === false ? 'موقوف' : 'نشط'}
                      </span>
                    </td>
                    <td>
                      <small className="stf-sub"><bdi>{contactText(person.phone)}</bdi></small>
                      <small className="stf-sub"><bdi>{contactText(person.email)}</bdi></small>
                    </td>
                    <td><bdi>{time(person.last_login)}</bdi></td>
                    <td>
                      <div className="stf-actions">
                        <button type="button" onClick={() => { setDetailStaff(person); setDetailOpen(true); }}>
                          التفاصيل
                        </button>
                        <button type="button" onClick={() => { setEditingStaff(person); setModalOpen(true); }}>
                          تعديل
                        </button>
                        <button type="button" onClick={() => handleToggleStatus(person)}>
                          {person.active === false ? 'تفعيل' : 'إيقاف'}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <div className="stf-empty">
              <Icon name="users" />
              <strong>{loadError ? 'غير متاح حاليًا' : 'لا يوجد موظفون مطابقون'}</strong>
              <p>{loadError ? 'تعذر جلب الموظفين من الخادم.' : 'غيّر البحث أو مرشحات الدور والحالة.'}</p>
            </div>
          )}
        </div>

        <footer className="stf-table-footer">
          {filteredStaff.length} من {staffList.length} موظفين
        </footer>
      </section>

      <StaffModal
        isOpen={modalOpen}
        onClose={() => { setModalOpen(false); setEditingStaff(null); }}
        staffMember={editingStaff}
        onSave={handleSaveStaff}
      />

      <Drawer
        isOpen={detailOpen}
        onClose={() => setDetailOpen(false)}
        title={detailStaff?.name || 'تفاصيل الموظف'}
        badgeText="الموظفون والصلاحيات · الخادم"
      >
        {detailStaff && (
          <div className="stf-detail">
            <div className="stf-profile">
              <span>{(detailStaff.name || '—').charAt(0)}</span>
              <div>
                <h3>{detailStaff.name || '—'}</h3>
                <p>
                  {roleLabels[detailStaff.role] || detailStaff.role || '—'} · {detailStaff.active === false ? 'موقوف' : 'نشط'}
                </p>
              </div>
            </div>
            <section className="stf-section">
              <h3>بيانات الحساب من الخادم</h3>
              <p className="stf-note">الهاتف: <bdi>{contactText(detailStaff.phone)}</bdi></p>
              <p className="stf-note">البريد الإلكتروني: <bdi>{contactText(detailStaff.email)}</bdi></p>
              <p className="stf-note">التحقق: {detailStaff.verified ? 'موثّق' : 'غير موثّق'}</p>
              <p className="stf-note">آخر دخول: <bdi>{time(detailStaff.last_login)}</bdi> · توقيت بغداد</p>
              <p className="stf-note">تاريخ الإنشاء: <bdi>{time(detailStaff.created_at)}</bdi> · توقيت بغداد</p>
            </section>
            <section className="stf-section">
              <h3>الطلبات المسندة</h3>
              <p className="stf-note">غير متاح حاليًا من الخادم.</p>
            </section>
            <section className="stf-section">
              <h3>سجل تدقيق الحساب</h3>
              {auditError ? (
                <p className="stf-note" role="status">غير متاح حاليًا من الخادم.</p>
              ) : !audit ? (
                <p className="stf-note" role="status">جاري تحميل سجل التدقيق من الخادم...</p>
              ) : audit.items?.length ? (
                <ol className="stf-timeline">
                  {audit.items.map((item, idx) => (
                    <li key={item.id ?? idx}>
                      <strong>{item.action || item.event || 'إجراء'}</strong>
                      {item.description && <p>{item.description}</p>}
                      <small>
                        {item.actor ? `${item.actor} · ` : ''}
                        <bdi>{time(item.created_at || item.at)}</bdi> · توقيت بغداد
                      </small>
                    </li>
                  ))}
                </ol>
              ) : (
                <p className="stf-note">لا توجد سجلات تدقيق لهذا الحساب من الخادم.</p>
              )}
            </section>
          </div>
        )}
      </Drawer>
    </div>
  );
}
