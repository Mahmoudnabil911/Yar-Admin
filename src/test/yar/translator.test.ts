import { describe, expect, it } from 'vitest';
import { translateString } from '../../yar/i18n/translator';

describe('dashboard English text translation', () => {
  it('translates an Arabic label sharing a text node with an English dynamic value', () => {
    expect(translateString('آخر نشاط: No sessions')).toBe('Last activity: No sessions');
  });

  it('translates Arabic fragments around dynamic values', () => {
    expect(translateString('من 4 مزوّدين · الأولوية 1 هي الأعلى')).toBe('4 providers · Priority 1 is highest');
  });

  it('preserves unmatched Arabic content for user supplied values', () => {
    expect(translateString('اسم عميل غير موجود في القاموس')).toBeNull();
  });
});

import { localized, setTranslation } from '../../yar/i18n/translator';
import { errorText } from '../../yar/i18n/errorText';

describe('localized pairs resolve at display time', () => {
  it('picks the current language from an {ar,en} pair', () => {
    const msg = { ar: 'تم الحفظ.', en: 'Saved.' };
    expect(localized(msg, 'ar')).toBe('تم الحفظ.');
    expect(localized(msg, 'en')).toBe('Saved.');
  });
  it('translates plain Arabic strings via the dictionary in English', () => {
    expect(localized('تأكيد', 'en')).toBe('Confirm');
    expect(localized('تأكيد', 'ar')).toBe('تأكيد');
  });
});

describe('errorText picks the current language', () => {
  it('uses err.en in English and err.ar in Arabic, never err.message first', () => {
    const err = { ar: 'تعذر الحفظ.', en: 'Could not save.', message: 'Could not save.' };
    expect(errorText(err, 'ar')).toBe('تعذر الحفظ.');
    expect(errorText(err, 'en')).toBe('Could not save.');
  });
  it('falls back bilingually for plain Errors in the other language', () => {
    expect(errorText(new Error('Boom'), 'ar', 'تعذر الحفظ.')).toBe('تعذر الحفظ.');
    expect(errorText(new Error('تعذر الحفظ.'), 'en', 'تعذر الحفظ.')).toBe('Could not save.');
  });
});

describe('DOM translator hardening', () => {
  it('respects data-no-translate and never restores stale Arabic over new content', () => {
    document.body.innerHTML =
      '<div id="a">تأكيد</div><div id="b" data-no-translate><span>تأكيد</span></div>';
    setTranslation('en');
    expect(document.getElementById('a')?.textContent).toBe('Confirm');
    expect(document.getElementById('b')?.textContent).toBe('تأكيد');
    // React reuses the node for different (untranslatable) content.
    const a = document.getElementById('a')!;
    a.firstChild!.nodeValue = 'Hotel Sunrise';
    setTranslation('ar');
    expect(a.textContent).toBe('Hotel Sunrise');
    document.body.innerHTML = '';
  });
});
