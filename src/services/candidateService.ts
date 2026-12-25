import type { AssessmentQuestion, AssessmentResult, AssessmentAttempt, AssessmentGrade, SkillGapAnalysis, SkillGapItem, LearningRoadmap, LearningResource, ResourceType } from '../types/assessment';
import axios from 'axios';
import { needsServerTemplateRender } from '../utils/resumeTemplateRender';
import type {
  CandidateProfile,
  CvJobFitGapItem,
  CvJobFitResult,
  Job,
  Resume,
  ResumeAnalysisResult,
  SemanticMatchingDetail,
  SuggestionItem,
} from '../types/domain';
import { useAuthStore } from '../stores/authStore';
import { apiClient } from './apiClient';
import { authErrorMessage } from './authService';
import { pending } from './apiPending';
import { SEED_TEMPLATES } from './resumeTemplateAdminService';
import { CV_TEMPLATE_LIBRARY } from './cvTemplateLibrary';
import { getGuestTemplateRows, previewGuestResumeTemplate } from './guestService';
import type { TemplateLanguage, TemplateLocale, TemplatePreview } from '../types/resumeTemplate';
import {
  type ApiRow,
  num,
  obj,
  optStr,
  rows,
  str,
  texts,
  toCandidateProfile,
  toJob,
  toMatchedJob,
  toResume,
  toResumeWrite,
  toStructuredData,
  toSemanticMatch,
} from './candidateMappers';

// `indexes: null` gửi mảng dạng `skills=a&skills=b` để Spring đọc được.
export function analyzeJdSkillProficiency(jdText: string) {
  return apiClient
    .post<NonNullable<Job['skillProficiencyAnalysis']>>('/assessments/skill-proficiency', { jdText }, { timeout: 180_000 })
    .then((response) => response.data);
}

const get = <T = ApiRow>(url: string, params?: object) =>
  apiClient.get<T>(url, { params, paramsSerializer: { indexes: null } }).then((res) => res.data);
const post = <T = ApiRow>(url: string, body?: unknown) => apiClient.post<T>(url, body).then((res) => res.data);

const isSignedIn = () => Boolean(useAuthStore.getState().accessToken);

// ---- Việc làm ----

export async function getJobs(params?: {
  search?: string;
  location?: string;
  experienceLevel?: string;
  salaryMin?: number;
  type?: string;
  sortBy?: 'match' | 'salary' | 'newest';
  allPages?: boolean;
}): Promise<Job[]> {
  const pageSize = 100;
  const query = { q: params?.search ?? '', location: params?.location ?? '', limit: pageSize };
  const list = await get<ApiRow[]>('/jobs', query);
  if (params?.allPages) {
    let size = list.length;
    for (let offset = pageSize; size === pageSize; offset += pageSize) {
      const page = await get<ApiRow[]>('/jobs', { ...query, offset });
      list.push(...page);
      size = page.length;
    }
  }
  // Backend chỉ lọc theo tên và địa điểm; các bộ lọc còn lại lọc ở FE.
  return [...new Map(list.map((row) => [row.id, row])).values()]
    .map(toJob)
    .filter((job) => !params?.type || job.type.toLowerCase().includes(params.type.toLowerCase()))
    .filter((job) => !params?.experienceLevel || job.experienceLevel === params.experienceLevel);
}

export async function getJobById(id: string): Promise<Job | undefined> {
  return toJob(await get(`/jobs/${id}`));
}

// ---- Việc làm đã lưu và việc đã ứng tuyển ----

/** Danh sách việc làm đã lưu, mới lưu trước; mỗi dòng có cột như GET /jobs kèm `saved_at`. */
export async function getSavedJobRows(): Promise<ApiRow[]> {
  return isSignedIn() ? get<ApiRow[]>('/saved-jobs', { limit: 100, offset: 0 }) : [];
}

/**
 * Việc đã ứng tuyển qua external-apply. Backend ghi event nhưng chưa có API đọc lại,
 * nên tạm trả rỗng (xem tài liệu API BE cần bổ sung).
 */
// TODO(api): GET /api/v1/applied-jobs (BE chưa có API)
export async function getAppliedJobRows(): Promise<ApiRow[]> {
  return pending([], 'BE chưa có API');
}

/** Việc đã lưu (đủ thông tin hiển thị), kể cả việc nằm ngoài 100 tin mới nhất của danh sách chung. */
export async function getSavedJobs(): Promise<Job[]> {
  return (await getSavedJobRows()).map(toJob);
}

export async function getSavedJobIds(): Promise<string[]> {
  return isSignedIn() ? (await get<ApiRow[]>('/saved-jobs/ids')).map((row) => str(row.job_id)) : [];
}

export async function toggleSaveJob(id: string): Promise<{ saved: boolean; ids: string[] }> {
  const ids = await getSavedJobIds();
  if (ids.includes(id)) {
    await apiClient.delete(`/jobs/${id}/saved`);
    return { saved: false, ids: ids.filter((x) => x !== id) };
  }
  await apiClient.put(`/jobs/${id}/saved`);
  return { saved: true, ids: [id, ...ids] };
}

export async function getAppliedJobIds(): Promise<string[]> {
  return (await getAppliedJobRows()).map((row) => str(row.id));
}

/** Ghi nhận chuyển sang trang tuyển dụng gốc; backend trả `target_url` để mở. */
export async function applyJobExternal(id: string, resumeId?: string): Promise<{ applied: boolean; ids: string[]; targetUrl: string }> {
  const res = await post(`/jobs/${id}/external-apply`, resumeId ? { resumeId } : undefined);
  return { applied: true, ids: [id], targetUrl: str(res.target_url) };
}

// ---- Matching ----

export type MatchBasis = 'SELECTED_CV' | 'ALL_CVS' | 'CAREER_PROFILE';

export interface RecommendationOptions {
  basis?: MatchBasis | 'AUTO';
  resumeId?: string;
  sourceVersion?: string;
}

export interface RecommendationResult {
  jobs: Job[];
  basis: MatchBasis;
  salaryFilter?: { active?: boolean; examinedJobs?: number; eligibleJobs?: number };
  mode?: string;
  verificationDeferred?: boolean;
  retrieval?: { vectorUsed: boolean; status: string; activeJobs: number; compatibleVectors: number };
}

// Share only requests still running for the same account. The backend caches by
// current CV/profile content; keeping completed requests here would hide edits.
const matchingInFlight = new Map<string, Promise<ApiRow>>();

