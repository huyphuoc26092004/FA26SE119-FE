export type TemplateLocale = 'vi' | 'en';
export type TemplateLanguage = TemplateLocale | 'both';

export function templateLocale(language: TemplateLanguage, fallback: TemplateLocale = 'vi'): TemplateLocale {
  return language === 'both' ? fallback : language;
}

export function templateSupportsLanguage(language: TemplateLanguage, filter: TemplateLocale | 'all'): boolean {
  return filter === 'all' || language === 'both' || language === filter;
}

export function templateLanguageLabel(language: TemplateLanguage, vietnamese = true): string {
  if (language === 'both') return vietnamese ? 'Tiếng Việt và English' : 'Vietnamese and English';
  return language === 'en' ? 'English' : vietnamese ? 'Tiếng Việt' : 'Vietnamese';
}

export interface TemplatePlaceholder {
  id: string;
  name: string;
  type: 'TEXT' | 'DATE' | 'ARRAY';
  required: boolean;
}

export interface TemplatePlaceholderLibraryEntry extends TemplatePlaceholder {
  properties: string[];
}

export interface TemplatePreview {
  html: string;
  placeholders: TemplatePlaceholder[];
}

export interface ResumeTemplateAdmin {
  id: string;
  name: string;
  career_path: string | null;
  language: TemplateLanguage;
  description: string;
  is_active: boolean;
  is_trial_enabled: boolean;
  /** Gói đăng ký được dùng mẫu này (BE V44: resume_templates.allowed_tier_codes, mặc định FREE/BASIC/PRO). */
  allowed_tier_codes?: string[] | string | null;
  html_content: string;
  css_content?: string | null;
  has_word_document?: boolean;
  placeholders?: TemplatePlaceholder[] | null;
  created_at?: string;
  updated_at?: string;
}

export interface ResumeTemplateInput {
  name: string;
  careerPath?: string | null;
  language: TemplateLanguage;
  description: string;
  active: boolean;
  trialEnabled: boolean;
  htmlContent: string;
  cssContent?: string;
  wordDocument?: Blob;
  /** Bỏ trống thì BE đặt mặc định FREE, BASIC, PRO. */
  allowedTierCodes?: string[];
}

export interface TemplateImportBlock {
  id: string;
  tag: string;
  text: string;
}

export interface TemplateImportResponse {
  source_file_name: string;
  source_format: string;
  html_content: string;
  blocks: TemplateImportBlock[];
  warnings: string[];
  requires_review: boolean;
  page_count: number | null;
}

export type TemplateStatusFilter = 'all' | 'active' | 'inactive';
export type TemplateTrialFilter = 'all' | 'trial' | 'standard';
export type TemplateSortOption = 'newest' | 'oldest' | 'name_asc' | 'name_desc';

export interface TemplateFilterState {
  search: string;
  status: TemplateStatusFilter;
  language: 'all' | TemplateLanguage;
  trial: TemplateTrialFilter;
  careerPath: string;
  sort: TemplateSortOption;
}

export interface TemplateSlotDef {
  key: string;
  type: 'field' | 'section';
  labelVi: string;
  labelEn: string;
  attribute: string;
  snippet: string;
  required?: boolean;
}
