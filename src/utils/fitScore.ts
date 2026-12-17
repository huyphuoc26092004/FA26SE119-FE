import type { Job } from '../types/domain';
import { experienceCoverage, experienceYears, sameSkill, type ExperienceSpan } from './skillTools';
import { jobRequiredYears } from '../components/jobs/ExperienceFit';

/**
 * Điểm phù hợp tổng hợp hiển thị ở "Việc làm phù hợp với bạn".
 * Điểm tương đồng vector của BE thường dồn ở 70–95% vì CV và JD cùng ngành đều "giống nhau",
 * nên FE trộn thêm hai tiêu chí đo được, chủ yếu dựa trên kỹ năng:
 *   60% độ phủ kỹ năng JD (đã gộp tên kỹ năng) + 20% kinh nghiệm so với JD + 20% tương đồng nội dung.
 * Thiếu dữ liệu tiêu chí nào thì chia lại trọng số cho các tiêu chí còn lại.
 */
export const FIT_WEIGHTS = { skills: 0.6, experience: 0.2, similarity: 0.2 } as const;

export interface FitBreakdown {
  score: number;
  skills: { have: number; total: number; pct: number } | null;
  experience: { have: number; need: number; pct: number } | null;
  similarity: number;
}

export function blendedFit(job: Job, source: { skills: string[]; experience?: ExperienceSpan[] }): FitBreakdown {
  const jdSkills = job.skills ?? [];
  const have = jdSkills.filter((skill) => source.skills.some((s) => sameSkill(s, skill))).length;
  const skills = jdSkills.length ? { have, total: jdSkills.length, pct: Math.round((have / jdSkills.length) * 100) } : null;

  const need = jobRequiredYears(job).years;
  const years = experienceYears(source.experience);
  const expPct = source.experience ? experienceCoverage(years, need) : null;
  const experience = expPct != null && need != null ? { have: years, need, pct: expPct } : null;

  const similarity = Math.max(0, Math.min(100, job.match));
  const parts: [number, number][] = [[similarity, FIT_WEIGHTS.similarity]];
  if (skills) parts.push([skills.pct, FIT_WEIGHTS.skills]);
  if (experience) parts.push([experience.pct, FIT_WEIGHTS.experience]);
  const weight = parts.reduce((sum, [, w]) => sum + w, 0);
  const score = Math.round(parts.reduce((sum, [v, w]) => sum + v * w, 0) / weight);
  return { score, skills, experience, similarity };
}
