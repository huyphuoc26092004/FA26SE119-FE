import type { CvJobFitResult } from '../types/domain';

/**
 * Ước tính điểm tăng thêm khi CV có thêm một kỹ năng còn thiếu, theo đúng rubric ats-v1 của BE:
 * - Nhóm HARD_SKILLS: mỗi kỹ năng JD có trọng số 1 (bắt buộc) hoặc 0,5 (ưu tiên);
 *   có trong kinh nghiệm/dự án được đủ điểm, chỉ ở mục Kỹ năng được 0,75.
 * - Điểm tổng = trung bình có trọng số của các nhóm đã chấm (HARD_SKILLS nặng 35).
 * Kết quả là số ước lượng (giả sử ghi kỹ năng vào kinh nghiệm/dự án), không phải điểm BE trả về.
 */
export function skillGainPoints(fit: CvJobFitResult | null | undefined, skillName: string): number | null {
  const dims = fit?.dimensions ?? [];
  const hard = dims.find((d) => d.code === 'HARD_SKILLS');
  const totalWeight = dims.reduce((sum, d) => sum + (d.score != null && d.weight ? d.weight : 0), 0);
  if (!fit || !hard?.weight || !totalWeight) return null;
  const skills = fit.skillsAnalysis;
  const weightOf = (category: string) => (category === 'required' ? 1 : 0.5);
  const possible = skills.reduce((sum, s) => sum + weightOf(s.category), 0);
  const target = skills.find((s) => s.name.toLowerCase() === skillName.toLowerCase());
  if (!target || !possible) return null;
  const credit = target.status === 'missing' ? 1 : target.status === 'partial' ? 0.25 : 0;
  if (!credit) return null;
  const hardGain = (100 * weightOf(target.category) * credit) / possible;
  return Math.round(((hard.weight * hardGain) / totalWeight) * 10) / 10;
}

export const formatGain = (points: number) =>
  `+${new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 1 }).format(points)}%`;
