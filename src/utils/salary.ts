/** Hiển thị lương dạng số: 15.000.000 – 25.000.000 ₫ → "15 – 25 triệu ₫/tháng". */
const MILLION = 1_000_000;

function trimNumber(value: number) {
  return new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 1 }).format(value);
}

export function formatSalaryAmount(vnd: number): string {
  if (vnd >= MILLION) return `${trimNumber(vnd / MILLION)} triệu`;
  return new Intl.NumberFormat('vi-VN').format(vnd);
}

export function formatSalaryRange(min?: number, max?: number, fallback = 'Thỏa thuận'): string {
  const lo = min && min > 0 ? min : undefined;
  const hi = max && max > 0 ? max : undefined;
  if (lo && hi && lo !== hi) {
    if (lo >= MILLION && hi >= MILLION) return `${trimNumber(lo / MILLION)} – ${trimNumber(hi / MILLION)} triệu ₫/tháng`;
    return `${formatSalaryAmount(lo)} – ${formatSalaryAmount(hi)} ₫/tháng`;
  }
  if (lo && hi) return `${formatSalaryAmount(lo)} ₫/tháng`;
  if (lo) return `Từ ${formatSalaryAmount(lo)} ₫/tháng`;
  if (hi) return `Đến ${formatSalaryAmount(hi)} ₫/tháng`;
  return fallback;
}
