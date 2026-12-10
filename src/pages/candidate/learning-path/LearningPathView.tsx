import { useState } from 'react';
import { ArrowUpRight, Check, ChevronDown, Clock3 } from 'lucide-react';
import type { LearningPath, LearningPathNode } from '../../../services/skillPathService';
import type { Copy } from '../SkillAssessmentPage';

type SkillState = LearningPath['skillStates'][number];
type Filter = 'all' | 'todo' | 'done';

const viewCopy = {
  vi: {
    compareTitle: (n: number) => `Đối chiếu ${n} kỹ năng trong JD`,
    compareNote: 'So JD với hồ sơ nghề nghiệp và bài đánh giá. Kỹ năng ưu tiên hoặc tùy chọn không bắt buộc phải học hết.',
    show: 'Xem chi tiết',
    hide: 'Thu gọn',
    required: 'Bắt buộc',
    optional: 'Ưu tiên / tùy chọn',
    related: 'Liên quan JD',
    state: {
      MISSING: 'Cần học',
      NEEDS_IMPROVEMENT: 'Cần cải thiện',
      UNVERIFIED: 'Chưa xác minh',
      DECLARED: 'Đã khai trong hồ sơ',
      SATISFIED: 'Đã đạt',
    } as Record<SkillState['status'], string>,
    planTitle: 'Nội dung học theo thứ tự',
    filters: { all: 'Tất cả', todo: 'Chưa xong', done: 'Đã xong' } as Record<Filter, string>,
    nothing: { all: '', todo: 'Bạn đã học xong mọi kỹ năng trong lộ trình.', done: 'Chưa có kỹ năng nào được đánh dấu xong.' } as Record<Filter, string>,
    unverified: 'Yêu cầu cần tự xác minh',
  },
  en: {
    compareTitle: (n: number) => `${n} JD skills compared`,
    compareNote: 'The JD compared with your career profile and assessment. Preferred or optional skills do not all need to be learned.',
    show: 'Show details',
    hide: 'Collapse',
    required: 'Required',
    optional: 'Preferred / optional',
    related: 'Related to JD',
    state: {
      MISSING: 'To learn',
      NEEDS_IMPROVEMENT: 'Needs work',
      UNVERIFIED: 'Unverified',
      DECLARED: 'Declared in profile',
      SATISFIED: 'Met',
    } as Record<SkillState['status'], string>,
    planTitle: 'What to learn, in order',
    filters: { all: 'All', todo: 'To do', done: 'Done' } as Record<Filter, string>,
    nothing: { all: '', todo: 'You have finished every skill in this path.', done: 'No skill is marked done yet.' } as Record<Filter, string>,
    unverified: 'Requirements to verify yourself',
  },
};

const STATE_TONE: Record<SkillState['status'], string> = {
  MISSING: 'bg-[#f6e2dc] text-[#9a3b25]',
  NEEDS_IMPROVEMENT: 'bg-[#f5ead2] text-[#8a5a12]',
  UNVERIFIED: 'bg-slate-100 text-slate-600',
  DECLARED: 'bg-brand-50 text-brand',
  SATISFIED: 'bg-brand-100 text-brand-800',
};

const pad2 = (n: number) => String(n).padStart(2, '0');

