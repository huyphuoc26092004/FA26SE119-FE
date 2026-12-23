import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { Sparkles } from 'lucide-react';
import { outlineButton } from '../admin/AdminKit';
import { suggestPowerPointBindings, type PowerPointBindingSuggestion, type PowerPointText } from '../../services/resumeWordService';
import { authErrorMessage } from '../../services/authService';
import { indexedFieldPattern, powerPointFieldLabel, templateFields } from './powerPointFields';

const token = /\{\{[^}]+}}/g;

export function replaceBindingFragment(runs: string[], fragment: string, field: string): string[] | null {
  const text = runs.join('');
  const start = text.indexOf(fragment);
  if (start < 0 || start !== text.lastIndexOf(fragment)) return null;
  const end = start + fragment.length;
  if (Array.from(text.matchAll(token)).some((match) => {
    const position = match.index ?? 0;
    return start < position + match[0].length && end > position;
  })) return null;

  let position = 0;
  return runs.map((run) => {
    const runStart = position;
    position += run.length;
    if (position <= start || runStart >= end) return run;
    const from = Math.max(0, start - runStart);
    const to = Math.min(run.length, end - runStart);
    return run.slice(0, from) + (runStart <= start ? `{{${field}}}` : '') + run.slice(to);
  });
}

const options = templateFields.map(([vi, en, entries]) => ({
  vi, en,
  keys: entries.flatMap(([key]) => {
    const indexed = indexedFieldPattern.exec(key);
    return indexed ? Array.from({ length: 10 }, (_, index) => `${indexed[1]}${index + 1}${indexed[3]}`) : [key];
  }),
}));

