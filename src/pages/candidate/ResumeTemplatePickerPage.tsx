import { confirmJobDeadline } from '../../utils/jobDeadline';
import { templateLanguageLabel, templateLocale, templateSupportsLanguage } from '../../types/resumeTemplate';
import { useMemo, useState } from 'react';
import { ArrowLeft, ArrowRight, Briefcase, File, Folder, Image, Palette, ShieldCheck, Star, X } from 'lucide-react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { getJobById, getJobs, getResumeTemplates, getResumeTemplateRecommendations, getResumeTemplateSample, type CvTemplate } from '../../services/candidateService';
import { JOB_ACTIVITY_QUERY_KEY, getJobActivity } from '../../services/jobActivityService';
import { JobPicker, jobPickerCopy } from './cv-job-fit/JobPicker';
import { templateCategories, type TemplateCategory } from '../../utils/templateMatching';
import { ErrorState, Loading } from '../../components/ui';
import { ResumeTemplateThumbnail } from '../../components/resume/ResumeTemplateThumbnail';
import { TemplateLockBadge, TemplatePlanBadge, TemplatePlanNotice } from '../../components/resume/TemplatePlanNotice';
import { useTranslation } from '../../i18n';

// Short page-only strings that have no i18n key yet.
const copy = {
  vi: {
    back: 'CV của tôi',
    pageLabel: 'Tạo CV mới',
    jobQuestion: 'Bạn đã có việc',
    jobQuestionTail: 'muốn ứng tuyển chưa?',
    chooserIntro: 'Chọn cách bắt đầu phù hợp với bạn. Cả hai cách đều dẫn tới cùng một trình soạn CV, bạn đổi mẫu lúc nào cũng được.',
    hasJob: 'Có, chọn việc làm',
    hasJobDetail: 'Phân tích mô tả công việc và gợi ý mẫu CV phù hợp.',
    hasJobMeta: 'Mẫu hợp ngành được xếp trước · chức danh điền sẵn',
    hasJobCta: 'Chọn việc làm',
    noJob: 'Chưa, xem mẫu CV',
    noJobDetail: 'Xem các mẫu được dùng nhiều và tự điền CV.',
    noJobMeta: 'Mẫu tiếng Việt và tiếng Anh · xem trước trực tiếp',
    noJobCta: 'Xem mẫu CV',
    haveFile: 'Đã có sẵn file CV?',
    popular: 'Được dùng nhiều',
    changeChoice: 'Quay lại chọn cách tạo CV',
    headline: 'Chọn một mẫu.',
    subline: 'Đổi mẫu lúc nào cũng được.',
    intro: 'Bạn tự điền nội dung ở bên trái, bản CV bên phải cập nhật ngay khi bạn gõ. Muốn dùng file có sẵn thì',
    uploadLink: 'tải CV lên',
    all: 'Tất cả',
    vi: 'Tiếng Việt',
    en: 'English',
    count: (n: number) => `${n} mẫu`,
    use: 'Dùng mẫu này',
    plansRequired: 'Xem gói yêu cầu',
    blank: 'Bắt đầu với mẫu đầu tiên',
    empty: 'Chưa có mẫu CV nào đang bật.',
    noFilterResults: 'Không có mẫu CV phù hợp với bộ lọc đang chọn.',
    categoryLabel: 'Kiểu mẫu CV',
    error: 'Không tải được danh sách mẫu CV.',
    jdLabel: 'Tạo CV theo việc làm',
    jdHint: 'Chọn tin tuyển dụng bạn muốn ứng tuyển, các mẫu hợp ngành nghề của JD sẽ được xếp lên đầu và chức danh được điền sẵn.',
    jdClear: 'Bỏ chọn',
    jdMatches: (n: number) => `${n} mẫu phù hợp với JD`,
    jdNone: 'Chưa có mẫu dành riêng cho ngành này, các mẫu dưới đây vẫn dùng chung được.',
    jdBadge: 'Phù hợp JD',
    jdLoading: 'Đang tải việc làm…',
  },
  en: {
    back: 'My CVs',
    pageLabel: 'New CV',
    jobQuestion: 'Do you have a job',
    jobQuestionTail: 'you want to apply for?',
    chooserIntro: 'Pick the way to start that suits you. Both lead to the same CV editor, and you can switch templates any time.',
    hasJob: 'Yes, choose a job',
    hasJobDetail: 'Analyze the job description and get suitable CV templates.',
    hasJobMeta: 'Fitting templates first · job title prefilled',
    hasJobCta: 'Choose a job',
    noJob: 'Not yet, browse templates',
    noJobDetail: 'Browse frequently used templates and fill in your CV.',
    noJobMeta: 'Vietnamese and English templates · live preview',
    noJobCta: 'Browse templates',
    haveFile: 'Already have a CV file?',
    popular: 'Frequently used',
    changeChoice: 'Back to CV creation options',
    headline: 'Pick a template.',
    subline: 'You can switch any time.',
    intro: 'Fill in your details on the left and the CV on the right updates as you type. Already have a file?',
    uploadLink: 'Upload your CV',
    all: 'All',
    vi: 'Vietnamese',
    en: 'English',
    count: (n: number) => `${n} templates`,
    use: 'Use this template',
    plansRequired: 'View required plans',
    blank: 'Start with the first template',
    empty: 'No templates are enabled yet.',
    noFilterResults: 'No CV templates match the selected filters.',
    categoryLabel: 'CV template style',
    error: 'Could not load CV templates.',
    jdLabel: 'Build a CV for a job',
    jdHint: 'Pick the job posting you are applying to: templates that fit its field move to the top and the job title is prefilled.',
    jdClear: 'Clear',
    jdMatches: (n: number) => `${n} template${n === 1 ? '' : 's'} fit this JD`,
    jdNone: 'No template is made for this field yet; the general ones below still work.',
    jdBadge: 'Fits JD',
    jdLoading: 'Loading jobs…',
  },
};

