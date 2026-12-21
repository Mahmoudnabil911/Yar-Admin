import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { usePrefs, useT } from '../../i18n/prefs';
import { errorText } from '../../i18n/errorText';
import { Drawer } from '../../components/ui/Drawer';
import { Icon } from '../../components/ui/Icon';
import { useToast } from '../../components/ui/Toast';
import { adminResourcesApi, isPaginatedResource } from '../../services/api/adminResourcesApi';
import { catalogAdminApi } from '../../services/api/catalogAdminApi';

const PAGE_LIMIT = 100;

// Odoo returns `false` for empty fields; never render or resend it as a value.
const clean = value => (value === false || value === null || value === undefined ? '' : value);

function initialForm(config, item) {
  const form = {};
  for (const field of config.fields) {
    if (field.type === 'checkbox') {
      form[field.key] = item ? Boolean(item[field.key]) : Boolean(field.defaultValue);
    } else {
      form[field.key] = item ? String(clean(item[field.key])) : String(field.defaultValue || '');
    }
  }
  return form;
}

export default function ResourceAdminPage({ config }) {
  const t = useT();
  const { lang } = usePrefs();
  const { showToast } = useToast();
  const paginated = isPaginatedResource(config.resource);

  const [items, setItems] = useState([]);
  const [total, setTotal] = useState(null);
  const [offset, setOffset] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [query, setQuery] = useState('');

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(() => initialForm(config, null));
  const [formError, setFormError] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [togglingId, setTogglingId] = useState(null);

  const [refOptions, setRefOptions] = useState([]);
  const [refError, setRefError] = useState('');
  const refField = config.fields.find(field => field.type === 'ref');

  const [usageItem, setUsageItem] = useState(null);
  const [usage, setUsage] = useState(null);
  const [usageLoading, setUsageLoading] = useState(false);
  const [usageError, setUsageError] = useState('');

  const load = useCallback(async (nextOffset = 0) => {
    setLoading(true);
    setLoadError('');
    try {
      const result = await adminResourcesApi.list(config.resource, PAGE_LIMIT, nextOffset);
      setItems(result.items);
      setTotal(typeof result.total === 'number' ? result.total : null);
      setOffset(nextOffset);
    } catch (err) {
      setItems([]);
      setLoadError(errorText(err, lang, { ar: 'تعذر جلب البيانات من الخادم.', en: 'Could not load data from the server.' }));
    } finally {
      setLoading(false);
    }
  }, [config.resource, lang]);

  useEffect(() => { load(0); }, [load]);

  // Reference options (rooms / room rate plans) come from the live catalog API;
  // the stored value is always the numeric id from the schema.
  useEffect(() => {
    if (!refField) return undefined;
    let active = true;
    const request = refField.refKind === 'rooms'
      ? catalogAdminApi.getRooms()
      : catalogAdminApi.getRoomRates();
    request
      .then(result => {
        if (!active) return;
        setRefOptions((result.items || []).map(item => ({
          value: String(item.id),
          label: refField.refKind === 'rooms'
            ? `${clean(item.name) || `#${item.id}`} (#${item.id})`
            : `${clean(item.name) || `#${item.id}`} (#${item.id}${item.room_id ? ` · ${t('غرفة', 'room')} ${item.room_id}` : ''})`,
        })));
        setRefError('');
      })
      .catch(err => {
        if (!active) return;
        setRefOptions([]);
        setRefError(errorText(err, lang, { ar: 'تعذر جلب قائمة الاختيار من الخادم.', en: 'Could not load the selection list from the server.' }));
      });
    return () => { active = false; };
    // t identity changes with language only; labels rebuild then.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [refField?.refKind, lang]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return items;
    return items.filter(item =>
      Object.values(item).some(value => String(clean(value)).toLowerCase().includes(q))
    );
  }, [items, query]);

  const openCreate = () => {
    setEditing(null);
    setForm(initialForm(config, null));
    setFormError('');
    setFieldErrors({});
    setDrawerOpen(true);
  };

  const openEdit = item => {
    setEditing(item);
    setForm(initialForm(config, item));
    setFormError('');
    setFieldErrors({});
    setDrawerOpen(true);
  };

  const buildPayload = () => {
    const payload = {};
    const errors = {};
    for (const field of config.fields) {
      const raw = form[field.key];
      if (field.type === 'checkbox') {
        payload[field.key] = Boolean(raw);
        continue;
      }
      const value = String(raw ?? '').trim();
      if (!value) {
        if (field.required) {
          errors[field.key] = t('هذا الحقل مطلوب.', 'This field is required.');
        }
        continue; // optional and empty: omit instead of inventing a value
      }
      if (field.type === 'number' || field.type === 'integer' || field.type === 'ref') {
        const num = Number(value);
        if (!Number.isFinite(num) || (field.type !== 'number' && !Number.isInteger(num))) {
          errors[field.key] = t('أدخل قيمة رقمية صحيحة.', 'Enter a valid numeric value.');
          continue;
        }
        payload[field.key] = num;
      } else {
        payload[field.key] = value;
      }
    }
    if (config.resource === 'content' && payload.slug && !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(payload.slug)) {
      errors.slug = t(
        'اكتب رابطًا قصيرًا بحروف إنجليزية صغيرة وأرقام وشرطات فقط، من غير نقاط أو مسافات أو دومين. مثال: about-us',
        'Enter a short slug with lowercase English letters, numbers and hyphens only; no dots, spaces or domain. Example: about-us'
      );
    }
    if (Object.keys(errors).length) return { fieldErrors: errors };
    if (payload.date_from && payload.date_to && payload.date_from > payload.date_to) {
      return { error: t('تاريخ البداية بعد تاريخ النهاية؛ راجع الفترة.', 'The start date is after the end date; check the period.') };
    }
    if (config.discountValueRequired && payload.percent === undefined && payload.fixed_iqd === undefined) {
      return { error: t('أدخل نسبة الخصم أو مبلغ الخصم الثابت على الأقل.', 'Enter at least the discount percent or the fixed discount amount.') };
    }
    // Value sanity the schema does not state but the business requires:
    // a 150% discount or a negative price would only fail (or worse,
    // succeed) on the server.
    const rangeError = (ar, en) => ({ error: t(ar, en) });
    if (payload.percent !== undefined && (payload.percent < 0 || payload.percent > 100)) {
      return rangeError('نسبة الخصم يجب أن تكون بين 0 و100.', 'Discount percent must be between 0 and 100.');
    }
    for (const key of ['fixed_iqd', 'minimum_iqd', 'maximum_discount_iqd']) {
      if (payload[key] !== undefined && payload[key] < 0) {
        return rangeError('مبالغ الخصم والحدود لا يمكن أن تكون سالبة.', 'Discount amounts and limits cannot be negative.');
      }
    }
    for (const key of ['usage_limit', 'per_user_limit']) {
      if (payload[key] !== undefined && payload[key] < 1) {
        return rangeError('حد الاستخدام يجب أن يكون 1 فأكثر، أو اتركه فارغًا بلا حد.', 'Usage limit must be 1 or more, or left empty for no limit.');
      }
    }
    if (payload.position !== undefined && payload.position < 0) {
      return rangeError('ترتيب العرض لا يمكن أن يكون سالبًا.', 'Display order cannot be negative.');
    }
    if (payload.priority !== undefined && payload.priority < 0) {
      return rangeError('الأولوية لا يمكن أن تكون سالبة.', 'Priority cannot be negative.');
    }
    if (payload.min_stay_nights !== undefined && payload.min_stay_nights < 1) {
      return rangeError('الحد الأدنى للإقامة يجب أن يكون ليلة واحدة فأكثر.', 'Minimum stay must be at least 1 night.');
    }
    if (config.resource === 'room-seasons') {
      if (!(payload.price_usd > 0) || !(payload.supplier_cost_usd > 0)) {
        return rangeError('سعر موسم الغرفة وتكلفة المورّد يجب أن يكونا أكبر من صفر.', 'Season price and supplier cost must be greater than zero.');
      }
    }
    if (payload.units_available !== undefined && payload.units_available < 0) {
      return rangeError('الوحدات المتاحة لا يمكن أن تكون سالبة.', 'Available units cannot be negative.');
    }
    if (config.resource === 'airports' && payload.code) {
      payload.code = String(payload.code).trim().toUpperCase();
      if (!/^[A-Z]{3}$/.test(payload.code)) {
        return rangeError('رمز المطار IATA يجب أن يكون 3 حروف إنجليزية.', 'Airport IATA code must be 3 English letters.');
      }
    }
    if (config.resource === 'payment-instructions' && payload.method === 'bank') {
      if (!payload.bank_name || !payload.iban) {
        return rangeError('طريقة الدفع البنكية تحتاج اسم البنك ورقم الحساب / IBAN حتى لا تظهر فارغة للعميل.', 'Bank payment instructions need a bank name and account number / IBAN so they are not shown empty to customers.');
      }
    }
    return { payload };
  };

  const handleSave = async event => {
    event.preventDefault();
    const { payload, error, fieldErrors: errors } = buildPayload();
    if (errors) {
      setFieldErrors(errors);
      setFormError('');
      return;
    }
    if (error) {
      setFormError(error);
      return;
    }
    setFieldErrors({});
    setSaving(true);
    setFormError('');
    try {
      if (editing) {
        await adminResourcesApi.update(config.resource, editing.id, payload);
      } else {
        await adminResourcesApi.create(config.resource, payload);
      }
      setDrawerOpen(false);
      showToast({ ar: 'حُفظ السجل على الخادم.', en: 'Record saved on the server.' });
      await load(offset);
    } catch (err) {
      setFormError(errorText(err, lang, { ar: 'تعذر حفظ السجل على الخادم.', en: 'Could not save the record on the server.' }));
    } finally {
      setSaving(false);
    }
  };

  const toggleField = config.toggleField || 'active';
  const handleToggleActive = async item => {
    const next = !item[toggleField];
    setTogglingId(item.id);
    try {
      await adminResourcesApi.update(config.resource, item.id, { [toggleField]: next });
      setItems(prev => prev.map(row => (row.id === item.id ? { ...row, [toggleField]: next } : row)));
      showToast(next
        ? { ar: 'فُعّل السجل على الخادم.', en: 'Record activated on the server.' }
        : { ar: 'أُوقف السجل على الخادم.', en: 'Record deactivated on the server.' });
    } catch (err) {
      showToast(errorText(err, lang, { ar: 'تعذر تحديث حالة السجل.', en: 'Could not update the record status.' }), 'error');
    } finally {
      setTogglingId(null);
    }
  };

  const openUsage = async item => {
    setUsageItem(item);
    setUsage(null);
    setUsageError('');
    setUsageLoading(true);
    try {
      setUsage(await adminResourcesApi.couponUsage(item.id, PAGE_LIMIT, 0));
    } catch (err) {
      setUsageError(errorText(err, lang, { ar: 'تعذر جلب سجل استخدام الكوبون.', en: 'Could not load coupon usage.' }));
    } finally {
      setUsageLoading(false);
    }
  };

  const optionLabel = (fieldKey, value) => {
    const field = config.fields.find(f => f.key === fieldKey);
    const option = field?.options?.find(o => o.value === value);
    return option ? t(option.label.ar, option.label.en) : clean(value);
  };

  const renderCell = (column, item) => {
    const value = item[column.key];
    switch (column.format) {
      case 'dates': {
        const from = clean(item.date_from);
        const to = clean(item.date_to);
        if (!from && !to) return '—';
        return <bdi>{from || '…'} ← {to || '…'}</bdi>;
      }
      case 'discount': {
        const parts = [];
        if (Number(item.percent) > 0) parts.push(`${item.percent}%`);
        if (Number(item.fixed_iqd) > 0) parts.push(`${Number(item.fixed_iqd).toLocaleString('en-US')} ${t('د.ع', 'IQD')}`);
        return parts.length ? <bdi>{parts.join(' + ')}</bdi> : '—';
      }
      case 'active':
        return (
          <span className={`ops-status ${item.active ? 'paid' : 'cancelled'}`}>
            {item.active ? t('مفعّل', 'Active') : t('موقوف', 'Inactive')}
          </span>
        );
      case 'published':
        return item.published ? t('منشور', 'Published') : t('غير منشور', 'Unpublished');
      case 'closed':
        return item.closed ? t('مغلقة', 'Closed') : t('مفتوحة', 'Open');
      case 'service':
        return optionLabel('service_type', value) || '—';
      case 'method':
        return optionLabel('method', value) || '—';
      case 'ref': {
        const option = refOptions.find(o => o.value === String(value));
        return option ? option.label : (clean(value) === '' ? '—' : `#${value}`);
      }
      case 'number':
        return clean(value) === '' ? '—' : Number(value).toLocaleString('en-US');
      default:
        return clean(value) === '' ? '—' : String(value);
    }
  };

  const renderField = field => {
    const label = (
      <span>
        {t(field.label.ar, field.label.en)}
        {field.required && <span className="required-mark" aria-hidden="true"> *</span>}
      </span>
    );
    const set = value => {
      setForm(prev => ({ ...prev, [field.key]: value }));
      setFieldErrors(prev => ({ ...prev, [field.key]: '' }));
    };
    const fieldError = fieldErrors[field.key];
    const hint = field.hint ? <small className="ops-note">{t(field.hint.ar, field.hint.en)}</small> : null;
    const errorNode = fieldError ? <small className="ops-field-error" role="alert">{fieldError}</small> : null;

    if (field.type === 'checkbox') {
      return (
        <label key={field.key} className="ops-field">
          {label}
          <span>
            <input
              type="checkbox"
              checked={Boolean(form[field.key])}
              onChange={e => set(e.target.checked)}
            />
            {form[field.key] ? t('نعم', 'Yes') : t('لا', 'No')}
          </span>
          {hint}{errorNode}
        </label>
      );
    }
    if (field.type === 'select') {
      return (
        <label key={field.key} className={`ops-field${field.wide ? ' wide' : ''}`}>
          {label}
          <select value={form[field.key]} required={field.required} onChange={e => set(e.target.value)}>
            <option value="">{t('-- اختر --', '-- Select --')}</option>
            {field.options.map(option => (
              <option key={option.value} value={option.value}>{t(option.label.ar, option.label.en)}</option>
            ))}
          </select>
          {hint}{errorNode}
        </label>
      );
    }
    if (field.type === 'ref') {
      return (
        <label key={field.key} className="ops-field wide">
          {label}
          {refOptions.length ? (
            <select value={form[field.key]} required={field.required} onChange={e => set(e.target.value)}>
              <option value="">{t('-- اختر من القائمة --', '-- Select from the list --')}</option>
              {refOptions.map(option => (
                <option key={option.value} value={option.value}>{option.label}</option>
              ))}
            </select>
          ) : (
            <>
              <input
                type="number"
                min="1"
                step="1"
                value={form[field.key]}
                required={field.required}
                placeholder={t('رقم المعرف على الخادم', 'Server record ID')}
                onChange={e => set(e.target.value)}
              />
              <small>
                {refError || t('لا توجد عناصر اختيار متاحة من الخادم حاليًا؛ أدخل رقم المعرف يدويًا.', 'No selection items are available from the server right now; enter the record ID manually.')}
              </small>
            </>
          )}
          {hint}{errorNode}
        </label>
      );
    }
    if (field.type === 'textarea') {
      return (
        <label key={field.key} className={`ops-field${field.wide ? ' wide' : ''}`}>
          {label}
          <textarea value={form[field.key]} required={field.required} aria-invalid={Boolean(fieldError)} placeholder={field.placeholder || undefined} onChange={e => set(e.target.value)} />
          {hint}{errorNode}
        </label>
      );
    }
    return (
      <label key={field.key} className={`ops-field${field.wide ? ' wide' : ''}`}>
        {label}
        <input
          type={field.type === 'date' ? 'date' : field.type === 'number' || field.type === 'integer' ? 'number' : 'text'}
          step={field.type === 'integer' ? '1' : field.type === 'number' ? 'any' : undefined}
          value={form[field.key]}
          required={field.required}
          aria-invalid={Boolean(fieldError)}
          placeholder={field.placeholder || undefined}
          onChange={e => set(e.target.value)}
        />
        {hint}{errorNode}
      </label>
    );
  };

  const hasNextPage = paginated && total !== null && offset + items.length < total;

  return (
    <div className="ops-page">
      <div className="page-heading ops-heading">
        <div>
          <div className="eyebrow">{t(config.eyebrow.ar, config.eyebrow.en)}</div>
          <h1 tabIndex="-1">{t(config.title.ar, config.title.en)}</h1>
          <p>{t(config.description.ar, config.description.en)}</p>
        </div>
        <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
          <button type="button" className="button secondary" onClick={() => load(offset)} disabled={loading}>
            <Icon name="refresh" />
            {loading ? t('جاري التحميل...', 'Loading...') : t('تحديث', 'Refresh')}
          </button>
          <button type="button" className="button primary" onClick={openCreate}>
            <Icon name="plus" />
            {t(config.addLabel.ar, config.addLabel.en)}
          </button>
        </div>
      </div>

      <section className="panel ops-card" aria-label={t(config.title.ar, config.title.en)}>
        <div className="ops-toolbar">
          <label className="ops-search">
            <Icon name="search" />
            <input
              type="search"
              aria-label={t('بحث في القائمة المحملة', 'Search the loaded list')}
              placeholder={t('ابحث في السجلات المحملة…', 'Search loaded records…')}
              value={query}
              onChange={e => setQuery(e.target.value)}
            />
          </label>
          <span>
            {total !== null
              ? `${t('الإجمالي على الخادم:', 'Total on server:')} ${total}`
              : `${items.length} ${t('سجل محمل', 'records loaded')}`}
          </span>
        </div>

        {loadError ? (
          <div className="ops-empty" role="alert">
            <strong>{t('تعذر تحميل البيانات من الخادم', 'Could not load data from the server')}</strong>
            <p>{loadError}</p>
            <p>
              <button type="button" className="button secondary" onClick={() => load(offset)}>
                {t('إعادة المحاولة', 'Retry')}
              </button>
            </p>
          </div>
        ) : loading ? (
          <div className="ops-empty" role="status">
            <strong>{t('جاري التحميل من الخادم...', 'Loading from the server...')}</strong>
          </div>
        ) : filtered.length === 0 ? (
          <div className="ops-empty">
            <strong>{query ? t('لا توجد نتائج مطابقة للبحث', 'No records match the search') : t(config.emptyTitle.ar, config.emptyTitle.en)}</strong>
            <p>{query ? t('جرّب كلمة بحث أخرى.', 'Try a different search term.') : t(config.emptyText.ar, config.emptyText.en)}</p>
          </div>
        ) : (
          <div className="ops-table-wrap">
            <table className="ops-table">
              <thead>
                <tr>
                  {config.columns.map(column => (
                    <th key={column.key}>{t(column.label.ar, column.label.en)}</th>
                  ))}
                  <th>{t('إجراءات', 'Actions')}</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map(item => (
                  <tr key={item.id}>
                    {config.columns.map(column => (
                      <td key={column.key}>{renderCell(column, item)}</td>
                    ))}
                    <td>
                      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                        <button type="button" className="button secondary" onClick={() => openEdit(item)}>
                          {t('تعديل', 'Edit')}
                        </button>
                        <button
                          type="button"
                          className="button secondary"
                          disabled={togglingId === item.id}
                          onClick={() => handleToggleActive(item)}
                        >
                          {item[toggleField] ? t('إيقاف', 'Deactivate') : t('تفعيل', 'Activate')}
                        </button>
                        {config.usage && (
                          <button type="button" className="button secondary" onClick={() => openUsage(item)}>
                            {t('الاستخدام', 'Usage')}
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {paginated && (offset > 0 || hasNextPage) && (
          <div className="ops-form-actions">
            <button
              type="button"
              className="button secondary"
              disabled={loading || offset === 0}
              onClick={() => load(Math.max(0, offset - PAGE_LIMIT))}
            >
              {t('السابق', 'Previous')}
            </button>
            <button
              type="button"
              className="button secondary"
              disabled={loading || !hasNextPage}
              onClick={() => load(offset + PAGE_LIMIT)}
            >
              {t('التالي', 'Next')}
            </button>
          </div>
        )}
        <p className="ops-note">
          {paginated
            ? t('البحث يعمل على الصفحة المحملة فقط (100 سجل).', 'Search covers the loaded page only (100 records).')
            : t('الخادم يرجع آخر 100 سجل دون ترقيم صفحات، والبحث يعمل على المحمل منها.', 'The server returns the latest 100 records without pagination; search covers those loaded.')}
        </p>
      </section>

      <Drawer
        isOpen={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        eyebrow={t(config.title.ar, config.title.en)}
        title={editing ? t('تعديل سجل', 'Edit record') : t(config.addLabel.ar, config.addLabel.en)}
      >
        <form className="ops-form-grid" noValidate onSubmit={handleSave}>
          {config.fields.map(renderField)}
          {formError && <div className="ops-form-error wide" role="alert">{formError}</div>}
          <p className="ops-note wide">
            {t(
              'الحقول الاختيارية الفارغة لا تُرسل إلى الخادم، ومسح قيمة موجودة غير مدعوم من هذه الشاشة.',
              'Empty optional fields are not sent to the server, and clearing an existing value is not supported from this screen.'
            )}
          </p>
          <div className="ops-form-actions wide">
            <button type="submit" className="button primary" disabled={saving}>
              {saving ? t('جاري الحفظ...', 'Saving...') : t('حفظ على الخادم', 'Save on server')}
            </button>
            <button type="button" className="button secondary" onClick={() => setDrawerOpen(false)} disabled={saving}>
              {t('إلغاء', 'Cancel')}
            </button>
          </div>
        </form>
      </Drawer>

      {config.usage && (
        <Drawer
          isOpen={Boolean(usageItem)}
          onClose={() => setUsageItem(null)}
          eyebrow={t('سجل استخدام الكوبون', 'Coupon usage history')}
          title={usageItem ? `${clean(usageItem.code) || usageItem.id}` : ''}
        >
          {usageLoading ? (
            <p role="status">{t('جاري التحميل من الخادم...', 'Loading from the server...')}</p>
          ) : usageError ? (
            <div className="ops-form-error" role="alert">{usageError}</div>
          ) : usage ? (
            <>
              <p>
                {t('مرات الاستخدام:', 'Times used:')} <strong>{usage.used ?? 0}</strong>
                {' · '}
                {t('حد الاستخدام:', 'Usage limit:')} <strong>{clean(usage.usage_limit) === '' ? t('غير محدد', 'Not set') : usage.usage_limit}</strong>
              </p>
              <p className="ops-note">
                {t('يشمل العدد الحجوزات الملغاة، ولا يعيد الإلغاء رصيد الاستخدام تلقائيًا.', 'The count includes cancelled bookings, and cancellation does not restore usage automatically.')}
              </p>
              {usage.items.length === 0 ? (
                <div className="ops-empty">
                  <strong>{t('لم يُستخدم هذا الكوبون بعد', 'This coupon has not been used yet')}</strong>
                  <p>{t('لا توجد حجوزات مرتبطة به على الخادم.', 'No bookings are linked to it on the server.')}</p>
                </div>
              ) : (
                <div className="ops-table-wrap">
                  <table className="ops-table">
                    <thead>
                      <tr>
                        <th>{t('الحجز', 'Booking')}</th>
                        <th>{t('المرجع', 'Reference')}</th>
                        <th>{t('العميل', 'Customer')}</th>
                        <th>{t('الحالة', 'State')}</th>
                        <th>{t('الخصم (د.ع)', 'Discount (IQD)')}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {usage.items.map((row, index) => (
                        <tr key={row.booking_id ?? index}>
                          <td>{clean(row.booking_id) === '' ? '—' : `#${row.booking_id}`}</td>
                          <td>{clean(row.reference) || '—'}</td>
                          <td>{clean(row.customer_id) === '' ? '—' : `#${row.customer_id}`}</td>
                          <td>{clean(row.state) || '—'}</td>
                          <td>{clean(row.discount_iqd) === '' ? '—' : Number(row.discount_iqd).toLocaleString('en-US')}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </>
          ) : null}
        </Drawer>
      )}
    </div>
  );
}
