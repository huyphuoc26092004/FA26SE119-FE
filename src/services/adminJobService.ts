/** Quản lý tin việc làm của admin: nhập tay, đổi trạng thái, lập chỉ mục, chính sách lương khi đối sánh. */
import { apiClient } from './apiClient';
import { type ApiRow, num, rows, str } from './candidateMappers';
import { formatDateTime } from './supportService';

export type SkillProficiencyStatus = 'PENDING' | 'PROCESSING' | 'COMPLETED' | 'RETRY' | 'FAILED';

export interface SkillProficiencyMonitor {
  counts: { status: SkillProficiencyStatus; total: number }[];
  jobs: {
    id: string;
    job_title: string;
    company_name: string | null;
    status: SkillProficiencyStatus;
    attempts: number;
    updated_at: string | null;
    retry_at: string | null;
    error_code: string | null;
    model_name: string | null;
    progress: {
      phase: 'ANALYZING' | 'WAITING';
      completed_skill_count: number;
      total_skill_count: number;
      batch_index: number;
      batch_count: number;
      model_name: string;
      provider: string;
      current_skills: string[];
    } | null;
    rubric_version: string | null;
    skill_count: number;
    omitted_count: number;
  }[];
}

export async function getSkillProficiencyMonitor(staff: boolean, status: SkillProficiencyStatus, limit: number, offset: number) {
  const prefix = staff ? '/staff/jobs' : '/admin/jobs';
  const { data } = await apiClient.get<SkillProficiencyMonitor>(prefix + '/skill-proficiency', {
    params: { status, limit, offset },
  });
  return data;
}

/** Trạng thái tin BE nhận (JobService: PENDING, ACTIVE, REJECTED, EXPIRED, REMOVED, INVALID). */
export async function retrySkillProficiency(staff: boolean, jobId?: string) {
  const prefix = staff ? '/staff/jobs' : '/admin/jobs';
  const action = jobId ? `/${encodeURIComponent(jobId)}/retry` : '/retry-failed';
  const { data } = await apiClient.post<{ queued: number }>(prefix + '/skill-proficiency' + action);
  return data;
}

export type AdminJobStatus = 'PENDING' | 'ACTIVE' | 'REJECTED' | 'EXPIRED' | 'REMOVED' | 'INVALID';

export interface ManagedJob {
  id: string;
  title: string;
  company: string;
  location: string;
  status: AdminJobStatus;
  sourceSite: string;
  ingestionMethod: string;
  createdBy: string;
  collectedAt: string;
}

const toManagedJob = (row: ApiRow): ManagedJob => ({
  id: str(row.id),
  title: str(row.job_title ?? row.title),
  company: str(row.company_name),
  location: str(row.location),
  status: (str(row.status).toUpperCase() || 'ACTIVE') as AdminJobStatus,
  sourceSite: str(row.source_site ?? row.original_source_site),
  ingestionMethod: str(row.ingestion_method),
  createdBy: str(row.created_by_full_name ?? row.created_by_email),
  collectedAt: row.collected_at ? formatDateTime(str(row.collected_at)) : '',
});

/** GET /admin/jobs (ADMIN, MANAGER, STAFF): mọi trạng thái, lọc theo từ khoá và trạng thái. */
export async function getManagedJobs(q: string, status: AdminJobStatus | '', limit = 50, offset = 0): Promise<ManagedJob[]> {
  const { data } = await apiClient.get<unknown>('/admin/jobs', { params: { q, status: status || undefined, limit, offset } });
  return rows(data).map(toManagedJob);
}

export interface ImportJobInput {
  sourceSite: string;
  sourceUrl: string;
  jobTitle: string;
  companyName?: string;
  location?: string;
  salaryText?: string;
  roleCategory: string;
  content: string;
  skills: { name: string; required: boolean }[];
  employmentType?: string;
  requirements?: string;
  responsibilities?: string;
  benefits?: string;
  validThrough?: string;
}

export interface JobIndexingRun {
  id: string;
  status: string;
  attempts: number;
  error: string;
  createdAt: string;
  finishedAt: string;
}

export interface SalaryPolicy {
  tolerancePercent: number;
  minimumRatio: number;
  version: number;
  policyVersion: string;
  updatedAt: string;
}

const blank = (v?: string) => (v && v.trim() ? v.trim() : null);