/** Lộ trình đã tạo trên trang Lộ trình học: đối chiếu kỹ năng JD rồi các nội dung học theo thứ tự. */
export function LearningPathView({
  path,
  c,
  vi,
  busy,
  onStatus,
}: {
  path: LearningPath;
  c: Copy;
  vi: boolean;
  busy: boolean;
  onStatus: (nodeId: string, status: LearningPathNode['status']) => void;
}) {
  const t = vi ? viewCopy.vi : viewCopy.en;
  const [filter, setFilter] = useState<Filter>('all');
  const done = path.nodes.filter((n) => n.status === 'completed').length;
  const visible = path.nodes.filter((n) =>
    filter === 'all' ? true : filter === 'done' ? n.status === 'completed' : n.status !== 'completed');

  return (
    <div>
      {path.generationSource === 'CATALOG_FALLBACK' && (
        <p className="mt-4 border-l-2 border-warning pl-4 text-[13px] leading-6 text-slate-700">{c.pathFallback}</p>
      )}
      {path.skillStates.length > 0 && <SkillComparison states={path.skillStates} t={t} />}

      {path.nodes.length === 0 ? (
        <p className="mt-6 rounded-2xl border border-border bg-white px-5 py-5 text-[15px] leading-7 text-slate-700">{c.pathEmpty}</p>
      ) : (
        <div className="mt-8">
          <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3 border-b border-border pb-3">
            <div className="min-w-0">
              <h3 className="text-[16px] font-medium text-ink">{t.planTitle}</h3>
              <p className="mt-1 text-[13px] text-slate-600">{c.pathSummary(path.nodes.length, hoursLeft(path), done)}</p>
            </div>
            <div role="tablist" className="flex shrink-0 gap-1 rounded-full border border-border bg-white p-1">
              {(Object.keys(t.filters) as Filter[]).map((key) => (
                <button
                  key={key}
                  type="button"
                  role="tab"
                  aria-selected={filter === key}
                  onClick={() => setFilter(key)}
                  className={`cursor-pointer whitespace-nowrap rounded-full px-3 py-1 text-[12px] transition-colors ${filter === key ? 'bg-ink text-white' : 'text-slate-600 hover:text-ink'}`}
                >
                  {t.filters[key]}
                </button>
              ))}
            </div>
          </div>
          {visible.length === 0 ? (
            <p className="py-6 text-[13px] text-slate-500">{t.nothing[filter]}</p>
          ) : (
            <ol className="relative">
              {visible.map((node) => (
                <NodeItem
                  key={node.id}
                  node={node}
                  index={path.nodes.indexOf(node)}
                  path={path}
                  c={c}
                  busy={busy}
                  last={node === visible[visible.length - 1]}
                  onStatus={(status) => onStatus(node.id, status)}
                />
              ))}
            </ol>
          )}
        </div>
      )}

      {path.unverifiedRequirements.length > 0 && (
        <div className="mt-8 rounded-2xl border border-border bg-white px-5 py-4">
          <p className="text-[13px] font-medium text-ink">{t.unverified}</p>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-[13px] leading-6 text-slate-600">
            {path.unverifiedRequirements.map((req) => <li key={req}>{req}</li>)}
          </ul>
        </div>
      )}
    </div>
  );
}

function hoursLeft(path: LearningPath) {
  return path.nodes.filter((n) => n.status !== 'completed').reduce((sum, n) => sum + n.hours, 0);
}

