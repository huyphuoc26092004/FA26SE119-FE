import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQueries, useQuery } from '@tanstack/react-query';
import { ArrowRight, CircleCheck, Route, Search, Target } from 'lucide-react';
import type { Job } from '../../../types/domain';
import type { JobActivity } from '../../../services/jobActivityService';
import { getLearningPathById, listJobLearningPaths } from '../../../services/skillPathService';
import { isAvailableJob, selectableJobs } from '../cv-job-fit/jobSelection';

export const startCopy = {
  vi: {
    title: 'Chọn việc làm mục tiêu',
    browse: 'Mở Khám phá việc làm',
    search: 'Tìm trong việc đã lưu và đã ứng tuyển…',
    searchAll: 'Kết quả tìm kiếm',
    tracked: 'Việc bạn đã lưu và đã ứng tuyển',
    suggested: 'Việc làm gợi ý',
    saved: 'Đã lưu',
    applied: 'Đã ứng tuyển',
    hasPath: 'Đã có lộ trình',
    create: 'Tạo lộ trình',
    view: 'Xem lộ trình',
    noMatch: 'Không có việc nào khớp từ khoá.',
    loading: 'Đang tải việc làm…',
    footer: 'Không thấy việc bạn cần? Bấm “Tạo lộ trình học” ở trang Khám phá việc làm.',
    willHave: 'Lộ trình của bạn sẽ có',
    features: [
      { title: 'Kỹ năng còn thiếu', text: 'Kỹ năng bắt buộc trong JD mà hồ sơ nghề nghiệp chưa có.' },
      { title: 'Thứ tự học và số giờ', text: 'Kỹ năng nền học trước, kèm thời gian dự kiến cho từng kỹ năng.' },
      { title: 'Tài liệu cho từng kỹ năng', text: 'Đánh dấu đã xong để theo dõi tiến độ.' },
    ],
    recent: 'Lộ trình gần đây',
    resume: 'Tiếp tục',
    skills: 'kỹ năng',
    hours: 'giờ',
  },
  en: {
    title: 'Choose a target job',
    browse: 'Open Job discovery',
    search: 'Search your saved and applied jobs…',
    searchAll: 'Search results',
    tracked: 'Jobs you saved or applied to',
    suggested: 'Suggested jobs',
    saved: 'Saved',
    applied: 'Applied',
    hasPath: 'Has a path',
    create: 'Create path',
    view: 'View path',
    noMatch: 'No jobs match that search.',
    loading: 'Loading jobs…',
    footer: 'Can’t find the job? Press “Create learning path” on the Job discovery page.',
    willHave: 'Your path will include',
    features: [
      { title: 'Missing skills', text: 'Required JD skills your career profile does not show yet.' },
      { title: 'Order and hours', text: 'Foundation skills first, with estimated time for each skill.' },
      { title: 'Resources per skill', text: 'Mark them done to track your progress.' },
    ],
    recent: 'Recent paths',
    resume: 'Continue',
    skills: 'skills',
    hours: 'hours',
  },
};

const FEATURE_ICONS = [Target, Route, CircleCheck];
const LIST_LIMIT = 8;
const RECENT_LIMIT = 3;

