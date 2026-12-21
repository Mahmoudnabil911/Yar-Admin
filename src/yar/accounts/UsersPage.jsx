import React, { useState, useEffect, useCallback } from 'react';
import { Button } from '@/components/ui/button';
import { Plus, RefreshCw, Search, X, KeyRound, Pencil, UserCheck, UserX, History } from 'lucide-react';
import { useConfirm } from '../components/ui/ConfirmDialog';
import { useToast } from '../components/ui/Toast';
import { TableRowsSkeleton, ListRowsSkeleton } from '../components/ui/Skeleton';
import { usePrefs } from '../i18n/prefs';
import { useAccounts, Field, PasswordFields } from './AccountUI';
import { useT } from '../i18n/prefs';
import { errorText } from '../i18n/errorText';
import * as R from './repository';
import PhoneField from './PhoneField';
import { formatPhone, normalizePhone } from './phone';
import { isAuthenticated } from '../services/api/authApi';
import { usersAdminApi } from '../services/api/usersAdminApi';

function mapBackendUser(u) {
  const phone = u.phone && String(u.phone) !== 'false' ? String(u.phone) : '';
  const email = u.email && String(u.email) !== 'false' ? String(u.email) : '';
  return {
    id: String(u.id),
    name: u.name || '',
    email,
    phone,
    phoneE164: phone,
    phoneReviewRequired: !phone,
    role: u.role || 'booking_employee',
    status: u.active === false ? 'inactive' : 'active',
    verified: u.verified === true,
    lastLogin: u.last_login || null,
    createdAt: u.created_at || null,
    createdBy: u.created_by || '',
  };
}

