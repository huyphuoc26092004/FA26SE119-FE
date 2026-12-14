import { useMemo, useState } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  ArrowRight,
} from 'lucide-react';
import { getResumeById, getResumeTemplates, deleteResume, setDefaultResume } from '../../services/candidateService';
import { toLanguageCode } from '../../services/candidateMappers';
import { ResumePaper } from '../../components/resume/ResumePaper';
import { renderTemplateWithResume } from '../../utils/resumeTemplateRender';
import { printResumeHtml } from '../../utils/printResume';
import { applyProfileToCv, getProfilePersonal } from '../../services/cvPersonalInfo';
import { ErrorState, Loading } from '../../components/ui';
import { useTranslation } from '../../i18n';
import { ProfileAlignmentSection } from './resume/ProfileAlignmentSection';
import { tagClass } from '../../components/ui/Tag';

// Short page-only strings that have no i18n key yet.
const copy = {
  vi: {
    pageLabel: 'Chi tiết CV',
    atsLine: (n: number) => `Điểm ATS ${n}.`,
    language: 'Ngôn ngữ',
    updated: 'Cập nhật',
    analyse: 'Phân tích & cải thiện bằng AI',
    assistant: 'Tư vấn với trợ lý AI',
    coverLetter: 'Tạo cover letter',
    downloadToast: (name: string) =>
      `Đã bắt đầu tải PDF của CV "${name}".`,
    downloading: 'Đang tải PDF…',
    downloadError: 'Không tải được PDF. Vui lòng thử lại.',
    confirmBeforeDownload: 'Hoàn tất và xác nhận CV trước khi tải PDF.',
    closeToast: 'Đóng thông báo',
    statusReady: 'Sẵn sàng ứng tuyển',
    statusDraft: 'Bản nháp',
    statusReview: 'Cần xem lại',
    primary: 'CV chính',
    setPrimary: 'Đặt làm CV chính',
    share: 'Chia sẻ',
    copied: 'Đã sao chép link',
    template: 'Mẫu CV',
    changeTemplate: 'Đổi mẫu trong trình chỉnh sửa',
    convertToTemplate: 'Chuyển sang mẫu của hệ thống',
    noTemplate: 'Chưa có mẫu CV nào đang bật để hiển thị CV này.',
    printHint: 'Mở hộp thoại in, chọn "Lưu dưới dạng PDF" để tải CV đúng như bản xem trước.',
    overall: 'Điểm ATS tổng thể',
    overallNote: 'Dựa trên đối sánh ngữ nghĩa và tiêu chuẩn bộ lọc ATS tuyển dụng.',
    excellent: 'Xuất sắc',
    needsWork: 'Cần tối ưu',
    deepAnalysis: 'Xem phân tích chuyên sâu',
    jobFit: 'So khớp với việc làm cụ thể',
    keywordTitle: 'Đối sánh từ khoá',
    sourceFile: 'Tệp nguồn tải lên',
    file: 'Tệp',
    size: 'Kích thước',
    extractedAt: 'Thời gian trích xuất',
    deleting: 'Đang xoá…',
  },
  en: {
    pageLabel: 'CV details',
    atsLine: (n: number) => `ATS score ${n}.`,
    language: 'Language',
    updated: 'Updated',
    analyse: 'Analyse & improve with AI',
    assistant: 'Ask the AI assistant',
    coverLetter: 'Create cover letter',
    downloadToast: (name: string) =>
      `The PDF download for "${name}" has started.`,
    downloading: 'Downloading PDF…',
    downloadError: 'Unable to download the PDF. Please try again.',
    confirmBeforeDownload: 'Finish and confirm the CV before downloading its PDF.',
    closeToast: 'Close notification',
    statusReady: 'Ready to apply',
    statusDraft: 'Draft',
    statusReview: 'Needs review',
    primary: 'Primary CV',
    setPrimary: 'Make primary',
    share: 'Share',
    copied: 'Link copied',
    template: 'Template',
    changeTemplate: 'Change template in the editor',
    convertToTemplate: 'Switch to a system template',
    noTemplate: 'No CV template is enabled to display this CV.',
    printHint: 'Opens the print dialog; choose "Save as PDF" to get the CV exactly as previewed.',
    overall: 'Overall ATS score',
    overallNote: 'Based on semantic matching and recruiter ATS screening standards.',
    excellent: 'Excellent',
    needsWork: 'Needs work',
    deepAnalysis: 'See in-depth analysis',
    jobFit: 'Compare with a specific job',
    keywordTitle: 'Keyword matching',
    sourceFile: 'Uploaded source file',
    file: 'File',
    size: 'Size',
    extractedAt: 'Extracted',
    deleting: 'Deleting…',
  },
};

