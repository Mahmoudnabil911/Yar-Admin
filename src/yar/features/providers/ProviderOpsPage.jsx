import PartoFlightPanel from './PartoFlightPanel';
import { errorText } from '../../i18n/errorText';
import { usePrefs } from '../../i18n/prefs';
import React, { useState, useMemo, useEffect, useCallback } from 'react';
import { Icon } from '../../components/ui/Icon';
import { NumberInput } from '../../components/ui/NumberInput';
import { TableSkeleton } from '../../components/ui/Skeleton';
import { Drawer } from '../../components/ui/Drawer';
import { useToast } from '../../components/ui/Toast';
import { isAuthenticated } from '../../services/api/authApi';
import { suppliersApi } from '../../services/api/suppliersApi';
import { flightsApi } from '../../services/api/flightsApi';
import { bookingsApi } from '../../services/api/bookingsApi';

const connectionLabels = {
  healthy: 'متاح',
  manual: 'إدارة يدوية',
  unconfigured: 'غير مهيّأ',
  disabled: 'غير متاح حاليًا',
  unknown: 'غير متاح حاليًا',
};

function mapServerSupplier(sup) {
  return {
    id: String(sup.id),
    name: sup.name || `مورّد #${sup.id}`,
    // A supplier without a service type stays untyped; never assume 'flight'.
    serviceType: sup.service_type || '',
    integration: sup.integration || '',
    channel: sup.channel || '',
    environment: sup.environment || '',
    priority: sup.priority != null ? Number(sup.priority) : null,
    operatingEnabled: sup.operating_enabled !== false,
    connectionState: sup.connection_state || '',
    status: sup.active === false ? 'archived' : 'published',
  };
}

