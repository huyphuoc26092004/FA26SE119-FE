import { useEffect, useState, useMemo, type CSSProperties, type MouseEvent } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { ArrowRight, Bookmark, Check, ChevronDown, LocateFixed, MapPin, RotateCcw, Search, X } from 'lucide-react';
import {
  getJobs,
  getSavedJobIds,
  getSavedJobs,
  getAppliedJobIds,
  getResumes,
  getCandidateProfile,
  getRecommendationResult,
} from '../../services/candidateService';
import { authErrorMessage } from '../../services/authService';
import { useAuthStore } from '../../stores/authStore';
import {
  markJobApplied,
  openApplySource,
  refreshJobActivity,
  toggleSavedJob,
} from '../../services/jobActivityService';
import type { Job } from '../../types/domain';
import { ErrorState, Loading } from '../../components/ui';
import { useTranslation } from '../../i18n';
import { CheckGroup } from '../../components/common/FilterChips';
import { useCandidateAi } from '../../layouts/CandidateAiTasks';
import { rankBm25, type SearchField } from '../../utils/textSearch';
import { VN_LOCATIONS, displayLocation, locationKeys, nearestDistanceKm } from '../../utils/vnLocation';
import { useUserLocation } from '../../utils/useUserLocation';
import { formatSalaryRange } from '../../utils/salary';
import { blendedFit, type FitBreakdown } from '../../utils/fitScore';

// Design tokens (CCV template): ink #14231e, accent #0b6b52, muted #5d6b65, rule #14231e/15
const LEVEL_OPTIONS = [
  { value: 'Fresher', label: 'Fresher' },
  { value: 'Junior', label: 'Junior (1–2 năm)' },
  { value: 'Middle', label: 'Middle (2–4 năm)' },
  { value: 'Senior', label: 'Senior (4+ năm)' },
  { value: 'Lead', label: 'Lead / Architect' },
];
const TYPE_OPTIONS = [
  { value: 'Full-time', label: 'Toàn thời gian' },
  { value: 'Hybrid', label: 'Linh hoạt (Hybrid)' },
  { value: 'Remote', label: 'Từ xa (Remote)' },
];
/** Độ trễ cho hiệu ứng hiện dần (.jd-rise / .jd-item trong index.css). */
const jdDelay = (ms: number) => ({ '--jd-delay': `${ms}ms` }) as CSSProperties;

function matchesLocation(job: Job, value: string) {
  return locationKeys(job.location).includes(value);
}

/** Trường dùng cho BM25: tiêu đề và kỹ năng nặng hơn mô tả. */
const JOB_SEARCH_FIELDS: SearchField<Job>[] = [
  { get: (job) => job.title, weight: 3 },
  { get: (job) => job.skills, weight: 2 },
  { get: (job) => job.company, weight: 1.5 },
  { get: (job) => displayLocation(job.location), weight: 1 },
  { get: (job) => job.description, weight: 0.5 },
];

type SortKey = 'relevance' | 'match' | 'salary' | 'newest' | 'distance';

/** Mức lương nhập theo triệu đồng/tháng. */
const SALARY_PRESETS = [10, 20, 30, 50];

function SalaryFilter({ value, onChange }: { value: number; onChange: (value: number) => void }) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(value ? String(value) : '');
  const apply = (next: number) => {
    onChange(next);
    setDraft(next ? String(next) : '');
    setOpen(false);
  };
  return (
    <div className="relative" onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOpen(false); }}>
      <button
        type="button"
        aria-expanded={open}
        onClick={() => { setDraft(value ? String(value) : ''); setOpen((o) => !o); }}
        className={`inline-flex min-h-10 items-center gap-2 rounded-full border px-4 text-sm tabular-nums transition-colors ${
          value ? 'border-brand bg-brand/5 text-brand' : 'border-ink/20 text-ink hover:border-ink'
        }`}
      >
        {value ? `Lương từ ${value} triệu` : 'Mức lương'}
        <ChevronDown size={14} className={`transition-transform ${open ? 'rotate-180' : ''}`} aria-hidden="true" />
      </button>
      {open && (
        <form
          onSubmit={(e) => { e.preventDefault(); apply(Math.max(0, Math.round(Number(draft) || 0))); }}
          className="absolute left-0 top-full z-30 mt-2 w-72 rounded-xl border border-ink/15 bg-canvas p-4 shadow-lg"
        >
          <label htmlFor="jobs-salary-min" className="block text-xs text-slate-600">Lương tối thiểu (triệu đồng / tháng)</label>
          <div className="mt-2 flex items-center gap-2 border-b border-ink/40 focus-within:border-brand">
            <input
              id="jobs-salary-min"
              type="number"
              inputMode="numeric"
              min={0}
              step={1}
              autoFocus
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder="Ví dụ: 15"
              className="w-full border-0 bg-transparent py-2 text-lg tabular-nums text-ink outline-none [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
            />
            <span className="shrink-0 text-sm text-slate-500">triệu</span>
          </div>
          <div className="mt-3 flex flex-wrap gap-1.5">
            {SALARY_PRESETS.map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => apply(preset)}
                className={`rounded-full border px-3 py-1 text-xs tabular-nums transition-colors ${
                  value === preset ? 'border-brand bg-brand/5 text-brand' : 'border-ink/15 text-slate-700 hover:border-ink'
                }`}
              >
                {preset}+ triệu
              </button>
            ))}
          </div>
          <div className="mt-4 flex items-center justify-between">
            <button type="button" onClick={() => apply(0)} className="text-sm text-slate-600 underline underline-offset-4 hover:text-ink">
              Bỏ lọc
            </button>
            <button type="submit" className="rounded-full bg-ink px-4 py-1.5 text-sm text-white transition hover:bg-brand">Áp dụng</button>
          </div>
        </form>
      )}
    </div>
  );
}

function FitBreakdownList({ fit }: { fit: FitBreakdown }) {
  const rows = [
    fit.skills && { label: 'Kỹ năng', value: `${fit.skills.have}/${fit.skills.total}`, pct: fit.skills.pct },
    fit.experience && { label: 'Kinh nghiệm', value: `${fit.experience.pct}%`, pct: fit.experience.pct },
    { label: 'Tương đồng', value: `${fit.similarity}%`, pct: fit.similarity },
  ].filter(Boolean) as { label: string; value: string; pct: number }[];
  return (
    <dl className="mt-3 space-y-1.5 text-xs">
      {rows.map((row) => (
        <div key={row.label} className="grid grid-cols-[4.75rem_minmax(0,1fr)_2.5rem] items-center gap-2">
          <dt className="text-slate-500">{row.label}</dt>
          <span className="h-[3px] rounded-full bg-ink/10"><span className="block h-full rounded-full bg-brand/70" style={{ width: `${row.pct}%` }} /></span>
          <dd className="text-right tabular-nums text-ink">{row.value}</dd>
        </div>
      ))}
    </dl>
  );
}

