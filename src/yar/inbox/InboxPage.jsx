import React, { useEffect, useState } from 'react';
import { errorText } from '../i18n/errorText';
import { Button } from '@/components/ui/button';
import { Mail, Search, RefreshCw, X, Phone, Copy, ChevronLeft, ChevronRight, CheckCheck, MessageSquare } from 'lucide-react';
import { useT } from '../i18n/prefs';
import { usePrefs } from '../i18n/prefs';
import { currentAccount } from '../accounts/repository';
import { assertCan } from '../auth/access';
import { inboxApi } from '../services/api/inboxApi';
import { ListRowsSkeleton } from '../components/ui/Skeleton';
import { filterInquiries, INQUIRY_STATUSES, INQUIRY_CATEGORIES } from './service';
import './inbox.css';

export const statusWords = {
  new: ['جديد', 'New'],
  in_progress: ['قيد المتابعة', 'In Progress'],
  waiting_for_customer: ['بانتظار العميل', 'Waiting for Customer'],
  resolved: ['تم الحل', 'Resolved'],
  closed: ['مغلق', 'Closed'],
};

export const categoryWords = {
  general: ['استفسار عام', 'General Inquiry'],
  bookings: ['الحجوزات والطلبات', 'Bookings & Reservations'],
  flights: ['الطيران', 'Flights'],
  hotels: ['الفنادق والخدمات', 'Hotels & Services'],
  refund: ['الإلغاء والاسترداد', 'Cancellation & Refund Inquiry'],
  technical: ['مشكلة تقنية', 'Technical Support'],
  account: ['الحسابات', 'Account Assistance'],
  other: ['أخرى', 'Other'],
};

