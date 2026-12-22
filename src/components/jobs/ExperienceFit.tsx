import type { Job, Resume } from '../../types/domain';
import { experienceCoverage, experienceYears, requiredYearsFromText } from '../../utils/skillTools';

const LEVEL_YEARS: Record<string, number> = { Fresher: 0, Junior: 1, Middle: 2, Senior: 4, Lead: 5 };

/** Số năm JD yêu cầu: ưu tiên số BE đã bóc, sau đó đọc từ yêu cầu/mô tả, cuối cùng suy từ cấp bậc. */
export function jobRequiredYears(job: Job | undefined, jdText?: string): { years: number | null; source: 'jd' | 'level' | null } {
  if (job?.semanticMatch?.requiredYears != null) return { years: job.semanticMatch.requiredYears, source: 'jd' };
  const text = jdText ?? [...(job?.requirements ?? []), job?.description ?? ''].join('\n');
  const parsed = requiredYearsFromText(text);
  if (parsed != null) return { years: parsed, source: 'jd' };
  if (job?.experienceLevel && LEVEL_YEARS[job.experienceLevel] != null) return { years: LEVEL_YEARS[job.experienceLevel], source: 'level' };
  return { years: null, source: null };
}

const fmt = (n: number) => new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 1 }).format(n);

/**
 * So số năm kinh nghiệm trong CV với JD: bao nhiêu %, còn thiếu bao nhiêu năm.
 * Tính ở FE từ các mốc thời gian trong CV (gộp khoảng chồng nhau).
 */
export function ExperienceFit({ cv, job, jdText, className = '', flat = false }: { cv?: Partial<Resume>; job?: Job; jdText?: string; className?: string; /** Không khung: chỉ đường kẻ dưới, cho trang dùng bố cục kẻ mảnh. */ flat?: boolean }) {
  if (!cv) return null;
  const have = experienceYears(cv.experience);
  const { years: need, source } = jobRequiredYears(job, jdText);
  const pct = experienceCoverage(have, need);
  const missing = need != null ? Math.max(0, Math.round((need - have) * 10) / 10) : 0;
  const tone = pct == null ? 'text-slate-500' : pct >= 100 ? 'text-brand' : pct >= 60 ? 'text-warning' : 'text-danger';
  const bar = pct == null ? 'bg-slate-300' : pct >= 100 ? 'bg-brand' : pct >= 60 ? 'bg-warning' : 'bg-danger';

  return (
    <div className={`${flat ? 'border-b border-border py-4' : 'rounded-xl border border-border bg-surface p-4 sm:p-5'} ${className}`}>
      <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
        <p className="text-sm font-semibold text-ink">Kinh nghiệm so với JD</p>
        <p className={`text-[clamp(1.5rem,2.2vw,1.875rem)] font-light leading-none tabular-nums ${tone}`}>
          {pct == null ? '—' : `${pct}%`}
        </p>
      </div>
      <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-ink/10" role="progressbar" aria-valuenow={pct ?? 0} aria-valuemin={0} aria-valuemax={100} aria-label="Mức đáp ứng kinh nghiệm">
        <div className={`h-full rounded-full ${bar}`} style={{ width: `${pct ?? 0}%` }} />
      </div>
      <dl className="mt-3 grid grid-cols-3 gap-3 text-sm">
        <div>
          <dt className="text-[12px] text-slate-500">CV của bạn</dt>
          <dd className="tabular-nums text-ink">{fmt(have)} năm</dd>
        </div>
        <div>
          <dt className="text-[12px] text-slate-500">JD yêu cầu</dt>
          <dd className="tabular-nums text-ink">{need == null ? 'Không ghi' : `${fmt(need)} năm`}</dd>
        </div>
        <div>
          <dt className="text-[12px] text-slate-500">Còn thiếu</dt>
          <dd className={`tabular-nums ${missing > 0 ? 'text-danger' : 'text-brand'}`}>{need == null ? '—' : missing > 0 ? `${fmt(missing)} năm` : 'Đủ'}</dd>
        </div>
      </dl>
      <p className="mt-3 text-[12px] leading-5 text-slate-500">
        {need == null
          ? 'JD không ghi số năm kinh nghiệm, nên chỉ so theo kỹ năng.'
          : missing > 0
            ? `Bạn đang thiếu khoảng ${Math.round(100 - (pct ?? 0))}% số năm kinh nghiệm JD cần. Dự án cá nhân, thực tập và việc làm thêm đúng ngành cũng nên ghi rõ mốc thời gian.`
            : 'Số năm kinh nghiệm trong CV đã đạt yêu cầu của JD.'}
        {source === 'level' && ' Số năm ước theo cấp bậc của tin vì JD không ghi cụ thể.'}
      </p>
    </div>
  );
}
