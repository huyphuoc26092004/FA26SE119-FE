/**
 * Chuyển dữ liệu backend (snake_case, cột SQL) sang kiểu FE (camelCase) và ngược lại
 * cho nhóm việc làm, CV, hồ sơ nghề nghiệp và matching.
 */
import type {
  CandidateProfile,
  CertificationItem,
  EducationItem,
  Job,
  ProjectItem,
  RequirementEvidenceItem,
  RequirementEvidenceReport,
  Resume,
  SemanticMatchingDetail,
  SkillItem,
  WorkExperience,
} from '../types/domain';
import { consolidatedSkillName, sameSkill } from '../utils/skillTools';

export type ApiRow = Record<string, unknown>;

const consolidatedNames = (names: string[]) => [...new Set(names.map(consolidatedSkillName).filter(Boolean))];

function consolidatedLevels(items: SkillItem[] | undefined): SkillItem[] | undefined {
  if (!items) return undefined;
  const levels = ['Beginner', 'Intermediate', 'Advanced', 'Expert'];
  const byName = new Map<string, SkillItem>();
  for (const item of items) {
    if (typeof item?.name !== 'string' || !item.name.trim()) continue;
    const name = consolidatedSkillName(item.name);
    const previous = byName.get(name);
    if (!previous || levels.indexOf(item.level ?? '') > levels.indexOf(previous.level ?? '')) {
      byName.set(name, { ...item, name });
    }
  }
  return [...byName.values()];
}

// ---- Đọc giá trị an toàn từ JSON backend ----

export const str = (value: unknown): string => (value === null || value === undefined ? '' : String(value));

export const optStr = (value: unknown): string | undefined => {
  const text = str(value).trim();
  return text ? text : undefined;
};

export const num = (value: unknown, fallback = 0): number => {
  const n = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(n) ? n : fallback;
};

export const rows = (value: unknown): ApiRow[] =>
  Array.isArray(value) ? value.filter((v): v is ApiRow => typeof v === 'object' && v !== null) : [];

export const obj = (value: unknown): ApiRow =>
  typeof value === 'object' && value !== null && !Array.isArray(value) ? (value as ApiRow) : {};

/** Mảng chuỗi hoặc mảng object (AI trả về không cố định) thành danh sách chữ. */
export const texts = (value: unknown): string[] => {
  if (!Array.isArray(value)) return [];
  return value
    .map((item) => {
      if (typeof item === 'string') return item;
      const row = obj(item);
      return str(row.name ?? row.skill ?? row.skill_name ?? row.title ?? row.text ?? row.description ?? row.reason);
    })
    .map((text) => text.trim())
    .filter(Boolean);
};

export const formatDate = (value: unknown): string => {
  const date = new Date(str(value));
  return Number.isNaN(date.getTime()) ? '' : date.toLocaleDateString('vi-VN');
};

const splitLines = (value: unknown): string[] =>
  str(value)
    .split(/\r?\n/)
    .map((line) => line.replace(/^[\s•\-*]+/, '').trim())
    .filter(Boolean);

// ---- Việc làm ----

const SENIORITY: Record<string, NonNullable<Job['experienceLevel']>> = {
  fresher: 'Fresher',
  intern: 'Fresher',
  junior: 'Junior',
  middle: 'Middle',
  mid: 'Middle',
  senior: 'Senior',
  lead: 'Lead',
};

const SOURCE_SITES: Record<string, { name: string; home: string }> = {
  ITVIEC: { name: 'ITviec', home: 'https://itviec.com' },
  TOPCV: { name: 'TopCV', home: 'https://www.topcv.vn' },
};

/** Tên nguồn hiển thị (ITVIEC → ITviec, TOPCV → TopCV). */
export function sourceSiteName(site: unknown): string {
  const key = str(site).trim().toUpperCase();
  return SOURCE_SITES[key]?.name ?? (str(site).trim() || 'Nguồn tuyển dụng');
}

/** Link tin gốc an toàn: thêm https:// khi thiếu, chỉ nhận http(s); nếu hỏng thì về trang chủ của nguồn. */
export function sourceLink(url: unknown, site: unknown): string {
  let value = str(url).trim();
  if (value.startsWith('//')) value = `https:${value}`;
  else if (value && !/^[a-z][a-z0-9+.-]*:/i.test(value)) value = `https://${value.replace(/^\/+/, '')}`;
  try {
    const parsed = new URL(value);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') return parsed.toString();
  } catch {
    /* fall through */
  }
  return SOURCE_SITES[str(site).trim().toUpperCase()]?.home ?? '';
}