function runMatching(
  basis: MatchBasis,
  resumeId?: string,
  mode: 'QUICK' | 'DETAILED' | 'RECOMMENDATION' = 'RECOMMENDATION',
  jobId?: string,
  sourceVersion?: string,
): Promise<ApiRow> {
  const auth = useAuthStore.getState();
  const selectedResumeId = basis === 'SELECTED_CV' ? resumeId : undefined;
  const key = JSON.stringify([auth.user?.id ?? auth.accessToken, basis, selectedResumeId, mode, jobId, sourceVersion]);
  const hit = matchingInFlight.get(key);
  if (hit) return hit;
  const run = apiClient.post<ApiRow>(
    '/matching',
    { basis, resumeIds: selectedResumeId ? [selectedResumeId] : undefined, limit: jobId ? 1 : mode === 'RECOMMENDATION' ? 10 : 50, mode, jobId },
    { timeout: mode === 'QUICK' ? 60_000 : 600_000 },
  ).then((response) => response.data).finally(() => {
    if (matchingInFlight.get(key) === run) matchingInFlight.delete(key);
  });
  matchingInFlight.set(key, run);
  return run;
}

export async function getJobSemanticMatch(jobId: string, resumeId?: string, basis?: 'CAREER_PROFILE' | 'ALL_CVS'): Promise<SemanticMatchingDetail> {
  if (!isSignedIn()) throw new Error('Đăng nhập để xem mức độ phù hợp.');
  const run = await runMatching(resumeId ? 'SELECTED_CV' : basis ?? 'ALL_CVS', resumeId, 'DETAILED', jobId);
  const result = rows(run.results).find((r) => str(r.market_job_id) === jobId);
  if (!result) throw new Error('Việc làm này không nằm trong kết quả phù hợp với CV của bạn.');
  return toSemanticMatch(result);
}

function toRecommendationResult(run: ApiRow, basis: MatchBasis): RecommendationResult {
  const salary = obj(run.salary_filter ?? obj(run.profile_snapshot).salary_filter);
  const recommendation = obj(run.recommendation ?? obj(run.profile_snapshot).recommendation);
  return {
    jobs: rows(run.results)
      .filter((row) => !str(row.job_status) || row.job_status === 'ACTIVE')
      .map(toMatchedJob),
    basis,
    mode: optStr(obj(run.profile_snapshot).mode ?? run.mode),
    verificationDeferred: obj(run.profile_snapshot).evidence_status === 'DEFERRED',
    retrieval: Object.keys(recommendation).length ? {
      vectorUsed: recommendation.vector_used === true,
      status: str(recommendation.semantic_status),
      activeJobs: num(recommendation.active_jobs),
      compatibleVectors: num(recommendation.compatible_vectors),
    } : undefined,
    salaryFilter: Object.keys(salary).length ? {
      active: typeof salary.active === 'boolean' ? salary.active : undefined,
      examinedJobs: salary.examined_jobs == null ? undefined : num(salary.examined_jobs),
      eligibleJobs: salary.eligible_jobs == null ? undefined : num(salary.eligible_jobs),
    } : undefined,
  };
}

function isMatchingValidationError(error: unknown, basis: 'ALL_CVS' | 'CAREER_PROFILE'): boolean {
  if (!axios.isAxiosError(error) || ![400, 409].includes(error.response?.status ?? 0)) return false;
  const detail = authErrorMessage(error, '');
  return basis === 'ALL_CVS'
    ? /At least one confirmed CV is required|ALL_CVS supports at most 100 confirmed resumes|Confirm CV data before matching/i.test(detail)
    : /Complete your career profile first|Set expectedSalary in your career profile|Set a positive monthly expectedSalary and a supported salaryCurrency/i.test(detail);
}

export async function getRecommendationResult(options?: RecommendationOptions): Promise<RecommendationResult> {
  if (!isSignedIn()) throw new Error('Đăng nhập để xem việc làm phù hợp với CV hoặc hồ sơ cá nhân.');
  const basis = options?.basis ?? (options?.resumeId ? 'SELECTED_CV' : 'AUTO');
  if (basis !== 'AUTO') {
    if (basis === 'SELECTED_CV' && !options?.resumeId) throw new Error('Chọn một CV để tìm việc làm phù hợp.');
    return toRecommendationResult(
      await runMatching(basis, options?.resumeId, 'RECOMMENDATION', undefined, options?.sourceVersion),
      basis,
    );
  }

  let emptyCvResult: RecommendationResult | undefined;
  let cvError: unknown;
  try {
    const result = toRecommendationResult(await runMatching('ALL_CVS'), 'ALL_CVS');
    if (result.jobs.length) return result;
    emptyCvResult = result;
  } catch (error) {
    if (!isMatchingValidationError(error, 'ALL_CVS')) throw error;
    cvError = error;
  }

  try {
    return toRecommendationResult(await runMatching('CAREER_PROFILE'), 'CAREER_PROFILE');
  } catch (error) {
    if (!isMatchingValidationError(error, 'CAREER_PROFILE')) throw error;
    if (emptyCvResult) return emptyCvResult;
    throw new Error(
      `Không thể đề xuất việc làm từ CV hoặc hồ sơ cá nhân. CV: ${authErrorMessage(cvError, 'Chưa có CV đã xác nhận.')} ` +
      `Hồ sơ cá nhân: ${authErrorMessage(error, 'Hãy hoàn thiện hồ sơ nghề nghiệp.')}`,
    );
  }
}

export function getRecommendations(options: RecommendationOptions): Promise<Job[]>;
export function getRecommendations(): Promise<Job[]>;
export async function getRecommendations(options?: RecommendationOptions): Promise<Job[]> {
  if (!isSignedIn()) return [];
  return (await getRecommendationResult(options)).jobs;
}

// ---- CV ----

export async function getResumes(): Promise<Resume[]> {
  return (await get<ApiRow[]>('/resumes')).map(toResume);
}

export async function getResumeById(id: string): Promise<Resume | undefined> {
  return toResume(await get(`/resumes/${id}`));
}

