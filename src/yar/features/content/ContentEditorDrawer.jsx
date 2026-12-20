import React, { useState, useEffect, useMemo } from 'react';
import { usePrefs } from '../../i18n/prefs';
import { errorText } from '../../i18n/errorText';
import { contentModel as M } from '../../services/models';
import { catalogStorage } from '../../services/storage/catalogStorage';
import Drawer from '../../components/ui/Drawer';
import { Icon } from '../../components/ui/Icon';
import { isAuthenticated } from '../../services/api/authApi';
import { appContentApi } from '../../services/api/appContentApi';

const HERO = '/assets/content/tehran-airplane-window-v2.png';
const targets = {
  packages: 'الباقات السياحية',
  package: 'باقة محددة',
  hotels: 'الفنادق',
  flights: 'الطيران',
  transfers: 'النقل',
  tours: 'الجولات السياحية',
  destination: 'الوجهات',
  help: 'المساعدة',
};

const faqCategories = {
  general: 'عام',
  flight: 'الطيران',
  hotel: 'الفنادق',
  package: 'الباقات',
  transfer: 'النقل',
  tour: 'الجولات',
  account: 'الحساب',
  payment: 'الدفع',
};

const notificationCategories = { offer: 'عرض', service: 'خدمة', info: 'معلومة' };
const audiences = { all: 'الجميع', registered: 'المستخدمون المسجلون', guests: 'الزوار' };
const cities = ['مشهد', 'طهران', 'شيراز', 'أصفهان', 'شمال إيران', 'ماسوله'];

const images = [
  { value: 'assets/content/mashhad.jpg', label: 'مشهد' },
  { value: 'assets/content/tehran.jpg', label: 'طهران' },
  { value: 'assets/content/shiraz.jpg', label: 'شيراز' },
  { value: 'assets/content/north.jpg', label: 'شمال إيران' },
  { value: 'assets/content/masuleh.jpg', label: 'ماسوله' },
];