/** Crawled locations can carry filler parts such as "Not Available, Ho Chi Minh". */
export function cleanJobLocation(value: string): string {
  return value.split(',').map((part) => part.trim())
    .filter((part) => part && !/^(not available|n\/?a|null|undefined|-+)$/i.test(part))
    .join(', ');
}

/** Some crawled salary fields hold a slogan ("You'll love it"); keep only text that reads as a salary. */
export function cleanSalaryText(value: string): string {
  const text = value.trim();
  if (!text) return '';
  return /\d|thỏa thuận|thoả thuận|thương lượng|cạnh tranh|negotia|competitive|upto|up to/i.test(text) ? text : '';
}

export function toJob(row: ApiRow): Job {
  const seniority = str(row.parsed_seniority).toLowerCase();
  const sourceUrl = sourceLink(row.source_url || row.original_source_url, row.source_site || row.original_source_site);
  const skills = rows(row.skills);
  return {
    id: str(row.id || row.market_job_id),
    ...(row.status ? { status: str(row.status) } : {}),
    ...(row.valid_through ? { validThrough: str(row.valid_through) } : {}),
    title: str(row.job_title),
    company: str(row.company_name),
    location: cleanJobLocation(str(row.location)),
    salary: cleanSalaryText(str(row.salary_text)) || 'Thỏa thuận',
    salaryMin: row.monthly_salary_min_vnd == null ? undefined : num(row.monthly_salary_min_vnd),
    salaryMax: row.monthly_salary_max_vnd == null ? undefined : num(row.monthly_salary_max_vnd),
    type: str(row.employment_type || row.role_category),
    experienceLevel: Object.entries(SENIORITY).find(([key]) => seniority.includes(key))?.[1],
    skills: consolidatedNames(skills.map((s) => str(s.skill_name ?? s.name))),
    ...(skills.some((skill) => typeof skill.is_required === "boolean") ? {
      requiredSkills: consolidatedNames(skills.filter((skill) => skill.is_required === true).map((skill) => str(skill.skill_name ?? skill.name))),
    } : {}),
    match: 0,
    posted: formatDate(row.posted_at || row.collected_at),
    postedAt: optStr(row.posted_at || row.collected_at),
    description: str(row.parsed_description || row.raw_content),
    contentHtml: str(row.original_content_format).toLowerCase() === 'html' ? optStr(row.original_content) : undefined,
    department: optStr(row.role_category),
    responsibilities: splitLines(row.parsed_responsibilities),
    requirements: splitLines(row.parsed_requirements),
    benefits: splitLines(row.parsed_benefits),
    ...(row.requirement_extraction && typeof row.requirement_extraction === 'object'
      ? { requirementExtraction: row.requirement_extraction }
      : {}),
    ...(row.skill_proficiency_analysis && typeof row.skill_proficiency_analysis === 'object'
      && Array.isArray(obj(row.skill_proficiency_analysis).results)
      ? { skillProficiencyAnalysis: row.skill_proficiency_analysis as Job['skillProficiencyAnalysis'] }
      : {}),
    externalSource: sourceUrl
      ? {
          sourceName: sourceSiteName(row.source_site || row.original_source_site),
          sourceUrl,
          applicationDeadline: formatDate(row.valid_through) || undefined,
          directApplyAvailable: true,
        }
      : undefined,
  };
}

// ---- Matching ----

const fitLevel = (score: number): SemanticMatchingDetail['fitLevel'] => {
  if (score >= 85) return 'Exceptional Fit';
  if (score >= 70) return 'Strong Fit';
  if (score >= 50) return 'Moderate Fit';
  return 'Growth Opportunity';
};