/** Mẫu CV người dùng chọn khi tự tạo CV; `source: 'local'` là mẫu dựng sẵn ở FE, không lưu được vào template_id. */
export interface CvTemplate {
  id: string;
  name: string;
  careerPath: string;
  description: string;
  language: TemplateLanguage;
  htmlContent: string;
  cssContent?: string;
  canUse: boolean;
  requiresPaidPlan: boolean;
  hasWordDocument?: boolean;
  updatedAt?: string;
  allowedTierCodes: string[];
  usageCount: number;
  careerMatchScore?: number;
  source: 'api' | 'local';
}

/** GET /resumes/templates (mẫu đang bật); backend chưa có mẫu nào thì dùng các mẫu dựng sẵn. */
const toTemplate = (row: ApiRow, source: CvTemplate['source']): CvTemplate => ({
    id: String(row.id),
    name: String(row.name ?? ''),
    careerPath: String(row.career_path ?? ''),
    description: String(row.description ?? ''),
    language: row.language === 'both' ? 'both' : /^en/i.test(String(row.language ?? '')) ? 'en' : 'vi',
    htmlContent: String(row.html_content),
    cssContent: typeof row.css_content === 'string' ? row.css_content : undefined,
    canUse: row.can_use !== false,
    requiresPaidPlan: row.requires_paid_plan === true,
    hasWordDocument: row.has_word_document === true,
    updatedAt: optStr(row.updated_at),
    allowedTierCodes: texts(row.allowed_tier_codes),
    usageCount: Number(row.usage_count) || 0,
    careerMatchScore: typeof row.career_match_score === 'number' ? row.career_match_score : undefined,
    source,
  });

/** Mẫu có sẵn trong FE, dùng khi backend chưa có mẫu nào. */
export const getLocalResumeTemplates = (): CvTemplate[] => [...CV_TEMPLATE_LIBRARY, ...SEED_TEMPLATES].map((t) => toTemplate(t as unknown as ApiRow, 'local'));

/** Mẫu cho khách dùng thử: GET /guest/templates (không cần đăng nhập). */
export async function getGuestResumeTemplates(): Promise<CvTemplate[]> {
  const rows = await getGuestTemplateRows();
  return rows.length ? rows.map((row) => toTemplate(row as ApiRow, 'api')) : getLocalResumeTemplates();
}

export async function getResumeTemplates(): Promise<CvTemplate[]> {
  const rows = await get<ApiRow[]>('/resumes/templates/access');
  return rows.filter((row) => typeof row.html_content === 'string' && row.html_content).map((row) => toTemplate(row, 'api'));
}

export async function getResumeTemplateRecommendations(jobId: string): Promise<CvTemplate[]> {
  const rows = await get<ApiRow[]>('/resumes/generation/template-recommendations', { jobId });
  return rows.map((row) => toTemplate(row, 'api'));
}

export function usesServerTemplatePreview(template: CvTemplate): boolean {
  return template.source === 'api' && needsServerTemplateRender(template.htmlContent, template.cssContent);
}

export function getResumeTemplateSample(
  id: string,
  language?: TemplateLocale,
): Promise<TemplatePreview> {
  return get<TemplatePreview>(`/resumes/templates/${encodeURIComponent(id)}/sample-preview`, { language });
}

export function previewResumeTemplate(
  id: string,
  cv: Partial<Resume>,
  language: 'vi' | 'en',
  guest = false,
): Promise<TemplatePreview> {
  const body = { language, structuredData: toStructuredData(cv) };
  return guest
    ? previewGuestResumeTemplate(id, body)
    : post<TemplatePreview>(`/resumes/templates/${encodeURIComponent(id)}/preview`, body);
}

export interface ResumeGeneration {
  id: string;
  analysis: ApiRow;
  language: 'vi' | 'en';
  jdText: string;
  resumeId?: string;
  /** Mẫu đã chọn ở bước PUT /{id}/template (chưa tạo CV thì vẫn đổi được). */
  templateId?: string;
  sourceType: 'EXISTING_JOB' | 'CUSTOM_JD';
  jobId?: string;
  templates: CvTemplate[];
}

const toGeneration = (row: ApiRow): ResumeGeneration => ({
  id: str(row.id),
  analysis: obj(row.analysis),
  language: row.language === 'en' ? 'en' : 'vi',
  jdText: str(row.jd_text),
  resumeId: optStr(row.resume_id),
  templateId: optStr(row.template_id),
  sourceType: row.source_type === 'EXISTING_JOB' ? 'EXISTING_JOB' : 'CUSTOM_JD',
  jobId: optStr(row.job_id),
  templates: rows(row.templates).map((template) => toTemplate(template, 'api')),
});

export async function extractGenerationJd(file: File): Promise<string> {
  const form = new FormData();
  form.append('file', file);
  return str((await apiClient.post<ApiRow>('/resumes/generation/extract', form)).data.jd_text);
}

export async function analyzeGenerationJd(source: { jobId?: string; jdText?: string; language: 'vi' | 'en' }) {
  return toGeneration((await apiClient.post<ApiRow>('/resumes/generation', source, { timeout: 600_000 })).data);
}

export async function prepareGeneration(source: { jobId?: string; jdText?: string; language: 'vi' | 'en'; position?: string; careerCategory?: string }) {
  return toGeneration((await apiClient.post<ApiRow>('/resumes/generation/prepare', source)).data);
}

export async function selectGenerationTemplate(id: string, templateId: string) {
  return toGeneration((await apiClient.put<ApiRow>(`/resumes/generation/${id}/template`, { templateId })).data);
}

export async function getGeneration(id: string) {
  return toGeneration(await get(`/resumes/generation/${id}`));
}

export async function getGenerationCandidate(id: string) {
  const row = await get(`/resumes/generation/${id}/candidate`);
  return { cv: toResume(row), missing: texts(row.missing_fields), missingIdentity: texts(row.missing_identity) };
}

export async function generateTailoredResume(id: string, data: Partial<Resume>, regenerate: boolean) {
  return toResume((await apiClient.post<ApiRow>(`/resumes/generation/${id}/generate`, {
    ...toResumeWrite(data), regenerate,
  }, { timeout: 600_000 })).data);
}

/** Xác nhận CV để dùng được cho matching, ATS và lộ trình (status READY). */
const confirmResume = (id: string) => post(`/resumes/${id}/confirm`).then(toResume);

/**
 * Lưu CV mới; trừ khi lưu nháp, CV được xác nhận luôn để dùng được ngay.
 * CV từ upload đã được backend tạo sẵn (có `id`) nên chỉ cần sửa và xác nhận.
 */