function DistanceTag({ km }: { km: number }) {
  if (!Number.isFinite(km)) return null;
  return (
    <span className="ml-2 inline-flex items-center gap-1 rounded-full bg-brand/5 px-2 py-0.5 text-xs tabular-nums text-brand">
      <MapPin size={11} aria-hidden="true" />
      {km === 0 ? 'Từ xa' : km < 1 ? 'Dưới 1 km' : `~${Math.round(km)} km`}
    </span>
  );
}

function LocationNote({ state, onRetry }: { state: ReturnType<typeof useUserLocation>['state']; onRetry: () => void }) {
  if (state.status === 'ready') {
    return (
      <p className="mt-4 flex items-center gap-2 text-sm text-slate-600">
        <LocateFixed size={14} className="text-brand" aria-hidden="true" />
        Sắp xếp theo khoảng cách từ vị trí của bạn{state.near ? ` (gần ${state.near.label})` : ''}. Việc từ xa được xếp đầu.
      </p>
    );
  }
  if (state.status === 'asking' || state.status === 'idle') {
    return <p role="status" className="mt-4 text-sm text-slate-600">Đang xin quyền vị trí từ trình duyệt…</p>;
  }
  return (
    <p className="mt-4 flex flex-wrap items-center gap-x-3 text-sm text-slate-600">
      {state.message}
      <button type="button" onClick={onRetry} className="text-ink underline underline-offset-4 hover:text-brand">Thử lại</button>
    </p>
  );
}

const fieldBase =
  'w-full appearance-none border-0 border-b border-ink/40 bg-transparent py-3 pr-6 text-base text-ink outline-none transition focus:border-brand cursor-pointer md:text-[1.0625rem]';
const textLink =
  'text-base text-ink underline underline-offset-4 decoration-ink/40 transition hover:text-brand hover:decoration-brand cursor-pointer';

