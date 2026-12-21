// Field/column definitions for the admin resources wired in
// services/api/adminResourcesApi.ts. Labels are { ar, en } pairs resolved with
// the current language; `required` mirrors the OpenAPI schema, except airports
// and payment-instructions whose schemas declare no `required` at all
// ("Required model constraints apply") — there only the identifying fields are
// marked required in the form and the server error is shown verbatim.

const serviceTypeField = {
  key: 'service_type',
  label: { ar: 'نوع الخدمة', en: 'Service type' },
  type: 'select',
  options: [
    { value: 'all', label: { ar: 'كل الخدمات', en: 'All services' } },
    { value: 'hotel', label: { ar: 'فندق', en: 'Hotel' } },
    { value: 'car', label: { ar: 'سيارة', en: 'Car' } },
    { value: 'package', label: { ar: 'باقة', en: 'Package' } },
    { value: 'tour', label: { ar: 'جولة', en: 'Tour' } },
    { value: 'transfer', label: { ar: 'نقل', en: 'Transfer' } },
  ],
};

const dateFields = [
  { key: 'date_from', label: { ar: 'من تاريخ', en: 'From date' }, type: 'date', required: true },
  { key: 'date_to', label: { ar: 'إلى تاريخ', en: 'To date' }, type: 'date', required: true },
];

const discountFields = [
  { key: 'percent', label: { ar: 'نسبة الخصم %', en: 'Discount percent %' }, type: 'number' },
  { key: 'fixed_iqd', label: { ar: 'خصم ثابت (د.ع)', en: 'Fixed discount (IQD)' }, type: 'number' },
  { key: 'minimum_iqd', label: { ar: 'الحد الأدنى للطلب (د.ع)', en: 'Minimum order (IQD)' }, type: 'number' },
  {
    key: 'maximum_discount_iqd',
    label: { ar: 'سقف الخصم (د.ع) — 0 بلا سقف', en: 'Discount cap (IQD) — 0 means no cap' },
    type: 'number',
  },
];

const publishedField = { key: 'published', label: { ar: 'منشور في التطبيق', en: 'Published in the app' }, type: 'checkbox' };
const activeField = { key: 'active', label: { ar: 'مفعّل', en: 'Active' }, type: 'checkbox', defaultValue: true };

const datesColumn = { key: '__dates', label: { ar: 'الفترة', en: 'Period' }, format: 'dates' };
const activeColumn = { key: 'active', label: { ar: 'الحالة', en: 'Status' }, format: 'active' };
const publishedColumn = { key: 'published', label: { ar: 'النشر', en: 'Published' }, format: 'published' };
const serviceColumn = { key: 'service_type', label: { ar: 'الخدمة', en: 'Service' }, format: 'service' };
const discountColumn = { key: '__discount', label: { ar: 'الخصم', en: 'Discount' }, format: 'discount' };

