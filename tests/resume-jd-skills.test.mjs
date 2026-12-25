import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import test from 'node:test';
import ts from 'typescript';

const modules = new Map();
const values = new Map();
const sessionStorage = {
  getItem: (key) => values.get(key) ?? null,
  setItem: (key, value) => values.set(key, value),
};

function load(path) {
  const exports = {};
  const { outputText } = ts.transpileModule(readFileSync(new URL('../src/' + path, import.meta.url), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022 },
    fileName: path,
  });
  runInNewContext(outputText, { exports, require: (name) => modules.get(name) ?? {}, sessionStorage });
  return exports;
}

const textSearch = load('utils/textSearch.ts');
modules.set('./textSearch', textSearch);
modules.set('../../../utils/textSearch', textSearch);
modules.set('../../../utils/skillTools', load('utils/skillTools.ts'));
modules.set('../../../components/common/SkillRubric', load('components/common/SkillRubric.tsx'));
const { jdAssessmentFields, jdLanguageEntries, jdRubricTargets, jdSkillRatings, summarizeJdSkills, readJdReview, saveJdReview } = load('pages/candidate/resume-builder/jdSkills.ts');
const json = (value) => JSON.parse(JSON.stringify(value));

test('fills matching JD skills from the profile without overwriting manual or saved L0 ratings', () => {
  const profile = [
    { name: 'ReactJS', level: 'Intermediate', source: 'assessment' },
    { name: 'Docker', level: 'Advanced' },
    { name: 'SQL' },
    { name: 'Python', level: 'Expert' },
  ];
  const previous = { skills: [], languages: [], ratings: { Docker: 0 } };
  const names = ['React', 'Docker', 'SQL'];
  const filled = jdSkillRatings(names, {}, profile, previous);
  assert.deepEqual(json(filled), { React: 2, Docker: 0 });
  const edited = jdSkillRatings(names, { React: 0 }, profile, previous);
  assert.deepEqual(json(edited), { React: 0, Docker: 0 });
});

test('lists only attached skills for a system JD and separates foreign languages', () => {
  const fields = jdAssessmentFields({
    catalog: ['React', 'ReactJS', 'WebSocket', 'ChatGPT', 'English'],
    storedRequired: ['React', 'English'],
    analyzedRequired: ['React', 'Tiếng Anh'],
    analyzedPreferred: ['Having an open-source portfolio', 'Experience in a fast-paced startup', 'Familiarity with WebSocket / Realtime systems', 'JLPT N2'],
  });
  assert.deepEqual(json(fields.required), ['React']);
  assert.deepEqual(json(fields.optional), ['WebSocket', 'ChatGPT']);
  assert.deepEqual(Array.from(fields.languages, ({ id }) => id), ['en', 'ja']);
  assert.deepEqual(json(jdLanguageEntries(fields.languages, { en: '  IELTS 7.0 ', ja: ' ' }, 'vi')),
    [{ id: 'jd-language-en', name: 'Tiếng Anh', level: 'IELTS 7.0' }]);
});

test('extracts known skill names from custom JD sentences without using the sentences as skills', () => {
  const fields = jdAssessmentFields({
    analyzedRequired: ['Experience using React and TypeScript', 'Professional English'],
    analyzedPreferred: ['Familiarity with Docker', 'Experience in a startup'],
  });
  assert.deepEqual(Array.from(fields.required).sort(), ['React', 'TypeScript']);
  assert.deepEqual(json(fields.optional), ['Docker']);
  assert.deepEqual(Array.from(fields.languages, ({ id }) => id), ['en']);
});

