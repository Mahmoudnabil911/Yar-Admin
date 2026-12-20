import { describe, expect, it } from 'vitest';
import { htmlToPlainText, normalizeRichTextFields } from '../../yar/lib/richText';

describe('htmlToPlainText', () => {
  it('strips Odoo paragraph wrapping', () => {
    expect(htmlToPlainText('<p>بيانات اختبار فقط.</p>')).toBe('بيانات اختبار فقط.');
  });
  it('keeps paragraph and line breaks', () => {
    expect(htmlToPlainText('<p>أول</p><p>ثاني<br>سطر</p>')).toBe('أول\nثاني\nسطر');
  });
  it('decodes entities and list items', () => {
    expect(htmlToPlainText('<ul><li>أ &amp; ب</li><li>ج&nbsp;د</li></ul>')).toBe('- أ & ب\n- ج د');
  });
  it('leaves plain text and empty values untouched', () => {
    expect(htmlToPlainText('نص عادي')).toBe('نص عادي');
    expect(htmlToPlainText(false)).toBe('');
    expect(htmlToPlainText(null)).toBe('');
  });
});

describe('normalizeRichTextFields', () => {
  it('normalizes rich fields deeply and leaves others alone', () => {
    const input = {
      items: [{ id: 47, name: '<p>اسم</p>', description: '<p>وصف</p>',
        attributes: { inclusions: '<p>مشمول</p>' } }],
    };
    const out = normalizeRichTextFields(input);
    expect(out.items[0].description).toBe('وصف');
    expect(out.items[0].attributes.inclusions).toBe('مشمول');
    expect(out.items[0].name).toBe('<p>اسم</p>');
    expect(input.items[0].description).toBe('<p>وصف</p>');
  });
});