export const RESOURCE_CONFIGS = {
  airports: {
    resource: 'airports',
    title: { ar: 'المطارات', en: 'Airports' },
    eyebrow: { ar: 'إدارة الطيران', en: 'Flight management' },
    description: {
      ar: 'المطارات التي تظهر في بحث الطيران بالتطبيق. تُجلب من الخادم مباشرة (آخر 100 سجل).',
      en: 'Airports shown in the app flight search, loaded live from the server (latest 100 records).',
    },
    addLabel: { ar: 'إضافة مطار', en: 'Add airport' },
    emptyTitle: { ar: 'لا توجد مطارات على الخادم', en: 'No airports on the server' },
    emptyText: {
      ar: 'القائمة فارغة فعلًا من الخادم، ولهذا لا تظهر مطارات في التطبيق. أضف أول مطار.',
      en: 'The server list is genuinely empty, which is why no airports appear in the app. Add the first airport.',
    },
    fields: [
      { key: 'code', label: { ar: 'رمز المطار (IATA)', en: 'Airport code (IATA)' }, type: 'text', required: true },
      { key: 'name_ar', label: { ar: 'الاسم بالعربية', en: 'Name in Arabic' }, type: 'text', required: true },
      { key: 'name_en', label: { ar: 'الاسم بالإنجليزية', en: 'Name in English' }, type: 'text' },
      { key: 'city_ar', label: { ar: 'المدينة بالعربية', en: 'City in Arabic' }, type: 'text' },
      { key: 'city_en', label: { ar: 'المدينة بالإنجليزية', en: 'City in English' }, type: 'text' },
      { key: 'country_ar', label: { ar: 'الدولة بالعربية', en: 'Country in Arabic' }, type: 'text' },
      { key: 'country_en', label: { ar: 'الدولة بالإنجليزية', en: 'Country in English' }, type: 'text' },
      activeField,
    ],
    columns: [
      { key: 'code', label: { ar: 'الرمز', en: 'Code' } },
      { key: 'name_ar', label: { ar: 'المطار', en: 'Airport' } },
      { key: 'city_ar', label: { ar: 'المدينة', en: 'City' } },
      { key: 'country_ar', label: { ar: 'الدولة', en: 'Country' } },
      activeColumn,
    ],
  },

  'payment-instructions': {
    resource: 'payment-instructions',
    title: { ar: 'تعليمات الدفع', en: 'Payment instructions' },
    eyebrow: { ar: 'إدارة المدفوعات', en: 'Payment management' },
    description: {
      ar: 'طرق الدفع وتعليماتها التي تظهر للعميل عند إتمام الحجز. تُجلب من الخادم مباشرة (آخر 100 سجل).',
      en: 'Payment methods and instructions shown to customers at checkout, loaded live from the server (latest 100 records).',
    },
    addLabel: { ar: 'إضافة تعليمات دفع', en: 'Add payment instructions' },
    emptyTitle: { ar: 'لا توجد تعليمات دفع على الخادم', en: 'No payment instructions on the server' },
    emptyText: {
      ar: 'القائمة فارغة فعلًا من الخادم، ولهذا لا تظهر طرق دفع في التطبيق. أضف أول طريقة دفع وانشرها.',
      en: 'The server list is genuinely empty, which is why no payment methods appear in the app. Add and publish the first one.',
    },
    fields: [
      { key: 'name', label: { ar: 'الاسم الداخلي', en: 'Internal name' }, type: 'text', required: true },
      {
        key: 'method',
        label: { ar: 'طريقة الدفع', en: 'Payment method' },
        type: 'select',
        required: true,
        options: [
          { value: 'office', label: { ar: 'الدفع في المكتب', en: 'Pay at the office' } },
          { value: 'bank', label: { ar: 'تحويل بنكي', en: 'Bank transfer' } },
        ],
      },
      { key: 'title_ar', label: { ar: 'العنوان بالعربية', en: 'Title in Arabic' }, type: 'text' },
      { key: 'title_en', label: { ar: 'العنوان بالإنجليزية', en: 'Title in English' }, type: 'text' },
      { key: 'instructions_ar', label: { ar: 'التعليمات بالعربية', en: 'Instructions in Arabic' }, type: 'textarea', wide: true },
      { key: 'instructions_en', label: { ar: 'التعليمات بالإنجليزية', en: 'Instructions in English' }, type: 'textarea', wide: true },
      { key: 'bank_name', label: { ar: 'اسم البنك', en: 'Bank name' }, type: 'text' },
      { key: 'account_name', label: { ar: 'اسم صاحب الحساب', en: 'Account holder name' }, type: 'text' },
      { key: 'iban', label: { ar: 'رقم الحساب / IBAN', en: 'Account number / IBAN' }, type: 'text' },
      { key: 'branch', label: { ar: 'الفرع', en: 'Branch' }, type: 'text' },
      { key: 'position', label: { ar: 'ترتيب العرض', en: 'Display order' }, type: 'integer' },
      publishedField,
      activeField,
    ],
    columns: [
      { key: 'name', label: { ar: 'الاسم', en: 'Name' } },
      { key: 'method', label: { ar: 'الطريقة', en: 'Method' }, format: 'method' },
      { key: 'title_ar', label: { ar: 'العنوان', en: 'Title' } },
      { key: 'position', label: { ar: 'الترتيب', en: 'Order' } },
      publishedColumn,
      activeColumn,
    ],
  },

  promotions: {
    resource: 'promotions',
    title: { ar: 'العروض', en: 'Promotions' },
    eyebrow: { ar: 'إدارة التسعير', en: 'Pricing management' },
    description: {
      ar: 'عروض تلقائية منشورة ومفعّلة تُطبق حسب التاريخ والخدمة والحد الأدنى، والأولوية تحدد العرض المختار.',
      en: 'Published, active automatic promotions applied by date, service and minimum; priority picks the chosen offer.',
    },
    addLabel: { ar: 'إضافة عرض', en: 'Add promotion' },
    emptyTitle: { ar: 'لا توجد عروض على الخادم', en: 'No promotions on the server' },
    emptyText: {
      ar: 'القائمة فارغة فعلًا من الخادم. أضف عرضًا وانشره وفعّله ليظهر أثره في التطبيق.',
      en: 'The server list is genuinely empty. Add a promotion, publish and activate it to take effect in the app.',
    },
    discountValueRequired: true,
    fields: [
      { key: 'name', label: { ar: 'اسم العرض بالعربية', en: 'Promotion name in Arabic' }, type: 'text', required: true },
      { key: 'title_en', label: { ar: 'العنوان بالإنجليزية', en: 'Title in English' }, type: 'text' },
      { key: 'description', label: { ar: 'الوصف', en: 'Description' }, type: 'textarea', wide: true },
      serviceTypeField,
      ...dateFields,
      ...discountFields,
      { key: 'priority', label: { ar: 'الأولوية', en: 'Priority' }, type: 'integer' },
      { key: 'allow_coupon', label: { ar: 'السماح بدمج كوبون مع العرض', en: 'Allow combining a coupon' }, type: 'checkbox' },
      publishedField,
      activeField,
    ],
    columns: [
      { key: 'name', label: { ar: 'العرض', en: 'Promotion' } },
      serviceColumn,
      datesColumn,
      discountColumn,
      { key: 'priority', label: { ar: 'الأولوية', en: 'Priority' } },
      publishedColumn,
      activeColumn,
    ],
  },

  coupons: {
    resource: 'coupons',
    title: { ar: 'الكوبونات', en: 'Coupons' },
    eyebrow: { ar: 'إدارة التسعير', en: 'Pricing management' },
    description: {
      ar: 'أكواد خصم يدخلها العميل؛ تُطبق بعد قاعدة الخصم والعرض، والحجز الملغي يحتسب ضمن الاستخدام.',
      en: 'Discount codes entered by customers; applied after the discount rule and promotion, and cancelled bookings still count as usage.',
    },
    addLabel: { ar: 'إضافة كوبون', en: 'Add coupon' },
    emptyTitle: { ar: 'لا توجد كوبونات على الخادم', en: 'No coupons on the server' },
    emptyText: {
      ar: 'القائمة فارغة فعلًا من الخادم. أضف كوبونًا وانشره وفعّله ليتمكن العملاء من استخدامه.',
      en: 'The server list is genuinely empty. Add a coupon, publish and activate it so customers can use it.',
    },
    discountValueRequired: true,
    usage: true,
    fields: [
      { key: 'name', label: { ar: 'اسم الكوبون', en: 'Coupon name' }, type: 'text', required: true },
      { key: 'code', label: { ar: 'كود الكوبون', en: 'Coupon code' }, type: 'text', required: true },
      serviceTypeField,
      ...dateFields,
      ...discountFields,
      { key: 'usage_limit', label: { ar: 'حد الاستخدام الإجمالي', en: 'Total usage limit' }, type: 'integer' },
      { key: 'per_user_limit', label: { ar: 'حد الاستخدام لكل عميل', en: 'Per-customer usage limit' }, type: 'integer' },
      publishedField,
      activeField,
    ],
    columns: [
      { key: 'name', label: { ar: 'الكوبون', en: 'Coupon' } },
      { key: 'code', label: { ar: 'الكود', en: 'Code' } },
      serviceColumn,
      datesColumn,
      discountColumn,
      { key: 'usage_limit', label: { ar: 'حد الاستخدام', en: 'Usage limit' } },
      publishedColumn,
      activeColumn,
    ],
  },

  'room-seasons': {
    resource: 'room-seasons',
    title: { ar: 'مواسم أسعار الغرف', en: 'Room price seasons' },
    eyebrow: { ar: 'إدارة الفنادق', en: 'Hotel management' },
    description: {
      ar: 'سعر موسمي مرتبط بخطة سعر غرفة موجودة؛ التاريخان شاملان ولا تتداخل المواسم المفعّلة على الخطة نفسها. لا تستخدم المواسم مع خطط per_room_stay.',
      en: 'Seasonal price linked to an existing room rate plan; dates are inclusive and active seasons on one plan must not overlap. Do not use seasons with per_room_stay plans.',
    },
    addLabel: { ar: 'إضافة موسم سعر', en: 'Add price season' },
    emptyTitle: { ar: 'لا توجد مواسم أسعار على الخادم', en: 'No price seasons on the server' },
    emptyText: {
      ar: 'القائمة فارغة فعلًا من الخادم؛ أسعار خطط الغرف الأساسية هي السارية. أضف موسمًا عند الحاجة.',
      en: 'The server list is genuinely empty; base room rate plan prices apply. Add a season when needed.',
    },
    fields: [
      { key: 'rate_id', label: { ar: 'خطة سعر الغرفة', en: 'Room rate plan' }, type: 'ref', refKind: 'room-rates', required: true },
      { key: 'name', label: { ar: 'اسم الموسم', en: 'Season name' }, type: 'text', required: true },
      ...dateFields,
      { key: 'price_usd', label: { ar: 'سعر البيع بالدولار', en: 'Selling price in USD' }, type: 'number', required: true },
      { key: 'supplier_cost_usd', label: { ar: 'تكلفة المورد بالدولار', en: 'Supplier cost in USD' }, type: 'number', required: true },
      { key: 'min_stay_nights', label: { ar: 'الحد الأدنى للإقامة (ليالٍ)', en: 'Minimum stay (nights)' }, type: 'integer' },
      activeField,
    ],
    columns: [
      { key: 'name', label: { ar: 'الموسم', en: 'Season' } },
      { key: 'rate_id', label: { ar: 'خطة السعر', en: 'Rate plan' }, format: 'ref' },
      datesColumn,
      { key: 'price_usd', label: { ar: 'السعر ($)', en: 'Price ($)' }, format: 'number' },
      { key: 'supplier_cost_usd', label: { ar: 'التكلفة ($)', en: 'Cost ($)' }, format: 'number' },
      activeColumn,
    ],
  },

  'room-availability': {
    resource: 'room-availability',
    title: { ar: 'توافر الغرف', en: 'Room availability' },
    eyebrow: { ar: 'إدارة الفنادق', en: 'Hotel management' },
    description: {
      ar: 'فترات توافر مرتبطة بالغرفة لا بخطة السعر؛ التاريخان شاملان، والإغلاق يمنع الحجز، ولا تتداخل الفترات المفعّلة.',
      en: 'Availability periods linked to the room, not the rate plan; dates are inclusive, closing blocks booking, and active periods must not overlap.',
    },
    addLabel: { ar: 'إضافة فترة توافر', en: 'Add availability period' },
    emptyTitle: { ar: 'لا توجد فترات توافر على الخادم', en: 'No availability periods on the server' },
    emptyText: {
      ar: 'القائمة فارغة فعلًا من الخادم. أضف فترة لتحديد الوحدات المتاحة أو إغلاق الحجز في تواريخ معينة.',
      en: 'The server list is genuinely empty. Add a period to set available units or close booking on specific dates.',
    },
    fields: [
      { key: 'room_id', label: { ar: 'الغرفة', en: 'Room' }, type: 'ref', refKind: 'rooms', required: true },
      ...dateFields,
      { key: 'units_available', label: { ar: 'الوحدات المتاحة في الفترة', en: 'Units available in the period' }, type: 'integer', required: true },
      { key: 'closed', label: { ar: 'مغلقة للحجوزات', en: 'Closed for booking' }, type: 'checkbox' },
      activeField,
    ],
    columns: [
      { key: 'room_id', label: { ar: 'الغرفة', en: 'Room' }, format: 'ref' },
      datesColumn,
      { key: 'units_available', label: { ar: 'الوحدات المتاحة', en: 'Units available' } },
      { key: 'closed', label: { ar: 'الإغلاق', en: 'Closed' }, format: 'closed' },
      activeColumn,
    ],
  },
  content: {
    resource: 'content',
    title: { ar: 'صفحات الموقع', en: 'Website pages' },
    eyebrow: { ar: 'إدارة المحتوى', en: 'Content management' },
    description: {
      ar: 'إدارة صفحات الموقع الثابتة ومحتواها المنشور باللغتين العربية والإنجليزية.',
      en: 'Manage website pages and their published content in Arabic and English.',
    },
    addLabel: { ar: 'إضافة صفحة', en: 'Add page' },
    emptyTitle: { ar: 'لا توجد صفحات موقع على الخادم', en: 'No website pages on the server' },
    emptyText: {
      ar: 'القائمة فارغة فعلًا من الخادم؛ نصوص الموقع الثابتة هي المعروضة حاليًا. أضف صفحة عند الحاجة.',
      en: 'The server list is genuinely empty; the static website texts are what shows today. Add a page when needed.',
    },
    toggleField: 'published',
    fields: [
      { key: 'name', label: { ar: 'الاسم الداخلي', en: 'Internal name' }, type: 'text', required: true },
      { key: 'slug', label: { ar: 'رابط الصفحة (slug)', en: 'Page slug' }, type: 'text', required: true, placeholder: 'about-us', hint: { ar: 'حروف إنجليزية صغيرة وأرقام وشرطات فقط، من غير نقاط أو مسافات أو دومين. مثال: about-us', en: 'Lowercase English letters, numbers and hyphens only; no dots, spaces or domain. Example: about-us' } },
      {
        key: 'language',
        label: { ar: 'اللغة', en: 'Language' },
        type: 'select',
        required: true,
        defaultValue: 'ar',
        options: [
          { value: 'ar', label: { ar: 'العربية', en: 'Arabic' } },
          { value: 'en', label: { ar: 'الإنجليزية', en: 'English' } },
        ],
      },
      { key: 'content_type', label: { ar: 'نوع المحتوى', en: 'Content type' }, type: 'text', required: true, placeholder: 'page', hint: { ar: 'اكتب page لصفحة موقع.', en: 'Enter page for a website page.' } },
      { key: 'title', label: { ar: 'العنوان', en: 'Title' }, type: 'text', required: true },
      { key: 'excerpt', label: { ar: 'مقتطف', en: 'Excerpt' }, type: 'textarea', wide: true },
      { key: 'body_html', label: { ar: 'نص الصفحة (HTML)', en: 'Page body (HTML)' }, type: 'textarea', wide: true, required: true },
      { key: 'published', label: { ar: 'منشورة', en: 'Published' }, type: 'checkbox' },
    ],
    columns: [
      { key: 'name', label: { ar: 'الصفحة', en: 'Page' } },
      { key: 'slug', label: { ar: 'الرابط', en: 'Slug' } },
      { key: 'language', label: { ar: 'اللغة', en: 'Language' } },
      { key: 'title', label: { ar: 'العنوان', en: 'Title' } },
      publishedColumn,
    ],
  },
};
