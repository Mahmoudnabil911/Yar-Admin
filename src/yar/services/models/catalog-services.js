(() => {
  'use strict';

  const cities = ['مشهد', 'طهران', 'شيراز', 'أصفهان', 'شمال إيران'];
  const cityOptions = cities.map(city => ({ value: city, label: city }));
  const serviceLabels = { flight: 'طيران', hotel: 'فنادق', transfer: 'نقل', package: 'باقات سياحية', tour: 'جولات سياحية' };
  const integrationLabels = { api: 'ربط API', manual: 'إدارة يدوية' };
  const channelLabels = { ndc: 'NDC', gds: 'GDS', direct: 'مباشر', manual: 'يدوي' };
  const connectionLabels = {
    healthy: 'متاح', slow: 'استجابة بطيئة',
    offline: 'غير متصل', manual: 'إدارة يدوية',
  };
  const capabilityOptions = [
    { value: 'search', label: 'البحث عن التوفر والأسعار' },
    { value: 'booking', label: 'إنشاء الحجز' },
    { value: 'issuance', label: 'الإصدار والتأكيد' },
    { value: 'amendment', label: 'تعديل الحجز' },
    { value: 'cancellation', label: 'إلغاء الحجز' },
    { value: 'refund', label: 'طلب استرداد' },
  ];
  const capabilityCodes = new Set(capabilityOptions.map(option => option.value));
  const number = value => new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 }).format(value);
  const text = value => String(value ?? '').trim();

  window.YAR_CATALOG_TYPES ??= {};
  window.YAR_CATALOG_TYPES.providers = {
    title: 'إدارة مزوّدي الخدمات',
    singular: 'مزوّد خدمة',
    addLabel: 'إضافة مزوّد خدمة',
    icon: 'swap',
    description: 'نظّم مزوّدي الطيران والفنادق والنقل والباقات والجولات. البيانات وحالات الربط تأتي من الخادم فقط (حالة الربط: API 117).',
    searchPlaceholder: 'ابحث باسم المزوّد أو نوع الخدمة أو المدينة…',
    columns: [
      { key: 'name', label: 'مزوّد الخدمة' },
      { key: 'serviceType', label: 'الخدمة', render: (record, ctx) => ctx.esc(serviceLabels[record.serviceType] || '—') },
      { key: 'integration', label: 'طريقة الإدارة', render: (record, ctx) => ctx.esc(integrationLabels[record.integration] || '—') },
      { key: 'channel', label: 'المصدر', render: (record, ctx) => ctx.esc(channelLabels[record.channel] || '—') },
      { key: 'connectionState', label: 'حالة الربط', render: (record, ctx) => ctx.esc(connectionLabels[record.connectionState] || '—') },
      { key: 'priority', label: 'الأولوية' },
      { key: 'status', label: 'الحالة', format: 'status' },
    ],
    fields: [
      { key: 'name', label: 'اسم مزوّد الخدمة', type: 'text', required: true, placeholder: 'مثال: رحاب للنقل' },
      {
        key: 'serviceType', label: 'نوع الخدمة', type: 'select', required: true,
        options: Object.entries(serviceLabels).map(([value, label]) => ({ value, label })),
      },
      {
        key: 'integration', label: 'طريقة الإدارة', type: 'select', required: true,
        options: Object.entries(integrationLabels).map(([value, label]) => ({ value, label })),
      },
      {
        key: 'channel', label: 'مصدر الخدمة', type: 'select', required: true,
        options: Object.entries(channelLabels).map(([value, label]) => ({ value, label })),
      },
      { key: 'priority', label: 'أولوية المزوّد (1 هي الأعلى)', type: 'number', required: true, min: 1, max: 100, step: 1 },
      { key: 'cities', label: 'المدن التي يغطيها', type: 'textarea', required: true, placeholder: 'مثال: بغداد، النجف، مشهد، طهران' },
      {
        key: 'currency', label: 'عملة التعامل', type: 'select', required: true,
        options: [{ value: 'USD', label: 'دولار أمريكي · USD' }, { value: 'IQD', label: 'دينار عراقي · IQD' }],
      },
      {
        key: 'connectionState', label: 'حالة الربط', type: 'select', required: true,
        options: Object.entries(connectionLabels).map(([value, label]) => ({ value, label })),
      },
      { key: 'operatingEnabled', label: 'تفعيل تشغيل المزوّد', type: 'checkbox', help: 'حالة التشغيل على الخادم، مستقلة عن النشر.' },
      {
        key: 'environment', label: 'بيئة التشغيل', type: 'select', required: true,
        options: [{ value: 'test', label: 'اختبار' }, { value: 'production', label: 'إنتاج' }],
      },
      {
        key: 'fallbackProviderId', label: 'مزوّد الطيران الاحتياطي (اختياري)', type: 'select',
        help: 'للطيران فقط؛ لا يجوز اختيار المزوّد نفسه.',
        options(allCatalogs) {
          return (allCatalogs.providers || []).filter(provider => provider.serviceType === 'flight' && provider.status === 'published')
            .map(provider => ({ value: provider.id, label: provider.name }));
        },
      },
      {
        key: 'capabilities', label: 'القدرات المتاحة', type: 'repeat', minItems: 0, maxItems: 6, addLabel: 'إضافة قدرة',
        fields: [
          { key: 'code', label: 'القدرة', type: 'select', required: true, options: capabilityOptions },
          { key: 'enabled', label: 'هذه القدرة متاحة', type: 'checkbox' },
        ],
      },
      { key: 'docsUrl', label: 'رابط التوثيق (اختياري)', type: 'text', placeholder: 'https://example.com/providers/docs' },
      { key: 'notes', label: 'ملاحظات إدارية', type: 'textarea', placeholder: 'ملاحظات عن نطاق الخدمة أو آلية التأكيد، دون بيانات دخول.' },
    ],
    validate(record) {
      if (!text(record.name)) return 'اكتب اسم مزوّد الخدمة.';
      if (!Object.hasOwn(serviceLabels, record.serviceType)) return 'اختر نوع خدمة صالحًا للمزوّد.';
      if (!Object.hasOwn(integrationLabels, record.integration)) return 'اختر طريقة إدارة المزوّد.';
      if (!Object.hasOwn(channelLabels, record.channel)) return 'اختر مصدر خدمة صالحًا.';
      const priority = Number(record.priority);
      if (!Number.isInteger(priority) || priority < 1 || priority > 100) return 'أولوية المزوّد يجب أن تكون رقمًا صحيحًا من 1 إلى 100.';
      if (!text(record.cities)) return 'اكتب مدينة واحدة على الأقل ضمن تغطية المزوّد.';
      if (!['USD', 'IQD'].includes(record.currency)) return 'اختر الدولار الأمريكي أو الدينار العراقي.';
      if (!Object.hasOwn(connectionLabels, record.connectionState)) return 'اختر حالة الربط.';
      if (typeof record.operatingEnabled !== 'boolean') return 'حدّد حالة تشغيل المزوّد.';
      if (!['test', 'production'].includes(record.environment)) return 'اختر بيئة اختبار أو إنتاج.';
      if (record.integration === 'manual' && (record.channel !== 'manual' || record.connectionState !== 'manual')) {
        return 'للمزوّد اليدوي، اختر «يدوي» لمصدر الخدمة و«إدارة يدوية» لحالة الربط.';
      }
      if (record.integration === 'api' && (record.channel === 'manual' || record.connectionState === 'manual')) {
        return 'لربط API، اختر مصدرًا وحالة ربط مناسبة.';
      }
      const capabilities = Array.isArray(record.capabilities) ? record.capabilities : [];
      if (capabilities.length > 6) return 'يمكن تحديد ست قدرات كحد أقصى.';
      const seen = new Set();
      for (const capability of capabilities) {
        if (!capabilityCodes.has(capability.code)) return 'اختر قدرة صالحة من القائمة.';
        if (seen.has(capability.code)) return 'أضف كل قدرة مرة واحدة فقط.';
        seen.add(capability.code);
      }
      if (text(record.docsUrl)) {
        try {
          const url = new URL(text(record.docsUrl));
          if (url.protocol !== 'https:' || url.username || url.password) {
            return 'رابط التوثيق يجب أن يبدأ بـ https:// دون بيانات دخول.';
          }
        } catch {
          return 'اكتب رابط توثيق صالحًا يبدأ بـ https:// أو اتركه فارغًا.';
        }
      }
      return '';
    },
  };

  window.YAR_CATALOG_TYPES.cars = {
    title: 'إدارة السيارات',
    singular: 'سيارة',
    addLabel: 'إضافة سيارة',
    icon: 'car',
    description: 'أضف السيارات وصورها وسعة الركاب والحقائب، وحدّد سعر رحلة الاستقبال أو الذهاب والعودة لكل مدينة. البيانات تأتي من الخادم فقط.',
    searchPlaceholder: 'ابحث باسم السيارة أو الموديل أو المدينة…',
    columns: [
      { key: 'name', label: 'السيارة' },
      { key: 'model', label: 'الموديل' },
      { key: 'seatCount', label: 'الركاب' },
      { key: 'bags', label: 'الحقائب' },
      {
        key: 'cityPrices', label: 'الاستقبال / الاستقبال والتوديع · USD',
        render(record, ctx) {
          const prices = Array.isArray(record.cityPrices) ? record.cityPrices : [];
          return prices.length ? prices.map(price => `${ctx.esc(price.city)}: ${ctx.esc(number(price.oneWayUSD))} / ${ctx.esc(number(price.roundTripUSD))}`).join('<br>') : '—';
        },
      },
      { key: 'photos', label: 'الصور', format: 'photos' },
      { key: 'status', label: 'الحالة', format: 'status' },
    ],
    fields: [
      { key: 'name', label: 'اسم السيارة', type: 'text', required: true, placeholder: 'مثال: سيدان كامري' },
      { key: 'model', label: 'الموديل', type: 'text', required: true, placeholder: 'مثال: Toyota Camry 2024' },
      { key: 'seatCount', label: 'سعة الركاب', type: 'number', required: true, min: 1, max: 50, step: 1 },
      { key: 'bags', label: 'سعة الحقائب', type: 'number', required: true, min: 0, max: 50, step: 1 },
      { key: 'photos', label: 'صور السيارة', type: 'photos', placeholder: 'رابط صورة في كل سطر' },
      {
        key: 'serviceProvider', label: 'مزوّد النقل', type: 'select', required: true,
        options(allCatalogs) {
          return (allCatalogs.providers || []).filter(provider => provider.serviceType === 'transfer')
            .map(provider => ({ value: provider.id, label: provider.name + (provider.status === 'archived' ? ' · مؤرشف' : '') }));
        },
      },
      {
        key: 'cityPrices', label: 'الأسعار حسب المدينة', type: 'repeat', minItems: 1, maxItems: 20, addLabel: 'إضافة سعر مدينة',
        fields: [
          { key: 'city', label: 'المدينة', type: 'text', required: true, placeholder: 'مثال: بغداد أو مشهد أو طهران' },
          { key: 'oneWayUSD', label: 'سعر الاستقبال بالدولار', type: 'number', required: true, min: 1, max: 1000000, step: 1 },
          { key: 'roundTripUSD', label: 'سعر الاستقبال والتوديع بالدولار', type: 'number', required: true, min: 1, max: 1000000, step: 1 },
        ],
      },
    ],
    validate(record, allCatalogs = {}) {
      if (!text(record.name) || !text(record.model)) return 'اكتب اسم السيارة والموديل.';
      const seats = Number(record.seatCount);
      const bags = Number(record.bags);
      if (!Number.isInteger(seats) || seats < 1 || seats > 50) return 'سعة الركاب يجب أن تكون رقمًا صحيحًا من 1 إلى 50.';
      if (text(record.bags) === '' || !Number.isInteger(bags) || bags < 0 || bags > 50) return 'سعة الحقائب يجب أن تكون رقمًا صحيحًا من 0 إلى 50.';
      const provider = (allCatalogs.providers || []).find(item => item.id === record.serviceProvider && item.serviceType === 'transfer');
      if (!provider) return 'اختر مزوّد نقل موجودًا ضمن مزوّدي الخدمات.';
      if (record.status === 'published' && provider.status !== 'published') return 'لنشر السيارة، اختر مزوّد نقل منشورًا.';
      const prices = Array.isArray(record.cityPrices) ? record.cityPrices : [];
      if (!prices.length) return 'أضف سعرًا لمدينة واحدة على الأقل.';
      if (prices.length > 20) return 'يمكن إضافة 20 مدينة كحد أقصى.';
      const seen = new Set();
      for (const price of prices) {
        const cityName = text(price.city);
        if (!cityName) return 'أدخل اسم المدينة لكل صف أسعار.';
        if (seen.has(cityName)) return 'أضف سعرًا واحدًا فقط لكل مدينة.';
        seen.add(cityName);
        const oneWay = Number(price.oneWayUSD);
        const roundTrip = Number(price.roundTripUSD);
        if (!Number.isFinite(oneWay) || oneWay < 1 || oneWay > 1000000) return `سعر الاستقبال في ${price.city} يجب أن يكون بين 1 و1,000,000 دولار.`;
        if (!Number.isFinite(roundTrip) || roundTrip < 1 || roundTrip > 1000000) return `سعر الاستقبال والتوديع في ${price.city} يجب أن يكون بين 1 و1,000,000 دولار.`;
        if (roundTrip < oneWay) return `سعر الاستقبال والتوديع في ${price.city} يجب ألا يقل عن سعر الاستقبال.`;
      }
      return '';
    },
  };
})();
