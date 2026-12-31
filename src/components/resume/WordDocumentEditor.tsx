import { dialogs } from '../../app/notifications';
import { useRef, useState } from 'react';
import { SuperDocEditor, type SuperDocRef } from '@superdoc-dev/react';
import '@superdoc-dev/react/style.css';
import './wordDocumentEditor.css';
import { Modal, outlineButton, primaryButton } from '../admin/AdminKit';
import { useTranslation } from '../../i18n';
import { downloadWord } from '../../services/resumeWordService';
import type { PowerPointBindingSuggestion, PowerPointText } from '../../services/resumeWordService';
import { PowerPointBindingReview } from './PowerPointBindingReview';
import { indexedFieldPattern, listColumns, powerPointFieldLabel, templateFields } from './powerPointFields';
import { ListFieldSelect } from './ListFieldSelect';
import { ListColumnsEditor } from './ListColumnsEditor';
import { wordContactIcon } from './wordContactIcons';
import {
  pairedWordDate, structuredWordBindings, wordBindingRange, wordColumnGap, wordContactBindings,
  wordFieldAtSelection, wordFieldFromToken, wordFieldToken, wordTextSpans,
} from './wordBindings';

interface Props {
  word: Blob;
  title: string;
  onSave: (word: Blob) => Promise<void> | void;
  onClose: () => void;
  template?: boolean;
}

const telemetry = { enabled: false };
const zoom = { mode: 'fit-width', fitWidth: { max: 100, padding: 24 } } as const;
const selectClass = 'w-full min-w-0 rounded-md border border-border bg-white px-3 py-2 text-sm';

