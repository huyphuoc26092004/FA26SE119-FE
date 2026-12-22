import { useMemo, useState } from 'react';
import { ChevronDown, LocateFixed, MapPin, RotateCcw, Search, X } from 'lucide-react';
import { CheckGroup } from '../../../components/common/FilterChips';
import { useTranslation } from '../../../i18n';
import type { Job } from '../../../types/domain';
import { rankBm25, type SearchField } from '../../../utils/textSearch';
import { useUserLocation } from '../../../utils/useUserLocation';
import { displayLocation, locationKeys, nearestDistanceKm, VN_LOCATIONS } from '../../../utils/vnLocation';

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
  const applyDraft = () => apply(Math.max(0, Math.round(Number(draft) || 0)));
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
        <div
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
              onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); applyDraft(); } }}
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
            <button type="button" onClick={applyDraft} className="rounded-full bg-ink px-4 py-1.5 text-sm text-white transition hover:bg-brand">Áp dụng</button>
          </div>
        </div>
      )}
    </div>
  );
}

export function DistanceTag({ km }: { km: number }) {
  if (!Number.isFinite(km)) return null;
  return (
    <span className="ml-2 inline-flex items-center gap-1 rounded-full bg-brand/5 px-2 py-0.5 text-xs tabular-nums text-brand">
      <MapPin size={11} aria-hidden="true" />
      {km < 1 ? 'Dưới 1 km' : `~${Math.round(km)} km`}
    </span>
  );
}