type LangFilter = 'all' | 'vi' | 'en';
type CategoryFilter = 'all' | TemplateCategory;

const categoryFilters = [
  { key: 'all', vi: 'Tất cả mẫu', en: 'All templates', icon: Folder },
  { key: 'simple', vi: 'Đơn giản', en: 'Simple', icon: Star },
  { key: 'modern', vi: 'Hiện đại', en: 'Modern', icon: Palette },
  { key: 'single', vi: 'Một cột', en: 'One column', icon: File },
  { key: 'photo', vi: 'Có ảnh', en: 'With photo', icon: Image },
  { key: 'professional', vi: 'Chuyên nghiệp', en: 'Professional', icon: Briefcase },
  { key: 'ats', vi: 'ATS', en: 'ATS', icon: ShieldCheck },
] as const;

const textLink =
  'inline-flex items-center gap-1 border-b border-current pb-px text-sm transition-colors duration-150 hover:text-brand cursor-pointer';

export default function ResumeTemplatePickerPage() {
  const [params] = useSearchParams();
  const { isVietnamese } = useTranslation();
  const c = copy[isVietnamese ? 'vi' : 'en'];

  if (params.get('mode') === 'templates' || params.has('jobId')) return <ResumeTemplateCatalog />;

  const options = [
    { to: '/candidate/resumes/ai-builder', title: c.hasJob, detail: c.hasJobDetail, meta: c.hasJobMeta, cta: c.hasJobCta },
    { to: '/candidate/resumes/create?mode=templates', title: c.noJob, detail: c.noJobDetail, meta: c.noJobMeta, cta: c.noJobCta },
  ];

  return (
    <div className="w-full max-w-[min(100%,72rem)] pb-[clamp(2rem,5vw,4rem)]">
      <Link to="/candidate/resumes" className="inline-flex items-center gap-2 text-sm text-slate-600 hover:text-brand">
        <ArrowLeft size={15} aria-hidden="true" />
        {c.back}
      </Link>

      <header className="mt-6">
        <p className="text-sm text-brand">{c.pageLabel}</p>
        <h1 className="mt-[clamp(1.25rem,3vw,2rem)] text-[clamp(2.25rem,5vw,4.25rem)] font-normal leading-[1.08] tracking-[-0.03em] text-ink">
          {c.jobQuestion}
          <span className="block text-brand">{c.jobQuestionTail}</span>
        </h1>
        <p className="mt-[clamp(1.25rem,2.5vw,1.75rem)] max-w-[40rem] text-[clamp(1rem,1.3vw,1.125rem)] leading-8 text-slate-600">
          {c.chooserIntro}
        </p>
      </header>

      <ol className="mt-[clamp(2.5rem,5vw,3.75rem)] border-t border-border">
        {options.map(({ to, title, detail, meta, cta }, index) => (
          <li key={to} className="border-b border-border">
            <Link
              to={to}
              className="group grid grid-cols-[2.5rem_minmax(0,1fr)] gap-x-4 gap-y-4 py-[clamp(1.5rem,3vw,2.25rem)] sm:grid-cols-[4rem_minmax(0,1fr)_auto] sm:items-center"
            >
              <span className="pt-1.5 text-sm tabular-nums text-slate-400 sm:self-start">{String(index + 1).padStart(2, '0')}</span>
              <span className="min-w-0">
                <span className="block text-[clamp(1.5rem,2.6vw,2rem)] font-normal leading-tight tracking-[-0.02em] text-ink transition-colors duration-150 group-hover:text-brand">
                  {title}
                </span>
                <span className="mt-2 block max-w-[36rem] text-[15px] leading-7 text-slate-600">{detail}</span>
                <span className="mt-1 block text-sm text-slate-500">{meta}</span>
              </span>
              <span className="col-start-2 inline-flex w-fit items-center gap-2 rounded-full border border-ink px-5 py-2.5 text-sm font-medium text-ink transition-colors duration-150 group-hover:bg-ink group-hover:text-white sm:col-start-3">
                {cta}
                <ArrowRight size={15} aria-hidden="true" className="transition-transform duration-150 group-hover:translate-x-0.5" />
              </span>
            </Link>
          </li>
        ))}
      </ol>

      <p className="mt-8 text-[15px] text-slate-600">
        {c.haveFile}{' '}
        <Link to="/candidate/resumes/upload" className={`${textLink} text-[15px] text-ink`}>
          {c.uploadLink}
        </Link>
      </p>
    </div>
  );
}

