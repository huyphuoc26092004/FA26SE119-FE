import { dialogs } from '../../app/notifications';
import { Suspense, useId, useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Modal, outlineButton, primaryButton } from '../admin/AdminKit';
import { useTranslation } from '../../i18n';
import {
  downloadWord, editPowerPoint, inspectPowerPoint, isPowerPoint, previewPowerPoint,
  type PowerPointField, type PowerPointFrameChange, type PowerPointInsertion, type PowerPointText,
} from '../../services/resumeWordService';

import { boundFields, detailListGroup, fields, indexedFieldPattern, listColumns, powerPointFieldLabel, templateFields } from './powerPointFields';
import { ListFieldSelect } from './ListFieldSelect';
import { ListColumnsEditor } from './ListColumnsEditor';
import { PowerPointFieldsForm } from '../../pages/candidate/resume-builder/PowerPointFieldsForm';
import { constrainFrame, PowerPointFrameHandle } from './PowerPointFrameHandle';
import { PowerPointBindingReview, replaceBindingFragment } from './PowerPointBindingReview';
import { lazyDocument } from './lazyDocument';

const WordDocumentEditor = lazyDocument(() => import('./WordDocumentEditor'));
type EditorFrame = PowerPointField & { id: string; shapeId?: number; paragraph?: number };
interface Props {
  word: Blob;
  title: string;
  template?: boolean;
  onClose: () => void;
  onSave: (document: Blob) => Promise<void> | void;
}