/** Trạng thái chưa chọn việc của trang Lộ trình học: chọn việc mục tiêu, xem lộ trình sẽ có và lộ trình gần đây. */
export function LearningPathStart({
  jobs,
  jobsLoading,
  activity,
  busy,
  vi,
  onCreate,
}: {
  jobs: Job[];
  jobsLoading: boolean;
  activity?: JobActivity;
  busy: boolean;
  vi: boolean;
  onCreate: (jobId: string, hasPath: boolean) => void;
}) {
  const c = vi ? startCopy.vi : startCopy.en;
  const [query, setQuery] = useState('');
  const [selectedId, setSelectedId] = useState('');

  const pathsQuery = useQuery({ queryKey: ['learningPath', 'list'], queryFn: listJobLearningPaths });
  const paths = useMemo(() => pathsQuery.data ?? [], [pathsQuery.data]);
  const jobsWithPath = useMemo(() => new Set(paths.map((p) => p.jobId)), [paths]);

  const trackedStatus = useMemo(() => {
    const map = new Map<string, string>();
    activity?.saved.forEach((t) => map.set(t.job.id, c.saved));
    activity?.applied.forEach((t) => map.set(t.job.id, c.applied));
    return map;
  }, [activity, c.saved, c.applied]);

  const tracked = useMemo(
    () => [...(activity?.saved ?? []), ...(activity?.applied ?? [])].map((t) => t.job).filter((job) => isAvailableJob(job, true)),
    [activity],
  );
  const all = useMemo(() => selectableJobs(jobs, activity), [jobs, activity]);

  const q = query.trim().toLowerCase();
  const { label, list } = useMemo(() => {
    if (q) {
      const hits = all.filter((job) =>
        [job.title, job.company, job.location, ...job.skills].some((v) => v?.toLowerCase().includes(q)));
      return { label: c.searchAll, list: hits.slice(0, LIST_LIMIT) };
    }
    if (tracked.length) return { label: c.tracked, list: tracked.slice(0, LIST_LIMIT) };
    return { label: c.suggested, list: all.slice(0, 5) };
  }, [q, all, tracked, c.searchAll, c.tracked, c.suggested]);

  const selectedHasPath = jobsWithPath.has(selectedId);

  return (
    <div className="mt-[clamp(2.5rem,5vw,3.5rem)] grid gap-x-[clamp(2.5rem,5vw,4.5rem)] gap-y-12 lg:grid-cols-[minmax(0,1fr)_minmax(17rem,21rem)]">
      <section aria-labelledby="lp-choose" className="min-w-0">
        <div className="flex items-end justify-between gap-x-6 gap-y-2 border-b border-ink pb-3 max-sm:flex-col max-sm:items-start">
          <h2 id="lp-choose" className="flex min-w-0 items-baseline gap-3 text-[clamp(1.25rem,1.8vw,1.5rem)] font-normal leading-tight tracking-[-0.01em] text-ink">
            <span className="text-xs tabular-nums text-slate-500">01</span>
            <span className="min-w-0">{c.title}</span>
          </h2>
          <Link
            to="/candidate/jobs"
            className="shrink-0 whitespace-nowrap border-b border-current pb-px text-[13px] text-ink transition-colors hover:text-brand"
          >
            {c.browse}
          </Link>
        </div>

        <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:items-center">
          <label className="relative flex min-w-0 flex-1 items-center">
            <span className="sr-only">{c.search}</span>
            <Search size={18} aria-hidden="true" className="pointer-events-none absolute left-0 text-ink" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={c.search}
              className="w-full border-0 border-b border-ink bg-transparent py-3.5 pl-8 pr-2 text-base text-ink outline-none placeholder:text-slate-500 focus:border-brand"
            />
          </label>
          <button
            type="button"
            disabled={!selectedId || busy}
            onClick={() => onCreate(selectedId, selectedHasPath)}
            className="inline-flex h-12 shrink-0 cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-full bg-ink px-6 text-sm font-medium text-white transition-colors duration-150 hover:bg-brand-800 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-500"
          >
            {selectedHasPath ? c.view : c.create}
            <ArrowRight size={15} aria-hidden="true" />
          </button>
        </div>

        <p className="mt-8 border-b border-ink/15 pb-3 text-[13px] text-slate-600">
          {label}
          {!jobsLoading && <span className="tabular-nums"> · {list.length}</span>}
        </p>

        {jobsLoading && !list.length ? (
          <p className="border-b border-ink/15 py-6 text-sm text-slate-500">{c.loading}</p>
        ) : !list.length ? (
          <p className="border-b border-ink/15 py-6 text-sm text-slate-500">{c.noMatch}</p>
        ) : (
          <div role="radiogroup" aria-labelledby="lp-choose" className="divide-y divide-ink/15 border-b border-ink/15">
            {list.map((job) => {
              const checked = job.id === selectedId;
              const status = trackedStatus.get(job.id);
              return (
                <label
                  key={job.id}
                  className="group flex cursor-pointer items-start gap-4 py-6 sm:gap-5"
                >
                  <input
                    type="radio"
                    name="lp-job"
                    value={job.id}
                    checked={checked}
                    onChange={() => setSelectedId(job.id)}
                    className="peer sr-only"
                  />
                  <span
                    aria-hidden="true"
                    className={`mt-[3px] grid size-5 shrink-0 place-items-center rounded-full border transition-colors peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-brand ${checked ? 'border-brand' : 'border-slate-400 group-hover:border-ink'}`}
                  >
                    {checked && <span className="size-2.5 rounded-full bg-brand" />}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                      <span className={`min-w-0 text-[clamp(1.0625rem,1.2vw,1.25rem)] font-medium leading-snug transition-colors ${checked ? 'text-brand' : 'text-ink group-hover:text-brand'}`}>{job.title}</span>
                      {jobsWithPath.has(job.id) && (
                        <span className="shrink-0 whitespace-nowrap text-[13px] text-brand">{c.hasPath}</span>
                      )}
                    </span>
                    <span className="mt-1 block text-[15px] text-slate-600">
                      {[job.company, status].filter(Boolean).join(' · ')}
                    </span>
                    <SkillChips skills={job.skills} />
                  </span>
                </label>
              );
            })}
          </div>
        )}

        <p className="mt-5 text-[13px] text-slate-600">{c.footer}</p>
      </section>

      <aside className="min-w-0 lg:pt-1">
        <FeatureList vi={vi} />
        <RecentPaths vi={vi} jobs={all} />
      </aside>
    </div>
  );
}

