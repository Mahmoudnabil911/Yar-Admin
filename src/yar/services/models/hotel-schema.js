// Field schema used by catalog storage to sanitize hotel records (unknown keys are dropped).
// The dedicated hotel editor renders these groups; codes come from ../hotelCatalog.
const t = (key, extra = {}) => ({ key, type: 'text', ...extra });
const n = (key, extra = {}) => ({ key, type: 'number', ...extra });
const b = key => ({ key, type: 'checkbox' });
const ta = key => ({ key, type: 'textarea' });
const gallery = { key: 'gallery', type: 'repeat', maxItems: 12, fields: [t('category'), { key: 'photos', type: 'photos' }, t('captionAr'), t('captionEn'), t('altAr'), t('altEn')] };

export const ratePlanFields = [
  t('id'), t('mealPlan'), t('secondMeal'), t('rateType'), t('nameAr'), t('nameEn'), t('currency'), t('priceBasis'),
  n('nightlyPrice'), n('supplierCost'), n('includedGuests'), n('extraAdultCharge'), n('childCharge'), n('extraBedCharge'),
  { key: 'validFrom', type: 'date' }, { key: 'validTo', type: 'date' }, t('refundability'), ta('cancellationPolicy'), n('minStay'),
  t('status'), t('taxesInfo'), ta('includedMeals'), t('includedDrinks'), t('includedSnacks'), t('includedRestaurants'), t('serviceHours'),
  ta('benefits'), ta('exclusions'), ta('childMealPolicy'), ta('notes'), b('legacy'),
];

export const roomFields = [
  t('id'), { key: 'name', type: 'text', required: true }, t('nameEn'), t('category'), t('viewType'), t('view'),
  { key: 'beds', type: 'repeat', maxItems: 6, fields: [t('type'), n('quantity')] }, b('bedGuaranteed'), t('bedType'),
  ta('description'), ta('descriptionEn'), n('size'), n('standardAdults'), n('maxAdults'), n('maxChildren'),
  { key: 'capacity', type: 'number', required: true }, n('includedGuests'), b('extraAdultAllowed'), b('extraChildAllowed'),
  b('extraBedAvailable'), b('babyCotAvailable'), n('inventory'), { key: 'amenityCodes', type: 'codes' }, ta('amenities'),
  b('privateBathroom'), b('smokingAllowed'), ta('cancellationPolicy'), n('nightlyPrice'), b('breakfast'),
  { key: 'photos', type: 'photos' }, gallery,
  { key: 'ratePlans', type: 'repeat', maxItems: 12, fields: ratePlanFields },
  { key: 'seasons', type: 'repeat', maxItems: 40, fields: [t('name'), t('ratePlanId'), { key: 'startDate', type: 'date' }, { key: 'endDate', type: 'date' }, n('nightlyPrice'), n('minStay')] },
  { key: 'availability', type: 'repeat', maxItems: 24, fields: [{ key: 'startDate', type: 'date' }, { key: 'endDate', type: 'date' }, n('nightlyPrice'), n('totalRooms'), n('availableRooms'), b('closed')] },
];

export const hotelFields = [
  { key: 'name', label: 'اسم الفندق', type: 'text', required: true }, t('nameEn'), t('code'), t('hotelType'),
  { key: 'stars', type: 'number', required: true }, t('country'),
  { key: 'city', type: 'select', required: true, options: ['مشهد', 'طهران', 'شيراز', 'أصفهان', 'شمال إيران'].map(city => ({ value: city, label: city })) },
  t('area'), { key: 'address', type: 'text', required: true }, t('mapsUrl'), n('latitude'), n('longitude'), ta('landmarks'),
  { key: 'description', type: 'textarea', required: true }, ta('descriptionEn'), t('website'), t('phone'), t('receptionHours'),
  t('checkIn'), t('checkOut'), ta('propertyPolicies'), ta('cancellationPolicy'), n('minCheckInAge'), ta('childrenPolicy'),
  ta('extraBedPolicy'), ta('petPolicy'), ta('smokingPolicy'), ta('notes'),
  { key: 'facilities', type: 'repeat', maxItems: 120, fields: [t('code'), t('charge'), t('notes'), t('labelAr'), t('labelEn'), t('category')] },
  { key: 'photos', type: 'photos', label: 'صور الفندق' }, gallery,
  { key: 'rooms', type: 'repeat', maxItems: 30, fields: roomFields },
  n('modelVersion'),
];