function ResumeTemplateCatalog() {
  const { isVietnamese } = useTranslation();
  const c = copy[isVietnamese ? 'vi' : 'en'];
  const navigate = useNavigate();
  const [filter, setFilter] = useState<LangFilter>('all');
  const [category, setCategory] = useState<CategoryFilter>('all');
  const [lockedId, setLockedId] = useState<string>();
  const [searchParams, setSearchParams] = useSearchParams();
  const jobId = searchParams.get('jobId') ?? '';
  const selectJob = (id: string) => setSearchParams(id ? { mode: 'templates', jobId: id } : { mode: 'templates' }, { replace: true });

  const jobsQuery = useQuery({ queryKey: ['jobs'], queryFn: () => getJobs(), staleTime: 5 * 60_000 });
  const { data: activity } = useQuery({ queryKey: JOB_ACTIVITY_QUERY_KEY, queryFn: getJobActivity });
  // Việc mở từ trang chi tiết có thể không nằm trong 100 tin đầu: lấy riêng.
  const jobQuery = useQuery({ queryKey: ['job', jobId], queryFn: () => getJobById(jobId), enabled: Boolean(jobId), staleTime: 5 * 60_000 });
  const job = jobQuery.data ?? jobsQuery.data?.find((j) => j.id === jobId);
  const pickerJobs = useMemo(() => {
    const list = jobsQuery.data ?? [];
    return job && !list.some((j) => j.id === job.id) ? [job, ...list] : list;
  }, [jobsQuery.data, job]);

  const { data: templates = [], isLoading, error } = useQuery({
    queryKey: ['resume-templates', jobId || null],
    queryFn: () => jobId ? getResumeTemplateRecommendations(jobId) : getResumeTemplates(),
    refetchOnMount: 'always',
    refetchOnWindowFocus: 'always',
  });

  const shown = useMemo(
    () => templates.filter((template) => templateSupportsLanguage(template.language, filter)
        && (category === 'all' || templateCategories(template).has(category)))
      .map((template) => ({ template, score: template.careerMatchScore ?? 0 }))
      .sort((a, b) => b.score - a.score || b.template.usageCount - a.template.usageCount),
    [templates, filter, category],
  );
  const matchCount = shown.filter((s) => s.score > 0).length;

  const open = async (template: CvTemplate) => {
    if (!template.canUse) {
      setLockedId(template.id);
      return;
    }
    if ((jobId && !job) || !await confirmJobDeadline(job, isVietnamese)) return;
    navigate(`/candidate/resumes/create/${template.id}${job ? `?jobId=${encodeURIComponent(job.id)}` : ''}`);
  };

  if (isLoading) return <Loading />;
  if (error) return <ErrorState message={c.error} />;

  const filters: { key: LangFilter; label: string }[] = [
    { key: 'all', label: c.all },
    { key: 'vi', label: c.vi },
    { key: 'en', label: c.en },
  ];

  return (
    <div className="w-full pb-[clamp(2rem,5vw,4rem)]">
      <Link to="/candidate/resumes/create" className="inline-flex items-center gap-2 text-sm text-slate-600 hover:text-brand">
        <ArrowLeft size={15} aria-hidden="true" />
        {c.changeChoice}
      </Link>

      <header className="mt-6">
        <p className="text-sm text-brand">{c.pageLabel}</p>
        <h1 className="mt-[clamp(1.25rem,3vw,2rem)] text-[clamp(2.25rem,5vw,4.25rem)] font-normal leading-[1.08] tracking-[-0.03em] text-ink">
          {c.headline}
          <span className="block text-brand">{c.subline}</span>
        </h1>
        <p className="mt-[clamp(1.25rem,2.5vw,1.75rem)] max-w-[40rem] text-[clamp(1rem,1.3vw,1.125rem)] leading-8 text-slate-600">
          {c.intro}{' '}
          <Link to="/candidate/resumes/upload" className={`${textLink} text-[clamp(1rem,1.3vw,1.125rem)] text-ink`}>
            {c.uploadLink}
          </Link>
          .
        </p>
      </header>

      <section className="mt-[clamp(2rem,4vw,3rem)] grid gap-x-10 gap-y-4 border-t border-border pt-6 lg:grid-cols-[minmax(0,22rem)_minmax(0,28rem)] lg:items-end">
        <div>
          <p className="text-[15px] font-medium text-ink">{c.jdLabel}</p>
          <p className="mt-1 text-sm leading-6 text-slate-600">{c.jdHint}</p>
        </div>
        <div className="flex items-end gap-4">
          <div className="min-w-0 flex-1">
            {jobsQuery.isPending ? (
              <p className="py-2 text-sm text-slate-500">{c.jdLoading}</p>
            ) : (
              <JobPicker jobs={pickerJobs} selectedId={jobId} activity={activity} onSelect={selectJob} c={jobPickerCopy[isVietnamese ? 'vi' : 'en']} label={c.jdLabel} />
            )}
          </div>
          {jobId && (
            <button type="button" onClick={() => selectJob('')} className="inline-flex shrink-0 cursor-pointer items-center gap-1 pb-2.5 text-sm text-slate-500 hover:text-ink">
              <X size={14} aria-hidden="true" />
              {c.jdClear}
            </button>
          )}
        </div>
        {job && <p className="text-sm text-brand lg:col-span-2">{matchCount ? c.jdMatches(matchCount) : c.jdNone}</p>}
      </section>

      <div role="group" aria-label={c.categoryLabel}
        className="mt-[clamp(2rem,4vw,3rem)] flex max-w-full overflow-x-auto border-b border-border">
        {categoryFilters.map(({ key, vi, en, icon: Icon }) => (
          <button key={key} type="button" aria-pressed={category === key} onClick={() => setCategory(key)}
            className={`inline-flex shrink-0 cursor-pointer items-center gap-2 whitespace-nowrap border-b-2 px-3 pb-3 pt-1 text-sm transition-colors sm:px-4 ${
              category === key ? 'border-brand text-brand' : 'border-transparent text-slate-500 hover:text-ink'
            }`}>
            <Icon size={16} aria-hidden="true" />
            {isVietnamese ? vi : en}
          </button>
        ))}
      </div>

      <div className="mt-5 flex flex-wrap items-end justify-between gap-4 border-b border-border">
        <div role="tablist" className="flex gap-6">
          {filters.map((f) => (
            <button
              key={f.key}
              type="button"
              role="tab"
              aria-selected={filter === f.key}
              onClick={() => setFilter(f.key)}
              className={`-mb-px cursor-pointer border-b-2 pb-3 text-sm transition-colors ${
                filter === f.key ? 'border-ink text-ink' : 'border-transparent text-slate-500 hover:text-ink'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
        <p className="pb-3 text-sm text-slate-500">{c.count(shown.length)}</p>
      </div>

      {shown.length === 0 ? (
        <p className="mt-10 text-[15px] text-slate-600">{templates.length ? c.noFilterResults : c.empty}</p>
      ) : (
        <ul className="mt-8 grid gap-x-[clamp(1.25rem,2.5vw,2rem)] gap-y-10 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
          {shown.map(({ template, score }, index) => {
            const locale = templateLocale(template.language, filter === 'all' ? (isVietnamese ? 'vi' : 'en') : filter);
            return (
            <li key={template.id}>
              <button
                type="button"
                onClick={() => open(template)}
                className="group block w-full cursor-pointer text-left"
                aria-label={`${template.canUse ? c.use : c.plansRequired}: ${template.name}`}
              >
                <div className={`relative overflow-hidden border bg-white transition-colors group-hover:border-ink ${job && score > 0 ? 'border-brand' : 'border-border'}`}>
                  {job && score > 0 && (
                    <span className="absolute left-3 top-3 z-10 rounded-full bg-brand px-3 py-1 text-xs font-medium text-white">{c.jdBadge}</span>
                  )}
                  <div className="overflow-hidden">
                    <ResumeTemplateThumbnail {...template} language={locale} audience="candidate"
                      loadSample={() => getResumeTemplateSample(template.id, locale)} />
                  </div>
                  <span className="pointer-events-none absolute inset-x-4 bottom-4 inline-flex translate-y-2 items-center justify-center gap-2 rounded-full bg-ink px-5 py-2.5 text-sm font-medium text-white opacity-0 transition-all duration-150 group-hover:translate-y-0 group-hover:opacity-100 group-focus-visible:translate-y-0 group-focus-visible:opacity-100">
                    {template.canUse ? c.use : c.plansRequired}
                    <ArrowRight size={15} aria-hidden="true" />
                  </span>
                </div>
                <div className="mt-4 flex items-baseline gap-3">
                  <div className="min-w-0">
                    <p className="text-[15px] font-medium leading-6 text-ink group-hover:text-brand">{template.name}</p>
                    {template.canUse ? template.requiresPaidPlan && <TemplatePlanBadge vi={isVietnamese} /> : <TemplateLockBadge template={template} vi={isVietnamese} />}
                    {index < 3 && template.usageCount > 0 && <p className="mt-1 text-sm text-brand">{c.popular}</p>}
                    <p className="mt-1 text-sm text-slate-500">
                      {[template.careerPath, templateLanguageLabel(template.language, isVietnamese)].filter(Boolean).join(' · ')}
                    </p>
                  </div>
                </div>
              </button>
              {lockedId === template.id && !template.canUse && <TemplatePlanNotice template={template} vi={isVietnamese} />}
            </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
