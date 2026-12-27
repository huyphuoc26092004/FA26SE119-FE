import { useState, useMemo } from 'react';
import { ArrowRight, RotateCcw, Search, X } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { getResumes, deleteResume, setDefaultResume } from '../../services/candidateService';
import type { Resume } from '../../types/domain';
import { ErrorState, Loading } from '../../components/ui';
import { useTranslation } from '../../i18n';
import { CheckGroup } from '../../components/common/FilterChips';
import { rankBm25, type SearchField } from '../../utils/textSearch';
import { VN_LOCATIONS, displayLocation, locationKeys } from '../../utils/vnLocation';

/** Trường tìm kiếm CV (giống Khám phá việc làm: không phân biệt dấu, xếp theo BM25). */
const CV_SEARCH_FIELDS: SearchField<Resume>[] = [
  { get: (cv) => cv.name, weight: 3 },
  { get: (cv) => cv.position, weight: 3 },
  { get: (cv) => cv.skills, weight: 2 },
  { get: (cv) => (cv.experience ?? []).map((e) => `${e.role} ${e.company}`), weight: 1.5 },
  { get: (cv) => displayLocation(cv.location), weight: 1 },
  { get: (cv) => cv.summary, weight: 0.5 },
];
type CvSort = 'relevance' | 'updated' | 'ats' | 'name';
const STATUS_IDS = ['Ready', 'Needs Review', 'Draft'] as const;
/** Ngày cập nhật dạng dd/mm/yyyy (backend trả ISO). */
const updatedLabel = (value: string) => {
  const t = Date.parse(value);
  return /^\d{4}-\d{2}-\d{2}/.test(value) && !Number.isNaN(t) ? new Date(t).toLocaleDateString('vi-VN') : value;
};
const updatedTime = (cv: Resume) => {
  const iso = Date.parse(cv.updatedAt);
  if (!Number.isNaN(iso)) return iso;
  const m = cv.updatedAt.match(/(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  return m ? new Date(+m[3], +m[2] - 1, +m[1]).getTime() : 0;
};

// Short page-only strings that have no i18n key yet.
const copy = {
  vi: {
    pageLabel: 'CV của tôi',
    headline: (n: number) => (n > 0 ? `${n} bản CV.` : 'Chưa có CV nào.'),
    subline: (hasDefault: boolean, n: number) =>
      n === 0
        ? 'Bắt đầu bản đầu tiên.'
        : hasDefault
        ? '1 bản đang dùng để ứng tuyển.'
        : 'Chọn một bản để ứng tuyển.',
    intro:
      'Quản lý các bản CV, xem điểm ATS và chọn bản chính để hệ thống dùng khi gợi ý việc làm.',
    createCv: 'Tạo CV',
    upload: 'Tải CV lên (PDF, DOCX)',
    colName: 'Tên CV',
    colAts: 'Điểm ATS',
    colUpdated: 'Cập nhật',
    primary: 'CV chính · đang dùng để ứng tuyển',
    secondary: 'Bản phụ',
    view: 'Xem CV',
    edit: 'Chỉnh sửa',
    setPrimary: 'Đặt làm CV chính',
    review: 'Đánh giá ATS',
    jobFit: 'So khớp việc làm',
    remove: 'Xoá',
    listView: 'Danh sách',
    gridView: 'Lưới',
    filterLabel: 'Lọc',
    status: 'Trạng thái',
    noMatch: 'Không có CV nào khớp với bộ lọc hiện tại.',
    clearFilters: 'Xoá bộ lọc',
    emptyHint:
      'Tải lên bản CV sẵn có để AI trích xuất và tính điểm ATS, hoặc tạo CV mới từng bước theo chuẩn tuyển dụng.',
    improvePrompt: 'Muốn tăng điểm ATS? Để AI phân tích CV chính và gợi ý chỉnh sửa.',
    improveLink: 'Phân tích & cải thiện bằng AI',
    defaultToast: 'Đã đặt làm CV chính.',
    deleteQuestion: 'Bạn có chắc chắn muốn xoá bản CV',
    deleting: 'Đang xoá…',
    closeToast: 'Đóng thông báo',
    clearSearch: 'Xoá tìm kiếm',
  },
  en: {
    pageLabel: 'My CVs',
    headline: (n: number) => (n > 0 ? `${n} CV${n > 1 ? 's' : ''}.` : 'No CVs yet.'),
    subline: (hasDefault: boolean, n: number) =>
      n === 0
        ? 'Start your first one.'
        : hasDefault
        ? '1 in use for applications.'
        : 'Pick one to apply with.',
    intro:
      'Manage your CVs, check ATS scores and choose the primary CV the system uses for job recommendations.',
    createCv: 'Create CV',
    upload: 'Upload CV (PDF, DOCX)',
    colName: 'CV name',
    colAts: 'ATS score',
    colUpdated: 'Updated',
    primary: 'Primary CV · used for applications',
    secondary: 'Secondary',
    view: 'View CV',
    edit: 'Edit',
    setPrimary: 'Make primary',
    review: 'ATS review',
    jobFit: 'Job fit',
    remove: 'Delete',
    listView: 'List',
    gridView: 'Grid',
    filterLabel: 'Filter',
    status: 'Status',
    noMatch: 'No CVs match the current filters.',
    clearFilters: 'Clear filters',
    emptyHint:
      'Upload an existing CV so AI can extract it and score it for ATS, or build a new CV step by step.',
    improvePrompt: 'Want a higher ATS score? Let AI analyse your primary CV and suggest edits.',
    improveLink: 'Analyse & improve with AI',
    defaultToast: 'Set as primary CV.',
    deleteQuestion: 'Are you sure you want to delete the CV',
    deleting: 'Deleting…',
    closeToast: 'Close notification',
    clearSearch: 'Clear search',
  },
};

// CV có tài liệu Word/PowerPoint mở thẳng trình sửa tài liệu trên trang chi tiết; CV còn lại sửa bằng biểu mẫu.
const editLink = (cv: Resume) =>
  cv.hasWordDocument ? `/candidate/resumes/${cv.id}?edit=word` : `/candidate/resumes/${cv.id}/edit`;

const textLink =
  'inline-flex items-center gap-1 border-b border-current pb-px text-sm transition-colors duration-150 hover:text-brand cursor-pointer';

const primaryButton =
  'inline-flex min-h-11 items-center justify-center gap-3 rounded-full bg-ink px-6 py-2.5 text-sm font-medium text-white transition-colors duration-150 hover:bg-brand-800 disabled:pointer-events-none disabled:opacity-50 cursor-pointer';

const toggle = (active: boolean) =>
  `pb-1 text-sm transition-colors duration-150 cursor-pointer whitespace-nowrap border-b ${
    active ? 'border-ink text-ink' : 'border-transparent text-slate-500 hover:text-ink'
  }`;

export default function ResumesPage() {
  const { t, isVietnamese } = useTranslation();
  const c = isVietnamese ? copy.vi : copy.en;
  const queryClient = useQueryClient();

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string[]>([]);
  const [locationFilter, setLocationFilter] = useState<string[]>([]);
  const [skillFilter, setSkillFilter] = useState<string[]>([]);
  const [sortBy, setSortBy] = useState<CvSort>('updated');
  const toggleIn = (setter: (fn: (prev: string[]) => string[]) => void, value: string) =>
    setter((prev) => (prev.includes(value) ? prev.filter((v) => v !== value) : [...prev, value]));
  const onSearchChange = (value: string) => {
    if (value.trim() && !searchQuery.trim() && sortBy === 'updated') setSortBy('relevance');
    if (!value.trim() && sortBy === 'relevance') setSortBy('updated');
    setSearchQuery(value);
  };
  const resetFilters = () => {
    setSearchQuery('');
    setStatusFilter([]);
    setLocationFilter([]);
    setSkillFilter([]);
    setSortBy('updated');
  };
  const [viewMode, setViewMode] = useState<'list' | 'grid'>('list');
  const [deleteModalCv, setDeleteModalCv] = useState<Resume | null>(null);
  const [successToast, setSuccessToast] = useState<string | null>(null);

  const { data: resumes, isPending, isError } = useQuery({
    queryKey: ['resumes'],
    queryFn: getResumes,
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => deleteResume(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['resumes'] });
      setDeleteModalCv(null);
      setSuccessToast(t('resumes.cvDeletedSuccess'));
      setTimeout(() => setSuccessToast(null), 4000);
    },
  });

  const setDefaultMutation = useMutation({
    mutationFn: (id: string) => setDefaultResume(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['resumes'] });
      setSuccessToast(c.defaultToast);
      setTimeout(() => setSuccessToast(null), 4000);
    },
  });

  // Kết quả sau ô tìm kiếm: làm nền để đếm số CV trong từng ô lọc (giống trang việc làm).
  const searched = useMemo(() => {
    const list = resumes ?? [];
    if (!searchQuery.trim()) return list.map((cv) => ({ cv, score: 0 }));
    return rankBm25(list, searchQuery, CV_SEARCH_FIELDS).map(({ item, score }) => ({ cv: item, score }));
  }, [resumes, searchQuery]);

  const filteredResumes = useMemo(() => {
    const rows = searched.filter(({ cv }) =>
      (!statusFilter.length || statusFilter.includes(cv.status === 'Processing' ? 'Needs Review' : cv.status))
      && (!locationFilter.length || locationKeys(cv.location).some((key) => locationFilter.includes(key)))
      && (!skillFilter.length || skillFilter.every((skill) => cv.skills?.some((s) => s.toLowerCase() === skill.toLowerCase()))));
    const sorted = [...rows].sort((a, b) => {
      if (sortBy === 'relevance' && searchQuery.trim()) return b.score - a.score;
      if (sortBy === 'ats') return (b.cv.atsScore ?? 0) - (a.cv.atsScore ?? 0);
      if (sortBy === 'name') return a.cv.name.localeCompare(b.cv.name, 'vi');
      return updatedTime(b.cv) - updatedTime(a.cv);
    });
    // CV chính luôn đứng đầu khi không tìm kiếm.
    if (!searchQuery.trim()) sorted.sort((a, b) => Number(!!b.cv.isDefault) - Number(!!a.cv.isDefault));
    return sorted.map(({ cv }) => cv);
  }, [searched, statusFilter, locationFilter, skillFilter, sortBy, searchQuery]);

  const facetBase = searched.map(({ cv }) => cv);
  const locationOptions = VN_LOCATIONS
    .map((loc) => ({ value: loc.key, label: loc.label, count: facetBase.filter((cv) => locationKeys(cv.location).includes(loc.key)).length }))
    .filter((o) => o.count > 0 || locationFilter.includes(o.value));
  const skillOptions = (() => {
    const counts = new Map<string, number>();
    facetBase.forEach((cv) => new Set(cv.skills ?? []).forEach((skill) => counts.set(skill, (counts.get(skill) ?? 0) + 1)));
    return [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 12)
      .map(([skill, count]) => ({ value: skill, label: skill, count }));
  })();

  const getStatusLabel = (status: string) => {
    switch (status) {
      case 'Ready':
        return t('resumes.statusReady');
      case 'Draft':
        return t('resumes.statusDraft');
      default:
        return t('resumes.statusReview');
    }
  };

  const total = resumes?.length ?? 0;
  const defaultCv = resumes?.find((cv) => cv.isDefault);
  const analysisTarget = defaultCv ?? resumes?.[0];
  const isFiltered = searchQuery !== '' || statusFilter.length > 0 || locationFilter.length > 0 || skillFilter.length > 0;

  const subline = (cv: Resume) =>
    cv.isDefault ? (
      <p className="mt-1 text-sm text-brand">{c.primary}</p>
    ) : (
      <p className="mt-1 text-sm text-slate-600">
        {[c.secondary, cv.position, cv.location ? displayLocation(cv.location) : '', getStatusLabel(cv.status)].filter(Boolean).join(' · ')}
      </p>
    );

  const secondaryLinks = (cv: Resume) => (
    <div className="mt-2.5 flex flex-wrap gap-x-4 gap-y-1.5 text-[13px] text-slate-600">
      <Link to={`/candidate/resumes/${cv.id}/analysis`} className={`${textLink} text-[13px]`}>
        {c.review}
      </Link>
      <Link to={`/candidate/cv-job-fit?cvId=${cv.id}`} className={`${textLink} text-[13px]`}>
        {c.jobFit}
      </Link>
      <button
        type="button"
        onClick={() => setDeleteModalCv(cv)}
        className={`${textLink} text-[13px] hover:text-danger`}
      >
        {c.remove}
      </button>
    </div>
  );

  const primaryLinks = (cv: Resume) => (
    <div className="flex flex-wrap gap-x-5 gap-y-2 sm:flex-col sm:items-start sm:gap-y-2">
      <Link to={`/candidate/resumes/${cv.id}`} className={`${textLink} text-ink`}>
        {c.view}
      </Link>
      <Link to={editLink(cv)} className={`${textLink} text-ink`}>
        {c.edit}
      </Link>
      {!cv.isDefault && (
        <button
          type="button"
          onClick={() => setDefaultMutation.mutate(cv.id)}
          disabled={setDefaultMutation.isPending}
          className={`${textLink} text-brand hover:text-ink disabled:opacity-50`}
        >
          {c.setPrimary}
        </button>
      )}
    </div>
  );

  return (
    <div className="w-full max-w-[min(100%,84rem)] pb-[clamp(2rem,5vw,4rem)]">
      {/* Headline */}
      <header>
        <p className="text-sm text-brand">{c.pageLabel}</p>
        <h1 className="mt-[clamp(1.25rem,3vw,2rem)] text-[clamp(2.25rem,5vw,4.25rem)] font-normal leading-[1.08] tracking-[-0.03em] text-ink">
          {c.headline(total)}
          <span className="block text-brand">{c.subline(!!defaultCv, total)}</span>
        </h1>
        <p className="mt-[clamp(1.25rem,2.5vw,1.75rem)] max-w-[38rem] text-[clamp(1rem,1.3vw,1.125rem)] leading-8 text-slate-600">
          {c.intro}
        </p>

        <div className="mt-[clamp(1.75rem,3.5vw,2.5rem)] flex flex-wrap items-center gap-x-7 gap-y-4">
          <Link to="/candidate/resumes/create" className={primaryButton}>
            {c.createCv}
            <ArrowRight size={16} aria-hidden="true" />
          </Link>
          <Link to="/candidate/resumes/upload" className={`${textLink} text-[15px] text-ink`}>
            {c.upload}
          </Link>
        </div>
      </header>

      {/* Toast */}
      {successToast && (
        <div
          role="status"
          className="mt-8 flex items-center justify-between gap-4 border-y border-brand-200 py-3 text-sm text-brand"
        >
          <p>{successToast}</p>
          <button
            type="button"
            onClick={() => setSuccessToast(null)}
            aria-label={c.closeToast}
            className="p-1 text-brand transition-colors hover:text-ink cursor-pointer"
          >
            <X size={16} />
          </button>
        </div>
      )}

      {/* Search & filters: cùng kiểu với Khám phá việc làm */}
      <section className="mt-[clamp(2.5rem,5vw,3.75rem)] space-y-4 border-b border-ink/15 pb-5">
        <div className="relative">
          <Search size={18} aria-hidden="true" className="pointer-events-none absolute left-0 top-1/2 -translate-y-1/2 text-ink" />
          <input
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder={isVietnamese ? 'Tên CV, vị trí, kỹ năng, công ty hoặc địa điểm' : 'CV name, role, skill, company or location'}
            aria-label={t('resumes.searchPlaceholder')}
            className="w-full border-0 border-b border-ink bg-transparent py-3.5 pl-8 pr-8 text-base text-ink outline-none placeholder:text-slate-500 focus:border-brand md:text-[1.0625rem]"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => onSearchChange('')}
              aria-label={c.clearSearch}
              className="absolute right-0 top-1/2 -translate-y-1/2 p-1 text-slate-600 transition hover:text-ink cursor-pointer"
            >
              <X size={16} />
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <span className="mr-1 text-[13px] text-slate-500">
            {searchQuery.trim() ? `Lọc ${facetBase.length} kết quả:` : 'Lọc nhanh:'}
          </span>
          <CheckGroup
            title={c.status}
            options={STATUS_IDS.map((id) => ({
              value: id,
              label: getStatusLabel(id),
              count: facetBase.filter((cv) => (cv.status === 'Processing' ? 'Needs Review' : cv.status) === id).length,
            }))}
            selected={statusFilter}
            onToggle={(value) => toggleIn(setStatusFilter, value)}
          />
          <CheckGroup
            title="Địa điểm"
            options={locationOptions}
            selected={locationFilter}
            onToggle={(value) => toggleIn(setLocationFilter, value)}
          />
          {skillOptions.length > 0 && (
            <CheckGroup
              title="Kỹ năng"
              options={skillOptions}
              selected={skillFilter}
              onToggle={(value) => toggleIn(setSkillFilter, value)}
            />
          )}
          {isFiltered && (
            <button type="button" onClick={resetFilters} className={`${textLink} ml-1 text-ink`}>
              <RotateCcw size={13} aria-hidden="true" />
              {c.clearFilters}
            </button>
          )}
        </div>
      </section>

      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-ink/40 py-3.5">
        <span className="text-sm text-slate-600 md:text-[0.9375rem]">
          Tìm thấy <strong className="font-medium text-ink">{filteredResumes.length}</strong> CV
        </span>
        <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
          <label className="flex items-center gap-2 text-sm text-slate-600 md:text-[0.9375rem]">
            <span className="hidden md:inline">Sắp xếp:</span>
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as CvSort)}
              className="border-0 bg-transparent text-sm text-ink underline underline-offset-4 outline-none cursor-pointer md:text-[0.9375rem]"
            >
              {searchQuery.trim() && <option value="relevance">Liên quan nhất</option>}
              <option value="updated">Mới cập nhật</option>
              <option value="ats">Điểm ATS cao nhất</option>
              <option value="name">Tên A–Z</option>
            </select>
          </label>
          <div className="flex items-center gap-4 sm:border-l sm:border-border sm:pl-5">
            <button type="button" aria-pressed={viewMode === 'list'} onClick={() => setViewMode('list')} className={toggle(viewMode === 'list')}>
              {c.listView}
            </button>
            <button type="button" aria-pressed={viewMode === 'grid'} onClick={() => setViewMode('grid')} className={toggle(viewMode === 'grid')}>
              {c.gridView}
            </button>
          </div>
        </div>
      </div>

      {/* Main content */}
      <section>
        {isPending ? (
          <Loading />
        ) : isError ? (
          <ErrorState />
        ) : !filteredResumes.length ? (
          <div className="border-b border-border py-12">
            {isFiltered && total > 0 ? (
              <div className="flex flex-wrap items-baseline justify-between gap-4">
                <p className="text-[15px] text-slate-600">{c.noMatch}</p>
                <button
                  type="button"
                  onClick={resetFilters}
                  className={`${textLink} text-ink`}
                >
                  {c.clearFilters}
                </button>
              </div>
            ) : (
              <>
                <p className="text-[clamp(1.25rem,2vw,1.5rem)] font-normal tracking-[-0.01em] text-ink">
                  {t('resumes.emptyResumes')}
                </p>
                <p className="mt-2 max-w-xl text-[15px] leading-7 text-slate-600">{c.emptyHint}</p>
                <div className="mt-6 flex flex-wrap items-center gap-x-7 gap-y-4">
                  <Link to="/candidate/resumes/create" className={primaryButton}>
                    {c.createCv}
                    <ArrowRight size={16} aria-hidden="true" />
                  </Link>
                  <Link to="/candidate/resumes/upload" className={`${textLink} text-ink`}>
                    {c.upload}
                  </Link>
                </div>
              </>
            )}
          </div>
        ) : viewMode === 'list' ? (
          <div>
            {/* Column headings (desktop) */}
            <div className="hidden grid-cols-[minmax(0,1fr)_6rem_9rem_11rem] gap-6 border-b border-border py-4 text-[13px] text-slate-600 md:grid">
              <span>{c.colName}</span>
              <span className="text-right">{c.colAts}</span>
              <span>{c.colUpdated}</span>
              <span className="sr-only">{c.view}</span>
            </div>

            <ul>
              {filteredResumes.map((cv) => (
                <li
                  key={cv.id}
                  className="grid gap-4 border-b border-border py-6 md:grid-cols-[minmax(0,1fr)_6rem_9rem_11rem] md:items-center md:gap-6"
                >
                  <div className="min-w-0">
                    <Link
                      to={`/candidate/resumes/${cv.id}`}
                      className="break-words text-[clamp(1.0625rem,1.4vw,1.25rem)] text-ink transition-colors hover:text-brand"
                    >
                      {cv.name}
                    </Link>
                    {subline(cv)}
                    {secondaryLinks(cv)}
                  </div>

                  <div className="flex items-baseline gap-4 md:contents">
                    <p className="text-[clamp(1.75rem,2.6vw,2rem)] font-normal leading-none tracking-[-0.02em] text-brand tabular-nums md:text-right">
                      <span className="sr-only">{c.colAts}: </span>
                      {(cv.atsScoreAvailable ?? cv.atsScore > 0) ? cv.atsScore : '—'}
                    </p>
                    <p className="text-sm text-slate-600">
                      <span className="md:sr-only">{c.colUpdated} </span>
                      {updatedLabel(cv.updatedAt)}
                    </p>
                  </div>

                  {primaryLinks(cv)}
                </li>
              ))}
            </ul>
          </div>
        ) : (
          <ul className="mt-8 grid gap-x-[clamp(1.5rem,3vw,2.5rem)] gap-y-10 sm:grid-cols-2 xl:grid-cols-3">
            {filteredResumes.map((cv) => (
              <li key={cv.id} className="flex flex-col border-t border-slate-400 pt-5">
                <div className="flex items-start justify-between gap-4">
                  <div className="min-w-0">
                    <Link
                      to={`/candidate/resumes/${cv.id}`}
                      className="break-words text-[17px] text-ink transition-colors hover:text-brand"
                    >
                      {cv.name}
                    </Link>
                    {subline(cv)}
                  </div>
                  <p className="shrink-0 text-[2rem] font-normal leading-none tracking-[-0.02em] text-brand tabular-nums">
                    <span className="sr-only">{c.colAts}: </span>
                    {(cv.atsScoreAvailable ?? cv.atsScore > 0) ? cv.atsScore : '—'}
                  </p>
                </div>

                <dl className="mt-5 text-sm">
                  <div className="flex justify-between gap-4 border-t border-border py-2.5">
                    <dt className="text-slate-600">{c.colUpdated}</dt>
                    <dd className="text-ink">{updatedLabel(cv.updatedAt)}</dd>
                  </div>
                  <div className="flex justify-between gap-4 border-y border-border py-2.5">
                    <dt className="text-slate-600">{c.status}</dt>
                    <dd className="text-ink">{getStatusLabel(cv.status)}</dd>
                  </div>
                </dl>

                <div className="mt-5 flex flex-wrap gap-x-5 gap-y-2">
                  <Link to={`/candidate/resumes/${cv.id}`} className={`${textLink} text-ink`}>
                    {c.view}
                  </Link>
                  <Link to={editLink(cv)} className={`${textLink} text-ink`}>
                    {c.edit}
                  </Link>
                  {!cv.isDefault && (
                    <button
                      type="button"
                      onClick={() => setDefaultMutation.mutate(cv.id)}
                      disabled={setDefaultMutation.isPending}
                      className={`${textLink} text-brand hover:text-ink disabled:opacity-50`}
                    >
                      {c.setPrimary}
                    </button>
                  )}
                </div>
                {secondaryLinks(cv)}
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Improve prompt */}
      {analysisTarget && (
        <section className="mt-[clamp(3rem,6vw,4.5rem)] flex flex-col gap-3 border-t border-ink pt-6 sm:flex-row sm:items-baseline sm:justify-between sm:gap-8">
          <p className="text-[15px] text-ink">{c.improvePrompt}</p>
          <Link
            to={`/candidate/resumes/${analysisTarget.id}/analysis`}
            className={`${textLink} shrink-0 text-[15px] text-brand hover:text-ink`}
          >
            {c.improveLink}
          </Link>
        </section>
      )}

      {/* Delete confirmation */}
      {deleteModalCv && (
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
            <p className="mt-4 text-[15px] leading-7 text-ink">
              {c.deleteQuestion} <span className="font-medium">"{deleteModalCv.name}"</span>?
            </p>
            <p className="mt-2 text-sm leading-6 text-slate-600">{t('resumes.deleteConfirmDesc')}</p>
            <div className="mt-7 flex flex-wrap items-center justify-end gap-x-6 gap-y-3">
              <button
                type="button"
                onClick={() => setDeleteModalCv(null)}
                disabled={deleteMutation.isPending}
                className={`${textLink} text-ink disabled:opacity-50`}
              >
                {t('resumes.cancel')}
              </button>
              <button
                type="button"
                onClick={() => deleteMutation.mutate(deleteModalCv.id)}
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