/** POST /admin/jobs, trả về dòng việc làm vừa tạo (hoặc phiên bản mới nếu trùng URL). */
export async function importJob(input: ImportJobInput): Promise<ApiRow> {
  const { data } = await apiClient.post<ApiRow>('/admin/jobs', {
    ...input,
    companyName: blank(input.companyName),
    location: blank(input.location),
    salaryText: blank(input.salaryText),
    employmentType: blank(input.employmentType),
    requirements: blank(input.requirements),
    responsibilities: blank(input.responsibilities),
    benefits: blank(input.benefits),
    validThrough: input.validThrough || null,
    skills: input.skills.filter((s) => s.name.trim()).map((s) => ({ name: s.name.trim(), required: s.required })),
  });
  return data;
}

export async function updateJobStatus(id: string, status: AdminJobStatus): Promise<ApiRow> {
  const { data } = await apiClient.patch<ApiRow>(`/admin/jobs/${id}/status`, { status });
  return data;
}

export async function indexJob(id: string): Promise<ApiRow> {
  const { data } = await apiClient.post<ApiRow>(`/admin/jobs/${id}/index`);
  return data;
}

export async function getJobIndexing(id: string): Promise<JobIndexingRun[]> {
  const { data } = await apiClient.get<ApiRow>(`/admin/jobs/${id}/index`);
  return rows(data.indexing_jobs).map((r) => ({
    id: str(r.id),
    status: str(r.status),
    attempts: num(r.attempts ?? r.attempt_count),
    error: str(r.error_message ?? r.last_error),
    createdAt: formatDateTime(r.created_at),
    finishedAt: formatDateTime(r.completed_at ?? r.finished_at),
  }));
}

const toPolicy = (row: ApiRow): SalaryPolicy => ({
  tolerancePercent: num(row.tolerancePercent),
  minimumRatio: num(row.minimumRatio),
  version: num(row.version),
  policyVersion: str(row.policyVersion),
  updatedAt: formatDateTime(row.updatedAt),
});

export async function getSalaryPolicy(): Promise<SalaryPolicy> {
  const { data } = await apiClient.get<ApiRow>('/admin/matching/salary-policy');
  return toPolicy(data);
}

export async function updateSalaryPolicy(tolerancePercent: number): Promise<SalaryPolicy> {
  const { data } = await apiClient.put<ApiRow>('/admin/matching/salary-policy', { tolerancePercent });
  return toPolicy(data);
}

const skillMonitorPath = (staff: boolean) => `/${staff ? 'staff' : 'admin'}/jobs/skill-proficiency`;
const skillCatalogPath = skillMonitorPath(false) + '/catalog';

export interface SkillDiagnostic {
  code: string;
  skillId: string | null;
  skillName: string | null;
  evidence: string | null;
  detail: string | null;
}

export interface SkillRubricLevel {
  level: number;
  label: string;
  description: string;
  indicators: string[];
}

export async function getSkillDiagnostics(staff: boolean, jobId: string) {
  const { data } = await apiClient.get<{
    issues: SkillDiagnostic[];
    jd: string;
    verified: boolean;
    stale: boolean;
    extractionStatus: string;
  }>(`${skillMonitorPath(staff)}/${encodeURIComponent(jobId)}/diagnostics`);
  return data;
}

export async function reanalyzeSkillProficiency(jobId: string) {
  const { data } = await apiClient.post<{ queued: number }>(
    `${skillMonitorPath(false)}/${encodeURIComponent(jobId)}/reanalyze`,
  );
  return data;
}

export async function searchAdminSkills(search: string) {
  const { data } = await apiClient.get<{ skills: { id: string; name: string; hasRubric: boolean }[] }>(
    skillCatalogPath, { params: { search } },
  );
  return data.skills;
}

export async function getAdminSkill(id: string) {
  const { data } = await apiClient.get<{
    skill: { id: string; name: string; type: string; domain: string; aliases: string[] } | null;
    rubric: { levels: SkillRubricLevel[] } | null;
    template: SkillRubricLevel[];
    skillVersion: string;
    rubricVersion: string;
  }>(`${skillCatalogPath}/${encodeURIComponent(id)}`);
  return data;
}

export async function saveAdminSkill(kind: 'skills' | 'rubrics', id: string, input: Record<string, unknown>) {
  await apiClient.put(`${skillCatalogPath}/${kind}/${encodeURIComponent(id)}`, input);
}
