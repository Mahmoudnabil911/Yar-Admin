import React, { useCallback, useEffect, useState } from 'react';
import { usePrefs, useT } from '../../i18n/prefs';
import { errorText } from '../../i18n/errorText';
import { Drawer } from '../../components/ui/Drawer';
import { Icon } from '../../components/ui/Icon';
import { useToast } from '../../components/ui/Toast';
import { adminResourcesApi } from '../../services/api/adminResourcesApi';

const PLATFORMS = [
  { key: 'android', label: 'Android', storeHost: 'play.google.com' },
  { key: 'ios', label: 'iOS', storeHost: 'apps.apple.com' },
];

const clean = value => (value === false || value === null || value === undefined ? '' : value);

// Numeric dotted comparison only; anything else is left for the server to judge.
function compareVersions(a, b) {
  const parse = v => (/^\d+(\.\d+)*$/.test(String(v).trim())
    ? String(v).trim().split('.').map(Number)
    : null);
  const left = parse(a);
  const right = parse(b);
  if (!left || !right) return null;
  const length = Math.max(left.length, right.length);
  for (let i = 0; i < length; i += 1) {
    const diff = (left[i] || 0) - (right[i] || 0);
    if (diff !== 0) return diff;
  }
  return 0;
}

const EMPTY_FORM = {
  latest_version: '',
  minimum_version: '',
  store_url: '',
  message_ar: '',
  message_en: '',
  active: true,
};

