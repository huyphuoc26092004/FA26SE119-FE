import type { Job, Resume } from '../../types/domain';
import { canonicalSkill, dedupeSkills, extractSkills, sameSkill } from '../../utils/skillTools';
import { SkillRubricButton } from '../common/SkillRubric';

/**
 * Phân tích dựa trên kỹ năng: gộp tên kỹ năng (ReactJS = React), đối chiếu kỹ năng JD với
 * mục Kỹ năng của CV và cả kỹ năng nhắc tới trong kinh nghiệm/dự án.
 */
export function SkillCoverage({ cv, job, analysis, className = '', flat = false }: {
  cv?: Partial<Resume>;
  job?: Job;
  /** Kết quả kỹ năng của ATS (BE). Có thì dùng luôn để con số khớp với điểm ATS. */
  analysis?: { name: string; status: 'matched' | 'partial' | 'missing' }[];
  className?: string;
  /** Không khung: chỉ đường kẻ dưới, cho trang dùng bố cục kẻ mảnh. */
  flat?: boolean;
}) {
  const jdSkills = analysis?.length ? analysis.map((a) => a.name) : dedupeSkills((job?.skills ?? []).map(canonicalSkill));
  if (!cv || !jdSkills.length) return null;
  const listed = cv.skills ?? [];
  const mentioned = extractSkills(
    [
      cv.summary,
      ...(cv.experience ?? []).flatMap((e) => [e.role, e.description, ...(e.highlights ?? [])]),
      ...(cv.projects ?? []).flatMap((p) => [p.name, p.description, ...(p.techStack ?? [])]),
    ].filter(Boolean).join('\n'),
    jdSkills,
  );
  const rows = analysis?.length
    ? analysis.map((a) => ({ skill: a.name, listed: a.status !== 'missing', mentioned: a.status === 'matched' }))
    : jdSkills.map((skill) => ({
        skill,
        listed: listed.some((s) => sameSkill(s, skill)),
        mentioned: mentioned.some((s) => sameSkill(s, skill)),
      }));
  const have = rows.filter((r) => r.listed || r.mentioned);
  const half = rows.filter((r) => r.listed !== r.mentioned);
  const missing = rows.filter((r) => !r.listed && !r.mentioned);
  const pct = Math.round((have.length / rows.length) * 100);

  return (
    <div className={`${flat ? 'border-b border-border py-4' : 'rounded-xl border border-border bg-surface p-4 sm:p-5'} ${className}`}>
      <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
        <p className="flex items-center gap-2 text-sm font-semibold text-ink">
          Kỹ năng so với JD <SkillRubricButton />
        </p>
        <p className={`text-[clamp(1.5rem,2.2vw,1.875rem)] font-light leading-none tabular-nums ${pct >= 70 ? 'text-brand' : pct >= 40 ? 'text-warning' : 'text-danger'}`}>
          {have.length}/{rows.length}
        </p>
      </div>
      <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-ink/10" aria-hidden="true">
        <div className="h-full rounded-full bg-brand" style={{ width: `${pct}%` }} />
      </div>
      <ul className="mt-3 flex flex-wrap gap-1.5">
        {rows.map((r) => (
          <li
            key={r.skill}
            title={r.listed && r.mentioned ? 'Có trong mục Kỹ năng và kinh nghiệm/dự án' : r.listed ? 'Chỉ ở mục Kỹ năng' : r.mentioned ? 'Chỉ nhắc trong kinh nghiệm/dự án' : 'Chưa có trong CV'}
            className={`rounded-full border px-2.5 py-0.5 text-[13px] ${
              r.listed && r.mentioned ? 'border-brand/40 bg-brand/10 text-brand' : r.listed || r.mentioned ? 'border-warning/40 bg-warning/5 text-warning' : 'border-ink/15 text-slate-500 line-through decoration-slate-300'
            }`}
          >
            {r.skill}
          </li>
        ))}
      </ul>
      <p className="mt-3 text-[12px] leading-5 text-slate-500">
        Xanh: có cả ở mục Kỹ năng và trong kinh nghiệm/dự án. Vàng: mới có ở một chỗ
        {half.length ? ` (${half.length}), nên ghi ở cả hai để ATS tính đủ điểm` : ''}.
        {missing.length ? ` Còn thiếu ${missing.length} kỹ năng.` : ' CV đã có đủ kỹ năng JD nêu.'} Tên kỹ năng đã được gộp (ví dụ ReactJS và React là một).
      </p>
    </div>
  );
}
