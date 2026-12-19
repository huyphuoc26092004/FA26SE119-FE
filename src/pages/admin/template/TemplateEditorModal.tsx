import { useState, useMemo, useRef } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  Code2,
  Eye,
  CheckCircle2,
  AlertCircle,
  Plus,
  Sparkles,
  RefreshCw,
  FileText,
  BookmarkCheck,
} from 'lucide-react';
import {
  Modal,
  primaryButton,
  outlineButton,
  fieldLabel,
  underlineInput,
  underlineSelect,
  CheckBox,
} from '../../../components/admin/AdminKit';
import type { ResumeTemplateAdmin, ResumeTemplateInput, TemplateLanguage } from '../../../types/resumeTemplate';
import {
  TEMPLATE_SLOT_DEFS,
  validateTemplateHtml,
  renderTemplateWithSampleData,
} from '../../../utils/resumeTemplatePreview';
import { SEED_TEMPLATES, getTemplateTierOptions, templateTierCodes } from '../../../services/resumeTemplateAdminService';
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

interface TemplateEditorModalProps {
  template: ResumeTemplateAdmin | null; // null for Create, object for Edit
  isOpen: boolean;
  onClose: () => void;
  onSave: (payload: ResumeTemplateInput) => Promise<void>;
  isSaving: boolean;
  initialHtmlContent?: string;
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

export function TemplateEditorModal({
  template,
  isOpen,
  onClose,
  onSave,
  isSaving,
  initialHtmlContent,
}: TemplateEditorModalProps) {
  const isEditing = Boolean(template);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  // Form states
  const [name, setName] = useState(template?.name ?? '');
  const [careerPath, setCareerPath] = useState(template?.career_path ?? '');
  const [language, setLanguage] = useState<TemplateLanguage>(template?.language ?? 'vi');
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
  // Mẫu mới và mẫu do trình tạo sinh ra: sửa bằng form. Mẫu nhập từ tài liệu / HTML cũ: chế độ mã.
  const [design, setDesign] = useState<TemplateDesign | null>(() => {
    const source = initialHtmlContent ?? template?.html_content;
    const lang = template?.language ?? 'vi';
    return source ? parseDesign(source, lang) : defaultDesign(lang);
  });
  const mode: 'design' | 'code' = design ? 'design' : 'code';
  const effectiveHtml = useMemo(() => (design ? generateTemplateHtml(design, language) : htmlContent), [design, language, htmlContent]);

  // Tab & Preview states
  const [activeTab, setActiveTab] = useState<'editor' | 'preview'>('editor');
  const [previewLanguage, setPreviewLanguage] = useState<'vi' | 'en'>(language);
  const [previewData, setPreviewData] = useState<'sample' | 'blank'>('sample');

  // Có thay đổi chưa lưu không: so với ảnh chụp lúc mở form.
  const snapshot = JSON.stringify([name, careerPath, language, description, active, trialEnabled, tierCodes, effectiveHtml]);
  const initialSnapshot = useRef(snapshot);
  const isDirty = snapshot !== initialSnapshot.current;

  /** Đóng form (Esc, bấm ra ngoài, nút X, Huỷ): hỏi lại nếu còn thay đổi chưa lưu. */
  const requestClose = () => {
    if (isSaving) return;
    if (isDirty && !window.confirm('Bạn có thay đổi chưa lưu. Đóng form và bỏ các thay đổi này?')) return;
    onClose();
  };

  // Real-time validation
  const validation = useMemo(() => validateTemplateHtml(effectiveHtml), [effectiveHtml]);

  // Rendered preview HTML
  const renderedPreview = useMemo(
    () =>
      previewData === 'sample'
        ? renderTemplateWithSampleData(effectiveHtml, previewLanguage)
        : renderTemplateWithResume(effectiveHtml, {}, { lang: previewLanguage, placeholders: true }),
    [effectiveHtml, previewLanguage, previewData]
  );

  if (!isOpen) return null;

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
    setPreviewLanguage(selected.language);
    setHtmlContent(selected.html_content);
    setDesign(parseDesign(selected.html_content, selected.language));
  };

