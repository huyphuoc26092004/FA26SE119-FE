import { useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery } from '@tanstack/react-query';
import { ArrowUpRight, FileText } from 'lucide-react';
import { AI_QUEUE_MUTATION, useCandidateAi } from '../../layouts/CandidateAiTasks';
import { Button } from '../../components/ui';
import { boxedPicker, JobPicker, jobPickerCopy } from './cv-job-fit/JobPicker';
import { selectableJobs } from './cv-job-fit/jobSelection';
import { ResumePaper } from '../../components/resume/ResumePaper';
import { renderTemplateWithSampleData } from '../../utils/resumeTemplatePreview';
import { useTranslation } from '../../i18n';
import { authErrorMessage } from '../../services/authService';
import { str, texts } from '../../services/candidateMappers';
import type { JobActivity } from '../../services/jobActivityService';
import {
  analyzeGenerationJd, extractGenerationJd, getGeneration, getJobById, getJobs, selectGenerationTemplate,
  getSavedJobIds,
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

const control = 'w-full rounded-control border border-border bg-surface px-3.5 py-2.5 text-sm text-ink';

export default function AiResumeGenerationPage() {
  const { isVietnamese: vi } = useTranslation();
  const tr = (viText: string, enText: string) => vi ? viText : enText;
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const sessionId = params.get('session') ?? '';
  const [source, setSource] = useState<'job' | 'custom'>('job');
  const [jobId, setJobId] = useState(params.get('jobId') ?? '');
  const [jdText, setJdText] = useState('');
  const [language, setLanguage] = useState<'vi' | 'en'>(vi ? 'vi' : 'en');
  const [error, setError] = useState('');
  const { busy } = useCandidateAi();
  const jobList = useQuery({ queryKey: ['jobs', 'explore-catalog'], queryFn: () => getJobs({ allPages: true }), enabled: source === 'job' && !sessionId });
  const savedJobs = useQuery({
    queryKey: ['savedJobs'],
    queryFn: getSavedJobIds,
    enabled: source === 'job' && !sessionId,
  });
  const selectedJob = useQuery({ queryKey: ['generation-job', jobId], queryFn: () => getJobById(jobId), enabled: !!jobId && source === 'job' && !sessionId });
  const session = useQuery({ queryKey: ['resume-generation', sessionId], queryFn: () => getGeneration(sessionId), enabled: !!sessionId, retry: false });
  const analyzed = session.data;

  const extract = useMutation({
    mutationFn: extractGenerationJd,
    onSuccess: (text) => setJdText(text),
    onError: (cause) => setError(authErrorMessage(cause, tr('Không đọc được tệp JD.', 'Could not read the JD file.'))),
  });
  const analyze = useMutation({
    mutationKey: AI_QUEUE_MUTATION,
    mutationFn: analyzeGenerationJd,
    onSuccess: (result) => {
      setParams({ session: result.id });
    },
    onError: (cause) => setError(authErrorMessage(cause, tr('Không phân tích được JD.', 'Could not analyze the job description.'))),
  });
  const choose = useMutation({
    mutationFn: (templateId: string) => selectGenerationTemplate(sessionId, templateId),
    onSuccess: (_, templateId) => {
      const next = new URLSearchParams({ generation: sessionId });
      navigate(`/candidate/resumes/create/${templateId}?${next}`);
    },
    onError: (cause) => setError(authErrorMessage(cause, tr('Không chọn được mẫu CV.', 'Could not select the CV template.'))),
  });
  const jobs = useMemo(() => selectableJobs(jobList.data ?? [], undefined, selectedJob.data), [jobList.data, selectedJob.data]);
  const savedIds = useMemo(() => new Set(savedJobs.data), [savedJobs.data]);
  const activity = useMemo<JobActivity>(() => ({
    saved: jobs.filter((job) => savedIds.has(job.id)).map((job) => ({ job, status: 'saved', isSaved: true })),
    savedIds: Array.from(savedIds),
    applied: [],
    appliedIds: [],
  }), [jobs, savedIds]);
  const selectJob = jobs.find(job => job.id === jobId);
  const jobLabel = tr('Công việc', 'Job');

  return (
    <main className="w-full max-w-6xl pb-12">
      <Link to="/candidate/resumes" className="text-sm text-brand underline underline-offset-4">{tr('CV của tôi', 'My CVs')}</Link>
      <h1 className="mt-5 text-3xl font-medium text-ink sm:text-4xl">{tr('Tạo CV theo mô tả công việc', 'Create a CV for a job description')}</h1>
      {error && <p role="alert" className="mt-4 whitespace-pre-line text-sm text-danger">{error}</p>}
      {!sessionId ? (
        <form className="mt-7 max-w-3xl space-y-5" onSubmit={event => {
          event.preventDefault();
          if (busy || analyze.isPending || extract.isPending || (source === 'job' ? !selectJob : !jdText.trim())) return;
          setError('');
          analyze.mutate({ language, ...(source === 'job' ? { jobId } : { jdText: jdText.trim() }) });
        }}>
          <fieldset className="flex flex-wrap gap-3">
            <legend className="mb-2 text-sm font-medium text-ink">{tr('Nguồn mô tả công việc', 'Job description source')}</legend>
            <label className="rounded-lg border border-border px-4 py-3 text-sm"><input type="radio" className="mr-2" checked={source === 'job'} onChange={() => { setSource('job'); setError(''); }} />{tr('Việc làm có sẵn', 'Existing job')}</label>
            <label className="rounded-lg border border-border px-4 py-3 text-sm"><input type="radio" className="mr-2" checked={source === 'custom'} onChange={() => { setSource('custom'); setError(''); }} />{tr('JD của bạn', 'Custom JD')}</label>
          </fieldset>
          {source === 'job' ? (
            <div className="space-y-3">
              <div className="max-w-xl">
                <p className="text-sm text-slate-600">{jobLabel}</p>
                {savedJobs.isError && (
                  <button type="button" className="mt-2 text-sm text-danger underline" onClick={() => void savedJobs.refetch()}>
                    {tr('Không tải được danh sách đã lưu. Thử lại', 'Could not load saved jobs. Retry')}
                  </button>
                )}
                <div className={`mt-1.5 ${boxedPicker}`}>
                  {(jobList.isLoading && jobs.length === 0) || savedJobs.isLoading ? (
                    <p role="status" className="flex h-11 items-center rounded-lg border border-border bg-white px-4 text-sm text-slate-500">
                      {tr('Đang tải việc làm…', 'Loading jobs…')}
                    </p>
                  ) : (
                    <JobPicker jobs={jobs} activity={activity} selectedId={jobId} onSelect={setJobId} c={vi ? jobPickerCopy.vi : jobPickerCopy.en} label={jobLabel} />
                  )}
                </div>
              </div>
              {jobList.isError && <button type="button" className="text-sm text-danger underline" onClick={() => void jobList.refetch()}>{tr('Không tải được danh sách. Thử lại', 'Could not load jobs. Retry')}</button>}
              {selectJob && (
                <section className="rounded-xl border border-border bg-surface">
                  <div className="flex flex-wrap items-start justify-between gap-4 p-4 sm:p-5">
                    <div className="min-w-0 flex-1">
                      <h2 className="flex items-center gap-2 text-xs font-medium text-brand">
                        <FileText size={15} aria-hidden="true" />
                        {tr('Tin tuyển dụng đã chọn', 'Selected job posting')}
                      </h2>
                      <h3 className="mt-1.5 break-words text-lg font-medium leading-snug text-ink">{selectJob.title}</h3>
                      <p className="mt-1 text-sm leading-6 text-slate-600">
                        {[selectJob.company, selectJob.location, selectJob.salary].filter(Boolean).join(' · ')}
                      </p>
                    </div>
                    <Link
                      to={`/candidate/jobs/${selectJob.id}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex min-h-10 shrink-0 items-center gap-2 rounded-full border border-border px-4 text-sm font-medium text-ink hover:border-brand hover:text-brand"
                    >
                      {tr('Xem chi tiết công việc', 'View job details')}
                      <ArrowUpRight size={15} aria-hidden="true" />
                    </Link>
                  </div>
                  <div className="border-t border-border px-4 py-3.5 sm:px-5">
                    <h4 className="text-sm font-medium text-ink">{tr('Trích đoạn mô tả công việc', 'Job description excerpt')}</h4>
                    <p className="mt-1 line-clamp-3 break-words text-sm leading-6 text-slate-600">
                      {selectJob.description || tr('Tin tuyển dụng chưa có trích đoạn để xem trước.', 'This posting has no preview excerpt.')}
                    </p>
                    <p className="mt-2 text-xs leading-5 text-slate-600">
                      {tr('Trích từ tin tuyển dụng', 'Excerpt from the job posting')}
                      {selectJob.externalSource?.sourceName && ` · ${selectJob.externalSource.sourceName}`}.
                      {' '}{tr('AI sẽ phân tích nội dung đầy đủ của tin này.', 'AI will analyze the full posting.')}
                    </p>
                  </div>
                </section>
              )}
            </div>
          ) : (
            <div className="space-y-3">
              <label className="block space-y-1 text-sm"><span>{tr('Tải JD lên (PDF hoặc DOCX, tối đa 10 MB)', 'Upload a JD (PDF or DOCX, up to 10 MB)')}</span>
                <input type="file" className={control} accept=".pdf,.docx" disabled={extract.isPending || analyze.isPending} onChange={event => {
                  const file = event.target.files?.[0];
                  event.target.value = '';
                  if (file) { setError(''); extract.mutate(file); }
                }} />
              </label>
              {extract.isPending && <p role="status" className="text-sm">{tr('Đang đọc tệp…', 'Extracting text…')}</p>}
              <label className="block space-y-1 text-sm"><span>{tr('Dán hoặc chỉnh sửa nội dung JD trước khi phân tích', 'Paste or edit the JD before analysis')}</span>
                <textarea className={control} rows={12} required maxLength={30_000} value={jdText} onChange={event => setJdText(event.target.value)} />
              </label>
            </div>
          )}
          <label className="block max-w-xs space-y-1 text-sm"><span>{tr('Ngôn ngữ CV', 'CV language')}</span>
            <select className={control} value={language} onChange={event => setLanguage(event.target.value === 'en' ? 'en' : 'vi')}>
              <option value="vi">Tiếng Việt</option><option value="en">English</option>
            </select>
          </label>
          <Button type="submit" disabled={busy || analyze.isPending || extract.isPending || (source === 'job' ? !selectJob : !jdText.trim())}>
            {analyze.isPending ? tr('Đang phân tích JD và xếp hạng mẫu…', 'Analyzing the JD and ranking templates…') : tr('Phân tích JD', 'Analyze JD')}
          </Button>
        </form>
      ) : (
        <section className="mt-7 space-y-5">
          <button type="button" className="text-sm text-brand underline underline-offset-4" onClick={() => { setError(''); setParams({}); }}>
            {tr('Đổi mô tả công việc', 'Change job description')}
          </button>
          {session.isPending && <p role="status" className="text-sm">{tr('Đang tải bản phân tích…', 'Loading the analysis…')}</p>}
          {session.isError && <p role="alert" className="text-sm text-danger">{authErrorMessage(session.error, tr('Không tải được phiên tạo CV.', 'Could not load the CV session.'))}</p>}
          {analyzed && <>
            <div className="rounded-xl border border-border bg-surface p-5">
              <h2 className="text-xl font-medium text-ink">{str(analyzed.analysis.job_title) || tr('Yêu cầu công việc', 'Job requirements')}</h2>
              {str(analyzed.analysis.company) && <p className="mt-1 text-sm text-slate-600">{str(analyzed.analysis.company)}</p>}
              <dl className="mt-4 grid gap-4 text-sm sm:grid-cols-2">
                {Object.entries(fields).map(([key, label]) => {
                  const value = Array.isArray(analyzed.analysis[key]) ? texts(analyzed.analysis[key]).join(' · ') : str(analyzed.analysis[key]);
                  return value ? <div key={key}><dt className="font-medium">{label[vi ? 0 : 1]}</dt><dd className="mt-1 text-slate-600">{value}</dd></div> : null;
                })}
              </dl>
              <details className="mt-4 text-sm"><summary className="cursor-pointer text-brand">{tr('Xem JD dùng để phân tích', 'View the analyzed JD')}</summary><p className="mt-2 whitespace-pre-wrap text-slate-600">{analyzed.jdText}</p></details>
            </div>
            <h2 className="text-2xl font-medium text-ink">{tr('Chọn mẫu CV đề xuất', 'Choose a recommended CV template')}</h2>
            {analyzed.resumeId ? (
              <Link className="text-sm text-brand underline" to={`/candidate/resumes/${analyzed.resumeId}/edit?generation=${analyzed.id}`}>
                {tr('Mở CV đã tạo', 'Open generated CV')}
              </Link>
            ) : <>
              {analyzed.templates.length === 0 && <p role="status" className="text-sm text-slate-600">{tr('Không còn mẫu phù hợp. Hãy phân tích lại JD.', 'No recommended templates are still available. Analyze the JD again.')}</p>}
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                {analyzed.templates.map(template => (
                  <article key={template.id} className="min-w-0 rounded-xl border border-border bg-surface p-4">
                    <ResumePaper html={renderTemplateWithSampleData(template.htmlContent, analyzed.language)} title={template.name} className="max-h-72 overflow-hidden" />
                    <h3 className="mt-3 text-lg font-medium">{template.name}</h3>
                    {template.description && <p className="mt-1 text-sm text-slate-600">{template.description}</p>}
                    <Button className="mt-3" disabled={choose.isPending} onClick={() => { setError(''); choose.mutate(template.id); }}>
                      {tr('Dùng mẫu này', 'Use this template')}
                    </Button>
                  </article>
                ))}
              </div>
            </>}
          </>}
        </section>
      )}
    </main>
  );
}
