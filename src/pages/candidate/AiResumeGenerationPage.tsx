import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, ArrowRight, Upload } from 'lucide-react';
import { AI_QUEUE_MUTATION, useCandidateAi } from '../../layouts/CandidateAiTasks';
import { JobCatalogPicker } from './jobs/JobCatalogPicker';
import { selectableJobs } from './cv-job-fit/jobSelection';
import { WorkflowGuide } from '../../components/common/WorkflowGuide';
import { ProfileIdentityNotice } from '../../components/resume/ProfileIdentityNotice';
import { missingIdentity, useCvIdentity } from '../../services/cvIdentity';
import { ResumeTemplateThumbnail } from '../../components/resume/ResumeTemplateThumbnail';
import { previewResumeWord, sampleDocumentResume } from '../../services/resumeWordService';
import { TemplateLockBadge, TemplatePlanBadge, TemplatePlanNotice } from '../../components/resume/TemplatePlanNotice';
import { JdSkillAssessment } from './resume-builder/JdSkillAssessment';
import { jdAssessmentFields, jdRubricTargets, readJdReview, saveJdReview, type JdReview } from './resume-builder/jdSkills';
import { useTranslation } from '../../i18n';
import { authErrorMessage } from '../../services/authService';
import { str, texts } from '../../services/candidateMappers';
import {
  analyzeGenerationJd, extractGenerationJd, getGeneration, getJobById, getJobs, selectGenerationTemplate,
  getSavedJobIds, getResumeTemplateSample, updateCandidateProfile,
} from '../../services/candidateService';

const fields = {
  job_level: ['Cấp bậc', 'Seniority'],
  required_experience: ['Kinh nghiệm yêu cầu', 'Required experience'],
  required_skills: ['Kỹ năng bắt buộc', 'Required skills'],
  preferred_skills: ['Kỹ năng ưu tiên', 'Preferred skills'],
  education: ['Học vấn', 'Education'],
  responsibilities: ['Trách nhiệm', 'Responsibilities'],
  technical_requirements: ['Yêu cầu kỹ thuật', 'Technical requirements'],
  soft_skills: ['Kỹ năng mềm', 'Soft skills'],
  other_requirements: ['Yêu cầu khác', 'Other requirements'],
} as const;

// Hàng đánh số 01–03, ngăn bằng đường kẻ mảnh như các trang ứng viên khác.
const row = 'grid min-w-0 grid-cols-[2.5rem_minmax(0,1fr)] gap-x-4 gap-y-4 border-b border-border py-[clamp(1.5rem,3vw,2rem)] md:grid-cols-[4rem_14rem_minmax(0,1fr)] md:gap-x-6';
const rowNum = 'pt-0.5 text-sm tabular-nums text-slate-400';
const rowLabel = 'text-[15px] font-medium text-ink';
const textLink =
  'inline-flex items-center gap-1 border-b border-current pb-px text-sm transition-colors duration-150 hover:text-brand cursor-pointer';
const primaryButton =
  'inline-flex min-h-11 items-center justify-center gap-3 rounded-full bg-ink px-6 py-2.5 text-sm font-medium text-white transition-colors duration-150 hover:bg-brand-800 disabled:pointer-events-none disabled:opacity-50 cursor-pointer';

