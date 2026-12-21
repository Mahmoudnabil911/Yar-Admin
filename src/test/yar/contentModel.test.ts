import { describe, expect, it } from 'vitest';
// @ts-ignore side-effect model registration
import '../../yar/services/models/content-model.js';

const M = (globalThis as any).YARContentModel;

describe('content model page kind', () => {
  it('registers page so the editor drawer can open for adding a page', () => {
    expect(M.kinds.page).toBe('الصفحات');
    expect(M.normalizePayload('page', { slug: ' about-us ', title: 'من نحن', body_html: '<p>x</p>' }))
      .toMatchObject({ slug: 'about-us', title: 'من نحن', body_html: '<p>x</p>' });
  });
  it('validates page slug on publish', () => {
    expect(M.validate('page', { slug: 'about-us', title: 'من نحن' })).toBe('');
    expect(M.validate('page', { slug: 'bad slug', title: 'من نحن' })).toContain('slug');
  });
});