  /** Đổi ngôn ngữ: tiêu đề mục đang là mặc định thì đổi theo ngôn ngữ mới. */
  const changeLanguage = (next: TemplateLanguage) => {
    if (design) {
      setDesign({
        ...design,
        sections: design.sections.map((sec) =>
          sec.title === SECTION_TITLES[language][sec.key] ? { ...sec, title: SECTION_TITLES[next][sec.key] } : sec,
        ),
      });
    }
    setLanguage(next);
    setPreviewLanguage(next);
  };

  const switchToDesign = () => {
    if (window.confirm('Chuyển sang thiết kế bằng form? Bố cục HTML hiện tại sẽ được thay bằng bố cục tạo từ form.')) {
      setDesign(defaultDesign(language));
    }
  };

  // Insert slot snippet at cursor
  const handleInsertSlot = (snippet: string) => {
    const el = textareaRef.current;
    if (!el) {
      setHtmlContent((prev) => prev + '\n' + snippet);
      return;
    }
    const start = el.selectionStart;
    const end = el.selectionEnd;
    const newText = htmlContent.substring(0, start) + snippet + htmlContent.substring(end);
    setHtmlContent(newText);
    setTimeout(() => {
      el.focus();
      el.setSelectionRange(start + snippet.length, start + snippet.length);
    }, 50);
  };

  const handleResetToDefault = () => {
    if (window.confirm('Bạn có chắc chắn muốn đặt lại mã HTML về mẫu mặc định?')) {
      setHtmlContent(DEFAULT_STARTER_HTML);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      alert('Vui lòng nhập tên mẫu CV.');
      return;
    }
    if (name.trim().length > NAME_MAX || careerPath.trim().length > CAREER_PATH_MAX || description.trim().length > DESCRIPTION_MAX) {
      alert(`Tên mẫu và ngành nghề tối đa ${NAME_MAX} ký tự, mô tả tối đa ${DESCRIPTION_MAX.toLocaleString('vi-VN')} ký tự.`);
      return;
    }
    if (!validation.isValid) {
      alert('Mã HTML chưa hợp lệ: ' + validation.errors.join(' '));
      return;
    }
    if (tierCodes.length === 0) {
      alert('Chọn ít nhất một gói được dùng mẫu CV này.');
      return;
    }

    await onSave({
      name: name.trim(),
      careerPath: careerPath.trim() || null,
      language,
      description: description.trim(),
      active,
      trialEnabled,
      htmlContent: effectiveHtml,
      allowedTierCodes: tierCodes,
    });
  };

