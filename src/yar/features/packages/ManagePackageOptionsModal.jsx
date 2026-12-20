import React, { useState, useEffect } from 'react';
import { usePrefs } from '../../i18n/prefs';
import { errorText } from '../../i18n/errorText';
import { Drawer } from '../../components/ui/Drawer';
import { useToast } from '../../components/ui/Toast';
import { NumberInput } from '../../components/ui/NumberInput';
import { catalogAdminApi } from '../../services/api/catalogAdminApi';
import { suppliersApi } from '../../services/api/suppliersApi';
const clean = value => (value === false || value == null ? '' : String(value));
import { ListRowsSkeleton } from '../../components/ui/Skeleton';

export function ManagePackageOptionsModal({
  isOpen,
  open,
  onClose,
  packageItem,
  onUpdated,
}) {
  const isModalOpen = open !== undefined ? Boolean(open) : Boolean(isOpen);
  const toast = useToast();
  const { lang } = usePrefs();

  const [options, setOptions] = useState([]);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  // Add Option Form
  const [isAddingOption, setIsAddingOption] = useState(false);
  const [optName, setOptName] = useState('');
  const [optPriceUsd, setOptPriceUsd] = useState('');
  const [optSupplierCostUsd, setOptSupplierCostUsd] = useState('');
  const [optCapacity, setOptCapacity] = useState('');
  const [optNights, setOptNights] = useState('');
  const [optPosition, setOptPosition] = useState('');
  const [optHotelId, setOptHotelId] = useState('');
  const [optSupplierId, setOptSupplierId] = useState('');
  const [editingOptionId, setEditingOptionId] = useState(null);
  const [hotels, setHotels] = useState([]);
  const [suppliers, setSuppliers] = useState([]);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const loadOptions = async () => {
    if (!packageItem?.id) return;
    setIsLoading(true);
    setErrorMsg('');
    try {
      const res = await catalogAdminApi.getServiceOptions();
      const pkgOptions = (res.items || []).filter(
        (o) => Number(o.service_id) === Number(packageItem.id)
      );
      setOptions(pkgOptions);
    } catch (err) {
      setErrorMsg(errorText(err, lang, 'فشل تحميل خيارات الباقة.'));
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (isModalOpen && packageItem?.id) {
      loadOptions();
      setIsAddingOption(false);
      setEditingOptionId(null);
      let cancelled = false;
      Promise.allSettled([catalogAdminApi.getHotels(), suppliersApi.listAdminSuppliers()])
        .then(([hotelsRes, suppliersRes]) => {
          if (cancelled) return;
          if (hotelsRes.status === 'fulfilled') setHotels(hotelsRes.value.items || []);
          if (suppliersRes.status === 'fulfilled') {
            setSuppliers((suppliersRes.value.items || []).filter(item => item.active !== false));
          }
        });
      return () => { cancelled = true; };
    }
  }, [isModalOpen, packageItem?.id]);

  if (!isModalOpen || !packageItem) return null;

  const handleCreateOption = async (e) => {
    e.preventDefault();
    if (!optName.trim()) return;
    if (!(Number(optPriceUsd) > 0)) {
      toast({ ar: 'اكتب سعر بيع الخيار؛ لا يُستبدل بسعر الباقة تلقائيًا.', en: 'Enter the option selling price; it is not replaced with the package price.' }, 'error');
      return;
    }
    setIsSubmitting(true);
    try {
      const payload = {
        service_id: Number(packageItem.id),
        name: optName.trim(),
        price_usd: Number(optPriceUsd),
        supplier_cost_usd: Number(optSupplierCostUsd) > 0 ? Number(optSupplierCostUsd) : undefined,
        capacity: Number(optCapacity) > 0 ? Number(optCapacity) : undefined,
        nights: Number(optNights) > 0 ? Number(optNights) : undefined,
        position: optPosition === '' ? undefined : Number(optPosition),
        hotel_id: optHotelId ? Number(optHotelId) : undefined,
        supplier_id: optSupplierId ? Number(optSupplierId) : undefined,
      };
      if (payload.position !== undefined && (!Number.isInteger(payload.position) || payload.position < 0)) {
        toast({ ar: 'ترتيب العرض يجب أن يكون رقمًا صحيحًا من صفر فأكثر.', en: 'Display position must be a whole number of 0 or more.' }, 'error');
        setIsSubmitting(false);
        return;
      }

      if (editingOptionId) {
        // API 083 | PATCH /api/v1/admin/service-options/{record_id}
        await catalogAdminApi.updateServiceOption(editingOptionId, payload);
        toast({ ar: `تم تحديث الفئة «${payload.name}» بنجاح.`, en: `Category “${payload.name}” updated successfully.` });
      } else {
        // API 082 | POST /api/v1/admin/service-options
        const created = await catalogAdminApi.createServiceOption({ ...payload, active: true });
        toast({ ar: `تمت إضافة الفئة «${created.name}» للباقة بنجاح.`, en: `Category “${created.name}” added to the package successfully.` });
      }
      setOptName('');
      setOptPriceUsd('');
      setOptSupplierCostUsd('');
      setOptCapacity('');
      setOptNights('');
      setOptPosition('');
      setOptHotelId('');
      setOptSupplierId('');
      setEditingOptionId(null);
      setIsAddingOption(false);
      await loadOptions();
      await onUpdated?.();
    } catch (err) {
      toast(errorText(err, lang, 'فشل حفظ الفئة على السيرفر.'));
    } finally {
      setIsSubmitting(false);
    }
  };

  const openEditOption = (opt) => {
    setOptName(opt.name || '');
    setOptPriceUsd(clean(opt.price_usd));
    setOptSupplierCostUsd(clean(opt.supplier_cost_usd));
    setOptCapacity(clean(opt.capacity));
    setOptNights(clean(opt.nights));
    setOptPosition(clean(opt.position));
    setOptHotelId(opt.hotel_id ? String(opt.hotel_id) : '');
    setOptSupplierId(opt.supplier_id ? String(opt.supplier_id) : '');
    setEditingOptionId(opt.id);
    setIsAddingOption(true);
  };

  const handleToggleOptionActive = async (opt) => {
    try {
      const nextActive = !opt.active;
      // API 083 | PATCH /api/v1/admin/service-options/{record_id}
      await catalogAdminApi.updateServiceOption(opt.id, { active: nextActive });
      toast(nextActive ? { ar: `تم تفعيل فئة «${opt.name}».`, en: `Category “${opt.name}” enabled.` } : { ar: `تم تعطيل فئة «${opt.name}».`, en: `Category “${opt.name}” disabled.` });
      await loadOptions();
      await onUpdated?.();
    } catch (err) {
      toast(errorText(err, lang, 'تعذر تحديث حالة الفئة.'));
    }
  };

  return (
    <Drawer
      open={isModalOpen}
      onClose={onClose}
      eyebrow="خيارات وفئات الباقة السياحية"
      title={packageItem.name}
    >
      <div style={{ padding: '4px 0' }}>
        <p style={{ fontSize: 13, color: 'var(--muted)', marginBottom: 16 }}>
          فئات الأسعار والإقامة التابعة لهذه الباقة السياحية على الخادم.
        </p>

        {errorMsg && (
          <div
            style={{
              padding: '10px 14px',
              background: 'rgba(239, 68, 68, 0.1)',
              border: '1px solid var(--c-ef4444)',
              borderRadius: 8,
              color: 'var(--c-ef4444)',
              marginBottom: 16,
              fontSize: 13,
            }}
          >
            {errorMsg}
          </div>
        )}

        {/* Existing Options List */}
        <div style={{ marginBottom: 20 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
            <h3 style={{ fontSize: 14, fontWeight: 600 }}>الفئات المسجلة ({options.length})</h3>
            {!isAddingOption && (
              <button
                type="button"
                className="button primary"
                style={{ fontSize: 12, padding: '4px 12px', minHeight: 30 }}
                onClick={() => setIsAddingOption(true)}
              >
                + إضافة فئة / خيار جديد
              </button>
            )}
          </div>

          {isLoading ? (
            <ListRowsSkeleton count={3} rowHeight={64} />
          ) : options.length === 0 ? (
            <div
              style={{
                textAlign: 'center',
                padding: '24px 16px',
                background: 'var(--panel-alt, rgba(0,0,0,0.02))',
                borderRadius: 8,
                border: '1px dashed var(--border)',
                color: 'var(--muted)',
                fontSize: 13,
              }}
            >
              لا توجد فئات فرعية مخصصة لهذه الباقة بعد؛ سعر الباقة المسجل هو $
              {packageItem.price_usd || 0}.
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {options.map((opt) => (
                <div
                  key={opt.id}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: '12px 14px',
                    borderRadius: 8,
                    border: '1px solid var(--border)',
                    background: 'var(--surface)',
                  }}
                >
                  <div>
                    <div style={{ fontWeight: 600, fontSize: 13, display: 'flex', alignItems: 'center', gap: 8 }}>
                      <span>{opt.name}</span>
                      <span
                        style={{
                          fontSize: 10,
                          padding: '2px 6px',
                          borderRadius: 4,
                          background: opt.active !== false ? 'var(--c-eef4e7)' : 'rgba(239, 68, 68, 0.1)',
                          color: opt.active !== false ? 'var(--c-36542a)' : 'var(--c-ef4444)',
                        }}
                      >
                        {opt.active !== false ? 'نشط' : 'معطل'}
                      </span>
                    </div>
                    <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 4 }}>
                      سعر البيع: <strong>${opt.price_usd || 0}</strong>
                      {opt.nights ? ` · ${opt.nights} ليالي` : ''}
                      {opt.capacity ? ` · سعة ${opt.capacity} أشخاص` : ''}
                    </div>
                  </div>

                  <div style={{ display: 'flex', gap: 6 }}>
                    <button
                      type="button"
                      className="button secondary"
                      style={{ fontSize: 11, padding: '2px 8px', minHeight: 26 }}
                      onClick={() => openEditOption(opt)}
                    >
                      تعديل
                    </button>
                    <button
                      type="button"
                      className="button secondary"
                      style={{ fontSize: 11, padding: '2px 8px', minHeight: 26 }}
                      onClick={() => handleToggleOptionActive(opt)}
                    >
                      {opt.active !== false ? 'تعطيل' : 'تفعيل'}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Add Option Form */}
        {isAddingOption && (
          <form
            onSubmit={handleCreateOption}
            style={{
              padding: 16,
              background: 'var(--panel-alt, rgba(0,0,0,0.02))',
              borderRadius: 8,
              border: '1px solid var(--border)',
            }}
          >
            <h4 style={{ fontSize: 13, fontWeight: 600, marginBottom: 12 }}>{editingOptionId ? 'تعديل الفئة' : 'إضافة خيار أو فئة جديدة'}</h4>
            <div className="ops-form-grid">
              <label className="ops-field wide">
                <span>اسم الفئة / الغرفة / البرنامج<span className="required-mark">*</span></span>
                <input
                  type="text"
                  value={optName}
                  onChange={(e) => setOptName(e.target.value)}
                  placeholder="مثال: غرفة مزدوجة مطلة على البحر شامل الطيران والإفطار"
                  required
                />
              </label>

              <label className="ops-field">
                <span>سعر البيع بالدولار ($ USD)<span className="required-mark">*</span></span>
                <NumberInput
                  min={0}
                  value={optPriceUsd}
                  onChange={(e) => setOptPriceUsd(e.target.value)}
                  placeholder="مثال: 650"
                  required
                />
              </label>

              <label className="ops-field">
                <span>تكلفة المورد ($ USD)</span>
                <NumberInput
                  min={0}
                  value={optSupplierCostUsd}
                  onChange={(e) => setOptSupplierCostUsd(e.target.value)}
                  placeholder="مثال: 500"
                />
              </label>

              <label className="ops-field">
                <span>عدد الليالي</span>
                <NumberInput
                  allowDecimals={false}
                  min={1}
                  value={optNights}
                  onChange={(e) => setOptNights(e.target.value)}
                  placeholder="مثال: 6"
                />
              </label>

              <label className="ops-field">
                <span>سعة الأفراد</span>
                <NumberInput
                  allowDecimals={false}
                  min={1}
                  value={optCapacity}
                  onChange={(e) => setOptCapacity(e.target.value)}
                  placeholder="مثال: 2"
                />
              </label>

              <label className="ops-field">
                <span>ترتيب العرض (position)</span>
                <NumberInput
                  allowDecimals={false}
                  min={0}
                  value={optPosition}
                  onChange={(e) => setOptPosition(e.target.value)}
                />
              </label>

              <label className="ops-field">
                <span>الفندق المرتبط</span>
                <select value={optHotelId} onChange={(e) => setOptHotelId(e.target.value)}>
                  <option value="">بدون فندق مرتبط</option>
                  {hotels.map(hotel => (
                    <option key={hotel.id} value={hotel.id}>{hotel.name}</option>
                  ))}
                </select>
              </label>

              <label className="ops-field">
                <span>المورّد</span>
                <select value={optSupplierId} onChange={(e) => setOptSupplierId(e.target.value)}>
                  <option value="">بدون مورّد</option>
                  {suppliers.map(item => (
                    <option key={item.id} value={item.id}>
                      {item.name}{item.service_type ? ` · ${item.service_type}` : ''}
                    </option>
                  ))}
                </select>
              </label>

              <div className="ops-form-actions wide" style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 12 }}>
                <button
                  type="button"
                  className="button secondary"
                  onClick={() => { setIsAddingOption(false); setEditingOptionId(null); }}
                  disabled={isSubmitting}
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  className="button primary"
                  disabled={isSubmitting}
                >
                  {isSubmitting ? 'جاري الحفظ...' : editingOptionId ? 'حفظ تعديلات الفئة' : 'حفظ الفئة'}
                </button>
              </div>
            </div>
          </form>
        )}
      </div>
    </Drawer>
  );
}

