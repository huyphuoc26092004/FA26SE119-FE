import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useBlocker } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowLeft,
  CheckCircle2,
  AlertCircle,
  Plus,
  Sparkles,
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

interface TemplateEditorProps {
  template: ResumeTemplateAdmin | null; // null: tạo mới, có giá trị: sửa
  /** Trang danh sách mẫu để quay lại (Huỷ / sau khi lưu). */
  backTo: string;
  onCancel: () => void;
  onSave: (payload: ResumeTemplateInput) => Promise<void>;
  isSaving: boolean;
  initialHtmlContent?: string;
  initialName?: string;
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
  initialHtmlContent,
  initialName,
}: TemplateEditorProps) {
  const isEditing = Boolean(template);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  // Form states
  const [name, setName] = useState(template?.name ?? initialName ?? '');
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

  // Preview states
  const [previewLanguage, setPreviewLanguage] = useState<'vi' | 'en'>(language);
  const [previewData, setPreviewData] = useState<'sample' | 'blank'>('sample');

  // Có thay đổi chưa lưu không: so với ảnh chụp lúc mở form.
  const snapshot = JSON.stringify([name, careerPath, language, description, active, trialEnabled, tierCodes, effectiveHtml]);
  const initialSnapshot = useRef(snapshot);
  const isDirty = snapshot !== initialSnapshot.current;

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

  // Rendered preview HTML
  const renderedPreview = useMemo(
    () =>
      previewData === 'sample'
        ? renderTemplateWithSampleData(effectiveHtml, previewLanguage)
        : renderTemplateWithResume(effectiveHtml, {}, { lang: previewLanguage, placeholders: true }),
    [effectiveHtml, previewLanguage, previewData]
  );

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

  const handleSubmit = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (isSaving) return;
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
              {isEditing ? `Sửa mẫu: ${template?.name}` : 'Tạo mẫu CV mới'}
            </h1>
          </div>
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
            <span className="text-xs">
              {validation.isValid ? (
                <span className="flex items-center gap-1.5 font-medium text-emerald-700">
                  <CheckCircle2 size={15} aria-hidden="true" /> Bố cục hợp lệ ({validation.sections.length} mục)
                </span>
              ) : (
                <span className="flex items-center gap-1.5 font-medium text-danger">
                  <AlertCircle size={15} aria-hidden="true" /> {validation.errors[0]}
                </span>
              )}
            </span>
            {isDirty && <span className="text-xs text-slate-500">Chưa lưu</span>}
            <button type="button" onClick={onCancel} disabled={isSaving} className={outlineButton}>
              Huỷ
            </button>
            <button type="submit" disabled={isSaving || !validation.isValid || !name.trim()} className={primaryButton}>
              {isSaving ? 'Đang lưu…' : isEditing ? 'Lưu thay đổi' : active ? 'Tạo và bật mẫu' : 'Lưu bản nháp'}
            </button>
          </div>
        </div>
      </div>

      <div className="mt-8 grid gap-x-10 gap-y-10 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        {/* Cột trái: thông tin + thiết kế */}
        <div className="min-w-0 space-y-10">
          <section className="space-y-5">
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
                </select>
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

          <section className="space-y-5">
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
            </fieldset>
          </section>

          {mode === 'design' && design && (
            <section className="space-y-5">
              {sectionHead('Thiết kế', 'Chọn bố cục, màu, phông chữ và các mục. Bản xem trước bên cạnh cập nhật ngay.')}
              {presetSelect(true)}
              <TemplateDesignForm design={design} lang={language} onChange={setDesign} />
            </section>
          )}

          {mode === 'code' && (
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
              <div>
                <p className="mb-2 flex items-center gap-2 text-xs font-medium text-slate-600">
                  <Sparkles size={14} className="text-brand" aria-hidden="true" /> Chèn nhanh vị trí dữ liệu CV
                </p>
                <div className="flex flex-wrap gap-2">
                  {TEMPLATE_SLOT_DEFS.map((slot) => {
                    const hasSlot = htmlContent.includes(slot.attribute);
                    return (
                      <button
                        key={slot.key}
                        type="button"
                        onClick={() => handleInsertSlot(slot.snippet)}
                        title={`Chèn ${slot.labelVi}`}
                        className={`inline-flex cursor-pointer items-center gap-1.5 rounded-md px-2.5 py-1 text-xs transition-colors ${
                          hasSlot
                            ? 'border border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                            : 'border border-slate-200 bg-slate-50 text-slate-700 hover:border-brand hover:bg-brand-50 hover:text-brand'
                        }`}
                      >
                        <Plus size={12} aria-hidden="true" />
                        <span>{slot.labelVi}</span>
                        {hasSlot && <CheckCircle2 size={12} className="text-emerald-600" aria-hidden="true" />}
                      </button>
                    );
                  })}
                </div>
              </div>
              <div className="overflow-hidden rounded-xl border border-slate-800 bg-[#0f172a]">
                <div className="flex items-center justify-between border-b border-slate-800 bg-[#1e293b] px-4 py-2 text-xs text-slate-400">
                  <span className="flex items-center gap-2 font-mono">
                    <FileText size={14} aria-hidden="true" /> index.html ({htmlContent.length.toLocaleString('vi-VN')} / 200.000 ký tự)
                  </span>
                </div>
                <textarea
                  ref={textareaRef}
                  value={htmlContent}
                  onChange={(e) => setHtmlContent(e.target.value)}
                  rows={24}
                  spellCheck={false}
                  aria-label="Mã HTML của mẫu"
                  className="w-full resize-y bg-[#0f172a] p-4 font-mono text-[13px] leading-6 text-slate-200 outline-none selection:bg-brand selection:text-white"
                  placeholder="Nhập mã HTML và CSS tự chứa tại đây..."
                />
              </div>
              {(validation.errors.length > 0 || validation.warnings.length > 0) && (
                <ul className="space-y-1 text-xs">
                  {validation.errors.map((err) => (
                    <li key={err} className="flex items-start gap-1.5 text-danger">
                      <AlertCircle size={13} className="mt-0.5 shrink-0" aria-hidden="true" /> {err}
                    </li>
                  ))}
                  {validation.warnings.map((w) => (
                    <li key={w} className="text-slate-500">Khuyến nghị: {w}</li>
                  ))}
                </ul>
              )}
            </section>
          )}
        </div>

        {/* Cột phải: xem trước A4, dính khi cuộn */}
        <aside className="min-w-0 xl:sticky xl:top-28 xl:max-h-[calc(var(--vh100,100vh)-8rem)] xl:self-start xl:overflow-y-auto">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <span className="text-[13px] text-slate-600">Xem trước A4</span>
            {previewControls}
          </div>
          <div className="rounded-lg bg-slate-200/70 p-4">
            <A4Preview html={renderedPreview} />
          </div>
        </aside>
      </div>
    </form>
  );
}