export default function UsersPage() {
  useAccounts();
  const t = useT();
  const { lang } = usePrefs();
  const confirmAction = useConfirm();
  const { showToast } = useToast();
  const hasAuth = isAuthenticated();

  const [tab, setTab] = useState(new URLSearchParams(location.search).get('requestId') ? 'requests' : 'users');
  const [query, setQuery] = useState('');
  const [role, setRole] = useState('all');
  const [status, setStatus] = useState('all');
  const [modal, setModal] = useState(null);
  const [form, setForm] = useState({});
  const [countryCode, setCountryCode] = useState('+964');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  // Live backend state
  const [remoteUsers, setRemoteUsers] = useState([]);
  const [loadingUsers, setLoadingUsers] = useState(hasAuth);
  const [otpStatus, setOtpStatus] = useState(null);
  const [otpError, setOtpError] = useState('');
  const [remoteAudit, setRemoteAudit] = useState([]);
  const [loadingAudit, setLoadingAudit] = useState(false);

  const loadBackendUsers = useCallback(async () => {
    if (!isAuthenticated()) return;
    setLoadingUsers(true);
    try {
      const res = await usersAdminApi.listUsers();
      const staffOnly = (res.items || []).filter(u => u.role !== 'customer');
      setRemoteUsers(staffOnly.map(mapBackendUser));
    } catch (err) {
      showToast(errorText(err, lang), 'error');
    } finally {
      setLoadingUsers(false);
    }
  }, [lang, showToast]);

  // API 091 OTP/WhatsApp provider readiness.
  useEffect(() => {
    if (!hasAuth) return undefined;
    let active = true;
    usersAdminApi
      .getOtpStatus()
      .then(status => {
        if (active) {
          setOtpStatus(status);
          setOtpError('');
        }
      })
      .catch(err => {
        if (active) setOtpError(errorText(err, lang, 'غير متاح حاليًا'));
      });
    return () => {
      active = false;
    };
  }, [hasAuth, lang]);

  useEffect(() => {
    if (hasAuth) {
      loadBackendUsers();
    }
  }, [hasAuth, loadBackendUsers]);

  const users = hasAuth ? remoteUsers : (import.meta.env.MODE === 'test' ? R.listUsers() : []);
  const requests = hasAuth ? [] : (import.meta.env.MODE === 'test' ? R.listRequests() : []);
  const current = R.currentAccount();

  useEffect(() => {
    const requestId = new URLSearchParams(location.search).get('requestId');
    if (requestId) {
      setTab('requests');
      requestAnimationFrame(() => document.getElementById('request-' + requestId)?.scrollIntoView({ block: 'center' }));
    }
  }, [location.search]);

  useEffect(() => {
    if (!modal) return;
    const f = e => {
      if (e.key === 'Escape') setModal(null);
    };
    window.addEventListener('keydown', f);
    return () => window.removeEventListener('keydown', f);
  }, [modal]);

  const open = async (kind, user) => {
    setModal({ kind, user });
    setError('');
    setPassword('');
    setConfirm('');
    setCountryCode('+964');
    setForm(
      user || {
        name: '',
        email: '',
        phoneE164: '',
        role: 'booking_employee',
        status: 'active',
        mustChangePassword: true,
      }
    );

    if (kind === 'activity' && hasAuth && user?.id) {
      setLoadingAudit(true);
      setRemoteAudit([]);
      try {
        const res = await usersAdminApi.getAccountAudit(user.id);
        setRemoteAudit(res.items || []);
      } catch (err) {
        setError(errorText(err, lang));
      } finally {
        setLoadingAudit(false);
      }
    }
  };

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      if (hasAuth) {
        if (modal.kind === 'user') {
          if (form.id) {
            if (form.verified === false && form.status === 'active') {
              throw new Error(t('لا يمكن تفعيل الحساب يدويًا قبل تحقق OTP عبر واتساب. اطلب من الموظف إدخال رمز التحقق من شاشة تسجيل الدخول.', 'This account cannot be activated manually before WhatsApp OTP verification. Ask the employee to enter the verification code from the sign-in screen.'));
            }
            // API 094: name/active only here; role conversion is denied by
            // the backend, so never send a changed role from this form.
            await usersAdminApi.updateUser(form.id, {
              name: form.name,
              active: form.status === 'active',
            });
          } else {
            // API 093 | POST /api/v1/admin/users
            const rawPhone = String(form.phoneE164 || form.phone || '').trim();
            if (!rawPhone) {
              throw new Error(t('أدخل رقم الهاتف.', 'Enter mobile number.'));
            }
            const phone = normalizePhone(rawPhone, countryCode);
            if (password !== confirm) {
              throw new Error(t('كلمتا المرور غير متطابقتين.', 'Passwords must match.'));
            }
            if (password.length < 12 || !/[a-zA-Z]/.test(password) || !/\d/.test(password)) {
              throw new Error(
                t(
                  'كلمة المرور يجب أن تكون 12 حرفاً على الأقل وتحتوي على أحرف وأرقام.',
                  'Password must be at least 12 characters with letters and digits.'
                )
              );
            }
            await usersAdminApi.createUser({
              role: form.role === 'admin' ? 'admin' : 'booking_employee',
              name: form.name,
              phone,
              password,
              email: form.email || undefined,
            });
          }
          await loadBackendUsers();
        }
        setModal(null);
        showToast(t('تم حفظ التغييرات على الخادم.', 'Changes saved to server.'));
        return;
      }

      if (modal.kind === 'user') await R.saveUser(form, password, confirm);
      else if (modal.kind === 'request') await R.resolveReset(modal.user.id, password, confirm);
      else await R.resetUser(modal.user.id, password, confirm);
      setModal(null);
      showToast(t('تم حفظ التغييرات.', 'Changes saved.'));
    } catch (e) {
      setError(errorText(e, lang));
    } finally {
      setBusy(false);
    }
  }

  async function toggle(u) {
    if (
      !(await confirmAction({
        title: { ar: 'تأكيد تغيير حالة الحساب', en: 'Confirm Account Status Change' },
        message: u.name,
        confirmLabel: { ar: 'تأكيد', en: 'Confirm' },
      }))
    ) {
      return;
    }
    try {
      if (hasAuth) {
        const nextActive = u.status !== 'active';
        if (nextActive && u.verified === false) {
          showToast(t('لا يمكن تفعيل الحساب يدويًا قبل تحقق OTP عبر واتساب.', 'This account cannot be activated manually before WhatsApp OTP verification.'), 'error');
          return;
        }
        await usersAdminApi.updateUser(u.id, { active: nextActive });
        await loadBackendUsers();
        showToast(t('تم تحديث حالة الحساب على الخادم.', 'Account status updated on server.'));
        return;
      }
      await R.saveUser({ ...u, status: u.status === 'active' ? 'inactive' : 'active' });
      showToast(t('تم تحديث حالة الحساب.', 'Account status updated.'));
    } catch (e) {
      showToast(errorText(e, lang), 'error');
    }
  }

  const date = v =>
    v
      ? new Intl.DateTimeFormat(lang === 'ar' ? 'ar-IQ' : 'en-GB', {
          dateStyle: 'medium',
          timeStyle: 'short',
          timeZone: 'Asia/Baghdad',
        }).format(new Date(v))
      : '—';

  const isCreateMode = modal?.kind === 'user' && !form.id;

  return (
    <div className="account-page" data-no-translate>
      <div className="account-heading">
        <div>
          <div className="eyebrow">YAR / {t('إدارة الفريق', 'Team Management')}</div>
          <h1>{t('الموظفون والصلاحيات', 'Staff & Permissions')}</h1>
        </div>
        <Button onClick={() => open('user')}>
          <Plus />
          {t('إنشاء مستخدم', 'Create User')}
        </Button>
      </div>

      {users.some(u => u.phoneReviewRequired) && (
        <p role="status">
          {t(
            'توجد حسابات تحتاج مراجعة أرقام الهاتف. حافظ على جلسة المدير الحالية حتى تصحيح رقم حسابه؛ لا يمكن الدخول بالأسماء أو البريد.',
            'Some accounts require phone review. Keep the current administrator session open until their number is corrected; names and email cannot sign in.'
          )}
        </p>
      )}

      {hasAuth && (
        <section className="panel ops-card account-panel" style={{ marginBottom: 16, padding: 16 }}>
          <h2>{t('حالة التحقق عبر واتساب', 'WhatsApp Verification Status')}</h2>
          {otpError ? (
            <p role="alert">{otpError}</p>
          ) : otpStatus ? (
            <p>
              {t('المزوّد', 'Provider')}: {otpStatus.provider || '—'} ·{' '}
              {otpStatus.configured
                ? t('مُهيأ', 'Configured')
                : t('غير مُهيأ', 'Not configured')}{' '}
              · {t('صلاحية الرمز (ثانية)', 'Code validity (seconds)')}:{' '}
              {otpStatus.otp_valid_seconds ?? '—'} ·{' '}
              {t('مهلة إعادة الإرسال (ثانية)', 'Resend cooldown (seconds)')}:{' '}
              {otpStatus.resend_cooldown_seconds ?? '—'} ·{' '}
              {t('أقصى محاولات تحقق', 'Max verify attempts')}:{' '}
              {otpStatus.max_verify_attempts ?? '—'} ·{' '}
              {t('طلبات تحقق نشطة', 'Active challenges')}:{' '}
              {Array.isArray(otpStatus.challenges) ? otpStatus.challenges.length : '—'}
            </p>
          ) : (
            <p>{t('غير متاح حاليًا', 'Currently unavailable')}</p>
          )}
        </section>
      )}

      <div className="account-tabs">
        <Button variant={tab === 'users' ? 'default' : 'ghost'} onClick={() => setTab('users')}>
          {t('المستخدمون', 'Users')} ({users.length})
        </Button>
        <Button variant={tab === 'requests' ? 'default' : 'ghost'} onClick={() => setTab('requests')}>
          {t('طلبات إعادة تعيين كلمة المرور', 'Password Reset Requests')} (
          {requests.filter(r => r.status === 'pending').length})
        </Button>
      </div>

      {tab === 'users' ? (
        <section className="panel ops-card account-panel">
          <div className="account-toolbar">
            <label className="account-search">
              <Search />
              <input
                type="search"
                placeholder={t('ابحث بالاسم أو الهاتف', 'Search name or phone')}
                value={query}
                onChange={e => setQuery(e.target.value)}
              />
            </label>
            <select aria-label={t('الدور', 'Role')} value={role} onChange={e => setRole(e.target.value)}>
              <option value="all">{t('كل الأدوار', 'All Roles')}</option>
              <option value="admin">{t('مدير النظام', 'Administrator')}</option>
              <option value="booking_employee">{t('موظف الاستقبال والحجوزات', 'Reception & Booking Employee')}</option>
            </select>
            <select aria-label={t('الحالة', 'Status')} value={status} onChange={e => setStatus(e.target.value)}>
              <option value="all">{t('كل الحالات', 'All Statuses')}</option>
              <option value="active">{t('نشط', 'Active')}</option>
              <option value="inactive">{t('موقوف', 'Inactive')}</option>
            </select>
            <Button
              variant="outline"
              size="icon"
              title={t('تحديث', 'Refresh')}
              disabled={loadingUsers}
              onClick={() => {
                setQuery('');
                if (hasAuth) loadBackendUsers();
              }}
            >
              <RefreshCw className={loadingUsers ? 'animate-spin' : ''} />
            </Button>
          </div>

          <div className="account-table-wrap">
            <table className="account-table">
              <thead>
                <tr>
                  {[
                    t('الاسم', 'Full Name'),
                    t('البريد (اختياري)', 'Email (Optional)'),
                    t('الهاتف', 'Phone'),
                    t('الدور', 'Role'),
                    t('الحالة', 'Status'),
                    t('آخر دخول', 'Last Login'),
                    t('إنشاء الحساب', 'Created At / By'),
                    t('الإجراءات', 'Actions'),
                  ].map(s => (
                    <th key={s}>{s}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {loadingUsers ? (
                  <TableRowsSkeleton rows={6} cols={8} />
                ) : (
                  users
                    .filter(
                      u =>
                        (role === 'all' || u.role === role) &&
                        (status === 'all' || u.status === status) &&
                        `${u.name} ${u.email || ''} ${u.phoneE164 || u.phone || ''}`
                          .toLowerCase()
                          .includes(query.toLowerCase())
                    )
                    .map(u => (
                      <tr key={u.id}>
                        <td>{u.name}</td>
                        <td>{u.email || '—'}</td>
                        <td>
                          <bdi>{formatPhone(u.phoneE164 || u.phone)}</bdi>
                          {u.phoneReviewRequired && (
                            <small>{t('يحتاج مراجعة الهاتف', 'Phone review required')}</small>
                          )}
                        </td>
                        <td>
                          {u.role === 'admin'
                            ? t('مدير النظام', 'Administrator')
                            : u.role === 'booking_employee'
                            ? t('موظف الاستقبال والحجوزات', 'Reception & Booking Employee')
                            : t('يحتاج مراجعة', 'Needs Review')}
                        </td>
                        <td>
                          <span className={`account-status ${u.status}`}>
                            {u.verified === false ? t('بانتظار تحقق OTP', 'Awaiting OTP verification') : u.status === 'active' ? t('نشط', 'Active') : t('موقوف', 'Inactive')}
                          </span>
                        </td>
                        <td>{date(u.lastLogin)}</td>
                        <td>
                          {date(u.createdAt)}
                          <small>{u.createdBy}</small>
                        </td>
                        <td>
                          <div className="account-actions">
                            <Button size="icon" variant="ghost" title={t('تعديل', 'Edit')} onClick={() => open('user', u)}>
                              <Pencil />
                            </Button>
                            <Button
                              size="icon"
                              variant="ghost"
                              title={u.status === 'active' ? t('إيقاف', 'Deactivate') : t('تفعيل', 'Activate')}
                              onClick={() => toggle(u)}
                            >
                              {u.status === 'active' ? <UserX /> : <UserCheck />}
                            </Button>
                            {!hasAuth && (
                              <Button
                                size="icon"
                                variant="ghost"
                                title={t('إعادة تعيين كلمة المرور', 'Reset Password')}
                                disabled={u.id === current?.id}
                                onClick={() => open('reset', u)}
                              >
                                <KeyRound />
                              </Button>
                            )}
                            <Button
                              size="icon"
                              variant="ghost"
                              title={t('عرض النشاط', 'View Activity')}
                              onClick={() => open('activity', u)}
                            >
                              <History />
                            </Button>
                          </div>
                        </td>
                      </tr>
                    ))
                )}
              </tbody>
            </table>
          </div>
        </section>
      ) : (
        <section className="panel ops-card account-panel">
          <div className="account-request-list">
            {hasAuth ? (
              <p>{t('غير متاح حاليًا', 'Currently unavailable')}</p>
            ) : (
              requests.length === 0 && <p>{t('لا توجد طلبات.', 'No requests.')}</p>
            )}
            {requests
              .slice()
              .reverse()
              .map(r => (
                <article key={r.id} className="account-request" id={`request-${r.id}`}>
                  <div>
                    <h3>
                      {r.name} · {formatPhone(r.phoneE164)}
                    </h3>
                    <p>
                      {date(r.requestedAt)} · {t('حالة الطلب', 'Request Status')}:{' '}
                      {r.status === 'pending'
                        ? t('بانتظار المراجعة', 'Pending')
                        : r.status === 'resolved'
                        ? t('تم الحل', 'Resolved')
                        : t('مرفوض', 'Rejected')}
                    </p>
                    <small>
                      {r.reviewedBy} {r.resolvedAt && date(r.resolvedAt)}
                    </small>
                  </div>
                  {r.status === 'pending' && (
                    <div className="account-actions">
                      <Button onClick={() => open('request', r)}>
                        {t('إعادة تعيين كلمة المرور', 'Reset Password')}
                      </Button>
                      <Button
                        variant="outline"
                        onClick={async () => {
                          if (
                            await confirmAction({
                              message: {
                                ar: 'رفض هذا الطلب دون تغيير كلمة المرور؟',
                                en: 'Reject this request without changing the password?',
                              },
                            })
                          ) {
                            try {
                              await R.resolveReset(r.id, '', '', true);
                            } catch (e) {
                              showToast(errorText(e, lang), 'error');
                            }
                          }
                        }}
                      >
                        {t('رفض', 'Reject')}
                      </Button>
                    </div>
                  )}
                </article>
              ))}
          </div>
        </section>
      )}

      {modal && (
        <div className="account-modal-backdrop">
          <section className="account-modal" role="dialog" aria-modal="true" aria-labelledby="account-dialog-title">
            <div className="account-heading">
              <h2 id="account-dialog-title">
                {modal.kind === 'user'
                  ? t('بيانات المستخدم', 'User Details')
                  : modal.kind === 'activity'
                  ? t('سجل النشاط', 'Activity History')
                  : t('إعادة تعيين كلمة المرور', 'Reset Password')}
              </h2>
              <Button size="icon" variant="ghost" aria-label={t('إغلاق', 'Close')} onClick={() => setModal(null)}>
                <X />
              </Button>
            </div>

            {modal.kind === 'activity' ? (
              hasAuth ? (
                loadingAudit ? (
                  <ListRowsSkeleton count={4} rowHeight={58} />
                ) : remoteAudit.length === 0 ? (
                  <p>{t('لا توجد سجلات نشاط مسجلة لهذا الحساب.', 'No audit activity recorded for this account.')}</p>
                ) : (
                  <ol>
                    {remoteAudit.map((a, idx) => (
                      <li key={a.id || idx}>
                        {a.action || a.event || a.description || 'تحديث'} · {date(a.created_at || a.at)}
                      </li>
                    ))}
                  </ol>
                )
              ) : (
                <ol>
                  {R.listAudit(modal.user.id).map(a => (
                    <li key={a.id}>
                      {a.action} · {date(a.at)}
                    </li>
                  ))}
                </ol>
              )
            ) : (
              <form onSubmit={submit} className="account-form">
                {modal.kind === 'user' && (
                  <>
                    <Field
                      label={
                        <>
                          {t('الاسم الكامل', 'Full Name')}
                          <span className="required-mark">*</span>
                        </>
                      }
                      value={form.name || ''}
                      onChange={e => setForm({ ...form, name: e.target.value })}
                      required
                    />

                    {(!hasAuth || isCreateMode) && (
                      <Field
                        type="email"
                        label={t('البريد الإلكتروني (اختياري)', 'Email (Optional)')}
                        value={form.email || ''}
                        onChange={e => setForm({ ...form, email: e.target.value })}
                      />
                    )}

                    {(!hasAuth || isCreateMode) && (
                      <PhoneField
                        label={
                          <>
                            {t('رقم الهاتف', 'Mobile Number')}
                            <span className="required-mark">*</span>
                          </>
                        }
                        country={countryCode}
                        onCountryChange={setCountryCode}
                        value={form.phoneE164 || form.phone || ''}
                        onChange={e => setForm({ ...form, phoneE164: e.target.value, phone: e.target.value })}
                      />
                    )}

                    <label className="account-field">
                      <span>
                        {t('الدور', 'Role')}
                        {isCreateMode && <span className="required-mark">*</span>}
                      </span>
                      <select
                        value={form.role}
                        disabled={hasAuth && !isCreateMode}
                        onChange={e => setForm({ ...form, role: e.target.value })}
                      >
                        <option value="booking_employee">
                          {t('موظف الاستقبال والحجوزات', 'Reception & Booking Employee')}
                        </option>
                        <option value="admin">{t('مدير النظام', 'Administrator')}</option>
                      </select>
                      {hasAuth && !isCreateMode && <small>{t('تغيير الدور غير متاح من الخادم.', 'Role changes are not available from the server.')}</small>}
                    </label>

                    {(!hasAuth || !isCreateMode) && (
                      <label className="account-field">
                        {t('الحالة', 'Status')}
                        <select value={form.status} disabled={hasAuth && form.verified === false} onChange={e => setForm({ ...form, status: e.target.value })}>
                          <option value="active">{t('نشط', 'Active')}</option>
                          <option value="inactive">{t('موقوف', 'Inactive')}</option>
                        </select>
                        {hasAuth && form.verified === false && <small>{t('الحساب بانتظار تحقق OTP عبر واتساب، ولا يمكن تفعيله يدويًا من هنا. يفعّله الموظف برمز التحقق من شاشة تسجيل الدخول.', 'This account is awaiting WhatsApp OTP verification and cannot be activated manually here. The employee activates it with the code from the sign-in screen.')}</small>}
                      </label>
                    )}

                    {!hasAuth && (
                      <label className="account-check">
                        <input
                          type="checkbox"
                          checked={form.mustChangePassword}
                          onChange={e => setForm({ ...form, mustChangePassword: e.target.checked })}
                        />
                        {t('تغيير كلمة المرور عند أول دخول', 'Require Password Change on First Login')}
                      </label>
                    )}
                  </>
                )}

                {(modal.kind !== 'user' || !form.id || (!hasAuth && !form.createdAt)) && (
                  <>
                    <PasswordFields {...{ password, setPassword, confirm, setConfirm }} />
                    {hasAuth && (
                      <small style={{ color: 'var(--muted)' }}>
                        {t(
                          'مطلوب 12 حرفاً على الأقل تتضمن أحرفاً وأرقاماً.',
                          'At least 12 characters with letters and digits.'
                        )}
                      </small>
                    )}
                  </>
                )}

                {error && <p role="alert">{error}</p>}
                <Button disabled={busy} type="submit">
                  {busy ? t('جاري الحفظ...', 'Saving...') : t('حفظ', 'Save')}
                </Button>
              </form>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
