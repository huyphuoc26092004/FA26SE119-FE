import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useBlocker } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowLeft,
  CheckCircle2,
  AlertCircle,
  Plus,
  RefreshCw,
  FileText,
  BookmarkCheck,
} from 'lucide-react';
import {
  primaryButton,
  outlineButton,
  fieldLabel,
  underlineInput,
  underlineSelect,
  CheckBox,
} from '../../../components/admin/AdminKit';
import type { ResumeTemplateAdmin, ResumeTemplateInput, TemplateImportResponse, TemplateLanguage } from '../../../types/resumeTemplate';
import { templateLocale } from '../../../types/resumeTemplate';
import {
  TEMPLATE_SLOT_DEFS,
  validateTemplateHtml,
  renderTemplateWithSampleData,
} from '../../../utils/resumeTemplatePreview';
import { SEED_TEMPLATES, getTemplatePlaceholders, getTemplateTierOptions, previewAdminResumeTemplate, templateTierCodes } from '../../../services/resumeTemplateAdminService';
import { authErrorMessage } from '../../../services/authService';
import { formatTemplateHtml } from '../../../utils/formatTemplateHtml';
import { detectImportedContactFields, importedContactFields, importedPdfPositions, suggestImportedCvFields } from '../../../utils/importedCvFields';
import { convertCustomSections, customSectionCandidates, customSectionHtml, legacyPlaceholderKeys, legacyTemplateUsage, removeTemplatePlaceholder, templatePlaceholderUsage } from '../../../utils/templatePlaceholderUsage';
import { CV_TEMPLATE_LIBRARY } from '../../../services/cvTemplateLibrary';
import { renderTemplateWithResume } from '../../../utils/resumeTemplateRender';
import { templateKeywordLabels } from '../../../utils/templateMatching';
import { SECTION_TITLES, defaultDesign, generateTemplateHtml, parseDesign, type TemplateDesign } from '../../../utils/templateDesign';
import { TemplateDesignForm } from './TemplateDesignForm';

/** Giới hạn độ dài giống BE (ResumeTemplateRequest). */
const NAME_MAX = 150;
const CAREER_PATH_MAX = 150;
const DESCRIPTION_MAX = 2000;

/** Mẫu dựng sẵn để chọn làm điểm bắt đầu: bộ mẫu theo ngành trước, rồi các mẫu cũ. */
const PRESETS = [...CV_TEMPLATE_LIBRARY, ...SEED_TEMPLATES];

interface TemplateEditorProps {
  template: ResumeTemplateAdmin | null; // null: tạo mới, có giá trị: sửa
  /** Trang danh sách mẫu để quay lại (Huỷ / sau khi lưu). */
  backTo: string;
  onCancel: () => void;
  onSave: (payload: ResumeTemplateInput) => Promise<void>;
  isSaving: boolean;
  importedDraft?: { result: TemplateImportResponse; name: string; language: TemplateLanguage };
  documentSection?: React.ReactNode;
  documentReady?: boolean;
  documentChanged?: boolean;
}

const DEFAULT_STARTER_HTML = `<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="UTF-8">
  <style>
    @page { size: A4; margin: 15mm 18mm; }
    * { box-sizing: border-box; }
    body {
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
      color: #0f172a;
      line-height: 1.5;
      margin: 0;
      padding: 32px 36px;
      background: #ffffff;
    }
    .cv-header {
      text-align: center;
      border-bottom: 2px solid #0f172a;
      padding-bottom: 14px;
      margin-bottom: 16px;
    }
    h1[data-cv-field="fullName"] {
      font-size: 24px;
      font-weight: 800;
      letter-spacing: 0.05em;
      text-transform: uppercase;
      color: #0f172a;
      margin: 0 0 4px 0;
    }
    p[data-cv-field="headline"] {
      font-size: 13px;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.08em;
      color: #2563eb;
      margin: 0 0 6px 0;
    }
    p[data-cv-field="contact"] {
      font-size: 12px;
      color: #475569;
      margin: 0;
      letter-spacing: 0.01em;
    }
    .cv-section {
      margin-bottom: 15px;
    }
    .cv-section h2 {
      font-size: 12.5px;
      font-weight: 800;
      text-transform: uppercase;
      letter-spacing: 0.08em;
      color: #0f172a;
      border-bottom: 1.5px solid #0f172a;
      padding-bottom: 3px;
      margin: 0 0 9px 0;
    }
    .cv-entry { margin-bottom: 11px; }
    .cv-entry-title { font-size: 13.5px; font-weight: 700; color: #0f172a; }
    .cv-entry-subtitle { font-size: 12.5px; color: #475569; font-weight: 600; }
    .cv-entry-period { font-size: 11.5px; color: #64748b; font-weight: 500; }
    .cv-entry-text { font-size: 12.5px; color: #334155; }
    .cv-skill-pill {
      background: #f8fafc;
      color: #0f172a;
      border: 1px solid #cbd5e1;
    }
  </style>
</head>
<body>
  <div class="cv-header">
    <h1 data-cv-field="fullName">NGUYỄN VĂN AN</h1>
    <p data-cv-field="headline">Senior Full-Stack Engineer / Tech Lead</p>
    <p data-cv-field="contact">an.nguyen@example.com • 0912 345 678 • TP. Hồ Chí Minh • linkedin.com/in/an-nguyen</p>
  </div>
  <section class="cv-section">
    <h2>Tóm tắt chuyên môn</h2>
    <div data-cv-section="summary"></div>
  </section>
  <section class="cv-section">
    <h2>Kinh nghiệm làm việc</h2>
    <div data-cv-section="experience"></div>
  </section>
  <section class="cv-section">
    <h2>Học vấn & Bằng cấp</h2>
    <div data-cv-section="education"></div>
  </section>
  <section class="cv-section">
    <h2>Kỹ năng chuyên môn</h2>
    <div data-cv-section="skills"></div>
  </section>
  <section class="cv-section">
    <h2>Dự án nổi bật</h2>
    <div data-cv-section="projects"></div>
  </section>
  <section class="cv-section">
    <h2>Chứng chỉ & Giải thưởng</h2>
    <div data-cv-section="certifications"></div>
  </section>
</body>
</html>`;