export function toEvidenceReport(value: unknown): RequirementEvidenceReport | undefined {
  const report = obj(value);
  if (report.version !== 'requirement-evidence-v1' || !Array.isArray(report.requirements)) return undefined;
  const statuses: RequirementEvidenceItem['status'][] = ['MET', 'PARTIAL', 'NOT_MET', 'MISSING_EVIDENCE', 'UNVERIFIED'];
  return {
    version: str(report.version),
    scoreAvailable: report.requirement_coverage_available === true,
    complete: report.coverage_complete === true,
    verificationDeferred: report.verification_status === 'DEFERRED',
    requiredCount: num(report.required_count),
    preferredCount: num(report.preferred_count),
    unverifiedCount: num(report.unverified_requirements),
    preferredScore: report.preferred_coverage == null ? undefined : Math.trunc(num(report.preferred_coverage) * 1000) / 10,
    requirements: rows(report.requirements).map((row) => ({
      id: str(row.requirement_id), text: str(row.text), importance: str(row.importance),
      status: statuses.find((status) => status === row.status) ?? 'UNVERIFIED',
      reason: str(row.reason), skills: texts(row.skills),
      evidence: rows(row.evidence).map((citation) => ({ source: str(citation.source), quote: str(citation.quote) })),
    })),
  };
}

/** Một dòng `results[]` của POST /matching. Backend chỉ có một điểm tổng (0..1). */
export function toSemanticMatch(result: ApiRow): SemanticMatchingDetail {
  const rawScore = num(result.final_score) * 100;
  // A fractional result below full coverage must never round up to a displayed 100%.
  const score = Math.trunc(Number(rawScore.toFixed(8)) * 10) / 10;
  const explanation = obj(result.match_reason_json);
  const assessment = obj(explanation.assessment);
  const evidenceReport = toEvidenceReport(assessment);
  const needsReview = evidenceReport ? !evidenceReport.complete
    : assessment.extraction_status && assessment.extraction_status !== 'PARSED';
  const reviewNote = needsReview
    ? ' Còn yêu cầu chưa xác minh hoặc thiếu nguồn; điểm này không xác nhận đáp ứng toàn bộ JD.' : '';
  const reason = str(explanation.reason) + reviewNote;
  const experienceStatuses: NonNullable<SemanticMatchingDetail['experienceStatus']>[] = [
    'MATCHED', 'INSUFFICIENT', 'UNVERIFIED', 'NOT_SPECIFIED',
  ];
  const experienceStatus = str(assessment.experience_status);
  const nonnegativeNumber = (value: unknown): number | undefined => {
    if (value === null || value === undefined || value === '') return undefined;
    const number = num(value, Number.NaN);
    return Number.isFinite(number) && number >= 0 ? number : undefined;
  };
  const skillCoverage = nonnegativeNumber(assessment.skill_coverage);
  const skillWeight = nonnegativeNumber(assessment.skill_weight);
  const positionWeight = nonnegativeNumber(assessment.position_weight);
  const positionScore = nonnegativeNumber(assessment.position_similarity);
  const matched = texts(result.strengths_json);
  const missing = texts(result.skill_gaps_json);
  return {
    matchResultId: str(result.id),
    evidenceReport,
    method: optStr(explanation.method),
    rankPosition: result.rank_position == null ? undefined : num(result.rank_position),
    semanticSimilarity: result.vector_similarity_score == null ? undefined : num(result.vector_similarity_score),
    aiRerankScore: result.llm_rerank_score == null ? undefined : num(result.llm_rerank_score),
    scoreAvailable: typeof assessment.suitability_score_available === 'boolean'
      ? assessment.suitability_score_available : undefined,
    scoreStatus: optStr(explanation.score_status ?? assessment.ai_status),
    skillCoverageScore: skillCoverage !== undefined && skillCoverage <= 1 ? Math.round(skillCoverage * 100) : undefined,
    requirementCoverageScore: nonnegativeNumber(assessment.requirement_coverage) !== undefined
      ? Math.trunc(num(assessment.requirement_coverage) * 1000) / 10 : undefined,
    requirementCoverageAvailable: typeof assessment.requirement_coverage_available === 'boolean'
      ? assessment.requirement_coverage_available : undefined,
    extractionStatus: optStr(assessment.extraction_status),
    unverifiedRequirements: nonnegativeNumber(assessment.unverified_requirements),
    scoreKind: optStr(assessment.score_kind),
    ...(skillWeight != null && positionWeight != null ? {
      recommendationBreakdown: {
        skillWeight,
        positionWeight,
        prioritySkillWeight: nonnegativeNumber(assessment.priority_skill_weight),
        nonPrioritySkillWeight: nonnegativeNumber(assessment.non_priority_skill_weight),
        ...(assessment.priority_skill_total != null ? {
          prioritySkills: {
            matched: num(assessment.priority_skill_match_count), total: num(assessment.priority_skill_total),
          },
        } : {}),
        ...(assessment.non_priority_skill_total != null ? {
          nonPrioritySkills: {
            matched: num(assessment.non_priority_skill_match_count), total: num(assessment.non_priority_skill_total),
          },
        } : {}),
        matchedSkillCount: nonnegativeNumber(assessment.skill_match_count) ?? matched.length,
        totalSkillCount: nonnegativeNumber(assessment.skill_total) ?? matched.length + missing.length,
        positionScore: positionScore == null ? null : positionScore * 100,
      },
    } : {}),
    catalogVersion: optStr(assessment.catalog_version),
    experienceStatus: experienceStatuses.find((status) => status === experienceStatus),
    candidateYears: nonnegativeNumber(assessment.candidate_years),
    requiredYears: nonnegativeNumber(assessment.required_years),
    overallScore: score,
    skillsScore: score,
    experienceScore: score,
    salaryScore: score,
    domainScore: score,
    fitLevel: fitLevel(score),
    matchedSkills: matched,
    missingSkills: missing,
    reasons: reason ? [reason] : [],
    growthAreas: missing,
    recommendation: reason,
  };
}

