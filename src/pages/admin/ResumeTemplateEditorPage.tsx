import { Suspense, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { Check, FileText, Loader2, Pencil, Upload } from 'lucide-react';
import type { ResumeTemplateInput, TemplateImportResponse, TemplateLanguage } from '../../types/resumeTemplate';
import {
  createAdminResumeTemplate,
  getAdminResumeTemplateById,
  updateAdminResumeTemplate,
} from '../../services/resumeTemplateAdminService';
import { TemplateEditor } from './template/TemplateEditor';
import { getWordTemplate, isPowerPoint, prepareWordTemplate, type PdfEditFormat } from '../../services/resumeWordService';
import { authErrorMessage } from '../../services/authService';
import { outlineButton, primaryButton } from '../../components/admin/AdminKit';
import { lazyDocument } from '../../components/resume/lazyDocument';

const WordDocumentEditor = lazyDocument(() => import('../../components/resume/EditableCvDocument'));

/** Bản nháp từ "Nhập từ tài liệu" được chuyển sang qua state của router. */
interface EditorLocationState {
  importedDraft?: { result: TemplateImportResponse; name: string; language: TemplateLanguage };
}

/** Trang tạo / sửa mẫu CV (thay cho popup cũ). Dùng chung cho admin, manager, staff. */
export default function ResumeTemplateEditorPage() {
  const { id } = useParams<{ id: string }>();
  const location = useLocation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const draft = (location.state ?? null) as EditorLocationState | null;
  const fileInput = useRef<HTMLInputElement>(null);
  const [word, setWord] = useState<Blob>();
  const [editingWord, setEditingWord] = useState<Blob>();
  const [wordError, setWordError] = useState("");
  const [pdfSource, setPdfSource] = useState(false);
  const [pendingPdf, setPendingPdf] = useState<File>();
  const [documentType, setDocumentType] = useState('DOCX / PPTX');
  const loadWord = useMutation({
    mutationFn: (source?: { file: File; format?: PdfEditFormat }) => source
      ? prepareWordTemplate(source.file, source.format) : getWordTemplate(id!),
    onMutate: () => setWordError(""),
    onSuccess: (doc, source) => {
      if (source) setPdfSource(/\.pdf$/i.test(source.file.name));
      setDocumentType(isPowerPoint(doc) ? 'PPTX' : 'DOCX');
      setPendingPdf(undefined);
      setEditingWord(doc);
    },
    onError: () => setWordError("Không mở được tài liệu. Kiểm tra DOCX, PPTX hoặc dùng PDF có văn bản chỉnh sửa được."),
  });
  // /admin/templates/new hoặc /admin/templates/:id/edit → /admin/templates
  const backTo = location.pathname.replace(/\/templates\/.*$/, '/templates');

  const templateQuery = useQuery({
    queryKey: ['admin-resume-template', id],
    queryFn: () => getAdminResumeTemplateById(id!),
    enabled: Boolean(id),
  });
  const hasSavedWord = Boolean(templateQuery.data?.has_word_document);
  const wordMode = hasSavedWord || (!id && new URLSearchParams(location.search).get('format') === 'word');

  const goBack = (toast?: string) => navigate(backTo, { state: toast ? { toast } : null });
  const errorText = (err: unknown) => (authErrorMessage(err, "Không lưu được mẫu CV."));

  const createMutation = useMutation({
    mutationFn: (payload: ResumeTemplateInput) => createAdminResumeTemplate(payload),
    onError: (err: unknown) => alert('Lỗi tạo mẫu CV: ' + errorText(err)),
  });
  const updateMutation = useMutation({
    mutationFn: (payload: ResumeTemplateInput) => updateAdminResumeTemplate(id!, payload),
    onError: (err: unknown) => alert('Lỗi cập nhật mẫu CV: ' + errorText(err)),
  });

  const handleSave = async (payload: ResumeTemplateInput) => {
    if (wordMode && !word && !hasSavedWord) {
      setWordError("Hãy chọn tài liệu và lưu bản chỉnh sửa trước khi tạo mẫu.");
      throw new Error("Word template is required");
    }
    const input = word ? { ...payload, wordDocument: word } : payload;
    if (id) {
      const updated = await updateMutation.mutateAsync(input);
      await queryClient.invalidateQueries({ queryKey: ['admin-resume-templates'] });
      queryClient.removeQueries({ queryKey: ['admin-resume-template', id] });
      goBack(`Đã cập nhật mẫu CV "${updated.name}".`);
    } else {
      const created = await createMutation.mutateAsync(input);
      await queryClient.invalidateQueries({ queryKey: ['admin-resume-templates'] });
      goBack(
        created.is_active
          ? `Đã tạo mẫu CV "${created.name}" và bật cho ứng viên.`
          : `Đã lưu bản nháp "${created.name}". Ứng viên chưa thấy mẫu này cho tới khi bạn bật.`,
      );
    }
  };

  if (id && templateQuery.isLoading) {
    return <p className="py-20 text-center text-sm text-slate-500">Đang tải mẫu CV…</p>;
  }
  if (id && (templateQuery.isError || !templateQuery.data)) {
    return (
      <div className="py-20 text-center text-sm text-slate-600">
        Không tải được mẫu CV này.
        <div className="mt-3">
          <Link to={backTo} className="text-brand underline underline-offset-4">
            Quay lại danh sách mẫu
          </Link>
        </div>
      </div>
    );
  }

  const documentSection = wordMode ? (
    <section className="rounded-2xl border border-border bg-white p-5 sm:p-7 xl:col-span-2" aria-labelledby="template-word-title">
      <h2 id="template-word-title" className="text-lg font-medium text-ink">Tài liệu mẫu</h2>
      <p className="mt-1 text-sm leading-6 text-slate-600">Chọn tài liệu và chèn các trường CV trong trình soạn thảo. Cần có trường {'{{fullName}}'} trước khi lưu mẫu.</p>
      <div className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-3 rounded-xl border border-dashed border-brand/30 bg-brand/5 p-4 sm:p-5">
        <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-white text-brand">
          <FileText size={20} aria-hidden="true" />
        </span>
        <div className="min-w-0 flex-1 basis-44">
          <p className="text-sm font-medium text-ink">{word || hasSavedWord ? `Tài liệu mẫu · ${documentType}` : 'Tải lên DOCX, PPTX hoặc PDF'}</p>
          <p className="mt-1 text-xs leading-5 text-slate-600">DOCX và PPTX giữ nguyên định dạng. Với PDF, bạn chọn định dạng đầu ra.</p>
        </div>
        <input ref={fileInput} type="file" accept=".docx,.pptx,.pdf" className="hidden" disabled={loadWord.isPending}
          onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = "";
            if (!file) return;
            setWordError("");
            if (/\.pdf$/i.test(file.name)) {
              setPendingPdf(file);
            } else {
              setPendingPdf(undefined);
              loadWord.mutate({ file });
            }
          }} />
        <button type="button" className={word || hasSavedWord ? outlineButton : primaryButton}
          disabled={loadWord.isPending} onClick={() => fileInput.current?.click()}>
          {loadWord.isPending ? <Loader2 size={16} className="animate-spin" aria-hidden="true" /> : <Upload size={16} aria-hidden="true" />}
          {loadWord.isPending ? 'Đang mở tài liệu…' : word || hasSavedWord ? 'Thay tài liệu' : 'Chọn tài liệu'}
        </button>
        {(word || hasSavedWord) && <button type="button" className={outlineButton}
          disabled={loadWord.isPending} onClick={() => word ? setEditingWord(word) : loadWord.mutate(undefined)}>
          <Pencil size={15} aria-hidden="true" /> Sửa tài liệu
        </button>}
      </div>
      {pendingPdf && <fieldset className="mt-4 flex flex-wrap gap-2">
        <legend className="mb-2 break-all text-sm font-medium">Chuyển {pendingPdf.name} sang</legend>
        <button type="button" className={outlineButton} disabled={loadWord.isPending} onClick={() => loadWord.mutate({ file: pendingPdf, format: 'docx' })}>Word (.docx)</button>
        <button type="button" className={outlineButton} disabled={loadWord.isPending} onClick={() => loadWord.mutate({ file: pendingPdf, format: 'pptx' })}>PowerPoint (.pptx)</button>
      </fieldset>}
      {word && <p role="status" className="mt-3 flex items-center gap-2 text-sm text-brand"><Check size={16} aria-hidden="true" /> Tài liệu đã sẵn sàng để lưu cùng mẫu.</p>}
      {pdfSource && <p className="mt-3 text-sm text-slate-600">Kiểm tra bố cục sau khi chuyển từ PDF trước khi lưu mẫu.</p>}
      {wordError && <p role="alert" className="mt-3 text-sm text-danger">{wordError}</p>}
    </section>
  ) : undefined;

  return (
    <>
    <TemplateEditor
      key={id ?? (wordMode ? 'new-word' : 'new-html')}
      template={templateQuery.data ?? null}
      backTo={backTo}
      onCancel={() => goBack()}
      onSave={handleSave}
      isSaving={createMutation.isPending || updateMutation.isPending}
      importedDraft={id ? undefined : draft?.importedDraft}
      documentSection={documentSection}
      documentReady={Boolean(word) || hasSavedWord}
      documentChanged={Boolean(word)}
    />
    {editingWord && <Suspense fallback={<p role="status">Đang tải trình sửa Word…</p>}>
      <WordDocumentEditor title="Sửa tài liệu mẫu CV" word={editingWord} template onClose={() => setEditingWord(undefined)}
        onSave={(next) => { setWord(next); setWordError(""); }} />
    </Suspense>}
    </>
  );
}
