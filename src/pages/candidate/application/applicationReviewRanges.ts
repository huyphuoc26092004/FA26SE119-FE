export type ReviewRow = Record<string, unknown>;

export function isRow(value: unknown): value is ReviewRow {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

export function parseReview(feedback: string): ReviewRow | undefined {
  const json = feedback.trim().replace(/^```(?:json)?\s*\n|\n\s*```$/gi, '');
  if (!json.startsWith('{')) return;

  try {
    // Some responses include literal line breaks inside quoted JSON values.
    const escaped = json.replace(/"(?:[^"\\]|\\[\s\S])*"/g, (value) =>
      value.replace(/\r\n|[\r\n]/g, '\\n').replace(/\t/g, '\\t'),
    );
    const value: unknown = JSON.parse(escaped);
    if (isRow(value) && ('overall_assessment' in value || 'evaluations' in value || 'improvements' in value)) {
      return value;
    }
  } catch {
    return;
  }
}

export interface ReviewDraft {
  subject: string;
  content: string;
}

export interface ReviewRange {
  field: keyof ReviewDraft;
  start: number;
  end: number;
}

/** Only link verbatim quotes with a single location across both draft fields. */
export function findReviewRange(draft: ReviewDraft, quote: unknown): ReviewRange | undefined {
  if (typeof quote !== 'string' || !quote.trim()) return;
  let range: ReviewRange | undefined;
  for (const field of ['subject', 'content'] as const) {
    const text = draft[field];
    const start = text.indexOf(quote);
    if (start === -1) continue;
    if (range || text.indexOf(quote, start + 1) !== -1) return;
    range = { field, start, end: start + quote.length };
  }
  return range;
}

export function mergeReviewRanges(ranges: ReviewRange[]): ReviewRange[] {
  const merged: ReviewRange[] = [];
  for (const range of [...ranges].sort((a, b) => a.field.localeCompare(b.field) || a.start - b.start)) {
    const previous = merged.at(-1);
    if (previous?.field === range.field && range.start <= previous.end) {
      previous.end = Math.max(previous.end, range.end);
    } else {
      merged.push({ ...range });
    }
  }
  return merged;
}