export default function InboxPage({ onNavigate, externalQuery = '' }) {
  const t = useT();
  const { lang } = usePrefs();
  const user = currentAccount();

  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selected, setSelected] = useState(new URLSearchParams(location.search).get('inquiryId'));
  const [filters, setFilters] = useState({
    query: externalQuery,
    status: 'all',
    category: 'all',
    assignee: 'all',
    read: 'all',
    from: '',
    until: '',
    sort: 'newest',
  });
  const [page, setPage] = useState(1);
  const [note, setNote] = useState('');
  const [replyKind, setReplyKind] = useState('customer'); // 'customer' | 'internal'
  const [followupInput, setFollowupInput] = useState('');
  const [staffOptions, setStaffOptions] = useState([]);
  const [staffOptionsLoaded, setStaffOptionsLoaded] = useState(false);
  const [staffOptionsError, setStaffOptionsError] = useState('');
  const [busy, setBusy] = useState(false);

  const unavailable = t('تعذر معالجة الطلب حالياً. يرجى المحاولة مرة أخرى.', 'Unable to process request. Please try again.');
  const text = (r, key) => (lang === 'en' ? (r[key + 'En'] || r[key] || '') : (r[key] || ''));

  async function load(isActive) {
    const stillActive = () => (typeof isActive === 'function' ? isActive() : true);
    setLoading(true);
    setError('');
    try {
      assertCan('inquiry.view');
      const res = await inboxApi.getInquiries();
      if (!stillActive()) return;
      const rawItems = res?.items || [];
      const next = rawItems.map((r) => {
        const cName = r.full_name || r.customer_name || r.name || r.customer || (r.id ? `عميل #${r.id}` : 'عميل');
        const serverMessages = Array.isArray(r.messages) ? r.messages : (Array.isArray(r.replies) ? r.replies : []);
        const firstMessage = r.message || r.body || serverMessages[0]?.body || serverMessages[0]?.content || '';
        const assignedRaw = r.assigned_to ?? r.assignedTo ?? null;
        return {
          id: r.id,
          reference: r.reference || `INQ-${String(r.id || '').padStart(4, '0')}`,
          fullName: cName,
          fullNameEn: cName,
          subject: r.subject || t('استفسار بدون عنوان', 'Untitled Inquiry'),
          subjectEn: r.subject || 'Untitled Inquiry',
          message: firstMessage,
          messageEn: firstMessage,
          category: r.category || 'general',
          status: r.status || 'new',
          email: r.contact_email || r.customer_email || r.email || '',
          phoneE164: r.customer_phone || r.phone || '',
          readBy: Array.isArray(r.read_by) ? r.read_by : (Array.isArray(r.readBy) ? r.readBy : []),
          // Server read/follow-up state (API 202/203); null = list did not report it.
          read: typeof r.read === 'boolean' ? r.read : (typeof r.is_read === 'boolean' ? r.is_read : null),
          followupAt: r.followup_at || null,
          assignedTo: assignedRaw === null || assignedRaw === '' ? null : String(assignedRaw),
          createdAt: r.created_at || r.createdAt || r.at || new Date().toISOString(),
          updatedAt: r.updated_at || r.updatedAt || r.created_at || r.at || new Date().toISOString(),
          notes: Array.isArray(r.notes)
            ? r.notes
            : serverMessages.map(reply => ({
                id: reply.id || reply.message_id || Math.random(),
                author: reply.author || reply.author_name || (reply.internal ? t('ملاحظة داخلية', 'Internal note') : t('رد', 'Reply')),
                content: reply.content || reply.body || '',
                internal: reply.internal === true,
                at: reply.at || reply.created_at || new Date().toISOString(),
              })),
          activity: Array.isArray(r.activity) ? r.activity : [],
          bookingReference: r.booking_id ? String(r.booking_id) : (r.booking_reference || null),
        };
      });

      if (!stillActive()) return;
      setRows((prev) => next.map((row) => {
        const old = prev.find((item) => String(item.id) === String(row.id));
        return {
          ...row,
          read: row.read ?? old?.read ?? null,
          followupAt: row.followupAt ?? old?.followupAt ?? null,
        };
      }));
      setSelected((curr) => (next.some(item => String(item.id) === String(curr)) ? curr : (next[0]?.id || null)));
    } catch (err) {
      if (!stillActive()) return;
      console.error('Failed to load inquiries:', err);
      setError(errorText(err, lang, unavailable));
    } finally {
      if (stillActive()) setLoading(false);
    }
  }

  useEffect(() => {
    let active = true;
    load(() => active);
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    setFilters((v) => ({ ...v, query: externalQuery }));
  }, [externalQuery]);

  // Assignees come from the server (API 090), never from local storage.
  useEffect(() => {
    let active = true;
    inboxApi.getStaffOptions()
      .then((res) => {
        if (!active) return;
        setStaffOptions(res.items || []);
        setStaffOptionsError('');
      })
      .catch((err) => {
        if (!active) return;
        setStaffOptions([]);
        setStaffOptionsError(errorText(err, lang, t('تعذر جلب قائمة المسؤولين من الخادم.', 'Could not load assignees from the server.')));
      })
      .finally(() => { if (active) setStaffOptionsLoaded(true); });
    return () => { active = false; };
  }, []);

  const users = staffOptions;
  const staffUnavailable = staffOptionsLoaded && users.length === 0;
  const list = filterInquiries(rows, { ...filters, userId: user?.id });
  const detail = rows.find((r) => String(r.id) === String(selected));
  const pages = Math.max(1, Math.ceil(list.length / 15));

  const date = (v) => {
    try {
      return new Intl.DateTimeFormat(lang === 'ar' ? 'ar-IQ' : 'en-GB', {
        dateStyle: 'medium',
        timeStyle: 'short',
        timeZone: 'Asia/Baghdad',
      }).format(new Date(v));
    } catch {
      return String(v || '');
    }
  };

  function filter(k, v) {
    setFilters((f) => ({ ...f, [k]: v }));
    setPage(1);
  }

  async function action(permission, fn) {
    setBusy(true);
    setError('');
    try {
      assertCan(permission);
      await fn();
      await load();
    } catch (err) {
      console.error('Inquiry action failed:', err);
      setError(errorText(err, lang, unavailable));
    } finally {
      setBusy(false);
    }
  }

  function mergeManagement(id, data) {
    if (!data || typeof data !== 'object') return;
    setRows((prev) => prev.map((row) => {
      if (String(row.id) !== String(id)) return row;
      const assignedRaw = data.assigned_to ?? data.assignedTo;
      return {
        ...row,
        read: typeof data.read === 'boolean' ? data.read : row.read,
        followupAt: 'followup_at' in data ? (data.followup_at || null) : row.followupAt,
        assignedTo: assignedRaw === undefined ? row.assignedTo : (assignedRaw === null ? null : String(assignedRaw)),
        message: data.message || row.message,
        notes: Array.isArray(data.messages)
          ? data.messages.map(reply => ({
              id: reply.id || reply.message_id || Math.random(),
              author: reply.author || reply.author_name || (reply.internal ? t('ملاحظة داخلية', 'Internal note') : t('رد', 'Reply')),
              content: reply.content || reply.body || '',
              internal: reply.internal === true,
              at: reply.at || reply.created_at || new Date().toISOString(),
            }))
          : row.notes,
      };
    }));
  }

  // API 203: assignment / read state / follow-up are saved on the server.
  async function updateManagement(id, payload, permission) {
    setBusy(true);
    setError('');
    try {
      assertCan(permission);
      const updated = await inboxApi.updateInquiryManagement(id, payload);
      mergeManagement(id, updated);
      // The PATCH response is authoritative for the fields it returns; apply
      // the requested values too in case a field is omitted from the echo.
      mergeManagement(id, {
        ...payload,
        assigned_to: 'assigned_to' in payload ? payload.assigned_to : undefined,
      });
      return true;
    } catch (err) {
      console.error('Inquiry management update failed:', err);
      setError(errorText(err, lang, unavailable));
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function open(r) {
    setSelected(r.id);
    try {
      // API 202 carries read/assigned/follow-up that the list may omit.
      const detailData = await inboxApi.getInquiry(r.id);
      mergeManagement(r.id, detailData);
      if (detailData?.read !== true) {
        await updateManagement(r.id, { read: true }, 'inquiry.read');
      }
    } catch (err) {
      if (r.read !== true) {
        await updateManagement(r.id, { read: true }, 'inquiry.read');
      } else {
        setError(errorText(err, lang, unavailable));
      }
    }
  }

  // The initially selected inquiry was never clicked: fetch its server
  // read/assigned/follow-up state (API 202) without marking it read.
  useEffect(() => {
    if (!detail || detail.read !== null) return undefined;
    let active = true;
    inboxApi.getInquiry(detail.id)
      .then((detailData) => { if (active) mergeManagement(detail.id, detailData); })
      .catch(() => {});
    return () => { active = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [detail?.id, detail?.read]);

  // Keep the follow-up input in sync with the selected inquiry.
  useEffect(() => {
    if (!detail?.followupAt) {
      setFollowupInput('');
      return;
    }
    const parsed = new Date(detail.followupAt);
    if (Number.isNaN(parsed.getTime())) {
      setFollowupInput('');
      return;
    }
    const pad = (n) => String(n).padStart(2, '0');
    setFollowupInput(
      `${parsed.getFullYear()}-${pad(parsed.getMonth() + 1)}-${pad(parsed.getDate())}T${pad(parsed.getHours())}:${pad(parsed.getMinutes())}`,
    );
  }, [detail?.id, detail?.followupAt]);

  return (
    <section className="inbox-page" data-no-translate>
      <header className="inbox-heading">
        <div>
          <span className="eyebrow">YAR / {t('خدمة العملاء', 'Customer Service')}</span>
          <h1>
            <Mail />
            {t('رسائل العملاء', 'Customer Inbox')}{' '}
            <span style={{ fontSize: '0.62em', fontWeight: 500, color: 'var(--muted)' }}>
              ({rows.length})
            </span>
          </h1>
        </div>
        <Button variant="outline" aria-label={t('تحديث', 'Refresh')} onClick={() => load()} disabled={loading}>
          <RefreshCw className={loading ? 'animate-spin' : ''} />
          {loading ? t('جاري التحميل...', 'Loading...') : t('تحديث', 'Refresh')}
        </Button>
      </header>

      {error && (
        <p role="status" className="inbox-notice" style={{ color: 'var(--c-ef4444, #ef4444)' }}>
          {error}
        </p>
      )}

      <div className="inbox-source-label">
        <Mail size={15} />
        <span>{t('• بيانات حية ومباشرة من الخادم', '• Live server data')}</span>
      </div>

      {staffUnavailable && (
        <p role="status" className="inbox-notice">
          {staffOptionsError || t('لا توجد قائمة مسؤولين متاحة من الخادم حاليًا، لذلك إسناد الرسائل معطّل حتى تتوفر القائمة.', 'No assignee list is available from the server, so assignment is disabled until it loads.')}
        </p>
      )}

      <div className={`inbox-workspace ${detail ? 'has-detail' : ''}`}>
        <nav className="inbox-folders" aria-label={t('مجلدات الرسائل', 'Inquiry Folders')}>
          {['all', ...INQUIRY_STATUSES].map((s) => (
            <Button
              key={s}
              variant={filters.status === s ? 'default' : 'ghost'}
              onClick={() => filter('status', s)}
            >
              <Mail size={16} />
              {s === 'all' ? t('جميع الرسائل', 'All Inquiries') : t(...statusWords[s])}
              <span>{rows.filter((r) => s === 'all' || r.status === s).length}</span>
            </Button>
          ))}
        </nav>

        <div className="inbox-center">
          <div className="inbox-filters">
            <label className="inbox-search">
              <Search />
              <input
                type="search"
                aria-label={t('بحث الرسائل', 'Search Inquiries')}
                placeholder={t('ابحث بالعميل أو الهاتف أو المرجع', 'Search customer, phone or reference')}
                value={filters.query}
                onChange={(e) => filter('query', e.target.value)}
              />
            </label>

            <select
              aria-label={t('نوع الاستفسار', 'Inquiry Type')}
              value={filters.category}
              onChange={(e) => filter('category', e.target.value)}
            >
              <option value="all">{t('كل الأنواع', 'All Categories')}</option>
              {INQUIRY_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {t(...categoryWords[c])}
                </option>
              ))}
            </select>

            <select
              aria-label={t('المسؤول', 'Assignee')}
              value={filters.assignee}
              onChange={(e) => filter('assignee', e.target.value)}
            >
              <option value="all">{t('كل الموظفين', 'All Staff')}</option>
              <option value="unassigned">{t('غير مسندة', 'Unassigned')}</option>
              {users.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name}
                </option>
              ))}
            </select>

            <select
              aria-label={t('القراءة', 'Read State')}
              value={filters.read}
              onChange={(e) => filter('read', e.target.value)}
            >
              {[
                ['all', 'الكل', 'All'],
                ['read', 'مقروءة', 'Read'],
                ['unread', 'غير مقروءة', 'Unread'],
              ].map(([k, a, b]) => (
                <option key={k} value={k}>
                  {t(a, b)}
                </option>
              ))}
            </select>

            <select
              aria-label={t('الترتيب', 'Sort')}
              value={filters.sort}
              onChange={(e) => filter('sort', e.target.value)}
            >
              {[
                ['newest', 'الأحدث أولًا', 'Newest First'],
                ['oldest', 'الأقدم أولًا', 'Oldest First'],
                ['updated', 'آخر تحديث', 'Recently Updated'],
              ].map(([k, a, b]) => (
                <option key={k} value={k}>
                  {t(a, b)}
                </option>
              ))}
            </select>

            <label>
              {t('من', 'From')}
              <input type="date" value={filters.from} onChange={(e) => filter('from', e.target.value)} />
            </label>
            <label>
              {t('إلى', 'Until')}
              <input type="date" value={filters.until} onChange={(e) => filter('until', e.target.value)} />
            </label>
          </div>

          <div className="inbox-list">
            {loading ? (
              <ListRowsSkeleton count={6} rowHeight={68} />
            ) : list.length === 0 ? (
              <div className="inbox-empty">
                <Mail size={42} />
                <h2>{t('لا توجد رسائل متاحة', 'No Inquiries Available')}</h2>
                <p>
                  {filters.query || filters.status !== 'all' || filters.category !== 'all'
                    ? t('لا توجد نتائج مطابقة لمعايير البحث.', 'No matching inquiries for current filters.')
                    : t('لم يتم استقبال أي رسائل دعم أو استفسارات من العملاء حتى الآن.', 'No customer support inquiries received yet.')}
                </p>
              </div>
            ) : (
              list.slice((page - 1) * 15, page * 15).map((r) => (
                <Button
                  key={r.id}
                  variant="ghost"
                  className={`inquiry-row ${r.read === false ? 'unread' : ''} ${
                    String(selected) === String(r.id) ? 'selected' : ''
                  }`}
                  onClick={() => open(r)}
                >
                  <div className="inquiry-row-heading">
                    <span className="inquiry-avatar">{text(r, 'fullName').slice(0, 1) || 'ع'}</span>
                    <strong>{text(r, 'fullName')}</strong>
                    <span className={`inquiry-status status-${r.status}`}>
                      {statusWords[r.status] ? t(...statusWords[r.status]) : r.status}
                    </span>
                  </div>
                  <span className="inquiry-subject">{text(r, 'subject')}</span>
                  <small>{text(r, 'message')}</small>
                  <div className="inquiry-row-meta">
                    <span>{r.reference}</span>
                    <time>{date(r.createdAt)}</time>
                  </div>
                </Button>
              ))
            )}
          </div>

          <footer className="inbox-pagination">
            <span>
              {list.length} · {page}/{pages}
            </span>
            <Button
              size="icon"
              variant="ghost"
              aria-label={t('السابق', 'Previous')}
              disabled={page === 1}
              onClick={() => setPage((p) => p - 1)}
            >
              <ChevronLeft />
            </Button>
            <Button
              size="icon"
              variant="ghost"
              aria-label={t('التالي', 'Next')}
              disabled={page >= pages}
              onClick={() => setPage((p) => p + 1)}
            >
              <ChevronRight />
            </Button>
          </footer>
        </div>

        {detail ? (
          <aside className="inbox-detail">
            <header>
              <h2>{text(detail, 'subject')}</h2>
              <Button variant="ghost" size="icon" aria-label={t('إغلاق', 'Close')} onClick={() => setSelected(null)}>
                <X />
              </Button>
            </header>

            <strong>{text(detail, 'fullName')}</strong>
            {detail.phoneE164 && (
              <a href={`tel:${detail.phoneE164}`}>
                <Phone size={16} />
                <bdi>{detail.phoneE164}</bdi>
              </a>
            )}
            {detail.email && <p>{detail.email}</p>}
            <p>
              {detail.reference} · {date(detail.createdAt)}
            </p>
            <p>{categoryWords[detail.category] ? t(...categoryWords[detail.category]) : detail.category}</p>
            <p className="inquiry-message">{text(detail, 'message')}</p>

            <div className="inbox-detail-actions">
              <Button
                variant="outline"
                size="sm"
                disabled={busy}
                onClick={() => updateManagement(detail.id, { read: detail.read !== true }, 'inquiry.read')}
              >
                <CheckCheck />
                {detail.read === true
                  ? t('تعليم كغير مقروءة على الخادم', 'Mark Unread on Server')
                  : t('تعليم كمقروءة على الخادم', 'Mark Read on Server')}
              </Button>

              {detail.phoneE164 && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(detail.phoneE164);
                    } catch {
                      setError(t('تعذر النسخ.', 'Copy failed.'));
                    }
                  }}
                >
                  <Copy />
                  {t('نسخ الهاتف', 'Copy Phone')}
                </Button>
              )}

              <Button
                variant="outline"
                size="sm"
                onClick={() =>
                  navigator.clipboard.writeText(detail.reference).catch(() => setError(t('تعذر النسخ.', 'Copy failed.')))
                }
              >
                <Copy />
                {t('نسخ المرجع', 'Copy Reference')}
              </Button>

              {detail.bookingReference && (
                <Button
                  variant="link"
                  onClick={() => onNavigate('bookings', null, { bookingId: detail.bookingReference })}
                >
                  {t('فتح الحجز', 'Open Booking')}
                </Button>
              )}
            </div>

            {/* API 123: Update inquiry status */}
            <label>
              {t('الحالة', 'Status')}
              <select
                disabled={busy}
                value={detail.status}
                onChange={(e) =>
                  action('inquiry.status', async () => {
                    await inboxApi.updateInquiryStatus(detail.id, e.target.value);
                  })
                }
              >
                {INQUIRY_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {t(...statusWords[s])}
                  </option>
                ))}
              </select>
            </label>

            <label>
              {t('المسؤول', 'Assignee')}
              <select
                disabled={busy || staffUnavailable}
                value={detail.assignedTo || ''}
                onChange={(e) => {
                  const val = e.target.value;
                  updateManagement(
                    detail.id,
                    { assigned_to: val ? Number(val) : null },
                    'inquiry.assign',
                  );
                }}
              >
                <option value="">{t('غير مسندة', 'Unassigned')}</option>
                {detail.assignedTo && !users.some((u) => String(u.id) === String(detail.assignedTo)) && (
                  <option value={detail.assignedTo}>
                    {t(`مسؤول حالي #${detail.assignedTo} (غير موجود في قائمة الخادم)`, `Current assignee #${detail.assignedTo} (not in server list)`)}
                  </option>
                )}
                {users.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.name}
                  </option>
                ))}
              </select>
            </label>
            {staffUnavailable && (
              <p className="inbox-notice" role="status">
                {t('الإسناد معطّل: قائمة المسؤولين من الخادم غير متاحة حاليًا.', 'Assignment is disabled: the server assignee list is unavailable.')}
              </p>
            )}

            <label>
              {t('موعد المتابعة', 'Follow-up Time')}
              <input
                type="datetime-local"
                value={followupInput}
                disabled={busy}
                onChange={(e) => setFollowupInput(e.target.value)}
              />
            </label>
            <p className="inbox-notice" role="status">
              {detail.followupAt
                ? t(`المتابعة المحفوظة على الخادم: ${date(detail.followupAt)}`, `Follow-up saved on server: ${date(detail.followupAt)}`)
                : t('لا يوجد موعد متابعة محفوظ على الخادم لهذه الرسالة.', 'No follow-up time is saved on the server for this inquiry.')}
            </p>
            <div className="inbox-detail-actions">
              <Button
                variant="outline"
                size="sm"
                disabled={busy || !followupInput}
                onClick={() => {
                  const parsed = new Date(followupInput);
                  if (Number.isNaN(parsed.getTime())) {
                    setError(t('اختر موعد متابعة صحيحًا.', 'Choose a valid follow-up time.'));
                    return;
                  }
                  updateManagement(detail.id, { followup_at: parsed.toISOString() }, 'inquiry.followup');
                }}
              >
                {t('حفظ المتابعة على الخادم', 'Save Follow-up on Server')}
              </Button>
              <Button
                variant="outline"
                size="sm"
                disabled={busy || !detail.followupAt}
                onClick={() => updateManagement(detail.id, { followup_at: null }, 'inquiry.followup')}
              >
                {t('إلغاء المتابعة', 'Clear Follow-up')}
              </Button>
            </div>

            {/* API 122: customer reply (internal=false) or internal note (internal=true) */}
            <h3>{t('الردود والملاحظات الداخلية', 'Replies & Internal Notes')}</h3>
            {Array.isArray(detail.notes) && detail.notes.length > 0 ? (
              detail.notes.map((n) => (
                <article key={n.id || Math.random()}>
                  <strong>{n.author}</strong>
                  <span>{n.internal
                    ? t('ملاحظة داخلية — لا يراها العميل', 'Internal note — not visible to the customer')
                    : t('رد للعميل', 'Customer reply')}</span>
                  <time>{date(n.at)}</time>
                  <p>{n.content}</p>
                </article>
              ))
            ) : (
              <p style={{ color: 'var(--public-muted)', fontSize: 12 }}>
                {t('لا توجد ملاحظات داخلية مضافة لهذه الرسالة بعد.', 'No internal notes added to this inquiry yet.')}
              </p>
            )}

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!note.trim()) return;
                action('inquiry.note', async () => {
                  await inboxApi.replyToInquiry(detail.id, {
                    body: note.trim(),
                    internal: replyKind === 'internal',
                  });
                  setNote('');
                });
              }}
            >
              <fieldset disabled={busy}>
                <legend>{t('نوع الرسالة', 'Message Type')}</legend>
                <label>
                  <input
                    type="radio"
                    name="inbox-reply-kind"
                    value="customer"
                    checked={replyKind === 'customer'}
                    onChange={() => setReplyKind('customer')}
                  />
                  {t('رد للعميل — يصل إلى العميل', 'Reply to Customer — sent to the customer')}
                </label>
                <label>
                  <input
                    type="radio"
                    name="inbox-reply-kind"
                    value="internal"
                    checked={replyKind === 'internal'}
                    onChange={() => setReplyKind('internal')}
                  />
                  {t('ملاحظة داخلية — للفريق فقط ولا يراها العميل', 'Internal Note — team only, not visible to the customer')}
                </label>
              </fieldset>
              <textarea
                aria-label={replyKind === 'internal' ? t('ملاحظة داخلية', 'Internal Note') : t('رد للعميل', 'Reply to Customer')}
                maxLength={4000}
                required
                placeholder={replyKind === 'internal'
                  ? t('اكتب ملاحظة داخلية للفريق فقط...', 'Write an internal note for the team only...')
                  : t('اكتب الرد الذي سيصل إلى العميل...', 'Write the reply that will be sent to the customer...')}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                disabled={busy}
              />
              <Button disabled={busy || !note.trim()} type="submit">
                <MessageSquare />
                {busy
                  ? t('جاري الإرسال...', 'Sending...')
                  : replyKind === 'internal'
                    ? t('حفظ الملاحظة الداخلية', 'Save Internal Note')
                    : t('إرسال الرد للعميل', 'Send Reply to Customer')}
              </Button>
            </form>

            {detail.activity && detail.activity.length > 0 && (
              <>
                <h3>{t('سجل المتابعة', 'Activity History')}</h3>
                <ol>
                  {detail.activity.map((a) => (
                    <li key={a.id}>
                      {a.actor} · {a.action} · {date(a.at)}
                    </li>
                  ))}
                </ol>
              </>
            )}
          </aside>
        ) : (
          <aside className="inbox-detail inbox-detail-empty">
            <Mail />
            <p>{t('تفاصيل الاستفسار', 'Inquiry Details')}</p>
          </aside>
        )}
      </div>
    </section>
  );
}
