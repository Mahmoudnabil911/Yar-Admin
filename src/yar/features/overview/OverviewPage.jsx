import { uiLocale, usePrefs } from '../../i18n/prefs';
import { errorText } from '../../i18n/errorText';
import OverviewWidget from '../../inbox/OverviewWidget';
import React, { useState, useMemo, useEffect, useRef, useCallback } from 'react';
import { Icon } from '../../components/ui/Icon';
import { Skeleton, TableSkeleton, ListRowsSkeleton } from '../../components/ui/Skeleton';
import { useToast } from '../../components/ui/Toast';
import { operationsModel as M } from '../../services/models';
import { can } from '../../auth/access';
import { useSession } from '../../auth/useSession';
import { isAuthenticated } from '../../services/api/authApi';
import { bookingsApi } from '../../services/api/bookingsApi';
import { suppliersApi } from '../../services/api/suppliersApi';
import { flightsApi } from '../../services/api/flightsApi';
import { reportsApi } from '../../services/api/reportsApi';

export function OverviewPage({ onNavigate, onOpenBooking, searchQuery = '' }) {
  const session = useSession();
  const toast = useToast();
  const { lang } = usePrefs();
  const hasAuth = isAuthenticated();
  const isAdmin = can('overview.management_kpis');
  const canManageCatalog = can('catalog.manage');
  const [period, setPeriod] = useState('all');
  const [service, setService] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [paymentFilter, setPaymentFilter] = useState('all');
  const [chartMode, setChartMode] = useState('bookings'); // 'bookings' or 'revenue'
  const [page, setPage] = useState(1);
  const pageSize = 6;

  const [showPeriodMenu, setShowPeriodMenu] = useState(false);
  const [showAddMenu, setShowAddMenu] = useState(false);
  const [showFilterPanel, setShowFilterPanel] = useState(false);

  const periodBtnRef = useRef(null);
  const addBtnRef = useRef(null);

  // Subscribe to storage updates
  const [bookings, setBookings] = useState([]);
  const [bookingsLoading, setBookingsLoading] = useState(true);
  const [lastUpdatedAt, setLastUpdatedAt] = useState(() => new Date());
  const [providers, setProviders] = useState([]);
  const [providersLoading, setProvidersLoading] = useState(hasAuth);
  const [flightStatus, setFlightStatus] = useState(null);
  const [serverSummary, setServerSummary] = useState(null);
  const [serverSummaryError, setServerSummaryError] = useState('');
  const [providersStatus, setProvidersStatus] = useState(null);
  const [bookingsError, setBookingsError] = useState('');
  const [togglingProviderId, setTogglingProviderId] = useState(null);

  const loadBookings = useCallback(async (force = false) => {
    setBookingsLoading(true);
    setBookingsError('');
    try {
      const result = await bookingsApi.listBookings({ limit: 100 }, force);
      setBookings((result.items || []).map(bookingsApi.mapRecordToRow));
      setLastUpdatedAt(new Date());
    } catch (err) {
      setBookings([]);
      setBookingsError(errorText(err, lang, 'غير متاح حاليًا'));
    } finally {
      setBookingsLoading(false);
    }
  }, [lang]);

  // API 114 server summary + API 117 providers readiness. The 114 schema
  // documents data as a bare object, so scalars are rendered as returned.
  const loadServerSummary = useCallback(async (force = false) => {
    if (!isAuthenticated()) return;
    try {
      const [summary, status] = await Promise.all([
        reportsApi.getDashboardSummary(force),
        suppliersApi.getProvidersStatus().catch(() => null),
      ]);
      setServerSummary(summary);
      setServerSummaryError('');
      if (status) setProvidersStatus(status);
    } catch (err) {
      setServerSummary(null);
      setServerSummaryError(errorText(err, lang, 'غير متاح حاليًا'));
    }
  }, [lang]);

  const loadProviders = useCallback(async () => {
    if (!hasAuth) {
      setProviders([]);
      setProvidersLoading(false);
      return;
    }
    setProvidersLoading(true);
    try {
      const [supRes, statusRes] = await Promise.all([
        suppliersApi.listAdminSuppliers().catch(() => suppliersApi.getSuppliers()),
        flightsApi.getFlightStatus().catch(() => null),
      ]);
      const items = Array.isArray(supRes?.items) ? supRes.items : [];
      setProviders(items);
      if (statusRes) setFlightStatus(statusRes);
    } catch {
      setProviders([]);
    } finally {
      setProvidersLoading(false);
    }
  }, [hasAuth]);

  const handleRefreshOverview = useCallback(() => {
    loadBookings(true);
    loadServerSummary(true);
    if (hasAuth) loadProviders();
  }, [loadBookings, loadServerSummary, loadProviders, hasAuth]);

  useEffect(() => {
    loadBookings();
    const handleLoaded = (event) => {
      if (Array.isArray(event.detail)) {
        setBookings(event.detail);
      }
    };
    window.addEventListener('yar:bookings-updated', loadBookings);
    window.addEventListener('yar:bookings-loaded', handleLoaded);
    return () => {
      window.removeEventListener('yar:bookings-updated', loadBookings);
      window.removeEventListener('yar:bookings-loaded', handleLoaded);
    };
  }, [loadBookings]);

  useEffect(() => {
    loadProviders();
    loadServerSummary();
  }, [loadProviders, loadServerSummary]);

  // Close menus on click outside
  useEffect(() => {
    function handleClickOutside(e) {
      if (periodBtnRef.current && !periodBtnRef.current.contains(e.target)) {
        setShowPeriodMenu(false);
      }
      if (addBtnRef.current && !addBtnRef.current.contains(e.target)) {
        setShowAddMenu(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const todayStr = useMemo(() => M.today(), []);
  const todayBaghdadFormatted = useMemo(() => {
    try {
      return new Intl.DateTimeFormat(uiLocale(), {
        timeZone: 'Asia/Baghdad',
        dateStyle: 'full',
      }).format(new Date());
    } catch {
      return 'الخميس، 5 تشرين الثاني 2026';
    }
  }, []);

  const numFormat = useMemo(() => new Intl.NumberFormat('en-US'), []);
  const num = (val) => numFormat.format(Number(val) || 0);

  // Flight suppliers
  const flightSuppliers = useMemo(() => {
    if (hasAuth) {
      return providers
        .filter((p) => p.service_type === 'flight' && p.active !== false)
        .map((p) => {
          const channelLabel =
            { ndc: 'NDC', gds: 'GDS', direct: 'API', manual: 'يدوي' }[p.channel] ||
            (p.integration === 'manual' ? 'يدوي' : 'API');
          const enabled = p.operating_enabled !== false;
          const isPartoReady =
            flightStatus?.flights_configured &&
            String(p.code || p.name || '').toLowerCase().includes('parto');
          let conn = 'offline';
          if (!enabled) conn = 'paused';
          else if (p.connection_state && p.connection_state !== 'unconfigured') conn = p.connection_state;
          else if (isPartoReady) conn = 'online';
          return {
            id: p.id,
            name: p.name || `مورّد #${p.id}`,
            source: channelLabel,
            connection: conn,
            operatingEnabled: enabled,
            isServer: true,
          };
        });
    }
    return [];
  }, [providers, hasAuth, flightStatus]);

  // Filtering for metrics & table
  const filteredBookings = useMemo(() => {
    return bookings.filter((b) => {
      // Period filter
      if (period === 'today' && b.date && b.date !== todayStr) return false;
      if (period === 'yesterday' && b.date && b.date !== M.shiftDate(todayStr, -1)) return false;
      if ((period === 'week' || period === 'last7') && b.date && b.date < M.shiftDate(todayStr, -6))
        return false;
      if (period === 'last30' && b.date && b.date < M.shiftDate(todayStr, -29)) return false;
      // Service filter
      if (service !== 'all' && b.service !== service) return false;
      // Status filter
      if (statusFilter !== 'all' && b.status !== statusFilter) return false;
      // Payment filter
      if (paymentFilter !== 'all') {
        const pStatus = Number(b.due_iqd || 0) <= 0 && Number(b.total_iqd) > 0 ? 'paid' : 'pending';
        if (pStatus !== paymentFilter) return false;
      }
      // Search query
      if (searchQuery) {
        const q = searchQuery.toLowerCase().replace(/[أإآ]/g, 'ا');
        const text = [b.id, b.customer, b.route, b.detail, b.assigned, b.provider]
          .join(' ')
          .toLowerCase()
          .replace(/[أإآ]/g, 'ا');
        if (!text.includes(q)) return false;
      }
      return true;
    });
  }, [bookings, period, service, statusFilter, paymentFilter, searchQuery, todayStr]);

  // Metric totals
  const metrics = useMemo(() => {
    const activePeriodBookings = bookings.filter((b) => {
      if (period === 'all') return true;
      if (period === 'today') return !b.date || b.date === todayStr;
      if (period === 'yesterday') return b.date === M.shiftDate(todayStr, -1);
      if (period === 'week' || period === 'last7')
        return !b.date || b.date >= M.shiftDate(todayStr, -6);
      if (period === 'last30') return !b.date || b.date >= M.shiftDate(todayStr, -29);
      return true;
    });
    const nonCancelled = activePeriodBookings.filter((b) => b.status !== 'cancelled');

    const totalCount = activePeriodBookings.length;
    const awaitingCount = activePeriodBookings.filter((b) => b.status === 'awaiting').length;

    // Financial revenue in IQD
    const iqdRows = nonCancelled.filter((b) => b.currency === 'IQD' || !b.currency);
    const paidIqd = iqdRows.reduce((sum, b) => {
      return sum + Number(b.collected_iqd || 0);
    }, 0);

    const pendingRows = iqdRows.filter((b) => {
      return Number(b.due_iqd || 0) > 0;
    });
    const pendingAmount = pendingRows.reduce((sum, b) => sum + Number(b.due_iqd || 0), 0);

    return {
      totalCount,
      awaitingCount,
      revenue: paidIqd,
      pendingCount: pendingRows.length,
      pendingAmount,
    };
  }, [bookings, period, todayStr]);

  // Table pagination
  const totalPages = Math.max(1, Math.ceil(filteredBookings.length / pageSize));
  const currentPageSafe = Math.min(page, totalPages);
  const startIdx = (currentPageSafe - 1) * pageSize;
  const pageRows = filteredBookings.slice(startIdx, startIdx + pageSize);

  // Weekly chart data
  const chartData = useMemo(() => {
    const days = Array.from({ length: 7 }, (_, index) => {
      const date = new Date();
      date.setDate(date.getDate() - (6 - index));
      const key = new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Asia/Baghdad',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
      }).format(date);
      const rows = bookings.filter((booking) => booking.date === key);
      return {
        date: key,
        label: new Intl.DateTimeFormat(uiLocale(), {
          timeZone: 'Asia/Baghdad',
          weekday: 'short',
        }).format(date),
        bookings: rows.length,
        revenue: rows.reduce((sum, booking) => sum + Number(booking.collected_iqd || 0), 0),
      };
    });
    return days;
  }, [bookings]);

  const chartMax = useMemo(() => {
    const key = chartMode === 'bookings' ? 'bookings' : 'revenue';
    return Math.max(...chartData.map((d) => d[key] || 0), 1);
  }, [chartData, chartMode]);

  const chartTotal = useMemo(() => {
    const key = chartMode === 'bookings' ? 'bookings' : 'revenue';
    return chartData.reduce((sum, d) => sum + (d[key] || 0), 0);
  }, [chartData, chartMode]);

  // Export CSV
  const handleExport = () => {
    const rows = [
      ['رقم الحجز', 'العميل', 'الخدمة', 'المسار', 'المبلغ', 'العملة', 'الدفع', 'الحالة', 'التاريخ'],
      ...filteredBookings.map((b) => [
        b.id,
        b.customer,
        M.services[b.service] || b.service,
        b.route,
        b.amount,
        b.currency || 'IQD',
        Number(b.due_iqd || 0) <= 0 && Number(b.total_iqd) > 0 ? 'مدفوع' : 'غير مدفوع',
        M.statuses[b.status] || b.status,
        b.date,
      ]),
    ];
    const csvContent = M.csv(rows);
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `YAR-overview-bookings-${todayStr}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handleToggleProvider = async (id, currentEnabled) => {
    if (togglingProviderId === id) return;
    if (hasAuth) {
      setTogglingProviderId(id);
      try {
        await suppliersApi.updateSupplier(id, { operating_enabled: !currentEnabled });
        setProviders((prev) =>
          prev.map((p) => (p.id === id ? { ...p, operating_enabled: !currentEnabled } : p))
        );
        toast(!currentEnabled ? { ar: 'تم تفعيل المزوّد بنجاح.', en: 'Provider enabled successfully.' } : { ar: 'تم إيقاف المزوّد مؤقتاً.', en: 'Provider paused.' });
      } catch (err) {
        toast(errorText(err, lang, 'تعذر تحديث حالة المزوّد.'));
      } finally {
        setTogglingProviderId(null);
      }
      return;
    }
    toast({ ar: 'غير متاح حاليًا', en: 'Currently unavailable' });
  };

  const resetFilters = () => {
    setPeriod('all');
    setStatusFilter('all');
    setPaymentFilter('all');
    setService('all');
    setPage(1);
  };

  const hasActiveFilters = statusFilter !== 'all' || paymentFilter !== 'all';

  return (
    <div id="overview-view">
      <OverviewWidget onNavigate={onNavigate} />
      <div className="page-heading">
        <div>
          <div className="eyebrow">{todayBaghdadFormatted}</div>
          <h1>
            <span>صباح الخير،</span> <span data-no-translate>{session?.name}</span>{' '}
            <span className="greeting-mark">✦</span>
          </h1>
          <p>كل ما تحتاجه لإدارة رحلات اليوم، في مكان واحد.</p>
        </div>
        <div className="heading-actions">
          <button
            type="button"
            className="button secondary"
            onClick={handleRefreshOverview}
            disabled={bookingsLoading || providersLoading}
            title="تحديث البيانات من السيرفر"
          >
            <i data-icon="refresh" className={bookingsLoading || providersLoading ? 'animate-spin' : undefined}>
              <Icon name="refresh" />
            </i>
            {bookingsLoading || providersLoading ? 'جاري التحميل...' : 'تحديث'}
          </button>
          <div className="pop-anchor" style={{ position: 'relative' }} ref={periodBtnRef}>
            <button
              type="button"
              className="button secondary period-button"
              id="period-button"
              aria-expanded={showPeriodMenu}
              onClick={() => setShowPeriodMenu((s) => !s)}
            >
              <i data-icon="calendar">
                <Icon name="calendar" />
              </i>
              <span id="period-label">
                {period === 'today'
                  ? 'اليوم'
                  : period === 'week' || period === 'last7'
                    ? 'آخر 7 أيام'
                    : 'جميع الأوقات'}
              </span>
              <i data-icon="chevronDown">
                <Icon name="chevronDown" />
              </i>
            </button>
            {showPeriodMenu && (
              <div className="popover date-popover" id="period-menu" style={{ display: 'block' }}>
                <button
                  type="button"
                  data-period="all"
                  className={period === 'all' ? 'selected' : ''}
                  onClick={() => {
                    setPeriod('all');
                    setPage(1);
                    setShowPeriodMenu(false);
                  }}
                >
                  جميع الأوقات<span>كل الحجوزات المسجلة</span>
                </button>
                <button
                  type="button"
                  data-period="today"
                  className={period === 'today' ? 'selected' : ''}
                  onClick={() => {
                    setPeriod('today');
                    setPage(1);
                    setShowPeriodMenu(false);
                  }}
                >
                  اليوم<span>{todayStr}</span>
                </button>
                <button
                  type="button"
                  data-period="week"
                  className={period === 'week' || period === 'last7' ? 'selected' : ''}
                  onClick={() => {
                    setPeriod('week');
                    setPage(1);
                    setShowPeriodMenu(false);
                  }}
                >
                  آخر 7 أيام<span>حسب تاريخ إنشاء الطلب</span>
                </button>
              </div>
            )}
          </div>

          {canManageCatalog && (
            <div className="pop-anchor" style={{ position: 'relative' }} ref={addBtnRef}>
              <button
                type="button"
                className="button primary"
                id="add-button"
                aria-expanded={showAddMenu}
                onClick={() => setShowAddMenu((s) => !s)}
              >
                <i data-icon="plus">
                  <Icon name="plus" />
                </i>
                إضافة بيانات
              </button>
              {showAddMenu && (
                <div className="popover add-popover" id="add-menu" style={{ display: 'block' }}>
                  <div className="popover-title">ماذا تريد أن تضيف؟</div>
                  <button
                    type="button"
                    onClick={() => {
                      setShowAddMenu(false);
                      onNavigate('hotels', 'new');
                    }}
                  >
                    <i data-icon="hotel">
                      <Icon name="hotel" />
                    </i>
                    فندق جديد
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowAddMenu(false);
                      onNavigate('packages', 'new');
                    }}
                  >
                    <i data-icon="bag">
                      <Icon name="bag" />
                    </i>
                    باقة سياحية
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowAddMenu(false);
                      onNavigate('cars', 'new');
                    }}
                  >
                    <i data-icon="car">
                      <Icon name="car" />
                    </i>
                    سيارة أو خدمة نقل
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowAddMenu(false);
                      onNavigate('tours', 'new');
                    }}
                  >
                    <i data-icon="map">
                      <Icon name="map" />
                    </i>
                    جولة سياحية
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowAddMenu(false);
                      onNavigate('providers', 'new');
                    }}
                  >
                    <i data-icon="swap">
                      <Icon name="swap" />
                    </i>
                    مزوّد خدمة
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {metrics.awaitingCount > 0 && (
        <section className="attention-bar" aria-label="طلبات تحتاج متابعة">
          <div className="attention-symbol">
            <i data-icon="clock">
              <Icon name="clock" />
            </i>
          </div>
          <div>
            <strong>
              <span id="attention-count">{metrics.awaitingCount}</span> حجوزات بانتظار التأكيد
            </strong>
            <span>راجع الطلبات وأكمل الإجراءات مع فريقك.</span>
          </div>
          <button
            type="button"
            className="text-action"
            id="review-pending"
            onClick={() => {
              setStatusFilter('awaiting');
              setPage(1);
            }}
          >
            متابعة الطلبات
            <i data-icon="back">
              <Icon name="back" />
            </i>
          </button>
        </section>
      )}

      <section className="metrics" aria-label="ملخص العمل">
        <button type="button" className="metric" data-metric="bookings" onClick={resetFilters}>
          <div className="metric-top">
            <span>إجمالي الحجوزات</span>
            <span className="metric-icon">
              <i data-icon="ticket">
                <Icon name="ticket" />
              </i>
            </span>
          </div>
          <div className="metric-value" id="metric-bookings">
            {bookingsLoading && bookings.length === 0 ? <Skeleton width={52} height={26} /> : metrics.totalCount}
          </div>
          <div className="metric-foot">
            <span className="tiny-dot green"></span>
            <span id="metric-bookings-note">جميع الخدمات</span>
            <svg className="spark" viewBox="0 0 84 22" aria-hidden="true">
              <path d="M1 20 L14 15 L24 17 L36 8 L47 11 L58 5 L69 8 L83 1" />
            </svg>
          </div>
        </button>

        <button
          type="button"
          className="metric"
          data-metric="paid"
          onClick={() => {
            setPaymentFilter('paid');
            setPage(1);
          }}
        >
          <div className="metric-top">
            <span>المبالغ المحصّلة</span>
            <span className="metric-icon">
              <i data-icon="wallet">
                <Icon name="wallet" />
              </i>
            </span>
          </div>
          <div className="metric-value money">
            <bdi id="metric-revenue">{num(metrics.revenue)}</bdi>
            <small>د.ع</small>
          </div>
          <div className="metric-foot">
            <span className="tiny-dot green"></span>
            <span>صافي التحصيل · العملات منفصلة</span>
          </div>
        </button>

        <button
          type="button"
          className="metric"
          data-metric="awaiting"
          onClick={() => {
            setStatusFilter('awaiting');
            setPage(1);
          }}
        >
          <div className="metric-top">
            <span>بانتظار التأكيد</span>
            <span className="metric-icon amber">
              <i data-icon="clock">
                <Icon name="clock" />
              </i>
            </span>
          </div>
          <div className="metric-value" id="metric-awaiting">
            {metrics.awaitingCount}
          </div>
          <div className="metric-foot">
            <span className="tiny-dot amber"></span>
            <span>تحتاج متابعة الفريق</span>
          </div>
        </button>

        <button
          type="button"
          className="metric"
          data-metric="pending"
          onClick={() => {
            setPaymentFilter('pending');
            setPage(1);
          }}
        >
          <div className="metric-top">
            <span>بانتظار الدفع</span>
            <span className="metric-icon">
              <i data-icon="receipt">
                <Icon name="receipt" />
              </i>
            </span>
          </div>
          <div className="metric-value" id="metric-pending">
            {metrics.pendingCount}
          </div>
          <div className="metric-foot">
            <span>إجمالي</span>
            <bdi id="metric-pending-amount">{num(metrics.pendingAmount)} د.ع</bdi>
          </div>
        </button>
      </section>

      {bookingsError && (
        <div className="ops-form-error" role="alert" style={{ marginBottom: 16 }}>
          {bookingsError}{' '}
          <button type="button" className="quiet-button" onClick={() => loadBookings(true)}>
            إعادة المحاولة
          </button>
        </div>
      )}

      <section className="panel mgmt-kpis" aria-label="مؤشرات الأداء">
        <div className="panel-heading compact">
          <div>
            <h2>مؤشرات الأداء</h2>
            <p>نظرة سريعة على الحجوزات والمبيعات وحالة الخدمات.</p>
          </div>
        </div>
        {serverSummaryError ? (
          <p className="ops-note" role="alert">{serverSummaryError}</p>
        ) : serverSummary && Object.keys(serverSummary).length > 0 ? (
          <div className="mgmt-grid">
            {Object.entries(serverSummary)
              .filter(([, value]) => ['number', 'string', 'boolean'].includes(typeof value))
              .map(([key, value]) => (
                <div key={key} className="mgmt-item">
                  <span>
                    {{
                      booking_count: 'إجمالي الحجوزات',
                      total_bookings: 'إجمالي الحجوزات',
                      count: 'إجمالي الحجوزات',
                      pending_count: 'بانتظار التأكيد',
                      issued_count: 'الصادرة',
                      sales_total_iqd: 'إجمالي المبيعات IQD',
                      sales_iqd: 'إجمالي المبيعات IQD',
                      collected_iqd: 'المحصّل IQD',
                      supplier_cost_total_usd: 'تكلفة الموردين USD',
                      supplier_cost_usd: 'تكلفة الموردين USD',
                    }[key] || key}
                  </span>
                  <strong><bdi>{typeof value === 'number' ? num(value) : String(value)}</bdi></strong>
                </div>
              ))}
          </div>
        ) : (
          <p className="ops-note">غير متاح حاليًا</p>
        )}
        {providersStatus && (
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', marginTop: 14 }}>
            <span style={{ fontWeight: 600, fontSize: 12 }}>حالة الربط</span>
            {[
              ['الفنادق', providersStatus.hotels],
              ['الخدمات', providersStatus.services],
              ['الطيران', typeof providersStatus.partocrs === 'string'
                ? providersStatus.partocrs
                : providersStatus.partocrs?.enabled || providersStatus.partocrs?.configured
                  ? 'enabled'
                  : null],
            ].map(([label, raw]) => (
              <span key={label} style={{ border: '1px solid var(--border)', borderRadius: 999, padding: '4px 12px', fontSize: 12, background: 'var(--bg)' }}>
                {label}: {{
                  managed_internally: 'يُدار داخليًا',
                  enabled: 'مفعّل',
                  disabled: 'معطّل',
                  connected: 'متصل',
                  disconnected: 'غير متصل',
                  manual: 'يدوي',
                  unavailable: 'غير متاح حاليًا',
                }[String(raw || '').toLowerCase()] || 'غير متاح حاليًا'}
              </span>
            ))}
          </div>
        )}
      </section>

      {isAdmin && <ManagementKpis bookings={bookings} />}

      <div className="workspace-grid">
        <section className="panel bookings-panel" aria-labelledby="bookings-title">
          <div className="panel-heading">
            <div>
              <h2 id="bookings-title">آخر الحجوزات</h2>
              <p>تابع طلبات العملاء وحالة كل إجراء.</p>
            </div>
            <button
              type="button"
              className="quiet-button"
              id="export-button"
              onClick={handleExport}
            >
              <i data-icon="download">
                <Icon name="download" />
              </i>
              تصدير
            </button>
          </div>

          <div className="table-toolbar">
            <div className="service-tabs" role="group" aria-label="نوع الخدمة">
              <button
                type="button"
                className={service === 'all' ? 'selected' : ''}
                onClick={() => {
                  setService('all');
                  setPage(1);
                }}
              >
                الكل<span id="all-count">{filteredBookings.length}</span>
              </button>
              <button
                type="button"
                className={service === 'flight' ? 'selected' : ''}
                onClick={() => {
                  setService('flight');
                  setPage(1);
                }}
              >
                الطيران
              </button>
              <button
                type="button"
                className={service === 'hotel' ? 'selected' : ''}
                onClick={() => {
                  setService('hotel');
                  setPage(1);
                }}
              >
                الفنادق
              </button>
              <button
                type="button"
                className={service === 'package' ? 'selected' : ''}
                onClick={() => {
                  setService('package');
                  setPage(1);
                }}
              >
                الباقات
              </button>
              <button
                type="button"
                className={service === 'transfer' ? 'selected' : ''}
                onClick={() => {
                  setService('transfer');
                  setPage(1);
                }}
              >
                النقل
              </button>
              <button
                type="button"
                className={service === 'tour' ? 'selected' : ''}
                onClick={() => {
                  setService('tour');
                  setPage(1);
                }}
              >
                الجولات
              </button>
            </div>

            <button
              type="button"
              className="filter-button"
              id="filter-button"
              aria-label="تصفية الحجوزات"
              aria-expanded={showFilterPanel}
              onClick={() => setShowFilterPanel((s) => !s)}
            >
              <i data-icon="filter">
                <Icon name="filter" />
              </i>
              <span>تصفية</span>
              {hasActiveFilters && <span className="filter-dot"></span>}
            </button>
          </div>

          {hasActiveFilters && (
            <div className="active-filters" id="active-filters">
              <span id="active-filter-label">
                {statusFilter !== 'all' && `الحالة: ${M.statuses[statusFilter] || statusFilter}`}
                {statusFilter !== 'all' && paymentFilter !== 'all' && ' · '}
                {paymentFilter !== 'all' &&
                  `الدفع: ${{ paid: 'مدفوع', pending: 'بانتظار الدفع', review: 'قيد المراجعة' }[paymentFilter]}`}
              </span>
              <button type="button" id="clear-filter" onClick={resetFilters}>
                مسح التصفية
                <i data-icon="close">
                  <Icon name="close" />
                </i>
              </button>
            </div>
          )}

          {showFilterPanel && (
            <div className="filter-panel" id="filter-panel">
              <label>
                حالة الحجز
                <select
                  id="status-filter"
                  value={statusFilter}
                  onChange={(e) => {
                    setStatusFilter(e.target.value);
                    setPage(1);
                  }}
                >
                  <option value="all">جميع الحالات</option>
                  <option value="awaiting">بانتظار التأكيد</option>
                  <option value="processing">قيد المعالجة</option>
                  <option value="issued">مؤكد</option>
                  <option value="cancelled">ملغي</option>
                </select>
              </label>
              <label>
                حالة الدفع
                <select
                  id="payment-filter"
                  value={paymentFilter}
                  onChange={(e) => {
                    setPaymentFilter(e.target.value);
                    setPage(1);
                  }}
                >
                  <option value="all">جميع المدفوعات</option>
                  <option value="paid">مدفوع</option>
                  <option value="pending">بانتظار الدفع</option>
                  <option value="review">قيد المراجعة</option>
                </select>
              </label>
            </div>
          )}

          <div className="table-scroll">
            {bookingsLoading ? (
              <TableSkeleton
                tableClassName=""
                headers={['الحجز / العميل', 'الخدمة والوجهة', 'المبلغ', 'الدفع', 'الحالة', '']}
                rows={6}
                label="جاري تحميل أحدث الحجوزات..."
              />
            ) : pageRows.length > 0 ? (
              <table>
                <thead>
                  <tr>
                    <th>الحجز / العميل</th>
                    <th>الخدمة والوجهة</th>
                    <th>المبلغ</th>
                    <th>الدفع</th>
                    <th>الحالة</th>
                    <th>
                      <span className="sr-only">تفاصيل</span>
                    </th>
                  </tr>
                </thead>
                <tbody id="booking-rows">
                  {pageRows.map((b) => {
                    const initials = b.initials || b.customer.slice(0, 2);
                    const pStatus =
                      Number(b.due_iqd || 0) <= 0 && Number(b.total_iqd) > 0 ? 'paid' : 'pending';
                    const paymentLabel =
                      { paid: 'مدفوع', pending: 'بانتظار الدفع', review: 'قيد المراجعة' }[
                        pStatus
                      ] || pStatus;
                    const statusClass = b.status;
                    const statusLabel = M.statuses[b.status] || b.status;
                    const serviceIcon =
                      {
                        flight: 'plane',
                        hotel: 'hotel',
                        package: 'bag',
                        transfer: 'car',
                        tour: 'map',
                      }[b.service] || 'ticket';

                    return (
                      <tr key={b.id}>
                        <td>
                          <div className="customer-cell">
                            <span className="customer-initial">{initials}</span>
                            <div>
                              <strong className="customer-name">{b.customer}</strong>
                              <span className="booking-id">{b.id}</span>
                            </div>
                          </div>
                        </td>
                        <td>
                          <div className="service-route">
                            <i data-icon={serviceIcon}>
                              <Icon name={serviceIcon} />
                            </i>
                            <span>{b.route}</span>
                          </div>
                          <small className="service-detail">{b.detail}</small>
                        </td>
                        <td>
                          <div className="row-amount">
                            <bdi>{num(b.amount)}</bdi>
                            <small>{b.currency === 'USD' ? '$' : 'د.ع'}</small>
                          </div>
                        </td>
                        <td>
                          <span className={`payment-status ${pStatus}`}>
                            <span className="tiny-dot"></span>
                            {paymentLabel}
                          </span>
                        </td>
                        <td>
                          <span className={`status ${statusClass}`}>{statusLabel}</span>
                        </td>
                        <td>
                          <button
                            type="button"
                            className="row-open"
                            aria-label={`تفاصيل ${b.customer}`}
                            onClick={() => onOpenBooking(b.id)}
                          >
                            <i data-icon="chevronLeft">
                              <Icon name="chevronLeft" />
                            </i>
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            ) : (
              <div className="empty-state" id="empty-state">
                <i data-icon="search">
                  <Icon name="search" />
                </i>
                <strong>لا توجد حجوزات مطابقة</strong>
                <p>جرّب اسمًا أو رقم حجز آخر، أو امسح التصفية.</p>
                <button
                  type="button"
                  className="button secondary"
                  id="reset-search"
                  onClick={resetFilters}
                >
                  عرض جميع الحجوزات
                </button>
              </div>
            )}
          </div>

          <div className="table-footer">
            <span id="result-count" aria-live="polite">
              {filteredBookings.length > 0
                ? `عرض ${startIdx + 1}–${Math.min(startIdx + pageSize, filteredBookings.length)} من ${filteredBookings.length} حجزًا`
                : 'لا توجد نتائج'}
            </span>
            <div className="pagination">
              <button
                type="button"
                aria-label="الصفحة السابقة"
                id="prev-page"
                disabled={currentPageSafe === 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                <i data-icon="back">
                  <Icon name="back" />
                </i>
              </button>
              <span id="page-number">{currentPageSafe}</span>
              <button
                type="button"
                aria-label="الصفحة التالية"
                id="next-page"
                disabled={currentPageSafe === totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              >
                <i data-icon="chevronLeft">
                  <Icon name="chevronLeft" />
                </i>
              </button>
            </div>
          </div>
        </section>
        <section className="panel chart-panel" aria-labelledby="chart-title">
          <div className="panel-heading compact">
            <div>
              <div className="section-kicker">آخر 7 أيام</div>
              <h2 id="chart-title">حركة الحجوزات</h2>
            </div>
            <button
              type="button"
              className="icon-button chart-toggle"
              id="chart-toggle"
              aria-label="عرض المبالغ المحصلة"
              onClick={() => setChartMode((m) => (m === 'bookings' ? 'revenue' : 'bookings'))}
            >
              <i data-icon="swap">
                <Icon name="swap" />
              </i>
            </button>
          </div>

          <div className="chart-total">
            <strong id="chart-total">{num(chartTotal)}</strong>
            <span id="chart-unit">{chartMode === 'bookings' ? 'حجزًا' : 'د.ع'}</span>
          </div>

          <div id="weekly-chart" className="weekly-chart">
            <svg className="chart-svg" viewBox="0 0 240 90" aria-hidden="true">
              {chartData.map((d, i) => {
                const val = chartMode === 'bookings' ? d.bookings : d.revenue;
                const barHeight = Math.max(4, Math.round((val / chartMax) * 70));
                const x = 12 + i * 32;
                const y = 80 - barHeight;
                const isCurrent = i === chartData.length - 1;
                return (
                  <g key={d.date}>
                    <rect
                      x={x}
                      y={y}
                      width={20}
                      height={barHeight}
                      rx={3}
                      fill={isCurrent ? 'var(--c-3b5931)' : 'var(--c-b2c7aa)'}
                    />
                  </g>
                );
              })}
            </svg>
            <div className="chart-days">
              {chartData.map((d) => (
                <span key={d.date} style={{ fontSize: 11 }}>
                  {d.label}
                </span>
              ))}
            </div>
          </div>

          <div className="chart-legend">
            <span className="tiny-dot green"></span>
            <span id="chart-legend">
              {chartMode === 'bookings' ? 'عدد الحجوزات لكل يوم' : 'إجمالي المبالغ المحصلة لكل يوم'}
            </span>
          </div>
        </section>

        <section className="panel providers-panel" aria-labelledby="providers-title">
          <div className="panel-heading compact">
            <div>
              <div className="section-kicker">الاتصالات</div>
              <h2 id="providers-title">مزوّدو الطيران</h2>
            </div>
            <span className="provider-count">{flightSuppliers.length}</span>
          </div>
          <div className="provider-summary">
            <span className="tiny-dot green"></span>
            <span id="provider-summary">مصادر متعددة، إدارة واحدة</span>
          </div>

          <div id="provider-list">
            {providersLoading && flightSuppliers.length === 0 ? (
              <ListRowsSkeleton count={2} rowHeight={60} />
            ) : flightSuppliers.length === 0 ? (
              <p className="ops-note" style={{ margin: '8px 0' }}>
                لا يوجد مزوّدو طيران مفعّلون حالياً.
              </p>
            ) : (
              flightSuppliers.map((s) => {
                const mark = s.name.charAt(0);
                const isPaused = !s.operatingEnabled || s.connection === 'paused';
                const statusLabel = isPaused
                  ? 'متوقف'
                  : s.connection === 'slow'
                    ? 'بطيء'
                    : s.connection === 'offline' || s.connection === 'unconfigured'
                      ? 'غير متاح'
                      : 'نشط';
                const subLabel = s.isServer
                  ? `${s.source} · ${statusLabel}`
                  : `${s.source} · ${s.connection === 'offline' ? 'غير متاح' : `${s.responseMs} مللي ثانية`}`;
                return (
                  <div className="provider-row" key={s.id}>
                    <div className="provider-mark">{mark}</div>
                    <div className="provider-copy">
                      <strong title={s.name}>{s.name}</strong>
                      <small>{subLabel}</small>
                    </div>
                    <div className={`provider-state ${isPaused ? 'offline' : s.connection}`}>
                      <span className="tiny-dot"></span>
                      <span>{statusLabel}</span>
                    </div>
                    {canManageCatalog && (
                      <button
                        type="button"
                        className="quiet-button"
                        disabled={togglingProviderId === s.id}
                        style={{ marginInlineStart: 6, fontSize: 11, padding: '3px 7px', flexShrink: 0 }}
                        onClick={() => handleToggleProvider(s.id, s.operatingEnabled)}
                      >
                        {isPaused ? 'تفعيل' : 'إيقاف'}
                      </button>
                    )}
                  </div>
                );
              })
            )}
          </div>

          {canManageCatalog && (
            <button
              type="button"
              className="provider-manage"
              id="manage-providers"
              onClick={() => onNavigate('provider-ops')}
            >
              عرض حالة المزوّدين
              <i data-icon="chevronLeft">
                <Icon name="chevronLeft" />
              </i>
            </button>
          )}
        </section>
      </div>

      <footer className="page-footer">
        <span>
          <span className="tiny-dot green"></span>
          آخر تحديث:{' '}
          <bdi>
            {new Intl.DateTimeFormat(uiLocale(), {
              timeZone: 'Asia/Baghdad',
              hour: '2-digit',
              minute: '2-digit',
              hour12: false,
            }).format(lastUpdatedAt)}
          </bdi>{' '}
          بتوقيت بغداد
        </span>
        <span>YAR · رفيقك في كل رحلة</span>
      </footer>
    </div>
  );
}

export default OverviewPage;

/** Admin-only profitability & internal cost (from saved price snapshots; currencies never summed). */
function ManagementKpis({ bookings }) {
  const totals = useMemo(() => {
    const out = {};
    for (const b of bookings) {
      if (b.status === 'cancelled' || b.supplier_cost_usd == null || b.fx_rate_snapshot == null)
        continue;
      out.IQD = out.IQD || { margin: 0, cost: 0, count: 0 };
      const costIqd = Number(b.supplier_cost_usd) * Number(b.fx_rate_snapshot);
      out.IQD.margin += Number(b.total_iqd || 0) - costIqd;
      out.IQD.cost += costIqd;
      out.IQD.count += 1;
    }
    return out;
  }, [bookings]);
  const fmt = (v, c) =>
    `${new Intl.NumberFormat('en-US', { maximumFractionDigits: c === 'USD' ? 2 : 0, minimumFractionDigits: c === 'USD' ? 2 : 0 }).format(v)} ${c === 'USD' ? '$' : 'د.ع'}`;
  const currencies = Object.keys(totals).sort();
  return (
    <section className="panel mgmt-kpis" aria-labelledby="mgmt-title">
      <div className="panel-heading compact">
        <div>
          <div className="section-kicker">للمدير فقط · الربحية والتكلفة الداخلية</div>
          <h2 id="mgmt-title">مؤشرات الإدارة</h2>
        </div>
      </div>
      {currencies.length === 0 ? (
        <p className="ops-note">غير متاح حاليًا: لا توجد حجوزات محمّلة تحمل تكلفة مورّد وسعر صرف لحساب الهامش.</p>
      ) : (
      <div className="mgmt-grid">
        {currencies.map((c) => (
          <React.Fragment key={c}>
            <div className="mgmt-item">
              <span>
                الهامش النظري المحفوظ · <bdi>{c}</bdi>
              </span>
              <strong>
                <bdi>{fmt(totals[c].margin, c)}</bdi>
              </strong>
            </div>
            <div className="mgmt-item">
              <span>
                تكلفة المورّدين المحفوظة · <bdi>{c}</bdi>
              </span>
              <strong>
                <bdi>{fmt(totals[c].cost, c)}</bdi>
              </strong>
            </div>
          </React.Fragment>
        ))}
      </div>
      )}
      <p className="ops-note">من لقطات أسعار الطلبات غير الملغاة · كل عملة منفصلة</p>
    </section>
  );
}
