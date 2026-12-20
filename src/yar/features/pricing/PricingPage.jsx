import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { usePrefs } from '../../i18n/prefs';
import { errorText } from '../../i18n/errorText';
import { pricingStorage } from '../../services/storage/pricingStorage';
import { catalogStorage } from '../../services/storage/catalogStorage';
import { pricingEngine as E } from '../../services/models';
import { Icon } from '../../components/ui/Icon';
import { ListRowsSkeleton } from '../../components/ui/Skeleton';
import Drawer from '../../components/ui/Drawer';
import { useToast } from '../../components/ui/Toast';
import PricingSimulator from './PricingSimulator';
import PricingRuleModal from './PricingRuleModal';
import { isAuthenticated } from '../../services/api/authApi';
import { pricingApi } from '../../services/api/pricingApi';
import { suppliersApi } from '../../services/api/suppliersApi';

const kindLabels = { markup: 'هامش ربح', discount: 'خصم' };
const statusLabels = { active: 'سارية', disabled: 'متوقفة', scheduled: 'مجدولة', expired: 'منتهية', 'needs-review': 'تحتاج مراجعة' };
const currencyLabels = { IQD: 'د.ع', USD: '$' };
const OPEN_END_SENTINEL = '2099-12-31';

function money(value, currency) {
  return `${new Intl.NumberFormat('en-US', {
    minimumFractionDigits: currency === 'USD' ? 2 : 0,
    maximumFractionDigits: currency === 'USD' ? 2 : 0,
  }).format(value)} ${currencyLabels[currency] || ''}`;
}

function ruleValue(rule) {
  const percent = rule.mode === 'percent' ? Number(rule.value) || 0 : Number(rule.percentValue) || 0;
  const fixed = rule.mode === 'fixed' ? Number(rule.value) || 0 : Number(rule.fixedValue) || 0;
  const parts = [];
  if (percent) parts.push(`${new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 }).format(percent)}%`);
  if (fixed) parts.push(money(fixed, rule.currency));
  return parts.length ? parts.join(' + ') : '0%';
}

function comparable(value) {
  return String(value).toLowerCase().replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي');
}

function dateText(rule) {
  if (!rule.startDate && !rule.endDate) return 'دون حد زمني';
  if (!rule.startDate) return `حتى ${rule.endDate}`;
  if (!rule.endDate) return `من ${rule.startDate}`;
  return `${rule.startDate} ← ${rule.endDate}`;
}

function mapServerRule(item) {
  const hasFixed = Number(item.fixed_iqd || 0) > 0 && Number(item.percent || 0) === 0;
  const startDate = item.date_from && String(item.date_from) !== 'false' ? String(item.date_from) : '';
  const rawEnd = item.date_to && String(item.date_to) !== 'false' ? String(item.date_to) : '';
  const endDate = rawEnd === OPEN_END_SENTINEL ? '' : rawEnd;

  return {
    id: String(item.id),
    kind: item.kind === 'discount' ? 'discount' : 'markup',
    name: item.name || '',
    service: item.service_type || 'all',
    providerId: item.supplier_id ? String(item.supplier_id) : 'all',
    currency: 'IQD',
    mode: hasFixed ? 'fixed' : 'percent',
    value: hasFixed ? Number(item.fixed_iqd || 0) : Number(item.percent || 0),
    // A server rule can carry BOTH percent and fixed_iqd; keep both so
    // editing one never silently zeroes the other.
    percentValue: Number(item.percent || 0),
    fixedValue: Number(item.fixed_iqd || 0),
    startDate,
    endDate,
    enabled: item.active !== false,
    priority: item.priority != null ? Number(item.priority) : 10,
    routeFrom: '',
    routeTo: '',
    carrier: '',
    cabin: '',
  };
}

function mapServerSupplier(sup) {
  return {
    id: String(sup.id),
    name: sup.name || `مورّد #${sup.id}`,
    // A supplier without a service type stays untyped; never assume 'flight'.
    serviceType: sup.service_type || '',
    status: sup.active === false ? 'archived' : 'published',
    operatingEnabled: sup.operating_enabled !== false,
  };
}