export default function AiResumeGenerationPage() {
  const { isVietnamese: vi } = useTranslation();
  const tr = (viText: string, enText: string) => vi ? viText : enText;
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [params, setParams] = useSearchParams();
  const sessionId = params.get('session') ?? '';
  const [source, setSource] = useState<'job' | 'custom'>('job');
  const [jobId, setJobId] = useState(params.get('jobId') ?? '');
  const [jdText, setJdText] = useState('');
  const [language, setLanguage] = useState<'vi' | 'en'>(vi ? 'vi' : 'en');
  const [error, setError] = useState('');
  const [lockedId, setLockedId] = useState<string>();
  const [review, setReview] = useState<{ sessionId: string; data: JdReview; editing: boolean }>();
  const { busy } = useCandidateAi();
  // CV tạo theo JD lấy họ tên, ngày sinh, SĐT, email từ hồ sơ; thiếu thì bước tạo CV bị BE từ chối,
  // nên chặn ngay từ đầu để không tốn lượt AI phân tích JD.
  const account = useCvIdentity();
  const missing = missingIdentity(account.data, vi ? 'vi' : 'en');
  const jobList = useQuery({ queryKey: ['jobs', 'explore-catalog'], queryFn: () => getJobs({ allPages: true }), enabled: source === 'job' && !sessionId });
  const savedJobs = useQuery({
    queryKey: ['savedJobs'],
    queryFn: getSavedJobIds,
    enabled: source === 'job' && !sessionId,
  });
  const selectedJob = useQuery({ queryKey: ['generation-job', jobId], queryFn: () => getJobById(jobId), enabled: !!jobId && source === 'job' && !sessionId });
  const session = useQuery({
    queryKey: ['resume-generation', sessionId],
    queryFn: () => getGeneration(sessionId),
    enabled: !!sessionId,
    retry: false,
    refetchOnMount: 'always',
    refetchOnWindowFocus: 'always',
  });
  const analyzed = session.data;
  const analyzedJobId = analyzed?.jobId;
  const analyzedJob = useQuery({
    queryKey: ["job", analyzedJobId],
    queryFn: () => getJobById(analyzedJobId!),
    enabled: Boolean(analyzedJobId && !analyzed?.resumeId),
  });
  const { required: requiredSkills, optional: optionalSkills, languages } = jdAssessmentFields({
    catalog: analyzedJobId ? analyzedJob.data?.skills ?? [] : undefined,
    storedRequired: analyzedJob.data?.requiredSkills,
    analyzedRequired: texts(analyzed?.analysis.required_skills),
    analyzedPreferred: texts(analyzed?.analysis.preferred_skills),
  });
  const hasAssessment = requiredSkills.length > 0 || optionalSkills.length > 0 || languages.length > 0;
  const savedReview = useMemo(() => sessionId ? readJdReview(sessionId) : undefined, [sessionId]);
  const currentReview = review?.sessionId === sessionId ? review : undefined;
  const previousReview = currentReview?.data ?? savedReview?.review;
  const needsReview = hasAssessment && (currentReview ? currentReview.editing : !savedReview || savedReview.needsConfirmation);
  const canChooseTemplate = !needsReview && (!analyzedJobId || !analyzedJob.isLoading);
  const targetTitle = analyzedJob.data?.title.trim() || str(analyzed?.analysis.job_title).trim();
  const builderState = previousReview && !needsReview ? { jdSkillReview: { sessionId, data: previousReview } } : undefined;

  const findJobs = useMutation({
    mutationFn: (targetPosition: string) => updateCandidateProfile({ targetPosition }),
    onSuccess: (updated) => {
      queryClient.setQueryData(["profile"], updated);
      void queryClient.invalidateQueries({ queryKey: ["jobRecommendations"], refetchType: "none" });
      navigate("/candidate/jobs?tab=recommended&basis=CAREER_PROFILE");
    },
  });

  const extract = useMutation({
    mutationFn: extractGenerationJd,
    onSuccess: (text) => setJdText(text),
    onError: (cause) => setError(authErrorMessage(cause, tr('Không đọc được tệp JD.', 'Could not read the JD file.'))),
  });
  const analyze = useMutation({
    mutationKey: AI_QUEUE_MUTATION,
    mutationFn: analyzeGenerationJd,
    onSuccess: (result) => {
      queryClient.setQueryData(["resume-generation", result.id], result);
      setParams({ session: result.id });
    },
    onError: (cause) => setError(authErrorMessage(cause, tr('Không phân tích được JD.', 'Could not analyze the job description.'))),
  });
  const choose = useMutation({
    mutationFn: (templateId: string) => selectGenerationTemplate(sessionId, templateId),
    onSuccess: (_, templateId) => {
      const next = new URLSearchParams({ generation: sessionId });
      navigate(`/candidate/resumes/create/${templateId}?${next}`, { state: builderState });
    },
    onError: (cause) => setError(authErrorMessage(cause, tr('Không chọn được mẫu CV.', 'Could not select the CV template.'))),
  });
  const jobs = useMemo(() => selectableJobs(jobList.data ?? [], undefined, selectedJob.data), [jobList.data, selectedJob.data]);
  const savedIds = useMemo(() => new Set(savedJobs.data), [savedJobs.data]);
  const selectJob = jobs.find(job => job.id === jobId);
  const jobLabel = tr('Công việc', 'Job');

  const canAnalyze = !missing.length && !busy && !analyze.isPending && !extract.isPending;
  const analyzeJob = (id: string) => {
    if (!canAnalyze) return;
    setError("");
    setJobId(id);
    analyze.mutate({ language, jobId: id });
  };
  const stepHeading = analyze.isPending ? "jd-analyzing"
    : analyzed && !analyzedJob.isLoading
      ? (needsReview && !analyzed.resumeId ? "jd-skill-title" : "jd-template-title")
      : undefined;
  useEffect(() => {
    if (stepHeading) document.getElementById(stepHeading)?.focus();
  }, [stepHeading]);
  const guidance = [
    tr("Chọn tin tuyển dụng hoặc nhập JD", "Choose a posting or enter a JD"),
    tr("Xem yêu cầu công việc", "Review the job requirements"),
    tr("Tự đánh giá kỹ năng theo rubric", "Rate your skills using the rubric"),
    tr("Chọn mẫu và tạo CV", "Choose a template and build your CV"),
  ];
  const sourceOptions = [
    { key: 'job' as const, label: tr('Việc làm có sẵn', 'Existing job'), hint: tr('Chọn từ tin tuyển dụng trên hệ thống', 'Pick a posting on the platform') },
    { key: 'custom' as const, label: tr('JD của bạn', 'Your own JD'), hint: tr('Tải tệp hoặc dán nội dung JD', 'Upload a file or paste the JD') },
  ];
  const langOptions = [
    { key: 'vi' as const, label: 'Tiếng Việt' },
    { key: 'en' as const, label: 'English' },
  ];

  return (
    <main className="w-full max-w-[min(100%,72rem)] pb-[clamp(2rem,5vw,4rem)]">
      <Link to="/candidate/resumes" className="inline-flex items-center gap-2 text-sm text-slate-600 hover:text-brand">
        <ArrowLeft size={15} aria-hidden="true" />
        {tr('CV của tôi', 'My CVs')}
      </Link>

      <header className="mt-6">
        <p className="text-sm text-brand">{tr('Tạo CV mới', 'New CV')}</p>
        <h1 className="mt-[clamp(1.25rem,3vw,2rem)] text-[clamp(2.25rem,5vw,4.25rem)] font-normal leading-[1.08] tracking-[-0.03em] text-ink">
          {tr('Tạo CV theo', 'Build a CV for')}
          <span className="block text-brand">{tr('mô tả công việc.', 'a job description.')}</span>
        </h1>
        <p className="mt-[clamp(1.25rem,2.5vw,1.75rem)] max-w-[40rem] text-[clamp(1rem,1.3vw,1.125rem)] leading-8 text-slate-600">
          {sessionId
            ? tr('Đây là các yêu cầu đọc được từ JD. Chọn một mẫu bên dưới để bắt đầu soạn CV.', 'These are the requirements read from the JD. Pick a template below to start your CV.')
            : tr('Chọn tin tuyển dụng hoặc dán JD của bạn. Hệ thống đọc yêu cầu công việc rồi xếp các mẫu CV hợp nhất lên đầu.', 'Pick a job posting or paste your own JD. The requirements are read and the best-fitting CV templates are ranked first.')}
        </p>
      </header>

      <ProfileIdentityNotice
        className="mt-8"
        missing={missing}
        lang={vi ? 'vi' : 'en'}
        action={vi ? 'tạo CV theo JD' : 'build a CV from a job description'}
      />

      {error && <p role="alert" className="mt-8 whitespace-pre-line border-y border-danger/30 py-3 text-sm text-danger">{error}</p>}

      {!sessionId && !analyze.isPending && <WorkflowGuide title={tr("Các bước tạo CV theo JD", "How to build a CV from a job description")} steps={guidance} />}

      {analyze.isPending ? (
        <section aria-busy="true" className="mt-10 border-t border-border pt-6">
          <h2 id="jd-analyzing" tabIndex={-1} className="scroll-mt-6 text-2xl text-ink outline-none">{tr("Đang phân tích JD…", "Analyzing the job description…")}</h2>
          {source === "job" && selectJob && <p className="mt-2 text-sm text-slate-600">{selectJob.title}</p>}
        </section>
      ) : !sessionId ? (
        <form className="mt-[clamp(2.5rem,5vw,3.75rem)] border-t border-border" onSubmit={event => {
          event.preventDefault();
          if (source !== "custom" || !canAnalyze || !jdText.trim()) return;
          setError("");
          analyze.mutate({ language, jdText: jdText.trim() });
        }}>
          {/* 01 Nguồn JD */}
          <div className={row} role="radiogroup" aria-labelledby="jd-source-label">
              <span className={rowNum}>01</span>
              <span id="jd-source-label" className={rowLabel}>{tr('Nguồn mô tả công việc', 'Job description source')}</span>
            <div className="grid gap-3 sm:grid-cols-2 col-start-2 md:col-start-3">
              {sourceOptions.map(option => (
                <label key={option.key} className={`cursor-pointer border-b-2 pb-3 transition-colors ${source === option.key ? 'border-ink' : 'border-border hover:border-slate-400'}`}>
                  <input type="radio" name="jd-source" className="sr-only" checked={source === option.key} onChange={() => { setSource(option.key); setError(''); }} />
                  <span className={`flex items-center gap-2.5 text-[15px] font-medium ${source === option.key ? 'text-ink' : 'text-slate-500'}`}>
                    <span aria-hidden="true" className={`grid size-4 place-items-center rounded-full border ${source === option.key ? 'border-brand' : 'border-slate-400'}`}>
                      {source === option.key && <span className="size-2 rounded-full bg-brand" />}
                    </span>
                    {option.label}
                  </span>
                  <span className="mt-1 block pl-[1.625rem] text-sm text-slate-500">{option.hint}</span>
                </label>
              ))}
            </div>
          </div>

          {/* 02 Ngôn ngữ CV */}
          <div className={row} role="radiogroup" aria-labelledby="cv-language-label">
              <span className={rowNum}>02</span>
              <span id="cv-language-label" className={rowLabel}>{tr('Ngôn ngữ CV', 'CV language')}</span>
            <div className="flex gap-6 col-start-2 md:col-start-3">
              {langOptions.map(option => (
                <label key={option.key} className={`-mb-px cursor-pointer border-b-2 pb-2 text-[15px] transition-colors ${language === option.key ? 'border-ink text-ink' : 'border-transparent text-slate-500 hover:text-ink'}`}>
                  <input type="radio" name="cv-language" className="sr-only" checked={language === option.key} onChange={() => setLanguage(option.key)} />
                  {option.label}
                </label>
              ))}
            </div>
          </div>

          {/* 03 Công việc hoặc nội dung JD */}
          <div className={row}>
            <span className={rowNum}>03</span>
            <span className={rowLabel}>{source === 'job' ? jobLabel : tr('Nội dung JD', 'JD content')}</span>
            <div className={source === "job" ? "col-span-full min-w-0" : "min-w-0 col-start-2 md:col-start-3"}>
              {source === 'job' ? (
                <div className="space-y-4">
                  {!canAnalyze && <p role="status" className="text-sm text-slate-600">
                    {missing.length > 0 ? tr("Bổ sung hồ sơ cá nhân để tiếp tục.", "Complete your personal profile to continue.")
                      : tr("Đang có tác vụ AI chạy. Hãy đợi tác vụ hoàn tất.", "An AI task is running. Wait for it to finish.")}
                  </p>}
                  {selectJob && <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-4">
                    <span className="text-sm text-ink">{selectJob.title}</span>
                    <button type="button" className={primaryButton} disabled={!canAnalyze} onClick={() => analyzeJob(selectJob.id)}>
                      {tr("Phân tích JD này", "Analyze this JD")} <ArrowRight size={15} aria-hidden="true" />
                    </button>
                  </div>}
                  {savedJobs.isError && (
                    <button type="button" className={`${textLink} text-danger`} onClick={() => void savedJobs.refetch()}>
                      {tr('Không tải được danh sách đã lưu. Thử lại', 'Could not load saved jobs. Retry')}
                    </button>
                  )}
                  {(jobList.isLoading && jobs.length === 0) ? (
                    <p role="status" className="py-4 text-sm text-slate-500">{tr("Đang tải việc làm…", "Loading jobs…")}</p>
                  ) : (
                    <JobCatalogPicker jobs={jobs} savedIds={savedIds} disabled={!canAnalyze} onSelect={analyzeJob} />
                  )}
                  {jobList.isError && <button type="button" className={`${textLink} text-danger`} onClick={() => void jobList.refetch()}>{tr('Không tải được danh sách. Thử lại', 'Could not load jobs. Retry')}</button>}
                </div>
              ) : (
                <div className="space-y-5">
                  <label className="flex cursor-pointer flex-wrap items-center gap-x-4 gap-y-2 border border-dashed border-slate-300 px-4 py-4 text-sm transition-colors hover:border-ink">
                    <Upload size={16} aria-hidden="true" className="text-slate-500" />
                    <span className="text-ink">{extract.isPending ? tr('Đang đọc tệp…', 'Extracting text…') : tr('Tải JD lên', 'Upload a JD')}</span>
                    <span className="text-slate-500">{tr('PDF hoặc DOCX, tối đa 10 MB', 'PDF or DOCX, up to 10 MB')}</span>
                    <input type="file" className="sr-only" accept=".pdf,.docx" disabled={extract.isPending || analyze.isPending} onChange={event => {
                      const file = event.target.files?.[0];
                      event.target.value = '';
                      if (file) { setError(''); extract.mutate(file); }
                    }} />
                  </label>
                  {extract.isPending && <p role="status" className="sr-only">{tr('Đang đọc tệp…', 'Extracting text…')}</p>}
                  <label className="block">
                    <span className="text-sm text-slate-600">{tr('Dán hoặc chỉnh sửa nội dung JD trước khi phân tích', 'Paste or edit the JD before analysis')}</span>
                    <textarea className="mt-2 w-full resize-y border border-border bg-white px-4 py-3 text-sm leading-6 text-ink outline-none transition-colors focus:border-ink" rows={12} required maxLength={30_000} value={jdText} onChange={event => setJdText(event.target.value)} />
                    <span className="mt-1 block text-right text-xs tabular-nums text-slate-400">{jdText.length.toLocaleString()} / 30.000</span>
                  </label>
                </div>
              )}
            </div>
          </div>

          {source === "custom" && (
            <div className="pt-8 md:pl-[5.5rem]">
              <button type="submit" className={primaryButton} disabled={!canAnalyze || !jdText.trim()}>
                {tr("Phân tích JD", "Analyze JD")} <ArrowRight size={16} aria-hidden="true" />
              </button>
            </div>
          )}
        </form>
      ) : (
        <section className="mt-[clamp(2.5rem,5vw,3.75rem)]">
          <button type="button" className={`${textLink} text-ink`} onClick={() => { setError(''); findJobs.reset(); setParams({}); }}>
            <ArrowLeft size={14} aria-hidden="true" />
            {tr('Đổi mô tả công việc', 'Change job description')}
          </button>
          {session.isPending && <p role="status" className="mt-6 text-sm text-slate-500">{tr('Đang tải bản phân tích…', 'Loading the analysis…')}</p>}
          {session.isError && <p role="alert" className="mt-6 text-sm text-danger">{authErrorMessage(session.error, tr('Không tải được phiên tạo CV.', 'Could not load the CV session.'))}</p>}
          {analyzed && <>
            <div className="mt-6 border-t border-border pt-6">
              <p className="text-sm text-brand">{tr('Yêu cầu công việc', 'Job requirements')}</p>
              <h2 className="mt-2 text-[clamp(1.5rem,2.6vw,2rem)] font-normal leading-tight tracking-[-0.02em] text-ink">{str(analyzed.analysis.job_title) || tr('Yêu cầu công việc', 'Job requirements')}</h2>
              {str(analyzed.analysis.company) && <p className="mt-1 text-[15px] text-slate-600">{str(analyzed.analysis.company)}</p>}
              <details className="mt-4 text-sm">
                <summary className="cursor-pointer text-brand hover:text-ink">{tr("Xem các yêu cầu đã phân tích", "View the analyzed requirements")}</summary>
                <dl className="mt-3 border-t border-border">
                  {Object.entries(fields).map(([key, label]) => {
                    const value = Array.isArray(analyzed.analysis[key]) ? texts(analyzed.analysis[key]).join(' · ') : str(analyzed.analysis[key]);
                    return value ? (
                      <div key={key} className="grid gap-1 border-b border-border py-4 text-sm md:grid-cols-[14rem_minmax(0,1fr)] md:gap-6">
                        <dt className="text-slate-500">{label[vi ? 0 : 1]}</dt>
                        <dd className="leading-6 text-ink">{value}</dd>
                      </div>
                    ) : null;
                  })}
                </dl>
              </details>
              <details className="mt-4 text-sm">
                <summary className="cursor-pointer text-brand hover:text-ink">{tr('Xem JD dùng để phân tích', 'View the analyzed JD')}</summary>
                <p className="mt-3 max-w-[48rem] whitespace-pre-wrap leading-6 text-slate-600">{analyzed.jdText}</p>
              </details>
            </div>

            {!analyzed.resumeId && analyzedJob.isLoading && <p role="status" className="mt-6 text-sm text-slate-600">{tr("Đang tải kỹ năng của JD…", "Loading job skills…")}</p>}
            {!analyzed.resumeId && !analyzedJob.isLoading && needsReview && (
              <JdSkillAssessment
                key={analyzed.id}
                required={requiredSkills}
                optional={optionalSkills}
                rubricTargets={jdRubricTargets([...requiredSkills, ...optionalSkills], analyzedJob.data?.skillProficiencyAnalysis)}
                languages={languages}
                cvLanguage={analyzed.language}
                jobId={analyzedJobId}
                targetTitle={targetTitle}
                previous={previousReview}
                findingJobs={findJobs.isPending}
                findJobsError={findJobs.isError ? authErrorMessage(findJobs.error, tr("Không cập nhật được vị trí mục tiêu.", "Could not update your target position.")) : undefined}
                onFindJobs={() => { if (targetTitle) findJobs.mutate(targetTitle); }}
                onContinue={(data) => {
                  saveJdReview(analyzed.id, data);
                  setReview({ sessionId: analyzed.id, data, editing: false });
                }}
              />
            )}
            {!analyzed.resumeId && canChooseTemplate && previousReview && hasAssessment && (
              <button type="button" className={textLink + " mt-6 text-brand"} onClick={() => setReview({ sessionId: analyzed.id, data: previousReview, editing: true })}>
                {tr("Sửa kỹ năng và ngoại ngữ", "Edit skills and languages")}
              </button>
            )}
            {(analyzed.resumeId || canChooseTemplate) && <>
            <div className="mt-[clamp(2.5rem,5vw,3.75rem)] flex flex-wrap items-end justify-between gap-4 border-b border-border pb-3">
              <h2 id="jd-template-title" tabIndex={-1} className="scroll-mt-6 text-[clamp(1.5rem,2.6vw,2rem)] font-normal leading-tight tracking-[-0.02em] text-ink outline-none">{tr('Chọn mẫu CV đề xuất', 'Choose a recommended CV template')}</h2>
              {!analyzed.resumeId && analyzed.templates.length > 0 && (
                <p className="text-sm text-slate-500">{tr(`${analyzed.templates.length} mẫu phù hợp`, `${analyzed.templates.length} matching templates`)}</p>
              )}
            </div>
            {analyzed.resumeId ? (
              <Link className={`${primaryButton} mt-6`} to={`/candidate/resumes/${analyzed.resumeId}/edit?generation=${analyzed.id}`}>
                {tr('Mở CV đã tạo', 'Open generated CV')}
                <ArrowRight size={16} aria-hidden="true" />
              </Link>
            ) : <>
              {analyzed.templateId && analyzed.templates.some((t) => t.id === analyzed.templateId && t.canUse) && (
                <Link className={`${textLink} mt-6 text-ink`} state={builderState} to={`/candidate/resumes/create/${analyzed.templateId}?${new URLSearchParams({ generation: analyzed.id })}`}>
                  {tr('Tiếp tục soạn với mẫu đã chọn', 'Continue with the selected template')}
                  <ArrowRight size={14} aria-hidden="true" />
                </Link>
              )}
              {analyzed.templates.length === 0 && <p role="status" className="text-sm text-slate-600">{tr('Không còn mẫu phù hợp. Hãy phân tích lại JD.', 'No recommended templates are still available. Analyze the JD again.')}</p>}
              <ul className="mt-8 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                {analyzed.templates.map((template, index) => (
                  <li key={template.id} className="min-w-0 rounded-xl border border-border bg-surface p-4">
                    <div className="relative">
                      {index === 0 && <span className="absolute left-3 top-3 z-10 rounded-full bg-brand px-3 py-1 text-xs font-medium text-white">{tr("Hợp nhất", "Best fit")}</span>}
                      {analyzed.templateId === template.id && <span className="absolute right-3 top-3 z-10 rounded-full border border-ink bg-white px-3 py-1 text-xs font-medium text-ink">{tr("Đã chọn", "Selected")}</span>}
                      <ResumeTemplateThumbnail {...template} audience="candidate" loadSample={() => getResumeTemplateSample(template.id)}
                      loadDocument={() => previewResumeWord(template.id, sampleDocumentResume(template.language), template.language)} />
                    </div>
                    <h3 className="mt-3 text-lg font-medium">{template.name}</h3>
                    {template.canUse ? template.requiresPaidPlan && <TemplatePlanBadge vi={vi} /> : <TemplateLockBadge template={template} vi={vi} />}
                    {template.description && <p className="mt-1 text-sm text-slate-600">{template.description}</p>}
                    <button type="button" className={primaryButton + " mt-3"} disabled={choose.isPending} onClick={() => {
                      setError('');
                      if (template.canUse) choose.mutate(template.id);
                      else setLockedId(template.id);
                    }}>
                      {template.canUse ? tr('Dùng mẫu này', 'Use this template') : tr('Xem gói yêu cầu', 'View required plans')}
                    </button>
                    {lockedId === template.id && !template.canUse && <TemplatePlanNotice template={template} vi={vi} />}
                  </li>
                ))}
              </ul>
            </>}
            </>}
          </>}
        </section>
      )}
    </main>
  );
}