export async function createResume(data: Partial<Resume>): Promise<Resume> {
  if (data.id) return updateResume(data.id, data);
  const created = toResume(await post('/resumes', toResumeWrite(data)));
  return data.status === 'Draft' ? created : confirmResume(created.id);
}

/** Sửa CV; backend đưa CV về REVIEW_REQUIRED khi nội dung đổi nên xác nhận lại ngay. */
export async function updateResume(id: string, updates: Partial<Resume>): Promise<Resume> {
  const updated = toResume(await apiClient.patch<ApiRow>(`/resumes/${id}`, toResumeWrite(updates)).then((res) => res.data));
  return updates.status === 'Draft' ? updated : confirmResume(id);
}

export async function deleteResume(id: string): Promise<boolean> {
  await apiClient.delete(`/resumes/${id}`);
  return true;
}

export async function setDefaultResume(id: string): Promise<Resume> {
  return toResume(await post(`/resumes/${id}/primary`));
}

/** Upload file CV; backend bóc tách và tạo CV ở trạng thái cần kiểm tra (có `id`). */
export async function simulateAiCvExtraction(file: File, language: 'vi' | 'en' = 'vi'): Promise<Partial<Resume>> {
  const form = new FormData();
  form.append('file', file);
  form.append('language', language);
  const res = await apiClient.post<ApiRow>('/resumes/upload', form, {
    headers: { 'Content-Type': 'multipart/form-data' },
    timeout: 600_000,
  });
  return toResume(res.data);
}

// ---- Hồ sơ nghề nghiệp ----

const getCareerProfileRow = () => get('/me/career-profile');

export async function getCandidateProfile(): Promise<CandidateProfile> {
  return toCandidateProfile(await getCareerProfileRow(), useAuthStore.getState().user);
}

const parseYears = (text?: string): number | undefined => {
  const match = /(\d+(?:[.,]\d)?)/.exec(text ?? '');
  return match ? Math.min(99.9, Number(match[1].replace(',', '.'))) : undefined;
};

/** PUT ghi đè mọi trường, nên gộp thay đổi vào hồ sơ hiện tại trước khi gửi. */
export async function updateCandidateProfile(updates: Partial<CandidateProfile>): Promise<CandidateProfile> {
  const [row, catalog] = await Promise.all([getCareerProfileRow(), get<ApiRow[]>('/skills')]);
  const current = toCandidateProfile(row, useAuthStore.getState().user);
  const next = { ...current, ...updates };
  const skillIds = new Map(catalog.map((s) => [str(s.name).toLowerCase(), str(s.id)]));
  const levelOf = (name: string) => next.detailedSkills?.find((s) => s.name === name)?.level?.toUpperCase();
  const [currentTitle, currentCompany] = (next.headline ?? '').split(' · ');
  const preferences = obj(row.preferences_json);

  const body = {
    // Họ tên, ngày sinh, SĐT chỉ sửa ở trang Tài khoản (PUT /me); không gửi để khỏi ghi đè bằng dữ liệu cũ.
    currentJobTitle: currentTitle || optStr(row.current_job_title),
    currentCompany: currentCompany || optStr(row.current_company),
    targetJobTitle: next.targetPosition || undefined,
    careerGoal: next.careerGoal || undefined,
    yearsExperience: parseYears(next.experienceLevel) ?? (row.years_experience == null ? undefined : num(row.years_experience)),
    expectedSalary: next.expectedSalaryAmount,
    salaryCurrency: ['VND', 'USD', 'EUR'].includes(next.salaryCurrency ?? '') ? next.salaryCurrency : 'VND',
    preferredLocation: next.location || next.preferredLocations?.[0] || undefined,
    workplacePreference: optStr(row.workplace_preference),
    employmentType: next.employmentType || undefined,
    profileSummary: next.bio || undefined,
    preferences: {
      ...preferences,
      frontend: {
        headline: next.headline,
        bio: next.bio,
        website: next.website,
        linkedin: next.linkedin,
        github: next.github,
        avatar: next.avatar,
        dob: next.dob,
        address: next.address,
        contactEmail: next.contactEmail,
        experienceLevel: next.experienceLevel,
        careerField: next.careerField,
        preferredLocations: next.preferredLocations,
        availability: next.availability,
        skills: next.skills,
        detailedSkills: next.detailedSkills,
        softSkills: next.softSkills,
      },
    },
    // Chỉ skill có trong danh mục backend mới gửi được; tên còn lại giữ trong preferences.
    skills: Array.from(new Set(next.skills.map((name) => skillIds.get(name.toLowerCase())).filter(Boolean))).map((skillId) => ({
      skillId,
      proficiencyLevel: levelOf(next.skills.find((n) => skillIds.get(n.toLowerCase()) === skillId) ?? ''),
    })),
  };
  return toCandidateProfile(await apiClient.put<ApiRow>('/me/career-profile', body).then((res) => res.data), useAuthStore.getState().user);
}

// ---- Phân tích CV ----

const SUGGESTION_CATEGORY: Record<string, SuggestionItem['category']> = {
  structure: 'structure',
  format: 'structure',
  keyword: 'keywords',
  keywords: 'keywords',
  impact: 'impact',
  achievement: 'impact',
};

const grade = (score: number): 'A+' | 'A' | 'B' | 'C' => (score >= 90 ? 'A+' : score >= 80 ? 'A' : score >= 65 ? 'B' : 'C');

function toResumeAnalysis(analysis: ApiRow, resume: Resume): ResumeAnalysisResult {
  const overall = Math.round(num(analysis.overall_score));
  const ats = analysis.ats_score == null ? overall : Math.round(num(analysis.ats_score));
  const content = analysis.content_score == null ? overall : Math.round(num(analysis.content_score));
  const strengths = texts(analysis.strengths_json);
  const issues = texts(analysis.issues_json);
  return {
    resumeId: resume.id,
    resumeName: resume.name,
    targetRole: resume.position,
    overallScore: overall,
    atsCompatibilityScore: ats,
    contentQualityScore: content,
    structureScore: overall,
    keywordScore: ats,
    grade: grade(overall),
    passProbability: overall,
    summaryEvaluation: str(analysis.summary),
    sections: [],
    technicalChecklist: [
      ...strengths.map((detail, i) => ({ id: `s-${i}`, title: detail, passed: true, category: 'Điểm mạnh', detail })),
      ...issues.map((detail, i) => ({ id: `i-${i}`, title: detail, passed: false, category: 'Cần sửa', detail })),
    ],
    suggestions: rows(analysis.suggestions).map((s, i) => {
      const category = str(s.category).toLowerCase();
      const severity = str(s.severity).toLowerCase();
      const explanation = str(s.explanation);
      return {
        id: str(s.id) || `sug-${i}`,
        category: SUGGESTION_CATEGORY[category] ?? 'content',
        priority: /high|critical/.test(severity) ? 'high' : /low/.test(severity) ? 'low' : 'medium',
        title: explanation.split(/[.!?]\s/)[0] || str(s.category),
        description: explanation,
        section: str(s.category),
        originalText: optStr(s.original_content),
        suggestedText: optStr(s.suggested_content),
        applied: Boolean(s.accepted),
      };
    }),
    matchedKeywords: [],
    missingKeywords: [],
    analyzedAt: str(analysis.created_at),
  };
}