  return (
    <Modal
      title={isEditing ? `Chỉnh sửa: ${template?.name}` : 'Tạo mẫu CV mới'}
      eyebrow="Quản lý thư viện mẫu CV"
      onClose={requestClose}
      width="max-w-6xl"
      footer={
        <div className="flex w-full flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-2 text-xs">
            {validation.isValid ? (
              <span className="flex items-center gap-1.5 font-medium text-emerald-600">
                <CheckCircle2 size={16} /> Bố cục hợp lệ ({validation.sections.length} sections)
              </span>
            ) : (
              <span className="flex items-center gap-1.5 font-medium text-danger">
                <AlertCircle size={16} /> {validation.errors[0]}
              </span>
            )}
          </div>
          <div className="flex items-center gap-3">
            <button type="button" onClick={requestClose} disabled={isSaving} className={outlineButton}>
              Huỷ
            </button>
            <button
              type="button"
              onClick={handleSubmit}
              disabled={isSaving || !validation.isValid || !name.trim()}
              className={primaryButton}
            >
              {isSaving ? 'Đang lưu…' : isEditing ? 'Lưu thay đổi' : active ? 'Tạo và bật mẫu' : 'Lưu bản nháp'}
            </button>
          </div>
        </div>
      }
    >
      <form onSubmit={handleSubmit} className="space-y-6">
        {/* Top: Metadata Fields */}
        <div className="grid gap-x-6 gap-y-4 rounded-xl border border-border bg-slate-50/50 p-4 sm:grid-cols-2 lg:grid-cols-3">
          <div>
            <label className={fieldLabel}>Tên mẫu CV *</label>
            <input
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
            <label className={fieldLabel}>Ngành nghề / Định hướng</label>
            <input
              type="text"
              value={careerPath}
              onChange={(e) => setCareerPath(e.target.value)}
              maxLength={CAREER_PATH_MAX}
              placeholder="VD: Kế toán, Kiểm toán, Accountant, Finance"
              className={underlineInput}
            />
            <p className="mt-1 text-[11px] leading-5 text-slate-500">
              Từ khoá ngành, cách nhau bằng dấu phẩy. Hệ thống so các từ này với chức danh, kỹ năng và mô tả của JD để gợi ý mẫu cho ứng viên.
              {templateKeywordLabels(careerPath).length > 0 && (
                <span className="block text-slate-700">Từ khoá: {templateKeywordLabels(careerPath).join(' · ')}</span>
              )}
            </p>
          </div>

          <div>
            <label className={fieldLabel}>Ngôn ngữ mẫu *</label>
            <select
              value={language}
              onChange={(e) => changeLanguage(e.target.value as TemplateLanguage)}
              className={underlineSelect}
            >
              <option value="vi">Tiếng Việt (vi)</option>
              <option value="en">English (en)</option>
            </select>
          </div>

          <div className="sm:col-span-2 lg:col-span-3">
            <label className={fieldLabel}>Mô tả mẫu CV</label>
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              maxLength={DESCRIPTION_MAX}
              placeholder="Mô tả phong cách thiết kế, đối tượng phù hợp, điểm nổi bật..."
              className={underlineInput}
            />
          </div>

          <div className="flex items-center gap-6 sm:col-span-2 lg:col-span-3">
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

          <fieldset className="sm:col-span-2 lg:col-span-3">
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
          </fieldset>
        </div>

        {mode === 'design' && design && (
          <div className="grid gap-6 lg:grid-cols-[minmax(0,22rem)_minmax(0,1fr)]">
            <div>
              <div className="mb-5 flex flex-wrap items-center gap-2 text-xs">
                <BookmarkCheck size={14} className="text-brand" />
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
                  {PRESETS.filter((p) => parseDesign(p.html_content)).map((seed) => (
                    <option key={seed.id} value={seed.id}>
                      {seed.name}
                    </option>
                  ))}
                </select>
              </div>
              <TemplateDesignForm design={design} lang={language} onChange={setDesign} />
            </div>
            <div className="min-w-0">
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-medium text-slate-600">Xem trước A4, cập nhật ngay khi chỉnh</span>
                <select
                  aria-label="Kiểu xem trước"
                  value={previewData}
                  onChange={(e) => setPreviewData(e.target.value as 'sample' | 'blank')}
                  className="rounded border border-slate-300 bg-white px-2 py-0.5 text-xs text-slate-800"
                >
                  <option value="blank">Ô trống cho ứng viên</option>
                  <option value="sample">Dữ liệu ứng viên mẫu</option>
                </select>
              </div>
              <div className="overflow-hidden rounded-lg border border-slate-300 bg-[#e2e8f0] p-4">
                <div className="mx-auto shadow-[0_10px_30px_rgba(0,0,0,0.12)]" style={{ width: 794 * 0.62, height: 1123 * 0.62 }}>
                  <iframe
                    title="Xem trước mẫu"
                    srcDoc={renderedPreview}
                    sandbox="allow-same-origin"
                    style={{ width: 794, height: 1123, transform: 'scale(0.62)', transformOrigin: 'top left' }}
                    className="block border-0 bg-white"
                  />
                </div>
              </div>
            </div>
          </div>
        )}

        {mode === 'code' && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">
            <span>Mẫu này được nhập từ tài liệu hoặc viết bằng HTML nên chỉ sửa được ở dạng mã. Bạn có thể chuyển sang thiết kế bằng form.</span>
            <button type="button" onClick={switchToDesign} className="cursor-pointer rounded-full bg-ink px-3 py-1.5 font-medium text-white">
              Thiết kế lại bằng form
            </button>
          </div>
        )}