function SkillComparison({ states, t }: { states: SkillState[]; t: typeof viewCopy.vi }) {
  const [open, setOpen] = useState(false);
  const counts = states.reduce<Partial<Record<SkillState['status'], number>>>((acc, s) => ({ ...acc, [s.status]: (acc[s.status] ?? 0) + 1 }), {});
  const groups = [
    { label: t.required, items: states.filter((s) => s.priority === 'REQUIRED') },
    { label: t.optional, items: states.filter((s) => s.priority === 'OPTIONAL') },
    { label: t.related, items: states.filter((s) => s.priority !== 'REQUIRED' && s.priority !== 'OPTIONAL') },
  ].filter((g) => g.items.length);
  const order: SkillState['status'][] = ['MISSING', 'NEEDS_IMPROVEMENT', 'UNVERIFIED', 'DECLARED', 'SATISFIED'];

  return (
    <div className="mt-5 rounded-2xl border border-border bg-white">
      <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3 px-5 pt-5">
        <div className="min-w-0">
          <h3 className="text-[16px] font-medium text-ink">{t.compareTitle(states.length)}</h3>
          <p className="mt-1 max-w-xl text-[13px] leading-5 text-slate-600">{t.compareNote}</p>
        </div>
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          aria-expanded={open}
          className="inline-flex shrink-0 cursor-pointer items-center gap-1 whitespace-nowrap text-[13px] text-ink transition-colors hover:text-brand"
        >
          {open ? t.hide : t.show}
          <ChevronDown size={14} aria-hidden="true" className={`transition-transform ${open ? 'rotate-180' : ''}`} />
        </button>
      </div>
      <div className="flex flex-wrap gap-2 px-5 pb-5 pt-4">
        {order.filter((s) => counts[s]).map((s) => (
          <span key={s} className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[12px] ${STATE_TONE[s]}`}>
            <span className="font-medium tabular-nums">{counts[s]}</span>
            {t.state[s]}
          </span>
        ))}
      </div>
      {open && (
        <div className="border-t border-border px-5 py-4">
          {groups.map((g) => (
            <div key={g.label} className="py-2">
              <p className="text-[12px] font-medium uppercase tracking-[0.06em] text-slate-500">{g.label} · {g.items.length}</p>
              <ul className="mt-2 grid gap-x-6 sm:grid-cols-2">
                {g.items.map((s) => (
                  <li key={s.skill} className="flex items-center justify-between gap-3 border-b border-border py-2.5 last:border-b-0 sm:[&:nth-last-child(2):nth-child(odd)]:border-b-0">
                    <span className="min-w-0 truncate text-[14px] text-ink" title={s.reasoning || undefined}>{s.skill}</span>
                    <span className={`shrink-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] ${STATE_TONE[s.status]}`}>{t.state[s.status]}</span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function NodeItem({
  node,
  index,
  path,
  c,
  busy,
  last,
  onStatus,
}: {
  node: LearningPathNode;
  index: number;
  path: LearningPath;
  c: Copy;
  busy: boolean;
  last: boolean;
  onStatus: (status: LearningPathNode['status']) => void;
}) {
  const [open, setOpen] = useState(false);
  const done = node.status === 'completed';
  const gap = path.missing.find((m) => m.skill.toLowerCase() === node.skill.toLowerCase());
  const reason = gap
    ? gap.status === 'NEEDS_PRACTICE' && gap.score !== undefined ? c.reasonScore(gap.score) : c.reason[gap.status]
    : '';
  const after = node.prerequisiteIds.map((id) => path.nodes.find((n) => n.id === id)?.skill).filter(Boolean).join(', ');
  const statusTone = done ? 'bg-brand-100 text-brand-800' : node.status === 'in_progress' ? 'bg-[#e4ecf5] text-[#3d6a99]' : 'bg-slate-100 text-slate-600';

  return (
    <li className="relative grid grid-cols-[2.25rem_minmax(0,1fr)] gap-x-4 pt-6">
      {!last && <span aria-hidden="true" className="absolute bottom-0 left-[1.0625rem] top-[3.75rem] w-px bg-border" />}
      <span
        aria-hidden="true"
        className={`relative z-[1] grid size-9 place-items-center rounded-full border text-[12px] tabular-nums ${done ? 'border-brand bg-brand text-white' : 'border-slate-300 bg-white text-slate-600'}`}
      >
        {done ? <Check size={15} strokeWidth={2.2} /> : pad2(index + 1)}
      </span>
      <div className={`min-w-0 rounded-2xl border bg-white px-5 py-4 transition-colors ${done ? 'border-brand-100' : 'border-border'}`}>
        <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
          <div className="min-w-0">
            <h4 className={`text-[17px] font-medium leading-snug ${done ? 'text-brand' : 'text-ink'}`}>{node.skill}</h4>
            <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] text-slate-500">
              {node.hours > 0 && (
                <span className="inline-flex items-center gap-1"><Clock3 size={12} aria-hidden="true" />{c.hours(node.hours)}</span>
              )}
              {reason && <span className={gap?.status === 'NEEDS_PRACTICE' ? 'text-danger' : ''}>{reason}</span>}
            </p>
          </div>
          <span className={`shrink-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] ${statusTone}`}>{c.status[node.status]}</span>
        </div>
        {node.description && <p className="mt-3 max-w-[44rem] text-[14px] leading-6 text-slate-700">{node.description}</p>}
        {after && <p className="mt-2 text-[12px] text-slate-500">{c.afterShort(after)}</p>}

        <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-border pt-3">
          {node.resources.length > 0 ? (
            <button
              type="button"
              onClick={() => setOpen((o) => !o)}
              aria-expanded={open}
              className="inline-flex cursor-pointer items-center gap-1 whitespace-nowrap text-[13px] text-ink transition-colors hover:text-brand"
            >
              {c.resources(node.resources.length)}
              <ChevronDown size={14} aria-hidden="true" className={`transition-transform ${open ? 'rotate-180' : ''}`} />
            </button>
          ) : (
            <span className="text-[13px] text-slate-500">{c.noResShort}</span>
          )}
          <span className="flex-1" />
          {done ? (
            <button type="button" disabled={busy} onClick={() => onStatus('not_started')} className="cursor-pointer whitespace-nowrap text-[13px] text-slate-600 underline-offset-4 hover:text-ink hover:underline disabled:opacity-50">
              {c.resetNode}
            </button>
          ) : (
            <button
              type="button"
              disabled={busy}
              onClick={() => onStatus('completed')}
              className="inline-flex cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full border border-ink px-3.5 py-1 text-[13px] text-ink transition-colors hover:bg-ink hover:text-white disabled:opacity-50"
            >
              <Check size={13} aria-hidden="true" />
              {c.finishNode}
            </button>
          )}
        </div>

        {open && (
          <ul className="mt-3 grid gap-2">
            {node.resources.map((r) => (
              <li key={r.id}>
                <a
                  href={r.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="group flex items-center justify-between gap-4 rounded-xl bg-canvas px-4 py-3 transition-colors hover:bg-brand-50"
                >
                  <span className="min-w-0">
                    <span className="block truncate text-[14px] text-ink group-hover:text-brand">{r.title}</span>
                    <span className="mt-0.5 block text-[12px] text-slate-500">{[r.provider, r.duration, r.isFree ? c.free : c.paid].filter(Boolean).join(' · ')}</span>
                  </span>
                  <ArrowUpRight size={15} aria-hidden="true" className="shrink-0 text-slate-400 group-hover:text-brand" />
                </a>
              </li>
            ))}
          </ul>
        )}
      </div>
    </li>
  );
}