export default function PricingPage() {
  const { showToast } = useToast();
  const { lang } = usePrefs();
  const hasAuth = isAuthenticated();
  const [tick, setTick] = useState(0);

  // Live backend state
  const [remoteRules, setRemoteRules] = useState([]);
  const [remoteProviders, setRemoteProviders] = useState([]);
  const [loading, setLoading] = useState(hasAuth);
  const [saving, setSaving] = useState(false);
  const [deletedRemoteIds, setDeletedRemoteIds] = useState(() => new Set());
  const [lastDeletedRemote, setLastDeletedRemote] = useState(null);

  const loadBackendData = useCallback(async () => {
    if (!isAuthenticated()) return;
    setLoading(true);
    try {
      const [rulesRes, supRes] = await Promise.all([
        pricingApi.listCommercialRules(100, 0),
        suppliersApi.listAdminSuppliers().catch((err) => {
          showToast({ ar: 'تعذر تحميل قائمة المورّدين من الخادم؛ اختيارات المورّد قد تكون فارغة.', en: 'Could not load suppliers from the server; supplier choices may be empty.' }, 'error');
          return { items: [] };
        }),
      ]);
      setRemoteRules((rulesRes.items || []).map(mapServerRule));
      setRemoteProviders((supRes.items || []).map(mapServerSupplier));
    } catch (err) {
      showToast(errorText(err, lang, 'تعذر تحميل قواعد الأسعار من الخادم.'), 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    if (hasAuth) {
      loadBackendData();
      return undefined;
    }
    if (import.meta.env.MODE === 'test') {
      return pricingStorage.subscribe(() => setTick(t => t + 1));
    }
    return undefined;
  }, [hasAuth, loadBackendData]);

  const [tab, setTab] = useState('markup'); // 'markup' | 'discount'
  const [query, setQuery] = useState('');

  // Modals state
  const [modalOpen, setModalOpen] = useState(false);
  const [selectedRule, setSelectedRule] = useState(null);

  const [deleteDrawerOpen, setDeleteDrawerOpen] = useState(false);
  const [ruleToDelete, setRuleToDelete] = useState(null);

  const rules = useMemo(() => {
    if (hasAuth) {
      return remoteRules.filter(r => !deletedRemoteIds.has(r.id));
    }
    return import.meta.env.MODE === 'test' ? pricingStorage.getRules() : [];
  }, [hasAuth, remoteRules, deletedRemoteIds, tick]);

  const providers = useMemo(() => {
    if (hasAuth) return remoteProviders;
    return import.meta.env.MODE === 'test' ? catalogStorage.getRecords('providers') : [];
  }, [hasAuth, remoteProviders, tick]);

  const scopeText = rule => {
    const pName =
      rule.providerId === 'all'
        ? 'جميع المزوّدين'
        : providers.find(p => p.id === rule.providerId)?.name || 'مزوّد غير متاح';
    const sName = E.services[rule.service] || rule.service;
    const parts = [sName, pName, rule.currency];

    const scope = E.normalizeFlightScope(rule);
    if (scope.routeFrom || scope.routeTo) {
      parts.push(`${scope.routeFrom || 'أي مغادرة'} → ${scope.routeTo || 'أي وصول'}`);
    }
    if (scope.carrier) {
      parts.push(`شركة ${scope.carrier}`);
    }
    if (scope.cabin) {
      parts.push(E.cabins[scope.cabin] || scope.cabin);
    }
    return parts.join(' · ');
  };

  const filteredRules = useMemo(() => {
    const kindRules = rules.filter(r => r.kind === tab);
    const q = comparable(query);
    if (!q) return kindRules;
    return kindRules.filter(r =>
      comparable(`${r.name} ${scopeText(r)} ${dateText(r)}`).includes(q)
    );
  }, [rules, tab, query, providers]);

  const handleOpenAdd = () => {
    setSelectedRule({
      id: '',
      kind: tab,
      name: '',
      service: 'all',
      providerId: 'all',
      currency: 'IQD',
      mode: 'percent',
      value: '',
      startDate: '',
      endDate: '',
      priority: 10,
      enabled: true,
      routeFrom: '',
      routeTo: '',
      carrier: '',
      cabin: '',
    });
    setModalOpen(true);
  };

  const handleOpenEdit = r => {
    setSelectedRule(JSON.parse(JSON.stringify(r)));
    setModalOpen(true);
  };

  const handleSaveRule = async ruleRecord => {
    if (hasAuth) {
      // The commercial-rules schema has no route/carrier/cabin fields
      // (additionalProperties: false). Refuse to save instead of silently
      // broadening the rule to all flights.
      const flightScope = E.normalizeFlightScope(ruleRecord);
      if (flightScope.routeFrom || flightScope.routeTo || flightScope.carrier || flightScope.cabin) {
        showToast({ ar: 'نطاق المسار وشركة الطيران والمقصورة غير مدعوم في قواعد التسعير على الخادم، فلم تُحفظ القاعدة. احذف النطاق أو احفظ القاعدة على كل الطيران بوعي.', en: 'Route, airline and cabin scope is not supported in server pricing rules, so the rule was not saved. Remove the scope or knowingly save the rule for all flights.' }, 'error');
        return;
      }
      setSaving(true);
      try {
        const isUpdate = Boolean(ruleRecord.id && /^\d+$/.test(String(ruleRecord.id)));
        const payload = {
          name: String(ruleRecord.name || '').trim(),
          kind: ruleRecord.kind === 'discount' ? 'discount' : 'markup',
          service_type: ruleRecord.service || 'all',
          supplier_id: ruleRecord.providerId && ruleRecord.providerId !== 'all' ? Number(ruleRecord.providerId) : null,
          date_from: ruleRecord.startDate || E.today(),
          date_to: ruleRecord.endDate || OPEN_END_SENTINEL,
          percent: ruleRecord.mode === 'percent'
            ? Number(ruleRecord.value) || 0
            : Number(ruleRecord.percentValue) || 0,
          fixed_iqd: ruleRecord.mode === 'fixed'
            ? Number(ruleRecord.value) || 0
            : Number(ruleRecord.fixedValue) || 0,
          priority: Number(ruleRecord.priority),
          active: ruleRecord.enabled !== false,
        };

        if (isUpdate) {
          await pricingApi.updateCommercialRule(ruleRecord.id, payload);
        } else {
          await pricingApi.createCommercialRule(payload);
        }
        await loadBackendData();
        setModalOpen(false);
        showToast({ ar: 'حُفظت قاعدة التسعير على الخادم.', en: 'Pricing rule saved on the server.' });
      } catch (err) {
        showToast(errorText(err, lang, 'تعذر حفظ القاعدة على الخادم.'), 'error');
      } finally {
        setSaving(false);
      }
      return;
    }

    try {
      pricingStorage.saveRule(ruleRecord);
      setModalOpen(false);
      showToast({ ar: 'حُفظت قاعدة التسعير في هذا المتصفح.', en: 'Pricing rule saved in this browser.' });
    } catch (err) {
      showToast(errorText(err, lang, 'تعذر حفظ القاعدة.'), 'error');
    }
  };

  const handleToggle = async r => {
    if (hasAuth) {
      const next = !r.enabled;
      try {
        await pricingApi.updateCommercialRule(r.id, { active: next });
        setRemoteRules(prev => prev.map(item => (item.id === r.id ? { ...item, enabled: next } : item)));
        showToast(next ? { ar: 'فُعّلت القاعدة على الخادم.', en: 'Rule enabled on the server.' } : { ar: 'أُوقفت القاعدة على الخادم.', en: 'Rule disabled on the server.' });
      } catch (err) {
        showToast(errorText(err, lang, 'تعذر تحديث حالة القاعدة.'), 'error');
      }
      return;
    }

    try {
      pricingStorage.toggleRule(r.id);
      showToast(r.enabled ? { ar: 'أُوقفت القاعدة في المحاكاة.', en: 'Rule disabled in simulation.' } : { ar: 'فُعّلت القاعدة في المحاكاة.', en: 'Rule enabled in simulation.' });
    } catch (err) {
      showToast(errorText(err, lang), 'error');
    }
  };

  const handleDeleteConfirm = async () => {
    if (!ruleToDelete) return;
    if (hasAuth) {
      try {
        await pricingApi.updateCommercialRule(ruleToDelete.id, { active: false });
        setDeletedRemoteIds(prev => new Set(prev).add(ruleToDelete.id));
        setLastDeletedRemote(ruleToDelete);
        setDeleteDrawerOpen(false);
        showToast({ ar: 'أُرشفت قاعدة التسعير على الخادم. يمكنك التراجع.', en: 'Pricing rule archived on the server. You can undo.' });
      } catch (err) {
        showToast(errorText(err, lang, 'تعذر مسح القاعدة من الخادم.'), 'error');
      }
      return;
    }

    try {
      pricingStorage.deleteRule(ruleToDelete.id);
      setDeleteDrawerOpen(false);
      showToast({ ar: 'مُسحت قاعدة التسعير. يمكنك التراجع عن المسح.', en: 'Pricing rule deleted. You can undo the deletion.' });
    } catch (err) {
      showToast(errorText(err, lang), 'error');
    }
  };

  const handleRestore = async () => {
    if (hasAuth) {
      if (!lastDeletedRemote) return;
      try {
        await pricingApi.updateCommercialRule(lastDeletedRemote.id, { active: true });
        setDeletedRemoteIds(prev => {
          const next = new Set(prev);
          next.delete(lastDeletedRemote.id);
          return next;
        });
        setLastDeletedRemote(null);
        await loadBackendData();
        showToast({ ar: 'استُعيدت القاعدة على الخادم.', en: 'Rule restored on the server.' });
      } catch (err) {
        showToast(errorText(err, lang, 'تعذر استعادة القاعدة.'), 'error');
      }
      return;
    }

    try {
      pricingStorage.restoreDeleted();
      showToast({ ar: 'استُعيدت القاعدة كما كانت.', en: 'Rule restored as it was.' });
    } catch (err) {
      showToast(errorText(err, lang), 'error');
    }
  };

  const today = E.today();

  return (
    <div className="pr-page">
      <div className="page-heading pr-heading">
        <div>
          <div className="eyebrow">إدارة التسعير</div>
          <h1 id="pricing-title" tabIndex="-1">
            الأسعار والخصومات
          </h1>
          <p>نظّم هامش الربح والعروض حسب الخدمة والمزوّد، وراجع أثرها على السعر قبل اعتمادها في عملك.</p>
        </div>
        <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
          {hasAuth && (
            <button
              type="button"
              className="button secondary"
              onClick={loadBackendData}
              disabled={loading}
              title="تحديث البيانات من السيرفر"
            >
              <i className={loading ? 'animate-spin' : undefined}>
                <Icon name="refresh" />
              </i>
              {loading ? 'جاري التحميل...' : 'تحديث'}
            </button>
          )}
          <span className="pr-local-badge">
            <span className="tiny-dot green" />
            {hasAuth ? 'متصل بالخادم · بيانات حية' : 'محاكاة محفوظة في هذا المتصفح'}
          </span>
        </div>
      </div>

      <div className="pr-layout">
        {/* Rules Panel */}
        <section className="panel pr-rules-panel" aria-label="قواعد التسعير">
          {/* Tabs */}
          <div className="pr-tabs" role="tablist" aria-label="نوع قواعد التسعير">
            <button
              type="button"
              id="pr-tab-markup"
              role="tab"
              aria-selected={tab === 'markup'}
              className={tab === 'markup' ? 'selected' : ''}
              onClick={() => setTab('markup')}
            >
              <Icon name="wallet" />
              هوامش الربح
            </button>
            <button
              type="button"
              id="pr-tab-discount"
              role="tab"
              aria-selected={tab === 'discount'}
              className={tab === 'discount' ? 'selected' : ''}
              onClick={() => setTab('discount')}
            >
              <Icon name="tag" />
              الخصومات
            </button>
          </div>

          <div id="pr-rules-content" role="tabpanel">
            <div className="pr-toolbar">
              <div>
                <h2>قواعد التسعير</h2>
                <p>
                  {filteredRules.length} {tab === 'markup' ? 'قاعدة هامش ربح' : 'قاعدة خصم'}
                </p>
              </div>
              <button className="button primary" type="button" onClick={handleOpenAdd}>
                <Icon name="plus" />
                إضافة {kindLabels[tab]}
              </button>
            </div>

            <label className="pr-search">
              <Icon name="search" />
              <input
                type="search"
                aria-label="البحث في قواعد التسعير"
                placeholder="ابحث باسم القاعدة أو الخدمة أو المزوّد…"
                value={query}
                onChange={e => setQuery(e.target.value)}
              />
            </label>

            {!hasAuth && pricingStorage.notice && (
              <div className="pr-notice" role="status">
                {pricingStorage.notice}
              </div>
            )}

            {(hasAuth ? lastDeletedRemote : pricingStorage.deleted) && (
              <div className="pr-undo" role="status">
                <span>
                  مُسحت قاعدة «{hasAuth ? lastDeletedRemote.name : pricingStorage.deleted.rule.name}».
                </span>
                <button className="button secondary" type="button" onClick={handleRestore}>
                  التراجع عن المسح
                </button>
              </div>
            )}

            <div className="pr-rule-list">
              {loading ? (
                <ListRowsSkeleton count={5} rowHeight={76} />
              ) : filteredRules.length ? (
                filteredRules.map(r => {
                  const hasError = E.validate(r, rules, providers);
                  const statusKey = hasError ? 'needs-review' : E.status(r, today);
                  return (
                    <article key={r.id} className="pr-rule-row">
                      <span className="pr-rule-icon">
                        <Icon name={r.kind === 'markup' ? 'wallet' : 'tag'} />
                      </span>
                      <div className="pr-rule-copy">
                        <strong>{r.name}</strong>
                        <p>{scopeText(r)}</p>
                        <small>
                          <bdi>{dateText(r)}</bdi> · توقيت بغداد
                        </small>
                      </div>
                      <div className="pr-rule-value">
                        <strong>
                          <bdi>{ruleValue(r)}</bdi>
                        </strong>
                        <small>{r.mode === 'percent' ? 'نسبة مئوية' : 'مبلغ ثابت'}</small>
                      </div>
                      <span className={`pr-status ${statusKey}`}>{statusLabels[statusKey] || 'تحتاج مراجعة'}</span>
                      <div className="pr-rule-actions">
                        <div className="pr-action-buttons">
                          <button
                            className="pr-edit"
                            type="button"
                            onClick={() => handleOpenEdit(r)}
                            aria-label={`تعديل ${r.name}`}
                          >
                            <Icon name="layers" />
                            تعديل
                          </button>
                          <button
                            className="pr-edit pr-delete"
                            type="button"
                            onClick={() => {
                              setRuleToDelete(r);
                              setDeleteDrawerOpen(true);
                            }}
                            aria-label={`مسح ${r.name}`}
                          >
                            <Icon name="close" />
                            مسح
                          </button>
                        </div>
                        <button
                          type="button"
                          className={`pr-switch${r.enabled ? ' is-on' : ''}`}
                          role="switch"
                          aria-checked={r.enabled}
                          aria-label={`تفعيل ${r.name}`}
                          onClick={() => handleToggle(r)}
                        >
                          <span />
                        </button>
                      </div>
                    </article>
                  );
                })
              ) : (
                <div className="pr-empty">
                  <Icon name={tab === 'markup' ? 'wallet' : 'tag'} />
                  <strong>{query ? 'لا توجد قواعد مطابقة' : 'لا توجد قواعد في هذا القسم'}</strong>
                  <p>{query ? 'جرّب اسمًا أو نطاقًا آخر للبحث.' : 'أضف قاعدة وحدّد الخدمة والمزوّد والعملة.'}</p>
                </div>
              )}
            </div>
          </div>

          <div className="pr-scope-note">
            <Icon name="layers" />
            <p>
              {hasAuth
                ? 'قواعد الخادم تُنظَّم حسب الخدمة والمزوّد والأولوية وتواريخ الصلاحية فقط؛ لا يدعم الخادم تضييق قاعدة الطيران بمسار أو شركة طيران أو مقصورة، فأي قاعدة طيران هنا تسري على كل الطيران ضمن خدمتها ومزوّدها.'
                : 'محاكاة محلية: تُطبّق قاعدة واحدة للهامش وقاعدة واحدة للخصم: المزوّد المحدد أولًا، ثم الخدمة، ثم القاعدة العامة. داخل المستوى نفسه تتقدم القاعدة ذات الحقول المحددة الأكثر للمسار والشركة والمقصورة. يُمنع تعادل الأولوية في نطاق متقاطع، ويُحسب الخصم بعد إضافة الهامش.'}
            </p>
          </div>
        </section>

        {/* Local simulator aside (plus explicit server pricing-preview) */}
        <PricingSimulator rules={rules} providers={providers} />
      </div>

      {/* Add / Edit Drawer */}
      <PricingRuleModal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        rule={selectedRule}
        rules={rules}
        providers={providers}
        onSave={handleSaveRule}
        isSubmitting={saving}
      />

      {/* Delete Confirmation Drawer */}
      <Drawer
        isOpen={deleteDrawerOpen}
        onClose={() => setDeleteDrawerOpen(false)}
        title="مسح قاعدة التسعير"
        badgeText="مراجعة القاعدة قبل المسح"
      >
        {ruleToDelete && (
          <>
            <div className="pr-delete-card">
              <h3>{ruleToDelete.name}</h3>
              <p>{scopeText(ruleToDelete)}</p>
              <strong>
                <bdi>{ruleValue(ruleToDelete)}</bdi>
              </strong>
            </div>
            <p className="drawer-note">
              ستُزال هذه القاعدة من التسعير للطلبات الجديدة. أسعار الحجوزات السابقة المحفوظة تبقى كما هي.
              يمكنك التراجع عن آخر مسح من صفحة القواعد.
            </p>
            <div className="pr-form-actions" style={{ marginTop: '1.5rem' }}>
              <button
                className="button pr-delete-confirm"
                type="button"
                onClick={handleDeleteConfirm}
              >
                <Icon name="close" />
                تأكيد المسح
              </button>
              <button
                className="button secondary"
                type="button"
                onClick={() => setDeleteDrawerOpen(false)}
              >
                إلغاء
              </button>
            </div>
          </>
        )}
      </Drawer>
    </div>
  );
}
