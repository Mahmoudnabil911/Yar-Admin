import React, { useState, useMemo, useEffect } from 'react';
import { usePrefs } from '../../i18n/prefs';
import { errorText } from '../../i18n/errorText';
import { pricingEngine as E } from '../../services/models';
import { Icon } from '../../components/ui/Icon';
import { NumberInput } from '../../components/ui/NumberInput';
import { isAuthenticated } from '../../services/api/authApi';
import { pricingApi } from '../../services/api/pricingApi';

const currencyLabels = { IQD: 'د.ع', USD: '$' };

function money(value, currency) {
  return `${new Intl.NumberFormat('en-US', {
    minimumFractionDigits: currency === 'USD' ? 2 : 0,
    maximumFractionDigits: currency === 'USD' ? 2 : 0,
  }).format(value)} ${currencyLabels[currency] || ''}`;
}

export default function PricingSimulator({ rules, providers }) {
  const { lang } = usePrefs();
  const [sim, setSim] = useState({
    cost: '100000',
    service: 'flight',
    providerId: 'all',
    currency: 'IQD',
    date: E.today(),
    ...E.normalizeFlightScope(),
  });

  const hasAuth = isAuthenticated();
  const [serverPreview, setServerPreview] = useState(null);
  const [serverPreviewError, setServerPreviewError] = useState('');
  // Explicit selling base (USD) for the server pricing-preview. This is the
  // selling price before conversion per the schema, NOT the supplier cost
  // used by the local simulation above.
  const [sellingBaseUsd, setSellingBaseUsd] = useState('');

  const availableProviders = useMemo(() => {
    return providers.filter(
      p => p.status === 'published' && p.operatingEnabled !== false && p.serviceType === sim.service
    );
  }, [providers, sim.service]);

  // If selected provider is not available for chosen service, reset to 'all'
  const effectiveProviderId = useMemo(() => {
    if (sim.providerId === 'all') return 'all';
    return availableProviders.some(p => p.id === sim.providerId) ? sim.providerId : 'all';
  }, [sim.providerId, availableProviders]);

  const calculationRules = useMemo(() => {
    return rules.filter(rule => !E.validate(rule, rules, providers));
  }, [rules, providers]);

  const result = useMemo(() => {
    if (sim.cost.trim() === '') return null;
    const numCost = Number(sim.cost);
    if (!Number.isFinite(numCost) || numCost < 0) {
      return { error: 'أدخل تكلفة صالحة للمزوّد أكبر من أو تساوي صفر.' };
    }
    try {
      return E.calculate(
        calculationRules,
        { ...sim, providerId: effectiveProviderId, cost: numCost },
        providers
      );
    } catch (err) {
      return { error: errorText(err, lang, 'راجع تكلفة المزوّد والخدمة والعملة وتاريخ الاختبار.') };
    }
  }, [calculationRules, sim, effectiveProviderId, providers]);

  // Call API 116 pricing-preview only with an explicitly entered selling
  // base in USD. The local simulation's supplier cost is never sent as
  // selling_base_usd.
  useEffect(() => {
    if (!hasAuth) return;
    const base = Number(sellingBaseUsd);
    if (sellingBaseUsd.trim() === '' || !Number.isFinite(base) || base < 0) {
      setServerPreview(null);
      setServerPreviewError('');
      return;
    }
    const timer = setTimeout(() => {
      const supplierId = effectiveProviderId !== 'all' && /^\d+$/.test(effectiveProviderId) ? Number(effectiveProviderId) : undefined;
      pricingApi
        .previewPrice({
          service_type: sim.service,
          selling_base_usd: base,
          ...(supplierId ? { supplier_id: supplierId } : {}),
        })
        .then(data => {
          setServerPreview(data);
          setServerPreviewError('');
        })
        .catch(err => {
          setServerPreview(null);
          setServerPreviewError(errorText(err, lang, 'تعذرت معاينة السعر من الخادم.'));
        });
    }, 350);
    return () => clearTimeout(timer);
  }, [hasAuth, sellingBaseUsd, sim.service, effectiveProviderId]);

  const handleServiceChange = e => {
    const nextService = e.target.value;
    setSim(s => ({
      ...s,
      service: nextService,
      providerId: 'all',
      ...(nextService !== 'flight' ? E.normalizeFlightScope() : {}),
    }));
  };

  const handleCurrencyChange = e => {
    const nextCurrency = e.target.value;
    setSim(s => ({
      ...s,
      currency: nextCurrency,
      cost: nextCurrency === 'USD' ? '100' : '100000',
    }));
  };

  return (
    <aside className="panel pr-simulator" aria-labelledby="pr-simulator-title">
      <div className="pr-sim-heading">
        <span className="pr-sim-icon">
          <Icon name="receipt" />
        </span>
        <div>
          <h2 id="pr-simulator-title">جرّب السعر · محاكاة محلية</h2>
          <p>حساب محلي في هذا المتصفح على القواعد المحمّلة؛ ليست نتيجة من الخادم ولا قواعد حية.</p>
        </div>
      </div>

      <div className="pr-sim-grid">
        <label className="pr-field pr-wide" htmlFor="pr-sim-cost">
          <span>تكلفة المزوّد (للمحاكاة المحلية فقط)</span>
          <div className="pr-cost-input">
            <NumberInput
              id="pr-sim-cost"
              min={0}
              value={sim.cost}
              onChange={e => setSim(s => ({ ...s, cost: e.target.value }))}
            />
            <span>{currencyLabels[sim.currency]}</span>
          </div>
        </label>

        <label className="pr-field" htmlFor="pr-sim-service">
          <span>الخدمة</span>
          <select id="pr-sim-service" value={sim.service} onChange={handleServiceChange}>
            {Object.entries(E.services)
              .filter(([k]) => k !== 'all')
              .map(([k, label]) => (
                <option key={k} value={k}>
                  {label}
                </option>
              ))}
          </select>
        </label>

        <label className="pr-field" htmlFor="pr-sim-currency">
          <span>العملة</span>
          <select id="pr-sim-currency" value={sim.currency} onChange={handleCurrencyChange}>
            <option value="IQD">دينار عراقي · IQD</option>
            <option value="USD">دولار أمريكي · USD</option>
          </select>
        </label>

        <label className="pr-field pr-wide" htmlFor="pr-sim-provider">
          <span>المزوّد</span>
          <select
            id="pr-sim-provider"
            value={effectiveProviderId}
            onChange={e => setSim(s => ({ ...s, providerId: e.target.value }))}
          >
            <option value="all">جميع المزوّدين</option>
            {availableProviders.map(p => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </label>

        {hasAuth && sim.service === 'flight' && (
          <p className="pr-date-note pr-wide" role="note">
            قواعد الخادم لا تدعم تضييق الطيران بمسار أو شركة أو مقصورة، لذلك لا تظهر هذه الحقول هنا؛ المحاكاة المحلية على كل الطيران.
          </p>
        )}

        {!hasAuth && sim.service === 'flight' && (
          <div className="pr-form-grid pr-wide">
            <p className="pr-date-note pr-wide">
              نطاق الطيران اختياري في المحاكاة المحلية فقط. الحقل الفارغ يشمل جميع القيم؛ المسار اتجاهي، ولا يُستعلم عن شركات الطيران عبر API.
            </p>
            <label className="pr-field" htmlFor="pr-sim-routeFrom">
              <span>مدينة المغادرة</span>
              <select
                id="pr-sim-routeFrom"
                value={sim.routeFrom || ''}
                onChange={e => setSim(s => ({ ...s, routeFrom: e.target.value }))}
              >
                <option value="">كل المدن</option>
                {Object.entries(E.routeCities).map(([code, city]) => (
                  <option key={code} value={code}>
                    {city} · {code}
                  </option>
                ))}
              </select>
            </label>

            <label className="pr-field" htmlFor="pr-sim-routeTo">
              <span>مدينة الوصول</span>
              <select
                id="pr-sim-routeTo"
                value={sim.routeTo || ''}
                onChange={e => setSim(s => ({ ...s, routeTo: e.target.value }))}
              >
                <option value="">كل المدن</option>
                {Object.entries(E.routeCities).map(([code, city]) => (
                  <option key={code} value={code}>
                    {city} · {code}
                  </option>
                ))}
              </select>
            </label>

            <label className="pr-field" htmlFor="pr-sim-carrier">
              <span>رمز شركة الطيران</span>
              <input
                id="pr-sim-carrier"
                type="text"
                dir="ltr"
                maxLength="24"
                placeholder="مثال: IA"
                value={sim.carrier || ''}
                onChange={e => setSim(s => ({ ...s, carrier: e.target.value.toUpperCase() }))}
              />
              <small>أحرف إنجليزية وأرقام فقط، حتى 12 خانة.</small>
            </label>

            <label className="pr-field" htmlFor="pr-sim-cabin">
              <span>المقصورة</span>
              <select
                id="pr-sim-cabin"
                value={sim.cabin || ''}
                onChange={e => setSim(s => ({ ...s, cabin: e.target.value }))}
              >
                <option value="">كل المقصورات</option>
                {Object.entries(E.cabins).map(([k, label]) => (
                  <option key={k} value={k}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
          </div>
        )}

        <label className="pr-field pr-wide" htmlFor="pr-sim-date">
          <span>تاريخ الاختبار · توقيت بغداد</span>
          <input
            id="pr-sim-date"
            type="date"
            value={sim.date}
            onChange={e => setSim(s => ({ ...s, date: e.target.value }))}
          />
        </label>
      </div>

      <div className="pr-result" aria-live="polite" aria-atomic="true">
        {sim.cost.trim() === '' ? (
          <p className="pr-sim-empty">أدخل تكلفة المزوّد لعرض نتيجة الحساب.</p>
        ) : result?.error ? (
          <div className="pr-error" role="alert">
            {result.error}
          </div>
        ) : result ? (
          <>
            <div className="pr-breakdown">
              <div className="pr-breakdown-line">
                <span>تكلفة المزوّد</span>
                <strong>
                  <bdi>{money(result.cost, sim.currency)}</bdi>
                </strong>
              </div>
              <div className="pr-breakdown-line plus">
                <span>إضافة هامش الربح</span>
                <strong>
                  <bdi>{money(result.markupAmount, sim.currency)}</bdi>
                </strong>
              </div>
              <div className="pr-breakdown-line">
                <span>السعر الأصلي</span>
                <strong>
                  <bdi>{money(result.original, sim.currency)}</bdi>
                </strong>
              </div>
              <div className="pr-breakdown-line minus">
                <span>الخصم الفعلي</span>
                <strong>
                  <bdi>{money(result.discountAmount, sim.currency)}</bdi>
                </strong>
              </div>
              <div className="pr-breakdown-line total">
                <span>السعر النهائي</span>
                <strong>
                  <bdi>{money(result.final, sim.currency)}</bdi>
                </strong>
              </div>
              <div className={`pr-breakdown-line ${result.net < 0 ? 'negative' : 'net'}`}>
                <span>الهامش بعد الخصم</span>
                <strong>
                  <bdi>{money(result.net, sim.currency)}</bdi>
                </strong>
              </div>
            </div>

            <div className="pr-applied">
              <p>
                <span>هامش الربح:</span> {result.markupRule?.name || 'لم تطابق قاعدة سارية'}
              </p>
              <p>
                <span>الخصم:</span> {result.discountRule?.name || 'لم تطابق قاعدة سارية'}
              </p>
            </div>

            <div className="pr-customer-preview">
              <span className="pr-preview-label">معاينة السعر للمسافر</span>
              <div className="pr-preview-price">
                {result.discountAmount > 0 && (
                  <>
                    <del>
                      <bdi>{money(result.original, sim.currency)}</bdi>
                    </del>
                    <span className="pr-discount-badge">
                      خصم{' '}
                      {result.original > 0
                        ? new Intl.NumberFormat('en-US', { maximumFractionDigits: 1 }).format(
                            (result.discountAmount / result.original) * 100
                          )
                        : 0}
                      %
                    </span>
                  </>
                )}
                <strong>
                  <bdi>{money(result.final, sim.currency)}</bdi>
                </strong>
              </div>
              <small>قيمة توضيحية من المحاكاة المحلية في هذا المتصفح؛ ليست نتيجة من الخادم.</small>
            </div>

            {result.belowCost && (
              <div className="pr-warning" role="status">
                <Icon name="clock" />
                <div>
                  <strong>السعر النهائي أقل من تكلفة المزوّد</strong>
                  <p>الخصم ينتج خسارة في هذه الحالة. راجع القاعدة قبل استخدامها في نظام فعلي.</p>
                </div>
              </div>
            )}

            {result.discountExceeded && (
              <p className="pr-limit-note">
                قيمة الخصم تتجاوز السعر الأصلي؛ اقتُصر الخصم الفعلي على قيمة السعر ليبقى السعر النهائي صفرًا.
              </p>
            )}
          </>
        ) : null}
      </div>

      {hasAuth && (
        <div className="pr-server-preview">
          <h3>معاينة الخادم · pricing-preview</h3>
          <label className="pr-field pr-wide" htmlFor="pr-sim-selling-base">
            <span>سعر البيع الأساسي بالدولار قبل التحويل · selling_base_usd</span>
            <NumberInput
              id="pr-sim-selling-base"
              min={0}
              value={sellingBaseUsd}
              onChange={e => setSellingBaseUsd(e.target.value)}
              placeholder="0.00"
            />
          </label>
          <small>
            هذا سعر بيع أساسي بالدولار كما تعرّفه سكيما الخادم، وليس تكلفة المزوّد المستخدمة في المحاكاة المحلية أعلاه؛
            لا يُرسل للخادم إلا الرقم الذي تكتبه هنا صراحة، مع الخدمة والمزوّد المختارين.
          </small>
          {serverPreviewError && (
            <div className="pr-error" role="alert">
              {serverPreviewError}
            </div>
          )}
          {serverPreview && (
            <div className="pr-breakdown" aria-live="polite">
              {Number.isFinite(Number(serverPreview.amount_iqd)) && (
                <div className="pr-breakdown-line total">
                  <span>نتيجة معاينة الخادم</span>
                  <strong>
                    <bdi>{money(Number(serverPreview.amount_iqd), serverPreview.currency || 'IQD')}</bdi>
                  </strong>
                </div>
              )}
              {(typeof serverPreview.fx_rate === 'number' || typeof serverPreview.fx_rate === 'string') && (
                <div className="pr-breakdown-line">
                  <span>سعر الصرف المستخدم عند الخادم</span>
                  <strong>
                    <bdi>{serverPreview.fx_rate}</bdi>
                  </strong>
                </div>
              )}
              {typeof serverPreview.fx_date === 'string' && serverPreview.fx_date && (
                <div className="pr-breakdown-line">
                  <span>تاريخ سعر الصرف عند الخادم</span>
                  <strong>
                    <bdi>{serverPreview.fx_date}</bdi>
                  </strong>
                </div>
              )}
              {serverPreview.preview_only === true && <small>معاينة فقط من الخادم؛ لم يُحفظ أي سعر.</small>}
            </div>
          )}
        </div>
      )}

      <p className="pr-sim-footnote">
        في المحاكاة المحلية تُستثنى القواعد التي تحتاج مراجعة من الحساب، ولا يوجد تحويل عملات؛ تُستخدم قواعد العملة المختارة فقط، دون مزامنة مع
        أسعار المزوّد أو تطبيق المسافرين.
      </p>
    </aside>
  );
}