export function PowerPointBindingReview({ slides, slide, vi, disabled, readSlides, documentKind, reviewItems, onLocate, onApply, onApplyAll }: {
  slides: PowerPointText;
  slide: number;
  vi: boolean;
  disabled: boolean;
  readSlides?: () => PowerPointText;
  documentKind?: 'word';
  reviewItems?: (items: PowerPointBindingSuggestion[]) => PowerPointBindingSuggestion[];
  onLocate: (item: PowerPointBindingSuggestion) => void;
  onApply: (item: PowerPointBindingSuggestion) => boolean;
  onApplyAll?: (items: PowerPointBindingSuggestion[]) => number[];
}) {
  const [items, setItems] = useState<(PowerPointBindingSuggestion & { suggestedField: string })[]>([]);
  const [active, setActive] = useState<number>();
  const [allSlides, setAllSlides] = useState(true);
  const [message, setMessage] = useState('');
  const [messageError, setMessageError] = useState(false);
  const suggest = useMutation({
    mutationFn: () => suggestPowerPointBindings((readSlides?.() ?? slides).flatMap((rows, page) =>
      !allSlides && page !== slide ? [] : rows.flatMap((runs, paragraph) => {
        const text = runs.join('');
        return text.replace(token, '').replaceAll('\uFFFC', '').trim() ? [{ slide: page, paragraph, text }] : [];
      })), documentKind === 'word' ? 'docx' : 'pptx'),
    onSuccess: (result) => {
      const reviewed = reviewItems?.(result) ?? result;
      setItems(reviewed.map((item) => ({ ...item, suggestedField: item.field })));
      setActive(undefined);
      setMessageError(false);
      setMessage(reviewed.length ? '' : vi ? 'AI chưa tìm thấy trường phù hợp.' : 'AI found no matching fields.');
    },
    onError: (error) => {
      const local = reviewItems?.([]) ?? [];
      setItems(local.map((item) => ({ ...item, suggestedField: item.field })));
      setActive(undefined);
      setMessageError(!local.length);
      setMessage(local.length
        ? (vi ? 'AI chưa phản hồi. Các trường nhận diện từ mẫu vẫn có thể áp dụng.' : 'AI did not respond. Fields detected in the template are available.')
        : authErrorMessage(error, vi ? 'Không lấy được gợi ý AI.' : 'Could not get AI suggestions.'));
    },
  });
  const dismiss = (index: number) => {
    setItems((previous) => previous.filter((_, item) => item !== index));
    setActive(undefined);
  };

  return <section className={documentKind === 'word' ? 'min-w-0 space-y-3' : 'mb-5 space-y-3 rounded-xl border border-border bg-white p-4'}
    aria-label={vi ? 'Gợi ý gắn trường' : 'Field binding suggestions'}>
    <div className="flex flex-wrap items-center gap-3">
      <button type="button" className={outlineButton} disabled={disabled || suggest.isPending}
        onClick={() => { setMessage(''); suggest.mutate(); }}>
        <Sparkles size={15} aria-hidden="true" />
        {suggest.isPending ? (vi ? 'Đang phân tích…' : 'Analyzing…') : (vi ? 'Gợi ý gắn trường bằng AI' : 'Suggest fields with AI')}
      </button>
      {slides.length > 1 && <select aria-label={vi ? 'Phạm vi phân tích' : 'Analysis scope'} value={allSlides ? 'all' : 'current'}
        disabled={suggest.isPending} onChange={(event) => setAllSlides(event.target.value === 'all')}
        className="rounded-md border border-border px-2 py-1.5 text-sm">
        <option value="all">{vi ? 'Toàn bộ slide' : 'All slides'}</option>
        <option value="current">{vi ? 'Slide đang xem' : 'Current slide'}</option>
      </select>}
    </div>
    {message && <p role={messageError ? 'alert' : 'status'} className={`text-sm ${messageError ? 'text-danger' : 'text-slate-600'}`}>{message}</p>}
    {items.length > 0 && <div className={documentKind === 'word' ? 'space-y-2' : 'max-h-72 space-y-2 overflow-y-auto'}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-slate-600">{vi ? `${items.length} đề xuất chờ duyệt` : `${items.length} suggestions to review`}</p>
        {onApplyAll && <button type="button" className={outlineButton} disabled={disabled || suggest.isPending} onClick={() => {
          const applied = onApplyAll(items);
          setItems((previous) => previous.filter((_, index) => !applied.includes(index)));
          setActive(undefined);
          setMessageError(!applied.length);
          setMessage(applied.length
            ? (vi ? `Đã gắn ${applied.length}/${items.length} đề xuất.` : `Applied ${applied.length} of ${items.length} suggestions.`)
            : (vi ? 'Không còn đoạn khớp. Hãy phân tích lại mẫu.' : 'No matching text remains. Analyze the template again.'));
        }}>{vi ? 'Áp dụng tất cả' : 'Apply all'}</button>}
      </div>
      {items.map((item, index) => (
        <div key={`${item.slide}-${item.paragraph}-${item.fragment}`} className={`grid gap-2 rounded-lg border p-3 text-sm ${active === index ? 'border-brand bg-brand/5' : 'border-border'}`}>
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="min-w-0 flex-1">
              <p className="whitespace-pre-wrap [overflow-wrap:anywhere]">{item.fragment}</p>
              <p className="mt-1 text-xs text-brand">{powerPointFieldLabel(item.field, vi)}
                {documentKind !== 'word' && ` · Slide ${item.slide + 1}`}
              </p>
              {item.field.startsWith('custom:') && <p className="mt-1 text-xs text-slate-600">{vi ? 'Đề xuất trường mới' : 'Suggested new field'}</p>}
            </div>
            <div className="flex flex-wrap items-center gap-3 text-xs">
              <button type="button" className="underline" disabled={disabled} onClick={() => {
                setActive(active === index ? undefined : index);
                onLocate(item);
              }}>{vi ? 'Xem / đổi trường' : 'Locate / change field'}</button>
              <button type="button" className="font-medium text-brand underline" disabled={disabled} onClick={() => {
                if (!onApply(item)) {
                  setMessageError(true);
                  setMessage(vi ? 'Đoạn chữ này đã thay đổi. Hãy chạy gợi ý lại.' : 'This text changed. Run suggestions again.');
                  return;
                }
                dismiss(index);
                setMessageError(false);
                setMessage(vi ? 'Đã gắn trường vào bản nháp.' : 'Field applied to the draft.');
              }}>{vi ? 'Áp dụng' : 'Apply'}</button>
              <button type="button" className="text-slate-500 underline" disabled={disabled} onClick={() => dismiss(index)}>{vi ? 'Bỏ qua' : 'Skip'}</button>
            </div>
          </div>
          {active === index && <select aria-label={vi ? 'Đổi trường dữ liệu đề xuất' : 'Change suggested field'}
            value={item.field} className="w-full min-w-0 rounded-md border border-border bg-white px-2 py-1.5 text-sm"
            onChange={(event) => setItems((previous) => previous.map((entry, i) => i === index ? { ...entry, field: event.target.value } : entry))}>
            {item.suggestedField.startsWith('custom:') && <option value={item.suggestedField}>{powerPointFieldLabel(item.suggestedField, vi)}</option>}
            {documentKind === 'word' && ['familyName', 'givenName', 'nameLine1', 'nameLine2'].map((field) =>
              <option key={field} value={field}>{powerPointFieldLabel(field, vi)}</option>)}
            {documentKind === 'word' && /^(?:skill\d+|experience\d+Highlight\d+)$/.test(item.suggestedField) &&
              <option value={item.suggestedField}>{powerPointFieldLabel(item.suggestedField, vi)}</option>}
            {options.map((group) => <optgroup key={group.en} label={vi ? group.vi : group.en}>
              {group.keys.map((key) => <option key={key} value={key}>{powerPointFieldLabel(key, vi)}</option>)}
            </optgroup>)}
          </select>}
        </div>
      ))}
    </div>}
  </section>;
}