/** Báo cáo mới nhất của CV; chưa có báo cáo thì tạo lần đầu. */
export async function getResumeAnalysis(resumeId: string): Promise<ResumeAnalysisResult> {
  const [resume, list] = await Promise.all([getResumeById(resumeId), get<ApiRow[]>(`/resumes/${resumeId}/analyses`)]);
  if (!resume) throw new Error('Không tìm thấy CV.');
  if (list.length === 0) return reanalyzeResume(resumeId);
  const latest = await get(`/resumes/${resumeId}/analyses/${str(list[0].id)}`);
  if (latest.language_valid === false) return reanalyzeResume(resumeId);
  return toResumeAnalysis(latest, resume);
}

export async function reanalyzeResume(resumeId: string): Promise<ResumeAnalysisResult> {
  const [resume, analysis] = await Promise.all([
    getResumeById(resumeId),
    apiClient.post<ApiRow>(`/resumes/${resumeId}/analyses`, undefined, { timeout: 600_000 }).then((res) => res.data),
  ]);
  if (!resume) throw new Error('Không tìm thấy CV.');
  return toResumeAnalysis(analysis, resume);
}

/** ATS theo một job: điểm, điểm mạnh, kỹ năng thiếu và gợi ý sửa CV. */
export async function getCvJobFitAnalysis(cvId: string, jobId: string): Promise<CvJobFitResult> {
  // Check both resources before starting a paid analysis; stale selections must not spend AI quota.
  const [cv, job] = await Promise.all([
    getResumeById(cvId),
    getJobById(jobId),
  ]);
  const ats = await apiClient.post<ApiRow>(`/jobs/${jobId}/ats`, { resumeId: cvId }, { timeout: 600_000 }).then((res) => res.data);
  return mapCvJobFit(ats, cvId, cv, jobId, job);
}

export async function getPastedJdCvFit(cvId: string, jdText: string): Promise<CvJobFitResult> {
  const cv = await getResumeById(cvId);
  const { data } = await apiClient.post<ApiRow>('/jobs/pasted/ats', { resumeId: cvId, jdText }, { timeout: 600_000 });
  return mapCvJobFit(data, cvId, cv, '');
}

function mapCvJobFit(ats: ApiRow, cvId: string, cv: Resume | undefined, jobId: string, job?: Job): CvJobFitResult {
  const score = Math.round(num(ats.ats_score));
  const strengths = texts(ats.strengths_json);
  const missing = texts(ats.missing_skills_json);
  const tips = texts(ats.improvement_suggestions_json);
  const report = obj(ats.ats_report);
  if (Object.keys(report).length > 0) return fromAtsReport(report, { cvId, cv, jobId, job, score, strengths, tips, analyzedAt: str(ats.created_at) });
  const scores = obj(ats.dimension_scores);
  const dimensions = [
    { key: 'skills', code: 'HARD_SKILLS', label: 'Technical skills' },
    { key: 'experience', code: 'EXPERIENCE', label: 'Experience' },
    { key: 'education', code: 'EDUCATION', label: 'Education' },
  ].flatMap(({ key, code, label }) => {
    const value = scores[key];
    return value === null || (typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 100)
      ? [{ code, label, score: value }]
      : [];
  });
  return {
    cvId,
    cvName: cv?.name ?? '',
    jobId,
    jobTitle: job?.title ?? '',
    company: job?.company ?? '',
    overallScore: score,
    skillsScore: dimensions.find((dimension) => dimension.code === 'HARD_SKILLS')?.score ?? 0,
    experienceScore: dimensions.find((dimension) => dimension.code === 'EXPERIENCE')?.score ?? 0,
    educationScore: dimensions.find((dimension) => dimension.code === 'EDUCATION')?.score ?? 0,
    cultureScore: score,
    fitGrade: grade(score),
    verdict: tips[0] ?? '',
    strengths,
    gaps: missing.map((skill) => ({
      title: skill,
      description: `CV chưa thể hiện ${skill} mà JD yêu cầu.`,
      impact: 'moderate' as const,
      recommendation: `Bổ sung kinh nghiệm hoặc dự án có dùng ${skill} nếu bạn đã làm.`,
    })),
    skillsAnalysis: [
      ...strengths.map((name) => ({ name, category: 'required' as const, status: 'matched' as const, importance: 'medium' as const })),
      ...missing.map((name) => ({ name, category: 'required' as const, status: 'missing' as const, importance: 'high' as const })),
    ],
    tailoringTips: tips,
    suggestedBulletPoints: [],
    analyzedAt: str(ats.created_at) || new Date().toISOString(),
    dimensions: dimensions.length > 0 ? dimensions : undefined,
  };
}

const ATS_IMPACT: Record<string, CvJobFitGapItem['impact']> = { HIGH: 'critical', MEDIUM: 'moderate', LOW: 'minor' };

const ATS_TOPIC: Record<string, string> = {
  FORMAT: 'Định dạng CV',
  IMPACT: 'Thành tích có số liệu',
  JOB_TITLE: 'Chức danh mục tiêu',
  KEYWORDS: 'Từ khoá trong JD',
  LENGTH: 'Độ dài CV',
  SECTIONS: 'Các mục của CV',
  SKILLS: 'Mục kỹ năng',
  SOFT_SKILLS: 'Kỹ năng mềm',
};

