import { MarkdownMessage } from '../assistant/MarkdownMessage';

import { findReviewRange, isRow, mergeReviewRanges, parseReview, type ReviewDraft, type ReviewRange } from './applicationReviewRanges';

function Text({ value, label, quote = false }: { value: unknown; label?: string; quote?: boolean }) {
  const text = Array.isArray(value) ? value.filter((item) => typeof item === 'string').join('\n') : value;
  if (typeof text !== 'string' || !text.trim()) return null;
  const [primary, ...translation] = quote ? [text] : text.replace(/\\n/g, '\n').trim().split(/\r?\n/);

  return (
    <div className="text-sm leading-relaxed text-slate-700">
      <p className="whitespace-pre-wrap">{label && <strong>{label} </strong>}{primary}</p>
      {translation.length > 0 && (
        <p className="whitespace-pre-wrap italic text-slate-600">
          {translation.join('\n').trim()}
        </p>
      )}
    </div>
  );
}

const criterionLabels: Record<string, [string, string]> = {
  WORDING: ['Cách diễn đạt và tính chuyên nghiệp', 'Wording and professionalism'],
  SPELLING_GRAMMAR: ['Chính tả và ngữ pháp', 'Spelling and grammar'],
  APPLICATION_REASON: ['Lý do ứng tuyển', 'Application reason'],
  PERSONAL_SKILLS: ['Kỹ năng và mức độ phù hợp', 'Skills and job relevance'],
  THANK_YOU: ['Lời cảm ơn', 'Thank-you expression'],
  CONTACT_INFORMATION: ['Thông tin liên hệ', 'Contact information'],
};

const statusLabels: Record<string, [string, string]> = {
  PASS: ['Đạt', 'Pass'],
  PARTIAL: ['Đạt một phần', 'Partial'],
  FAIL: ['Chưa đạt', 'Fail'],
  NOT_APPLICABLE: ['Không áp dụng', 'Not applicable'],
};

export function ApplicationReviewFeedback({ feedback, vi, draft, onSelectRange }: {
  feedback: string;
  vi: boolean;
  draft?: ReviewDraft;
  onSelectRange: (range: ReviewRange) => void;
}) {
  const review = parseReview(feedback);
  if (!review) return <MarkdownMessage content={feedback} bilingual />;

  const evaluations = Array.isArray(review.evaluations) ? review.evaluations.filter(isRow) : [];
  const improvements = Array.isArray(review.improvements) ? review.improvements.filter(isRow) : [];
  const rangeFor = (quote: unknown) => draft ? findReviewRange(draft, quote) : undefined;
  const evaluationRanges = evaluations.map((item) =>
    item.status === 'FAIL' || item.status === 'PARTIAL' ? rangeFor(item.evidence) : undefined,
  );
  const improvementRanges = improvements.map((item) => rangeFor(item.original_text));
  const ranges = mergeReviewRanges([...evaluationRanges, ...improvementRanges].filter((range) => range !== undefined));
  const selectExcerpt = (range: ReviewRange | undefined) => range && (
    <button type="button" onClick={() => onSelectRange(range)}
      className="inline-flex min-h-8 items-center text-sm font-medium text-brand underline underline-offset-4">
      {vi ? 'Chọn đoạn này để sửa' : 'Select this text to edit'}
    </button>
  );
  const heading = (vn: string, en: string) => (
    <h4 className="mb-2 font-medium text-ink">
      {vi ? vn : en}
      <span className="block text-sm italic font-normal text-slate-600">{vi ? en : vn}</span>
    </h4>
  );
  const localized = (labels: Record<string, [string, string]>, value: unknown) =>
    typeof value === 'string' ? labels[value]?.[vi ? 0 : 1] ?? value : '';

  return (
    <div className="space-y-5">
      {draft && ranges.length > 0 && (
        <section className="rounded-xl border border-amber-200 bg-amber-50/60 p-4">
          <h4 className="font-medium text-ink">{vi ? 'Đoạn cần xem lại trong bản nháp' : 'Text to review in the draft'}</h4>
          {(['subject', 'content'] as const).map((field) => {
            const excerpts = ranges.filter((range) => range.field === field);
            if (!excerpts.length) return null;
            return (
              <div key={field} className="mt-3">
                <p className="mb-1 text-xs font-medium text-slate-600">
                  {field === 'subject' ? (vi ? 'Tiêu đề' : 'Subject') : (vi ? 'Nội dung' : 'Body')}
                </p>
                <p className="whitespace-pre-wrap break-words text-sm leading-relaxed text-ink">
                  {excerpts.map((range, index) => (
                    <span key={range.start}>
                      {draft[field].slice(excerpts[index - 1]?.end ?? 0, range.start)}
                      <mark className="rounded-sm bg-amber-200 text-amber-950">{draft[field].slice(range.start, range.end)}</mark>
                    </span>
                  ))}
                  {draft[field].slice(excerpts[excerpts.length - 1].end)}
                </p>
              </div>
            );
          })}
        </section>
      )}
      {typeof review.overall_assessment === 'string' && (
        <section>
          {heading('Đánh giá chung', 'Overall assessment')}
          <Text value={review.overall_assessment} />
        </section>
      )}
      {evaluations.length > 0 && (
        <section>
          {heading('Tiêu chí đánh giá', 'Evaluation criteria')}
          <ul className="space-y-3">
            {evaluations.map((item, index) => (
              <li key={index} className="space-y-1">
                <p className="text-sm font-medium text-ink">
                  {[localized(criterionLabels, item.criterion), localized(statusLabels, item.status)]
                    .filter(Boolean).join(' · ')}
                </p>
                <Text value={item.reason} />
                <Text value={item.evidence} label={vi ? 'Trích dẫn' : 'Evidence'} quote />
                <Text value={item.suggestion} label={vi ? 'Đề xuất' : 'Suggestion'} />
                {selectExcerpt(evaluationRanges[index])}
              </li>
            ))}
          </ul>
        </section>
      )}
      {improvements.length > 0 && (
        <section>
          {heading('Các điểm cần cải thiện', 'Areas for improvement')}
          <ol className="ml-5 list-decimal space-y-3">
            {improvements.map((item, index) => (
              <li key={index} className="space-y-1">
                <div className="font-medium"><Text value={item.title} /></div>
                <Text value={item.original_text} label={vi ? 'Đoạn liên quan' : 'Relevant text'} quote />
                <Text value={item.problem} label={vi ? 'Vấn đề' : 'Issue'} />
                <Text value={item.suggestion} label={vi ? 'Đề xuất' : 'Suggestion'} />
                <Text value={item.replacement} label={vi ? 'Đổi thành' : 'Suggested replacement'} />
                {selectExcerpt(improvementRanges[index])}
              </li>
            ))}
          </ol>
        </section>
      )}
    </div>
  );
}
