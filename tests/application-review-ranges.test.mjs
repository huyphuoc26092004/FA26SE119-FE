import { test } from 'node:test';
import assert from 'node:assert/strict';
import { findReviewRange, mergeReviewRanges, parseReview } from '../src/pages/candidate/application/applicationReviewRanges.ts';

test('matches exact excerpts in either email field and leaves missing or ambiguous quotes unlinked', () => {
  const draft = { subject: 'Apply for a role', content: 'Hello team,\nI built reports. I built reports.' };
  assert.deepEqual(findReviewRange(draft, 'for a role'), { field: 'subject', start: 6, end: 16 });
  assert.deepEqual(findReviewRange(draft, 'Hello team'), { field: 'content', start: 0, end: 10 });
  assert.equal(findReviewRange(draft, 'I built reports.'), undefined);
  assert.equal(findReviewRange(draft, 'I made reports.'), undefined);
  assert.equal(findReviewRange({ subject: 'Hello team', content: draft.content }, 'Hello team'), undefined);
  assert.equal(findReviewRange(draft, ''), undefined);
});

test('keeps nonoverlapping marks and merges overlapping quotes only within the same field', () => {
  assert.deepEqual(mergeReviewRanges([
    { field: 'content', start: 3, end: 6 },
    { field: 'subject', start: 0, end: 5 },
    { field: 'content', start: 0, end: 4 },
    { field: 'content', start: 7, end: 8 },
  ]), [
    { field: 'content', start: 0, end: 6 },
    { field: 'content', start: 7, end: 8 },
    { field: 'subject', start: 0, end: 5 },
  ]);
});

test('keeps support for fenced structured review and plain feedback fallback', () => {
  const structured = '```json\n{"improvements":[{"original_text":"Hello team"}]}\n```';
  assert.deepEqual(parseReview(structured)?.improvements, [{ original_text: 'Hello team' }]);
  assert.equal(parseReview('General comments'), undefined);
});