function LocationNote({ state, onRetry, nearby }: { state: ReturnType<typeof useUserLocation>['state']; onRetry: () => void; nearby: boolean }) {
  if (state.status === 'ready') {
    return (
      <p className="mt-4 flex items-center gap-2 text-sm text-slate-600">
        <LocateFixed size={14} className="text-brand" aria-hidden="true" />
        {nearby ? "Hiện việc trong khoảng " + NEARBY_KM + " km từ vị trí của bạn" : "Sắp xếp từ gần đến xa"}{state.near ? ` (gần ${state.near.label})` : ''}. Khoảng cách ước tính theo trung tâm địa phương.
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


const NEARBY_KM = 50;
const newestFirst = (a: Job, b: Job) => (Date.parse(b.postedAt ?? '') || 0) - (Date.parse(a.postedAt ?? '') || 0);

export function useJobCatalogFilters(source: Job[], sortNewest = true) {
  const [search, setSearch] = useState('');
  const [locations, setLocations] = useState<string[]>([]);
  const [levels, setLevels] = useState<string[]>([]);
  const [jobTypes, setJobTypes] = useState<string[]>([]);
  const [skillsPicked, setSkillsPicked] = useState<string[]>([]);
  const [salaryMin, setSalaryMin] = useState(0);
  const [nearby, setNearby] = useState(false);
  const [sortBy, setSortBy] = useState<SortKey>('newest');
  const { state: userLocation, request: requestUserLocation } = useUserLocation();

  const chooseSort = (value: SortKey) => {
    setSortBy(value);
    if (value === 'distance' && userLocation.status !== 'ready' && userLocation.status !== 'asking') {
      requestUserLocation();
    }
  };
  const toggleNearby = () => {
    if (nearby) {
      setNearby(false);
    } else {
      setNearby(true);
      chooseSort('distance');
    }
  };
  const isFilterActive = Boolean(search.trim() || locations.length || levels.length || jobTypes.length || skillsPicked.length || salaryMin || nearby || sortBy === 'distance');
  const resetFilters = () => {
    setSearch('');
    setLocations([]);
    setLevels([]);
    setJobTypes([]);
    setSkillsPicked([]);
    setSalaryMin(0);
    setNearby(false);
    if (sortBy === 'relevance' || sortBy === 'distance') setSortBy('newest');
  };
  const ranked = useMemo(() => search.trim()
    ? rankBm25(source, search, JOB_SEARCH_FIELDS)
    : source.map((item) => ({ item, score: 0 })), [search, source]);
  const distances = useMemo(() => userLocation.status === 'ready' && (nearby || sortBy === 'distance')
    ? new Map(source.map((job) => [job.id, nearestDistanceKm(job.location, userLocation)]))
    : null, [userLocation, nearby, sortBy, source]);
  const distanceFor = (job: Job) => distances?.get(job.id) ?? Infinity;
  const facetBase = useMemo(() => {
    const matching = ranked.map(({ item }) => item);
    return nearby && distances ? matching.filter((job) => (distances.get(job.id) ?? Infinity) <= NEARBY_KM) : matching;
  }, [ranked, nearby, distances]);

  const jobs = useMemo(() => {
    const list = facetBase.filter((job) =>
      (!locations.length || locationKeys(job.location).some((key) => locations.includes(key))) &&
      (!levels.length || (job.experienceLevel && levels.includes(job.experienceLevel))) &&
      (!jobTypes.length || jobTypes.some((type) => job.type.toLowerCase().includes(type.toLowerCase()))) &&
      skillsPicked.every((skill) => job.skills.some((value) => value.toLowerCase() === skill.toLowerCase())) &&
      (!salaryMin || (job.salaryMax ?? job.salaryMin ?? 0) >= salaryMin * 1_000_000)
    );
    if (sortBy === 'distance' && distances) {
      list.sort((a, b) => ((distances.get(a.id) ?? Infinity) - (distances.get(b.id) ?? Infinity)) || newestFirst(a, b));
    } else if (sortBy === 'salary') {
      list.sort((a, b) => (b.salaryMax ?? b.salaryMin ?? 0) - (a.salaryMax ?? a.salaryMin ?? 0));
    } else if (sortBy === 'match') {
      list.sort((a, b) => {
        const aRank = a.semanticMatch?.rankPosition;
        const bRank = b.semanticMatch?.rankPosition;
        return aRank != null && bRank != null ? aRank - bRank : b.match - a.match;
      });
    } else if (sortNewest && sortBy !== 'relevance') {
      list.sort(newestFirst);
    }
    return list;
  }, [facetBase, locations, levels, jobTypes, skillsPicked, salaryMin, sortBy, distances, sortNewest]);

  const topSkills = useMemo(() => {
    const counts = new Map<string, number>();
    facetBase.forEach((job) => new Set(job.skills).forEach((skill) => counts.set(skill, (counts.get(skill) ?? 0) + 1)));
    return [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).filter(([skill]) => !skillsPicked.includes(skill)).slice(0, 10)
      .concat(skillsPicked.map((skill) => [skill, counts.get(skill) ?? 0] as [string, number]));
  }, [facetBase, skillsPicked]);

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

  return { jobs, search, onSearchChange, sortBy, chooseSort, nearby, toggleNearby, userLocation, requestUserLocation, distanceFor, resetFilters, locations, setLocations, levels, setLevels, jobTypes, setJobTypes, skillsPicked, setSkillsPicked, salaryMin, setSalaryMin, facetBase, topSkills, locationOptions, isFilterActive };
}

export function JobCatalogFilters({ filters }: { filters: ReturnType<typeof useJobCatalogFilters> }) {
  const { search, onSearchChange, sortBy, nearby, toggleNearby, userLocation, requestUserLocation, resetFilters, locations, setLocations, levels, setLevels, jobTypes, setJobTypes, skillsPicked, setSkillsPicked, salaryMin, setSalaryMin, facetBase, topSkills, locationOptions, isFilterActive } = filters;
  const toggleIn = (setter: (update: (prev: string[]) => string[]) => void, value: string) =>
    setter((prev) => prev.includes(value) ? prev.filter((item) => item !== value) : [...prev, value]);
  const textLink = "text-sm text-ink underline underline-offset-4 hover:text-brand";
  return (
    <div className="space-y-4">
      <div className="relative">
        <Search
          size={18}
          aria-hidden="true"
          className="pointer-events-none absolute left-0 top-1/2 -translate-y-1/2 text-ink"
        />
        <input
          type="search"
          aria-label="Tìm việc làm"
          onKeyDown={(e) => { if (e.key === "Enter") e.preventDefault(); }}
          value={search}
          onChange={(e) => onSearchChange(e.target.value)}
          placeholder="Vị trí, công nghệ (React, Node, AI...), công ty hoặc địa điểm"
          className="w-full border-0 border-b border-ink bg-transparent py-3.5 pl-8 pr-8 text-base text-ink outline-none placeholder:text-slate-500 focus:border-brand md:text-[1.0625rem]"
        />
        {search && (
          <button
            type="button"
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
        <button type="button" aria-pressed={nearby} onClick={toggleNearby}
          className={`inline-flex min-h-10 items-center gap-2 rounded-full border px-4 text-sm ${nearby ? "border-brand bg-brand/5 text-brand" : "border-ink/20 text-ink hover:border-ink"}`}>
          <LocateFixed size={14} aria-hidden="true" /> Gần vị trí tôi ({NEARBY_KM} km)
        </button>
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
      {(nearby || sortBy === "distance") && <LocationNote state={userLocation} onRetry={requestUserLocation} nearby={nearby} />}
    </div>
  );

}

export function JobCatalogSort({ filters, showMatch = false }: { filters: ReturnType<typeof useJobCatalogFilters>; showMatch?: boolean }) {
  const { t } = useTranslation();
  return (
    <label className="flex items-center gap-2">
      <span className="sr-only md:not-sr-only md:text-sm md:text-slate-600">{t('jobs.sortBy')}</span>
      <select
        value={filters.sortBy}
        onChange={(event) => filters.chooseSort(event.target.value as SortKey)}
        className="cursor-pointer border-0 bg-transparent text-sm text-ink underline underline-offset-4"
      >
        {filters.search.trim() && <option value="relevance">Liên quan nhất</option>}
        <option value="newest">{t('jobs.sortNewest')}</option>
        <option value="distance">Gần tôi nhất</option>
        <option value="salary">{t('jobs.sortSalaryDesc')}</option>
        {showMatch && <option value="match">{t('jobs.sortMatchDesc')}</option>}
      </select>
    </label>
  );
}
