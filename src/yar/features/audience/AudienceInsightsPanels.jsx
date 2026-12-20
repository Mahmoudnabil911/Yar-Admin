import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { usePrefs } from '../../i18n/prefs';
import { errorText } from '../../i18n/errorText';
import { Icon } from '../../components/ui/Icon';
import { useToast } from '../../components/ui/Toast';
import { TableSkeleton } from '../../components/ui/Skeleton';
import { audienceApi } from '../../services/api/audienceApi';

const serviceLabels = {
  all: 'كل الخدمات',
  flight: 'الطيران',
  hotel: 'الفنادق',
  package: 'الباقات',
  car: 'السيارات',
  transfer: 'النقل',
  tour: 'الجولات',
};

const platformLabels = {
  all: 'كل المنصات',
  android: 'Android',
  ios: 'iOS',
  web: 'الويب',
};

const funnelLabels = {
  visit: 'زيارة التطبيق',
  session_started: 'بدء الجلسة',
  search: 'البحث والاستكشاف',
  detail_view: 'عرض التفاصيل',
  booking_start: 'بدء الحجز',
  booking_started: 'بدء الحجز',
  booking_submit: 'إرسال الطلب',
  booking_submitted: 'إرسال الطلب',
  booking_confirmed: 'تأكيد الحجز',
};

const num = (v) => new Intl.NumberFormat('en-US').format(Number(v) || 0);
const pct = (v) =>
  v == null || !Number.isFinite(Number(v))
    ? '—'
    : `${new Intl.NumberFormat('en-US', { maximumFractionDigits: 1 }).format(Number(v))}%`;

function InsightsToolbar({ filters, setFilters, onRefresh, onExport, loading, exporting }) {
  return (
    <div className="panel aud-toolbar">
      <label className="aud-field">
        <span>المنصة</span>
        <select
          value={filters.platform}
          onChange={(e) => setFilters((f) => ({ ...f, platform: e.target.value }))}
        >
          {Object.entries(platformLabels).map(([k, label]) => (
            <option key={k} value={k}>
              {label}
            </option>
          ))}
        </select>
      </label>

      <label className="aud-field">
        <span>الخدمة</span>
        <select
          value={filters.service_type}
          onChange={(e) => setFilters((f) => ({ ...f, service_type: e.target.value }))}
        >
          {Object.entries(serviceLabels).map(([k, label]) => (
            <option key={k} value={k}>
              {label}
            </option>
          ))}
        </select>
      </label>

      <div className="aud-date-filter">
        <label className="aud-field">
          <span>من تاريخ</span>
          <input
            type="date"
            value={filters.date_from}
            onChange={(e) => setFilters((f) => ({ ...f, date_from: e.target.value }))}
          />
        </label>
        <label className="aud-field">
          <span>إلى تاريخ</span>
          <input
            type="date"
            value={filters.date_to}
            onChange={(e) => setFilters((f) => ({ ...f, date_to: e.target.value }))}
          />
        </label>
      </div>

      <button type="button" className="button secondary" onClick={onRefresh} disabled={loading}>
        <Icon name="refresh" /> تحديث
      </button>
      <button type="button" className="button secondary" onClick={onExport} disabled={exporting || loading}>
        <Icon name="download" /> {exporting ? 'جاري التصدير...' : 'تصدير CSV'}
      </button>
    </div>
  );
}

function InsightsError({ error, onRetry }) {
  return (
    <div className="panel aud-empty aud-error-state" role="alert">
      <Icon name="layers" />
      <strong>تعذر جلب التحليلات من الخادم</strong>
      <p>{error}</p>
      <button className="button secondary" type="button" onClick={onRetry}>
        <Icon name="refresh" /> إعادة المحاولة
      </button>
    </div>
  );
}

