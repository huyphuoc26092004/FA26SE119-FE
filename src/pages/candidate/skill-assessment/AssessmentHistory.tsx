import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { listAssessmentHistory, skillTestHref, type AssessmentHistoryItem } from '../../../services/skillPathService';

const field = 'block h-10 w-full border-0 border-b border-slate-400 bg-transparent px-0 text-[13px] text-ink outline-none transition-colors placeholder:text-slate-500 hover:border-ink focus:border-ink';

const dayKey = (iso: string) => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime())
    ? ''
    : `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

function reviewHref(item: AssessmentHistoryItem) {
  const params = new URLSearchParams({ assessmentSessionId: item.id, cvId: item.resumeId || 'none' });
  if (item.jobId) params.set('jobId', item.jobId);
  return `/candidate/skill-assessment/test-result?${params}`;
}

/** Lịch sử bài chuẩn bị phỏng vấn: nhóm theo tiêu đề công việc, lọc theo tên và khoảng ngày. */
export function AssessmentHistory({ vi, onOpen, limit }: { vi: boolean; onOpen: (item: AssessmentHistoryItem) => void; limit?: number }) {
  const query = useQuery({ queryKey: ['jdAssessments', 'history'], queryFn: listAssessmentHistory, staleTime: 30_000 });
  const [text, setText] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [openTitle, setOpenTitle] = useState<string | null>(null);
  const locale = vi ? 'vi-VN' : 'en-GB';

  const groups = useMemo(() => {
    const needle = text.trim().toLowerCase();
    const map = new Map<string, AssessmentHistoryItem[]>();
    for (const item of query.data ?? []) {
      const day = dayKey(item.createdAt);
      if (from && day < from) continue;
      if (to && day > to) continue;
      if (needle && !item.jobTitle.toLowerCase().includes(needle)) continue;
      const key = item.jobTitle.trim() || '—';
      map.set(key, [...(map.get(key) ?? []), item]);
    }
    return [...map.entries()];
  }, [query.data, text, from, to]);

  const filtered = !!(text || from || to);
  const [datesOpen, setDatesOpen] = useState(false);
  // Chỉ hiện vài công việc đầu để lịch sử không chiếm cả trang; khi đang lọc thì hiện hết.
  const [showAll, setShowAll] = useState(false);
  const collapsed = !!limit && !filtered && !showAll && groups.length > limit;
  const shown = collapsed ? groups.slice(0, limit) : groups;
  const total = query.data?.length ?? 0;
  return (
    <div>
      <div className="flex items-baseline justify-between gap-3 border-b border-ink pb-2.5">
        <h2 className="text-[15px] font-medium text-ink">{vi ? 'Lịch sử kiểm tra' : 'Assessment history'}</h2>
        <span className="text-[12px] tabular-nums text-slate-500">{vi ? `${total} bài` : `${total} tests`}</span>
      </div>
      <label className="mt-3 block">
        <span className="sr-only">{vi ? 'Tìm theo tiêu đề' : 'Search by title'}</span>
        <input value={text} onChange={(e) => setText(e.target.value)} placeholder={vi ? 'Tìm theo tiêu đề…' : 'Search by title…'} className={field} />
      </label>
      <div className="mt-2 flex flex-wrap items-baseline gap-x-4 gap-y-1 text-[12px]">
        <button type="button" onClick={() => setDatesOpen((o) => !o)} aria-expanded={datesOpen || !!(from || to)} className="cursor-pointer text-slate-600 underline-offset-4 hover:text-ink hover:underline">
          {vi ? 'Lọc theo ngày' : 'Filter by date'}
        </button>
        {filtered && (
          <button type="button" onClick={() => { setText(''); setFrom(''); setTo(''); }} className="cursor-pointer text-slate-600 underline underline-offset-4 hover:text-ink">
            {vi ? 'Xoá lọc' : 'Clear'}
          </button>
        )}
      </div>
      {(datesOpen || from || to) && (
        <div className="mt-2 grid grid-cols-2 gap-3">
          <label className="text-[12px] text-slate-500">
            {vi ? 'Từ ngày' : 'From'}
            <input type="date" value={from} max={to || undefined} onChange={(e) => setFrom(e.target.value)} className={`${field} mt-1`} />
          </label>
          <label className="text-[12px] text-slate-500">
            {vi ? 'Đến ngày' : 'To'}
            <input type="date" value={to} min={from || undefined} onChange={(e) => setTo(e.target.value)} className={`${field} mt-1`} />
          </label>
        </div>
      )}

      {query.isPending ? (
        <p className="border-b border-border py-4 text-[13px] text-slate-500">{vi ? 'Đang tải lịch sử…' : 'Loading history…'}</p>
      ) : query.isError ? (
        <p role="alert" className="border-b border-border py-4 text-[13px] text-danger">{vi ? 'Không tải được lịch sử.' : 'Could not load history.'}</p>
      ) : groups.length === 0 ? (
        <p className="border-b border-border py-4 text-[13px] text-slate-500">
          {filtered ? (vi ? 'Không có bài nào khớp bộ lọc.' : 'No assessments match the filter.') : vi ? 'Chưa có bài nào.' : 'None yet.'}
        </p>
      ) : (
        <ul className="mt-2">
          {shown.map(([title, items]) => {
            const open = openTitle === title || (groups.length === 1 && openTitle === null);
            const best = Math.max(...items.map((i) => i.score ?? -1));
            return (
              <li key={title} className="border-b border-border">
                <button type="button" onClick={() => setOpenTitle(open ? '' : title)} aria-expanded={open} className="flex w-full cursor-pointer items-center justify-between gap-3 py-3 text-left">
                  <span className="min-w-0">
                    <span className="block text-[14px] leading-5 text-ink">{title}</span>
                    <span className="mt-0.5 block text-[12px] text-slate-500">
                      {vi ? `${items.length} lần làm` : `${items.length} attempts`}
                      {' · '}
                      {new Date(items[0].createdAt).toLocaleDateString(locale)}
                    </span>
                  </span>
                  <span className={`shrink-0 text-[14px] tabular-nums ${best < 0 ? 'text-slate-500' : best >= 70 ? 'font-medium text-brand' : 'font-medium text-danger'}`}>
                    {best >= 0 ? `${best}%` : vi ? 'Chưa có điểm' : 'No score'}
                  </span>
                </button>
                {open && (
                  <ol className="mb-3 border-l border-border pl-3">
                    {items.map((item) => (
                      <li key={item.id} className="py-1.5 text-[12px]">
                        <p className="flex items-baseline justify-between gap-3">
                          <span className="text-slate-700">{new Date(item.createdAt).toLocaleString(locale, { dateStyle: 'short', timeStyle: 'short' })}</span>
                          <span className={item.score === undefined ? 'text-slate-500' : item.score >= 70 ? 'text-brand' : 'text-danger'}>
                            {item.score === undefined ? (vi ? 'Đang làm dở' : 'In progress') : `${item.score}%`}
                          </span>
                        </p>
                        <p className="mt-0.5 flex flex-wrap items-baseline gap-x-3">
                          <span className="text-slate-400">{item.source === 'PASTED' ? (vi ? 'JD tự dán' : 'Pasted JD') : vi ? 'Tin tuyển dụng' : 'Job post'}</span>
                          <Link to={item.score === undefined ? skillTestHref(item.id) : reviewHref(item)} className="text-ink underline underline-offset-4 hover:text-brand">
                            {item.score === undefined ? (vi ? 'Làm tiếp' : 'Continue') : vi ? 'Xem bài' : 'View'}
                          </Link>
                          {item.jobId && (
                            <button type="button" onClick={() => onOpen(item)} className="cursor-pointer text-ink underline underline-offset-4 hover:text-brand">
                              {vi ? 'Mở' : 'Open'}
                            </button>
                          )}
                        </p>
                      </li>
                    ))}
                  </ol>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {!!limit && !filtered && groups.length > limit && (
        <button type="button" onClick={() => setShowAll((o) => !o)} aria-expanded={showAll} className="mt-3 cursor-pointer border-b border-current pb-px text-[13px] text-ink transition-colors hover:text-brand">
          {showAll ? (vi ? 'Thu gọn' : 'Show less') : vi ? `Xem tất cả ${groups.length} công việc` : `Show all ${groups.length} jobs`}
        </button>
      )}
    </div>
  );
}