function PowerPointEditor({ word, title, template, onClose, onSave }: Props) {
  const { isVietnamese: vi } = useTranslation();
  const queryId = useId();
  const [slide, setSlide] = useState(0);
  const [layoutDraft, setLayoutDraft] = useState<{ document: Blob; revision: number }>();
  const [draft, setDraft] = useState<PowerPointText>();
  const [target, setTarget] = useState<{ paragraph: number; run: number }>();
  const [selection, setSelection] = useState({ start: 0, end: 0 });
  const [field, setField] = useState('fullName');
  const [listDetail, setListDetail] = useState('');
  const [entryNumber, setEntryNumber] = useState(1);
  const [scope, setScope] = useState<'part' | 'line'>('part');
  const [custom, setCustom] = useState('');
  const [frameChanges, setFrameChanges] = useState<EditorFrame[]>([]);
  const [selectedFrameId, setSelectedFrameId] = useState<string>();
  const [search, setSearch] = useState('');
  const [showFormPreview, setShowFormPreview] = useState(false);
  const [placingFrame, setPlacingFrame] = useState(false);
  const [mergeAnchor, setMergeAnchor] = useState<{ slide: number; paragraph: number }>();
  const document = layoutDraft?.document ?? word;
  const source = useQuery({
    queryKey: ['editable-powerpoint', queryId, layoutDraft?.revision],
    queryFn: () => inspectPowerPoint(document),
    gcTime: 0,
    retry: false,
  });
  const preview = useQuery({
    queryKey: ['powerpoint-slide', queryId, slide, layoutDraft?.revision],
    queryFn: () => previewPowerPoint(document, slide, template === true),
    enabled: source.isSuccess,
    gcTime: 60_000,
    retry: false,
  });
  const slides = draft ?? source.data;
  const storedFrames = (preview.data?.frames ?? []).map((frame): EditorFrame => ({
    ...frame, ...constrainFrame(frame), id: `stored-${slide}-${frame.shapeId}`, slide,
  }));
  const newFrames = frameChanges.filter((frame) => frame.shapeId === undefined);
  const slideFrames = [
    ...storedFrames.map((frame) => frameChanges.find((change) => change.id === frame.id) ?? frame),
    ...newFrames.filter((frame) => frame.slide === slide),
  ];
  const selectedFrame = slideFrames.find((frame) => frame.id === selectedFrameId);
  const listBindings = target ? (slides?.[slide]?.[target.paragraph] ?? []).flatMap((text, run) =>
    [...text.matchAll(/\{\{\s*([^{}]+?)\s*\}\}/g)].flatMap((match) => {
      return listColumns(match[1]) ? [{ field: match[1], run, from: match.index, to: match.index + match[0].length }] : [];
    }),
  ) : [];
  const runBindings = listBindings.filter(({ run }) => run === target?.run);
  const cursorBinding = runBindings.find(({ from, to }) => from <= selection.start && selection.end <= to);
  const textBinding = cursorBinding
    ?? (runBindings.length === 1 ? runBindings[0] : listBindings.length === 1 ? listBindings[0] : undefined);
  const configuredList = selectedFrame?.field ?? textBinding?.field;
  const selectedField = listDetail || field;
  const indexedField = indexedFieldPattern.exec(selectedField);
  const fieldKey = selectedField === 'custom' ? `custom:${custom.trim()}`
    : selectedField === 'skill' ? `skill${entryNumber}`
      : indexedField ? `${indexedField[1]}${entryNumber}${indexedField[3]}` : selectedField;
  const validField = selectedField !== 'custom' || /^[\p{L}\p{N} _-]{1,60}$/u.test(custom.trim());
  const labelForField = (name: string) => name ? powerPointFieldLabel(name, vi) : (vi ? 'Khung chưa gắn' : 'Unbound frame');
  const formFields = Array.from(new Set([
    ...(slides ?? []).flatMap((page, number) => page.flatMap((row, paragraph) =>
      boundFields(row.join('')).filter(() => !frameChanges.some((change) => change.slide === number && change.paragraph === paragraph))
    )),
    ...frameChanges.map((entry) => entry.field).filter(Boolean),
  ]));
  const hasFullName = formFields.includes('fullName');
  const fieldHint = fields.find(([key]) => key === selectedField)?.[vi ? 3 : 4];
  const selectedParagraph = selectedFrame
    ? (selectedFrame.paragraph ?? ((slides?.[slide]?.length ?? 0)
      + newFrames.filter((frame) => frame.slide === slide).findIndex((frame) => frame.id === selectedFrame.id)))
    : target?.paragraph;
  const writeDraft = async (fieldInsertion?: PowerPointInsertion) => {
    if (!slides || (!draft && !frameChanges.length && !fieldInsertion)) return document;
    const additions: PowerPointField[] = [];
    const moves: PowerPointFrameChange[] = [];
    for (const { slide: page, field: fieldName, x, y, width, height, shapeId } of frameChanges) {
      const placement = { slide: page, field: fieldName, x, y, width, height };
      if (shapeId === undefined) additions.push(placement);
      else moves.push({ ...placement, shapeId });
    }
    return editPowerPoint(document, slides, additions, moves, fieldInsertion);
  };
  const insert = useMutation({
    mutationFn: (fieldInsertion: PowerPointInsertion) => writeDraft(fieldInsertion),
    onSuccess: (updated) => {
      setLayoutDraft((previous) => ({ document: updated, revision: (previous?.revision ?? 0) + 1 }));
      setDraft(undefined);
      setFrameChanges([]);
      setSelectedFrameId(undefined);
      setTarget(undefined);
      setPlacingFrame(false);
      setMergeAnchor(undefined);
    },
  });
  const save = useMutation({
    mutationFn: async (download: boolean) => {
      const result = await writeDraft();
      if (download) {
        downloadWord(result, title);
      } else {
        await onSave(result);
        onClose();
      }
    },
  });

  const changeText = (paragraph: number, run: number, value: string) => {
    if (!slides) return;
    const next = slides.map((page, pageIndex) => pageIndex === slide
      ? page.map((row, rowIndex) => rowIndex === paragraph
        ? row.map((item, itemIndex) => itemIndex === run ? value : item)
        : row)
      : page);
    setDraft(next);
  };

  const close = async () => {
    if (save.isPending || insert.isPending) return;
    if ((!layoutDraft && !draft && !frameChanges.length) || await dialogs.confirm(vi ? 'Đóng và bỏ các chỉnh sửa chưa lưu?' : 'Discard unsaved edits?')) onClose();
  };

  const updateFrame = (frame: EditorFrame) => {
    setFrameChanges((previous) => previous.some(({ id }) => id === frame.id)
      ? previous.map((item) => item.id === frame.id ? frame : item)
      : [...previous, frame]);
  };

  const selectFrame = (frame: EditorFrame) => {
    setSelectedFrameId(frame.id);
    setTarget(undefined);
    if (!frame.field) return;
    setListDetail('');
    const indexed = indexedFieldPattern.exec(frame.field);
    const skill = /^skill(\d+)$/.exec(frame.field);
    const listGroup = detailListGroup(frame.field);
    if (frame.field.startsWith('custom:')) {
      setField('custom');
      setCustom(frame.field.slice(7));
    } else if (skill) {
      setField('skills');
      setListDetail('skill');
      setEntryNumber(Number(skill[1]));
    } else if (listGroup) {
      setField(listGroup);
      setListDetail(frame.field);
    } else if (indexed) {
      setField(indexed[1] + indexed[3]);
      setEntryNumber(Number(indexed[2]) || 1);
    } else {
      setField(frame.field);
    }
  };

  const removeBinding = (name: string) => {
    if (!target || !slides) return;
    const row = slides[slide][target.paragraph];
    const matches = Array.from(row.join('').matchAll(/\{\{([^}]+)}}/g))
      .filter((match) => match[1].trim() === name);
    let start = 0;
    const nextRow = row.map((run) => {
      const end = start + run.length;
      let text = run;
      for (const match of [...matches].reverse()) {
        const position = match.index ?? 0;
        const from = Math.max(start, position);
        const to = Math.min(end, position + match[0].length);
        if (from < to) text = text.slice(0, from - start) + text.slice(to - start);
      }
      start = end;
      return text;
    });
    setDraft(slides.map((page, index) => index === slide
      ? page.map((runs, paragraph) => paragraph === target.paragraph ? nextRow : runs)
      : page));
    setSelection({ start: 0, end: 0 });
  };

  const addFrame = (x: number, y: number) => {
    const page = preview.data;
    if (!page || !validField) return;
    const frame = {
      id: crypto.randomUUID(), slide, field: fieldKey,
      ...constrainFrame({ x, y, width: Math.max(80 / page.width, .34), height: 26 / page.height }),
    };
    updateFrame(frame);
    selectFrame(frame);
    setPlacingFrame(false);
  };
  const insertField = (mode: 'inline' | 'below') => {
    if (selectedParagraph === undefined || selectedParagraph < 0 || !validField || insert.isPending) return;
    insert.mutate({ slide, paragraph: selectedParagraph, field: fieldKey, mode });
  };
  const mergeRows = () => {
    if (selectedParagraph === undefined || selectedParagraph < 0) return;
    if (mergeAnchor?.slide !== slide) {
      setMergeAnchor({ slide, paragraph: selectedParagraph });
      return;
    }
    if (selectedParagraph === mergeAnchor.paragraph) return;
    insert.mutate({ slide, paragraph: mergeAnchor.paragraph, sourceParagraph: selectedParagraph, mode: 'merge' });
  };

  const applyField = () => {
    if (selectedFrame && validField) {
      updateFrame({ ...selectedFrame, field: fieldKey });
      return;
    }
    if (!target || !slides || !validField) return;
    const value = slides[slide][target.paragraph][target.run];
    const { start, end } = selection;
    const token = `{{${fieldKey}}}`;
    if (scope === 'line') {
      setDraft(slides.map((page, index) => index === slide ? page.map((row, paragraph) =>
        paragraph === target.paragraph ? row.map((_, run) => run === 0 ? token : '') : row
      ) : page));
      setTarget({ paragraph: target.paragraph, run: 0 });
    } else {
      changeText(target.paragraph, target.run, start !== end ? value.slice(0, start) + token + value.slice(end) : token);
    }
    setSelection({ start: 0, end: 0 });
  };

  const saveListColumns = (next: string) => {
    if (selectedFrame) {
      updateFrame({ ...selectedFrame, field: next });
    } else if (target && slides && textBinding) {
      const { run, from, to } = textBinding;
      const text = slides[slide][target.paragraph][run];
      changeText(target.paragraph, run, text.slice(0, from) + `{{${next}}}` + text.slice(to));
    }
  };

  return (
    <Modal title={title} eyebrow={vi ? 'Chỉnh mẫu PowerPoint' : 'Edit PowerPoint'} width="max-w-6xl" onClose={close}
      footer={<>
        <button type="button" className={outlineButton} disabled={!slides || save.isPending || insert.isPending} onClick={() => save.mutate(true)}>
          {vi ? 'Tải PPTX' : 'Download PPTX'}
        </button>
        <button type="button" className={primaryButton} disabled={!slides || save.isPending || insert.isPending} onClick={() => save.mutate(false)}>
          {save.isPending ? (vi ? 'Đang lưu…' : 'Saving…') : (vi ? 'Lưu bản PowerPoint' : 'Save PowerPoint')}
        </button>
      </>}>
      {source.isPending && <p role="status">{vi ? 'Đang đọc các slide…' : 'Reading slides…'}</p>}
      {(source.isError || save.isError) && <p role="alert" className="text-sm text-danger">
        {vi ? 'Không thể mở hoặc lưu tệp PowerPoint này.' : 'This PowerPoint file could not be opened or saved.'}
      </p>}
      {slides && <fieldset disabled={insert.isPending} className="min-w-0">
        <div className="mb-4 flex flex-wrap items-center gap-3">
          <label className="flex items-center gap-2 text-sm">
            Slide
            <select className="rounded-md border border-border bg-white p-2" value={slide} onChange={(event) => {
              setSlide(Number(event.target.value));
              setTarget(undefined);
              setSelectedFrameId(undefined);
              setSearch('');
              setPlacingFrame(false);
              setMergeAnchor(undefined);
            }}>
              {slides.map((_, index) => <option key={index} value={index}>{index + 1}</option>)}
            </select>
          </label>
          <p className="text-sm text-slate-600">{vi ? 'Chọn khung trên slide để sửa nội dung.' : 'Select a frame on the slide to edit its text.'}</p>
          {template && <button type="button" className={outlineButton} aria-expanded={showFormPreview}
            onClick={() => setShowFormPreview(!showFormPreview)}>
            {showFormPreview ? (vi ? 'Đóng bản xem trước biểu mẫu' : 'Close form preview')
              : (vi ? 'Xem form của ứng viên' : 'Preview candidate form')}
          </button>}
        </div>
        {template && showFormPreview && <section className="mb-5 rounded-xl border border-border bg-white p-4">
          <h3 className="mb-3 text-sm font-medium">{vi ? 'Các ô ứng viên sẽ thấy' : 'Fields shown to candidates'}</h3>
          {formFields.length ? <fieldset disabled>
            <PowerPointFieldsForm fields={formFields} cv={{}} templateId="" vi={vi} lockIdentity={false} update={() => undefined} />
          </fieldset> : <p className="text-sm text-slate-600">{vi ? 'Chưa gắn trường nào trên slide.' : 'No fields have been assigned.'}</p>}
        </section>}
        {template && <PowerPointBindingReview slides={slides} slide={slide} vi={vi} disabled={save.isPending}
          onLocate={(item) => {
            setSlide(item.slide);
            setTarget({ paragraph: item.paragraph, run: 0 });
            setSelectedFrameId(undefined);
            setSearch('');
            setSelection({ start: 0, end: 0 });
          }}
          onApply={(item) => {
            const row = slides[item.slide]?.[item.paragraph];
            const next = row && replaceBindingFragment(row, item.fragment, item.field);
            if (!next) return false;
            setDraft(slides.map((page, index) => index === item.slide
              ? page.map((runs, paragraph) => paragraph === item.paragraph ? next : runs) : page));
            setSlide(item.slide);
            setTarget({ paragraph: item.paragraph, run: 0 });
            setSelectedFrameId(undefined);
            setSearch('');
            setSelection({ start: 0, end: 0 });
            return true;
          }} />}
        <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_19rem]">
          <div className="flex min-h-48 items-start justify-center rounded-xl border border-border bg-slate-100 p-3">
            {preview.isPending && <p role="status" className="p-5 text-sm">{vi ? 'Đang dựng hình slide…' : 'Rendering slide…'}</p>}
            {preview.isError && <p role="alert" className="p-5 text-sm text-danger">
              {vi ? 'Không dựng được hình. Bạn vẫn có thể chọn đoạn văn bản từ danh sách bên cạnh.' : 'Preview unavailable. Select a text paragraph from the list.'}
            </p>}
            {preview.data && (
              <div className="relative isolate overflow-hidden bg-white shadow-sm" style={{
                width: `min(100%, ${62 * preview.data.width / preview.data.height}vh)`,
                aspectRatio: `${preview.data.width} / ${preview.data.height}`,
              }}>
                <img src={preview.data.image} alt={`Slide ${slide + 1}`} className="block h-full w-full" />
                {preview.data.regions.filter((region) => !storedFrames.some((frame) => frame.paragraph === region.paragraph)).map((region) => {
                  const text = slides[slide][region.paragraph]?.join('') ?? '';
                  const active = target?.paragraph === region.paragraph;
                  const changed = text !== source.data?.[slide][region.paragraph]?.join('');
                  const label = text.replace(/\{\{([^}]+)}}/g, (_, name: string) => labelForField(name.trim()));
                  return <button key={region.paragraph} type="button" title={text} aria-label={text || `Text ${region.paragraph + 1}`}
                    aria-pressed={active} onClick={() => {
                      setTarget({ paragraph: region.paragraph, run: 0 });
                      setSelectedFrameId(undefined);
                      setSelection({ start: 0, end: 0 });
                    }}
                    className={`absolute min-h-1 overflow-hidden rounded-sm border text-left text-[10px] focus-visible:outline focus-visible:outline-brand ${mergeAnchor?.slide === slide && mergeAnchor.paragraph === region.paragraph
                      ? 'outline outline-brand' : ''} ${active
                      ? 'z-10 border-brand ring-1 ring-brand' : 'border-brand/25 hover:border-brand'} ${changed ? 'bg-brand-50 text-brand' : 'bg-transparent'}`}
                    style={{ left: `${region.x * 100}%`, top: `${region.y * 100}%`, width: `${region.width * 100}%`, height: `${region.height * 100}%` }}>
                    {changed && <span className="block truncate px-0.5 leading-none">{label}</span>}
                  </button>;
                })}
                {slideFrames.map((frame) => <PowerPointFrameHandle key={frame.id} bounds={frame} vi={vi}
                  label={labelForField(frame.field)} selected={frame.id === selectedFrameId} disabled={save.isPending || insert.isPending}
                  onSelect={() => selectFrame(frame)} onChange={(bounds) => updateFrame({ ...frame, ...bounds })} />)}
                {placingFrame && <button type="button" className="absolute inset-0 z-40 cursor-crosshair bg-brand/5 ring-2 ring-inset ring-brand"
                  aria-label={vi ? 'Chọn vị trí đặt khung' : 'Choose frame position'} onClick={(event) => {
                    const bounds = event.currentTarget.getBoundingClientRect();
                    addFrame(event.detail === 0 ? .5 : (event.clientX - bounds.left) / bounds.width,
                      event.detail === 0 ? .5 : (event.clientY - bounds.top) / bounds.height);
                  }} />}
              </div>
            )}
          </div>
          <aside className="grid gap-4">
            {template && <section className="grid gap-3 rounded-xl border border-border bg-white p-4">
              <h3 className="text-sm font-medium">{vi ? 'Trường dữ liệu CV' : 'CV data fields'}</h3>
              {configuredList && listColumns(configuredList) ? (
                <ListColumnsEditor key={`${slide}:${selectedFrame?.id ?? target?.paragraph}:${textBinding?.from}:${configuredList}`}
                  field={configuredList} vi={vi} disabled={save.isPending || insert.isPending} apply={saveListColumns} />
              ) : <>
              <select aria-label={vi ? 'Trường CV' : 'CV field'} className="w-full rounded-md border border-border p-2 text-sm" value={field} onChange={(event) => {
                setField(event.target.value);
                setListDetail('');
                setEntryNumber(1);
              }}>
                {templateFields.map(([vietnamese, english, entries]) => <optgroup key={english} label={vi ? vietnamese : english}>
                  {entries.map(([name, viLabel, enLabel]) => <option key={name} value={name}>{vi ? viLabel : enLabel}</option>)}
                </optgroup>)}
                <option value="custom">{vi ? 'Trường tự đặt tên' : 'Custom field'}</option>
              </select>
              <ListFieldSelect group={field} value={listDetail} vi={vi} className="w-full rounded-md border border-border p-2 text-sm"
                onChange={(value) => { setListDetail(value); setEntryNumber(1); }} />
              {(indexedField || selectedField === 'skill') && <label className="grid gap-1 text-xs font-medium text-slate-600">
                {selectedField === 'skill' ? (vi ? 'Dòng kỹ năng' : 'Skill line') : (vi ? 'Mục số' : 'Entry number')}
                <select value={entryNumber} onChange={(event) => {
                  setEntryNumber(Number(event.target.value));
                }} className="rounded-md border border-border bg-white p-2 text-sm font-normal text-ink">
                  {Array.from({ length: selectedField === 'skill' ? 20 : 10 }, (_, index) => <option key={index} value={index + 1}>{index + 1}</option>)}
                </select>
                <span className="font-normal">{vi ? 'Theo thứ tự các mục trong CV.' : 'Uses the order of entries in the CV.'}</span>
              </label>}
              {fieldHint && <p className="rounded-md bg-slate-50 px-3 py-2 text-xs leading-5 text-slate-600">{fieldHint}</p>}
              {selectedField === 'custom' && <>
                <input aria-label={vi ? 'Tên trường' : 'Field name'} value={custom} maxLength={60}
                  placeholder={vi ? 'Ví dụ: Mã chứng chỉ' : 'Example: Certificate ID'}
                  className="rounded-md border border-border p-2 text-sm" onChange={(event) => {
                    setCustom(event.target.value);
                  }} />
                <p className="text-xs text-slate-600">{vi ? 'Ứng viên điền trường này trong form tạo CV.' : 'Candidates fill this field in the CV form.'}</p>
              </>}
              {!selectedFrame && <><label className="grid gap-1 text-xs font-medium text-slate-600">{vi ? 'Phạm vi thay thế' : 'Replace'}
                <select value={scope} onChange={(event) => setScope(event.target.value === 'line' ? 'line' : 'part')}
                  className="rounded-md border border-border bg-white p-2 text-sm font-normal text-ink">
                  <option value="part">{vi ? 'Phần chữ đang chọn' : 'Selected text segment'}</option>
                  <option value="line">{vi ? 'Toàn bộ đoạn trong khung' : 'Entire paragraph in frame'}</option>
                </select>
              </label>
              <p className="text-xs leading-5 text-slate-600">{scope === 'line'
                ? (vi ? 'Thay toàn bộ chữ của đoạn đang chọn bằng trường này.' : 'Replace all text in the selected paragraph with this field.')
                : (vi ? 'Bôi đen chữ trong ô bên dưới để chỉ thay phần cần gắn.' : 'Highlight text below to replace only that portion.')}</p></>}
              <button type="button" disabled={(!target && !selectedFrame) || !validField || save.isPending} className={outlineButton} onClick={applyField}>
                {selectedFrame ? (vi ? 'Đổi trường của khung này' : 'Change this frame’s field') : (vi ? 'Gắn vào khung đã chọn' : 'Bind to selected frame')}
              </button>
              <div className="grid gap-2 border-t border-border pt-3">
                <p className="text-xs font-medium">{vi ? 'Thêm trường' : 'Insert field'}</p>
                <div className="grid grid-cols-2 gap-2">
                  <button type="button" disabled={selectedParagraph === undefined || !validField || save.isPending || insert.isPending}
                    className={outlineButton} onClick={() => insertField('inline')}>{vi ? 'Cùng hàng' : 'Same line'}</button>
                  <button type="button" disabled={selectedParagraph === undefined || !validField || save.isPending || insert.isPending}
                    className={outlineButton} onClick={() => insertField('below')}>{vi ? 'Dòng bên dưới' : 'New line below'}</button>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button type="button" className={outlineButton} disabled={selectedParagraph === undefined
                    || insert.isPending || save.isPending || (mergeAnchor?.slide === slide && mergeAnchor.paragraph === selectedParagraph)}
                    onClick={mergeRows}>
                    {mergeAnchor?.slide === slide ? (vi ? 'Nối hai dòng' : 'Join both lines') : (vi ? 'Chọn dòng để nối' : 'Start joining lines')}
                  </button>
                  {mergeAnchor?.slide === slide && <button type="button" className="text-xs underline"
                    onClick={() => setMergeAnchor(undefined)}>{vi ? 'Hủy nối' : 'Cancel join'}</button>}
                </div>
                {mergeAnchor?.slide === slide && <p className="text-xs text-slate-600">
                  {vi ? 'Chọn dòng thứ hai. Nội dung sẽ nối vào dòng đã chọn trước.' : 'Select the second line. Its text will be joined to the first selection.'}
                </p>}
                <button type="button" disabled={!preview.data || !validField || save.isPending || insert.isPending || newFrames.length >= 100}
                  aria-pressed={placingFrame} className={placingFrame ? outlineButton : primaryButton} onClick={() => setPlacingFrame(!placingFrame)}>
                  {placingFrame ? (vi ? 'Hủy đặt khung' : 'Cancel placement') : (vi ? 'Đặt khung tự do' : 'Place a free frame')}
                </button>
                <p className="text-xs text-slate-600">
                  {placingFrame ? (vi ? 'Bấm vào vị trí muốn đặt khung.' : 'Click the position for the frame.')
                    : selectedParagraph === undefined ? (vi ? 'Chọn một dòng trên slide để chèn.' : 'Select a line on the slide to insert a field.') : null}
                </p>
                {insert.isPending && <p role="status" className="text-xs text-slate-600">{vi ? 'Đang cập nhật bố cục…' : 'Updating layout…'}</p>}
                {insert.isError && <p role="alert" className="text-xs text-danger">
                  {insert.variables?.mode === 'merge'
                    ? (vi ? 'Không nối được hai dòng đã chọn.' : 'Could not join these two lines.')
                    : insert.variables?.mode === 'below'
                    ? (vi ? 'Không chèn được dòng tại vị trí này. Thử chọn khung khác hoặc dùng Cùng hàng.' : 'Could not insert a row here. Choose a different frame or use Same line.')
                    : (vi ? 'Không chèn được vào dòng đã chọn.' : 'Could not insert into the selected line.')}
                </p>}
              </div></>}
              {!hasFullName && <p className="text-xs text-slate-600">{vi ? 'Mẫu CV cần có trường Họ và tên.' : 'The template needs a Full name field.'}</p>}
              {!!slideFrames.length && <div className="grid max-h-36 gap-1 overflow-y-auto border-t border-border pt-2">
                {slideFrames.map((frame) => (
                  <button key={frame.id} type="button" aria-pressed={frame.id === selectedFrameId}
                    className={`rounded px-2 py-1 text-left text-xs ${frame.id === selectedFrameId ? 'bg-brand-50 text-brand' : 'hover:bg-slate-50'}`}
                    onClick={() => selectFrame(frame)}>{labelForField(frame.field)}</button>
                ))}
              </div>}
              {selectedFrame && (
                <div className="grid gap-2 border-t border-border pt-3 text-xs">
                  <p className="font-medium">{labelForField(selectedFrame.field)}</p>
                  <p className="text-slate-600">{vi ? 'Kéo khung để di chuyển. Kéo góc dưới bên phải để đổi kích thước.' : 'Drag to move. Drag the bottom-right corner to resize.'}</p>
                  {selectedFrame.field && <button type="button" disabled={save.isPending} className="justify-self-start underline"
                    onClick={() => updateFrame({ ...selectedFrame, field: '' })}>
                    {vi ? 'Bỏ gắn trường' : 'Unbind field'}
                  </button>}
                  {selectedFrame.shapeId === undefined && <button type="button" className="justify-self-start underline" onClick={() => {
                    setFrameChanges((items) => items.filter((item) => item.id !== selectedFrame.id));
                    setSelectedFrameId(undefined);
                  }}>{vi ? 'Xóa khung mới' : 'Remove new frame'}</button>}
                </div>
              )}
            </section>}
            <section className="grid gap-3 rounded-xl border border-border bg-white p-4">
              <label className="grid gap-2 text-sm font-medium">{vi ? 'Tìm chữ trên slide' : 'Find slide text'}
                <input type="search" value={search} onChange={(event) => setSearch(event.target.value)}
                  className="w-full rounded-md border border-border p-2 font-normal"
                  placeholder={vi ? 'Nhập một từ trong đoạn' : 'Enter a word from the paragraph'} />
              </label>
              <label className="grid gap-2 text-sm font-medium">{vi ? 'Nội dung khung' : 'Frame text'}
                <select className="w-full truncate rounded-md border border-border p-2 font-normal" value={target?.paragraph ?? ''}
                  onChange={(event) => {
                    setTarget(event.target.value === '' ? undefined : { paragraph: Number(event.target.value), run: 0 });
                    setSelectedFrameId(undefined);
                    setSelection({ start: 0, end: 0 });
                  }}>
                  <option value="">{vi ? 'Chọn đoạn trên slide' : 'Select a paragraph'}</option>
                  {slides[slide].map((row, index) => {
                    const text = row.join('').trim();
                    const match = text.toLocaleLowerCase().indexOf(search.trim().toLocaleLowerCase());
                    if (storedFrames.some((frame) => frame.paragraph === index) || (match < 0 && target?.paragraph !== index)) return null;
                    const start = Math.max(0, match - 24);
                    return <option key={index} value={index}>{(start > 0 ? '…' : '') + (text.slice(start, start + 72) || `#${index + 1}`)}</option>;
                  })}
                </select>
              </label>
              {search.trim() && !slides[slide].some((row, index) => !storedFrames.some((frame) => frame.paragraph === index)
                && row.join('').toLocaleLowerCase().includes(search.trim().toLocaleLowerCase())) &&
                <p className="text-xs text-slate-600">{vi ? 'Không tìm thấy trong các khung chữ. Chữ nhìn thấy có thể nằm trong ảnh nền của slide.' : 'No text frame matches. Visible text may be part of the slide artwork.'}</p>}
              {template && target && [...new Set(boundFields(slides[slide][target.paragraph].join('')))].map((name) => (
                <button key={name} type="button" disabled={save.isPending} className="justify-self-start text-left text-xs text-brand underline"
                  onClick={() => removeBinding(name)}>
                  {vi ? `Bỏ gắn ${labelForField(name)}` : `Unbind ${labelForField(name)}`}
                </button>
              ))}
              {target && slides[slide][target.paragraph].map((value, run) => {
                const sourceText = source.data?.[slide][target.paragraph][run] ?? '';
                const customLabel = !template ? /^\{\{custom:([^}]+)}}$/.exec(sourceText.trim())?.[1] : undefined;
                const names = boundFields(value).map(labelForField);
                const segmentLabel = vi ? `Phần chữ ${run + 1}` : `Text segment ${run + 1}`;
                return <label key={`${target.paragraph}-${run}`} className="grid gap-1 text-sm">
                  <span className="text-xs text-slate-600">{customLabel || (names.length > 0 ? names.join(' · ') : segmentLabel)}</span>
                  <textarea rows={Math.min(5, Math.max(2, value.split('\n').length))}
                    aria-label={customLabel ?? (names.length > 0 ? names.join(' · ') : segmentLabel)}
                    className={`w-full resize-y rounded border bg-white px-3 py-2 text-sm ${target.run === run ? 'border-brand' : 'border-border'}`}
                    value={customLabel && value === sourceText ? '' : value}
                    placeholder={customLabel}
                    onFocus={(event) => {
                      setTarget({ paragraph: target.paragraph, run });
                      setSelection({ start: event.currentTarget.selectionStart, end: event.currentTarget.selectionEnd });
                    }}
                    onSelect={(event) => {
                      setSelection({ start: event.currentTarget.selectionStart, end: event.currentTarget.selectionEnd });
                    }}
                    onChange={(event) => changeText(target.paragraph, run, event.target.value)} />
                </label>;
              })}
            </section>
          </aside>
        </div>
      </fieldset>}
    </Modal>
  );
}

export default function EditableCvDocument(props: Props) {
  if (isPowerPoint(props.word)) return <PowerPointEditor {...props} />;
  return <Suspense fallback={<p role="status">Word…</p>}><WordDocumentEditor {...props} /></Suspense>;
}