export function SkillChips({ skills, max = 8 }: { skills: string[]; max?: number }) {
  if (!skills.length) return null;
  return (
    <span className="mt-3 flex flex-wrap gap-1.5">
      {skills.slice(0, max).map((skill) => (
        <span key={skill} className="rounded-full border border-ink/15 px-2.5 py-0.5 text-[13px] text-ink">
          {skill}
        </span>
      ))}
      {skills.length > max && <span className="px-1 py-0.5 text-[13px] text-slate-600">+{skills.length - max}</span>}
    </span>
  );
}

/** "Lộ trình của bạn sẽ có": ba phần lộ trình gồm. */
export function FeatureList({ vi }: { vi: boolean }) {
  const c = vi ? startCopy.vi : startCopy.en;
  return (
    <>
      <h2 className="border-b border-ink pb-3 text-[13px] font-medium uppercase tracking-[0.08em] text-brand">{c.willHave}</h2>
      <ul>
        {c.features.map((f, i) => {
          const Icon = FEATURE_ICONS[i];
          return (
            <li key={f.title} className="flex gap-4 border-b border-border py-5">
              <span className="grid size-9 shrink-0 place-items-center rounded-full bg-brand-100 text-brand">
                <Icon size={16} strokeWidth={1.8} aria-hidden="true" />
              </span>
              <span className="min-w-0">
                <span className="block text-[15px] font-medium text-ink">{f.title}</span>
                <span className="mt-1 block text-[13px] leading-5 text-slate-600">{f.text}</span>
              </span>
            </li>
          );
        })}
      </ul>
    </>
  );
}

/** Ba lộ trình theo việc làm mới nhất, kèm tiến độ và link tiếp tục. */
export function RecentPaths({ vi, jobs, excludeId }: { vi: boolean; jobs: Job[]; excludeId?: string }) {
  const c = vi ? startCopy.vi : startCopy.en;
  const pathsQuery = useQuery({ queryKey: ['learningPath', 'list'], queryFn: listJobLearningPaths });
  const recent = (pathsQuery.data ?? []).filter((p) => p.id !== excludeId).slice(0, RECENT_LIMIT);
  const details = useQueries({
    queries: recent.map((p) => ({
      queryKey: ['learningPath', 'result', p.id],
      queryFn: () => getLearningPathById(p.id),
    })),
  });
  if (!recent.length) return null;
  return (
    <div className="mt-10">
      <h3 className="border-b border-border pb-3 text-[15px] font-medium text-ink">{c.recent}</h3>
      <ul>
        {recent.map((p, i) => {
          const detail = details[i]?.data;
          const done = detail?.nodes.filter((n) => n.status === 'completed').length;
          const total = detail?.nodes.length;
          const company = jobs.find((job) => job.id === p.jobId)?.company;
          const progress = detail?.progress ?? p.progress;
          const hours = detail?.totalHours ?? p.totalHours;
          return (
            <li key={p.id} className="border-b border-border py-4">
              <div className="flex items-start justify-between gap-4">
                <p className="min-w-0 line-clamp-2 text-[15px] font-medium leading-snug text-ink">{p.title}</p>
                <Link
                  to={'/candidate/learning-path?' + new URLSearchParams({ jobId: p.jobId, roadmapId: p.id })}
                  className="shrink-0 whitespace-nowrap border-b border-current pb-px text-[13px] text-brand transition-colors hover:text-ink"
                >
                  {c.resume}
                </Link>
              </div>
              <p className="mt-1 text-[12px] leading-5 text-slate-600">
                {[
                  company,
                  total !== undefined ? `${done}/${total} ${c.skills}` : `${progress}%`,
                  hours ? `${hours} ${c.hours}` : '',
                ].filter(Boolean).join(' · ')}
              </p>
              <div className="mt-3 h-1 overflow-hidden rounded-full bg-slate-200" aria-hidden="true">
                <div className="h-full rounded-full bg-brand" style={{ width: `${Math.max(progress, 2)}%` }} />
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
