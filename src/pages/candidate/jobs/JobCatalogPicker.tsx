import { useMemo, useState } from 'react';
import { ArrowRight, ArrowUpRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useTranslation } from '../../../i18n';
import type { Job } from '../../../types/domain';
import { formatSalaryRange } from '../../../utils/salary';
import { displayLocation } from '../../../utils/vnLocation';
import { DistanceTag, JobCatalogFilters, JobCatalogSort, useJobCatalogFilters } from './JobCatalogFilters';

const PAGE_SIZE = 8;

interface Props {
  jobs: Job[];
  savedIds: Set<string>;
  disabled?: boolean;
  onSelect: (id: string) => void;
  recommended?: { jobs: Job[]; loading: boolean; error?: string; onOpen: () => void; onRetry: () => void };
}

export function JobCatalogPicker({ jobs, savedIds, disabled, onSelect, recommended }: Props) {
  const { isVietnamese: vi } = useTranslation();
  const [tab, setTab] = useState<'all' | 'saved' | 'recommended'>('all');
  const [limit, setLimit] = useState(PAGE_SIZE);
  const source = useMemo(() => tab === 'recommended' ? recommended?.jobs ?? []
    : tab === 'saved' ? jobs.filter((job) => savedIds.has(job.id)) : jobs, [jobs, savedIds, tab, recommended?.jobs]);
  const filters = useJobCatalogFilters(source, tab !== 'recommended');
  const savedCount = jobs.filter((job) => savedIds.has(job.id)).length;

  return (
    <div>
      <div className="border-b border-ink/15 pb-5">
        <JobCatalogFilters filters={filters} />
      </div>
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-ink/30 pb-3 pt-5">
        <div className="flex flex-wrap items-center gap-5 text-sm">
          <button type="button" aria-pressed={tab === 'all'} className={tab === 'all' ? 'font-medium text-brand' : 'text-slate-600'} onClick={() => { setTab('all'); setLimit(PAGE_SIZE); }}>
            {vi ? 'Tất cả việc làm' : 'All jobs'}
          </button>
          <button type="button" aria-pressed={tab === 'saved'} className={tab === 'saved' ? 'font-medium text-brand' : 'text-slate-600'} onClick={() => { setTab('saved'); setLimit(PAGE_SIZE); }}>
            {vi ? 'Đã lưu' : 'Saved'} ({savedCount})
          </button>
          {recommended && <button type="button" aria-pressed={tab === 'recommended'}
            className={tab === 'recommended' ? 'font-medium text-brand' : 'text-slate-600'} onClick={() => {
              setTab('recommended'); setLimit(PAGE_SIZE); recommended.onOpen();
            }}>{vi ? 'Phù hợp với hồ sơ cá nhân' : 'Matches your career profile'}</button>}
        </div>
        {tab !== 'recommended' && <JobCatalogSort filters={filters} />}
        <p role="status" className="basis-full text-sm text-slate-600">
          {vi ? `Tìm thấy ${filters.jobs.length} việc làm` : `${filters.jobs.length} jobs found`}
        </p>
      </div>
      {tab === 'recommended' && recommended?.loading ? (
        <p role="status" className="py-6 text-sm text-slate-600">{vi ? 'Đang tìm việc phù hợp…' : 'Finding matching jobs…'}</p>
      ) : tab === 'recommended' && recommended?.error ? (
        <div className="space-y-2 py-6 text-sm">
          <p role="alert">{recommended.error}</p>
          <button type="button" className="underline" onClick={recommended.onRetry}>{vi ? 'Thử lại' : 'Retry'}</button>
        </div>
      ) : filters.jobs.length ? (
        <ul className="divide-y divide-ink/15">
          {filters.jobs.slice(0, limit).map((job) => (
            <li key={job.id} className="grid gap-x-8 gap-y-3 py-5 sm:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
              <div className="min-w-0">
                <h3 className="break-words text-lg font-medium leading-snug text-ink">{job.title}</h3>
                <p className="mt-1 text-sm text-slate-600">
                  {[job.company, displayLocation(job.location), job.posted].filter(Boolean).join(' · ')}
                  {filters.sortBy === 'distance' && <DistanceTag km={filters.distanceFor(job)} />}
                </p>
                <p className="mt-2 line-clamp-2 break-words text-sm leading-6 text-slate-600">{job.description}</p>
              </div>
              <div className="min-w-0 text-sm">
                <div className="flex flex-wrap items-center gap-1.5">
                  {job.skills.slice(0, 5).map((skill, index) => <span key={`${skill}-${index}`} className="max-w-full break-words rounded-full border border-ink/15 px-2.5 py-0.5">{skill}</span>)}
                  {job.skills.length > 5 && <span className="text-slate-600">+{job.skills.length - 5}</span>}
                </div>
                <p className="mt-2.5 text-ink">{formatSalaryRange(job.salaryMin, job.salaryMax, job.salary)}</p>
                {tab === 'recommended' && job.semanticMatch?.scoreAvailable &&
                  <p className="mt-1 text-brand">{Math.round(job.match)}% {vi ? 'phù hợp' : 'match'}</p>}
                {job.externalSource?.sourceName && <p className="mt-1 text-slate-600">{vi ? 'Nguồn' : 'Source'} · {job.externalSource.sourceName}</p>}
              </div>
              <div className="flex flex-wrap items-center justify-between gap-3 sm:col-span-2">
                <Link to={`/candidate/jobs/${encodeURIComponent(job.id)}`} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-sm text-ink underline decoration-ink/40 underline-offset-4 hover:text-brand">
                  {vi ? 'Xem chi tiết' : 'View details'} <ArrowUpRight size={13} aria-hidden="true" />
                </Link>
                <button type="button" disabled={disabled} onClick={() => onSelect(job.id)}
                  className="inline-flex min-h-9 items-center gap-2 rounded-full bg-ink px-4 py-1.5 text-sm font-medium text-white hover:bg-brand disabled:opacity-50">
                  {vi ? 'Chọn JD này' : 'Select this job'}
                  <ArrowRight size={14} aria-hidden="true" />
                </button>
              </div>
            </li>
          ))}
        </ul>
      ) : <p className="py-6 text-sm text-slate-600">{vi ? 'Không có việc làm phù hợp.' : 'No matching jobs.'}</p>}
      {filters.jobs.length > limit && (
        <button type="button" onClick={() => setLimit((current) => current + PAGE_SIZE)}
          className="mt-3 text-sm text-ink underline underline-offset-4 hover:text-brand">
          {vi ? 'Xem thêm việc làm' : 'Show more jobs'}
        </button>
      )}
    </div>
  );
}