export function InsightsReportsPanel() {
  const { showToast } = useToast();
  const { lang } = usePrefs();
  const [filters, setFilters] = useState({
    platform: 'all',
    service_type: 'all',
    date_from: '',
    date_to: '',
  });
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await audienceApi.getInsightsOverview({ ...filters, limit: 50 });
      setData(res);
    } catch (e) {
      setError(errorText(e, lang, 'تعذر تحميل تقارير الجمهور.'));
    } finally {
      setLoading(false);
    }
  }, [filters]);

  useEffect(() => {
    load();
  }, [load]);

  const handleExport = async () => {
    setExporting(true);
    try {
      const blob = await audienceApi.exportInsightsCsv({ ...filters, report: 'overview' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `yar-insights-overview-${new Date().toISOString().slice(0, 10)}.csv`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      showToast({ ar: 'تم تصدير تقرير التحليلات بنجاح.', en: 'Analytics report exported successfully.' });
    } catch (e) {
      showToast(errorText(e, lang, 'تعذر تصدير التقرير.'), 'error');
    } finally {
      setExporting(false);
    }
  };

  const daily = useMemo(() => (Array.isArray(data?.daily) ? data.daily : []), [data]);
  const funnel = useMemo(() => (Array.isArray(data?.funnel) ? data.funnel : []), [data]);
  const services = useMemo(
    () => (Array.isArray(data?.service_activity) ? data.service_activity : []),
    [data],
  );

  const chartPoints = useMemo(() => {
    if (!daily.length) return null;
    const maxVal = Math.max(
      1,
      ...daily.map((d) => Math.max(d.sessions || 0, d.new_accounts || 0, d.submitted_sessions || 0)),
    );
    const w = 640;
    const h = 190;
    const padX = 20;
    const padY = 16;
    const stepX = daily.length > 1 ? (w - padX * 2) / (daily.length - 1) : 0;
    const pts = (key) =>
      daily
        .map((d, i) => {
          const x = padX + i * stepX;
          const y = h - padY - ((Number(d[key]) || 0) / maxVal) * (h - padY * 2);
          return `${x.toFixed(1)},${y.toFixed(1)}`;
        })
        .join(' ');
    return { w, h, maxVal, sessions: pts('sessions'), accounts: pts('new_accounts'), requests: pts('submitted_sessions') };
  }, [daily]);

  return (
    <>
      <InsightsToolbar
        filters={filters}
        setFilters={setFilters}
        onRefresh={load}
        onExport={handleExport}
        loading={loading}
        exporting={exporting}
      />

      {loading ? (
        <div className="panel">
          <TableSkeleton
            tableClassName="aud-user-table"
            headers={['التاريخ', 'الجلسات', 'حسابات جديدة', 'جلسات الحجز']}
            rows={5}
            label="جاري تحميل التقارير والتحليل..."
          />
        </div>
      ) : error ? (
        <InsightsError error={error} onRetry={load} />
      ) : !data ? null : (
        <>
          <div className="aud-metrics aud-report-metrics">
            <div className="aud-metric">
              <div>
                <span>الجلسات المتتبعة</span>
                <i><Icon name="globe" /></i>
              </div>
              <strong><bdi>{num(data.tracked_sessions)}</bdi></strong>
              <p>إجمالي الجلسات المسجلة</p>
            </div>
            <div className="aud-metric">
              <div>
                <span>الحسابات النشطة</span>
                <i><Icon name="users" /></i>
              </div>
              <strong><bdi>{num(data.active_registered_accounts_with_tracked_sessions)}</bdi></strong>
              <p>حسابات مسجلة ذات جلسات</p>
            </div>
            <div className="aud-metric">
              <div>
                <span>حسابات جديدة</span>
                <i><Icon name="user" /></i>
              </div>
              <strong><bdi>{num(data.new_customer_accounts)}</bdi></strong>
              <p>عملاء مسجلون خلال الفترة</p>
            </div>
            <div className="aud-metric">
              <div>
                <span>جلسات بحجوزات فعلية</span>
                <i><Icon name="ticket" /></i>
              </div>
              <strong><bdi>{num(data.submitted_sessions_with_real_bookings)}</bdi></strong>
              <p>مؤكدة: {num(data.confirmed_sessions)}</p>
            </div>
            <div className="aud-metric">
              <div>
                <span>نسبة إرسال الطلب</span>
                <i><Icon name="chart" /></i>
              </div>
              <strong><bdi>{pct(data.submitted_session_rate_percent)}</bdi></strong>
              <p>من إجمالي الجلسات</p>
            </div>
          </div>

          <section className="panel aud-trend">
            <div className="aud-panel-heading">
              <div>
                <h2>الاتجاه اليومي للنشاط</h2>
                <p>
                  {data.period?.from && data.period?.to
                    ? `الفترة: ${data.period.from} ← ${data.period.to}`
                    : 'حركة الجلسات والحسابات وطلبات الحجز اليومية'}
                </p>
              </div>
              <div className="aud-chart-legend">
                <span className="sessions">الجلسات</span>
                <span className="accounts">حسابات جديدة</span>
                <span className="requests">طلبات الحجز</span>
              </div>
            </div>

            {chartPoints ? (
              <div className="aud-chart">
                <svg viewBox={`0 0 ${chartPoints.w} ${chartPoints.h}`} aria-hidden="true">
                  <line className="aud-chart-grid" x1="20" y1="16" x2="620" y2="16" />
                  <line className="aud-chart-grid" x1="20" y1="95" x2="620" y2="95" />
                  <line className="aud-chart-grid" x1="20" y1="174" x2="620" y2="174" />
                  <polyline fill="none" className="aud-chart-line sessions" points={chartPoints.sessions} />
                  <polyline fill="none" className="aud-chart-line accounts" points={chartPoints.accounts} />
                  <polyline fill="none" className="aud-chart-line requests" points={chartPoints.requests} />
                </svg>
              </div>
            ) : (
              <div className="aud-empty">
                <Icon name="chart" />
                <strong>لا توجد بيانات يومية في هذه الفترة</strong>
              </div>
            )}

            {daily.length > 0 && (
              <details className="aud-trend-table">
                <summary>عرض الجدول اليومي ({daily.length} يوم)</summary>
                <div className="table-scroll">
                  <table>
                    <thead>
                      <tr>
                        <th>التاريخ</th>
                        <th>الجلسات</th>
                        <th>حسابات جديدة</th>
                        <th>جلسات الحجز</th>
                      </tr>
                    </thead>
                    <tbody>
                      {daily.map((row) => (
                        <tr key={row.date}>
                          <th scope="row">{row.date}</th>
                          <td>{num(row.sessions)}</td>
                          <td>{num(row.new_accounts)}</td>
                          <td>{num(row.submitted_sessions)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </details>
            )}
          </section>

          <div className="aud-two-columns">
            <section className="panel aud-funnel">
              <div className="aud-panel-heading">
                <div>
                  <h2>مسار التحويل (Funnel)</h2>
                  <p>تدرّج المستخدمين من بدء الجلسة حتى تأكيد الحجز.</p>
                </div>
              </div>
              {funnel.length ? (
                funnel.map((step, idx) => (
                  <div className="aud-funnel-row" key={step.key || idx}>
                    <span className="aud-funnel-number">{step.step ?? idx + 1}</span>
                    <div className="aud-funnel-copy">
                      <strong>{funnelLabels[step.key] || step.key}</strong>
                      <small>
                        من المرحلة السابقة: {pct(step.from_previous_percent)} · من الكل: {pct(step.from_all_percent)}
                      </small>
                      <div className="aud-funnel-track">
                        <span style={{ width: `${Math.min(100, Math.max(0, Number(step.from_all_percent) || 0))}%` }} />
                      </div>
                    </div>
                    <bdi>{num(step.sessions)}</bdi>
                  </div>
                ))
              ) : (
                <div className="aud-empty">
                  <p>لا توجد بيانات مسار تحويل مسجلة.</p>
                </div>
              )}
            </section>

            <section className="panel aud-breakdown">
              <div className="aud-panel-heading">
                <div>
                  <h2>النشاط حسب الخدمة</h2>
                  <p>توزيع الجلسات المتتبعة على أنواع الخدمات.</p>
                </div>
              </div>
              {services.length ? (
                services.map((srv) => (
                  <div className="aud-breakdown-row" key={srv.service_type}>
                    <div>
                      <strong>{serviceLabels[srv.service_type] || srv.service_type}</strong>
                    </div>
                    <span>{pct(srv.share_percent)}</span>
                    <bdi>{num(srv.sessions)}</bdi>
                    <div className="aud-breakdown-track">
                      <span style={{ width: `${Math.min(100, Math.max(0, Number(srv.share_percent) || 0))}%` }} />
                    </div>
                  </div>
                ))
              ) : (
                <div className="aud-empty">
                  <p>لا توجد بيانات نشاط حسب الخدمة.</p>
                </div>
              )}
            </section>
          </div>
        </>
      )}
    </>
  );
}

export function InsightsDemandPanel() {
  const { showToast } = useToast();
  const { lang } = usePrefs();
  const [filters, setFilters] = useState({
    platform: 'all',
    service_type: 'all',
    date_from: '',
    date_to: '',
  });
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await audienceApi.getInsightsDemand({ ...filters, limit: 25 });
      setData(res);
    } catch (e) {
      setError(errorText(e, lang, 'تعذر تحميل تحليلات الطلب والاهتمامات.'));
    } finally {
      setLoading(false);
    }
  }, [filters]);

  useEffect(() => {
    load();
  }, [load]);

  const handleExport = async () => {
    setExporting(true);
    try {
      const blob = await audienceApi.exportInsightsCsv({ ...filters, report: 'demand' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `yar-insights-demand-${new Date().toISOString().slice(0, 10)}.csv`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      showToast({ ar: 'تم تصدير تقرير الطلب والاهتمامات بنجاح.', en: 'Demand and interests report exported successfully.' });
    } catch (e) {
      showToast(errorText(e, lang, 'تعذر تصدير التقرير.'), 'error');
    } finally {
      setExporting(false);
    }
  };

  const destinations = useMemo(() => (Array.isArray(data?.top_destinations) ? data.top_destinations : []), [data]);
  const routes = useMemo(() => (Array.isArray(data?.top_routes) ? data.top_routes : []), [data]);
  const byService = useMemo(() => (Array.isArray(data?.search_by_service) ? data.search_by_service : []), [data]);
  const months = useMemo(() => (Array.isArray(data?.travel_months) ? data.travel_months : []), [data]);
  const campaigns = useMemo(() => (Array.isArray(data?.campaign_engagement) ? data.campaign_engagement : []), [data]);

  return (
    <>
      <InsightsToolbar
        filters={filters}
        setFilters={setFilters}
        onRefresh={load}
        onExport={handleExport}
        loading={loading}
        exporting={exporting}
      />

      {loading ? (
        <div className="panel">
          <TableSkeleton
            tableClassName="aud-user-table"
            headers={['الوجهة', 'عمليات البحث', 'باحثون مميزون', 'حجوزات مؤكدة', 'نسبة التحويل']}
            rows={5}
            label="جاري تحميل تحليلات الطلب والاهتمامات..."
          />
        </div>
      ) : error ? (
        <InsightsError error={error} onRetry={load} />
      ) : !data ? null : (
        <>
          <div className="aud-metrics">
            <div className="aud-metric">
              <div>
                <span>عمليات البحث</span>
                <i><Icon name="search" /></i>
              </div>
              <strong><bdi>{num(data.search_attempts)}</bdi></strong>
              <p>باحثون مميزون: {num(data.unique_searchers)}</p>
            </div>
            <div className="aud-metric">
              <div>
                <span>جلسات البحث</span>
                <i><Icon name="globe" /></i>
              </div>
              <strong><bdi>{num(data.search_sessions)}</bdi></strong>
              <p>انتهت بحجز مؤكد: {num(data.confirmed_search_sessions)}</p>
            </div>
            <div className="aud-metric">
              <div>
                <span>تحويل البحث لحجز</span>
                <i><Icon name="chart" /></i>
              </div>
              <strong><bdi>{pct(data.conversion_from_search_to_confirmed_percent)}</bdi></strong>
              <p>توقف قبل الإرسال: {num(data.abandoned_booking_start_sessions)}</p>
            </div>
            <div className="aud-metric">
              <div>
                <span>بحث دون نتائج</span>
                <i><Icon name="clock" /></i>
              </div>
              <strong><bdi>{num(data.client_reported_zero_result_attempts)}</bdi></strong>
              <p>نسبة الصفر نتائج: {pct(data.client_reported_zero_result_rate_percent)}</p>
            </div>
          </div>

          <div className="aud-two-columns aud-api-report-grid">
            <section className="panel">
              <h3>أكثر الوجهات بحثاً</h3>
              <div className="table-scroll">
                {destinations.length ? (
                  <table className="aud-user-table">
                    <thead>
                      <tr>
                        <th>الوجهة</th>
                        <th>عمليات البحث</th>
                        <th>باحثون</th>
                        <th>مؤكدة</th>
                        <th>التحويل</th>
                      </tr>
                    </thead>
                    <tbody>
                      {destinations.map((d) => (
                        <tr key={d.key}>
                          <td><strong>{d.key}</strong></td>
                          <td>{num(d.searches)}</td>
                          <td>{num(d.unique_searchers)}</td>
                          <td>{num(d.confirmed_sessions_attributed)}</td>
                          <td>{pct(d.conversion_percent)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                ) : (
                  <div className="aud-empty"><p>لا توجد عمليات بحث عن وجهات في هذه الفترة.</p></div>
                )}
              </div>
            </section>

            <section className="panel">
              <h3>أكثر المسارات بحثاً</h3>
              <div className="table-scroll">
                {routes.length ? (
                  <table className="aud-user-table">
                    <thead>
                      <tr>
                        <th>المسار</th>
                        <th>عمليات البحث</th>
                        <th>باحثون</th>
                        <th>مؤكدة</th>
                        <th>التحويل</th>
                      </tr>
                    </thead>
                    <tbody>
                      {routes.map((r, idx) => (
                        <tr key={Array.isArray(r.key) ? r.key.join('-') : idx}>
                          <td><strong>{Array.isArray(r.key) ? r.key.join(' ← ') : String(r.key || '—')}</strong></td>
                          <td>{num(r.searches)}</td>
                          <td>{num(r.unique_searchers)}</td>
                          <td>{num(r.confirmed_sessions_attributed)}</td>
                          <td>{pct(r.conversion_percent)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                ) : (
                  <div className="aud-empty"><p>لا توجد مسارات بحث مسجلة في هذه الفترة.</p></div>
                )}
              </div>
            </section>

            {(byService.length > 0 || months.length > 0 || campaigns.length > 0) && (
              <div className="aud-two-columns">
                <section className="panel aud-breakdown">
                  <div className="aud-panel-heading">
                    <div>
                      <h2>البحث حسب الخدمة</h2>
                      <p>توزيع محاولات البحث على الخدمات.</p>
                    </div>
                  </div>
                  {byService.length ? (
                    byService.map((s) => (
                      <div className="aud-breakdown-row" key={s.service_type}>
                        <div><strong>{serviceLabels[s.service_type] || s.service_type}</strong></div>
                        <span />
                        <bdi>{num(s.attempts)}</bdi>
                      </div>
                    ))
                  ) : (
                    <div className="aud-empty"><p>لا توجد بيانات.</p></div>
                  )}
                </section>

                <section className="panel aud-breakdown">
                  <div className="aud-panel-heading">
                    <div>
                      <h2>أشهر السفر المطلوبة</h2>
                      <p>توزيع البحث حسب شهر السفر.</p>
                    </div>
                  </div>
                  {months.length ? (
                    months.map((m) => (
                      <div className="aud-breakdown-row" key={m.month}>
                        <div><strong><bdi>{m.month}</bdi></strong></div>
                        <span />
                        <bdi>{num(m.searches)}</bdi>
                      </div>
                    ))
                  ) : (
                    <div className="aud-empty"><p>لا توجد بيانات.</p></div>
                  )}
                </section>
              </div>
            )}

            {campaigns.length > 0 && (
              <section className="panel">
                <h3>التفاعل مع الحملات والعروض</h3>
                <div className="table-scroll">
                  <table className="aud-user-table">
                    <thead>
                      <tr>
                        <th>الحملة</th>
                        <th>المشاهدات</th>
                        <th>النقرات</th>
                        <th>نسبة النقر (CTR)</th>
                      </tr>
                    </thead>
                    <tbody>
                      {campaigns.map((c) => (
                        <tr key={c.campaign_key}>
                          <td><strong>{c.campaign_key}</strong></td>
                          <td>{num(c.impressions)}</td>
                          <td>{num(c.clicks)}</td>
                          <td>{pct(c.ctr_percent)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            )}
          </div>
        </>
      )}
    </>
  );
}

