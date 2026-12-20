import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { usePrefs } from '../../i18n/prefs';
import { errorText } from '../../i18n/errorText';
import { Drawer } from '../../components/ui/Drawer';
import { NumberInput } from '../../components/ui/NumberInput';
import { useToast } from '../../components/ui/Toast';
import { isAuthenticated } from '../../services/api/authApi';
import { catalogAdminApi } from '../../services/api/catalogAdminApi';
import { suppliersApi } from '../../services/api/suppliersApi';
import { ListRowsSkeleton } from '../../components/ui/Skeleton';

// Transfer services exist in the collection (API 079/080 service_type
// "transfer", booking API 039, app catalog "transfers") but had no admin
// page, so they could not be created or priced from the dashboard.
const TEXT_FIELDS = [
  ['city', 'المدينة'],
  ['pickup_location', 'نقطة الاستقبال'],
  ['dropoff_location', 'نقطة التوصيل'],
  ['description', 'الوصف', true],
];
const NUMBER_FIELDS = [
  ['duration_minutes', 'المدة (دقائق)', false],
  ['capacity', 'سعة الركاب', false],
  ['luggage_capacity', 'سعة الحقائب', false],
  ['fleet_units', 'وحدات الأسطول', false],
  ['inventory_units', 'وحدات المخزون', false],
  ['minimum_guests', 'الحد الأدنى للضيوف', false],
];
const clean = value => (value === false || value == null ? '' : String(value));

