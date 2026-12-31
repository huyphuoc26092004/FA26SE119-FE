import { RoadmapSkillGroups } from './learning-path/RoadmapSkillGroups';
import { confirmJobDeadline } from '../../utils/jobDeadline';
import { AI_QUEUE_MUTATION, useCandidateAi, useRegisterAiTask } from '../../layouts/CandidateAiTasks';
import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowRight, Loader2 } from 'lucide-react';
import {
  enqueueLearningPath,
  getLearningPathById,
  getLatestLearningPath,
  setLearningNodeStatus,
  type LearningPathNode,
} from '../../services/skillPathService';
import { getJobById, getJobs } from '../../services/candidateService';
import { JOB_ACTIVITY_QUERY_KEY, getJobActivity } from '../../services/jobActivityService';
import { Loading } from '../../components/ui';
import { useTranslation } from '../../i18n';
import { FeatureList, LearningPathStart, RecentPaths } from './learning-path/LearningPathStart';
import { LearningPathView } from './learning-path/LearningPathView';
import { DeadlineFit } from '../../components/jobs/DeadlineFit';
import { ErrorLine, RoadmapBuildError, skillPathCopy } from './SkillAssessmentPage';

const copy = {
  vi: {
    crumbGroup: 'Phát triển',
    crumbPage: 'Lộ trình học',
    heroA: 'Lộ trình học theo việc làm.',
    heroB: 'Không cần CV, không cần làm bài.',
    intro: 'Chọn việc làm bạn muốn hướng tới. Hệ thống đọc kỹ năng trong JD, so với hồ sơ nghề nghiệp của bạn rồi lập lộ trình học kèm tài liệu cho từng kỹ năng.',
    jobTitle: 'Việc làm mục tiêu',
    jobLabel: 'Việc làm',
    pickFirst: 'Chọn một việc làm, hoặc bấm “Tạo lộ trình học” ở trang Khám phá việc làm.',
    browse: 'Mở Khám phá việc làm',
    pathTitle: 'Lộ trình học',
    create: 'Tạo lộ trình học',
    rebuild: 'Tạo lại lộ trình',
    noPath: 'Chưa có lộ trình cho việc này.',
    noPathNote: 'Tạo lộ trình cần gói AI trả phí hoặc đủ token đã mua.',
    creating: 'Việc này có thể mất vài phút. Bạn có thể chuyển trang, hệ thống sẽ báo khi xong.',
    testLink: 'Muốn biết chính xác mình yếu kỹ năng nào? Làm bài đánh giá kỹ năng',
    testSub: 'Câu hỏi theo JD; lộ trình sau bài đánh giá chỉ gồm kỹ năng bạn chưa đạt.',
    testCta: 'Làm bài đánh giá',
    change: 'Đổi việc làm',
    viewJd: 'Xem JD',
    creatingTitle: 'Đang tạo lộ trình học…',
    progressTitle: 'Tiến độ lộ trình',
    progressLine: (done: number, total: number, hours: number) => `${done}/${total} kỹ năng đã xong${hours ? ` · ${hours} giờ` : ''}`,
  },
  en: {
    crumbGroup: 'Growth',
    crumbPage: 'Learning path',
    heroA: 'A learning path for a job.',
    heroB: 'No CV or test needed.',
    intro: 'Choose the job you are aiming for. The system reads the skills in the JD, compares them with your career profile and builds a learning path with resources for each skill.',
    jobTitle: 'Target job',
    jobLabel: 'Job',
    pickFirst: 'Choose a job, or press “Create learning path” on the Job discovery page.',
    browse: 'Open Job discovery',
    pathTitle: 'Learning path',
    create: 'Create learning path',
    rebuild: 'Rebuild path',
    noPath: 'No learning path for this job yet.',
    noPathNote: 'Creating a path requires a paid AI plan or enough purchased tokens.',
    creating: 'This can take a few minutes. You can leave this page; we will let you know when it is done.',
    testLink: 'Want to know exactly which skills are weak? Take the skill assessment',
    testSub: 'Questions from the JD; a path built after the test only covers the skills you missed.',
    testCta: 'Take the assessment',
    change: 'Change job',
    viewJd: 'View JD',
    creatingTitle: 'Building learning path…',
    progressTitle: 'Path progress',
    progressLine: (done: number, total: number, hours: number) => `${done}/${total} skills done${hours ? ` · ${hours} hours` : ''}`,
  },
};