const textLink =
  'inline-flex items-center gap-1 border-b border-current pb-px text-sm transition-colors duration-150 hover:text-brand cursor-pointer';

const primaryButton =
  'inline-flex min-h-11 items-center justify-center gap-3 rounded-full bg-ink px-6 py-2.5 text-sm font-medium text-white transition-colors duration-150 hover:bg-brand-800 disabled:pointer-events-none disabled:opacity-50 cursor-pointer';

/** Small heading with a dark rule, used in the side column. */
function AsideHead({ children }: { children: string }) {
  return <h2 className="border-b border-ink pb-2.5 text-[17px] font-normal text-ink">{children}</h2>;
}

export default function ResumeDetailsPage() {
  const { resumeId } = useParams<{ resumeId: string }>();
  const { t, isVietnamese } = useTranslation();
  const c = isVietnamese ? copy.vi : copy.en;
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  const { data: cv, isPending, isError } = useQuery({
    queryKey: ['resume', resumeId],
    queryFn: () => getResumeById(resumeId || ''),
    enabled: !!resumeId,
  });

  const deleteMutation = useMutation({
    mutationFn: () => deleteResume(resumeId || ''),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['resumes'] });
      navigate('/candidate/resumes');
    },
  });

  const setDefaultMutation = useMutation({
    mutationFn: () => setDefaultResume(resumeId || ''),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['resumes'] });
      queryClient.invalidateQueries({ queryKey: ['resume', resumeId] });
    },
  });

  const templatesQuery = useQuery({ queryKey: ['resume-templates'], queryFn: getResumeTemplates, staleTime: 5 * 60_000 });
  const template = templatesQuery.data?.find((tp) => tp.id === cv?.templateId) ?? templatesQuery.data?.[0];
  // Thông tin cá nhân hiển thị theo hồ sơ (nguồn chung) để mọi CV của ứng viên khớp nhau.
  const profileQuery = useQuery({ queryKey: ['profile-personal'], queryFn: getProfilePersonal, staleTime: 60_000 });
  const paperHtml = useMemo(
    () =>
      template && cv && profileQuery.data
        ? renderTemplateWithResume(template.htmlContent, applyProfileToCv(cv, profileQuery.data), { lang: toLanguageCode(cv.language) })
        : '',
    [template, cv, profileQuery.data],
  );

  if (isPending) return <Loading />;
  if (isError || !cv) return <ErrorState />;

  const handleShare = () => {
    navigator.clipboard?.writeText(window.location.href);
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 3000);
  };

  const ats = cv.atsBreakdown || {
    formatting: 92,
    keywords: 85,
    impactMetrics: 80,
    structure: 90,
    strengths: [
      'Cấu trúc hồ sơ rõ ràng, tương thích cao với hệ thống lọc ATS.',
      'Định dạng văn bản chuẩn dễ phân tích dữ liệu.',
    ],
    improvements: ['Bổ sung thêm định lượng kết quả và từ khóa chuyên sâu.'],
    matchedKeywords: cv.skills?.slice(0, 5) || ['React', 'TypeScript'],
    missingKeywords: ['CI/CD', 'Docker'],
  };

  const statusLabel =
    cv.status === 'Ready' ? c.statusReady : cv.status === 'Draft' ? c.statusDraft : c.statusReview;

  const scoreRows = [
    { label: t('resumes.atsFormatting'), value: ats.formatting },
    { label: t('resumes.atsKeywords'), value: ats.keywords },
    { label: t('resumes.atsImpact'), value: ats.impactMetrics },
    { label: t('resumes.atsStructure'), value: ats.structure },
  ];

  return (
    <div className="w-full max-w-[min(100%,90rem)] pb-[clamp(2rem,5vw,4rem)]">
      <Link to="/candidate/resumes" className={`${textLink} text-slate-600 hover:text-ink`}>
        <ArrowLeft size={14} aria-hidden="true" />
        {t('resumes.backToList')}
      </Link>

      {/* Headline */}
      <header className="mt-[clamp(1.75rem,3.5vw,2.5rem)]">
        <p className="text-sm text-brand">{c.pageLabel}</p>
        <h1 className="mt-[clamp(1.25rem,3vw,2rem)] break-words text-[clamp(2rem,4.4vw,3.75rem)] font-normal leading-[1.08] tracking-[-0.03em] text-ink">
          {cv.name}
          <span className="block text-brand">{c.atsLine(cv.atsScore)}</span>
        </h1>
        <p className="mt-[clamp(1.25rem,2.5vw,1.75rem)] max-w-[44rem] text-[clamp(1rem,1.3vw,1.125rem)] leading-8 text-slate-600">
          {cv.position} · {c.language}: {cv.language} · {c.updated} {cv.updatedAt}
        </p>

        <div className="mt-[clamp(1.75rem,3.5vw,2.5rem)] flex flex-wrap items-center gap-x-7 gap-y-4">
          <Link to={`/candidate/resumes/${cv.id}/analysis`} className={primaryButton}>
            {c.analyse}
            <ArrowRight size={16} aria-hidden="true" />
          </Link>
          <Link to={`/candidate/resumes/${cv.id}/edit`} className={`${textLink} text-[15px] text-ink`}>
            {t('resumes.editCv')}
          </Link>
          <button
            type="button"
            onClick={() => paperHtml && printResumeHtml(paperHtml, cv.name)}
            disabled={!paperHtml || cv.status !== 'Ready'}
            title={cv.status !== 'Ready' ? c.confirmBeforeDownload : c.printHint}
            className={`${textLink} text-[15px] text-ink disabled:cursor-not-allowed disabled:opacity-50`}
          >
            {t('resumes.downloadPdf')}
          </button>
          <Link to={`/candidate/assistant?cvId=${cv.id}`} className={`${textLink} text-[15px] text-ink`}>
            {c.assistant}
          </Link>
          <Link to={`/candidate/applications?cvId=${cv.id}`} className={`${textLink} text-[15px] text-ink`}>
            {c.coverLetter}
          </Link>
        </div>
      </header>

      {cv.status !== 'Ready' && <p className="mt-4 text-sm text-slate-600">{c.confirmBeforeDownload}</p>}

      {/* Meta row */}
      <section className="mt-[clamp(2.5rem,5vw,3.5rem)] flex flex-col gap-3 border-y border-t-ink border-b-border py-4 text-sm sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-baseline gap-x-5 gap-y-2">
          <span className={tagClass(cv.status === 'Ready' ? 'brand' : cv.status === 'Draft' ? 'warning' : 'info')}>{statusLabel}</span>
          {cv.isDefault ? (
            <span className="text-brand">{c.primary}</span>
          ) : (
            <button
              type="button"
              onClick={() => setDefaultMutation.mutate()}
              disabled={setDefaultMutation.isPending}
              className={`${textLink} text-brand hover:text-ink disabled:opacity-50`}
            >
              {c.setPrimary}
            </button>
          )}
          <span className="text-slate-500">ID: {cv.id}</span>
        </div>
        <div className="flex flex-wrap items-baseline gap-x-5 gap-y-2">
          <button type="button" onClick={handleShare} className={`${textLink} text-ink`}>
            {copiedLink ? c.copied : c.share}
          </button>
          <button
            type="button"
            onClick={() => setDeleteModalOpen(true)}
            className={`${textLink} text-danger hover:text-ink`}
          >
            {t('resumes.deleteCv')}
          </button>
        </div>
      </section>

      <div className="mt-[clamp(2rem,4vw,3rem)] grid gap-x-[clamp(2rem,4vw,4rem)] gap-y-14 xl:grid-cols-[minmax(0,1fr)_minmax(17rem,22rem)]">
        {/* CV document: dựng bằng đúng mẫu đã chọn trong trình tạo CV (có ảnh, ngày sinh) */}
        <div className="min-w-0 space-y-5">
          <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-2 print:hidden">
            <p className="text-[13px] text-slate-600">
              {c.template}: <span className="text-ink">{template?.name ?? '—'}</span>
            </p>
            <Link to={`/candidate/resumes/${cv.id}/edit`} className={`${textLink} text-slate-600 hover:text-ink`}>
              {cv.extractedMeta && !cv.templateId ? c.convertToTemplate : c.changeTemplate}
            </Link>
          </div>
          {templatesQuery.isPending || profileQuery.isPending ? (
            <Loading />
          ) : paperHtml ? (
            <div className="border border-border">
              <ResumePaper html={paperHtml} title={cv.name} showPageBreaks />
            </div>
          ) : (
            <p className="text-sm text-slate-600">{c.noTemplate}</p>
          )}
        </div>

        {/* ATS diagnostics */}
        <aside className="min-w-0 space-y-12">
          <section className="border-t border-ink pt-4">
            <div className="flex items-baseline justify-between gap-4">
              <p className="text-[13px] text-slate-600">{c.overall}</p>
              <span className={`text-[13px] ${cv.atsScore >= 80 ? 'text-brand' : 'text-warning'}`}>
                {cv.atsScore >= 80 ? c.excellent : c.needsWork}
              </span>
            </div>
            <p className="mt-2 text-[clamp(2.75rem,4vw,3.5rem)] font-normal leading-none tracking-[-0.02em] text-brand tabular-nums">
              {cv.atsScore}
            </p>
            <p className="mt-2.5 text-[13px] leading-6 text-slate-600">{c.overallNote}</p>

            <ul className="mt-5">
              {scoreRows.map((row) => (
                <li key={row.label} className="border-t border-border py-3 last:border-b">
                  <div className="flex justify-between gap-4 text-sm">
                    <span className="text-slate-600">{row.label}</span>
                    <span className="text-ink tabular-nums">{row.value}%</span>
                  </div>
                  <div className="mt-2 h-[2px] w-full bg-slate-200">
                    <div className="h-full bg-brand" style={{ width: `${row.value}%` }} />
                  </div>
                </li>
              ))}
            </ul>

            <div className="mt-5 flex flex-col items-start gap-2.5">
              <Link to={`/candidate/resumes/${cv.id}/analysis`} className={`${textLink} text-brand hover:text-ink`}>
                {c.deepAnalysis}
              </Link>
              <Link to={`/candidate/cv-job-fit?cvId=${cv.id}`} className={`${textLink} text-ink`}>
                {c.jobFit}
              </Link>
            </div>
          </section>

          <section>
            <AsideHead>{t('resumes.atsStrengths')}</AsideHead>
            <ul>
              {ats.strengths.map((str, i) => (
                <li key={i} className="border-b border-border py-3 text-sm leading-6 text-ink">
                  {str}
                </li>
              ))}
            </ul>
          </section>

          <section>
            <AsideHead>{t('resumes.atsImprovements')}</AsideHead>
            <ul>
              {ats.improvements.map((imp, i) => (
                <li key={i} className="border-b border-border py-3 text-sm leading-6 text-ink">
                  {imp}
                </li>
              ))}
            </ul>
          </section>

          <section>
            <AsideHead>{c.keywordTitle}</AsideHead>
            <div className="border-b border-border py-3">
              <p className="text-[13px] text-slate-600">
                {t('resumes.matchedKeywords')} ({ats.matchedKeywords.length})
              </p>
              <p className="mt-1.5 text-sm leading-6 text-brand">{ats.matchedKeywords.join(' · ')}</p>
            </div>
            <div className="border-b border-border py-3">
              <p className="text-[13px] text-slate-600">
                {t('resumes.missingKeywords')} ({ats.missingKeywords.length})
              </p>
              <p className="mt-1.5 text-sm leading-6 text-ink">{ats.missingKeywords.join(' · ')}</p>
            </div>
          </section>

          {cv.extractedMeta && (
            <section>
              <AsideHead>{c.sourceFile}</AsideHead>
              <dl className="text-sm">
                {[
                  { label: c.file, value: cv.extractedMeta.fileName },
                  { label: c.size, value: cv.extractedMeta.fileSize },
                  { label: c.extractedAt, value: cv.extractedMeta.extractedAt },
                ].map((row) => (
                  <div key={row.label} className="grid grid-cols-[7rem_minmax(0,1fr)] gap-4 border-b border-border py-2.5">
                    <dt className="text-slate-600">{row.label}</dt>
                    <dd className="break-words text-right text-ink">{row.value}</dd>
                  </div>
                ))}
              </dl>
            </section>
          )}
          <ProfileAlignmentSection resumeId={cv.id} ready={cv.status === 'Ready'} />
        </aside>
      </div>

      {/* Delete confirmation */}
      {deleteModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-ink/40 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-cv-title"
        >
          <div className="w-full max-w-md border border-border bg-canvas p-[clamp(1.5rem,4vw,2rem)]">
            <h3
              id="delete-cv-title"
              className="border-b border-ink pb-3 text-[1.375rem] font-normal tracking-[-0.01em] text-ink"
            >
              {t('resumes.deleteConfirmTitle')}
            </h3>
            <p className="mt-4 text-sm leading-6 text-slate-600">{t('resumes.deleteConfirmDesc')}</p>
            <div className="mt-7 flex flex-wrap items-center justify-end gap-x-6 gap-y-3">
              <button
                type="button"
                onClick={() => setDeleteModalOpen(false)}
                disabled={deleteMutation.isPending}
                className={`${textLink} text-ink disabled:opacity-50`}
              >
                {t('resumes.cancel')}
              </button>
              <button
                type="button"
                onClick={() => deleteMutation.mutate()}
                disabled={deleteMutation.isPending}
                className="inline-flex min-h-11 items-center justify-center rounded-full bg-danger px-6 py-2.5 text-sm font-medium text-white transition-colors hover:bg-red-800 disabled:opacity-50 cursor-pointer"
              >
                {deleteMutation.isPending ? c.deleting : t('resumes.deleteCv')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
