import type { Job } from '../types/domain';
import { parseDesign } from './templateDesign';

export type TemplateCategory = 'simple' | 'modern' | 'single' | 'photo' | 'professional' | 'ats';

export function templateCategories(template: {
  name: string;
  description: string;
  htmlContent: string;
  language: 'vi' | 'en';
}): Set<TemplateCategory> {
  const keywords = foldText(`${template.name} ${template.description}`).replace(/[-–—]+/g, ' ');
  const { htmlContent } = template;
  const design = parseDesign(htmlContent, template.language);
  const single = design
    ? design.layout !== 'sidebar'
    : /\b(mot cot|one column|single column)\b/.test(keywords);
  const photo = design
    ? design.photo !== 'none'
    : /<[^>]+\bclass\s*=\s*["'][^"']*\bcv-(?:photo|avatar)\b[^"']*["']/i.test(htmlContent)
      || /\b(co anh|with (?:a )?photo)\b/.test(keywords);
  const ats = /\bats\b/.test(keywords);
  const categories = new Set<TemplateCategory>();

  if (single) categories.add('single');
  if (photo) categories.add('photo');
  if (ats) categories.add('ats');
  if ((single && !photo) || /\b(don gian|toi gian|minimal(?:ist)?|simple|harvard)\b/.test(keywords)) {
    categories.add('simple');
  }
  if (design?.font === 'modern' || design?.layout === 'sidebar' || design?.layout === 'banner'
    || /\b(hien dai|modern|sang tao|creative)\b/.test(keywords)) {
    categories.add('modern');
  }
  if (design?.font === 'serif'
    || /\b(chuyen nghiep|chuyen vien|trang trong|lanh dao|professional|executive|corporate|formal)\b/.test(keywords)) {
    categories.add('professional');
  }
  return categories;
}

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