export function toMatchedJob(result: ApiRow): Job {
  const semanticMatch = toSemanticMatch(result);
  return { ...toJob({ ...result, id: result.market_job_id }), match: semanticMatch.overallScore, semanticMatch };
}

// ---- CV ----

const RESUME_STATUS: Record<string, Resume['status']> = {
  DRAFT: 'Draft',
  PARSING: 'Processing',
  REVIEW_REQUIRED: 'Needs Review',
  INVALID: 'Needs Review',
  READY: 'Ready',
};

const LANGUAGE_NAME: Record<string, string> = { vi: 'Vietnamese', en: 'English' };

export const toLanguageCode = (language?: string): 'vi' | 'en' =>
  /^en/i.test(language ?? '') ? 'en' : 'vi';

const PRESENT = /hiện tại|present|now|current/i;

/** '01/2023', '2023-01', '2023' hoặc '2023-01-15' thành 'YYYY-MM-DD'; giá trị khác trả undefined. */
export function toIsoDate(value?: string): string | undefined {
  const text = (value ?? '').trim();
  let match = /^(\d{1,2})\/(\d{4})$/.exec(text);
  if (match) return `${match[2]}-${match[1].padStart(2, '0')}-01`;
  match = /^(\d{4})-(\d{2})$/.exec(text);
  if (match) return `${match[1]}-${match[2]}-01`;
  if (/^\d{4}$/.test(text)) return `${text}-01-01`;
  if (/^\d{4}-\d{2}-\d{2}$/.test(text)) return text;
  return undefined;
}

/** Ngày hiển thị: ưu tiên chuỗi FE đã lưu, nếu không thì đổi 'YYYY-MM-DD' thành 'MM/YYYY'. */
function displayDate(display: unknown, iso: unknown): string {
  const shown = str(display);
  if (shown) return shown;
  const match = /^(\d{4})-(\d{2})/.exec(str(iso));
  return match ? `${match[2]}/${match[1]}` : '';
}

const dateRange = (start?: string, end?: string, isCurrent?: boolean) => {
  const startIso = toIsoDate(start);
  const current = Boolean(isCurrent) || PRESENT.test(end ?? '');
  const endIso = current ? undefined : toIsoDate(end);
  return {
    start_date: startIso,
    end_date: endIso && (!startIso || endIso >= startIso) ? endIso : undefined,
    display_start_date: start || undefined,
    display_end_date: end || undefined,
    current,
  };
};

const rowId = (row: ApiRow, prefix: string, index: number) => str(row.id) || `${prefix}-${index}`;
const listValues = (value: unknown) => Object.fromEntries(
  Object.entries(obj(value)).filter((entry): entry is [string, string] =>
    /^[0-9a-f]{8}$/.test(entry[0]) && typeof entry[1] === 'string'),
);
const rowListValues = (value: unknown) => {
  const values = listValues(value);
  return Object.keys(values).length ? { listValues: values } : {};
};