const PAPER_W = 794; // A4 ở 96dpi
const PAPER_H = 1123;

/** Xem trước A4 co theo bề rộng cột; cao theo nội dung (CV dài hơn 1 trang vẫn thấy hết). */
function A4Preview({ html }: { html: string }) {
  const boxRef = useRef<HTMLDivElement>(null);
  const frameRef = useRef<HTMLIFrameElement>(null);
  const [scale, setScale] = useState(0.6);
  const [height, setHeight] = useState(PAPER_H);
  useEffect(() => {
    const el = boxRef.current;
    if (!el) return;
    const update = () => setScale(Math.min(1, el.clientWidth / PAPER_W));
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const measure = () => {
    const doc = frameRef.current?.contentDocument;
    if (doc?.documentElement) setHeight(Math.max(PAPER_H, doc.documentElement.scrollHeight));
  };
  return (
    <div ref={boxRef} className="w-full">
      <div className="bg-white shadow-[0_10px_30px_rgba(15,23,42,0.12)] ring-1 ring-slate-900/10" style={{ width: PAPER_W * scale, height: height * scale }}>
        <iframe
          ref={frameRef}
          title="Xem trước mẫu"
          srcDoc={html}
          onLoad={measure}
          sandbox="allow-same-origin"
          style={{ width: PAPER_W, height, transform: `scale(${scale})`, transformOrigin: 'top left' }}
          className="block border-0 bg-white"
        />
      </div>
    </div>
  );
}

/** Trình soạn mẫu CV dạng trang riêng: form bên trái, xem trước A4 cố định bên phải. */
export function TemplateEditor({
  template,
  backTo,
  onCancel,
  onSave,
  isSaving,
  importedDraft,
  documentSection,
  documentReady,
  documentChanged,
}: TemplateEditorProps) {
  const documentMode = Boolean(documentSection);
  const initialHtmlContent = importedDraft?.result.html_content;
  const isEditing = Boolean(template);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  // Form states
  const [name, setName] = useState(template?.name ?? importedDraft?.name.slice(0, 150) ?? '');
  const [careerPath, setCareerPath] = useState(template?.career_path ?? '');
  const [language, setLanguage] = useState<TemplateLanguage>(template?.language ?? importedDraft?.language ?? 'vi');
  const [description, setDescription] = useState(template?.description ?? '');
  // Mẫu mới mặc định là bản nháp: ứng viên và khách chưa thấy cho tới khi admin bật.
  const [active, setActive] = useState(template?.is_active ?? false);
  const [trialEnabled, setTrialEnabled] = useState(template?.is_trial_enabled ?? false);
  const [tierCodes, setTierCodes] = useState<string[]>(() => templateTierCodes(template));
  const tierOptions = useQuery({ queryKey: ['template-tier-options'], queryFn: getTemplateTierOptions, staleTime: 5 * 60_000 });
  const toggleTier = (code: string) =>
    setTierCodes((current) => (current.includes(code) ? current.filter((c) => c !== code) : [...current, code]));
  const [htmlContent, setHtmlContent] = useState(
    initialHtmlContent ?? template?.html_content ?? DEFAULT_STARTER_HTML
  );
  const [cssContent, setCssContent] = useState(template?.css_content ?? '');
  const [customTitle, setCustomTitle] = useState('');
  const [importBlock, setImportBlock] = useState('');
  const [importSlot, setImportSlot] = useState('');
  const [mappingError, setMappingError] = useState('');
  const suggestions = useMemo(
    () => suggestImportedCvFields(
      importedDraft?.result.blocks ?? [],
      importedDraft?.result.source_format === 'PDF' ? importedPdfPositions(importedDraft.result.html_content) : undefined,
    ),
    [importedDraft],
  );
  const [formatError, setFormatError] = useState('');
  const [lastRemoval, setLastRemoval] = useState<{ before: string; after: string } | null>(null);
  const formatSource = useCallback(async (source: string, reportError = false) => {
    try {
      const formatted = await formatTemplateHtml(source);
      setHtmlContent((current) => current === source ? formatted : current);
    } catch (error) {
      if (reportError) setFormatError(error instanceof Error ? error.message : 'Không thể định dạng HTML.');
    }
  }, []);
  useEffect(() => {
    if (initialHtmlContent) void formatSource(initialHtmlContent);
  }, [formatSource, initialHtmlContent]);

  const loadSource = (source: string) => {
    setLastRemoval(null);
    setHtmlContent(source);
    setFormatError('');
    void formatSource(source);
  };
  // Mẫu mới và mẫu do trình tạo sinh ra: sửa bằng form. Mẫu nhập từ tài liệu / HTML cũ: chế độ mã.
  const [designLanguage, setDesignLanguage] = useState(() => templateLocale(language,
    /<html\b[^>]*\blang=["']en(?:-[^"']+)?["']/i.test(initialHtmlContent ?? template?.html_content ?? '') ? 'en' : 'vi'));
  const [design, setDesign] = useState<TemplateDesign | null>(() => {
    const source = initialHtmlContent ?? template?.html_content;
    const lang = designLanguage;
    return source ? (source.includes('{{') || template?.css_content ? null : parseDesign(source, lang)) : defaultDesign(lang);
  });
  const mode: 'design' | 'code' = design ? 'design' : 'code';
  const effectiveHtml = useMemo(() => (design ? generateTemplateHtml(design, designLanguage) : htmlContent), [design, designLanguage, htmlContent]);

  // Preview states
  const [previewLanguage, setPreviewLanguage] = useState<'vi' | 'en'>(designLanguage);
  const [previewData, setPreviewData] = useState<'sample' | 'blank'>('sample');

  // Có thay đổi chưa lưu không: so với ảnh chụp lúc mở form.
  const snapshot = JSON.stringify([name, careerPath, language, description, active, trialEnabled, tierCodes, effectiveHtml, cssContent]);
  const initialSnapshot = useRef(snapshot);
  const isDirty = Boolean(documentChanged) || snapshot !== initialSnapshot.current;

  // Rời trang khi còn thay đổi chưa lưu (Huỷ, menu bên trái, nút Back): hỏi lại. Sau khi lưu thì cho đi.
  const allowLeave = useRef(false);
  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) =>
      isDirty && !allowLeave.current && currentLocation.pathname !== nextLocation.pathname,
  );
  useEffect(() => {
    if (blocker.state !== 'blocked') return;
    if (window.confirm('Bạn có thay đổi chưa lưu. Rời trang và bỏ các thay đổi này?')) blocker.proceed();
    else blocker.reset();
  }, [blocker]);
  // Đóng tab / tải lại trang khi còn thay đổi chưa lưu: trình duyệt tự hỏi lại.
  useEffect(() => {
    if (!isDirty) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [isDirty]);

  // Real-time validation
  const validation = useMemo(() => validateTemplateHtml(effectiveHtml), [effectiveHtml]);
  const placeholderUsage = useMemo(() => templatePlaceholderUsage(effectiveHtml), [effectiveHtml]);
  const legacyUsage = useMemo(() => legacyTemplateUsage(effectiveHtml), [effectiveHtml]);
  const customCandidates = useMemo(() => customSectionCandidates(effectiveHtml), [effectiveHtml]);
  const canCheck = Boolean(effectiveHtml.trim()) && effectiveHtml.length <= 200_000 && cssContent.length <= 50_000;
  const [checkedSource, setCheckedSource] = useState({ html: '', css: '' });
  useEffect(() => {
    if (mode !== 'code' || !canCheck) return;
    const timer = window.setTimeout(() => setCheckedSource({ html: effectiveHtml, css: cssContent }), 350);
    return () => window.clearTimeout(timer);
  }, [mode, canCheck, effectiveHtml, cssContent]);
  const sourceReady = canCheck && checkedSource.html === effectiveHtml && checkedSource.css === cssContent;
  const library = useQuery({
    queryKey: ['resume-template-placeholders'],
    queryFn: getTemplatePlaceholders,
    enabled: mode === 'code',
    staleTime: Infinity,
  });
  const insertableFields = library.data?.filter(({ id }) => id !== 'languages') ?? [];
  const serverPreview = useQuery({
    queryKey: ['admin-template-preview', checkedSource.html, checkedSource.css, previewLanguage, previewData],
    queryFn: () => previewAdminResumeTemplate(checkedSource.html, checkedSource.css, previewLanguage, previewData === 'sample'),
    enabled: mode === 'code' && sourceReady,
    retry: false,
    gcTime: 0,
  });
  const canSave = mode === 'design' ? canCheck && validation.isValid : sourceReady && serverPreview.isSuccess;
  const checking = mode === 'code' && canCheck && (!sourceReady || serverPreview.isPending);
  const previewError = authErrorMessage(serverPreview.error, 'Không kiểm tra được mẫu CV.')
    .replace('htmlContent requires data-cv-field=fullName and at least one supported data-cv-section',
      'Gán khối Họ và tên và ít nhất một mục CV, ví dụ Kinh nghiệm hoặc Kỹ năng, trước khi lưu.')
    .replace(/^htmlContent unknown placeholder '(.+)'$/, 'Trường {{$1}} không có trong thư viện.')
    .replace(/^htmlContent unknown property '(.+)' in (.+)$/, 'Thuộc tính {{$1}} không có trong danh sách $2.')
    .replace('htmlContent contains an unknown, duplicate or nested CV slot', 'Có ô CV không hợp lệ, bị chèn trùng hoặc nằm trong một ô CV khác.')
    .replace('htmlContent a fullName placeholder is required', 'Mẫu cần có trường họ và tên.');
  const validationMessage = customCandidates.length
    ? `Mục ${customCandidates.join(', ')} chưa có nguồn dữ liệu CV. Bạn có thể chuyển thành mục tùy chỉnh.`
    : sourceReady && serverPreview.isError
    ? previewError
    : 'Kiểm tra nội dung HTML và giới hạn dung lượng CSS.';

  // Rendered preview HTML
  const renderedPreview = useMemo(
    () => mode !== 'design' ? '' :
      previewData === 'sample'
        ? renderTemplateWithSampleData(effectiveHtml, previewLanguage)
        : renderTemplateWithResume(effectiveHtml, {}, { lang: previewLanguage, placeholders: true }),
    [mode, effectiveHtml, previewLanguage, previewData]
  );
  const showImportedPreview = mode === 'code' && Boolean(initialHtmlContent) && !canSave;
  const previewHtml = showImportedPreview ? initialHtmlContent
    : mode === 'code' ? serverPreview.data?.html ?? '' : renderedPreview;

  // Preset loader
  const handleApplyPreset = (presetId: string) => {
    const selected = PRESETS.find((s) => s.id === presetId);
    if (!selected) return;
    if (
      !window.confirm(`Bạn có chắc muốn áp dụng mẫu dựng sẵn "${selected.name}"? Nội dung soạn thảo hiện tại sẽ được thay thế.`)
    ) {
      return;
    }
    if (!name || name === 'Mẫu CV mới') setName(selected.name);
    if (!careerPath) setCareerPath(selected.career_path || '');
    if (!description) setDescription(selected.description);
    setLanguage(selected.language);
    const locale = templateLocale(selected.language);
    setDesignLanguage(locale);
    setPreviewLanguage(locale);
    loadSource(selected.html_content);
    setCssContent(selected.css_content ?? '');
    setDesign(parseDesign(selected.html_content, locale));
  };

  /** Đổi ngôn ngữ: tiêu đề mục đang là mặc định thì đổi theo ngôn ngữ mới. */
  const changeLanguage = (next: TemplateLanguage) => {
    setLanguage(next);
    if (next === 'both') return;
    if (design) {
      setDesign({
        ...design,
        sections: design.sections.map((sec) =>
          sec.title === SECTION_TITLES[designLanguage][sec.key] ? { ...sec, title: SECTION_TITLES[next][sec.key] } : sec,
        ),
      });
    }
    setDesignLanguage(next);
    setPreviewLanguage(next);
  };

  const switchToDesign = () => {
    if (window.confirm('Chuyển sang thiết kế bằng form? Bố cục HTML hiện tại sẽ được thay bằng bố cục tạo từ form.')) {
      setDesign(defaultDesign(designLanguage));
      setCssContent('');
    }
  };

  const handleInsertSlot = (source: string) => {
    const bodyEnd = htmlContent.search(/<\/body\s*>/i);
    const end = bodyEnd === -1 ? htmlContent.length : bodyEnd;
    const snippet = `\n  ${source}\n`;
    setHtmlContent(htmlContent.slice(0, end) + snippet + htmlContent.slice(end));
    setLastRemoval(null);
    setTimeout(() => {
      textareaRef.current?.focus();
      textareaRef.current?.setSelectionRange(end + snippet.length, end + snippet.length);
    }, 50);
  };

  const handleRemove = (ranges: Parameters<typeof removeTemplatePlaceholder>[1]) => {
    if (!ranges.length) return;
    const after = removeTemplatePlaceholder(htmlContent, ranges);
    setLastRemoval({ before: htmlContent, after });
    setHtmlContent(after);
  };

  const mapImportedBlock = (blockId = importBlock, slotKey = importSlot) => {
    const slot = TEMPLATE_SLOT_DEFS.find(({ key }) => key === slotKey);
    const contactField = importedContactFields.find(({ key }) => key === slotKey);
    if (!slot && !contactField) return;
    const document = new DOMParser().parseFromString(htmlContent, 'text/html');
    const block = blockId ? document.getElementById(blockId) : null;
    if (blockId && !block) {
      setMappingError('Khối này đã bị xóa khỏi HTML. Hãy chọn khối khác.');
      return;
    }
    const attribute = slot?.type === 'section' ? 'data-cv-section' : 'data-cv-field';
    const existing = slot && document.querySelector(`[${attribute}="${slot.key}"]`);
    if (existing && existing !== block) {
      setMappingError(`Mẫu đã có ô ${slot?.labelVi}. Hãy gỡ ô đó trước khi gán lại.`);
      return;
    }
    if (contactField && placeholderUsage.has(contactField.key)
      && !templatePlaceholderUsage(block?.outerHTML ?? '').has(contactField.key)) {
      setMappingError(`Mẫu đã có ô ${contactField.label}. Hãy gỡ ô đó trước khi gán lại.`);
      return;
    }
    const tags = '[data-cv-field], [data-cv-section]';
    if (block?.parentElement?.closest(tags) || block?.querySelector(tags)) {
      setMappingError('Chọn một khối nằm ngoài các ô dữ liệu đã gán.');
      return;
    }
    const sharedContact = contactField && document.querySelector('[data-cv-field="contact"]');
    if (sharedContact && sharedContact !== block) {
      const original = importedDraft?.result.blocks.find(({ id }) => id === sharedContact.id);
      const fields = detectImportedContactFields(original?.text ?? '');
      if (fields.length !== 1 || fields[0].key === contactField.key || placeholderUsage.has(fields[0].key)) {
        setMappingError('Mẫu đang dùng ô Liên hệ chung. Chọn chính khối đó và gán trường riêng trước khi thêm dòng liên hệ khác.');
        return;
      }
      sharedContact.removeAttribute('data-cv-field');
      sharedContact.textContent = `{{${fields[0].key}}}`;
    }
    if (slot && !block) {
      handleInsertSlot(slot.snippet);
      setMappingError('');
      return;
    }
    const replacement = document.createElement(slot?.type === 'section' ? 'div' : block?.tagName ?? 'p');
    for (const attr of block?.attributes ?? []) replacement.setAttribute(attr.name, attr.value);
    replacement.removeAttribute('data-cv-field');
    replacement.removeAttribute('data-cv-section');
    if (contactField) replacement.textContent = `{{${contactField.key}}}`;
    else if (slot) replacement.setAttribute(attribute, slot.key);
    if (slot?.type === 'section' && replacement.classList.contains('pdf-line')) {
      replacement.classList.replace('pdf-line', 'pdf-region');
      replacement.style.whiteSpace = 'normal';
      replacement.style.lineHeight = '1.35';
    }
    if (block) block.replaceWith(replacement);
    else document.body.append(replacement);
    const after = '<!DOCTYPE html>\n' + document.documentElement.outerHTML;
    setHtmlContent(after);
    setLastRemoval({ before: htmlContent, after });
    setMappingError('');
  };

  const handleResetToDefault = () => {
    if (window.confirm('Bạn có chắc chắn muốn đặt lại mã HTML về mẫu mặc định?')) {
      loadSource(DEFAULT_STARTER_HTML);
    }
  };

  const handleSubmit = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (isSaving || (documentMode && !documentReady)) return;
    if (!name.trim()) {
      alert('Vui lòng nhập tên mẫu CV.');
      return;
    }
    if (name.trim().length > NAME_MAX || careerPath.trim().length > CAREER_PATH_MAX || description.trim().length > DESCRIPTION_MAX) {
      alert(`Tên mẫu và ngành nghề tối đa ${NAME_MAX} ký tự, mô tả tối đa ${DESCRIPTION_MAX.toLocaleString('vi-VN')} ký tự.`);
      return;
    }
    if (!canSave) {
      alert(mode === 'code' ? validationMessage : validation.errors.join(' '));
      return;
    }
    if (tierCodes.length === 0) {
      alert('Chọn ít nhất một gói được dùng mẫu CV này.');
      return;
    }

    allowLeave.current = true;
    try {
      await onSave({
        name: name.trim(),
        careerPath: careerPath.trim() || null,
        language,
        description: description.trim(),
        active,
        trialEnabled,
        htmlContent: effectiveHtml,
        cssContent,
        allowedTierCodes: tierCodes,
      });
    } catch {
      // Lỗi đã được báo ở trang cha; vẫn ở lại trang để sửa tiếp.
      allowLeave.current = false;
    }
  };


  const previewControls = (
    <div className="flex flex-wrap items-center gap-2 text-xs">
      <select
        aria-label="Kiểu xem trước"
        value={previewData}
        onChange={(e) => setPreviewData(e.target.value as 'sample' | 'blank')}
        className="rounded border border-slate-300 bg-white px-2 py-1 text-xs text-slate-800"
      >
        <option value="sample">Dữ liệu ứng viên mẫu</option>
        <option value="blank">Ô trống cho ứng viên</option>
      </select>
      <select
        aria-label="Ngôn ngữ xem trước"
        value={previewLanguage}
        onChange={(e) => setPreviewLanguage(e.target.value as 'vi' | 'en')}
        className="rounded border border-slate-300 bg-white px-2 py-1 text-xs text-slate-800"
      >
        <option value="vi">Tiếng Việt</option>
        <option value="en">English</option>
      </select>
    </div>
  );

  const presetSelect = (onlyDesigns: boolean) => (
    <label className="flex flex-wrap items-center gap-2 text-xs">
      <BookmarkCheck size={14} className="text-brand" aria-hidden="true" />
      <span className="font-medium text-slate-600">Bắt đầu từ mẫu có sẵn:</span>
      <select
        onChange={(e) => {
          if (e.target.value) {
            handleApplyPreset(e.target.value);
            e.target.value = '';
          }
        }}
        defaultValue=""
        className="cursor-pointer rounded border border-slate-300 bg-white px-2 py-1 text-xs text-slate-800"
      >
        <option value="" disabled>
          -- Chọn mẫu --
        </option>
        {(onlyDesigns ? PRESETS.filter((p) => parseDesign(p.html_content)) : PRESETS).map((seed) => (
          <option key={seed.id} value={seed.id}>
            {seed.name}
          </option>
        ))}
      </select>
    </label>
  );

  const sectionHead = (title: string, hint?: string) => (
    <div className="border-b border-border pb-2">
      <h2 className="text-[15px] font-medium text-ink">{title}</h2>
      {hint && <p className="mt-0.5 text-[12px] text-slate-500">{hint}</p>}
    </div>
  );

  return (
    <form onSubmit={handleSubmit} className="pb-16">
      {/* Thanh trên cùng: luôn thấy nút Lưu / Huỷ khi cuộn */}
      <div className="z-20 -mt-2 border-b border-border bg-canvas py-3 lg:sticky lg:top-0">
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
          <div className="min-w-0">
            <Link to={backTo} className="inline-flex items-center gap-1.5 text-[13px] text-slate-500 hover:text-ink">
              <ArrowLeft size={14} aria-hidden="true" /> Mẫu CV
            </Link>
            <h1 className="mt-1 truncate text-[clamp(1.375rem,2.2vw,1.875rem)] font-normal tracking-[-0.02em] text-ink">
              {isEditing ? `Sửa mẫu: ${template?.name}` : documentMode ? 'Tạo mẫu từ tài liệu' : 'Tạo mẫu HTML'}
            </h1>
          </div>
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
            {!documentMode && <span className="text-xs">
              {checking ? (
                <span role="status">Đang kiểm tra mẫu CV…</span>
              ) : canSave ? (
                <span className="flex items-center gap-1.5 font-medium text-emerald-700">
                  <CheckCircle2 size={15} aria-hidden="true" /> {mode === "design" ? "Bố cục hợp lệ" : "Mã mẫu hợp lệ"}
                </span>
              ) : (
                <span className="flex items-center gap-1.5 font-medium text-danger">
                  <AlertCircle size={15} aria-hidden="true" /> {mode === "code" ? validationMessage : validation.errors[0]}
                </span>
              )}
            </span>}
            {documentMode && !canSave && (
              <span role={checking ? "status" : "alert"} className={checking ? "text-xs" : "text-xs text-danger"}>
                {checking ? 'Đang kiểm tra bản HTML dự phòng…' : mode === 'code' ? validationMessage : validation.errors[0]}
              </span>
            )}
            {isDirty && <span className="text-xs text-slate-500">Chưa lưu</span>}
            <button type="button" onClick={onCancel} disabled={isSaving} className={outlineButton}>
              Huỷ
            </button>
            <button type="submit" disabled={isSaving || !canSave || !name.trim() || (documentMode && !documentReady)} className={primaryButton}>
              {isSaving ? 'Đang lưu…' : isEditing ? 'Lưu thay đổi' : active ? 'Tạo và bật mẫu' : 'Lưu bản nháp'}
            </button>
          </div>
        </div>
      </div>

      <div className={documentMode ? "mt-6 grid items-start gap-5 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]" : "mt-8 grid gap-x-10 gap-y-10 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]"}>
        {/* Cột trái: thông tin + thiết kế */}
        <div className={documentMode ? "contents" : "min-w-0 space-y-10"}>
          {documentSection}
          <section className={documentMode ? "min-w-0 space-y-5 rounded-2xl border border-border bg-white p-5 sm:p-7" : "space-y-5"}>
            {sectionHead('Thông tin mẫu')}
            <div className="grid gap-x-6 gap-y-5 sm:grid-cols-2">
              <div>
                <label className={fieldLabel} htmlFor="tpl-name">Tên mẫu CV *</label>
                <input
                  id="tpl-name"
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  maxLength={NAME_MAX}
                  placeholder="VD: Mẫu Tối Giản Công Nghệ"
                  className={underlineInput}
                />
                {name.length > NAME_MAX - 20 && (
                  <p className="mt-1 text-right text-[11px] tabular-nums text-slate-500">{name.length}/{NAME_MAX}</p>
                )}
              </div>
              <div>
                <label className={fieldLabel} htmlFor="tpl-lang">Ngôn ngữ mẫu *</label>
                <select
                  id="tpl-lang"
                  value={language}
                  onChange={(e) => changeLanguage(e.target.value as TemplateLanguage)}
                  className={underlineSelect}
                >
                  <option value="vi">Tiếng Việt (vi)</option>
                  <option value="en">English (en)</option>
                  <option value="both">Tiếng Việt và English</option>
                </select>
                {language === 'both' && <p className="mt-1 text-xs text-slate-600">Cùng một mẫu được dùng cho CV tiếng Việt và tiếng Anh. Bạn tự soạn nội dung cần hiển thị trong mẫu.</p>}
              </div>
              <div className="sm:col-span-2">
                <label className={fieldLabel} htmlFor="tpl-career">Ngành nghề / Định hướng</label>
                <input
                  id="tpl-career"
                  type="text"
                  value={careerPath}
                  onChange={(e) => setCareerPath(e.target.value)}
                  maxLength={CAREER_PATH_MAX}
                  placeholder="VD: Kế toán, Kiểm toán, Accountant, Finance"
                  className={underlineInput}
                />
                <p className="mt-1 text-[12px] leading-5 text-slate-500">
                  Từ khoá ngành, cách nhau bằng dấu phẩy. Hệ thống so các từ này với chức danh, kỹ năng và mô tả của JD để gợi ý mẫu cho ứng viên.
                  {templateKeywordLabels(careerPath).length > 0 && (
                    <span className="block text-slate-700">Từ khoá: {templateKeywordLabels(careerPath).join(' · ')}</span>
                  )}
                </p>
              </div>
              <div className="sm:col-span-2">
                <label className={fieldLabel} htmlFor="tpl-desc">Mô tả mẫu CV</label>
                <textarea
                  id="tpl-desc"
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  maxLength={DESCRIPTION_MAX}
                  placeholder="Mô tả phong cách thiết kế, đối tượng phù hợp, điểm nổi bật..."
                  className={`${underlineInput} resize-y`}
                />
              </div>
            </div>
          </section>

          <section className={documentMode ? "min-w-0 space-y-5 rounded-2xl border border-border bg-white p-5 sm:p-7" : "space-y-5"}>
            {sectionHead('Hiển thị và gói dịch vụ')}
            <div className="grid gap-4 sm:grid-cols-2">
              <CheckBox
                checked={active}
                onChange={setActive}
                label="Bật cho ứng viên"
                description="Để tắt thì mẫu chỉ là bản nháp, chỉ admin thấy. Bật khi đã xem trước xong."
              />
              <CheckBox
                checked={trialEnabled}
                onChange={setTrialEnabled}
                label="Hỗ trợ dùng thử (Trial)"
                description="Cho phép khách truy cập dùng thử tại /guest-trial mà không cần đăng nhập."
              />
            </div>
            <fieldset>
              <legend className={fieldLabel}>Gói được dùng mẫu này *</legend>
              <div className="mt-2 flex flex-wrap gap-x-6 gap-y-2">
                {(tierOptions.data ?? tierCodes.map((code) => ({ code, name: code }))).map((tier) => (
                  <label key={tier.code} className="inline-flex cursor-pointer items-center gap-2 text-sm text-ink">
                    <input type="checkbox" className="accent-brand" checked={tierCodes.includes(tier.code)} onChange={() => toggleTier(tier.code)} />
                    {tier.name}
                    {tier.name !== tier.code && <span className="text-[12px] text-slate-500">({tier.code})</span>}
                  </label>
                ))}
              </div>
              <p className="mt-1 text-[12px] text-slate-500">Ứng viên ở gói không được chọn sẽ không dựng CV bằng mẫu này.</p>
              {(() => {
                // Plans are sorted cheapest first: an unticked plan above a ticked one locks out people who pay more.
                const options = tierOptions.data ?? [];
                const cheapestPicked = options.findIndex((tier) => tierCodes.includes(tier.code));
                const lockedOut = cheapestPicked < 0 ? [] : options.slice(cheapestPicked + 1).filter((tier) => !tierCodes.includes(tier.code));
                return lockedOut.length > 0 && (
                  <p role="status" className="mt-2 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-[12px] text-amber-900">
                    Gói {lockedOut.map((tier) => tier.name).join(', ')} trả phí cao hơn nhưng sẽ không dùng được mẫu này. Tick thêm nếu không cố ý.
                  </p>
                );
              })()}
            </fieldset>
          </section>

          {!documentMode && mode === 'design' && design && (
            <section className="space-y-5">
              {sectionHead('Thiết kế', 'Chọn bố cục, màu, phông chữ và các mục. Bản xem trước bên cạnh cập nhật ngay.')}
              {presetSelect(true)}
              <TemplateDesignForm design={design} lang={designLanguage} onChange={setDesign} />
            </section>
          )}

          {!documentMode && mode === 'code' && (
            <section className="space-y-4">
              {sectionHead('Mã HTML / CSS')}
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">
                <span>Mẫu này được nhập từ tài liệu hoặc viết bằng HTML nên chỉ sửa được ở dạng mã. Bạn có thể chuyển sang thiết kế bằng form.</span>
                <button type="button" onClick={switchToDesign} className="cursor-pointer rounded-full bg-ink px-3 py-1.5 font-medium text-white">
                  Thiết kế lại bằng form
                </button>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-3">
                {presetSelect(false)}
                <button
                  type="button"
                  onClick={handleResetToDefault}
                  className="inline-flex cursor-pointer items-center gap-1 text-xs text-slate-500 hover:text-ink"
                >
                  <RefreshCw size={12} aria-hidden="true" /> Đặt lại mẫu gốc
                </button>
              </div>
              {importedDraft && (
                <section className="space-y-2 rounded-lg border border-border bg-white p-4">
                  <h3 className="text-sm font-medium">Gán dữ liệu cho bản nháp {importedDraft.result.source_format}</h3>
                  {importedDraft.result.source_format === 'PDF' && <p className="text-xs text-slate-600">
                    PDF gốc dùng để đối chiếu. Bản xem trước và PDF của ứng viên dùng bố cục tự dàn trang từ dữ liệu CV.
                  </p>}
                  <p className="text-xs text-slate-600">Kiểm tra các trường nhận diện được bên dưới. Gán Họ và tên cùng ít nhất một mục CV, rồi xem trước bố cục và rà lại nội dung còn sót từ PDF.</p>
                  {suggestions.length > 0 ? (
                    <ul className="divide-y divide-border rounded border border-border">
                      {suggestions.map(({ key, block }) => {
                        const label = TEMPLATE_SLOT_DEFS.find((slot) => slot.key === key)?.labelVi
                          ?? importedContactFields.find((field) => field.key === key)?.label ?? key;
                        const mapped = legacyUsage.has(key) || placeholderUsage.has(key);
                        return (
                          <li key={key} className="flex items-center justify-between gap-3 px-3 py-2 text-xs">
                            <div className="min-w-0">
                              <span className="font-medium">{label}</span>
                              <p className="truncate text-slate-600">{block.text}</p>
                            </div>
                            {mapped ? <span className="shrink-0 text-emerald-700">Đã gán</span>
                              : <button type="button" className={outlineButton} onClick={() => mapImportedBlock(block.id, key)}>Gán</button>}
                          </li>
                        );
                      })}
                    </ul>
                  ) : <p className="text-xs text-slate-600">Chọn khối và trường CV ở dưới nếu PDF dùng tiêu đề khác.</p>}
                  <div className="flex flex-wrap gap-2">
                    <select aria-label="Khối trích xuất" value={importBlock} onChange={(event) => {
                      setImportBlock(event.target.value);
                      setMappingError('');
                    }} className="min-w-0 max-w-full rounded border border-border px-2 py-1 text-sm">
                      <option value="">Chọn khối trích xuất</option>
                      {importedDraft.result.blocks.map((block, index) => (
                        <option key={block.id} value={block.id}>{index + 1}. {block.text.slice(0, 75)}</option>
                      ))}
                    </select>
                    <select aria-label="Trường dữ liệu CV" value={importSlot} onChange={(event) => {
                      setImportSlot(event.target.value);
                      setMappingError('');
                    }} className="rounded border border-border px-2 py-1 text-sm">
                      <option value="">Chọn trường CV</option>
                      {TEMPLATE_SLOT_DEFS.filter(({ attribute }) => attribute.startsWith('data-cv-')).map((slot) => (
                        <option key={slot.key} value={slot.key}>{slot.labelVi}</option>
                      ))}
                      {importedContactFields.map(({ key, label }) => <option key={key} value={key}>{label}</option>)}
                    </select>
                    <button type="button" disabled={!importBlock || !importSlot} className={outlineButton} onClick={() => mapImportedBlock()}>Gán khối</button>
                    <button type="button" disabled={!importSlot} className={outlineButton} onClick={() => mapImportedBlock('', importSlot)}>Thêm ô mới</button>
                  </div>
                  {mappingError && <p role="alert" className="text-xs text-danger">{mappingError}</p>}
                  <details className="text-xs">
                    <summary className="cursor-pointer">Xem HTML gốc vừa trích xuất</summary>
                    <iframe title="Bản nháp HTML trích xuất" sandbox="" srcDoc={initialHtmlContent} className="mt-2 h-[420px] w-full border border-border bg-white" />
                  </details>
                </section>
              )}
              <div className="rounded-xl border border-border bg-white p-4 space-y-3">
                <div className="space-y-2 border-b border-border pb-3">
                <label htmlFor="custom-cv-section-title" className="text-sm font-medium text-ink">Thêm mục tùy chỉnh</label>
                <div className="flex flex-wrap items-center gap-2">
                  <input id="custom-cv-section-title" type="text" maxLength={100} value={customTitle}
                    onChange={(event) => setCustomTitle(event.target.value)}
                    placeholder="Ví dụ: Danh mục sản phẩm" className="min-w-0 flex-1 rounded border border-border px-3 py-1.5 text-sm" />
                  <button type="button" disabled={!customTitle.trim()} className={outlineButton} onClick={() => {
                    handleInsertSlot(customSectionHtml(customTitle.trim()));
                    setCustomTitle('');
                  }}>Thêm mục</button>
                </div>
                <p className="text-xs text-slate-600">Thêm nội dung hoặc placeholder từ thư viện vào mục này trong HTML.</p>
                {!!customCandidates.length && (
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span>{validationMessage}</span>
                    <button type="button" className={outlineButton} onClick={() => {
                      const converted = convertCustomSections(htmlContent);
                      setLastRemoval({ before: htmlContent, after: converted });
                      setHtmlContent(converted);
                    }}>Chuyển thành mục tùy chỉnh</button>
                  </div>
                )}
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-medium text-ink">Trường CV tự điền <code>{'{{…}}'}</code></h3>
                {lastRemoval?.after === htmlContent && (
                  <button type="button" className="cursor-pointer text-xs text-brand underline" onClick={() => {
                    setHtmlContent(lastRemoval.before);
                    setLastRemoval(null);
                  }}>Hoàn tác thay đổi</button>
                )}
                </div>
                <p className="text-xs leading-5 text-slate-600">
                Nút Chèn thêm trường vào cuối nội dung CV. Gỡ trường dạng danh sách sẽ xóa cả vòng lặp.
                {legacyUsage.has('contact') && ' Ô “Thông tin liên hệ” bên dưới dùng chung cho email, số điện thoại và địa chỉ.'}
                </p>
                {library.isPending && <p role="status" className="text-xs text-slate-600">Đang tải các trường CV…</p>}
                {library.isError && <p role="alert" className="text-xs text-danger">Không tải được thư viện placeholder.</p>}
                {library.data && <ul className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
                {insertableFields.map((field) => {
                  const dynamicRanges = placeholderUsage.get(field.id) ?? [];
                  const legacyKey = Object.keys(legacyPlaceholderKeys).find((key) => legacyPlaceholderKeys[key].includes(field.id));
                  const slotRanges = legacyKey ? legacyUsage.get(legacyKey) ?? [] : [];
                  const count = dynamicRanges.length + slotRanges.length;
                  const isAdded = count > 0;
                  const fromContact = legacyKey === 'contact' && slotRanges.length > 0;
                  return (
                    <li key={field.id} className="flex items-center justify-between gap-2 rounded-md border border-border px-3 py-2">
                      <div className="min-w-0 text-xs">
                        <span className="block font-medium text-ink">{field.name}{field.required ? ' *' : ''}</span>
                        <code className="break-all text-slate-600">{field.id}</code>
                        <span className={`ml-2 ${isAdded ? 'text-emerald-700' : 'text-slate-500'}`}>
                          {isAdded ? `Đã chèn${count > 1 ? ` (${count})` : ''}${fromContact ? ' qua ô Liên hệ' : ''}` : 'Chưa chèn'}
                        </span>
                      </div>
                      {(!fromContact || dynamicRanges.length > 0) && <button type="button" aria-label={`${isAdded ? 'Gỡ' : 'Chèn'} ${field.name}`}
                        className={`shrink-0 cursor-pointer rounded border border-border px-2.5 py-1 text-xs font-medium hover:bg-slate-100 ${
                          isAdded ? 'text-danger' : 'text-brand'
                        }`}
                        onClick={() => {
                          if (isAdded) {
                            handleRemove(fromContact ? dynamicRanges : [...dynamicRanges, ...slotRanges]);
                            return;
                          }
                          const property = field.properties.includes('this') ? 'this' : field.properties[0];
                          handleInsertSlot(field.type === 'ARRAY'
                            ? field.id === 'skills'
                              ? '<ul style="list-style-type: disc; padding-left: 1.25em;">\n'
                                + '  {{#each skills}}<li>{{this}}</li>{{/each}}\n</ul>'
                              : `{{#each ${field.id}}}\n  <p>{{${property}}}</p>\n{{/each}}`
                            : field.id === 'fullName' ? '<h1>{{fullName}}</h1>' : `<p>{{${field.id}}}</p>`);
                        }}>
                        {isAdded ? 'Gỡ' : 'Chèn'}
                      </button>}
                    </li>
                  );
                })}
                </ul>}
                {library.data && <details className="text-xs text-slate-600">
                <summary className="cursor-pointer">Thuộc tính dùng trong vòng lặp</summary>
                <ul className="mt-2 space-y-1">
                  {insertableFields.filter(({ type }) => type === 'ARRAY').map(({ id, properties }) => (
                    <li key={id}><code>{id}</code> · {properties.join(', ')}</li>
                  ))}
                </ul>
                </details>}
              </div>
              <div className="flex flex-wrap gap-2">
                {TEMPLATE_SLOT_DEFS.map((slot) => {
                  const keys = legacyPlaceholderKeys[slot.key] ?? [];
                  const slotRanges = legacyUsage.get(slot.key) ?? [];
                  const dynamicRanges = keys.flatMap((key) => placeholderUsage.get(key) ?? []);
                  const missing = keys.filter((key) => !placeholderUsage.has(key));
                  const partial = slot.key === 'contact' && !slotRanges.length && dynamicRanges.length > 0 && missing.length > 0;
                  const hasSlot = Boolean(slotRanges.length || dynamicRanges.length);
                  return (
                    <button
                      key={slot.key}
                      type="button"
                      onClick={() => {
                        if (partial) handleInsertSlot(missing.map((key) => `<p>{{${key}}}</p>`).join('\n'));
                        else if (hasSlot) handleRemove([...slotRanges, ...dynamicRanges]);
                        else handleInsertSlot(slot.snippet);
                      }}
                      title={`${partial ? 'Chèn phần còn thiếu của' : hasSlot ? 'Gỡ' : 'Chèn'} ${slot.labelVi}`}
                      className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs transition-colors cursor-pointer ${
                        hasSlot
                          ? 'border border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                          : 'border border-slate-200 bg-slate-50 text-slate-700 hover:border-brand hover:bg-brand-50 hover:text-brand'
                      }`}
                    >
                      {hasSlot && !partial ? <span aria-hidden="true">−</span> : <Plus size={12} />}
                      <span>{slot.labelVi}</span>
                      {partial ? <span>Đã chèn một phần</span> : hasSlot && <CheckCircle2 size={12} className="text-emerald-600" />}
                    </button>
                  );
                })}
              </div>
              <div className="relative overflow-hidden rounded-xl border border-slate-800 bg-[#0f172a] shadow-inner">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 bg-[#1e293b] px-4 py-2 text-xs text-slate-400">
                    <span className="flex items-center gap-2 font-mono">
                      <FileText size={14} /> index.html ({htmlContent.length.toLocaleString('vi-VN')} ký tự)
                    </span>
                    <button type="button" disabled={!htmlContent.trim()} onClick={() => {
                      setFormatError('');
                      void formatSource(htmlContent, true);
                    }} className="cursor-pointer rounded border border-slate-500 px-2.5 py-1 text-slate-100 hover:bg-slate-700 disabled:cursor-default disabled:opacity-50">
                      Định dạng HTML
                    </button>
                  </div>
                  <textarea
                    ref={textareaRef}
                    aria-label="Mã nguồn index.html"
                    value={htmlContent}
                    onChange={(e) => {
                      setHtmlContent(e.target.value);
                      setLastRemoval(null);
                      setFormatError('');
                    }}
                    rows={22}
                    spellCheck={false}
                    className="block w-full resize-y bg-[#0f172a] p-4 font-mono text-sm leading-6 text-slate-200 outline-none selection:bg-brand selection:text-white"
                    placeholder="Nhập mã HTML và CSS tự chứa tại đây..."
                  />
              </div>
              {formatError && <p role="alert" className="text-xs text-danger">{formatError}</p>}

              <label className="block text-sm font-medium">
                  CSS riêng
                  <textarea value={cssContent} onChange={(event) => setCssContent(event.target.value)}
                    rows={6} maxLength={50_000} spellCheck={false}
                    className="mt-2 block w-full rounded-md border border-border p-3 font-mono text-sm" />
              </label>

              {!canSave && !checking && <p role="alert" className="text-xs text-danger">{validationMessage}</p>}
            </section>
          )}
        </div>

        {/* Cột phải: xem trước A4, dính khi cuộn */}
        {!documentMode && <aside className="min-w-0 xl:sticky xl:top-28 xl:max-h-[calc(var(--vh100,100vh)-8rem)] xl:self-start xl:overflow-y-auto">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <span className="text-[13px] text-slate-600">Xem trước A4</span>
            {previewControls}
          </div>
          <div className="rounded-lg bg-slate-200/70 p-4">
            {mode === "design" ? <A4Preview html={renderedPreview} /> : previewHtml ? (
              <iframe title={showImportedPreview ? "Bản nháp HTML trích xuất" : "Xem trước mẫu CV"} sandbox="" srcDoc={previewHtml} className="block min-h-[70vh] w-full border-0 bg-white" />
            ) : <p role="status" className="text-sm text-slate-600">{checking ? "Đang dựng bản xem trước…" : validationMessage}</p>}
          </div>
        </aside>}
      </div>
    </form>
  );
}