export default function ContentEditorDrawer({
  isOpen,
  onClose,
  type,
  record,
  externalPackages = null,
  isSubmitting = false,
  onSave,
  onDiscard,
}) {
  const { lang } = usePrefs();
  const hasAuth = isAuthenticated();
  const [formData, setFormData] = useState({});
  const [imageLibraryChoice, setImageLibraryChoice] = useState('custom');
  const [remoteMedia, setRemoteMedia] = useState([]);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [showDraftPreview, setShowDraftPreview] = useState(false);
  const [error, setError] = useState('');

  const packages = useMemo(
    () => (externalPackages !== null ? externalPackages : catalogStorage.getRecords('packages')),
    [externalPackages],
  );
  const publishedPackages = useMemo(
    () => packages.filter((p) => p.status === 'published'),
    [packages],
  );

  useEffect(() => {
    if (!isOpen || !hasAuth || !['banners', 'destinations'].includes(type)) return;
    appContentApi
      .listMedia()
      .then((res) => setRemoteMedia(res.items || []))
      .catch(() => {});
  }, [isOpen, hasAuth, type]);

  useEffect(() => {
    if (isOpen) {
      const working = record?.draft || record?.published || {};
      const payload = M.normalizePayload(type, JSON.parse(JSON.stringify(working)));
      // The selects below display a default when the field is empty; write that
      // same default into state so what the editor sees is what gets sent,
      // instead of submitting an empty string outside the CMS enums.
      if (type === 'faqs' && !payload.category) payload.category = 'general';
      if (type === 'notifications') {
        if (!payload.category) payload.category = 'info';
        if (!payload.audience) payload.audience = 'all';
        if (!payload.target) payload.target = 'none';
      }
      if (type === 'banners') {
        if (!payload.target) payload.target = 'packages';
        if (payload.target === 'package' && !payload.nights) payload.nights = '5';
      }
      setFormData(payload);
      setError('');
      setShowDraftPreview(false);

      if (['banners', 'destinations'].includes(type)) {
        const isLib = images.some((img) => img.value === payload.image);
        setImageLibraryChoice(isLib ? payload.image : 'custom');
      }
    }
  }, [isOpen, type, record]);

  const handleImageChoiceChange = (e) => {
    const val = e.target.value;
    setImageLibraryChoice(val);
    if (val !== 'custom') {
      setFormData((prev) => ({ ...prev, image: val }));
    }
  };

  const handleSave = async (publish = false) => {
    setError('');
    try {
      await onSave(formData, publish);
    } catch (err) {
      setError(errorText(err, lang, 'تعذر حفظ المحتوى.'));
    }
  };

  const handleUploadImageFile = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingImage(true);
    setError('');
    try {
      const uploaded = await appContentApi.uploadMedia(file, file.name);
      if (uploaded?.id) {
        try {
          await appContentApi.publishMedia(uploaded.id, true);
        } catch (publishErr) {
          setError(
            errorText(
              publishErr,
              lang,
              'رُفعت الصورة لكن تعذر نشرها؛ قد لا تظهر للمسافرين حتى تُنشر من مكتبة الوسائط.',
            ),
          );
        }
      }
      const mediaUrl = uploaded?.url || (uploaded?.id ? `/api/v1/media/${uploaded.id}` : '');
      if (mediaUrl) {
        setFormData((prev) => ({ ...prev, image: mediaUrl }));
        setImageLibraryChoice('custom');
        setRemoteMedia((prev) => [uploaded, ...prev]);
      }
    } catch (err) {
      setError(errorText(err, lang, 'تعذر رفع الصورة إلى الخادم.'));
    } finally {
      setUploadingImage(false);
      e.target.value = '';
    }
  };

  const titleText =
    type === 'home'
      ? 'تحرير مقدمة الرئيسية'
      : type === 'support'
        ? 'تحرير الدعم والتواصل'
        : `${record ? 'تعديل' : 'إضافة'} ${
            type === 'banners'
              ? 'بنر'
              : type === 'destinations'
                ? 'وجهة مميزة'
                : type === 'notifications'
                  ? 'إشعار'
                  : type === 'page'
                    ? 'صفحة'
                    : 'سؤال شائع'
          }`;

  return (
    <Drawer
      isOpen={isOpen}
      onClose={onClose}
      title={titleText}
      badgeText={M.kinds[type] || 'تحرير المحتوى'}
    >
      <p className="drawer-note">
        يمكن حفظ بيانات غير مكتملة كمسودة. النشر يراجع الحقول وينسخ النسخة المعتمدة إلى معاينة
        التطبيق؛ تبقى النسخة المنشورة الحالية كما هي عند حفظ المسودة.
      </p>

      <form
        id="cms-editor-form"
        className="cms-form"
        onSubmit={(e) => {
          e.preventDefault();
        }}
      >
        {error && (
          <div className="cms-form-error" role="alert" tabIndex="-1">
            {error}
          </div>
        )}

        <div className="cms-form-grid">
          {type === 'home' && (
            <>
              <label className="cms-field cms-wide" htmlFor="cms-field-title">
                <span>عنوان الرئيسية<span className="required-mark">*</span></span>
                <input
                  id="cms-field-title"
                  maxLength={80}
                  value={formData.title || ''}
                  onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                />
              </label>

              <label className="cms-field cms-wide" htmlFor="cms-field-tagline">
                <span>النص التعريفي<span className="required-mark">*</span></span>
                <textarea
                  id="cms-field-tagline"
                  maxLength={160}
                  rows={3}
                  value={formData.tagline || ''}
                  onChange={(e) => setFormData({ ...formData, tagline: e.target.value })}
                />
              </label>

              <div className="cms-editor-locked cms-wide">
                <div className="cms-media">
                  <img src={HERO} alt="صورة الرئيسية المعتمدة" />
                </div>
                <span>صورة الرئيسية المعتمدة ثابتة.</span>
              </div>
            </>
          )}

          {type === 'support' && (
            <>
              <label className="cms-field cms-wide" htmlFor="cms-field-title">
                <span>عنوان الدعم<span className="required-mark">*</span></span>
                <input
                  id="cms-field-title"
                  maxLength={80}
                  value={formData.title || ''}
                  onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                />
              </label>

              <label className="cms-field cms-wide" htmlFor="cms-field-body">
                <span>النص التعريفي<span className="required-mark">*</span></span>
                <textarea
                  id="cms-field-body"
                  maxLength={300}
                  rows={3}
                  value={formData.body || ''}
                  onChange={(e) => setFormData({ ...formData, body: e.target.value })}
                />
              </label>

              <label className="cms-field cms-wide" htmlFor="cms-field-whatsapp">
                <span>رقم واتساب · رمز الدولة والأرقام<span className="required-mark">*</span></span>
                <input
                  id="cms-field-whatsapp"
                  maxLength={25}
                  inputMode="tel"
                  dir="ltr"
                  value={formData.whatsapp || ''}
                  onChange={(e) => setFormData({ ...formData, whatsapp: e.target.value })}
                />
                <small>رقم النشاط المعتمد: 9647831400500</small>
              </label>

              <label className="cms-field cms-wide" htmlFor="cms-field-phone">
                <span>رقم الهاتف (اختياري)</span>
                <input
                  id="cms-field-phone"
                  maxLength={25}
                  inputMode="tel"
                  dir="ltr"
                  value={formData.phone || ''}
                  onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                />
              </label>

              <label className="cms-field cms-wide" htmlFor="cms-field-buttonLabel">
                <span>نص زر التواصل</span>
                <input
                  id="cms-field-buttonLabel"
                  maxLength={40}
                  value={formData.buttonLabel || ''}
                  onChange={(e) => setFormData({ ...formData, buttonLabel: e.target.value })}
                />
              </label>

              <label className="cms-field cms-wide" htmlFor="cms-field-message">
                <span>نص الرسالة المقترحة</span>
                <textarea
                  id="cms-field-message"
                  maxLength={300}
                  rows={3}
                  value={formData.message || ''}
                  onChange={(e) => setFormData({ ...formData, message: e.target.value })}
                />
                <small>يظهر كإعداد محتوى فقط؛ لا تُرسل المعاينة رسائل.</small>
              </label>

              <label className="cms-field cms-wide" htmlFor="cms-field-hours">
                <span>أوقات العمل (اختياري)</span>
                <input
                  id="cms-field-hours"
                  maxLength={120}
                  value={formData.hours || ''}
                  onChange={(e) => setFormData({ ...formData, hours: e.target.value })}
                />
              </label>
            </>
          )}

          {type === 'page' && (
            <>
              <label className="cms-field cms-wide" htmlFor="cms-field-slug">
                <span>رابط الصفحة (slug)<span className="required-mark">*</span></span>
                <input
                  id="cms-field-slug"
                  dir="ltr"
                  value={formData.slug || ''}
                  onChange={(ev) => setFormData({ ...formData, slug: ev.target.value })}
                />
              </label>
              <label className="cms-field cms-wide" htmlFor="cms-field-page-title">
                <span>عنوان الصفحة<span className="required-mark">*</span></span>
                <input
                  id="cms-field-page-title"
                  value={formData.title || ''}
                  onChange={(ev) => setFormData({ ...formData, title: ev.target.value })}
                />
              </label>
              <label className="cms-field cms-wide" htmlFor="cms-field-excerpt">
                <span>نبذة مختصرة</span>
                <textarea
                  id="cms-field-excerpt"
                  rows={2}
                  value={formData.excerpt || ''}
                  onChange={(ev) => setFormData({ ...formData, excerpt: ev.target.value })}
                />
              </label>
              <label className="cms-field cms-wide" htmlFor="cms-field-body-html">
                <span>محتوى الصفحة</span>
                <textarea
                  id="cms-field-body-html"
                  rows={8}
                  value={formData.body_html || ''}
                  onChange={(ev) => setFormData({ ...formData, body_html: ev.target.value })}
                />
              </label>
            </>
          )}

          {type === 'faqs' && (
            <>
              <label className="cms-field cms-wide" htmlFor="cms-field-category">
                <span>التصنيف<span className="required-mark">*</span></span>
                <select
                  id="cms-field-category"
                  value={formData.category || 'general'}
                  onChange={(e) => setFormData({ ...formData, category: e.target.value })}
                >
                  {Object.entries(faqCategories).map(([val, label]) => (
                    <option key={val} value={val}>
                      {label}
                    </option>
                  ))}
                </select>
              </label>

              <label className="cms-field cms-wide" htmlFor="cms-field-question">
                <span>السؤال<span className="required-mark">*</span></span>
                <input
                  id="cms-field-question"
                  maxLength={160}
                  value={formData.question || ''}
                  onChange={(e) => setFormData({ ...formData, question: e.target.value })}
                />
              </label>

              <label className="cms-field cms-wide" htmlFor="cms-field-answer">
                <span>الإجابة<span className="required-mark">*</span></span>
                <textarea
                  id="cms-field-answer"
                  maxLength={2000}
                  rows={6}
                  value={formData.answer || ''}
                  onChange={(e) => setFormData({ ...formData, answer: e.target.value })}
                />
              </label>
            </>
          )}

          {type === 'notifications' && (
            <>
              <label className="cms-field cms-wide" htmlFor="cms-field-title">
                <span>عنوان الإشعار<span className="required-mark">*</span></span>
                <input
                  id="cms-field-title"
                  maxLength={80}
                  value={formData.title || ''}
                  onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                />
              </label>

              <label className="cms-field cms-wide" htmlFor="cms-field-body">
                <span>نص الإشعار<span className="required-mark">*</span></span>
                <textarea
                  id="cms-field-body"
                  maxLength={300}
                  rows={3}
                  value={formData.body || ''}
                  onChange={(e) => setFormData({ ...formData, body: e.target.value })}
                />
              </label>

              <label className="cms-field" htmlFor="cms-field-category">
                <span>نوع الإشعار<span className="required-mark">*</span></span>
                <select
                  id="cms-field-category"
                  value={formData.category || 'info'}
                  onChange={(e) => setFormData({ ...formData, category: e.target.value })}
                >
                  {Object.entries(notificationCategories).map(([val, label]) => (
                    <option key={val} value={val}>
                      {label}
                    </option>
                  ))}
                </select>
              </label>

              <label className="cms-field" htmlFor="cms-field-audience">
                <span>الجمهور المقصود<span className="required-mark">*</span></span>
                <select
                  id="cms-field-audience"
                  value={formData.audience || 'all'}
                  onChange={(e) => setFormData({ ...formData, audience: e.target.value })}
                >
                  {Object.entries(audiences).map(([val, label]) => (
                    <option key={val} value={val}>
                      {label}
                    </option>
                  ))}
                </select>
              </label>

              <label className="cms-field cms-wide" htmlFor="cms-field-target">
                <span>وجهة الفتح</span>
                <select
                  id="cms-field-target"
                  value={formData.target || 'none'}
                  onChange={(e) => setFormData({ ...formData, target: e.target.value })}
                >
                  <option value="none">دون زر فتح</option>
                  {Object.entries(targets)
                    .filter(([val]) => val !== 'package')
                    .map(([val, label]) => (
                      <option key={val} value={val}>
                        {label}
                      </option>
                    ))}
                </select>
              </label>

              <label className="cms-field" htmlFor="cms-field-start">
                <span>بداية العرض (اختياري)</span>
                <input
                  id="cms-field-start"
                  type="date"
                  value={formData.startDate || ''}
                  onChange={(e) => setFormData({ ...formData, startDate: e.target.value })}
                />
              </label>

              <label className="cms-field" htmlFor="cms-field-end">
                <span>نهاية العرض (اختياري)</span>
                <input
                  id="cms-field-end"
                  type="date"
                  value={formData.endDate || ''}
                  onChange={(e) => setFormData({ ...formData, endDate: e.target.value })}
                />
              </label>
              <p className="cms-date-note cms-wide">
                بتوقيت بغداد، ويشمل العرض يومي البداية والنهاية. التاريخ الفارغ يترك الحد المقابل
                مفتوحًا.
              </p>
            </>
          )}

          {['banners', 'destinations'].includes(type) && (
            <>
              {type === 'destinations' && (
                <label className="cms-field cms-wide" htmlFor="cms-field-city">
                  <span>الوجهة<span className="required-mark">*</span></span>
                  <select
                    id="cms-field-city"
                    value={formData.city || ''}
                    onChange={(e) => setFormData({ ...formData, city: e.target.value })}
                  >
                    <option value="">اختر وجهة</option>
                    {cities.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </label>
              )}

              <label className="cms-field cms-wide" htmlFor="cms-field-title">
                <span>العنوان<span className="required-mark">*</span></span>
                <input
                  id="cms-field-title"
                  maxLength={80}
                  value={formData.title || ''}
                  onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                />
              </label>

              <label className="cms-field cms-wide" htmlFor="cms-field-body">
                <span>وصف مختصر</span>
                <textarea
                  id="cms-field-body"
                  maxLength={300}
                  rows={3}
                  value={formData.body || ''}
                  onChange={(e) => setFormData({ ...formData, body: e.target.value })}
                />
              </label>

              {/* Image Picker */}
              <div className="cms-image-controls cms-wide">
                <label className="cms-field" htmlFor="cms-image-library">
                  <span>مصدر الصورة</span>
                  <select
                    id="cms-image-library"
                    value={imageLibraryChoice}
                    onChange={handleImageChoiceChange}
                  >
                    {(hasAuth ? remoteMedia : images).map((img) => (
                      <option
                        key={img.value || img.id}
                        value={img.value || img.url || `/api/v1/media/${img.id}`}
                      >
                        مكتبة الصور · {img.label || img.name || `#${img.id}`}
                      </option>
                    ))}
                    <option value="custom">رابط صورة HTTPS</option>
                  </select>
                </label>

                {hasAuth && (
                  <label className="cms-field" htmlFor="cms-upload-file">
                    <span>رفع صورة جديدة</span>
                    <input
                      id="cms-upload-file"
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      disabled={uploadingImage}
                      onChange={handleUploadImageFile}
                    />
                  </label>
                )}

                <label className="cms-field" htmlFor="cms-field-image">
                  <span>رابط الصورة أو مسارها<span className="required-mark">*</span></span>
                  <input
                    id="cms-field-image"
                    disabled={imageLibraryChoice !== 'custom'}
                    maxLength={3000}
                    value={formData.image || ''}
                    onChange={(e) => setFormData({ ...formData, image: e.target.value })}
                  />
                  <small>اختر من المكتبة أو أضف رابط HTTPS مباشرًا، دون بيانات دخول.</small>
                </label>

                <label className="cms-field" htmlFor="cms-field-imageAlt">
                  <span>وصف الصورة للقارئ<span className="required-mark">*</span></span>
                  <input
                    id="cms-field-imageAlt"
                    maxLength={160}
                    value={formData.imageAlt || ''}
                    onChange={(e) => setFormData({ ...formData, imageAlt: e.target.value })}
                  />
                </label>
              </div>

              {type === 'banners' && (
                <>
                  <label className="cms-field cms-wide" htmlFor="cms-field-buttonLabel">
                    <span>نص زر العرض<span className="required-mark">*</span></span>
                    <input
                      id="cms-field-buttonLabel"
                      maxLength={40}
                      value={formData.buttonLabel || ''}
                      onChange={(e) => setFormData({ ...formData, buttonLabel: e.target.value })}
                    />
                  </label>

                  <label className="cms-field cms-wide" htmlFor="cms-field-target">
                    <span>وجهة الزر<span className="required-mark">*</span></span>
                    <select
                      id="cms-field-target"
                      value={formData.target || 'packages'}
                      onChange={(e) => {
                        const nextTarget = e.target.value;
                        setFormData({
                          ...formData,
                          target: nextTarget,
                          ...(nextTarget !== 'package'
                            ? { packageId: '', nights: '' }
                            : { nights: '5' }),
                        });
                      }}
                    >
                      {Object.entries(targets).map(([val, label]) => (
                        <option key={val} value={val}>
                          {label}
                        </option>
                      ))}
                    </select>
                  </label>

                  {formData.target === 'package' && (
                    <div className="cms-package-link cms-wide">
                      <label className="cms-field" htmlFor="cms-field-packageId">
                        <span>الباقة المرتبطة<span className="required-mark">*</span></span>
                        <select
                          id="cms-field-packageId"
                          value={formData.packageId || ''}
                          onChange={(e) => setFormData({ ...formData, packageId: e.target.value })}
                        >
                          <option value="">اختر باقة منشورة</option>
                          {publishedPackages.map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.name}
                            </option>
                          ))}
                        </select>
                      </label>

                      <label className="cms-field" htmlFor="cms-field-nights">
                        <span>مدة الباقة<span className="required-mark">*</span></span>
                        <select
                          id="cms-field-nights"
                          value={formData.nights || '5'}
                          onChange={(e) => setFormData({ ...formData, nights: e.target.value })}
                        >
                          <option value="5">5 ليالٍ</option>
                          <option value="7">7 ليالٍ</option>
                        </select>
                      </label>

                      <p>
                        السعر مشتق من أقل سعر صحيح ضمن خيارات الفنادق للمدة المختارة في الباقة
                        المنشورة، بالدولار للشخص عند حجز شخصين. يُحرر السعر من صفحة الباقات.
                      </p>
                    </div>
                  )}
                </>
              )}

              <label className="cms-field" htmlFor="cms-field-start">
                <span>بداية العرض (اختياري)</span>
                <input
                  id="cms-field-start"
                  type="date"
                  value={formData.startDate || ''}
                  onChange={(e) => setFormData({ ...formData, startDate: e.target.value })}
                />
              </label>

              <label className="cms-field" htmlFor="cms-field-end">
                <span>نهاية العرض (اختياري)</span>
                <input
                  id="cms-field-end"
                  type="date"
                  value={formData.endDate || ''}
                  onChange={(e) => setFormData({ ...formData, endDate: e.target.value })}
                />
              </label>
              <p className="cms-date-note cms-wide">
                بتوقيت بغداد، ويشمل العرض يومي البداية والنهاية. التاريخ الفارغ يترك الحد المقابل
                مفتوحًا.
              </p>
            </>
          )}
        </div>

        {/* Live Draft Preview Toggle */}
        <button
          type="button"
          className="button secondary cms-preview-toggle"
          aria-expanded={showDraftPreview}
          onClick={() => setShowDraftPreview((v) => !v)}
        >
          {showDraftPreview ? 'إخفاء معاينة التعديلات' : 'معاينة التعديلات الحالية'}
        </button>

        {showDraftPreview && (
          <section className="cms-draft-preview" aria-label="معاينة مسودة غير منشورة">
            <strong>معاينة التعديلات الحالية · غير منشورة</strong>
            <div>
              {/* Draft card rendering */}
              <article className="cms-card">
                <div className="cms-card-copy">
                  <div className="cms-card-title">
                    <h3>{formData.title || formData.question || formData.city || 'محتوى جديد'}</h3>
                    <span className="cms-state draft">
                      <span />
                      مسودة
                    </span>
                  </div>
                  <p>{formData.body || formData.answer || ''}</p>
                </div>
              </article>
            </div>
          </section>
        )}

        <div className="cms-form-actions">
          <button
            type="button"
            className="button secondary"
            disabled={isSubmitting || uploadingImage}
            onClick={() => handleSave(false)}
          >
            {isSubmitting ? 'جاري الحفظ...' : 'حفظ كمسودة'}
          </button>
          <button
            type="button"
            className="button primary"
            disabled={isSubmitting || uploadingImage}
            onClick={() => handleSave(true)}
          >
            <Icon name="check" />
            {hasAuth ? 'نشر على الخادم' : 'نشر في المعاينة'}
          </button>
        </div>

        {record?.published && record?.draft && (
          <button
            type="button"
            className="cms-discard-draft"
            disabled={isSubmitting}
            onClick={onDiscard}
          >
            تجاهل التعديلات المسودة المحفوظة
          </button>
        )}

        <p className="cms-form-note">
          {hasAuth
            ? 'حفظ المسودة والنشر يُنفذان مباشرة على الخادم.'
            : 'النشر محلي داخل هذه المعاينة. لا يُرسل إشعارًا أو يغيّر محتوى تطبيق المسافرين الفعلي.'}
        </p>
      </form>
    </Drawer>
  );
}
