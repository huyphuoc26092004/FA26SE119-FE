import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  structuredWordBindings, wordBindingRange, wordColumnGap, wordFieldAtSelection, wordFieldFromToken,
  wordFieldToken, wordTextSpans,
} from '../src/components/resume/wordBindings.ts';

function replaceValue(text, fragment, field) {
  const range = wordBindingRange(text, { fragment, field });
  assert.ok(range, `Expected a safe replacement for ${fragment} in ${text}`);
  return text.slice(0, range.from) + wordFieldToken(field) + text.slice(range.to);
}

test('resolves compact, legacy and custom fields at the cursor', () => {
  for (const [token, field] of [
    ['{{Na}}', 'nameLine1'], ['{{Nf}}', 'familyName'], ['{{Ng}}', 'givenName'],
    ['{{x1R}}', 'experience1Role'], ['{{u1T}}', 'education1StartDate'],
    ['{{u1S}}', 'education1School'], ['{{x2H3}}', 'experience2Highlight3'], ['{{k8}}', 'skill8'],
    ['{{ fullName }}', 'fullName'], ['{{custom:Giải thưởng}}', 'custom:Giải thưởng'],
  ]) assert.equal(wordFieldFromToken(token), field);
  assert.equal(wordFieldFromToken('{{u1C}}'), undefined);
  const text = '{{x1S}} – {{x1E}}';
  const positions = [...text].map((_, index) => 20 + index + (index >= 5 ? 2 : 0));
  assert.deepEqual(wordFieldAtSelection(text, positions, positions[12], positions[12]),
    { field: 'experience1EndDate', token: '{{x1E}}', from: positions[10], to: positions[16] + 1 });
  assert.equal(wordFieldAtSelection(text, positions, positions[8], positions[8]), undefined);
});

test('partial school and location suggestions consume the whole value', () => {
  assert.equal(replaceValue('University of Washington', 'University of Washingto', 'education1School'), '{{u1S}}');
  assert.equal(replaceValue('Portland, OR', 'Portlan', 'experience2Location'), '{{x2L}}');
  assert.equal(replaceValue('Company: GreenMotion Technologies', 'GreenMotion', 'experience2Company'),
    'Company: {{x2C}}');
});

test('date bindings leave the separator and following column in place', () => {
  const start = replaceValue('2015 – 2019 | Seattle, WA', '2015', 'education1StartDate');
  assert.equal(start, '{{u1T}} – 2019 | Seattle, WA');
  assert.equal(replaceValue(start, '2019', 'education1EndDate'), '{{u1T}} – {{u1E}} | Seattle, WA');
  assert.equal(replaceValue('2015 – 2019', '015', 'education1StartDate'), '{{u1T}} – 2019');
});

test('drawings, tabs and contact labels stay in place', () => {
  const text = '\uFFFCEmail: example@mail.com\t(123) 456-7890';
  assert.equal(replaceValue(text, 'example@mail', 'email'), '\uFFFCEmail: {{E}}\t(123) 456-7890');
  assert.equal(replaceValue(text, '456-7890', 'phone'), '\uFFFCEmail: example@mail.com\t{{P}}');
});

test('existing tokens and matches with ambiguous positions are rejected', () => {
  assert.equal(wordBindingRange('{{u1S}}n', { fragment: 'n', field: 'education1School' }), undefined);
  assert.equal(wordBindingRange('Tech Tech', { fragment: 'Tech', field: 'experience1Company' }), undefined);
});

test('text crossing Word runs keeps the run boundaries outside replacements', () => {
  assert.deepEqual(wordTextSpans([5, 6, 7, 10, 11, 12], 1, 5), [{ from: 6, to: 8 }, { from: 10, to: 12 }]);
  assert.deepEqual(wordColumnGap('AeroTech Innovations       Seattle, WA'), { from: 20, to: 27 });
  assert.equal(wordColumnGap('AeroTech Innovations\tSeattle, WA'), undefined);
});

test('recognizes separate name lines and both work columns when AI returns no suggestions', () => {
  const rows = [
    'ALEX', 'MORGAN', 'Engineer', '@ CONTACT', '\uFFFC (123) 456-7890', '\uFFFC Seattle, WA',
    '\uFFFC EDUCATION', 'Mechanical Engineering', 'River University', '2015 – 2019 | Seattle, WA',
    '\uFFFC SKILLS', 'CAD', '\uFFFC WORK EXPERIENCE',
    'Design Engineer                  2019 – 2023', 'River Industries                    Portland, OR',
  ];
  const items = structuredWordBindings(rows);
  assert.ok(items.some((item) => item.field === 'nameLine1' && item.fragment === 'ALEX'));
  assert.ok(items.some((item) => item.field === 'nameLine2' && item.fragment === 'MORGAN'));
  assert.ok(items.some((item) => item.field === 'experience1Location' && item.fragment === 'Portland, OR'));
  for (const item of items) {
    const range = wordBindingRange(rows[item.paragraph], item);
    assert.equal(rows[item.paragraph].slice(range.from, range.to), item.fragment);
  }
});

test('recognizes sample content after headers have already been bound', () => {
  const rows = [
    '\uFFFC SKILLS', 'SolidWorks', 'MATLAB', '\uFFFC WORK EXPERIENCE',
    '{{x1R}}\t{{x1S}} – {{x1E}}', '{{x1C}}\t{{x1L}}',
    'Built a prototype and  tested it.', 'Reduced downtime.',
    '{{x2R}}\t{{x2S}} – {{x2E}}', '{{x2C}}\t{{x2L}}', 'Led a team.',
  ];
  const suggestions = structuredWordBindings(rows);
  for (const [field, expected] of Object.entries({
    skill1: '{{k1}}', skill2: '{{k2}}',
    experience1Highlight1: '{{x1H1}}', experience1Highlight2: '{{x1H2}}', experience2Highlight1: '{{x2H1}}',
  })) {
    const proposal = suggestions.find((suggestion) => suggestion.field === field);
    assert.ok(proposal, field);
    assert.equal(replaceValue(rows[proposal.paragraph], proposal.fragment, field), expected);
  }
  assert.equal(replaceValue('Giải thưởng: Sáng kiến năm', 'Sáng kiến năm', 'custom:Giải thưởng'),
    'Giải thưởng: {{custom:Giải thưởng}}');
});
