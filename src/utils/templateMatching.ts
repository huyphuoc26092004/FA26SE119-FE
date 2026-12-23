import { templateLocale, type TemplateLanguage } from '../types/resumeTemplate';
import type { Job } from '../types/domain';
import { parseDesign } from './templateDesign';

export type TemplateCategory = 'simple' | 'modern' | 'single' | 'photo' | 'professional' | 'ats';

export function templateCategories(template: {
  name: string;
  description: string;
  htmlContent: string;
  language: TemplateLanguage;
}): Set<TemplateCategory> {
  const keywords = foldText(`${template.name} ${template.description}`).replace(/[-–—]+/g, ' ');
  const { htmlContent } = template;
  const design = parseDesign(htmlContent, templateLocale(template.language));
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

export const templateKeywordLabels = (careerPath?: string | null) =>
  [...new Set((careerPath ?? '').split(/[,/;:|()·•]+|\s+-\s+/).map((w) => w.trim()).filter((w) => w.length >= 2))];