export function TransfersPage() {
  const toast = useToast();
  const { lang } = usePrefs();
  const [transfers, setTransfers] = useState([]);
  const [suppliers, setSuppliers] = useState([]);
  const [suppliersError, setSuppliersError] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [search, setSearch] = useState('');

  const [editing, setEditing] = useState(null); // null | {} new | record
  const [form, setForm] = useState({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [mediaUploading, setMediaUploading] = useState(false);

  const load = useCallback(async (force = false) => {
    if (!isAuthenticated()) return;
    setIsLoading(true);
    setErrorMsg('');
    try {
      const [servicesRes, suppliersRes] = await Promise.allSettled([
        catalogAdminApi.getServices(force),
        suppliersApi.listAdminSuppliers(),
      ]);
      if (servicesRes.status === 'rejected') throw servicesRes.reason;
      const items = Array.isArray(servicesRes.value?.items) ? servicesRes.value.items : [];
      setTransfers(items.filter(item => item.service_type === 'transfer'));
      if (suppliersRes.status === 'fulfilled') {
        setSuppliers((suppliersRes.value.items || []).filter(item => item.active !== false));
        setSuppliersError('');
      } else {
        setSuppliers([]);
        setSuppliersError(errorText(suppliersRes.reason, lang, 'تعذر تحميل قائمة المورّدين من الخادم.'));
      }
    } catch (err) {
      setErrorMsg(errorText(err, lang, 'تعذر تحميل خدمات النقل من الخادم.'));
    } finally {
      setIsLoading(false);
    }
  }, [lang]);

  useEffect(() => { load(); }, [load]);

  const visible = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return transfers;
    return transfers.filter(item =>
      [item.name, item.city, item.pickup_location, item.dropoff_location]
        .some(value => String(value || '').toLowerCase().includes(query)));
  }, [transfers, search]);

  if (!isAuthenticated()) {
    return <div className="ops-note" role="alert">يرجى تسجيل الدخول لعرض خدمات النقل من الخادم.</div>;
  }

  const openForm = record => {
    const next = {
      name: record?.name || '',
      price_usd: clean(record?.price_usd),
      supplier_cost_usd: clean(record?.supplier_cost_usd),
      price_basis: clean(record?.price_basis),
      supplier_id: record?.supplier_id ? String(record.supplier_id) : '',
      published: record ? record.published === true : false,
      active: record ? record.active !== false : true,
    };
    for (const [key] of TEXT_FIELDS) next[key] = clean(record?.[key]);
    for (const [key] of NUMBER_FIELDS) next[key] = clean(record?.[key]);
    setForm(next);
    setEditing(record || {});
  };

  const handleSubmit = async e => {
    e.preventDefault();
    setErrorMsg('');
    const isEditing = Boolean(editing?.id);
    try {
      if (!String(form.name || '').trim()) throw new Error('اكتب اسم خدمة النقل.');
      const price = form.price_usd === '' ? NaN : Number(form.price_usd);
      if (!Number.isFinite(price) || price <= 0) {
        throw new Error('أدخل سعر بيع خدمة النقل بالدولار (أكبر من صفر) قبل الحفظ.');
      }
      const payload = {
        name: String(form.name).trim(),
        service_type: 'transfer',
        price_usd: price,
        published: Boolean(form.published),
        active: Boolean(form.active),
      };
      if (form.supplier_cost_usd !== '') {
        const cost = Number(form.supplier_cost_usd);
        if (!Number.isFinite(cost) || cost < 0) throw new Error('تكلفة المورّد يجب أن تكون رقمًا من صفر فأكثر.');
        payload.supplier_cost_usd = cost;
      }
      if (form.price_basis) payload.price_basis = form.price_basis;
      if (form.supplier_id) payload.supplier_id = Number(form.supplier_id);
      for (const [key] of TEXT_FIELDS) {
        const value = String(form[key] ?? '').trim();
        if (value) payload[key] = value;
        else if (isEditing && clean(editing[key])) payload[key] = '';
      }
      for (const [key, label] of NUMBER_FIELDS) {
        const raw = String(form[key] ?? '').trim();
        if (!raw) continue;
        const value = Number(raw);
        if (!Number.isInteger(value) || value < 0) {
          throw new Error(`قيمة غير صحيحة في حقل «${label}».`);
        }
        payload[key] = value;
      }
      setIsSubmitting(true);
      if (isEditing) {
        await catalogAdminApi.updateService(editing.id, payload);
        toast({ ar: `تم تحديث خدمة النقل «${payload.name}».`, en: `Transfer “${payload.name}” updated.` });
      } else {
        const created = await catalogAdminApi.createService(payload);
        toast({ ar: `تمت إضافة خدمة النقل «${created.name}» برقم #${created.id}.`, en: `Transfer “${created.name}” added (#${created.id}).` });
      }
      setEditing(null);
      await load(true);
    } catch (err) {
      setErrorMsg(errorText(err, lang, 'تعذر حفظ خدمة النقل على الخادم.'));
    } finally {
      setIsSubmitting(false);
    }
  };

  const toggle = async (record, field) => {
    try {
      await catalogAdminApi.updateService(record.id, { [field]: !record[field] });
      await load(true);
    } catch (err) {
      toast(errorText(err, lang, 'تعذر تغيير حالة خدمة النقل.'), 'error');
    }
  };

  // API 180: attach a photo/video to an existing transfer service.
  const handleMediaUpload = async e => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !editing?.id) return;
    setMediaUploading(true);
    try {
      await catalogAdminApi.uploadServiceMedia(editing.id, file, file.name);
      toast({ ar: 'رُفعت وسائط خدمة النقل إلى الخادم.', en: 'Transfer media uploaded to the server.' });
    } catch (err) {
      setErrorMsg(errorText(err, lang, 'تعذر رفع وسائط خدمة النقل.'));
    } finally {
      setMediaUploading(false);
    }
  };

  const supplierOptions = suppliers.filter(
    item => !item.service_type || item.service_type === 'transfer' || String(item.id) === form.supplier_id,
  );
  const supplierName = id => suppliers.find(item => String(item.id) === String(id))?.name || (id ? `#${id}` : '—');

  return (
    <div>
      <div className="page-heading catalog-heading">
        <div>
          <div className="eyebrow">إدارة الخدمات</div>
          <h1>إدارة النقل والاستقبال</h1>
          <p>خدمات النقل (transfer) المسجلة في الخادم؛ تُحفظ مباشرة عبر API 079/080.</p>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <button type="button" className="button secondary" onClick={() => load(true)} disabled={isLoading}>
            تحديث
          </button>
          <button type="button" className="button primary" onClick={() => openForm(null)}>
            + إضافة خدمة نقل
          </button>
        </div>
      </div>

      {errorMsg && (
        <div className="ops-form-error" role="alert" style={{ marginBottom: 16, padding: '10px 14px', background: 'rgba(239, 68, 68, 0.1)', border: '1px solid var(--c-ef4444)', borderRadius: 8, color: 'var(--c-ef4444)', fontSize: 13 }}>
          {errorMsg}
        </div>
      )}
      {suppliersError && (
        <div className="ops-note" role="alert" style={{ marginBottom: 16, color: 'var(--c-ef4444)', fontSize: 13 }}>
          {suppliersError}
        </div>
      )}

      <section className="panel catalog-list-panel">
        <div className="catalog-toolbar">
          <input
            className="catalog-search"
            type="search"
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="ابحث بالاسم أو المدينة أو نقطة الاستقبال..."
          />
        </div>
        {isLoading ? (
          <ListRowsSkeleton count={4} rowHeight={56} />
        ) : visible.length === 0 ? (
          <div className="empty-state">
            <p>{transfers.length === 0
              ? 'لا توجد خدمات نقل مسجلة في الخادم حتى الآن.'
              : 'لا توجد خدمة نقل مطابقة للبحث.'}</p>
          </div>
        ) : (
          <div className="table-scroll">
            <table className="catalog-table">
              <thead>
                <tr>
                  <th>الخدمة</th>
                  <th>المسار</th>
                  <th>السعة</th>
                  <th>السعر ($)</th>
                  <th>المورّد</th>
                  <th>الحالة</th>
                  <th>إجراءات</th>
                </tr>
              </thead>
              <tbody>
                {visible.map(record => (
                  <tr key={record.id}>
                    <td>
                      <div className="catalog-name">
                        <strong>{record.name}</strong>
                        <small>#{record.id}{record.city ? ` · ${record.city}` : ''}</small>
                      </div>
                    </td>
                    <td>{[record.pickup_location, record.dropoff_location].filter(Boolean).join(' ← ') || '—'}</td>
                    <td>{record.capacity != null && record.capacity !== false ? record.capacity : '—'}</td>
                    <td>{record.price_usd != null && record.price_usd !== false ? record.price_usd : '—'}</td>
                    <td>{supplierName(record.supplier_id)}</td>
                    <td>
                      <span className={`catalog-status ${record.published ? 'published' : 'draft'}`}>
                        {record.active === false ? 'معطلة' : record.published ? 'منشورة' : 'مسودة'}
                      </span>
                    </td>
                    <td>
                      <div className="catalog-row-actions" style={{ display: 'flex', gap: 6 }}>
                        <button type="button" className="catalog-edit" onClick={() => openForm(record)}>تعديل</button>
                        <button type="button" className="catalog-edit" onClick={() => toggle(record, 'published')}>
                          {record.published ? 'إلغاء النشر' : 'نشر'}
                        </button>
                        <button type="button" className="catalog-edit" onClick={() => toggle(record, 'active')}>
                          {record.active === false ? 'تفعيل' : 'تعطيل'}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {editing && (
        <Drawer
          open
          onClose={() => setEditing(null)}
          eyebrow={editing.id ? 'تعديل خدمة نقل' : 'إضافة خدمة نقل'}
          title={editing.id ? `تعديل ${editing.name}` : 'خدمة نقل جديدة'}
        >
          <form className="ops-form-grid" onSubmit={handleSubmit}>
            <label className="ops-field wide">
              <span>اسم خدمة النقل<span className="required-mark">*</span></span>
              <input
                type="text"
                value={form.name || ''}
                onChange={e => setForm(prev => ({ ...prev, name: e.target.value }))}
                placeholder="مثال: استقبال مطار بغداد إلى الفندق"
                required
              />
            </label>
            <label className="ops-field">
              <span>سعر البيع ($ USD)<span className="required-mark">*</span></span>
              <NumberInput
                min={0.01}
                value={form.price_usd || ''}
                onChange={e => setForm(prev => ({ ...prev, price_usd: e.target.value }))}
                required
              />
            </label>
            <label className="ops-field">
              <span>تكلفة المورّد ($ USD)</span>
              <NumberInput
                min={0}
                value={form.supplier_cost_usd || ''}
                onChange={e => setForm(prev => ({ ...prev, supplier_cost_usd: e.target.value }))}
              />
            </label>
            <label className="ops-field">
              <span>المورّد</span>
              <select
                value={form.supplier_id || ''}
                onChange={e => setForm(prev => ({ ...prev, supplier_id: e.target.value }))}
              >
                <option value="">بدون مورّد</option>
                {supplierOptions.map(item => (
                  <option key={item.id} value={item.id}>
                    {item.name}{item.service_type ? ` · ${item.service_type}` : ''}
                  </option>
                ))}
              </select>
            </label>
            <label className="ops-field">
              <span>أساس السعر (price_basis)</span>
              <select
                value={form.price_basis || ''}
                onChange={e => setForm(prev => ({ ...prev, price_basis: e.target.value }))}
              >
                <option value="">غير محدد</option>
                <option value="per_person">للشخص</option>
                <option value="per_group">للمجموعة</option>
                <option value="legacy">قديم (legacy)</option>
              </select>
            </label>
            {TEXT_FIELDS.map(([key, label, wide]) => (
              <label key={key} className={`ops-field${wide ? ' wide' : ''}`}>
                <span>{label}</span>
                {wide ? (
                  <textarea
                    rows={3}
                    value={form[key] || ''}
                    onChange={e => setForm(prev => ({ ...prev, [key]: e.target.value }))}
                  />
                ) : (
                  <input
                    type="text"
                    value={form[key] || ''}
                    onChange={e => setForm(prev => ({ ...prev, [key]: e.target.value }))}
                  />
                )}
              </label>
            ))}
            {NUMBER_FIELDS.map(([key, label]) => (
              <label key={key} className="ops-field">
                <span>{label}</span>
                <NumberInput
                  allowDecimals={false}
                  min={0}
                  value={form[key] || ''}
                  onChange={e => setForm(prev => ({ ...prev, [key]: e.target.value }))}
                />
              </label>
            ))}
            {editing.id && (
              <label className="ops-field wide">
                <span>رفع صورة أو فيديو</span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp,video/mp4,video/webm"
                  disabled={mediaUploading}
                  onChange={handleMediaUpload}
                />
                {mediaUploading && <small>جاري الرفع...</small>}
              </label>
            )}
            <div className="ops-field wide" style={{ display: 'flex', gap: 24 }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={Boolean(form.published)}
                  onChange={e => setForm(prev => ({ ...prev, published: e.target.checked }))}
                />
                <span>منشورة للعملاء</span>
              </label>
              <label style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={Boolean(form.active)}
                  onChange={e => setForm(prev => ({ ...prev, active: e.target.checked }))}
                />
                <span>نشطة في النظام</span>
              </label>
            </div>
            <div className="ops-form-actions wide" style={{ display: 'flex', gap: 12, justifyContent: 'flex-end' }}>
              <button type="button" className="button secondary" onClick={() => setEditing(null)} disabled={isSubmitting}>
                إلغاء
              </button>
              <button type="submit" className="button primary" disabled={isSubmitting}>
                {isSubmitting ? 'جاري الحفظ...' : editing.id ? 'حفظ التعديلات' : 'إضافة خدمة النقل'}
              </button>
            </div>
          </form>
        </Drawer>
      )}
    </div>
  );
}

export default TransfersPage;