export default function JobsPage() {
  const { t } = useTranslation();
  const locationState = useLocation();
  const queryClient = useQueryClient();
  const isCandidate = locationState.pathname.startsWith('/candidate');
  const userId = useAuthStore((state) => state.user?.id);
  const signedIn = useAuthStore((state) => !!state.accessToken);
  const canRecommend = isCandidate && signedIn;
  const getJobDetailUrl = (id: string) => isCandidate
    ? `/candidate/jobs/${id}${selectedResumeId ? `?cvId=${encodeURIComponent(selectedResumeId)}` : '?basis=CAREER_PROFILE'}`
    : `/jobs/${id}`;
  const navigate = useNavigate();
  // Clicking anywhere on a job row opens its details, except on the row's own
  // links/buttons or while the user is selecting text.
  const openJobFromRow = (event: MouseEvent<HTMLElement>, id: string) => {
    if (event.defaultPrevented || event.button !== 0) return;
    const target = event.target as HTMLElement;
    if (target.closest('a, button, input, select, textarea, label, [role="button"]')) return;
    if (window.getSelection()?.toString()) return;
    const url = getJobDetailUrl(id);
    if (event.metaKey || event.ctrlKey) {
      window.open(url, '_blank', 'noopener');
      return;
    }
    navigate(url);
  };

  // Tabs: 'all' | 'recommended' | 'saved' | 'applied'
  const [activeTab, setActiveTab] = useState<'all' | 'recommended' | 'saved' | 'applied'>('all');
  const [visibleCount, setVisibleCount] = useState(20);
  const isRecommended = activeTab === 'recommended';
  const { busy: aiBusy } = useCandidateAi();
  const selectTab = (tab: typeof activeTab) => {
    setActiveTab(tab);
    setVisibleCount(20);
  };
  const [chosenRecommendationSource, setChosenRecommendationSource] = useState<string | null>(null);

  // Multi-criteria filters
  const [search, setSearch] = useState('');
  // Bộ lọc dạng checkbox: chọn nhiều giá trị trong một nhóm (OR), giữa các nhóm là AND.
  const [locations, setLocations] = useState<string[]>([]);
  const [levels, setLevels] = useState<string[]>([]);
  const [jobTypes, setJobTypes] = useState<string[]>([]);
  const [skillsPicked, setSkillsPicked] = useState<string[]>([]);
  /** Lương tối thiểu, đơn vị triệu đồng/tháng (0 = không lọc). */
  const [salaryMin, setSalaryMin] = useState<number>(0);
  const [sortBy, setSortBy] = useState<SortKey>('newest');
  const { state: userLocation, request: requestUserLocation } = useUserLocation();
  const userLat = userLocation.status === 'ready' ? userLocation.lat : null;
  const userLng = userLocation.status === 'ready' ? userLocation.lng : null;
  const userCoords = useMemo(() => (userLat != null && userLng != null ? { lat: userLat, lng: userLng } : null), [userLat, userLng]);
  const chooseSort = (value: SortKey) => {
    setSortBy(value);
    if (value === 'distance' && userLocation.status !== 'ready') requestUserLocation();
  };

  // External Application Redirect Modal State
  const [redirectJob, setRedirectJob] = useState<Job | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Queries
  const {
    data: allJobs,
    isPending,
    isError,
    dataUpdatedAt: catalogUpdatedAt,
  } = useQuery({
    queryKey: ['jobs', 'explore-catalog'],
    queryFn: () => getJobs({ allPages: true }),
    staleTime: 60_000,
  });

  const { data: resumes = [], isFetched: resumesFetched } = useQuery({
    queryKey: ['resumes'], queryFn: getResumes, enabled: canRecommend,
  });
  const { data: profile, isFetched: profileFetched } = useQuery({
    queryKey: ['profile'], queryFn: getCandidateProfile, enabled: canRecommend,
  });
  const readyResumes = resumes.filter((resume) => resume.status === 'Ready');
  const primaryResume = readyResumes.find((resume) => resume.isDefault);
  const recommendationResumes = primaryResume
    ? [primaryResume, ...readyResumes.filter((resume) => resume.id !== primaryResume.id)]
    : readyResumes;
  const automaticResume = recommendationResumes[0];
  const defaultRecommendationSource = automaticResume ? `cv:${automaticResume.id}` : 'CAREER_PROFILE';
  const chosenSourceAvailable = chosenRecommendationSource === 'CAREER_PROFILE'
    || readyResumes.some((resume) => chosenRecommendationSource === `cv:${resume.id}`);
  const recommendationSource = chosenSourceAvailable && chosenRecommendationSource
    ? chosenRecommendationSource : defaultRecommendationSource;
  const sourceVersion = JSON.stringify({
    resumes: resumes.map((resume) => [resume.id, resume.updatedAt, resume.status, resume.isDefault]),
    profile,
  });
  const selectedResumeId = recommendationSource.startsWith('cv:') ? recommendationSource.slice(3) : undefined;
  const selectedResumeName = resumes.find((resume) => resume.id === selectedResumeId)?.name;
  const {
    data: recommendationResult,
    isPending: recommendationsPending,
    isFetching: recommendationsFetching,
    isError: recommendationsFailed,
    error: recommendationError,
    refetch: refreshRecommendations,
  } = useQuery({
    queryKey: ['jobRecommendations', userId, recommendationSource, 'RECOMMENDATION_VECTOR_V4', sourceVersion, catalogUpdatedAt],
    queryFn: () => getRecommendationResult({
      basis: selectedResumeId ? 'SELECTED_CV' : 'CAREER_PROFILE',
      resumeId: selectedResumeId,
      sourceVersion: JSON.stringify([sourceVersion, catalogUpdatedAt]),
    }),
    enabled: isRecommended && canRecommend && resumesFetched && profileFetched && !isPending,
    retry: false,
    staleTime: Infinity,
    refetchOnWindowFocus: false,
  });
  const recommendationsLoading = canRecommend && (!resumesFetched || !profileFetched || isPending || recommendationsPending);
  const recommendationStatus = (recommendationError as { response?: { status?: number } } | null)?.response?.status;
  const waitingForVector = recommendationStatus === 409
    && authErrorMessage(recommendationError, '').includes('An AI task is already running.');
  useEffect(() => {
    if (isRecommended && waitingForVector && !aiBusy) void refreshRecommendations();
  }, [isRecommended, waitingForVector, aiBusy, refreshRecommendations]);

  const needsRecommendationData = recommendationStatus !== undefined && [400, 404, 409].includes(recommendationStatus);
  const recommendationSourceNote = recommendationResult?.basis === 'CAREER_PROFILE'
    ? 'Dựa trên hồ sơ cá nhân'
    : recommendationResult?.basis === 'SELECTED_CV'
      ? `Dựa trên CV${selectedResumeName ? `: ${selectedResumeName}` : ''}`
      : 'Dựa trên CV';
  const rankedJobs = useMemo(() => {
    const catalog = new Map((allJobs ?? []).map((job) => [job.id, job]));
    return (recommendationResult?.jobs ?? [])
      .filter((job) => (!job.status || job.status === 'ACTIVE') && job.semanticMatch?.scoreAvailable === true
        && Number.isFinite(job.match) && job.match >= 0 && job.match <= 100)
      .sort((a, b) => {
        const aRank = a.semanticMatch?.rankPosition;
        const bRank = b.semanticMatch?.rankPosition;
        if (aRank != null && bRank != null && aRank !== bRank) return aRank - bRank;
        return (b.semanticMatch?.aiRerankScore ?? b.match / 100) - (a.semanticMatch?.aiRerankScore ?? a.match / 100)
          || a.id.localeCompare(b.id);
      })
      .slice(0, 10)
      .map((job) => {
        const original = catalog.get(job.id);
        return original ? { ...original, match: job.match, semanticMatch: job.semanticMatch } : job;
      });
  }, [allJobs, recommendationResult]);
  // Điểm tổng hợp dựa trên kỹ năng + kinh nghiệm + tương đồng (xem utils/fitScore.ts).
  const fitSource = useMemo(() => {
    const cv = resumes.find((resume) => resume.id === selectedResumeId);
    if (cv) return { skills: cv.skills ?? [], experience: cv.experience };
    return { skills: [...(profile?.skills ?? []), ...(profile?.detailedSkills ?? []).map((d) => d.name)] };
  }, [resumes, selectedResumeId, profile]);
  const fitByJob = useMemo(
    () => new Map<string, FitBreakdown>(rankedJobs.map((job) => [job.id, blendedFit(job, fitSource)])),
    [rankedJobs, fitSource],
  );
  const scoredCatalog = useMemo(() => {
    const ranked = new Map(rankedJobs.map((job) => [job.id, job]));
    return (allJobs ?? []).map((job) => ranked.get(job.id) ?? job);
  }, [allJobs, rankedJobs]);

  const { data: savedIds = [] } = useQuery({
    queryKey: ['savedJobs'],
    queryFn: getSavedJobIds,
  });

  // Tab "Đã lưu" đọc thẳng danh sách đã lưu: việc đã lưu có thể nằm ngoài 100 tin mới nhất của trang "Tất cả".
  const { data: savedRows = [] } = useQuery({
    queryKey: ['savedJobs', 'rows', savedIds.join(',')],
    queryFn: getSavedJobs,
    enabled: savedIds.length > 0,
  });
  const savedJobs = useMemo(() => {
    const known = new Map(scoredCatalog.map((job) => [job.id, job]));
    const rows = savedIds.length ? savedRows.filter((job) => savedIds.includes(job.id)) : [];
    return rows.map((job) => known.get(job.id) ?? job);
  }, [savedRows, savedIds, scoredCatalog]);

  const { data: appliedIds = [] } = useQuery({
    queryKey: ['appliedJobs'],
    queryFn: getAppliedJobIds,
  });

  // Mutations
  const toggleSaveMutation = useMutation({
    mutationFn: (jobId: string) => toggleSavedJob(jobId),
    onSuccess: (res) => {
      queryClient.setQueryData(['savedJobs'], res.ids);
      refreshJobActivity(queryClient);
      setToastMessage(res.saved ? t('jobs.savedSuccess') : t('jobs.unsavedSuccess'));
      setTimeout(() => setToastMessage(null), 3000);
    },
  });

  const applyMutation = useMutation({
    mutationFn: (jobId: string) => markJobApplied(jobId),
    onSuccess: () => {
      refreshJobActivity(queryClient);
      setRedirectJob(null);
    },
  });

  const confirmApply = (job: Job) => {
    openApplySource(job);
    applyMutation.mutate(job.id);
  };

  const isFilterActive = useMemo(() => {
    return (
      search.trim() !== '' ||
      locations.length > 0 ||
      levels.length > 0 ||
      jobTypes.length > 0 ||
      skillsPicked.length > 0 ||
      salaryMin > 0
    );
  }, [search, locations, levels, jobTypes, skillsPicked, salaryMin]);

  const resetFilters = () => {
    setSearch('');
    setLocations([]);
    setLevels([]);
    setJobTypes([]);
    setSkillsPicked([]);
    setSalaryMin(0);
    if (sortBy === 'relevance') setSortBy('newest');
  };
  const toggleIn = (setter: (fn: (prev: string[]) => string[]) => void, value: string) =>
    setter((prev) => (prev.includes(value) ? prev.filter((v) => v !== value) : [...prev, value]));

  // Filtered and sorted jobs list
  const filteredJobs = useMemo(() => {
    if (isRecommended) return [...rankedJobs].sort((a, b) => (fitByJob.get(b.id)?.score ?? 0) - (fitByJob.get(a.id)?.score ?? 0));
    const source = activeTab === 'saved' ? savedJobs : scoredCatalog;
    // Tìm kiếm: BM25 trên tiêu đề, kỹ năng, công ty, địa điểm, mô tả (không phân biệt dấu).
    const relevance = new Map(
      search.trim() ? rankBm25(source, search, JOB_SEARCH_FIELDS).map(({ item, score }) => [item.id, score]) : [],
    );
    let list = source.filter((job) => {
      const searchMatch = !search.trim() || relevance.has(job.id);

      const locationMatch = !locations.length || locations.some((value) => matchesLocation(job, value));
      const expMatch = !levels.length || (!!job.experienceLevel && levels.includes(job.experienceLevel));
      const typeMatch = !jobTypes.length || jobTypes.some((value) => job.type.toLowerCase().includes(value.toLowerCase()));
      const skillMatch = !skillsPicked.length || skillsPicked.every((skill) => job.skills.some((s) => s.toLowerCase() === skill.toLowerCase()));

      // Salary Min
      const salaryMatch = !salaryMin || (job.salaryMax ?? job.salaryMin ?? 0) >= salaryMin * 1_000_000;

      // Active tab
      let tabMatch = true;
      if (activeTab === 'saved') {
        tabMatch = savedIds.includes(job.id);
      } else if (activeTab === 'applied') {
        tabMatch = appliedIds.includes(job.id);
      }

      return searchMatch && locationMatch && expMatch && typeMatch && skillMatch && salaryMatch && tabMatch;
    });

    // Sort
    if (sortBy === 'relevance' && search.trim()) {
      list.sort((a, b) => (relevance.get(b.id) ?? 0) - (relevance.get(a.id) ?? 0));
    } else if (sortBy === 'distance' && userCoords) {
      const dist = new Map(list.map((job) => [job.id, nearestDistanceKm(job.location, userCoords)]));
      list.sort((a, b) => (dist.get(a.id) ?? Infinity) - (dist.get(b.id) ?? Infinity)
        || (Date.parse(b.postedAt ?? '') || 0) - (Date.parse(a.postedAt ?? '') || 0));
    } else if (sortBy === 'newest' && activeTab === 'all') {
      list.sort((a, b) => (Date.parse(b.postedAt ?? '') || 0) - (Date.parse(a.postedAt ?? '') || 0));
    } else if (sortBy === 'salary') {
      list.sort((a, b) => (b.salaryMax ?? b.salaryMin ?? 0) - (a.salaryMax ?? a.salaryMin ?? 0));
    } else if (sortBy === 'match') {
      list = [...list].sort((a, b) => {
        const aRank = a.semanticMatch?.rankPosition;
        const bRank = b.semanticMatch?.rankPosition;
        return aRank != null && bRank != null ? aRank - bRank : b.match - a.match;
      });
    }

    return list;
  }, [rankedJobs, fitByJob, scoredCatalog, savedJobs, search, locations, levels, jobTypes, skillsPicked, salaryMin, activeTab, isRecommended, savedIds, appliedIds, sortBy, userCoords]);

  // Số việc cho từng ô checkbox, tính trên kết quả sau khi tìm kiếm (và tab đang xem).
  const facetBase = useMemo(() => {
    const source = activeTab === 'recommended' ? rankedJobs : activeTab === 'saved' ? savedJobs : scoredCatalog;
    const hits = search.trim() ? new Set(rankBm25(source, search, JOB_SEARCH_FIELDS).map(({ item }) => item.id)) : null;
    return source.filter((job) => {
      if (activeTab === 'saved' && !savedIds.includes(job.id)) return false;
      if (activeTab === 'applied' && !appliedIds.includes(job.id)) return false;
      return !hits || hits.has(job.id);
    });
  }, [rankedJobs, scoredCatalog, savedJobs, search, activeTab, savedIds, appliedIds]);
  const topSkills = useMemo(() => {
    const counts = new Map<string, number>();
    facetBase.forEach((job) => new Set(job.skills).forEach((skill) => counts.set(skill, (counts.get(skill) ?? 0) + 1)));
    return [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 10);
  }, [facetBase]);

  // Địa điểm có trong danh mục, đã gom cách viết khác nhau về một tên chuẩn.
  const locationOptions = useMemo(() => {
    const counts = new Map<string, number>();
    facetBase.forEach((job) => locationKeys(job.location).forEach((key) => counts.set(key, (counts.get(key) ?? 0) + 1)));
    return VN_LOCATIONS
      .filter((loc) => counts.has(loc.key) || locations.includes(loc.key) || ['hcm', 'hanoi', 'danang', 'remote'].includes(loc.key))
      .map((loc) => ({ value: loc.key, label: loc.label, count: counts.get(loc.key) ?? 0 }))
      .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label, 'vi'));
  }, [facetBase, locations]);

  // Gõ từ khóa thì tự chuyển sang "Liên quan nhất"; xoá từ khóa thì quay về "Mới nhất".
  const onSearchChange = (value: string) => {
    if (value.trim() && !search.trim() && sortBy === 'newest') setSortBy('relevance');
    if (!value.trim() && sortBy === 'relevance') setSortBy('newest');
    setSearch(value);
  };

  const modes = [
    { key: 'all', label: 'Tất cả việc làm', description: 'Khám phá các cơ hội việc làm và tìm kiếm theo nhu cầu của bạn.' },
    { key: 'recommended', label: 'Việc làm phù hợp với bạn', description: 'So khớp vị trí và kỹ năng để đề xuất tối đa 10 việc làm.' },
  ] as const;
  const tabs = [
    { key: 'saved', label: `${t('jobs.savedJobsTab')} (${savedIds.length})` },
    { key: 'applied', label: `Đã ứng tuyển (${appliedIds.length})` },
  ] as const;
  const visibleJobs = activeTab === 'all' ? filteredJobs.slice(0, visibleCount) : filteredJobs;

  const filters = (
    <div className="space-y-4">
      <div className="relative">
        <Search
          size={18}
          className="pointer-events-none absolute left-0 top-1/2 -translate-y-1/2 text-ink"
        />
        <input
          type="text"
          value={search}
          onChange={(e) => onSearchChange(e.target.value)}
          placeholder="Vị trí, công nghệ (React, Node, AI...), công ty hoặc địa điểm"
          className="w-full border-0 border-b border-ink bg-transparent py-3.5 pl-8 pr-8 text-base text-ink outline-none placeholder:text-slate-500 focus:border-brand md:text-[1.0625rem]"
        />
        {search && (
          <button
            onClick={() => onSearchChange('')}
            className="absolute right-0 top-1/2 -translate-y-1/2 p-1 text-slate-600 transition hover:text-ink cursor-pointer"
            title="Xóa từ khóa"
          >
            <X size={16} />
          </button>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2.5">
        <span className="mr-1 text-[13px] text-slate-500">
          {search.trim() ? `Lọc ${facetBase.length} kết quả:` : 'Lọc nhanh:'}
        </span>
        <CheckGroup
          title="Địa điểm"
          options={locationOptions}
          selected={locations}
          onToggle={(value) => toggleIn(setLocations, value)}
        />
        <CheckGroup
          title="Cấp bậc"
          options={LEVEL_OPTIONS.map((o) => ({ ...o, count: facetBase.filter((job) => job.experienceLevel === o.value).length }))}
          selected={levels}
          onToggle={(value) => toggleIn(setLevels, value)}
        />
        <CheckGroup
          title="Hình thức làm việc"
          options={TYPE_OPTIONS.map((o) => ({ ...o, count: facetBase.filter((job) => job.type.toLowerCase().includes(o.value.toLowerCase())).length }))}
          selected={jobTypes}
          onToggle={(value) => toggleIn(setJobTypes, value)}
        />
        {topSkills.length > 0 && (
          <CheckGroup
            title="Kỹ năng"
            options={topSkills.map(([skill, count]) => ({ value: skill, label: skill, count }))}
            selected={skillsPicked}
            onToggle={(value) => toggleIn(setSkillsPicked, value)}
          />
        )}
        <SalaryFilter value={salaryMin} onChange={setSalaryMin} />
        {isFilterActive && (
          <button
            type="button"
            onClick={resetFilters}
            className={`${textLink} ml-1 inline-flex items-center gap-1.5`}
          >
            <RotateCcw size={13} />
            <span>Đặt lại</span>
          </button>
        )}
      </div>
    </div>
  );

  return (
    <div className={!isCandidate ? 'min-h-[calc(var(--vh100)-theme(spacing.18))] bg-canvas' : ''}>
      <div
        className={
          !isCandidate
            ? 'mx-auto w-full max-w-[1680px] px-5 py-[clamp(2.5rem,5vh,4.5rem)] sm:px-8 lg:px-[clamp(2rem,4vw,5rem)]'
            : ''
        }
      >
        {/* Toast Notification */}
        {toastMessage && (
          <div className="fixed right-5 top-5 z-50 flex max-w-lg items-center gap-4 rounded-full bg-ink py-3 pl-6 pr-4 text-white shadow-sm animate-fade-in">
            <p className="text-sm">{toastMessage}</p>
            <button
              onClick={() => setToastMessage(null)}
              className="shrink-0 rounded-full p-1 text-white/60 transition hover:text-white cursor-pointer"
              aria-label="Đóng"
            >
              <X size={16} />
            </button>
          </div>
        )}

        {/* Page Header */}
        <header className="mb-8 border-b border-ink/15 pb-8">
          <div>
            <p className="jd-rise mb-3 text-sm font-medium text-brand md:text-[0.9375rem]">
              {canRecommend ? 'Việc làm dành cho bạn' : 'Khám phá cơ hội nghề nghiệp'}
            </p>
            <h1 className="jd-rise text-[clamp(2.5rem,3.8vw,4.25rem)] font-light leading-[1.05] tracking-[-0.03em] text-ink" style={jdDelay(80)}>
              {t('jobs.title')}
            </h1>
            <p className="jd-rise mt-4 max-w-3xl text-base leading-relaxed text-slate-600 md:text-[1.0625rem]" style={jdDelay(160)}>
              {t('jobs.subtitle')}
            </p>
            {isCandidate && (
              <Link
                to="/candidate/cv-job-fit"
                className={`${textLink} jd-rise mt-5 inline-flex items-center gap-1.5`}
                style={jdDelay(240)}
              >
                <span>Xem độ phù hợp CV với một việc</span>
                <ArrowRight size={14} />
              </Link>
            )}
          </div>

        </header>

        <div role="tablist" aria-label="Khám phá việc làm" className="mb-10 grid border-b border-ink/15 sm:grid-cols-2">
          {modes.map(({ key, label, description }, modeIndex) => {
            const selected = activeTab === key;
            return (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={selected}
                onClick={() => selectTab(key)}
                style={jdDelay(220 + modeIndex * 90)}
                className={`jd-rise jd-tab group relative flex items-start gap-5 py-6 text-left sm:pr-8 ${
                  modeIndex > 0 ? 'border-t border-ink/10 sm:border-l sm:border-t-0 sm:pl-8' : ''
                }`}
              >
                <span
                  className={`mt-1.5 text-sm font-medium tabular-nums transition-colors ${
                    selected ? 'text-brand' : 'text-slate-400 group-hover:text-slate-600'
                  }`}
                >
                  {String(modeIndex + 1).padStart(2, '0')}
                </span>
                <span className="min-w-0 flex-1">
                  <span
                    className={`flex items-center gap-2 text-[clamp(1.25rem,1.6vw,1.625rem)] leading-tight tracking-[-0.01em] transition-colors ${
                      selected ? 'font-medium text-ink' : 'font-light text-slate-500 group-hover:text-ink'
                    }`}
                  >
                    {label}
                    <ArrowRight
                      size={18}
                      aria-hidden="true"
                      className={`jd-tab-arrow shrink-0 ${selected ? 'text-brand' : 'text-slate-400'}`}
                    />
                  </span>
                  <span className={`mt-2 block text-sm leading-6 ${selected ? 'text-slate-600' : 'text-slate-500'}`}>
                    {description}
                  </span>
                </span>
                <span
                  aria-hidden="true"
                  className={`jd-tab-line absolute -bottom-px left-0 h-[2px] bg-brand ${
                    modeIndex > 0 ? 'sm:left-8' : ''
                  } right-0 sm:right-8 ${selected ? 'scale-x-100' : 'scale-x-0'}`}
                />
              </button>
            );
          })}
        </div>

        <div className="space-y-8">
          {/* Search & Filters: một thanh ngang phía trên danh sách việc làm */}
          {!isRecommended && <div className="border-b border-ink/15 pb-5">{filters}</div>}

          <section className="@container min-w-0">
            {isRecommended && (
              <div className="mb-5">
                <h2 className="text-2xl font-medium text-ink">Top 10 công việc phù hợp nhất với bạn</h2>
                <p className="mt-1 max-w-3xl text-sm leading-6 text-slate-600">
                  Điểm % chủ yếu dựa trên kỹ năng: 60% số kỹ năng JD bạn đã có, 20% số năm kinh nghiệm so với JD,
                  20% độ tương đồng nội dung CV và JD.
                </p>
              </div>
            )}
            {isRecommended && canRecommend && (
              <div className="mb-6 border-b border-ink/15 pb-5">
                <div className="flex flex-wrap items-end gap-4">
                  <label className="min-w-0 flex-1 text-sm text-slate-600">
                    Đề xuất theo
                    <select
                      aria-label="Nguồn đề xuất việc làm"
                      value={resumesFetched ? recommendationSource : ''}
                      disabled={!resumesFetched}
                      onChange={(event) => setChosenRecommendationSource(event.target.value)}
                      className={fieldBase}
                    >
                      {!resumesFetched && <option value="">Đang tải CV…</option>}
                      {recommendationResumes.map((resume) => (
                        <option key={resume.id} value={`cv:${resume.id}`}>
                          {resume.isDefault ? 'CV mặc định' : 'CV'}: {resume.name}
                        </option>
                      ))}
                      <option value="CAREER_PROFILE">Hồ sơ cá nhân</option>
                    </select>
                  </label>
                  <button type="button" disabled={recommendationsFetching || (waitingForVector && aiBusy) || isPending || !resumesFetched || !profileFetched}
                    onClick={() => void refreshRecommendations()}
                    className={`${textLink} inline-flex items-center gap-1.5 pb-3 disabled:opacity-50`}>
                    <RotateCcw size={14} /> Cập nhật đề xuất
                  </button>
                </div>
                {(recommendationsLoading || recommendationsFetching) && (
                  <p role="status" className="mt-2 text-sm leading-6 text-slate-600">Đang tìm việc làm phù hợp…</p>
                )}
              </div>
            )}
            {/* Tabs & Sort */}
            <div className="flex flex-col justify-between gap-3 border-b border-ink/40 @4xl:flex-row @4xl:items-end">
              <div role="tablist" aria-label="Hoạt động ứng tuyển" className="flex items-center gap-5 overflow-x-auto">
                {tabs.map((tab) => (
                  <button
                    key={tab.key}
                    type="button"
                    role="tab"
                    aria-selected={activeTab === tab.key}
                    onClick={() => selectTab(tab.key)}
                    className={`-mb-px whitespace-nowrap border-b-2 pb-3.5 text-base transition cursor-pointer md:text-[1.0625rem] ${
                      activeTab === tab.key
                        ? 'border-brand font-medium text-brand'
                        : 'border-transparent text-slate-600 hover:text-ink'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              <div className="flex items-center justify-between gap-5 pb-3.5 @4xl:justify-end">
                <span className="whitespace-nowrap text-sm text-slate-600 md:text-[0.9375rem]">
                  Tìm thấy <strong className="font-medium text-ink">{filteredJobs.length}</strong>{' '}
                  việc làm
                </span>
                {!isRecommended && <div className="flex items-center gap-2">
                  <span className="hidden whitespace-nowrap text-sm text-slate-600 md:inline md:text-[0.9375rem]">
                    {t('jobs.sortBy')}:
                  </span>
                  <select
                    value={sortBy}
                    onChange={(e) => chooseSort(e.target.value as SortKey)}
                    className="border-0 bg-transparent text-sm text-ink underline underline-offset-4 outline-none cursor-pointer md:text-[0.9375rem]"
                  >
                    {search.trim() && <option value="relevance">Liên quan nhất</option>}
                    <option value="newest">{t('jobs.sortNewest')}</option>
                    <option value="distance">Gần tôi nhất</option>
                    <option value="salary">{t('jobs.sortSalaryDesc')}</option>
                    <option value="match">{t('jobs.sortMatchDesc')}</option>
                  </select>
                </div>}
              </div>
            </div>

            {!isRecommended && sortBy === 'distance' && (
              <LocationNote state={userLocation} onRetry={requestUserLocation} />
            )}

            {/* Main Jobs Listing */}
            {activeTab === 'recommended' && !canRecommend ? (
              <div className="py-20 text-center">
                <p className="text-lg text-ink">Đăng nhập bằng tài khoản ứng viên để nhận đề xuất theo CV hoặc hồ sơ.</p>
                <Link to="/login" className={`${textLink} mt-5 inline-block`}>Đăng nhập</Link>
              </div>
            ) : activeTab === 'recommended' && recommendationsLoading ? (
              <div role="status" className="py-20 text-center text-slate-600">
                Đang tìm việc làm phù hợp…
              </div>
            ) : activeTab === 'recommended' && waitingForVector && !rankedJobs.length ? (
              <p role="status" className="py-16 text-center text-slate-600">
                Nguồn đã chọn cần tạo vector để so khớp. Đề xuất sẽ tự tải lại sau khi tác vụ AI đang chạy hoàn tất.
              </p>
            ) : activeTab === 'recommended' && recommendationsFailed && !waitingForVector ? (
              <div className="py-10">
                <ErrorState message={authErrorMessage(recommendationError, 'Không tải được đề xuất việc làm. Vui lòng thử lại.')} />
                {needsRecommendationData && (
                  <p className="mt-4 text-sm leading-6 text-slate-600">
                    Hãy kiểm tra CV đã xác nhận và cập nhật kỹ năng, mức lương kỳ vọng trong hồ sơ cá nhân.
                  </p>
                )}
                <div className="mt-4 flex flex-wrap gap-5">
                  <button type="button" disabled={recommendationsFetching} onClick={() => void refreshRecommendations()} className={textLink}>
                    Thử lại
                  </button>
                  <Link to="/candidate/resumes" className={textLink}>Kiểm tra CV</Link>
                  <Link to="/candidate/profile/edit" className={textLink}>Cập nhật hồ sơ cá nhân</Link>
                </div>
              </div>
            ) : activeTab !== 'recommended' && isPending ? (
              <Loading />
            ) : activeTab !== 'recommended' && isError ? (
              <ErrorState />
            ) : activeTab === 'recommended' && !rankedJobs.length ? (
              <div className="py-20 text-center">
                <h3 className="text-2xl font-light text-ink">Chưa có đề xuất từ nguồn dữ liệu đã chọn.</h3>
                <p className="mx-auto mt-3 max-w-lg text-base leading-7 text-slate-600">
                  {recommendationResult?.salaryFilter?.active && recommendationResult.salaryFilter.eligibleJobs === 0
                    ? 'Các việc làm hiện tại chưa đáp ứng điều kiện lương kỳ vọng trong hồ sơ. Bạn có thể cập nhật mức lương hoặc xem tất cả cơ hội.'
                    : recommendationResult?.retrieval?.status === 'NO_COMPATIBLE_VECTORS'
                      ? 'Danh mục việc làm chưa có vector tương thích để so khớp.'
                      : recommendationResult?.retrieval?.status === 'PROVIDER_ERROR'
                        ? 'Dịch vụ tạo vector đang tạm thời gián đoạn. Bạn có thể bấm Cập nhật đề xuất để thử lại.'
                        : 'Thử chọn CV khác hoặc hồ sơ cá nhân. Kiểm tra dữ liệu đã xác nhận và mức lương kỳ vọng của bạn.'}
                </p>
                <div className="mt-6 flex flex-wrap justify-center gap-5">
                  <button type="button" onClick={() => selectTab('all')} className={textLink}>Xem tất cả việc làm</button>
                  <Link to="/candidate/profile/edit" className={textLink}>Cập nhật hồ sơ cá nhân</Link>
                </div>
              </div>
            ) : !filteredJobs.length ? (
              <div className="py-24 text-center">
                <h3 className="text-2xl font-light text-ink">{t('jobs.noJobsMatch')}</h3>
                <p className="mx-auto mt-3 max-w-md text-base leading-7 text-slate-600">
                  Hãy thử điều chỉnh lại từ khóa tìm kiếm, địa điểm hoặc mức lương kỳ vọng để khám
                  phá thêm nhiều cơ hội.
                </p>
                <button
                  type="button"
                  onClick={resetFilters}
                  className={`${textLink} mt-6 inline-flex items-center gap-1.5`}
                >
                  <RotateCcw size={13} />
                  <span>Đặt lại tất cả bộ lọc</span>
                </button>
              </div>
            ) : (
              <div>
              <ul className="divide-y divide-ink/15">
                {visibleJobs.map((job, index) => {
                  const isSaved = savedIds.includes(job.id);
                  const isApplied = appliedIds.includes(job.id);
                  const quickMatch = job.semanticMatch?.method?.startsWith('SKILL_OVERLAP') ?? false;
                  const recommendationMatch = job.semanticMatch?.scoreKind === 'RECOMMENDATION_RULE_COVERAGE';
                  const vectorMatch = job.semanticMatch?.scoreKind === 'RECOMMENDATION_VECTOR_SIMILARITY';
                  const insufficientRequirements = !vectorMatch && (job.semanticMatch?.requirementCoverageAvailable === false
                    || (quickMatch && ['MISSING_SOURCE', 'TRUNCATED'].includes(job.semanticMatch?.extractionStatus ?? '')));
                  const fit = isRecommended ? fitByJob.get(job.id) : undefined;
                  const displayedScore = fit?.score ?? job.match;
                  const externalSource = job.externalSource || {
                    sourceName: 'ITviec',
                    sourceUrl: 'https://itviec.com',
                    sourceBadgeColor: '',
                  };

                  return (
                    <li
                      key={job.id}
                      onClick={(event) => openJobFromRow(event, job.id)}
                      className="jd-item group/job -mx-3 cursor-pointer rounded-xl px-3 py-6 transition-colors hover:bg-ink/[0.03]"
                      style={jdDelay(Math.min(index % 20, 12) * 45)}
                    >
                      <div className="grid gap-5 md:grid-cols-[minmax(0,1fr)_10rem] lg:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)_10rem] lg:gap-8">
                        {/* Title, company, description */}
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-baseline gap-x-3">
                            <Link
                              to={getJobDetailUrl(job.id)}
                              className="text-[clamp(1.125rem,1.3vw,1.375rem)] font-medium leading-snug text-ink transition group-hover/job:text-brand hover:text-brand"
                            >
                              {job.title}
                            </Link>
                          </div>
                          <p className="mt-1 text-[15px] text-slate-600">
                            {[job.company, displayLocation(job.location), job.posted].filter(Boolean).join(' · ')}
                            {sortBy === 'distance' && userCoords && !isRecommended && (
                              <DistanceTag km={nearestDistanceKm(job.location, userCoords)} />
                            )}
                          </p>
                          {isRecommended && (job.semanticMatch?.requiredYears != null || job.experienceLevel) && (
                            <p className="mt-1 text-sm text-slate-600">
                              Kinh nghiệm yêu cầu{' '}
                              {job.semanticMatch?.requiredYears != null ? `${job.semanticMatch.requiredYears} năm` : job.experienceLevel}
                            </p>
                          )}
                          <p className="mt-2 line-clamp-2 text-[15px] leading-6 text-slate-600">
                            {job.description}
                          </p>
                        </div>

                        {/* Skills, source, salary */}
                        <div className="min-w-0 text-[15px] md:col-span-2 md:row-start-2 lg:col-span-1 lg:row-start-auto">
                          {isRecommended && job.semanticMatch && (job.semanticMatch.matchedSkills.length > 0 || job.semanticMatch.missingSkills.length > 0) ? (
                            // recommendation-v7: BE so kỹ năng của tin với kỹ năng trong CV/hồ sơ.
                            <RecommendationSkills matched={job.semanticMatch.matchedSkills} missing={job.semanticMatch.missingSkills} />
                          ) : (
                          <div className="flex flex-wrap gap-1.5">
                            {job.skills.slice(0, 5).map((skill) => (
                              <span key={skill} className="jd-skill rounded-full border border-ink/15 px-2.5 py-0.5 text-[13px] text-ink">{skill}</span>
                            ))}
                            {job.skills.length > 5 && (
                              <span className="px-1 py-0.5 text-[13px] text-slate-600">+{job.skills.length - 5}</span>
                            )}
                          </div>
                          )}
                          <p className="mt-2.5 tabular-nums text-ink">{formatSalaryRange(job.salaryMin, job.salaryMax, job.salary)}</p>
                          <p className="mt-1 text-sm text-slate-600 md:text-[0.9375rem]">
                            Nguồn: {externalSource.sourceName}
                          </p>
                        </div>

                        {/* Match */}
                        <div>
                          {job.semanticMatch ? (
                            <>
                              <p className="text-[clamp(1.75rem,2vw,2.25rem)] font-light leading-none text-brand">{insufficientRequirements ? 'Chưa đủ dữ liệu' : `${displayedScore}%`}</p>
                              <div
                                className="mt-3 h-0.5 w-full bg-ink/10"
                                role={isRecommended ? 'progressbar' : undefined}
                                aria-label={isRecommended ? 'Điểm phù hợp' : undefined}
                                aria-valuenow={isRecommended ? displayedScore : undefined}
                              >
                                <div className="jd-bar h-full bg-brand" style={{ width: `${insufficientRequirements ? 0 : displayedScore}%` }} />
                              </div>
                              <p className="mt-2 text-sm text-slate-600">
                                {fit ? 'Độ phù hợp tổng hợp' : vectorMatch ? 'Độ tương đồng vị trí và kỹ năng' : recommendationMatch ? 'Độ bao phủ yêu cầu' : job.semanticMatch.evidenceReport?.verificationDeferred ? 'Độ bao phủ đã xác minh · còn yêu cầu chờ AI' : job.semanticMatch.evidenceReport ? 'Độ bao phủ yêu cầu bắt buộc' : quickMatch ? 'Đối chiếu yêu cầu' : <>Độ phù hợp · {job.match >= 85 ? 'Rất phù hợp'
                                  : job.match >= 70 ? 'Phù hợp tốt' : job.match >= 50 ? 'Phù hợp một phần' : 'Cần bổ sung kỹ năng'}</>}
                              </p>
                              {fit && <FitBreakdownList fit={fit} />}
                              {!vectorMatch && job.semanticMatch.recommendation && (
                                <p className="mt-2 text-xs leading-5 text-slate-500">{job.semanticMatch.recommendation}</p>
                              )}
                              {quickMatch && job.semanticMatch.experienceStatus === 'UNVERIFIED' && (
                                <p className="mt-2 text-xs leading-5 text-slate-500">Chưa đủ thông tin để đánh giá kinh nghiệm.</p>
                              )}
                            </>
                          ) : (
                            <p className="text-sm text-slate-500">Chưa đánh giá</p>
                          )}
                        </div>
                      </div>

                      {/* Actions */}
                      <div className="mt-4 flex flex-wrap items-center gap-x-6 gap-y-3">
                        <Link to={getJobDetailUrl(job.id)} className={textLink}>
                          Xem chi tiết
                        </Link>
                        {isCandidate && (
                          <>
                            <Link to={`/candidate/cv-job-fit?jobId=${job.id}${selectedResumeId ? `&cvId=${encodeURIComponent(selectedResumeId)}` : ''}`} className={textLink}>
                              Xem độ phù hợp
                            </Link>
                            <Link to={`/candidate/learning-path?jobId=${job.id}&build=1`} className={textLink}>
                              Tạo lộ trình học
                            </Link>
                          </>
                        )}
                        <button
                          type="button"
                          onClick={() => toggleSaveMutation.mutate(job.id)}
                          className={`${textLink} inline-flex items-center gap-1.5 ${isSaved ? 'text-brand' : ''}`}
                          title={isSaved ? 'Bỏ lưu việc làm' : 'Lưu việc làm'}
                        >
                          <Bookmark key={isSaved ? 'saved' : 'unsaved'} size={15} className={isSaved ? 'jd-pop fill-brand' : ''} />
                          <span>{isSaved ? 'Đã lưu' : 'Lưu'}</span>
                        </button>
                        {isApplied ? (
                          <span
                            className="ml-auto inline-flex min-h-10 items-center gap-2.5 rounded-full border border-brand px-5 text-[15px] text-brand"
                            title="Bạn đã ứng tuyển việc này. Trợ lý và trang Độ phù hợp CV sẽ dùng nó để hỗ trợ bạn."
                          >
                            <Check size={16} aria-hidden="true" />
                            <span>Đã ứng tuyển</span>
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setRedirectJob(job)}
                            className="ml-auto inline-flex min-h-10 items-center gap-3 rounded-full bg-ink px-5 text-[15px] text-white transition hover:bg-brand cursor-pointer"
                          >
                            <span>Ứng tuyển</span>
                            <ArrowRight size={16} />
                          </button>
                        )}
                      </div>
                      {activeTab === 'recommended' && job.semanticMatch && (
                        <p className="mt-4 text-xs text-slate-500">{recommendationSourceNote}</p>
                      )}
                    </li>
                  );
                })}
              </ul>
              {activeTab === 'all' && visibleCount < filteredJobs.length && (
                <button type="button" onClick={() => setVisibleCount((count) => count + 20)}
                  className="mt-4 rounded-full border border-ink/30 px-5 py-2 text-sm text-ink hover:border-brand hover:text-brand">
                  Xem thêm việc làm
                </button>
              )}
              </div>
            )}
          </section>
        </div>

        {/* External Application Redirect Confirmation Modal */}
        {redirectJob && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/50 p-4 animate-fade-in">
            <div className="w-full max-w-lg rounded-2xl bg-canvas p-7 shadow-sm">
              <div className="flex items-start justify-between gap-4">
                <h3 className="text-2xl font-light text-ink">{t('jobs.redirectModalTitle')}</h3>
                <button
                  onClick={() => setRedirectJob(null)}
                  className="p-1 text-slate-600 transition hover:text-ink cursor-pointer"
                  aria-label="Đóng"
                >
                  <X size={18} />
                </button>
              </div>

              <div className="mt-6 border-y border-ink/15 py-5">
                <p className="text-xs text-slate-600">Vị trí ứng tuyển</p>
                <h4 className="mt-1 text-lg font-medium text-ink">{redirectJob.title}</h4>
                <p className="mt-1 text-sm text-slate-600">
                  {redirectJob.company} · {displayLocation(redirectJob.location)} · {formatSalaryRange(redirectJob.salaryMin, redirectJob.salaryMax, redirectJob.salary)}
                </p>
                <p className="mt-3 text-sm text-slate-600">
                  Cổng tuyển dụng nguồn:{' '}
                  <span className="text-ink">
                    {redirectJob.externalSource?.sourceName || 'ITviec'}
                  </span>
                  {redirectJob.semanticMatch && <>
                    <span className="mx-2">·</span>
                    <span className="text-brand">{redirectJob.semanticMatch.scoreAvailable === false ? 'Chưa có điểm phù hợp' : `${redirectJob.match}% phù hợp`}</span>
                  </>}
                </p>
              </div>

              <p className="mt-5 text-sm leading-6 text-slate-600">
                Hãy kiểm tra yêu cầu tuyển dụng và chuẩn bị bản CV phù hợp để nộp trực tiếp
                trên website của doanh nghiệp.
              </p>

              {canRecommend && (
                <Link
                  to={`/candidate/applications?jobId=${encodeURIComponent(redirectJob.id)}${selectedResumeId ? `&cvId=${encodeURIComponent(selectedResumeId)}` : ''}`}
                  className={`${textLink} mt-4 inline-block`}
                >
                  Hỗ trợ ứng tuyển
                </Link>
              )}
              <div className="mt-7 flex flex-wrap items-center justify-end gap-6">
                <button type="button" onClick={() => setRedirectJob(null)} className={textLink}>
                  {t('common.cancel')}
                </button>
                <button
                  type="button"
                  onClick={() => confirmApply(redirectJob)}
                  disabled={applyMutation.isPending}
                  className="inline-flex items-center gap-2 rounded-full bg-ink px-6 py-2.5 text-sm text-white transition hover:bg-brand disabled:opacity-50 cursor-pointer"
                >
                  <span>
                    {applyMutation.isPending ? 'Đang chuyển hướng…' : t('jobs.confirmRedirect')}
                  </span>
                  <ArrowRight size={14} />
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

/** Kỹ năng đã có / còn thiếu so với tin tuyển dụng, lấy từ kết quả gợi ý việc làm của BE. */
function RecommendationSkills({ matched, missing }: { matched: string[]; missing: string[] }) {
  const LIMIT = 4;
  const group = (label: string, skills: string[], chip: string) => skills.length > 0 && (
    <div>
      <p className="text-[13px] text-slate-600">{label} ({skills.length})</p>
      <div className="mt-1 flex flex-wrap gap-1.5">
        {skills.slice(0, LIMIT).map((skill) => (
          <span key={skill} className={`jd-skill rounded-full px-2.5 py-0.5 text-[13px] ${chip}`}>{skill}</span>
        ))}
        {skills.length > LIMIT && (
          <span className="px-1 py-0.5 text-[13px] text-slate-600" title={skills.slice(LIMIT).join(', ')}>+{skills.length - LIMIT}</span>
        )}
      </div>
    </div>
  );
  return (
    <div className="space-y-2.5">
      {group('Bạn đã có', matched, 'border border-brand/40 bg-brand-50 text-brand')}
      {group('Còn thiếu', missing, 'border border-dashed border-ink/30 text-ink')}
    </div>
  );
}
