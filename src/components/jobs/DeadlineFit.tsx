import { CalendarClock } from 'lucide-react';

/** Giờ học mỗi ngày dùng để quy đổi lộ trình ra số ngày. */
export const STUDY_HOURS_PER_DAY = 2;

function daysUntil(dateText: string | undefined): number | null {
  if (!dateText) return null;
  const iso = Date.parse(dateText);
  let target = Number.isNaN(iso) ? null : new Date(iso);
  if (!target) {
    const m = dateText.match(/(\d{1,2})\/(\d{1,2})\/(\d{4})/);
    if (m) target = new Date(+m[3], +m[2] - 1, +m[1]);
  }
  if (!target) return null;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  target.setHours(0, 0, 0, 0);
  return Math.round((target.getTime() - today.getTime()) / 86_400_000);
}

/**
 * So thời lượng còn lại của lộ trình học với hạn nộp hồ sơ của việc làm.
 * Quy đổi giờ học sang ngày theo STUDY_HOURS_PER_DAY giờ/ngày.
 */
export function DeadlineFit({ hoursLeft, deadline, className = '' }: { hoursLeft: number; deadline?: string; className?: string }) {
  const days = daysUntil(deadline);
  if (days == null) {
    return (
      <p className={`flex items-start gap-2 text-[13px] leading-6 text-slate-600 ${className}`}>
        <CalendarClock size={15} className="mt-1 shrink-0 text-slate-500" aria-hidden="true" />
        Tin tuyển dụng không ghi hạn nộp. Với {STUDY_HOURS_PER_DAY} giờ học mỗi ngày, lộ trình cần khoảng {Math.ceil(hoursLeft / STUDY_HOURS_PER_DAY)} ngày.
      </p>
    );
  }
  const needDays = Math.ceil(hoursLeft / STUDY_HOURS_PER_DAY);
  const expired = days < 0;
  const fits = !expired && needDays <= days;
  const perDay = days > 0 ? Math.ceil((hoursLeft / days) * 10) / 10 : hoursLeft;
  const tone = expired ? 'border-danger/40 bg-danger/5' : fits ? 'border-brand/30 bg-brand/5' : 'border-warning/50 bg-warning/5';

  return (
    <div className={`rounded-xl border px-4 py-3.5 text-[13px] leading-6 ${tone} ${className}`}>
      <p className="flex items-center gap-2 font-medium text-ink">
        <CalendarClock size={15} aria-hidden="true" className={expired ? 'text-danger' : fits ? 'text-brand' : 'text-warning'} />
        {expired ? 'Tin đã hết hạn nộp' : `Còn ${days} ngày đến hạn nộp`}
        <span className="ml-auto font-normal tabular-nums text-slate-600">Lộ trình còn {hoursLeft} giờ ≈ {needDays} ngày</span>
      </p>
      <p className="mt-1 text-slate-700">
        {expired
          ? 'Bạn vẫn có thể học theo lộ trình để chuẩn bị cho các tin tương tự.'
          : fits
            ? `Kịp hạn nếu học khoảng ${STUDY_HOURS_PER_DAY} giờ mỗi ngày.`
            : `Không kịp với ${STUDY_HOURS_PER_DAY} giờ/ngày. Cần khoảng ${perDay} giờ mỗi ngày, hoặc ưu tiên các kỹ năng JD yêu cầu bắt buộc trước rồi ứng tuyển.`}
      </p>
    </div>
  );
}