export function ProviderOpsPage({ searchQuery = '', onSearchChange }) {
  const toast = useToast();
  const { lang } = usePrefs();
  const hasAuth = isAuthenticated();

  const [providers, setProviders] = useState([]);
  const [bookings, setBookings] = useState([]);
  const [flightStatus, setFlightStatus] = useState(null);
  const [serviceHealth, setServiceHealth] = useState(null);
  const [loading, setLoading] = useState(hasAuth);
  const [loadError, setLoadError] = useState('');
  const [savingConfig, setSavingConfig] = useState(false);
  const [filter, setFilter] = useState('all');
  const [configDrawer, setConfigDrawer] = useState({ open: false, providerId: '' });
  const [detailDrawer, setDetailDrawer] = useState({ open: false, providerId: '' });
  const [drawerError, setDrawerError] = useState('');
  const [cfgPriority, setCfgPriority] = useState('1');
  const [cfgEnv, setCfgEnv] = useState('test');
  const [statusCheck, setStatusCheck] = useState(null);

  const loadBackendData = useCallback(async () => {
    if (!isAuthenticated()) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setLoadError('');
    try {
      const [supRes, statusRes, bookRes, healthRes] = await Promise.all([
        suppliersApi.listAdminSuppliers().catch(() => suppliersApi.getSuppliers()),
        flightsApi.getFlightStatus().catch(() => null),
        bookingsApi.listBookings({ limit: 200 }).catch(() => ({ items: [] })),
        flightsApi.getServiceHealth().catch(() => null),
      ]);
      const supItems = Array.isArray(supRes?.items) ? supRes.items : [];
      setProviders(supItems.map(mapServerSupplier));
      setFlightStatus(statusRes);
      setServiceHealth(healthRes);
      const bookItems = Array.isArray(bookRes?.items) ? bookRes.items : [];
      setBookings(bookItems.map((b) => ({
        id: b.id,
        providerId: b.supplier_id ? String(b.supplier_id) : '',
        serviceType: b.service_type || '',
      })));
    } catch (err) {
      setLoadError(errorText(err, lang, 'تعذر تحميل مزوّدي الطيران وحالة الربط من الخادم.'));
    } finally {
      setLoading(false);
    }
  }, [lang]);

  useEffect(() => {
    loadBackendData();
  }, [loadBackendData]);

  const flightProviders = useMemo(() => providers
    .filter((p) => p.serviceType === 'flight')
    .sort((a, b) => (a.priority ?? 100) - (b.priority ?? 100) || a.name.localeCompare(b.name, 'ar')), [providers]);

  const flightsEnabled = Boolean(flightStatus?.flights_configured && flightStatus?.flight_search_enabled);
  const isEnabled = (row) => Boolean(row && row.status === 'published' && row.operatingEnabled !== false);
  const getChannel = (row) => ({ ndc: 'NDC', gds: 'GDS', direct: 'API', other: 'API', manual: 'يدوي' }[row.channel] || row.channel || 'غير محدد');
  const getConnection = (row) => {
    if (row.integration === 'manual' || row.connectionState === 'manual') return 'manual';
    if (row.connectionState === 'unconfigured') return 'unconfigured';
    if (row.connectionState === 'disabled') return 'disabled';
    if (!flightStatus) return 'unknown';
    return flightsEnabled ? 'healthy' : 'disabled';
  };

  const filteredRows = useMemo(() => {
    const q = (searchQuery || '').trim().toLowerCase();
    return flightProviders.filter((row) => {
      const enabled = isEnabled(row);
      if (filter === 'enabled' && !enabled) return false;
      if (filter === 'disabled' && enabled) return false;
      if (q) {
        const text = `${row.name} ${row.id} ${getChannel(row)} ${connectionLabels[getConnection(row)] || ''}`.toLowerCase();
        if (!text.includes(q)) return false;
      }
      return true;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [flightProviders, filter, searchQuery, flightStatus]);

  const counts = useMemo(() => ({
    total: flightProviders.length,
    enabled: flightProviders.filter(isEnabled).length,
    offline: flightProviders.filter((r) => isEnabled(r) && getConnection(r) !== 'healthy' && getConnection(r) !== 'manual').length,
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [flightProviders, flightStatus]);

  const handleToggle = async (id, currentEnabled) => {
    if (!hasAuth) return;
    const next = !currentEnabled;
    try {
      await suppliersApi.updateSupplier(id, { operating_enabled: next });
      setProviders((prev) => prev.map((item) => (item.id === id ? { ...item, operatingEnabled: next } : item)));
      toast(next
        ? { ar: 'فُعّل تشغيل المزوّد على الخادم.', en: 'Provider operation enabled on the server.' }
        : { ar: 'أُوقف تشغيل المزوّد على الخادم.', en: 'Provider operation disabled on the server.' });
    } catch (err) {
      toast(errorText(err, lang, 'تعذر تحديث حالة التشغيل على الخادم.'));
    }
  };

  const openConfig = (id) => {
    const p = flightProviders.find((item) => item.id === id);
    if (!p) return;
    setCfgPriority(String(p.priority ?? 1));
    setCfgEnv(p.environment === 'production' ? 'production' : 'test');
    setDrawerError('');
    setConfigDrawer({ open: true, providerId: id });
  };

  const handleSaveConfig = async (e) => {
    e.preventDefault();
    setDrawerError('');
    const prio = Number(cfgPriority);
    if (!Number.isInteger(prio) || prio < 1 || prio > 100) {
      setDrawerError('الأولوية يجب أن تكون رقمًا صحيحًا من 1 إلى 100.');
      return;
    }
    if (!hasAuth) {
      setDrawerError('غير متاح حاليًا.');
      return;
    }
    setSavingConfig(true);
    try {
      await suppliersApi.updateSupplier(configDrawer.providerId, { priority: prio, environment: cfgEnv });
      setProviders((prev) => prev.map((item) => (
        item.id === configDrawer.providerId ? { ...item, priority: prio, environment: cfgEnv } : item
      )));
      toast({ ar: 'حُفظت الأولوية والبيئة على الخادم.', en: 'Priority and environment saved on the server.' });
      setConfigDrawer({ open: false, providerId: '' });
    } catch (err) {
      setDrawerError(errorText(err, lang, 'تعذر حفظ الإعدادات على الخادم.'));
    } finally {
      setSavingConfig(false);
    }
  };

  const openDetail = (id) => {
    setStatusCheck(null);
    setDrawerError('');
    setDetailDrawer({ open: true, providerId: id });
  };

  const checkFlightStatus = async () => {
    const started = performance.now();
    try {
      const st = await flightsApi.getFlightStatus();
      setFlightStatus(st);
      const ms = Math.round(performance.now() - started);
      const ready = Boolean(st?.flights_configured && st?.flight_search_enabled);
      setStatusCheck(ready
        ? `اتصال سليم عبر الخادم. زمن الاستجابة: ${ms} مللي ثانية.`
        : `الخادم متصل (${ms} مللي ثانية) لكن خدمة الطيران غير متاحة حاليًا (${st?.environment || 'disabled'}).`);
    } catch (err) {
      setStatusCheck(errorText(err, lang, 'تعذر فحص حالة الربط من الخادم.'));
    }
  };

  const activeProvider = flightProviders.find((p) => p.id === (configDrawer.providerId || detailDrawer.providerId));

  return (
    <div className="pops-page ops-page">
      <div className="page-heading ops-heading">
        <div>
          <div className="eyebrow">ربط تقني وتشغيل</div>
          <h1 id="provider-ops-title" tabIndex={-1}>ربط الطيران وواجهات </h1>
          <p>حالة الربط والمزوّدون من الخادم فقط؛ البحث والحجز والإصدار غير متاحة حاليًا حتى يفعّل الخادم خدمة الطيران.</p>
        </div>
        {hasAuth && (
          <button type="button" className="button secondary" onClick={loadBackendData} disabled={loading} title="تحديث البيانات من السيرفر">
            <i className={loading ? 'animate-spin' : undefined}><Icon name="refresh" /></i>
            {loading ? 'جاري التحميل...' : 'تحديث'}
          </button>
        )}
      </div>

      <p className="ops-notice">
        {hasAuth ? 'متصل بالخادم · بيانات حية' : 'غير متاح حاليًا'}
      </p>
      {loadError && <div className="ops-form-error" role="alert">{loadError}</div>}

      <PartoFlightPanel flightStatus={flightStatus} />

      <div className="ops-stats" style={{ marginBottom: 20 }}>
        <div className="ops-stat"><span>مزوّدو الطيران</span><strong>{counts.total}</strong></div>
        <div className="ops-stat"><span>المفعّلون حاليًا</span><strong>{counts.enabled}</strong></div>
        <div className="ops-stat">
          <span>غير متصل / معطّل</span>
          <strong style={{ color: counts.offline > 0 ? 'var(--c-924b42)' : 'inherit' }}>{counts.offline}</strong>
        </div>
        <div className="ops-stat">
          <span>صحة النظام</span>
          <strong>{serviceHealth?.status === 'ok' ? 'متاح' : 'غير متاح حاليًا'}</strong>
        </div>
        <div className="ops-stat">
          <span>حالة الطيران من الخادم</span>
          <strong>{flightStatus ? (flightsEnabled ? 'مفعّلة' : 'غير متاح حاليًا') : 'غير متاح حاليًا'}</strong>
        </div>
      </div>

      <section className="panel ops-card">
        <div className="ops-toolbar" style={{ padding: '16px 20px', borderBottom: '1px solid var(--border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
          <label className="ops-search" style={{ display: 'flex', alignItems: 'center', gap: 8, flex: 1, maxWidth: 400, background: 'var(--c-f7f9f3)', border: '1px solid var(--c-e2e9da)', borderRadius: 7, padding: '7px 12px' }}>
            <i data-icon="search"><Icon name="search" /></i>
            <input
              type="search"
              placeholder="ابحث باسم المزوّد أو القناة..."
              value={searchQuery}
              onChange={(e) => onSearchChange?.(e.target.value)}
              style={{ border: 0, background: 'none', outline: 0, width: '100%', font: 'inherit', fontSize: 12, color: 'var(--green)' }}
            />
          </label>
          <div style={{ display: 'flex', gap: 8 }}>
            <select value={filter} onChange={(e) => setFilter(e.target.value)} style={{ padding: '6px 10px', borderRadius: 6, border: '1px solid var(--border)', background: 'var(--c-ffffff)', fontSize: 12 }}>
              <option value="all">كل الحالات</option>
              <option value="enabled">المفعّلون فقط</option>
              <option value="disabled">المتوقفون فقط</option>
            </select>
          </div>
        </div>

        <div className="table-scroll">
          {loading ? (
            <TableSkeleton
              tableClassName="ops-table pops-table"
              headers={['المزوّد', 'حالة الاتصال', 'التشغيل', 'الأولوية', 'الحجوزات', 'الإجراءات']}
              rows={5}
              label="جاري تحميل مزوّدي الطيران وحالة الربط من الخادم..."
            />
          ) : !hasAuth ? (
            <div className="empty-state" style={{ padding: 40, textAlign: 'center' }}>
              <strong>غير متاح حاليًا</strong>
            </div>
          ) : filteredRows.length > 0 ? (
            <table className="ops-table pops-table">
              <thead>
                <tr>
                  <th>المزوّد</th>
                  <th>حالة الاتصال</th>
                  <th>التشغيل</th>
                  <th>الأولوية</th>
                  <th>الحجوزات</th>
                  <th>الإجراءات</th>
                </tr>
              </thead>
              <tbody>
                {filteredRows.map((row) => {
                  const conn = getConnection(row);
                  const enabled = isEnabled(row);
                  const rowBookings = bookings.filter((b) => b.providerId === row.id);
                  return (
                    <tr key={row.id}>
                      <td>
                        <div className="pops-person">
                          <span>{row.name.charAt(0)}</span>
                          <div>
                            <strong>{row.name}</strong>
                            <small>
                              {getChannel(row)} · {row.environment === 'production' ? 'بيئة إنتاج' : row.environment === 'test' ? 'بيئة اختبار' : 'البيئة غير محددة'}
                            </small>
                          </div>
                        </div>
                      </td>
                      <td>
                        <span className={`pops-connection ${conn}`}>
                          <span></span>
                          {connectionLabels[conn] || conn}
                        </span>
                      </td>
                      <td>
                        <button
                          type="button"
                          className={`pops-switch ${enabled ? 'is-on' : ''}`}
                          role="switch"
                          aria-checked={enabled}
                          disabled={row.status !== 'published'}
                          onClick={() => handleToggle(row.id, enabled)}
                          title={row.status !== 'published' ? 'انشر المزوّد من إدارة الخدمات أولًا' : undefined}
                        >
                          <span></span>
                        </button>
                        <small className="pops-sub">
                          {row.status === 'published' ? (enabled ? 'مفعّل' : 'موقوف') : 'مؤرشف'}
                        </small>
                      </td>
                      <td><strong>{row.priority ?? '—'}</strong></td>
                      <td>{rowBookings.length}</td>
                      <td>
                        <div className="pops-actions" style={{ display: 'flex', gap: 6 }}>
                          <button type="button" className="quiet-button" onClick={() => openDetail(row.id)}>التشغيل والحالة</button>
                          <button type="button" className="quiet-button" onClick={() => openConfig(row.id)}>الإعدادات</button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          ) : (
            <div className="empty-state" style={{ padding: 40, textAlign: 'center' }}>
              <i data-icon="search"><Icon name="search" /></i>
              <strong>لا توجد سجلات مطابقة</strong>
              <p>تأكد من وجود مزوّدي طيران منشورين في إدارة المزوّدين.</p>
            </div>
          )}
        </div>

        <div className="table-footer">
          <span>{filteredRows.length} من {flightProviders.length} مزوّدين · الأولوية 1 هي الأعلى</span>
        </div>
      </section>

      {configDrawer.open && activeProvider && (
        <Drawer open={configDrawer.open} onClose={() => setConfigDrawer({ open: false, providerId: '' })} eyebrow="إعدادات المزوّد · الخادم" title="إعدادات تشغيل المزوّد">
          <form className="pops-form" onSubmit={handleSaveConfig}>
            <div className="pops-profile" style={{ display: 'flex', gap: 12, alignItems: 'center', marginBottom: 16 }}>
              <span style={{ width: 40, height: 40, borderRadius: 8, background: 'var(--c-eaf0e2)', display: 'grid', placeItems: 'center', color: 'var(--green)' }}>
                <Icon name="plane" />
              </span>
              <div>
                <h3 style={{ margin: 0, fontSize: 16 }}>{activeProvider.name}</h3>
                <p style={{ margin: 0, fontSize: 12, color: 'var(--muted)' }}>{getChannel(activeProvider)} · متصل بالخادم</p>
              </div>
            </div>
            {drawerError && <div className="form-error" role="alert" style={{ marginBottom: 14 }}>{drawerError}</div>}
            <div className="ops-form-grid" style={{ marginBottom: 16 }}>
              <label className="ops-field">
                <span>أولوية الاختيار<span className="required-mark">*</span></span>
                <NumberInput allowDecimals={false} min="1" max="100" value={cfgPriority} onChange={(e) => setCfgPriority(e.target.value)} required disabled={savingConfig} />
              </label>
              <label className="ops-field">
                <span>البيئة</span>
                <select value={cfgEnv} onChange={(e) => setCfgEnv(e.target.value)} disabled={savingConfig}>
                  <option value="test">اختبار (Test)</option>
                  <option value="production">إنتاج (Production)</option>
                </select>
              </label>
            </div>
            <p className="ops-note" style={{ marginBottom: 16 }}>
              الأولوية والبيئة تُحفظان على الخادم. المزوّد البديل غير متاح حاليًا من الخادم، فلا يُحفظ ولا يُستخدم.
            </p>
            <div className="pops-form-actions" style={{ display: 'flex', gap: 10 }}>
              <button type="submit" className="button primary" disabled={savingConfig}>
                <i><Icon name="check" /></i>
                {savingConfig ? 'جاري الحفظ...' : 'حفظ الإعدادات'}
              </button>
              <button type="button" className="button secondary" onClick={() => setConfigDrawer({ open: false, providerId: '' })} disabled={savingConfig}>إلغاء</button>
            </div>
          </form>
        </Drawer>
      )}

      {detailDrawer.open && activeProvider && (
        <Drawer open={detailDrawer.open} onClose={() => setDetailDrawer({ open: false, providerId: '' })} eyebrow="حالة الربط من الخادم" title={`${activeProvider.name} · التشغيل والحالة`}>
          <p className="ops-note" style={{ marginBottom: 12 }}>
            حالة الاتصال من الخادم: <strong>{connectionLabels[getConnection(activeProvider)] || getConnection(activeProvider)}</strong>
          </p>
          <p className="ops-note" style={{ marginBottom: 12 }}>
            البحث والحجز وإصدار التذاكر غير متاحة حاليًا حتى يفعّل الخادم خدمة الطيران.
          </p>
          <button type="button" className="button secondary" onClick={checkFlightStatus}>
            فحص حالة الربط من الخادم
          </button>
          {statusCheck && <p className="ops-note" role="status" style={{ marginTop: 12 }}>{statusCheck}</p>}
          <section className="ops-section" style={{ marginTop: 20 }}>
            <h3>سجل العمليات</h3>
            <p className="pops-note">غير متاح حاليًا من الخادم.</p>
          </section>
        </Drawer>
      )}
    </div>
  );
}

export default ProviderOpsPage;