/** CV đầy đủ (GET /resumes/{id}) hoặc dòng danh sách (GET /resumes) thành `Resume`. */
export function toResume(row: ApiRow): Resume {
  const data = obj(row.structured_data);
  const fe = obj(data.frontend_fields);
  const skills = Array.isArray(data.skills) ? rows(data.skills) : rows(row.skills);
  const experience = rows(data.experience);
  const parse = rows(row.parse_results)[0];
  return {
    id: str(row.id),
    name: str(row.title),
    position: row.source === 'AI_BUILDER' && typeof data.position === 'string'
      ? data.position : str(data.position) || str(experience[0]?.job_title),
    language: LANGUAGE_NAME[str(row.language)] ?? 'Vietnamese',
    updatedAt: str(row.updated_at || row.created_at),
    atsScore: Math.round(num(row.ats_score)),
    atsScoreAvailable: row.ats_score != null,
    status: RESUME_STATUS[str(row.status)] ?? 'Draft',
    source: optStr(row.source),
    hasWordDocument: row.has_word_document === true,
    originalDocumentFormat: optStr(row.original_document_format),
    powerPointFields: Object.fromEntries(Object.entries(obj(fe.powerPointFields)).map(([template, values]) => [
      template, Object.fromEntries(Object.entries(obj(values)).filter((entry): entry is [string, string] => typeof entry[1] === 'string')),
    ])),
    powerPointFormTemplateId: optStr(fe.powerPointFormTemplateId),
    isDefault: Boolean(row.is_primary),
    templateId: optStr(row.template_id),
    fullName: optStr(data.full_name),
    email: optStr(data.email),
    phone: optStr(data.phone),
    location: optStr(data.location),
    summary: optStr(data.summary),
    website: optStr(fe.website),
    linkedin: optStr(fe.linkedin),
    github: optStr(fe.github),
    experience: experience.map(
      (e, i): WorkExperience => ({
        id: rowId(e, 'exp', i),
        role: str(e.job_title),
        company: str(e.company_name),
        location: optStr(e.location),
        startDate: displayDate(e.display_start_date, e.start_date),
        endDate: e.is_current ? displayDate(e.display_end_date, '') || 'Hiện tại' : displayDate(e.display_end_date, e.end_date),
        isCurrent: Boolean(e.is_current),
        description: str(e.description),
        highlights: texts(e.highlights),
        ...rowListValues(e.list_values),
      }),
    ),
    education: rows(data.education).map(
      (e, i): EducationItem => ({
        id: rowId(e, 'edu', i),
        school: str(e.school_name),
        degree: str(e.degree),
        field: str(e.major),
        startDate: displayDate(e.display_start_date, e.start_date),
        endDate: displayDate(e.display_end_date, e.end_date),
        gpa: optStr(e.gpa),
        description: optStr(e.description),
        highlights: texts(e.highlights),
        ...rowListValues(e.list_values),
      }),
    ),
    projects: rows(data.projects).map(
      (p, i): ProjectItem => ({
        id: rowId(p, 'proj', i),
        name: str(p.project_name),
        role: optStr(p.role),
        techStack: texts(p.technologies),
        link: optStr(p.project_url),
        description: str(p.description),
        ...rowListValues(p.list_values),
      }),
    ),
    certifications: rows(data.certifications).map(
      (c, i): CertificationItem => ({
        id: rowId(c, 'cert', i),
        name: str(c.name),
        issuer: str(c.issuer),
        date: displayDate(c.display_date, c.issue_date),
        link: optStr(c.credential_url),
        ...rowListValues(c.list_values),
      }),
    ),
    skills: consolidatedNames(skills.map((s) => str(s.name))),
    ...(skills.some((s) => s.list_values) && {
      skillListValues: Object.fromEntries(skills.filter((s) => s.list_values)
        .map((s) => [consolidatedSkillName(str(s.name)), listValues(s.list_values)])),
    }),
    detailedSkills: Array.isArray(fe.detailedSkills) ? consolidatedLevels(fe.detailedSkills as SkillItem[]) : undefined,
    softSkills: Array.isArray(fe.softSkills) ? texts(fe.softSkills) : undefined,
    languages: Array.isArray(fe.languages) ? (fe.languages as Resume['languages']) : undefined,
    awards: Array.isArray(fe.awards) ? (fe.awards as Resume['awards']) : undefined,
    interests: Array.isArray(fe.interests) ? texts(fe.interests) : undefined,
    references: Array.isArray(fe.references) ? (fe.references as Resume['references']) : undefined,
    activities: Array.isArray(fe.activities) ? (fe.activities as Resume['activities']) : undefined,
    dob: optStr(fe.dob),
    avatarUrl: optStr(fe.avatarUrl),
    extractedMeta: parse
      ? {
          fileName: optStr(row.file_name),
          fileSize: row.file_size_bytes ? `${(num(row.file_size_bytes) / 1024 / 1024).toFixed(1)} MB` : undefined,
          extractedAt: formatDate(parse.created_at) || undefined,
          confidenceScore: parse.confidence_score == null ? undefined : num(parse.confidence_score),
          extractionWarnings: optStr(parse.error_message) ? [str(parse.error_message)] : undefined,
          rawTextSnippet: optStr(str(row.raw_content).slice(0, 1200)),
        }
      : undefined,
  };
}