/** Báo cáo rubric ATS (ats-v1): điểm theo nhóm, kỹ năng khớp/thiếu và gợi ý theo mức độ. */
function fromAtsReport(
  report: ApiRow,
  base: { cvId: string; cv?: Resume; jobId: string; job?: Job; score: number; strengths: string[]; tips: string[]; analyzedAt: string },
): CvJobFitResult {
  const dimensions = rows(report.categories)
    .filter((c) => str(c.status) === 'ASSESSED')
    .map((c) => ({ code: str(c.code), label: str(c.label), score: Math.round(num(c.score)), ...(c.weight != null ? { weight: num(c.weight) } : {}) }));
  const byCode = (code: string) => dimensions.find((d) => d.code === code)?.score ?? base.score;
  const matched = rows(report.matched_skills);
  const missing = rows(report.missing_skills);
  const ruleTips = rows(report.suggestions);
  const ruleTexts = new Set(ruleTips.map((s) => str(s.explanation)));

  const skillGaps: CvJobFitGapItem[] = missing.map((s) => {
    const skill = str(s.name);
    return {
      title: skill,
      skill,
      description: s.required
        ? `JD yêu cầu bắt buộc ${skill} nhưng CV chưa nhắc đến.`
        : `JD ưu tiên ứng viên biết ${skill}, CV chưa nhắc đến.`,
      impact: s.required ? 'critical' : 'moderate',
      recommendation: `Nếu đã dùng ${skill}, hãy ghi vào kinh nghiệm hoặc dự án. Nếu chưa, học theo Learning path bên dưới.`,
    };
  });
  // Gợi ý về kỹ năng đã nằm trong danh sách kỹ năng thiếu ở trên.
  const cvGaps: CvJobFitGapItem[] = ruleTips
    .filter((s) => !['KEYWORDS', 'SKILLS'].includes(str(s.category)))
    .map((s) => ({
      title: ATS_TOPIC[str(s.category)] ?? 'Nội dung CV',
      description: str(s.explanation),
      impact: ATS_IMPACT[str(s.severity)] ?? 'minor',
      recommendation: '',
    }));
  const order = { critical: 0, moderate: 1, minor: 2 };

  return {
    cvId: base.cvId,
    cvName: base.cv?.name ?? '',
    jobId: base.jobId,
    jobTitle: base.job?.title ?? '',
    company: base.job?.company ?? '',
    overallScore: base.score,
    skillsScore: byCode('HARD_SKILLS'),
    experienceScore: byCode('ROLE_FIT'),
    educationScore: byCode('SECTIONS'),
    cultureScore: byCode('SOFT_SKILLS'),
    fitGrade: grade(base.score),
    verdict: texts(report.issues).slice(0, 2).join(' '),
    strengths: base.strengths.length ? base.strengths : texts(report.strengths),
    gaps: [...skillGaps, ...cvGaps].sort((a, b) => order[a.impact] - order[b.impact]),
    skillsAnalysis: [
      ...matched.map((s) => ({
        name: str(s.name),
        category: s.required ? ('required' as const) : ('preferred' as const),
        status: str(s.evidence) === 'SKILLS_ONLY' ? ('partial' as const) : ('matched' as const),
        cvMention: str(s.evidence) === 'SKILLS_ONLY' ? 'Chỉ có ở mục Kỹ năng, chưa có trong kinh nghiệm hoặc dự án' : 'Có trong kinh nghiệm hoặc dự án',
        importance: s.required ? ('high' as const) : ('medium' as const),
      })),
      ...missing.map((s) => ({
        name: str(s.name),
        category: s.required ? ('required' as const) : ('preferred' as const),
        status: 'missing' as const,
        importance: s.required ? ('high' as const) : ('medium' as const),
      })),
    ],
    // Gợi ý viết lại của AI; khi AI tắt, gợi ý theo luật đã hiện ở mục cần cải thiện.
    tailoringTips: base.tips.filter((tip) => !ruleTexts.has(tip)),
    suggestedBulletPoints: [],
    analyzedAt: base.analyzedAt || new Date().toISOString(),
    dimensions,
    targetScore: num(report.target_score) || undefined,
  };
}

// ---- Đánh giá kỹ năng (bài test sinh từ JD) ----

export async function getAssessmentTopics(): Promise<{ id: string; name: string; icon: string; category: string; }[]> {
  return (await get<ApiRow[]>('/skills')).map((s) => ({ id: str(s.id), name: str(s.name), icon: '', category: str(s.category) }));
}

// Câu hỏi không mang ID bài; nhớ câu nào thuộc bài nào để nộp bài.
const sessionOfQuestion = new Map<string, string>();

export const toQuestion = (q: ApiRow): AssessmentQuestion => ({
  id: str(q.id),
  text: str(q.question_text),
  options: Object.entries(obj(q.options)).map(([id, text]) => ({ id, text: str(text) })),
  correctOptionId: str(q.correct_option),
  multipleAnswers: q.multiple_answers === true,
  explanation: str(q.explanation),
  difficulty: num(q.part) === 1 ? 'beginner' : 'intermediate',
  topic: str(q.related_skill_name),
});

const assessmentGrade = (score: number): AssessmentGrade =>
  score >= 90 ? 'S' : score >= 80 ? 'A' : score >= 65 ? 'B' : score >= 50 ? 'C' : 'D';

function toAssessmentResult(session: ApiRow): AssessmentResult {
  const scores = rows(session.skill_scores);
  const total = scores.reduce((sum, s) => sum + num(s.total), 0) || rows(session.questions).length;
  const correct = scores.reduce((sum, s) => sum + num(s.correct), 0);
  const score = total ? Math.round((correct / total) * 100) : 0;
  const questions = new Map(rows(session.questions).map((q) => [str(q.id), q]));
  const started = new Date(str(session.started_at)).getTime();
  const submitted = new Date(str(session.submitted_at)).getTime();
  return {
    id: str(session.id),
    topicId: str(session.market_job_id),
    topicName: str(session.target_job_title),
    completedAt: str(session.submitted_at || session.created_at),
    totalQuestions: total,
    correctAnswers: correct,
    score,
    grade: assessmentGrade(score),
    timeTakenMinutes: started && submitted ? Math.max(1, Math.round((submitted - started) / 60_000)) : 0,
    attempts: rows(session.answers).map((a) => ({
      questionId: str(a.question_id),
      selectedOptionId: optStr(a.selected_option) ?? null,
      isCorrect: str(questions.get(str(a.question_id))?.correct_option) === str(a.selected_option),
      timeSpentSeconds: 0,
    })),
    strengths: scores.filter((s) => num(s.score) >= 70).map((s) => str(s.skill)),
    weaknesses: scores.filter((s) => num(s.score) < 70).map((s) => str(s.skill)),
    recommendation: '',
  };
}