const primaryButton =
  'inline-flex min-h-11 items-center justify-center gap-3 rounded-full bg-ink px-6 py-2.5 text-sm font-medium text-white transition-colors duration-150 hover:bg-brand-800 disabled:pointer-events-none disabled:opacity-50 cursor-pointer';
const textLink =
  'inline-flex items-center gap-1 border-b border-current pb-px text-sm transition-colors duration-150 hover:text-brand cursor-pointer disabled:pointer-events-none disabled:opacity-40';

/**
 * Lộ trình học lập thẳng từ JD của một việc làm (không CV, không bài đánh giá).
 * Mở từ nút "Tạo lộ trình học" ở Khám phá việc làm: ?jobId=…&build=1 tự tạo nếu việc đó chưa có lộ trình.
 */
export default function LearningPathPage() {
  const { isVietnamese } = useTranslation();
  const c = isVietnamese ? copy.vi : copy.en;
  const sc = isVietnamese ? skillPathCopy.vi : skillPathCopy.en;
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();
  const jobId = searchParams.get('jobId') ?? '';
  const autoBuild = searchParams.get('build') === '1';
  const roadmapId = searchParams.get('roadmapId');
  const pastedMode = searchParams.get('source') === 'pasted';
  const [pastedJd, setPastedJd] = useState('');
  const [pastedTitle, setPastedTitle] = useState('');
  const [pastedTaskId, setPastedTaskId] = useState('');
  const ai = useCandidateAi();
  const registerAiTask = useRegisterAiTask();

  const jobsQuery = useQuery({ queryKey: ['jobs'], queryFn: () => getJobs() });
  const { data: activity } = useQuery({ queryKey: JOB_ACTIVITY_QUERY_KEY, queryFn: getJobActivity });
  const { data: job } = useQuery({ queryKey: ['job', jobId], queryFn: () => getJobById(jobId), enabled: !!jobId });

  // Cùng khoá với trang Đánh giá kỹ năng khi không dùng CV, nên hai trang thấy cùng một lộ trình.
  const pathKey = roadmapId ? ['learningPath', 'result', roadmapId] : ['learningPath', jobId, ''];
  const pathQuery = useQuery({ queryKey: pathKey, queryFn: () => roadmapId ? getLearningPathById(roadmapId) : getLatestLearningPath(jobId, ''), enabled: !!jobId || !!roadmapId });
  const path = pathQuery.data ?? null;

  const buildPath = useMutation({
    mutationKey: AI_QUEUE_MUTATION,
    mutationFn: () => enqueueLearningPath({ jobId }),
    onSuccess: registerAiTask,
  });
  const buildPastedPath = useMutation({
    mutationKey: AI_QUEUE_MUTATION,
    mutationFn: () => enqueueLearningPath({ jdText: pastedJd.trim(), targetJobTitle: pastedTitle.trim() || undefined }),
    onSuccess: (task) => {
      setPastedTaskId(task.id);
      registerAiTask(task);
    },
  });
  useEffect(() => {
    const done = ai.completed;
    if (!pastedMode || !pastedTaskId || done?.id !== pastedTaskId || !done.result_id) return;
    setSearchParams({ roadmapId: done.result_id });
  }, [ai.completed, pastedMode, pastedTaskId, setSearchParams]);
  const buildingPath = buildPath.isPending || (ai.active?.kind === 'ROADMAP' && ai.active.job_id === jobId);
  const nodeStatus = useMutation({
    mutationFn: ({ nodeId, status }: { nodeId: string; status: LearningPathNode['status'] }) => setLearningNodeStatus(path!.id, nodeId, status),
    onSuccess: (data) => queryClient.setQueryData(pathKey, data),
  });

  // Bấm "Tạo lộ trình học" ở Khám phá việc làm: tạo ngay một lần nếu việc này chưa có lộ trình.
  const requestBuildPath = async () => {
    if (job && await confirmJobDeadline(job, isVietnamese)) buildPath.mutate();
  };
  const autoBuilt = useRef('');
  useEffect(() => {
    if (!autoBuild || !jobId || !job || !pathQuery.isSuccess || pathQuery.data || ai.busy) return;
    if (autoBuilt.current === jobId) return;
    autoBuilt.current = jobId;
    void confirmJobDeadline(job, isVietnamese).then((confirmed) => {
      if (confirmed && autoBuilt.current === jobId) buildPath.mutate();
    });
  }, [autoBuild, jobId, job, pathQuery.isSuccess, pathQuery.data, ai.busy, buildPath, isVietnamese]);

  const clearJob = () => {
    const next = new URLSearchParams(searchParams);
    ['jobId', 'build', 'roadmapId', 'source'].forEach((key) => next.delete(key));
    setSearchParams(next);
  };

  // Trạng thái chưa chọn việc: chọn ở danh sách rồi bấm "Tạo lộ trình" (tự tạo nếu việc đó chưa có lộ trình).
  const startPath = (id: string, hasPath: boolean) => {
    const next = new URLSearchParams(searchParams);
    next.set('jobId', id);
    next.delete('roadmapId');
    if (hasPath) next.delete('build');
    else next.set('build', '1');
    setSearchParams(next);
  };

  return (
    <div className="w-full max-w-[min(100%,84rem)] pb-[clamp(2rem,5vw,4rem)]">
      <nav className="flex flex-wrap items-baseline gap-1.5 text-[13px] text-slate-600">
        <span>{c.crumbGroup}</span>
        <span>/</span>
        <span className="text-brand">{c.crumbPage}</span>
      </nav>

      <header className="mt-3">
        <h1 className="max-w-[52rem] text-balance text-[clamp(2rem,3.2vw,2.875rem)] font-normal leading-[1.12] tracking-[-0.03em] text-ink">
          {c.heroA} <span className="text-brand">{c.heroB}</span>
        </h1>
        <p className="mt-3 max-w-[40rem] text-[15px] leading-7 text-slate-600">{c.intro}</p>
      </header>

      {!jobId && !roadmapId && (
        <div className="mt-6 flex gap-4">
          <button type="button" aria-pressed={!pastedMode} className={textLink} onClick={clearJob}>
            {isVietnamese ? 'Chọn việc làm' : 'Choose a job'}
          </button>
          <button type="button" aria-pressed={pastedMode} className={textLink} onClick={() => setSearchParams({ source: 'pasted' })}>
            {isVietnamese ? 'Dán JD trực tiếp' : 'Paste a job description'}
          </button>
        </div>
      )}
      {!jobId && !roadmapId ? pastedMode ? (
        <div className="mt-6 grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(17rem,21rem)]">
          <section className="space-y-4">
            <label className="block text-sm text-ink">
              {isVietnamese ? 'Vị trí mục tiêu (tùy chọn)' : 'Target job title (optional)'}
              <input className="mt-2 block w-full border-0 border-b border-ink bg-transparent py-3 text-base outline-none focus:border-brand"
                maxLength={255} value={pastedTitle} onChange={(event) => setPastedTitle(event.target.value)} />
            </label>
            <label className="block text-sm text-ink">
              {isVietnamese ? 'Mô tả công việc' : 'Job description'}
              <textarea className="mt-2 block w-full resize-y border-0 border-b border-ink bg-transparent py-3 text-[15px] leading-7 outline-none focus:border-brand" rows={8}
                maxLength={50_000} value={pastedJd} onChange={(event) => setPastedJd(event.target.value)}
                placeholder={isVietnamese ? 'Dán JD (ít nhất 30 ký tự)' : 'Paste a JD (at least 30 characters)'} />
            </label>
            <button type="button" className={primaryButton}
              disabled={pastedJd.trim().length < 30 || ai.busy || buildPastedPath.isPending}
              onClick={() => buildPastedPath.mutate()}>
              {c.create} <ArrowRight size={15} aria-hidden="true" />
            </button>
            {pastedTaskId && ai.active?.id === pastedTaskId && <p role="status" className="text-sm text-slate-600">{c.creating}</p>}
            <RoadmapBuildError error={buildPastedPath.error} c={sc} vi={isVietnamese} />
          </section>
          <aside><FeatureList vi={isVietnamese} /><RecentPaths vi={isVietnamese} jobs={jobsQuery.data ?? []} /></aside>
        </div>
      ) : (
        <LearningPathStart
          jobs={jobsQuery.data ?? []}
          jobsLoading={jobsQuery.isPending}
          activity={activity}
          busy={ai.busy}
          vi={isVietnamese}
          onCreate={startPath}
        />
      ) : (
      <div className="mt-[clamp(2.5rem,5vw,3.5rem)] grid gap-x-[clamp(2.5rem,5vw,4.5rem)] gap-y-12 lg:grid-cols-[minmax(0,1fr)_minmax(17rem,21rem)]">
        <div className="min-w-0">
          <section aria-labelledby="lp-job">
            <div className="flex items-end justify-between gap-x-6 gap-y-2 border-b border-ink pb-3">
              <h2 id="lp-job" className="flex min-w-0 items-baseline gap-3 text-[clamp(1.25rem,1.8vw,1.5rem)] font-normal leading-tight tracking-[-0.01em] text-ink">
                <span className="text-xs tabular-nums text-slate-500">01</span>
                <span className="min-w-0">{c.jobTitle}</span>
              </h2>
              <button type="button" onClick={clearJob} className={`${textLink} shrink-0 whitespace-nowrap text-[13px] text-ink`}>
                {c.change}
              </button>
            </div>
            <div className="flex items-start gap-4 border-b border-ink/15 py-6 sm:gap-5">
              <span aria-hidden="true" className="mt-[3px] grid size-5 shrink-0 place-items-center rounded-full border border-brand">
                <span className="size-2.5 rounded-full bg-brand" />
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                  <p className="min-w-0 text-[clamp(1.0625rem,1.2vw,1.25rem)] font-medium leading-snug text-ink">{job?.title ?? path?.title ?? '…'}</p>
                  {job && (
                    <Link to={`/candidate/jobs/${job.id}`} className={`${textLink} shrink-0 whitespace-nowrap text-[13px] text-slate-600`}>
                      {c.viewJd}
                    </Link>
                  )}
                </div>
                {job && (
                  <p className="mt-1 text-[15px] text-slate-600">{[job.company, job.location].filter(Boolean).join(' · ')}</p>
                )}
                {job && <RoadmapSkillGroups
                  vi={isVietnamese}
                  required={job.requiredSkills}
                  improvements={path?.missing.filter((skill) => skill.status === 'NEEDS_PRACTICE')}
                />}
              </div>
            </div>
          </section>

          <section aria-labelledby="lp-path" className="mt-[clamp(2.5rem,5vw,3.5rem)]">
            <div className="flex items-end justify-between gap-x-6 gap-y-2 border-b border-ink pb-3">
              <h2 id="lp-path" className="flex min-w-0 items-baseline gap-3 text-[clamp(1.25rem,1.8vw,1.5rem)] font-normal leading-tight tracking-[-0.01em] text-ink">
                <span className="text-xs tabular-nums text-slate-500">02</span>
                <span className="min-w-0">{c.pathTitle}</span>
              </h2>
              {jobId && path && !buildingPath && (
                <button type="button" onClick={requestBuildPath} disabled={ai.busy} className={`${textLink} shrink-0 whitespace-nowrap text-[13px] text-brand hover:text-ink`}>
                  {c.rebuild}
                </button>
              )}
            </div>
            {pathQuery.isPending ? (
              <Loading />
            ) : pathQuery.isError ? (
              <ErrorLine error={pathQuery.error} c={sc} />
            ) : buildingPath ? (
              <div role="status" className="flex items-start gap-4 border-b border-ink/15 py-6">
                <span aria-hidden="true" className="grid size-9 shrink-0 place-items-center rounded-full bg-[#e4ecf5] text-[#3d6a99]">
                  <Loader2 size={16} className="animate-spin" />
                </span>
                <div className="min-w-0">
                  <p className="text-[15px] font-medium text-ink">{c.creatingTitle}</p>
                  <p className="mt-1 text-[13px] leading-5 text-slate-600">{c.creating}</p>
                </div>
              </div>
            ) : !path ? (
              <div className="flex flex-col gap-5 border-b border-ink/15 py-6 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <p className="text-[15px] font-medium text-ink">{c.noPath}</p>
                  <p className="mt-1 text-[13px] leading-5 text-slate-600">{c.noPathNote}</p>
                </div>
                <button type="button" onClick={() => jobId ? requestBuildPath() : setSearchParams({ source: 'pasted' })} disabled={ai.busy} className={`${primaryButton} shrink-0 whitespace-nowrap`}>
                  {c.create}
                  <ArrowRight size={15} aria-hidden="true" />
                </button>
              </div>
            ) : (
              <div>
                {path.outdated && <p className="mt-4 border-l-2 border-warning pl-4 text-sm leading-6 text-ink">{sc.outdated}</p>}
                {job && path.nodes.some((n) => n.status !== 'completed') && (
                  <DeadlineFit
                    hoursLeft={path.nodes.filter((n) => n.status !== 'completed').reduce((sum, n) => sum + n.hours, 0)}
                    deadline={job.validThrough ?? job.externalSource?.applicationDeadline}
                    className="mt-5"
                  />
                )}
                <LearningPathView path={path} c={sc} vi={isVietnamese} busy={nodeStatus.isPending} onStatus={(nodeId, status) => nodeStatus.mutate({ nodeId, status })} />
              </div>
            )}
            <RoadmapBuildError error={buildPath.error} c={sc} vi={isVietnamese} />
            <ErrorLine error={nodeStatus.error} c={sc} />
          </section>
        </div>

        <aside className="min-w-0 lg:pt-1">
          {path && path.nodes.length > 0 ? (
            <>
              <h2 className="border-b border-ink pb-3 text-[13px] font-medium uppercase tracking-[0.08em] text-brand">{c.progressTitle}</h2>
              <div className="border-b border-border py-5">
                <p className="text-[clamp(2.5rem,4vw,3.25rem)] font-normal leading-none tracking-[-0.03em] text-ink tabular-nums">
                  {path.progress}<span className="text-[0.5em] text-slate-500">%</span>
                </p>
                <p className="mt-3 text-[13px] text-slate-600">
                  {c.progressLine(path.nodes.filter((n) => n.status === 'completed').length, path.nodes.length, path.totalHours)}
                </p>
                <div className="mt-4 h-1 overflow-hidden rounded-full bg-slate-200" aria-hidden="true">
                  <div className="h-full rounded-full bg-brand" style={{ width: `${Math.max(path.progress, 2)}%` }} />
                </div>
              </div>
            </>
          ) : (
            <FeatureList vi={isVietnamese} />
          )}

          {job && (
            <Link
              to={`/candidate/skill-assessment?jobId=${job.id}`}
              className="group mt-10 block border-y border-ink/15 py-5"
            >
              <span className="block text-[15px] font-medium leading-snug text-ink transition-colors group-hover:text-brand">{c.testLink}</span>
              <span className="mt-1 block text-[13px] leading-5 text-slate-600">{c.testSub}</span>
              <span className="mt-3 inline-flex items-center gap-1.5 border-b border-current pb-px text-[13px] font-medium text-brand">
                {c.testCta}
                <ArrowRight size={14} aria-hidden="true" />
              </span>
            </Link>
          )}

          <RecentPaths vi={isVietnamese} jobs={jobsQuery.data ?? []} excludeId={path?.id} />
        </aside>
      </div>
      )}
    </div>
  );
}
