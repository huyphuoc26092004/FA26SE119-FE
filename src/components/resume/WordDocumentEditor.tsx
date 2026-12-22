import { useRef, useState } from 'react';
import { SuperDocEditor, type SuperDocRef } from '@superdoc-dev/react';
import '@superdoc-dev/react/style.css';
import { Modal, outlineButton, primaryButton } from '../admin/AdminKit';
import { useTranslation } from '../../i18n';
import { downloadWord } from '../../services/resumeWordService';

export const CV_WORD_FIELDS = [
  'fullName', 'position', 'email', 'phone', 'address', 'github', 'linkedin', 'website', 'dateOfBirth', 'professionalSummary',
  'skills', 'experiences', 'education', 'projects', 'certifications', 'languages',
];

interface Props {
  word: Blob;
  title: string;
  onSave: (word: Blob) => Promise<void> | void;
  onClose: () => void;
  template?: boolean;
}

const telemetry = { enabled: false };
const zoom = { mode: 'fit-width', fitWidth: { max: 100, padding: 24 } } as const;
const fieldLabels: Record<string, [vi: string, en: string]> = {
  fullName: ['Họ và tên', 'Full name'], position: ['Vị trí ứng tuyển', 'Position'], email: ['Email', 'Email'],
  phone: ['Số điện thoại', 'Phone'], address: ['Địa chỉ', 'Address'], github: ['GitHub', 'GitHub'],
  linkedin: ['LinkedIn', 'LinkedIn'], website: ['Website', 'Website'], dateOfBirth: ['Ngày sinh', 'Date of birth'],
  professionalSummary: ['Giới thiệu', 'Summary'], skills: ['Kỹ năng', 'Skills'], experiences: ['Kinh nghiệm', 'Experience'],
  education: ['Học vấn', 'Education'], projects: ['Dự án', 'Projects'], certifications: ['Chứng chỉ', 'Certifications'],
  languages: ['Ngoại ngữ', 'Languages'],
};

export default function WordDocumentEditor({ word, title, onSave, onClose, template }: Props) {
  const { isVietnamese: vi } = useTranslation();
  const editor = useRef<SuperDocRef>(null);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [changed, setChanged] = useState(false);
  const tr = (viet: string, en: string) => vi ? viet : en;

  const close = () => {
    if (!busy && (!changed || window.confirm(tr('Đóng và bỏ các sửa đổi Word chưa lưu?', 'Close and discard unsaved Word changes?')))) {
      onClose();
    }
  };

  const exportWord = async (download: boolean) => {
    const instance = editor.current?.getInstance();
    if (!instance || busy) return;
    setError('');
    setBusy(true);
    try {
      const edited = changed ? await instance.export({ triggerDownload: false, isFinalDoc: true }) : word;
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
    <Modal title={title} width="max-w-[min(1320px,96vw)]" zIndex="z-[75]" onClose={close}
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
      {template && (
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <span className="text-sm text-slate-600">{tr('Đặt con trỏ trong mẫu rồi chèn trường', 'Place the cursor in the template and insert a field')}</span>
          {CV_WORD_FIELDS.map((field) => (
            <button key={field} type="button" disabled={!ready || busy}
              onMouseDown={(event) => event.preventDefault()}
              className="rounded border border-border px-2 py-1 text-xs text-brand"
              title={'{{' + field + '}}'}
              onClick={() => editor.current?.getInstance()?.activeEditor?.commands.insertContent({ type: 'text', text: '{{' + field + '}}' })}>
              {fieldLabels[field]?.[vi ? 0 : 1] ?? field}
            </button>
          ))}
        </div>
      )}
      {error && <p role="alert" className="mb-3 text-sm text-danger">{error}</p>}
      <SuperDocEditor ref={editor} document={word} documentMode="editing" contained telemetry={telemetry}
        zoom={zoom} style={{ height: 'min(65vh, 760px)', width: '100%', minWidth: 0 }}
        onReady={() => setReady(true)} onContentError={rejectContent} onException={rejectContent}
        onEditorUpdate={() => { if (ready) setChanged(true); }} />
    </Modal>
  );
}
