import assert from 'node:assert/strict';
import { test } from 'node:test';
import { templateLanguageLabel, templateLocale, templateSupportsLanguage } from '../src/types/resumeTemplate.ts';

test('bilingual templates match either language and preview in the selected locale', () => {
  for (const locale of ['vi', 'en']) {
    assert.equal(templateSupportsLanguage('both', locale), true);
    assert.equal(templateLocale('both', locale), locale);
  }
  assert.equal(templateSupportsLanguage('vi', 'en'), false);
  assert.equal(templateSupportsLanguage('en', 'vi'), false);
  assert.equal(templateLocale('en', 'vi'), 'en');
  assert.equal(templateLanguageLabel('both'), 'Tiếng Việt và English');
});