test('blank ratings stay unanswered and a warning starts strictly above half', () => {
  const names = ['React', 'Java', 'Docker', 'Git'];
  const partial = summarizeJdSkills(names, { React: 2, Java: 0, Docker: 0 });
  assert.equal(partial.complete, false);
  const half = summarizeJdSkills(names, { React: 2, Java: 0, Docker: 0, Git: 1 });
  assert.equal(half.complete, true);
  assert.equal(half.warning, false);
  const moreThanHalf = summarizeJdSkills(names, { React: 2, Java: 0, Docker: 0, Git: 0 });
  assert.equal(moreThanHalf.warning, true);
  assert.deepEqual(json(moreThanHalf.skills), [{ name: 'React', level: 'Intermediate' }]);
});

test('preferred skills can be included in the CV without changing the missing-required count', () => {
  const required = ['React', 'Java'];
  const { optional } = jdAssessmentFields({ catalog: ['ReactJS', 'Java', 'Docker', 'Git'], storedRequired: required, analyzedRequired: [], analyzedPreferred: [] });
  assert.deepEqual(json(optional), ['Docker', 'Git']);
  const result = summarizeJdSkills([...required, ...optional], { React: 1, Java: 0, Docker: 0, Git: 2 }, required);
  assert.equal(result.missing, 1);
  assert.equal(result.warning, false);
  assert.deepEqual(json(result.skills), [{ name: 'React', level: 'Beginner' }, { name: 'Git', level: 'Intermediate' }]);
});

test('keeps confirmed CV skill levels scoped to the generation session', () => {
  const skills = summarizeJdSkills(['React', 'Java'], { React: 4, Java: 0 }).skills;
  const review = { skills: json(skills), languages: [{ id: 'jd-language-en', name: 'English', level: 'TOEIC 850' }] };
  saveJdReview('generation-a', review);
  saveJdReview('generation-b', { skills: [], languages: [] });
  assert.deepEqual(json(readJdReview('generation-a')), { review, needsConfirmation: false });
  assert.deepEqual(json(readJdReview('generation-b').review), { skills: [], languages: [] });
  assert.equal(readJdReview('unrated'), undefined);
  sessionStorage.setItem('ccv-jd-skills:legacy', JSON.stringify(skills));
  assert.equal(readJdReview('legacy').needsConfirmation, true);
});

test('compares canonical skill names to analyzed rubric levels and skips missing, invalid and optional targets', () => {
  const names = ['React', 'Java', 'Docker', 'SQL', 'Git', 'English'];
  const target = (skill_name, required_level, status = 'ASSESSED') => ({ skill_name, required_level, status });
  const targets = jdRubricTargets(names, { results: [
    target('ReactJS', 3),
    target('React', 2),
    target('Java', 2),
    target('Docker', null, 'INSUFFICIENT_EVIDENCE'),
    target('SQL', 4, 'NOT_ASSESSED'),
    target('Git', 0),
    target('English', 4),
    target('Kotlin', 5),
  ] });
  const ratings = { React: 2, Java: 4, Docker: 4, SQL: 4, Git: 4, English: 4 };
  const review = summarizeJdSkills(names, ratings, names.slice(0, 5), targets);
  assert.deepEqual(json(review.rubric), { met: 1, total: 2, percentage: 50 });
  assert.equal(review.warning, true);
  assert.ok(review.skills.some(({ name, level }) => name === 'React' && level === 'Intermediate'));
});

test('warns below 70% and accepts exactly 70% without rounding the threshold', () => {
  const names = Array.from({ length: 10 }, (_, index) => 'Skill ' + index);
  const targets = new Map(names.map((name) => [name, 2]));
  const levels = (met) => Object.fromEntries(names.map((name, index) => [name, index < met ? 2 : 1]));
  const below = summarizeJdSkills(names, levels(6), names, targets);
  assert.equal(below.rubric.percentage, 60);
  assert.equal(below.warning, true);
  const exactly = summarizeJdSkills(names, levels(7), names, targets);
  assert.equal(exactly.rubric.percentage, 70);
  assert.equal(exactly.warning, false);
  assert.equal(summarizeJdSkills(names, { [names[0]]: 2 }, names, targets).rubric, null);
});