/** `Resume` của FE thành `structured_data` theo schema của ResumeData.normalize ở backend. */
export function toStructuredData(cv: Partial<Resume>): ApiRow {
  const frontendFields: ApiRow = {};
  for (const key of [
    'website',
    'linkedin',
    'github',
    'detailedSkills',
    'softSkills',
    'languages',
    'awards',
    'interests',
    'references',
    'activities',
    'dob',
    'avatarUrl',
    'powerPointFields',
    'powerPointFormTemplateId',
  ] as const) {
    if (cv[key] !== undefined) frontendFields[key] = cv[key];
  }
  const detailedSkills = consolidatedLevels(cv.detailedSkills);
  if (detailedSkills) frontendFields.detailedSkills = detailedSkills;
  const levelOf = (name: string) => detailedSkills?.find((s) => s.name === name)?.level?.toLowerCase();

  return {
    full_name: cv.fullName || undefined,
    email: cv.email || undefined,
    phone: cv.phone || undefined,
    location: cv.location || undefined,
    summary: cv.summary || undefined,
    position: cv.position,
    frontend_fields: frontendFields,
    experience: (cv.experience ?? []).map((e) => {
      const range = dateRange(e.startDate, e.endDate, e.isCurrent);
      return {
        company_name: e.company || undefined,
        list_values: e.listValues,
        job_title: e.role || undefined,
        location: e.location || undefined,
        start_date: range.start_date,
        end_date: range.end_date,
        is_current: range.current,
        description: e.description || undefined,
        display_start_date: range.display_start_date,
        display_end_date: range.display_end_date,
        highlights: e.highlights?.filter(Boolean),
      };
    }),
    education: (cv.education ?? []).map((e) => {
      const range = dateRange(e.startDate, e.endDate);
      return {
        school_name: e.school || undefined,
        list_values: e.listValues,
        degree: e.degree || undefined,
        major: e.field || undefined,
        gpa: e.gpa || undefined,
        description: e.description || undefined,
        start_date: range.start_date,
        end_date: range.end_date,
        display_start_date: range.display_start_date,
        display_end_date: range.display_end_date,
        highlights: e.highlights?.filter(Boolean),
      };
    }),
    projects: (cv.projects ?? []).map((p) => ({
      list_values: p.listValues,
      project_name: p.name || undefined,
      role: p.role || undefined,
      description: p.description || undefined,
      technologies: p.techStack?.filter(Boolean),
      project_url: p.link || undefined,
    })),
    certifications: (cv.certifications ?? []).map((c) => ({
      list_values: c.listValues,
      name: c.name,
      issuer: c.issuer || undefined,
      issue_date: toIsoDate(c.date),
      display_date: c.date || undefined,
      credential_url: c.link || undefined,
    })),
    skills: consolidatedNames(cv.skills ?? []).map((name) => ({
      name, proficiency_level: levelOf(name), list_values: cv.skillListValues?.[name],
    })),
  };
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Thân request POST/PATCH /resumes từ `Resume` của FE. */
export const toResumeWrite = (cv: Partial<Resume>): ApiRow => ({
  title: cv.name || cv.position || 'CV mới',
  language: toLanguageCode(cv.language),
  structured_data: toStructuredData(cv),
  ...(cv.templateId && UUID.test(cv.templateId) ? { template_id: cv.templateId } : {}),
});

// ---- Hồ sơ nghề nghiệp ----

/** Trường chỉ FE dùng, lưu trong `preferences.frontend` để đọc lại nguyên vẹn. */
export interface ProfileFrontendFields {
  name?: string;
  headline?: string;
  phone?: string;
  bio?: string;
  website?: string;
  linkedin?: string;
  github?: string;
  avatar?: string;
  dob?: string;
  address?: string;
  contactEmail?: string;
  experienceLevel?: string;
  careerField?: string;
  preferredLocations?: string[];
  availability?: string;
  skills?: string[];
  detailedSkills?: SkillItem[];
  softSkills?: string[];
}

/** The levels saved with the profile's skills in BE (proficiency_level), for profiles without FE detailedSkills. */
function profileSkillLevels(value: unknown): SkillItem[] | undefined {
  const levels: Record<string, SkillItem['level']> = {
    BEGINNER: 'Beginner', INTERMEDIATE: 'Intermediate', ADVANCED: 'Advanced', EXPERT: 'Expert',
  };
  const items = rows(value).flatMap((skill): SkillItem[] => {
    const name = str(skill.name);
    const level = levels[str(skill.proficiency_level).toUpperCase()];
    return name && level ? [{ name, level, ...(skill.assessed === true ? { source: 'assessment' as const } : {}) }] : [];
  });
  return items.length ? items : undefined;
}

export function toCandidateProfile(row: ApiRow, user?: { name?: string; email?: string } | null): CandidateProfile {
  const preferences = obj(row.preferences_json);
  const fe = obj(preferences.frontend) as ProfileFrontendFields;
  const beSkills = rows(row.skills).map((s) => str(s.name)).filter(Boolean);
  const skills = consolidatedNames([...(fe.skills ?? []), ...beSkills]);
  const storedLevels = profileSkillLevels(row.skills) ?? [];
  const assessed = storedLevels.filter((item) => item.source === 'assessment');
  const preferredLevels = fe.detailedSkills?.length
    ? fe.detailedSkills.filter((item) => typeof item?.name === 'string').map((item) => ({ ...item, source: undefined }))
    : storedLevels;
  const detailedSkills = [...preferredLevels.filter((item) => !assessed.some((skill) => sameSkill(skill.name, item.name))), ...assessed];
  const headline =
    fe.headline || [str(row.current_job_title), str(row.current_company)].filter(Boolean).join(' · ');
  const years = row.years_experience == null ? '' : `${num(row.years_experience)} năm kinh nghiệm`;

  const expectedSalaryAmount = row.expected_salary == null ? undefined : num(row.expected_salary);
  const salaryCurrency = str(row.salary_currency) || 'VND';

  const personal = obj(row.personal_profile);
  const profile: CandidateProfile = {
    name: str(personal.full_name ?? user?.name ?? fe.name),
    dateOfBirth: optStr(personal.date_of_birth),
    headline,
    location: str(row.preferred_location),
    email: optStr(personal.email ?? user?.email),
    phone: row.personal_profile ? optStr(personal.phone) : fe.phone,
    bio: fe.bio || optStr(row.profile_summary),
    website: fe.website,
    linkedin: fe.linkedin,
    github: fe.github,
    avatar: fe.avatar,
    // Ngày sinh và email liên hệ nằm ở hồ sơ cá nhân (users) từ BE V53; preferences chỉ còn là dự phòng cho dữ liệu cũ.
    dob: optStr(personal.date_of_birth) ?? fe.dob,
    address: fe.address,
    contactEmail: optStr(personal.contact_email) ?? fe.contactEmail,
    targetPosition: str(row.target_job_title),
    experienceLevel: fe.experienceLevel || years,
    employmentType: optStr(row.employment_type),
    expectedSalary: expectedSalaryAmount
      ? `${expectedSalaryAmount.toLocaleString()} ${salaryCurrency}`
      : undefined,
    expectedSalaryAmount,
    salaryCurrency,
    careerField: fe.careerField,
    preferredLocations: fe.preferredLocations,
    availability: fe.availability,
    careerGoal: optStr(row.career_goal),
    skills,
    detailedSkills: detailedSkills.length ? consolidatedLevels(detailedSkills) : undefined,
    softSkills: fe.softSkills,
    completion: 0,
  };
  const checks = [
    profile.name,
    profile.headline,
    profile.location,
    profile.targetPosition,
    profile.experienceLevel,
    profile.expectedSalaryAmount,
    profile.careerGoal,
    profile.bio,
    profile.skills.length > 0,
    profile.phone,
  ];
  profile.completion = Math.round((checks.filter(Boolean).length / checks.length) * 100);
  return profile;
}