        {mode === 'code' && (<>
        {/* Middle: Slot Fast-Insertion Toolbar & Preset Templates */}
        <div className="rounded-xl border border-border bg-white p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-3">
            <div className="flex items-center gap-2">
              <Sparkles size={16} className="text-brand" />
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-700">
                Chèn nhanh vị trí dữ liệu CV (Slot Tags)
              </span>
            </div>

            {/* Presets dropdown */}
            <div className="flex items-center gap-2 text-xs">
              <BookmarkCheck size={14} className="text-brand" />
              <span className="text-slate-600 font-medium">Nạp mẫu chuẩn:</span>
              <select
                onChange={(e) => {
                  if (e.target.value) {
                    handleApplyPreset(e.target.value);
                    e.target.value = '';
                  }
                }}
                defaultValue=""
                className="rounded border border-slate-300 bg-white px-2 py-1 text-xs text-slate-800 cursor-pointer"
              >
                <option value="" disabled>
                  -- Chọn mẫu dựng sẵn --
                </option>
                {PRESETS.map((seed) => (
                  <option key={seed.id} value={seed.id}>
                    {seed.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            {TEMPLATE_SLOT_DEFS.map((slot) => {
              const hasSlot =
                slot.type === 'field'
                  ? htmlContent.includes(slot.attribute)
                  : htmlContent.includes(slot.attribute);
              return (
                <button
                  key={slot.key}
                  type="button"
                  onClick={() => handleInsertSlot(slot.snippet)}
                  title={`Chèn ${slot.labelVi}`}
                  className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs transition-colors cursor-pointer ${
                    hasSlot
                      ? 'border border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                      : 'border border-slate-200 bg-slate-50 text-slate-700 hover:border-brand hover:bg-brand-50 hover:text-brand'
                  }`}
                >
                  <Plus size={12} />
                  <span>{slot.labelVi}</span>
                  {hasSlot && <CheckCircle2 size={12} className="text-emerald-600" />}
                </button>
              );
            })}
          </div>
        </div>

        {/* View Switcher: Code Editor vs Live Preview */}
        <div className="flex items-center justify-between border-b border-border pb-2">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setActiveTab('editor')}
              className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                activeTab === 'editor'
                  ? 'bg-ink text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              <Code2 size={14} /> Mã nguồn HTML / CSS
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('preview')}
              className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                activeTab === 'preview'
                  ? 'bg-ink text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              <Eye size={14} /> Xem trước thực tế
            </button>
          </div>

          <div className="flex items-center gap-3">
            {activeTab === 'preview' && (
              <div className="flex items-center gap-2 text-xs">
                <select
                  aria-label="Kiểu xem trước"
                  value={previewData}
                  onChange={(e) => setPreviewData(e.target.value as 'sample' | 'blank')}
                  className="rounded border border-slate-300 bg-white px-2 py-0.5 text-xs text-slate-800"
                >
                  <option value="sample">Dữ liệu ứng viên mẫu</option>
                  <option value="blank">Ô trống cho ứng viên</option>
                </select>
                <span className="text-slate-500">Ngôn ngữ:</span>
                <select
                  value={previewLanguage}
                  onChange={(e) => setPreviewLanguage(e.target.value as 'vi' | 'en')}
                  className="rounded border border-slate-300 bg-white px-2 py-0.5 text-xs text-slate-800"
                >
                  <option value="vi">Tiếng Việt</option>
                  <option value="en">English</option>
                </select>
              </div>
            )}
            <button
              type="button"
              onClick={handleResetToDefault}
              className="inline-flex items-center gap-1 text-xs text-slate-500 hover:text-ink cursor-pointer"
            >
              <RefreshCw size={12} /> Đặt lại mẫu gốc
            </button>
          </div>
        </div>

        {/* Content Body */}
        {activeTab === 'editor' ? (
          <div className="space-y-3">
            <div className="relative overflow-hidden rounded-xl border border-slate-800 bg-[#0f172a] shadow-inner">
              <div className="flex items-center justify-between border-b border-slate-800 bg-[#1e293b] px-4 py-2 text-xs text-slate-400">
                <span className="flex items-center gap-2 font-mono">
                  <FileText size={14} /> index.html ({htmlContent.length.toLocaleString('vi-VN')} ký tự)
                </span>
                <span className="text-[11px] text-slate-400">
                  CSS nhúng trong &lt;style&gt; • Hỗ trợ @page A4 (210 × 297mm)
                </span>
              </div>
              <textarea
                ref={textareaRef}
                value={htmlContent}
                onChange={(e) => setHtmlContent(e.target.value)}
                rows={18}
                spellCheck={false}
                className="w-full resize-y bg-[#0f172a] p-4 font-mono text-[13px] leading-6 text-slate-200 outline-none selection:bg-brand selection:text-white"
                placeholder="Nhập mã HTML và CSS tự chứa tại đây..."
              />
            </div>

            {/* Validation Checklist Box */}
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5 text-xs">
              <div className="font-semibold text-slate-700">Tiêu chuẩn kiểm định mẫu CV:</div>
              <ul className="mt-2 grid gap-1.5 sm:grid-cols-2">
                <li
                  className={`flex items-center gap-1.5 ${
                    validation.hasFullName ? 'text-emerald-700' : 'text-danger font-medium'
                  }`}
                >
                  {validation.hasFullName ? (
                    <CheckCircle2 size={13} className="text-emerald-600" />
                  ) : (
                    <AlertCircle size={13} />
                  )}
                  Có vị trí họ tên: data-cv-field="fullName"
                </li>
                <li
                  className={`flex items-center gap-1.5 ${
                    validation.sections.length > 0
                      ? 'text-emerald-700'
                      : 'text-danger font-medium'
                  }`}
                >
                  {validation.sections.length > 0 ? (
                    <CheckCircle2 size={13} className="text-emerald-600" />
                  ) : (
                    <AlertCircle size={13} />
                  )}
                  Có ít nhất 1 slot mục: data-cv-section="..."
                </li>
                <li
                  className={`flex items-center gap-1.5 ${
                    htmlContent.length <= 200000 ? 'text-emerald-700' : 'text-danger font-medium'
                  }`}
                >
                  <CheckCircle2 size={13} className="text-emerald-600" />
                  Dung lượng dưới 200,000 ký tự ({htmlContent.length} ký tự)
                </li>
                <li className="flex items-center gap-1.5 text-emerald-700">
                  <CheckCircle2 size={13} className="text-emerald-600" />
                  Không chứa script / iframe cấm
                </li>
              </ul>
              {validation.warnings.length > 0 && (
                <div className="mt-2 border-t border-slate-200 pt-2 text-slate-500">
                  <strong>Khuyến nghị:</strong> {validation.warnings.join(' • ')}
                </div>
              )}
            </div>
          </div>
        ) : (
          <div className="rounded-xl border border-slate-300 bg-[#e2e8f0] p-6 max-h-[70vh] overflow-auto flex flex-col items-center">
            <div className="mb-3 flex w-full max-w-[675px] items-center justify-between text-xs text-slate-600">
              <span className="font-medium">Bản xem trước A4 chuẩn in (Dữ liệu mẫu thực tế):</span>
              <span className="rounded bg-slate-200 px-2 py-0.5 text-[11px] font-mono">Tỷ lệ: 85% A4 (675 × 954px)</span>
            </div>
            <div
              style={{
                width: '675px',
                minHeight: '954px',
              }}
              className="relative flex justify-center shrink-0"
            >
              <div
                style={{
                  width: '794px',
                  minHeight: '1123px',
                  transform: 'scale(0.85)',
                  transformOrigin: 'top center',
                }}
                className="absolute top-0 rounded-xs bg-white shadow-[0_20px_50px_rgba(0,0,0,0.18),0_5px_15px_rgba(0,0,0,0.06)] ring-1 ring-slate-900/10"
              >
                <iframe
                  title="Preview Template"
                  srcDoc={renderedPreview}
                  sandbox="allow-same-origin"
                  style={{ width: '794px', minHeight: '1123px', height: '100%' }}
                  className="block border-0 bg-white"
                />
              </div>
            </div>
          </div>
        )}
        </>)}
      </form>
    </Modal>
  );
}
