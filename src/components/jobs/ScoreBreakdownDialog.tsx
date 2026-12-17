import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { X } from 'lucide-react';
import type { CvJobFitResult, Resume, Job } from '../../types/domain';
import { skillGainPoints, formatGain } from '../../utils/atsGain';
import { experienceYears } from '../../utils/skillTools';
import { jobRequiredYears } from './ExperienceFit';

const fmt = (n: number) => new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 1 }).format(n);

/**
 * Giải thích điểm % phù hợp: từng nhóm tiêu chí của rubric ATS (trọng số, điểm, số điểm đóng góp),
 * kỹ năng khớp/thiếu và ước tính điểm tăng nếu bổ sung từng kỹ năng thiếu.
 */
export function ScoreBreakdownDialog({ open, onClose, fit, cv, job, learnHref }: {
  open: boolean;
  onClose: () => void;
  fit: CvJobFitResult;
  cv?: Partial<Resume>;
  job?: Job;
  learnHref: string;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);
  if (!open) return null;

  const dims = (fit.dimensions ?? []).filter((d) => d.score != null);
  const totalWeight = dims.reduce((sum, d) => sum + (d.weight ?? 0), 0);
  const hasWeights = totalWeight > 0;
  const matched = fit.skillsAnalysis.filter((s) => s.status === 'matched');
  const partial = fit.skillsAnalysis.filter((s) => s.status === 'partial');
  const missing = fit.skillsAnalysis.filter((s) => s.status === 'missing')
    .map((s) => ({ ...s, gain: skillGainPoints(fit, s.name) }))
    .sort((a, b) => (b.gain ?? 0) - (a.gain ?? 0));
  const haveYears = experienceYears(cv?.experience);
  const needYears = jobRequiredYears(job).years;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/45 p-4" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="score-breakdown-title"
        onClick={(e) => e.stopPropagation()}
        className="max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-2xl bg-canvas shadow-xl"
      >
        <div className="sticky top-0 z-10 flex items-start justify-between gap-4 border-b border-border bg-canvas px-6 py-5 sm:px-8">
          <div>
            <p className="text-sm text-brand">Vì sao ra {fit.overallScore}%?</p>
            <h2 id="score-breakdown-title" className="mt-1 text-2xl font-light text-ink">Cách tính điểm phù hợp</h2>
          </div>
          <button type="button" onClick={onClose} aria-label="Đóng" className="rounded-full p-1.5 text-slate-500 hover:bg-ink/5 hover:text-ink">
            <X size={18} />
          </button>
        </div>

        <div className="px-6 py-6 sm:px-8">
          <p className="text-[13px] leading-6 text-slate-600">
            Điểm là trung bình có trọng số của các nhóm tiêu chí theo rubric ATS. Nhóm nặng nhất là kỹ năng chuyên môn theo JD.
          </p>
          <table className="mt-4 w-full border-collapse text-sm">
            <thead>
              <tr className="border-b border-ink/40 text-left text-[12px] text-slate-500">
                <th className="py-2 pr-3 font-normal">Nhóm tiêu chí</th>
                {hasWeights && <th className="py-2 pr-3 text-right font-normal">Trọng số</th>}
                <th className="py-2 pr-3 font-normal">Điểm nhóm</th>
                {hasWeights && <th className="py-2 text-right font-normal">Đóng góp</th>}
              </tr>
            </thead>
            <tbody>
              {dims.map((d) => {
                const share = hasWeights ? ((d.weight ?? 0) / totalWeight) * 100 : 0;
                return (
                  <tr key={d.code} className="border-b border-ink/10">
                    <td className="py-2.5 pr-3 text-ink">{d.label || d.code}</td>
                    {hasWeights && <td className="py-2.5 pr-3 text-right tabular-nums text-slate-600">{fmt(share)}%</td>}
                    <td className="py-2.5 pr-3">
                      <span className="flex items-center gap-2">
                        <span className="h-1.5 w-20 overflow-hidden rounded-full bg-ink/10">
                          <span className="block h-full rounded-full bg-brand" style={{ width: `${d.score}%` }} />
                        </span>
                        <span className="tabular-nums text-ink">{d.score}</span>
                      </span>
                    </td>
                    {hasWeights && <td className="py-2.5 text-right tabular-nums text-ink">{fmt(((d.score ?? 0) * share) / 100)}</td>}
                  </tr>
                );
              })}
            </tbody>
            {hasWeights && (
              <tfoot>
                <tr>
                  <td colSpan={3} className="pt-3 text-right text-[13px] text-slate-600">Tổng</td>
                  <td className="pt-3 text-right text-base font-medium tabular-nums text-brand">{fit.overallScore}%</td>
                </tr>
              </tfoot>
            )}
          </table>

          <div className="mt-8 grid gap-4 sm:grid-cols-3">
            <div className="rounded-xl border border-brand/30 bg-brand/5 p-4">
              <p className="text-[12px] text-slate-600">Có bằng chứng trong kinh nghiệm/dự án</p>
              <p className="mt-1 text-2xl font-light tabular-nums text-brand">{matched.length}</p>
            </div>
            <div className="rounded-xl border border-warning/40 bg-warning/5 p-4">
              <p className="text-[12px] text-slate-600">Chỉ ghi ở mục Kỹ năng (tính 75%)</p>
              <p className="mt-1 text-2xl font-light tabular-nums text-warning">{partial.length}</p>
            </div>
            <div className="rounded-xl border border-danger/30 bg-danger/5 p-4">
              <p className="text-[12px] text-slate-600">Còn thiếu</p>
              <p className="mt-1 text-2xl font-light tabular-nums text-danger">{missing.length}</p>
            </div>
          </div>

          {missing.length > 0 && (
            <section className="mt-8">
              <h3 className="text-base text-ink">Bổ sung kỹ năng nào thì điểm tăng bao nhiêu?</h3>
              <p className="mt-1 text-[12px] leading-5 text-slate-500">
                Ước tính theo rubric nếu bạn thật sự có kỹ năng đó và ghi vào kinh nghiệm hoặc dự án. Kỹ năng bắt buộc nặng gấp đôi kỹ năng ưu tiên.
              </p>
              <ul className="mt-3 divide-y divide-border border-y border-border">
                {missing.map((s) => (
                  <li key={s.name} className="flex flex-wrap items-center gap-x-4 gap-y-1 py-2.5 text-sm">
                    <span className="min-w-0 flex-1 text-ink">
                      {s.name}
                      <span className={`ml-2 rounded-full px-2 py-0.5 text-[11px] ${s.category === 'required' ? 'bg-danger/10 text-danger' : 'bg-ink/5 text-slate-600'}`}>
                        {s.category === 'required' ? 'Bắt buộc' : 'Ưu tiên'}
                      </span>
                    </span>
                    {s.gain != null && <span className="tabular-nums text-brand">khoảng {formatGain(s.gain)}</span>}
                    <Link to={learnHref} className="text-[13px] text-ink underline underline-offset-4 hover:text-brand">Học kỹ năng này</Link>
                  </li>
                ))}
              </ul>
            </section>
          )}

          <section className="mt-8 rounded-xl border border-dashed border-ink/20 p-4">
            <h3 className="text-sm font-medium text-ink">Kinh nghiệm (ước tính, không tính vào điểm)</h3>
            <p className="mt-1 text-[13px] leading-6 text-slate-600">
              Từ các mốc thời gian trong CV: khoảng <span className="tabular-nums text-ink">{fmt(haveYears)} năm</span>.
              {needYears != null
                ? <> JD cần <span className="tabular-nums text-ink">{fmt(needYears)} năm</span>, bạn đạt khoảng <span className="tabular-nums text-ink">{Math.min(100, Math.round((haveYears / Math.max(needYears, 0.1)) * 100))}%</span>.</>
                : ' JD không ghi số năm cụ thể.'}
            </p>
          </section>
        </div>
      </div>
    </div>
  );
}