/** `topicId` là ID job: backend sinh câu hỏi theo JD đã chọn. */
export async function getAssessmentQuestions(topicId: string): Promise<AssessmentQuestion[]> {
  const session = await apiClient.post<ApiRow>('/assessments', { jobId: topicId }, { timeout: 600_000 }).then((res) => res.data);
  return rows(session.questions).map((q) => {
    sessionOfQuestion.set(str(q.id), str(session.id));
    return toQuestion(q);
  });
}

export async function submitAssessment(params: {
  topicId: string;
  topicName: string;
  attempts: AssessmentAttempt[];
  timeTakenMinutes: number;
}): Promise<AssessmentResult> {
  const sessionId = sessionOfQuestion.get(params.attempts[0]?.questionId ?? '');
  if (!sessionId) throw new Error('Không tìm thấy bài đánh giá để nộp.');
  for (const attempt of params.attempts) {
    if (!attempt.selectedOptionId) continue;
    await apiClient.put(`/assessments/${sessionId}/answers`, {
      questionId: attempt.questionId,
      selectedOption: attempt.selectedOptionId,
    });
  }
  return toAssessmentResult(await post(`/assessments/${sessionId}/submit`));
}

export async function getAssessmentHistory(): Promise<AssessmentResult[]> {
  return (await get<ApiRow[]>('/assessments')).filter((s) => str(s.status) === 'completed').map(toAssessmentResult);
}

export async function getAssessmentResult(id: string): Promise<AssessmentResult | null> {
  return toAssessmentResult(await get(`/assessments/${id}`));
}

/** JD đang tuyển kèm danh sách kỹ năng (bắt buộc là "critical", còn lại "medium"). */
export async function getJobRequirementProfiles(): Promise<{ id: string; title: string; company: string; level: string; requiredSkills: { name: string; importance: "critical" | "high" | "medium" | "low"; category: string; }[]; }[]> {
  const list = await get<ApiRow[]>('/jobs', { limit: 20 });
  return Promise.all(
    list.map(async (row) => {
      const detail = await get(`/jobs/${str(row.id)}`);
      const job = toJob(detail);
      return {
        id: job.id,
        title: job.title,
        company: job.company,
        level: job.experienceLevel ?? '',
        requiredSkills: rows(detail.skills).map((s) => ({
          name: str(s.skill_name),
          importance: s.is_required ? ('critical' as const) : ('medium' as const),
          category: 'technical',
        })),
      };
    }),
  );
}

/**
 * So kỹ năng của JD với kỹ năng ứng viên khai báo và điểm bài đánh giá gần nhất cùng JD,
 * theo đúng quy tắc backend: điểm từ 70 là đạt, dưới 70 cần luyện thêm.
 */
export async function analyzeSkillGap(params: {
  jobProfileId: string;
  candidateSkills?: string[];
}): Promise<SkillGapAnalysis> {
  const [prep, job, profile, history] = await Promise.all([
    get('/assessments/preparation', { jobId: params.jobProfileId }),
    getJobById(params.jobProfileId),
    getCandidateProfile().catch(() => undefined),
    get<ApiRow[]>('/assessments'),
  ]);
  const latest = history.find((s) => str(s.market_job_id) === params.jobProfileId && str(s.status) === 'completed');
  const scores = new Map(
    rows(latest ? (await get(`/assessments/${str(latest.id)}`)).skill_scores : []).map((s) => [str(s.skill).toLowerCase(), num(s.score)]),
  );
  const declared = new Set([...(params.candidateSkills ?? []), ...(profile?.skills ?? [])].map((s) => s.toLowerCase()));

  const breakdown: SkillGapItem[] = rows(prep.skills).map((s) => {
    const name = str(s.skill_name);
    const score = scores.get(name.toLowerCase());
    const status: SkillGapItem['status'] =
      score !== undefined ? (score >= 85 ? 'strong' : score >= 70 ? 'present' : 'gap') : declared.has(name.toLowerCase()) ? 'present' : 'missing';
    return {
      name,
      category: 'technical',
      importance: s.is_required ? 'critical' : 'medium',
      status,
      candidateLevel: score,
      requiredLevel: 70,
      gapScore: score === undefined ? undefined : Math.max(0, 70 - score),
    };
  });
  const ready = breakdown.filter((s) => s.status === 'strong' || s.status === 'present').length;
  const matchScore = breakdown.length ? Math.round((ready / breakdown.length) * 100) : 0;
  const critical = breakdown.filter((s) => s.importance === 'critical' && (s.status === 'gap' || s.status === 'missing'));
  return {
    jobProfileId: params.jobProfileId,
    jobTitle: job?.title ?? str(prep.job_title),
    company: job?.company ?? '',
    analyzedAt: new Date().toISOString(),
    overallMatchScore: matchScore,
    readinessLevel: matchScore >= 85 ? 'Ready' : matchScore >= 65 ? 'Near Ready' : matchScore >= 40 ? 'Developing' : 'Early Stage',
    skillBreakdown: breakdown,
    criticalGaps: critical,
    quickWins: breakdown.filter((s) => s.status === 'gap'),
    estimatedWeeksToReady: critical.length * 2,
    actionPlan: critical.map((s) => `Học và làm bài đánh giá lại kỹ năng ${s.name}`),
  };
}

// ---- Lộ trình học ----

const RESOURCE_TYPE: Record<string, ResourceType> = {
  course: 'course',
  video: 'video',
  youtube: 'video',
  documentation: 'docs',
  docs: 'docs',
  article: 'article',
  book: 'book',
  certification: 'certification',
  practice: 'practice',
};

export const toResource = (row: ApiRow, skill = ''): LearningResource => {
  // Tài liệu gắn vào node lộ trình nằm trong `resource_snapshot`.
  const r = row.resource_snapshot ? obj(row.resource_snapshot) : row;
  const meta = obj(r.metadata_json);
  return {
    id: str(r.id) || str(row.resource_id) || str(r.url),
    title: str(r.title),
    url: str(r.url),
    type: RESOURCE_TYPE[str(r.resource_type).toLowerCase()] ?? 'course',
    skill: str(r.skill_name ?? meta.skill) || skill,
    provider: str(r.provider),
    duration: str(meta.duration),
    isFree: r.is_free !== false,
    rating: num(meta.rating),
    level: 'all',
    tags: texts(meta.tags),
  };
};

