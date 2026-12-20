(() => {
  'use strict';

  window.YAR_CATALOG_TYPES ??= {};
  const hotelPhotos = [
    'assets/external/image-03.jpg',
    'assets/external/image-02.jpg',
    'assets/external/image-06.jpg',
  ];

  window.YAR_CATALOG_TYPES.packages = {
    title: 'إدارة الباقات السياحية',
    singular: 'باقة',
    addLabel: 'إضافة باقة',
    icon: 'bag',
    description: 'حدّد عدد أيام البرنامج والوجهات وخيارات الفنادق لكل باقة. البيانات تأتي من الخادم فقط.',
    searchPlaceholder: 'ابحث باسم الباقة أو الوجهات أو الفندق…',
    columns: [
      { key: 'name', label: 'الباقة' },
      { key: 'destinations', label: 'الوجهات' },
      { key: 'departureSchedule', label: 'المغادرة' },
      { key: 'hotelOptions', label: 'خيارات الفنادق', format: 'count' },
      { key: 'durationDays', label: 'عدد الأيام', render: (record, { esc, num }) => Number.isInteger(record.durationDays) && record.durationDays > 0 ? `<bdi>${esc(num(record.durationDays))}</bdi>` : 'غير محدد' },
      { key: 'status', label: 'الحالة', format: 'status' }
    ],
    fields: [
      { key: 'name', label: 'اسم الباقة', type: 'text', required: true, placeholder: 'مثال: باقة مشهد' },
      { key: 'destinations', label: 'المدينة أو المدن المشمولة', type: 'text', required: true, placeholder: 'مثال: مشهد أو طهران، شمال إيران' },
      { key: 'durationDays', label: 'عدد الأيام', type: 'number', min: 1, step: 1, placeholder: 'إجمالي أيام الباقة', help: 'عدد أيام البرنامج كاملًا؛ يُحدَّد بشكل مستقل عن ليالي الإقامة.' },
      { key: 'departureSchedule', label: 'جدول المغادرة', type: 'text', placeholder: 'يوميًا' },
      { key: 'description', label: 'وصف الباقة', type: 'textarea', placeholder: 'تفاصيل البرنامج والمسار بين المدن' },
      { key: 'priceBasis', label: 'أساس احتساب السعر', type: 'textarea', required: true, placeholder: 'الأسعار بالدولار الأمريكي للشخص الواحد عند حجز شخصين.' },
      {
        key: 'hotelOptions',
        label: 'خيارات الفنادق وأسعار الباقة للشخص الواحد عند حجز شخصين',
        type: 'repeat',
        addLabel: 'إضافة خيار فندق',
        fields: [
          { key: 'optionId', label: 'معرّف خيار الفندق', type: 'text', readOnly: true, generated: true, required: true, help: 'معرّف ثابت يُنشأ تلقائيًا ولا يتغير عند تعديل الاسم أو الترتيب.' },
          { key: 'hotelName', label: 'اسم الفندق', type: 'text', required: true, placeholder: 'اسم الفندق المشمول بهذا السعر' },
          {
            key: 'stars', label: 'تصنيف الفندق', type: 'select',
            options: [
              { value: '', label: 'غير محدد' },
              { value: '1', label: 'نجمة واحدة' },
              { value: '2', label: 'نجمتان' },
              { value: '3', label: '3 نجوم' },
              { value: '4', label: '4 نجوم' },
              { value: '5', label: '5 نجوم' }
            ]
          },
          { key: 'price5USD', label: 'باقة 5 ليالٍ — دولار / للشخص', type: 'number', min: 0, step: 1, placeholder: 'السعر للشخص عند حجز شخصين' },
          { key: 'price7USD', label: 'باقة 7 ليالٍ — دولار / للشخص', type: 'number', min: 0, step: 1, placeholder: 'السعر للشخص عند حجز شخصين' },
          { key: 'address', label: 'عنوان الفندق', type: 'textarea', placeholder: 'العنوان أو موقع الفندق ضمن البرنامج' },
          { key: 'description', label: 'تفاصيل خيار الفندق', type: 'textarea', placeholder: 'نوع الإقامة وتفاصيل هذا الخيار ضمن الباقة' },
          { key: 'photos', label: 'صور خيار الفندق', type: 'photos', placeholder: 'رابط صورة في كل سطر؛ معرض مستقل لهذا الفندق' }
        ]
      },
      { key: 'durationNotes', label: 'مدد أخرى وطلبات خاصة (اختياري)', type: 'textarea', placeholder: 'ملاحظات لبرنامج بمدة مختلفة أو ترتيب مخصص' },
      { key: 'inclusions', label: 'ما يشمله السعر', type: 'textarea', placeholder: 'أضف الخدمات المشمولة بعد التأكد منها' },
      { key: 'exclusions', label: 'ما لا يشمله السعر', type: 'textarea', placeholder: 'أضف الخدمات والتكاليف غير المشمولة' },
      { key: 'photos', label: 'صور الباقة', type: 'photos' }
    ],
    validate(record) {
      if (!String(record.destinations || '').trim()) return 'أدخل اسم المدينة أو المدن المشمولة بالباقة.';
      if (record.durationDays != null && record.durationDays !== '' && (!Number.isInteger(Number(record.durationDays)) || Number(record.durationDays) < 1)) return 'عدد الأيام يجب أن يكون عددًا صحيحًا أكبر من صفر.';
      if (!String(record.priceBasis || '').trim()) return 'وضّح أساس احتساب السعر للشخص الواحد عند حجز شخصين.';
      const options = Array.isArray(record.hotelOptions) ? record.hotelOptions : [];
      if (options.some(option => !String(option.hotelName || '').trim())) return 'أدخل اسم الفندق لكل خيار مضاف.';
      const ids = new Set();
      for (const option of options) {
        const id = String(option.optionId || '').trim();
        if (!/^[A-Za-z0-9][A-Za-z0-9_-]{0,89}$/.test(id)) return 'معرّف أحد خيارات الفنادق غير صالح. أعد فتح النموذج لتوليد معرّف ثابت.';
        if (ids.has(id)) return 'لكل خيار فندق معرّف مستقل؛ لا يمكن تكرار المعرّف داخل الباقة.';
        ids.add(id);
      }
      if (record.status === 'published') {
        if (!options.length) return 'أضف خيار فندق واحدًا على الأقل قبل نشر الباقة.';
        if (options.some(option => ['price5USD', 'price7USD'].some(key => !Number.isFinite(Number(option[key])) || Number(option[key]) <= 0))) {
          return 'أدخل سعرًا أكبر من صفر لمدتي 5 و7 ليالٍ لكل خيار فندق قبل النشر.';
        }
      }
      return '';
    }
  };
})();
