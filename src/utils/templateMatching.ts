import type { Job } from '../types/domain';

/** Chữ thường, bỏ dấu tiếng Việt để so khớp "Kế toán" với "ke toan". */
export const foldText = (value: string) =>
  value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/g, 'd');

/** Từ khoá ngành của mẫu: tách `career_path` (và tên mẫu) theo dấu phân cách. */
export function templateKeywords(template: { careerPath?: string; name?: string }): string[] {
  const source = [template.careerPath ?? '', template.name ?? ''].join(',');
  const words = source
    .split(/[,/;:|()·•]+|\s+-\s+/)
    .map((w) => foldText(w).trim())
    .filter((w) => w.length >= 2);
  return [...new Set(words)];
}

/** Từ khoá ngành giữ nguyên dấu, để hiển thị cho quản trị viên. */
export const templateKeywordLabels = (careerPath?: string | null) =>
  [...new Set((careerPath ?? '').split(/[,/;:|()·•]+|\s+-\s+/).map((w) => w.trim()).filter((w) => w.length >= 2))];

const contains = (text: string, phrase: string) =>
  new RegExp(`(^|[^a-z0-9])${phrase.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}($|[^a-z0-9])`).test(text);

/**
 * Điểm phù hợp giữa mẫu CV và JD: từ khoá ngành của mẫu có trong chức danh JD được 3 điểm,
 * có trong phòng ban / kỹ năng / đoạn đầu mô tả được 1 điểm.
 */
export function templateJobScore(template: { careerPath?: string; name?: string }, job: Job): number {
  const title = foldText(job.title ?? '');
  const body = foldText([job.department, ...(job.skills ?? []), (job.description ?? '').slice(0, 800)].filter(Boolean).join(' • '));
  let score = 0;
  for (const keyword of templateKeywords(template)) {
    if (contains(title, keyword)) score += 3;
    else if (contains(body, keyword)) score += 1;
  }
  return score;
}

/** Xếp mẫu theo độ phù hợp với JD (giữ thứ tự cũ khi bằng điểm). */
export function rankTemplatesForJob<T extends { careerPath?: string; name?: string }>(templates: T[], job?: Job) {
  const scored = templates.map((template, index) => ({ template, index, score: job ? templateJobScore(template, job) : 0 }));
  return scored.sort((a, b) => b.score - a.score || a.index - b.index);
}