/** Lộ trình đã tạo của ứng viên; chọn một lộ trình sẽ tạo lại cho đúng JD đó. */
export async function getLearningRoadmapTemplates(): Promise<{ id: string; title: string; targetRole: string; totalWeeks: number; phases: { id: string; title: string; weekRange: string; goal: string; skills: string[]; milestone: string; color: string; }[]; }[]> {
  return (await get<ApiRow[]>('/roadmaps')).map((r) => ({
    id: str(r.market_job_id),
    title: str(r.title),
    targetRole: str(r.target_job_title),
    totalWeeks: Math.max(1, Math.ceil(num(r.estimated_total_hours) / 10)),
    phases: [],
  }));
}

/** `targetRoleId` là ID job; backend tạo hướng dẫn học cho kỹ năng còn thiếu của JD. */
export async function getPersonalizedRoadmap(params: {
  targetRoleId?: string;
  gapAnalysisId?: string;
}): Promise<LearningRoadmap> {
  if (!params.targetRoleId) throw new Error('Chọn một việc làm để tạo lộ trình.');
  console.log('========== ROADMAP BE REQUEST ==========');
  console.log('Job ID:', params.targetRoleId);
  console.log('Gap Analysis ID:', params.gapAnalysisId);
  console.log('=========================================');
  const roadmap = await apiClient.post<ApiRow>('/roadmaps', { jobId: params.targetRoleId }, { timeout: 600_000 }).then((res) => res.data);
  console.log('========== ROADMAP BE RESPONSE ==========');
  console.log('Job ID:', params.targetRoleId);
  console.log('Full Response:', roadmap);
  console.log('JSON Response:', JSON.stringify(roadmap, null, 2));
  console.log('Roadmap Nodes:', roadmap.nodes);
  console.log('=========================================');
  let week = 1;
  return {
    id: str(roadmap.id),
    title: str(roadmap.title),
    targetRole: str(roadmap.target_job_title),
    totalWeeks: Math.max(1, Math.ceil(num(roadmap.estimated_total_hours) / 10)),
    generatedAt: str(roadmap.created_at),
    basedOnGapAnalysisId: optStr(roadmap.gap_analysis_id),
    phases: rows(roadmap.nodes).map((node, i) => {
      const weeks = Math.max(1, Math.ceil(num(node.estimated_hours) / 10));
      const range = `Tuần ${week}–${week + weeks - 1}`;
      week += weeks;
      return {
        id: str(node.id),
        title: str(node.skill_name),
        weekRange: range,
        goal: str(node.description),
        skills: [str(node.skill_name)],
        milestone: str(node.description),
        color: ['blue', 'violet', 'emerald', 'amber'][i % 4],
        resources: rows(node.resources).map((r) => toResource(r, str(node.skill_name))),
        completed: str(node.status) === 'completed',
      };
    }),
  };
}

/** Nguồn học đã duyệt cho một skill, hoặc cho kỹ năng trong hồ sơ nghề nghiệp khi không truyền skill. */
export async function getLearningResources(skill?: string): Promise<LearningResource[]> {
  const profile = await getCandidateProfile().catch(() => undefined);
  const skills = skill ? [skill] : (profile?.skills ?? []).slice(0, 50);
  if (skills.length === 0) return [];
  const res = await get('/roadmaps/recommendations', {
    targetJobTitle: profile?.targetPosition || skills[0],
    skills,
  });
  return rows(res.resources).map((r) => toResource(r));
}

// ---- Ước lượng lương ----

export interface SalaryEstimate {
  id: string;
  targetJobTitle: string;
  min: number;
  max: number;
  currency: string;
  reasoning: string[];
  modelName: string;
  createdAt: string;
}

const toSalaryEstimate = (res: ApiRow): SalaryEstimate => {
  const reasoning = res.reasoning;
  return {
    id: str(res.id),
    targetJobTitle: str(res.target_job_title),
    min: num(res.estimated_min),
    max: num(res.estimated_max),
    currency: str(res.currency),
    reasoning: typeof reasoning === 'string' ? [reasoning] : texts(reasoning),
    modelName: str(res.model_name),
    createdAt: str(res.created_at),
  };
};

/** AI ước lượng khoảng lương theo vị trí mục tiêu và hồ sơ nghề nghiệp đã lưu. */
export async function calculateSalaryEstimate(params: {
  targetJobTitle: string;
  location?: string;
  currency?: string;
  language?: 'vi' | 'en';
}): Promise<SalaryEstimate> {
  return toSalaryEstimate(await apiClient.post<ApiRow>('/salary-estimations', params, { timeout: 600_000 }).then((r) => r.data));
}

/** AI ước lượng lương cho một tin tuyển dụng cụ thể, dựa trên hồ sơ nghề nghiệp (POST /jobs/{id}/salary-estimation). */
export async function estimateJobSalary(jobId: string): Promise<SalaryEstimate> {
  return toSalaryEstimate(
    await apiClient.post<ApiRow>(`/jobs/${encodeURIComponent(jobId)}/salary-estimation`, undefined, { timeout: 600_000 }).then((r) => r.data),
  );
}

/**
 * AI viết một CV mới nhắm vào job, chỉ dùng dữ kiện từ CV gốc và hồ sơ nghề nghiệp (POST /jobs/{jobId}/resume-draft).
 * CV mới ở trạng thái cần xem lại; trả về id để mở trang chỉnh sửa.
 */
export async function createTargetedResume(jobId: string, sourceResumeId: string, title?: string): Promise<string> {
  const source = await get<ApiRow>(`/resumes/${encodeURIComponent(sourceResumeId)}`);
  const body: Record<string, unknown> = {
    language: str(source.language) || 'vi',
    structured_data: obj(source.structured_data),
    ...(str(source.raw_content) ? { raw_content: str(source.raw_content) } : {}),
    ...(str(source.template_id) ? { template_id: str(source.template_id) } : {}),
    ...(title ? { title } : {}),
  };
  const created = await apiClient
    .post<ApiRow>(`/jobs/${encodeURIComponent(jobId)}/resume-draft`, body, { timeout: 600_000 })
    .then((r) => r.data);
  return str(created.id);
}
