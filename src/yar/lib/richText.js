// Odoo HTML fields (description, policies, CMS body, ...) come back wrapped
// in markup like "<p>...</p>" even though the dashboard edits them as plain
// text. Every read and write of a rich-text field goes through this
// normalizer so edit forms and lists show clean text, paragraph and line
// breaks survive as newlines, and saving never sends nested tags back.

const RICH_TEXT_FIELDS = new Set([
  'description', 'description_en', 'descriptionEn',
  'cancellation_policy', 'cancellationPolicy',
  'property_policies', 'propertyPolicies',
  'children_policy', 'childrenPolicy',
  'extra_bed_policy', 'extraBedPolicy',
  'pet_policy', 'petPolicy',
  'smoking_policy', 'smokingPolicy',
  'landmarks', 'notes', 'amenities', 'benefits', 'exclusions',
  'inclusions', 'itinerary', 'duration_notes', 'durationNotes',
  'price_basis', 'priceBasis', 'meal_details', 'included_meals',
  'includedMeals', 'child_meal_policy', 'childMealPolicy',
  'body', 'answer', 'instructions_ar', 'instructions_en',
]);

const ENTITIES = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ',
};

export function htmlToPlainText(value) {
  if (value === false || value === null || value === undefined) return '';
  const text = String(value);
  if (!/<[a-z][^>]*>/i.test(text)) return text;
  return text
    .replace(/<\s*br\s*\/?>/gi, '\n')
    .replace(/<\s*li[^>]*>/gi, '- ')
    .replace(/<\s*\/\s*(p|div|li|tr|h[1-6]|blockquote)\s*>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (match, entity) => {
      if (entity[0] === '#') {
        const code = entity[1] === 'x' || entity[1] === 'X'
          ? parseInt(entity.slice(2), 16)
          : parseInt(entity.slice(1), 10);
        return Number.isFinite(code) ? String.fromCodePoint(code) : match;
      }
      return ENTITIES[entity.toLowerCase()] ?? match;
    })
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

// Deep-normalize known rich-text fields in an API payload (read or write).
// Returns a copy; other values are left untouched.
export function normalizeRichTextFields(value) {
  if (Array.isArray(value)) return value.map(normalizeRichTextFields);
  if (!value || typeof value !== 'object') return value;
  const out = {};
  for (const [key, entry] of Object.entries(value)) {
    out[key] = RICH_TEXT_FIELDS.has(key) && typeof entry === 'string'
      ? htmlToPlainText(entry)
      : normalizeRichTextFields(entry);
  }
  return out;
}