export default function WordDocumentEditor({ word, title, onSave, onClose, template }: Props) {
  const { isVietnamese: vi } = useTranslation();
  const editor = useRef<SuperDocRef>(null);
  const [ready, setReady] = useState(false);
  // SuperDoc báo lỗi xuất DOCX qua onException rồi trả lại file gốc, nên phải tự bắt để không báo "đã lưu" sai.
  const exportFailed = useRef(false);
  const exporting = useRef(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [changed, setChanged] = useState(false);
  const [reviewOpen, setReviewOpen] = useState(false);
  const [field, setField] = useState('fullName');
  const [listDetail, setListDetail] = useState('');
  const [entry, setEntry] = useState(1);
  const [item, setItem] = useState(1);
  const [custom, setCustom] = useState('');
  const [selectedBinding, setSelectedBinding] = useState<ReturnType<typeof wordFieldAtSelection>>();
  const analyzedParagraphs = useRef<string[]>([]);
  const tr = (viet: string, en: string) => vi ? viet : en;
  const configuredList = listColumns(selectedBinding?.field) ? selectedBinding : undefined;
  const selectedField = listDetail || field;
  const indexed = indexedFieldPattern.exec(selectedField);
  const fieldKey = selectedField === 'custom' ? `custom:${custom.trim()}`
    : selectedField === 'skill' ? `skill${item}`
      : indexed ? `${indexed[1]}${entry}${indexed[3]}${field === 'experienceHighlight' ? item : ''}` : selectedField;
  const fieldToken = wordFieldToken(fieldKey);

  const presentation = () => {
    const instance = editor.current?.getInstance();
    const documentId = instance?.state.documents[0]?.id;
    return documentId ? instance?.getPresentationEditorForDocument(documentId) : undefined;
  };
  const activeDocument = () => presentation()?.editor ?? editor.current?.getInstance()?.activeEditor;
  type WordEditor = NonNullable<ReturnType<typeof activeDocument>>;
  const readParagraph = (node: WordEditor['state']['doc'], position: number) => {
    let text = '';
    const positions: number[] = [];
    node.descendants((child, offset) => {
      if (!child.isText && !child.isAtom) return;
      const value = child.isText ? child.text ?? '' : child.type.name === 'tab' ? '\t' : '\uFFFC';
      text += value;
      for (let i = 0; i < value.length; i++) positions.push(position + 1 + offset + i);
      return false;
    });
    return { position, positions, text };
  };

  const documentParagraphs = (active: WordEditor) => {
    const paragraphs: { position: number; positions: number[]; text: string }[] = [];
    active.state.doc.descendants((node, position) => {
      if (!node.isTextblock) return;
      paragraphs.push(readParagraph(node, position));
      return false;
    });
    return paragraphs;
  };

  const paragraphAt = (active: WordEditor, position: number) => {
    const location = active.state.doc.resolve(position);
    for (let depth = location.depth; depth > 0; depth--) {
      const node = location.node(depth);
      if (node.isTextblock) return readParagraph(node, location.before(depth));
    }
  };

  const syncContactIcon = (
    active: WordEditor, transaction: WordEditor['state']['tr'], from: number,
    icon: NonNullable<ReturnType<typeof wordContactIcon>>,
  ) => {
    const image = active.state.schema.nodes.image;
    const paragraph = paragraphAt(active, from);
    if (!image || !paragraph) return;
    const index = paragraph.positions.findIndex((position) => position >= from);
    const before = index < 0 ? paragraph.text : paragraph.text.slice(0, index);
    const marker = /\uFFFC *$/u.exec(before);
    const imagePosition = marker ? paragraph.positions[marker.index] : undefined;
    const previous = imagePosition === undefined ? undefined : active.state.doc.nodeAt(imagePosition);
    const size = previous?.attrs.size;
    const replace = previous?.type === image && !previous.attrs.isAnchor
      && size?.width > 0 && size.width <= 32 && size.height > 0 && size.height <= 32;
    if (replace && previous.attrs.src === icon.src) return;
    const iconNode = image.create({
      ...icon,
      sdImageId: crypto.randomUUID(),
      size: replace ? size : { width: 16, height: 16 },
    });
    if (replace && imagePosition !== undefined) {
      const start = transaction.mapping.map(imagePosition, 1);
      transaction.replaceWith(start, start + previous.nodeSize, iconNode);
    } else {
      const start = transaction.mapping.map(from, -1);
      transaction.insert(start, [iconNode, active.state.schema.text(' ')]);
    }
  };

  const insertField = async () => {
    const active = activeDocument();
    if (!active || !fieldToken) return;
    const icon = wordContactIcon(fieldKey);
    const { from, to } = active.state.selection;
    const paragraph = paragraphAt(active, from);
    if (!paragraph) return;
    // Con trỏ nằm trên một mã có sẵn thì thay mã đó, không chèn thêm mã thứ hai cạnh nó (lỗi tên hiện 2 lần).
    const selected = wordFieldAtSelection(paragraph.text, paragraph.positions, from, to);
    const start = selected?.from ?? from;
    const end = selected?.to ?? to;
    const replacing = selected?.field === wordFieldFromToken(fieldToken);
    const existing = Array.from(active.state.doc.textContent.matchAll(/\{\{[^{}]+\}\}/gu))
      .filter((match) => wordFieldFromToken(match[0]) === wordFieldFromToken(fieldToken)).length;
    if (!replacing && existing > 0 && !await dialogs.confirm(tr(
      `Mẫu đã có trường "${powerPointFieldLabel(fieldKey, true)}". Chèn thêm thì CV sẽ hiện nội dung này ${existing + 1} lần. Vẫn chèn?`,
      `The template already has "${powerPointFieldLabel(fieldKey, false)}". Inserting it again shows this content ${existing + 1} times. Insert anyway?`,
    ))) return;
    // insertText giữ định dạng của chữ tại vị trí chèn (cỡ chữ, màu của dòng tiêu đề…).
    const transaction = active.state.tr.insertText(fieldToken, start, end);
    if (icon) syncContactIcon(active, transaction, start, icon);
    active.dispatch(transaction);
    setChanged(true);
  };

  const saveListColumns = (next: string) => {
    const active = activeDocument();
    const token = wordFieldToken(next);
    if (!active || !token || !configuredList) return;
    const { from, to } = configuredList;
    if (active.state.doc.textBetween(from, to) !== configuredList.token) return;
    active.dispatch(active.state.tr.insertText(token, from, to));
    setChanged(true);
  };

  const inspectSelection = (position?: number) => {
    const active = activeDocument();
    if (!template || !active) return;
    const { doc, selection } = active.state;
    const from = position ?? selection.from;
    const to = position ?? selection.to;
    if (from < 0 || to > doc.content.size) return;
    const $from = doc.resolve(from);
    let binding: ReturnType<typeof wordFieldAtSelection>;
    for (let depth = $from.depth; depth > 0; depth--) {
      const node = $from.node(depth);
      if (!node.isTextblock) continue;
      const paragraph = readParagraph(node, $from.before(depth));
      binding = wordFieldAtSelection(paragraph.text, paragraph.positions, from, to);
      break;
    }
    setSelectedBinding((previous) => previous?.from === binding?.from && previous?.token === binding?.token ? previous : binding);
  };

  const bindingRows = (): PowerPointText => {
    const active = activeDocument();
    if (!active) throw new Error(tr('Chưa đọc được nội dung Word. Hãy mở lại mẫu.', 'Could not read the Word document. Reopen the template.'));
    analyzedParagraphs.current = documentParagraphs(active).map(({ text }) => text);
    return [analyzedParagraphs.current.map((text) => [text])];
  };

  const currentParagraphs = (active: NonNullable<ReturnType<typeof activeDocument>>) => {
    const paragraphs = documentParagraphs(active);
    if (paragraphs.length === analyzedParagraphs.current.length
      && paragraphs.every(({ text }, index) => text === analyzedParagraphs.current[index])) return paragraphs;
  };

  const resolveBinding = (paragraphs: ReturnType<typeof documentParagraphs>, item: PowerPointBindingSuggestion) => {
    if (item.slide !== 0) return;
    const paragraph = paragraphs[item.paragraph];
    const range = paragraph && wordBindingRange(paragraph.text, item);
    const token = wordFieldToken(item.field);
    if (!range || !token) return;
    const spans = wordTextSpans(paragraph.positions, range.from, range.to);
    return { from: spans[0].from, to: spans.at(-1)!.to, spans, token };
  };

  const applyBindings = (items: PowerPointBindingSuggestion[]) => {
    const active = activeDocument();
    const paragraphs = active && currentParagraphs(active);
    if (!active || !paragraphs) return [];
    const edits = items.flatMap((item, index) => {
      const binding = resolveBinding(paragraphs, item);
      return binding ? [{ ...binding, index }] : [];
    }).sort((left, right) => right.from - left.from || right.to - left.to);
    const transaction = active.state.tr;
    const applied: number[] = [];
    const tabRows = new Set<number>();
    let nextStart = Infinity;
    for (const edit of edits) {
      if (edit.to > nextStart) continue;
      const marks = active.state.doc.resolve(edit.from).nodeAfter?.marks;
      for (const span of edit.spans.slice(1).reverse()) transaction.delete(span.from, span.to);
      transaction.replaceWith(edit.spans[0].from, edit.spans[0].to, active.state.schema.text(edit.token, marks));
      const icon = wordContactIcon(items[edit.index].field);
      if (icon) syncContactIcon(active, transaction, edit.from, icon);
      applied.push(edit.index);
      if (/^experience\d+(?:Role|Company|Location|StartDate|EndDate)$/.test(items[edit.index].field)) {
        tabRows.add(items[edit.index].paragraph);
      }
      nextStart = edit.from;
    }
    for (const index of tabRows) {
      const paragraph = paragraphs[index];
      const gap = wordColumnGap(paragraph.text);
      const node = active.state.doc.nodeAt(paragraph.position);
      const tab = active.state.schema.nodes.tab;
      if (!gap || !node || !tab || node.attrs.paragraphProperties?.tabStops?.length) continue;
      const location = active.state.doc.resolve(paragraph.position);
      let depth = location.depth;
      while (depth > 0 && location.node(depth).type.spec.tableRole !== 'cell') depth--;
      const attrs = location.node(depth).attrs;
      if (!Array.isArray(attrs.colwidth) || attrs.colwidth.some((width) => !Number.isFinite(width) || width <= 0)) continue;
      const width = attrs.colwidth.reduce((total, value) => total + value, 0)
        - (attrs.cellMargins?.left ?? 0) - (attrs.cellMargins?.right ?? 0);
      if (width < 100) continue;
      const spans = wordTextSpans(paragraph.positions, gap.from, gap.to).map(({ from, to }) => ({
        from: transaction.mapping.map(from, -1), to: transaction.mapping.map(to, -1),
      }));
      if (spans.some(({ from, to }) => !/^ +$/.test(transaction.doc.textBetween(from, to)))) continue;
      for (const span of spans.slice(1).reverse()) transaction.delete(span.from, span.to);
      transaction.replaceWith(spans[0].from, spans[0].to, tab.create());
      transaction.setNodeMarkup(transaction.mapping.map(paragraph.position), undefined, {
        ...node.attrs,
        paragraphProperties: {
          ...node.attrs.paragraphProperties,
          tabStops: [{ tab: { tabType: 'right', pos: Math.round((width - 1) * 15) } }],
        },
      });
    }
    if (applied.length) {
      active.dispatch(transaction);
      analyzedParagraphs.current = documentParagraphs(active).map(({ text }) => text);
      setChanged(true);
    }
    return applied;
  };

  const locateBinding = (item: PowerPointBindingSuggestion) => {
    const active = activeDocument();
    const paragraphs = active && currentParagraphs(active);
    const binding = paragraphs && resolveBinding(paragraphs, item);
    if (!active || !binding) return;
    active.commands.setTextSelection({ from: binding.from, to: binding.to });
    active.commands.focus();
  };

  const reviewBindings = (items: PowerPointBindingSuggestion[]) => [
    ...analyzedParagraphs.current.flatMap(wordContactBindings),
    ...structuredWordBindings(analyzedParagraphs.current),
    ...items,
    ...items.flatMap((item) => pairedWordDate(analyzedParagraphs.current[item.paragraph] ?? '', item)),
  ].flatMap((item) => {
    const text = analyzedParagraphs.current[item.paragraph];
    const range = text && wordBindingRange(text, item);
    return range ? [{ ...item, fragment: text.slice(range.from, range.to) }] : [];
  }).filter((item, index, items) => items.findIndex((other) => other.paragraph === item.paragraph
    && other.fragment === item.fragment) === index);

  const close = async () => {
    if (!busy && (!changed || await dialogs.confirm(tr('Đóng và bỏ các sửa đổi Word chưa lưu?', 'Close and discard unsaved Word changes?')))) {
      onClose();
    }
  };

  // BE từ chối lưu mẫu Word không có trường tên (fullName, hoặc họ + tên, hoặc 2 dòng tên), nên chặn ngay ở đây
  // bằng tiếng Việt thay vì để trang báo "đã sẵn sàng" rồi BE trả lỗi tiếng Anh khi bấm lưu mẫu.
  const documentFields = () => {
    const text = activeDocument()?.state.doc.textContent ?? '';
    return Array.from(text.matchAll(/\{\{[^{}]+\}\}/gu), (match) => wordFieldFromToken(match[0]) ?? '');
  };
  const missingNameField = () => {
    const fields = new Set(documentFields());
    return !['fullName', 'familyName', 'givenName'].some((name) => fields.has(name))
      && !(fields.has('nameLine1') && fields.has('nameLine2'));
  };
  // Phần chính của CV chưa gắn trường thì CV ứng viên sẽ giữ nguyên chữ mẫu của file ở phần đó.
  const missingMainFields = () => {
    const fields = documentFields();
    const has = (pattern: RegExp) => fields.some((field) => pattern.test(field));
    return [
      !has(/^email$/) && tr('Email', 'Email'),
      !has(/^phone$/) && tr('Số điện thoại', 'Phone'),
      !has(/^professionalSummary$/) && tr('Giới thiệu bản thân', 'Summary'),
      !has(/^experience/) && tr('Kinh nghiệm', 'Experience'),
      !has(/^education/) && tr('Học vấn', 'Education'),
      !has(/^skill/) && tr('Kỹ năng', 'Skills'),
    ].filter((label): label is string => Boolean(label));
  };

  const exportWord = async (download: boolean) => {
    const instance = editor.current?.getInstance();
    if (!instance || busy) return;
    setError('');
    if (template && !download && missingNameField()) {
      setError(tr('Mẫu chưa có trường Họ và tên. Đặt con trỏ vào chỗ tên, chọn "Họ và tên" rồi bấm "Chèn trường" (hoặc gõ {{fullName}}), sau đó lưu lại.',
        'The template has no name field. Put the cursor where the name goes, choose "Full name" and click "Insert field" (or type {{fullName}}), then save again.'));
      return;
    }
    const missingMain = template && !download ? missingMainFields() : [];
    if (missingMain.length && !await dialogs.confirm(tr(
      `Mẫu chưa gắn trường cho: ${missingMain.join(', ')}. Nếu tài liệu có những phần này, CV của ứng viên sẽ giữ nguyên chữ mẫu ở đó. Vẫn lưu?`,
      `The template has no fields for: ${missingMain.join(', ')}. If the document has these parts, candidates' CVs keep the sample text there. Save anyway?`,
    ))) return;
    setBusy(true);
    try {
      exportFailed.current = false;
      exporting.current = true;
      const edited = changed ? await instance.export({ triggerDownload: false, isFinalDoc: true }) : word;
      exporting.current = false;
      if (exportFailed.current) {
        throw new Error(tr('Không xuất được bản Word đã sửa nên chưa lưu. Hãy thử lại hoặc tải DOCX lên lại.',
          'Could not export the edited Word file, so nothing was saved. Try again or upload the DOCX again.'));
      }
      if (download) {
        downloadWord(edited, title);
      } else {
        await onSave(edited);
        setChanged(false);
        onClose();
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : tr('Không lưu được tệp Word.', 'Could not save the Word document.'));
    } finally {
      exporting.current = false;
      setBusy(false);
    }
  };

  const printWord = () => {
    const active = editor.current?.getInstance()?.activeEditor;
    if (!active) return;
    const frame = document.createElement("iframe");
    frame.title = tr("In bản Word", "Print Word document");
    frame.setAttribute("sandbox", "allow-same-origin allow-modals");
    Object.assign(frame.style, { position: "fixed", left: "-10000px", width: "794px", height: "1123px", border: "0" });
    frame.addEventListener("load", () => {
      const preview = frame.contentWindow;
      if (!preview) { frame.remove(); return; }
      if (frame.contentDocument) frame.contentDocument.title = title;
      preview.addEventListener("afterprint", () => frame.remove(), { once: true });
      preview.focus();
      preview.print();
    }, { once: true });
    frame.srcdoc = `<!doctype html><html><head><meta charset="UTF-8">
      <meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src data: blob:; base-uri 'none'; form-action 'none'">
      <style>@page{size:A4;margin:15mm} body{font:11pt Arial,sans-serif;color:#111} table{border-collapse:collapse;max-width:100%} td,th{border:1px solid #ddd;padding:4px} img{max-width:100%;height:auto}</style>
      </head><body>${active.getHTML()}</body></html>`;
    document.body.appendChild(frame);
  };

  const rejectContent = () => {
    setReady(false);
    setError(tr('Không mở được tài liệu Word.', 'Could not open the Word document.'));
  };

  return (
    <Modal title={title} width={template ? 'max-w-[min(1560px,96vw)]' : 'max-w-[min(1320px,96vw)]'} zIndex="z-[75]" onClose={close}
      footer={<>
        {!template && <button type="button" className={outlineButton} disabled={!ready || busy} onClick={printWord}>
          {tr("In / Lưu PDF", "Print / Save as PDF")}
        </button>}
        <button type="button" className={outlineButton} disabled={!ready || busy} onClick={() => void exportWord(true)}>
          {tr('Tải DOCX', 'Download DOCX')}
        </button>
        <button type="button" className={primaryButton} disabled={!ready || busy} onClick={() => void exportWord(false)}>
          {busy ? tr('Đang lưu…', 'Saving…') : tr('Lưu bản Word', 'Save Word document')}
        </button>
      </>}>
      {error && <p role="alert" className="mb-3 text-sm text-danger">{error}</p>}
      <div className={template ? 'cv-word-workspace grid min-w-0 gap-4' : undefined}>
        <div className="cv-word-editor min-w-0 overflow-x-auto rounded-lg border border-border bg-white"
          onClickCapture={template ? ({ clientX, clientY }) => {
            const position = presentation()?.posAtCoords({ clientX, clientY })?.pos;
            window.requestAnimationFrame(() => inspectSelection(position));
          } : undefined}>
          <SuperDocEditor ref={editor} document={word} documentMode="editing" contained telemetry={telemetry}
            zoom={zoom} style={{ height: 'min(65vh, 760px)', width: '100%', minWidth: 0 }}
            onReady={() => setReady(true)} onContentError={rejectContent}
            onException={() => { if (exporting.current) exportFailed.current = true; else rejectContent(); }}
            onTransaction={template ? ({ transaction }) => {
              if (transaction.selectionSet || transaction.docChanged) inspectSelection();
            } : undefined}
            onEditorUpdate={() => { if (ready) setChanged(true); }} />
        </div>
        {template && <aside className="cv-word-fields min-w-0 space-y-4 rounded-lg border border-border bg-surface p-4"
          aria-label={tr('Chọn trường cho mẫu CV', 'Choose template fields')}>
          <div role="status" className="rounded-md border border-border bg-white px-3 py-2">
            {selectedBinding ? <>
              <p className="text-xs text-slate-600">{tr('Trường đã gắn tại con trỏ', 'Field at the cursor')}</p>
              <p className="mt-1 break-words text-sm font-semibold text-ink">{powerPointFieldLabel(selectedBinding.field, vi)}</p>
              <code className="mt-1 block break-words text-xs text-slate-600">{selectedBinding.token}</code>
            </> : <p className="text-sm text-slate-600">
              {tr('Bấm vào một mã trong mẫu để xem tên trường đã gắn.', 'Click a code in the template to see its field name.')}
            </p>}
          </div>
          {configuredList ? (
            <ListColumnsEditor key={`${configuredList.from}:${configuredList.token}`} field={configuredList.field} vi={vi}
              disabled={!ready || busy} apply={saveListColumns} />
          ) : <div className="space-y-3">
            <div>
              <h4 className="font-medium text-ink">{tr('Trường CV', 'CV fields')}</h4>
              <p className="mt-1 text-sm text-slate-600">{tr('Đặt con trỏ hoặc bôi đen văn bản trong mẫu, rồi chọn trường để chèn.', 'Place the cursor or select text in the template, then choose a field to insert.')}</p>
            </div>
            <select aria-label={tr('Trường CV', 'CV field')} className={selectClass} value={field}
              onChange={(event) => { setField(event.target.value); setListDetail(''); setEntry(1); setItem(1); }}>
              {templateFields.map(([viet, en, fields]) => <optgroup key={en} label={tr(viet, en)}>
                {fields.flatMap(([key]) => key === 'fullName' ? [key, 'familyName', 'givenName'] : [key])
                  .map((key) => <option key={key} value={key}>{powerPointFieldLabel(key, vi)}</option>)}
                {en === 'Experience details' && <option value="experienceHighlight">{tr('Một dòng nội dung kinh nghiệm', 'Single experience bullet')}</option>}
                {en === 'Lists from the CV' && <option value="skill">{tr('Một kỹ năng', 'Single skill')}</option>}
              </optgroup>)}
              <option value="socialLinks">{tr('Liên kết mạng xã hội', 'Social links')}</option>
              <option value="custom">{tr('Trường tự thêm', 'Custom field')}</option>
            </select>
            <ListFieldSelect group={field} value={listDetail} vi={vi} className={selectClass}
              onChange={(value) => { setListDetail(value); setEntry(1); setItem(1); }} />
            {selectedField === 'socialLinks' && <p className="text-xs text-slate-600">
              {tr('Chèn trên một dòng riêng. GitHub và LinkedIn sẽ hiện icon theo link ứng viên nhập.',
                'Insert on its own line. GitHub and LinkedIn icons follow the links entered by the candidate.')}
            </p>}
            {(selectedField === 'familyName' || selectedField === 'givenName') && <p className="text-xs text-slate-600">
              {tr('CV tiếng Việt lấy họ ở đầu tên đầy đủ. CV tiếng Anh lấy họ ở cuối.', 'Vietnamese CVs take the family name from the beginning. English CVs take it from the end.')}
            </p>}
            {indexed && <select aria-label={tr('Mục số', 'Entry number')} className={selectClass} value={entry}
              onChange={(event) => setEntry(Number(event.target.value))}>
              {Array.from({ length: 10 }, (_, index) => <option key={index} value={index + 1}>{tr('Mục', 'Entry')} {index + 1}</option>)}
            </select>}
            {(selectedField === 'skill' || field === 'experienceHighlight') && <select aria-label={tr('Dòng số', 'Line number')}
              className={selectClass} value={item} onChange={(event) => setItem(Number(event.target.value))}>
              {Array.from({ length: selectedField === 'skill' ? 20 : 10 }, (_, index) => <option key={index} value={index + 1}>{tr('Dòng', 'Line')} {index + 1}</option>)}
            </select>}
            {selectedField === 'custom' && <input className={selectClass} aria-label={tr('Tên trường tự thêm', 'Custom field name')}
              placeholder={tr('Ví dụ: Giải thưởng', 'Example: Awards')} maxLength={60} value={custom}
              onChange={(event) => setCustom(event.target.value)} />}
            <button type="button" className={`${primaryButton} w-full justify-center`}
              disabled={!ready || busy || !fieldToken} onMouseDown={(event) => event.preventDefault()}
              onClick={insertField}>{tr('Chèn trường', 'Insert field')}</button>
          </div>}
          <div className="space-y-3 border-t border-border pt-4">
            <button type="button" className={`${outlineButton} w-full justify-center`} disabled={!ready || busy}
              aria-expanded={reviewOpen} onClick={() => setReviewOpen((open) => !open)}>
              {tr('AI hỗ trợ điền trường', 'AI field assistance')}
            </button>
            {reviewOpen && <PowerPointBindingReview slides={[]} slide={0} vi={vi} disabled={!ready || busy}
              readSlides={bindingRows} documentKind="word" reviewItems={reviewBindings}
              onLocate={locateBinding} onApply={(item) => applyBindings([item]).length > 0}
              onApplyAll={applyBindings} />}
          </div>
        </aside>}
      </div>
    </Modal>
  );
}
