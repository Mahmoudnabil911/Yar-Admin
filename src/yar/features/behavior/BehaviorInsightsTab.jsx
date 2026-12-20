import React, { useState, useEffect, useCallback } from 'react';
import { audienceApi } from '../../services/api/audienceApi';
import { errorText } from '../../i18n/errorText';
import { usePrefs } from '../../i18n/prefs';
import { Icon } from '../../components/ui/Icon';

const count = (value) => new Intl.NumberFormat('en-US').format(value);

function scalarNumber(value) {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.trim() !== '' && Number.isFinite(Number(value))) return Number(value);
  return null;
}

function entryCount(value) {
  const direct = scalarNumber(value);
  if (direct !== null) return direct;
  if (value && typeof value === 'object') {
    for (const key of ['count', 'total', 'events', 'value', 'sessions']) {
      const nested = scalarNumber(value[key]);
      if (nested !== null) return nested;
    }
  }
  return null;
}

function recordRows(value) {
  if (Array.isArray(value)) {
    return value.flatMap((item) => {
      if (!item || typeof item !== 'object') return [];
      const label = item.section || item.name || item.key || item.label || item.event;
      const total = entryCount(item);
      return label && total !== null ? [{ label: String(label), total }] : [];
    });
  }
  if (value && typeof value === 'object') {
    return Object.entries(value).flatMap(([label, item]) => {
      const total = entryCount(item);
      return total !== null ? [{ label, total }] : [];
    });
  }
  return [];
}

/**
 * API 118 aggregate behavior report. The collection documents only
 * sample_size, sample_limited, event_counts, top_sections and
 * synthetic_data, with no filter parameters, so this tab renders exactly
 * those server fields and nothing else.
 */
export default function BehaviorInsightsTab() {
  const { lang } = usePrefs();
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      setReport(await audienceApi.getBehaviorReport());
    } catch (err) {
      setReport(null);
      setError(errorText(err, lang, 'تعذر جلب تقرير سلوك المستخدمين من الخادم.'));
    } finally {
      setLoading(false);
    }
  }, [lang]);

  useEffect(() => {
    load();
  }, [load]);

  const sampleSize = scalarNumber(report?.sample_size);
  const eventRows = recordRows(report?.event_counts).sort((a, b) => b.total - a.total);
  const sectionRows = recordRows(report?.top_sections).sort((a, b) => b.total - a.total);
  const unavailable = !loading && (!report || report.synthetic_data === true);

  return (
    <div className="bh-page">
      <div className="bh-heading">
        <div>
          <div className="bh-eyebrow">افهم الطلب قبل ترتيب عروضك</div>
          <h2>الطلب والاهتمامات</h2>
          <p>تقرير سلوك مجمّع من الخادم (API 118) دون مرشحات.</p>
        </div>
        <button type="button" className="button secondary" onClick={load} disabled={loading}>
          <Icon name="refresh" />
          {loading ? 'جاري التحميل...' : 'تحديث'}
        </button>
      </div>

      {loading ? (
        <p role="status" className="bh-empty">جاري تحميل تقرير السلوك من الخادم...</p>
      ) : unavailable ? (
        <div className="bh-empty" role="status">
          <Icon name="chart" />
          <strong>غير متاح حاليًا</strong>
          <p>{error || 'تقرير السلوك غير متاح حاليًا من الخادم.'}</p>
        </div>
      ) : (
        <>
          <div className="bh-metrics">
            <article className="bh-metric">
              <div><span>حجم العينة</span><Icon name="users" /></div>
              <strong><bdi>{sampleSize === null ? '—' : count(sampleSize)}</bdi></strong>
              <p>{report.sample_limited === true ? 'العينة محدودة من الخادم' : 'كما أرسلها الخادم'}</p>
            </article>
            <article className="bh-metric">
              <div><span>أنواع الأحداث</span><Icon name="layers" /></div>
              <strong><bdi>{count(eventRows.length)}</bdi></strong>
              <p>من تقرير الخادم المجمّع</p>
            </article>
            <article className="bh-metric">
              <div><span>الأقسام المسجلة</span><Icon name="map" /></div>
              <strong><bdi>{count(sectionRows.length)}</bdi></strong>
              <p>من تقرير الخادم المجمّع</p>
            </article>
          </div>

          <div className="bh-tables">
            <section className="panel bh-panel">
              <div className="bh-panel-heading">
                <div>
                  <h3>عدد الأحداث</h3>
                  <p>أعداد مجمّعة من الخادم، دون أحداث عملاء خام.</p>
                </div>
                <span className="bh-row-count">{`${count(eventRows.length)} بند`}</span>
              </div>
              {eventRows.length ? (
                <div className="bh-table-scroll" role="region" aria-label="عدد الأحداث" tabIndex="0">
                  <table className="bh-table">
                    <thead><tr><th scope="col">الحدث</th><th scope="col">العدد</th></tr></thead>
                    <tbody>
                      {eventRows.map((row) => (
                        <tr key={row.label}>
                          <th scope="row"><span className="bh-cell-label"><bdi>{row.label}</bdi></span></th>
                          <td><bdi>{count(row.total)}</bdi></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="bh-empty">
                  <strong>لا توجد بيانات أحداث من الخادم</strong>
                  <p>غير متاح حاليًا.</p>
                </div>
              )}
            </section>

            <section className="panel bh-panel">
              <div className="bh-panel-heading">
                <div>
                  <h3>أهم الأقسام</h3>
                  <p>ترتيب الأقسام كما أرسله الخادم.</p>
                </div>
                <span className="bh-row-count">{`${count(sectionRows.length)} بند`}</span>
              </div>
              {sectionRows.length ? (
                <div className="bh-table-scroll" role="region" aria-label="أهم الأقسام" tabIndex="0">
                  <table className="bh-table">
                    <thead><tr><th scope="col">القسم</th><th scope="col">العدد</th></tr></thead>
                    <tbody>
                      {sectionRows.map((row) => (
                        <tr key={row.label}>
                          <th scope="row"><span className="bh-cell-label"><bdi>{row.label}</bdi></span></th>
                          <td><bdi>{count(row.total)}</bdi></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="bh-empty">
                  <strong>لا توجد بيانات أقسام من الخادم</strong>
                  <p>غير متاح حاليًا.</p>
                </div>
              )}
            </section>
          </div>
        </>
      )}
    </div>
  );
}