export default function AppVersionsPage() {
  const t = useT();
  const { lang } = usePrefs();
  const { showToast } = useToast();

  const [policies, setPolicies] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  const [editingPlatform, setEditingPlatform] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);
  const [togglingPlatform, setTogglingPlatform] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      setPolicies(await adminResourcesApi.listAppVersions());
    } catch (err) {
      setPolicies([]);
      setLoadError(errorText(err, lang, { ar: 'تعذر جلب سياسات تحديث التطبيق من الخادم.', en: 'Could not load app update policies from the server.' }));
    } finally {
      setLoading(false);
    }
  }, [lang]);

  useEffect(() => { load(); }, [load]);

  const policyOf = platform => policies.find(policy => policy.platform === platform) || null;

  const openEdit = platform => {
    const policy = policyOf(platform.key);
    setEditingPlatform(platform);
    setForm(policy ? {
      latest_version: String(clean(policy.latest_version)),
      minimum_version: String(clean(policy.minimum_version)),
      store_url: String(clean(policy.store_url)),
      message_ar: String(clean(policy.message_ar)),
      message_en: String(clean(policy.message_en)),
      active: Boolean(policy.active),
    } : { ...EMPTY_FORM });
    setFormError('');
  };

  const handleSave = async event => {
    event.preventDefault();
    if (!editingPlatform) return;
    const existing = policyOf(editingPlatform.key);
    const payload = { revision: existing ? Number(existing.revision ?? 0) : 0, active: Boolean(form.active) };
    for (const key of ['latest_version', 'minimum_version', 'store_url', 'message_ar', 'message_en']) {
      const value = String(form[key] ?? '').trim();
      if (value) payload[key] = value;
    }
    // API 201 notes: creating (revision 0) requires the three fields below.
    if (!existing && (!payload.latest_version || !payload.minimum_version || !payload.store_url)) {
      setFormError(t(
        'إنشاء سياسة جديدة يتطلب أحدث إصدار وأقل إصدار مدعوم ورابط المتجر.',
        'Creating a new policy requires the latest version, minimum supported version and store URL.'
      ));
      return;
    }
    if (payload.store_url) {
      let url = null;
      try { url = new URL(payload.store_url); } catch { url = null; }
      if (!url || url.protocol !== 'https:' || url.hostname !== editingPlatform.storeHost) {
        setFormError(`${t('رابط المتجر يجب أن يكون HTTPS من', 'The store URL must be HTTPS from')} ${editingPlatform.storeHost}.`);
        return;
      }
    }
    if (payload.latest_version && payload.minimum_version) {
      const order = compareVersions(payload.minimum_version, payload.latest_version);
      if (order !== null && order > 0) {
        setFormError(t('أقل إصدار مدعوم لا يمكن أن يتجاوز أحدث إصدار.', 'The minimum supported version cannot exceed the latest version.'));
        return;
      }
    }
    setSaving(true);
    setFormError('');
    try {
      await adminResourcesApi.updateAppVersion(editingPlatform.key, payload);
      setEditingPlatform(null);
      showToast({ ar: 'حُفظت سياسة التحديث على الخادم.', en: 'Update policy saved on the server.' });
      await load();
    } catch (err) {
      setFormError(errorText(err, lang, { ar: 'تعذر حفظ سياسة التحديث على الخادم.', en: 'Could not save the update policy on the server.' }));
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async platform => {
    const policy = policyOf(platform.key);
    if (!policy) return;
    setTogglingPlatform(platform.key);
    try {
      await adminResourcesApi.updateAppVersion(platform.key, {
        revision: Number(policy.revision ?? 0),
        active: !policy.active,
      });
      showToast(policy.active
        ? { ar: 'أُوقفت سياسة التحديث على الخادم.', en: 'Update policy deactivated on the server.' }
        : { ar: 'فُعّلت سياسة التحديث على الخادم.', en: 'Update policy activated on the server.' });
      await load();
    } catch (err) {
      showToast(errorText(err, lang, { ar: 'تعذر تحديث حالة سياسة التحديث.', en: 'Could not update the policy status.' }), 'error');
    } finally {
      setTogglingPlatform(null);
    }
  };

  const field = (key, labelAr, labelEn, required) => (
    <label className="ops-field" key={key}>
      <span>
        {t(labelAr, labelEn)}
        {required && <span className="required-mark" aria-hidden="true"> *</span>}
      </span>
      <input
        type="text"
        dir={key === 'store_url' || key.includes('version') ? 'ltr' : undefined}
        value={form[key]}
        required={required}
        onChange={e => setForm(prev => ({ ...prev, [key]: e.target.value }))}
      />
    </label>
  );

  const creating = editingPlatform && !policyOf(editingPlatform.key);

  return (
    <div className="ops-page">
      <div className="page-heading ops-heading">
        <div>
          <div className="eyebrow">{t('إدارة التطبيق', 'App management')}</div>
          <h1 tabIndex="-1">{t('إصدارات التطبيق', 'App versions')}</h1>
          <p>
            {t(
              'سياسات تحديث Android وiOS من الخادم، بما فيها غير المفعّلة. التعديل يستخدم رقم النسخة الحالي، والنسخة القديمة ترجع تعارضًا من الخادم.',
              'Android and iOS update policies from the server, including inactive ones. Edits use the current revision; a stale revision returns a conflict.'
            )}
          </p>
        </div>
        <button type="button" className="button secondary" onClick={load} disabled={loading}>
          <Icon name="refresh" />
          {loading ? t('جاري التحميل...', 'Loading...') : t('تحديث', 'Refresh')}
        </button>
      </div>

      {loadError ? (
        <section className="panel ops-card">
          <div className="ops-empty" role="alert">
            <strong>{t('تعذر تحميل سياسات التحديث من الخادم', 'Could not load update policies from the server')}</strong>
            <p>{loadError}</p>
            <p>
              <button type="button" className="button secondary" onClick={load}>
                {t('إعادة المحاولة', 'Retry')}
              </button>
            </p>
          </div>
        </section>
      ) : loading ? (
        <section className="panel ops-card">
          <div className="ops-empty" role="status">
            <strong>{t('جاري التحميل من الخادم...', 'Loading from the server...')}</strong>
          </div>
        </section>
      ) : (
        PLATFORMS.map(platform => {
          const policy = policyOf(platform.key);
          return (
            <section key={platform.key} className="panel ops-card" aria-label={platform.label}>
              <div className="ops-toolbar">
                <h3 style={{ margin: 0 }}>{platform.label}</h3>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  {policy && (
                    <button
                      type="button"
                      className="button secondary"
                      disabled={togglingPlatform === platform.key}
                      onClick={() => handleToggleActive(platform)}
                    >
                      {policy.active ? t('إيقاف', 'Deactivate') : t('تفعيل', 'Activate')}
                    </button>
                  )}
                  <button type="button" className="button primary" onClick={() => openEdit(platform)}>
                    {policy ? t('تعديل السياسة', 'Edit policy') : t('إنشاء سياسة', 'Create policy')}
                  </button>
                </div>
              </div>
              {policy ? (
                <dl className="ops-info" style={{ marginTop: 16 }}>
                  <div>
                    <dt>{t('أحدث إصدار', 'Latest version')}</dt>
                    <dd><bdi>{clean(policy.latest_version) || '—'}</bdi></dd>
                  </div>
                  <div>
                    <dt>{t('أقل إصدار مدعوم', 'Minimum supported version')}</dt>
                    <dd><bdi>{clean(policy.minimum_version) || '—'}</bdi></dd>
                  </div>
                  <div>
                    <dt>{t('رابط المتجر', 'Store URL')}</dt>
                    <dd>{clean(policy.store_url) || '—'}</dd>
                  </div>
                  <div>
                    <dt>{t('الحالة', 'Status')}</dt>
                    <dd>
                      <span className={`ops-status ${policy.active ? 'paid' : 'cancelled'}`}>
                        {policy.active ? t('مفعّلة', 'Active') : t('موقوفة', 'Inactive')}
                      </span>
                      {' · '}
                      {t('رقم النسخة:', 'Revision:')} {policy.revision ?? '—'}
                    </dd>
                  </div>
                  <div>
                    <dt>{t('رسالة التحديث بالعربية', 'Update message in Arabic')}</dt>
                    <dd>{clean(policy.message_ar) || '—'}</dd>
                  </div>
                  <div>
                    <dt>{t('رسالة التحديث بالإنجليزية', 'Update message in English')}</dt>
                    <dd>{clean(policy.message_en) || '—'}</dd>
                  </div>
                </dl>
              ) : (
                <div className="ops-empty">
                  <strong>{t('لا توجد سياسة تحديث لهذه المنصة على الخادم', 'No update policy for this platform on the server')}</strong>
                  <p>{t('أنشئ سياسة بأحدث إصدار وأقل إصدار مدعوم ورابط المتجر.', 'Create a policy with the latest version, minimum supported version and store URL.')}</p>
                </div>
              )}
            </section>
          );
        })
      )}

      <Drawer
        isOpen={Boolean(editingPlatform)}
        onClose={() => setEditingPlatform(null)}
        eyebrow={t('إصدارات التطبيق', 'App versions')}
        title={editingPlatform ? `${creating ? t('إنشاء سياسة', 'Create policy') : t('تعديل سياسة', 'Edit policy')} ${editingPlatform.label}` : ''}
      >
        <form className="ops-form-grid" onSubmit={handleSave}>
          {field('latest_version', 'أحدث إصدار متاح', 'Latest available version', creating)}
          {field('minimum_version', 'أقل إصدار مدعوم', 'Minimum supported version', creating)}
          <div className="wide">{field('store_url', 'رابط المتجر HTTPS', 'Store URL (HTTPS)', creating)}</div>
          {field('message_ar', 'رسالة التحديث بالعربية', 'Update message in Arabic', false)}
          {field('message_en', 'رسالة التحديث بالإنجليزية', 'Update message in English', false)}
          <label className="ops-field">
            <span>{t('مفعّلة', 'Active')}</span>
            <span>
              <input
                type="checkbox"
                checked={Boolean(form.active)}
                onChange={e => setForm(prev => ({ ...prev, active: e.target.checked }))}
              />
              {form.active ? t('نعم', 'Yes') : t('لا', 'No')}
            </span>
          </label>
          {formError && <div className="ops-form-error wide" role="alert">{formError}</div>}
          <div className="ops-form-actions wide">
            <button type="submit" className="button primary" disabled={saving}>
              {saving ? t('جاري الحفظ...', 'Saving...') : t('حفظ على الخادم', 'Save on server')}
            </button>
            <button type="button" className="button secondary" onClick={() => setEditingPlatform(null)} disabled={saving}>
              {t('إلغاء', 'Cancel')}
            </button>
          </div>
        </form>
      </Drawer>
    </div>
  );
}
