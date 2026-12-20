import React, { useState, useMemo, useEffect } from 'react';
import { usePrefs } from '../../i18n/prefs';
import { errorText } from '../../i18n/errorText';
import { Icon } from '../../components/ui/Icon';
import { NumberInput } from '../../components/ui/NumberInput';
import { catalogTypes } from '../../services/models';
import {
  catalogStorage,
  statusLabels,
  safePhotos,
  sanitize
} from '../../services/storage/catalogStorage';
import { useToast } from '../../components/ui/Toast';
import PhotoDropzone,{imageSource} from './PhotoDropzone';
import {minimumRoomPrice} from '../../services/hotelPricing';
import {catalogFormData,addPhotoFiles} from '../../services/catalogForm';

export function CatalogEditor({
  catalogKey,
  recordId,
  onBack,
  externalRecord,
  externalProviders,
  onSaveRecord,
  syncNote
}) {
  const toast = useToast();
  const { lang } = usePrefs();
  const config = catalogTypes[catalogKey];
  const allProviders = externalProviders !== undefined ? externalProviders : [];

  const existingRecord = useMemo(() => {
    if (externalRecord !== undefined) return externalRecord;
    return null;
  }, [catalogKey, recordId, externalRecord]);

  const [record, setRecord] = useState(() => {
    if (existingRecord) return JSON.parse(JSON.stringify(existingRecord));
    return catalogStorage.blankRecord(catalogKey);
  });

  const [status, setStatus] = useState(() => existingRecord?.status || 'draft');
  const [errorMsg, setErrorMsg] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (externalRecord !== undefined) {
      if (externalRecord) {
        setRecord(JSON.parse(JSON.stringify(externalRecord)));
        setStatus(externalRecord.status || 'draft');
      } else if (recordId === 'new') {
        setRecord(catalogStorage.blankRecord(catalogKey));
        setStatus('draft');
      }
    }
  }, [externalRecord, recordId, catalogKey]);

  const isExisting = Boolean(existingRecord?.id);
  const isServerMode = typeof onSaveRecord === 'function';

  // In server mode, tours/cars get extra explicit fields so no supplier
  // cost, price basis, pickup point, or description is invented on save.
  // The provider dropdown lists suppliers by their real service_type.
  const effectiveFields = useMemo(() => {
    if (!isServerMode || !['tours', 'cars'].includes(catalogKey)) {
      return config.fields;
    }
    const providerTypeLabels = {
      flight: 'طيران',
      hotel: 'فندق',
      package: 'باقة',
      car: 'سيارات',
      transfer: 'نقل',
      tour: 'جولات',
    };
    const relevantTypes = catalogKey === 'tours' ? ['tour'] : ['car', 'transfer'];
    return config.fields.flatMap(field => {
      if (field.key === 'serviceProvider') {
        return [{
          ...field,
          label: catalogKey === 'tours' ? 'مزوّد الجولات (اختياري)' : 'مزوّد النقل/السيارات',
          options: ({ providers }) => (providers || [])
            .filter(provider =>
              relevantTypes.includes(provider.serviceType) ||
              String(provider.id) === String(record.serviceProvider || ''))
            .map(provider => ({
              value: provider.id,
              label: `${provider.name} · ${provider.serviceType
                ? (providerTypeLabels[provider.serviceType] || provider.serviceType)
                : 'نوع غير محدد'}${provider.status === 'archived'
                ? ' · مؤرشف'
                : provider.status === 'draft' ? ' · مسودة' : ''}`,
            })),
        }];
      }
      if (catalogKey === 'tours' && field.key === 'priceUSD') {
        return [
          field,
          {
            key: 'supplierCostUSD',
            label: 'تكلفة المورّد بالدولار',
            type: 'number',
            required: true,
            min: 0.01,
            step: 0.01,
            help: 'التكلفة الفعلية من المورّد؛ لا تُحسب تلقائيًا من سعر البيع.',
          },
          {
            key: 'priceBasisEnum',
            label: 'أساس السعر عند الحجز',
            type: 'select',
            options: [
              { value: 'per_person', label: 'للفرد' },
              { value: 'per_group', label: 'للمجموعة' },
              { value: 'legacy', label: 'قديم (legacy)' },
            ],
            help: 'اختياري؛ إن تُرك فارغًا لا يُرسل إلى الخادم.',
          },
          {
            key: 'minimumGuests',
            label: 'الحد الأدنى للضيوف',
            type: 'number',
            min: 1,
            step: 1,
            help: 'اختياري؛ إن تُرك فارغًا لا يُرسل إلى الخادم.',
          },
          {
            key: 'pickupLocation',
            label: 'نقطة الالتقاط',
            type: 'text',
            placeholder: 'اختياري',
          },
          {
            key: 'dropoffLocation',
            label: 'نقطة النزول',
            type: 'text',
            placeholder: 'اختياري',
          },
          {
            key: 'description',
            label: 'وصف الجولة',
            type: 'textarea',
            placeholder: 'اختياري؛ لا يُنسخ من المسار تلقائيًا',
          },
        ];
      }
      if (catalogKey === 'cars' && field.key === 'cityPrices') {
        return [{
          ...field,
          fields: [
            ...field.fields,
            {
              key: 'pickup_supplier_cost_usd',
              label: 'تكلفة المورّد للاستقبال بالدولار',
              type: 'number',
              required: true,
              min: 0.01,
              step: 0.01,
            },
            {
              key: 'roundtrip_supplier_cost_usd',
              label: 'تكلفة المورّد للذهاب والعودة بالدولار',
              type: 'number',
              required: true,
              min: 0.01,
              step: 0.01,
            },
          ],
        }];
      }
      return [field];
    });
  }, [isServerMode, catalogKey, config.fields, record.serviceProvider]);

  // Field change helpers
  const handleFieldChange = (key, value) => {
    setRecord(prev => ({ ...prev, [key]: value }));
  };

  const handleRepeatAdd = (fieldKey, subFields, maxItems = 20) => {
    const currentList = Array.isArray(record[fieldKey]) ? record[fieldKey] : [];
    if (currentList.length >= maxItems) return;
    const blankRow = sanitize({}, subFields);
    setRecord(prev => ({
      ...prev,
      [fieldKey]: [...currentList, blankRow]
    }));
  };

  const handleRepeatRemove = (fieldKey, index) => {
    const currentList = Array.isArray(record[fieldKey]) ? record[fieldKey] : [];
    const nextList = currentList.filter((_, i) => i !== index);
    setRecord(prev => ({
      ...prev,
      [fieldKey]: nextList
    }));
  };

  const handleRepeatFieldChange = (fieldKey, index, subKey, value) => {
    const currentList = Array.isArray(record[fieldKey]) ? [...record[fieldKey]] : [];
    currentList[index] = { ...currentList[index], [subKey]: value };
    setRecord(prev => ({
      ...prev,
      [fieldKey]: currentList
    }));
  };

  // Nested repeat (e.g. room.availability inside room)
  const handleNestedRepeatAdd = (parentKey, parentIdx, childKey, subFields, maxItems = 20) => {
    const currentList = Array.isArray(record[parentKey]) ? [...record[parentKey]] : [];
    const parentRow = currentList[parentIdx] || {};
    const childList = Array.isArray(parentRow[childKey]) ? parentRow[childKey] : [];
    if (childList.length >= maxItems) return;
    const blankChild = sanitize({}, subFields);
    parentRow[childKey] = [...childList, blankChild];
    currentList[parentIdx] = parentRow;
    setRecord(prev => ({ ...prev, [parentKey]: currentList }));
  };

  const handleNestedRepeatRemove = (parentKey, parentIdx, childKey, childIdx) => {
    const currentList = Array.isArray(record[parentKey]) ? [...record[parentKey]] : [];
    const parentRow = currentList[parentIdx] || {};
    const childList = Array.isArray(parentRow[childKey]) ? parentRow[childKey] : [];
    parentRow[childKey] = childList.filter((_, i) => i !== childIdx);
    currentList[parentIdx] = parentRow;
    setRecord(prev => ({ ...prev, [parentKey]: currentList }));
  };

  const handleNestedRepeatFieldChange = (parentKey, parentIdx, childKey, childIdx, subKey, value) => {
    const currentList = Array.isArray(record[parentKey]) ? [...record[parentKey]] : [];
    const parentRow = currentList[parentIdx] || {};
    const childList = Array.isArray(parentRow[childKey]) ? [...parentRow[childKey]] : [];
    childList[childIdx] = { ...childList[childIdx], [subKey]: value };
    parentRow[childKey] = childList;
    currentList[parentIdx] = parentRow;
    setRecord(prev => ({ ...prev, [parentKey]: currentList }));
  };

  const handleSubmit = async e => {
    e.preventDefault();
    if (isSubmitting) return;
    setErrorMsg('');
    setIsSubmitting(true);
    try {
      const candidate = {
        ...record,
        status,
        updatedAt: new Date().toISOString()
      };
      if (onSaveRecord) {
        // Server mode applies the model validation before saving
        // (published tour photo/inclusions, duplicate car city,
        // round-trip price >= pickup price, ...). A supplier whose real
        // type is 'car' satisfies the cars model, which expects 'transfer'.
        const providersForValidation = allProviders.map(provider =>
          catalogKey === 'cars' && provider.serviceType === 'car'
            ? { ...provider, serviceType: 'transfer' }
            : provider);
        const modelError = config.validate?.(candidate, {
          providers: providersForValidation,
        });
        if (modelError) throw new Error(modelError);

        if (catalogKey === 'tours') {
          const supplierCost = candidate.supplierCostUSD;
          if (
            supplierCost == null || supplierCost === '' ||
            !Number.isFinite(Number(supplierCost)) || Number(supplierCost) <= 0
          ) {
            throw new Error('أدخل تكلفة المورّد للجولة بالدولار (أكبر من صفر) قبل الحفظ؛ لا تُحسب تلقائيًا من سعر البيع.');
          }
          if (
            candidate.minimumGuests != null && candidate.minimumGuests !== '' &&
            (!Number.isInteger(Number(candidate.minimumGuests)) ||
              Number(candidate.minimumGuests) < 1)
          ) {
            throw new Error('الحد الأدنى للضيوف يجب أن يكون رقمًا صحيحًا من 1 فأكثر، أو اتركه فارغًا.');
          }
        }

        if (catalogKey === 'cars') {
          for (const row of candidate.cityPrices || []) {
            const cityName = String(row.city || '').trim() || 'المدينة المحددة';
            const pickupCost = row.pickup_supplier_cost_usd;
            const roundtripCost = row.roundtrip_supplier_cost_usd;
            if (
              pickupCost == null || pickupCost === '' ||
              !Number.isFinite(Number(pickupCost)) || Number(pickupCost) <= 0
            ) {
              throw new Error(`أدخل تكلفة المورّد للاستقبال في ${cityName} بالدولار (أكبر من صفر) قبل الحفظ.`);
            }
            if (
              roundtripCost == null || roundtripCost === '' ||
              !Number.isFinite(Number(roundtripCost)) || Number(roundtripCost) <= 0
            ) {
              throw new Error(`أدخل تكلفة المورّد للذهاب والعودة في ${cityName} بالدولار (أكبر من صفر) قبل الحفظ.`);
            }
          }
        }
      }
      const form = await addPhotoFiles(catalogFormData(candidate),candidate);
      if (onSaveRecord) {
        const saved = await onSaveRecord(candidate, form);
        if (saved?.partialWarning) {
          toast(saved.partialWarning);
        } else {
          toast({ ar: `تم حفظ ${saved?.name || candidate.name} بنجاح.`, en: `${saved?.name || candidate.name} saved successfully.` });
        }
      } else {
        // No server save handler is wired for this catalog: fail
        // explicitly instead of saving in the browser.
        await catalogStorage.saveForm(catalogKey, candidate, form);
      }
      onBack();
    } catch (err) {
      setErrorMsg(errorText(err, lang, 'تعذر حفظ التغييرات.'));
    } finally {
      setIsSubmitting(false);
    }
  };

  const renderField = (field, value, onChange) => {
    const id = `field-${field.key}`;

    if (field.type === 'checkbox') {
      return (
        <label className="editor-checkbox" htmlFor={id} key={field.key}>
          <input
            type="checkbox"
            id={id}
            checked={Boolean(value)}
            onChange={e => onChange(e.target.checked)}
          />
          <span>{field.label}</span>
        </label>
      );
    }

    if (field.type === 'select') {
      const opts = typeof field.options === 'function'
        ? field.options({ providers: allProviders })
        : (field.options || []);

      return (
        <div className="editor-field" key={field.key}>
          <label htmlFor={id}>
            {field.label}
            {field.required && <span className="required-mark">*</span>}
          </label>
          <select
            id={id}
            value={value ?? ''}
            onChange={e => onChange(e.target.value)}
            required={field.required}
          >
            <option value="">اختر...</option>
            {opts.map(opt => {
              const val = typeof opt === 'string' ? opt : opt.value;
              const lbl = typeof opt === 'string' ? opt : opt.label;
              return <option key={val} value={val}>{lbl}</option>;
            })}
          </select>
          {field.help && <small className="field-hint">{field.help}</small>}
        </div>
      );
    }

    if (field.type === 'photos') {
      return <PhotoDropzone key={field.key} label={field.label} value={safePhotos(value)} onChange={onChange}/>;
    }

    if (field.type === 'textarea') {
      return (
        <div className="editor-field wide-field" key={field.key}>
          <label htmlFor={id}>
            {field.label}
            {field.required && <span className="required-mark">*</span>}
          </label>
          <textarea
            id={id}
            placeholder={field.placeholder || ''}
            value={value ?? ''}
            onChange={e => onChange(e.target.value)}
            required={field.required}
          />
          {field.help && <small className="field-hint">{field.help}</small>}
        </div>
      );
    }

    return (
      <div className="editor-field" key={field.key}>
        <label htmlFor={id}>
          {field.label}
          {field.required && <span className="required-mark">*</span>}
        </label>
        {field.type === 'number' ? (
          <NumberInput
            id={id}
            value={value ?? ''}
            placeholder={field.placeholder || ''}
            min={field.min}
            max={field.max}
            allowDecimals={!field.step || Number(field.step) < 1}
            onChange={e => {
              const v = e.target.value === '' ? null : Number(e.target.value);
              onChange(v);
            }}
            required={field.required}
          />
        ) : (
          <input
            id={id}
            type={field.type === 'date' ? 'date' : 'text'}
            value={value ?? ''}
            placeholder={field.placeholder || ''}
            min={field.min}
            max={field.max}
            step={field.step}
            onChange={e => onChange(e.target.value)}
            required={field.required}
          />
        )}
        {field.help && <small className="field-hint">{field.help}</small>}
      </div>
    );
  };

  const helpText = useMemo(() => {
    switch (catalogKey) {
      case 'hotels':
        return 'أضف صور الفندق، ثم عرّف أنواع الغرف وسعتها وسعرها والفطور لكل نوع.';
      case 'packages':
        return 'حدّد عدد أيام البرنامج ومدنه وخيارات الفنادق، مع توضيح الأسعار والخدمات المشمولة.';
      case 'tours':
        return 'أضف مسار الجولة وصورها ومدتها وسعر المجموعة والخدمات المشمولة.';
      case 'cars':
        return 'حدّد سعة الركاب والحقائب، ثم أدخل سعر رحلة الاستقبال أو الذهاب والعودة لكل مدينة.';
      default:
        return 'حدّد نوع الخدمة وطريقة توفيرها. مفاتيح الربط الحقيقية تُدار لاحقًا على السيرفر.';
    }
  }, [catalogKey]);

  return (
    <div id="catalog-view">
      <div className="page-heading catalog-heading editor-heading">
        <div>
          <button type="button" className="editor-back" onClick={onBack}>
            <i><Icon name="back" /></i>
            {config.title}
          </button>
          <h1 id="catalog-title" tabIndex={-1}>
            {isExisting ? `تعديل ${config.singular}` : config.addLabel}
          </h1>
          <p>{isServerMode
            ? 'الحفظ يرسل التغييرات إلى الخادم.'
            : 'غير متاح حاليًا: الحفظ على الخادم غير مربوط لهذا القسم.'}</p>
        </div>
        <div className="heading-actions">
          <button type="button" className="button secondary" onClick={onBack}>
            إلغاء
          </button>
          <button type="submit" form="catalog-form" className="button primary" disabled={isSubmitting}>
            <i><Icon name="check" /></i>
            {isSubmitting ? 'جاري الحفظ…' : 'حفظ التغييرات'}
          </button>
        </div>
      </div>

      <form id="catalog-form" className="catalog-editor" encType="multipart/form-data" onSubmit={handleSubmit}>
        <div className="editor-main">
          {errorMsg && (
            <div id="catalog-error" className="form-error" role="alert" tabIndex={-1}>
              {errorMsg}
            </div>
          )}

          <section className="panel editor-section">
            <div className="editor-section-heading">
              <span className="metric-icon">
                <i><Icon name={config.icon} /></i>
              </span>
              <div>
                <h2>بيانات {config.singular}</h2>
                <p>الحقول المشار إليها بـ * مطلوبة.</p>
              </div>
            </div>

            <div className="editor-grid">
              {effectiveFields.map(field => {
                if (field.type === 'repeat') {
                  const rows = Array.isArray(record[field.key]) ? record[field.key] : [];
                  const legendPrefix = catalogKey === 'hotels' ? 'نوع الغرفة' : catalogKey === 'packages' ? 'خيار الفندق' : 'الخيار';

                  return (
                    <section className="repeat-section wide-field" key={field.key}>
                      <div className="repeat-heading">
                        <div>
                          <h3>{field.label}</h3>
                          <p>أضف كل خيار بتفاصيله المستقلة.</p>
                        </div>
                        <span className="count-chip">{rows.length}</span>
                      </div>

                      <div className="repeat-rows">
                        {rows.map((row, rIdx) => (
                          <fieldset className="repeat-card" key={rIdx}>
                            <legend>{legendPrefix} {rIdx + 1}</legend>
                            <button
                              type="button"
                              className="repeat-remove"
                              aria-label={`إزالة الخيار ${rIdx + 1}`}
                              onClick={() => handleRepeatRemove(field.key, rIdx)}
                            >
                              <i><Icon name="trash" /></i>
                            </button>
                            <div className="editor-grid">
                              {field.fields.map(subField => {
                                // Nested repeat (e.g. availability periods inside rooms)
                                if (subField.type === 'repeat') {
                                  const nestedRows = Array.isArray(row[subField.key]) ? row[subField.key] : [];
                                  return (
                                    <section className="repeat-section wide-field" key={subField.key}>
                                      <div className="repeat-heading">
                                        <div>
                                          <h3>{subField.label}</h3>
                                        </div>
                                        <span className="count-chip">{nestedRows.length}</span>
                                      </div>
                                      <div className="repeat-rows">
                                        {nestedRows.map((nRow, nIdx) => (
                                          <fieldset className="repeat-card" key={nIdx}>
                                            <legend>فترة السعر والتوافر {nIdx + 1}</legend>
                                            <button
                                              type="button"
                                              className="repeat-remove"
                                              aria-label={`إزالة الفترة ${nIdx + 1}`}
                                              onClick={() => handleNestedRepeatRemove(field.key, rIdx, subField.key, nIdx)}
                                            >
                                              <i><Icon name="trash" /></i>
                                            </button>
                                            <div className="editor-grid">
                                              {subField.fields.map(nField =>
                                                renderField(
                                                  nField,
                                                  nRow[nField.key],
                                                  val => handleNestedRepeatFieldChange(field.key, rIdx, subField.key, nIdx, nField.key, val)
                                                )
                                              )}
                                            </div>
                                          </fieldset>
                                        ))}
                                      </div>
                                      <button
                                        type="button"
                                        className="button secondary repeat-add"
                                        onClick={() => handleNestedRepeatAdd(field.key, rIdx, subField.key, subField.fields, subField.maxItems)}
                                      >
                                        <i><Icon name="plus" /></i>
                                        {subField.addLabel || 'إضافة فترة توافر'}
                                      </button>
                                    </section>
                                  );
                                }

                                return renderField(
                                  subField,
                                  row[subField.key],
                                  val => handleRepeatFieldChange(field.key, rIdx, subField.key, val)
                                );
                              })}
                            </div>
                          </fieldset>
                        ))}
                      </div>

                      <button
                        type="button"
                        className="button secondary repeat-add"
                        onClick={() => handleRepeatAdd(field.key, field.fields, field.maxItems)}
                        disabled={rows.length >= (field.maxItems || 20)}
                      >
                        <i><Icon name="plus" /></i>
                        {field.addLabel || 'إضافة خيار'}
                      </button>
                    </section>
                  );
                }

                return renderField(field, record[field.key], val => handleFieldChange(field.key, val));
              })}
            </div>
          </section>
        </div>

        <aside className="editor-aside">
          {catalogKey==='hotels'&&<section className="hotel-price-summary"><span>الليلة تبدأ من</span><strong>{minimumRoomPrice(record.rooms)?.toLocaleString('en-US')||'—'} <small>د.ع</small></strong>{(record.rooms||[]).map((room,i)=><article className="hotel-room-preview" key={i}>{room.photos?.[0]&&<img src={imageSource(room.photos[0])} alt={room.name||'الغرفة'}/>}<strong>{room.name||`نوع الغرفة ${i+1}`}</strong><small>{room.capacity||'—'} · {room.bedType||'—'}</small><span className="hotel-room-price">{Number(room.nightlyPrice||0).toLocaleString('en-US')} د.ع</span></article>)}</section>}
          <section className="panel publishing-panel">
            <h2>حالة العرض</h2>
            <label htmlFor="record-status">{isServerMode ? 'حالة النشر على الخادم' : 'حالة النشر'}</label>
            <select
              id="record-status"
              value={status}
              onChange={e => setStatus(e.target.value)}
            >
              {Object.entries(statusLabels).map(([k, lbl]) => (
                <option key={k} value={k}>{lbl}</option>
              ))}
            </select>
            <p>
              {isServerMode
                ? '«منشور» يعني أن السجل منشور على الخادم ومتاح لتطبيق المسافرين.'
                : 'غير متاح حاليًا: لا تُحفظ التغييرات ولا تُرسل إلى الخادم من هذا المسار.'}
            </p>
            <div className="editor-source">
              <span className="tiny-dot green"></span>
              {syncNote || (isServerMode ? 'الحفظ على الخادم' : 'غير متاح حاليًا')}
            </div>
          </section>

          <section className="panel editor-help">
            <h3>تنظيم واضح لكل خدمة</h3>
            <p>{helpText}</p>
          </section>
        </aside>
      </form>
    </div>
  );
}

export default CatalogEditor;

