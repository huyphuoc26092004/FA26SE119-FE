export type UserRole = 'CANDIDATE' | 'CAREER_CONSULTANT' | 'ADMIN' | 'MANAGER' | 'STAFF';
export interface User {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  isVerified?: boolean;
  avatar?: string;
  createdAt?: string;
}
export interface SkillItem {
  name: string;
  source?: 'assessment';
  level?: 'Beginner' | 'Intermediate' | 'Advanced' | 'Expert';
  category?: 'technical' | 'soft' | 'tool';
}

export interface CandidateProfile {
  dateOfBirth?: string;
  name: string;
  headline: string;
  location: string;
  email?: string;
  phone?: string;
  bio?: string;
  website?: string;
  linkedin?: string;
  github?: string;
  avatar?: string;
  /** Ngày sinh (yyyy-mm-dd), dùng chung cho mọi CV. */
  dob?: string;
  /** Địa chỉ liên hệ ghi trên CV (khác nơi muốn làm việc `location`). */
  address?: string;
  /** Email liên hệ ghi trên CV; trống thì dùng email tài khoản. */
  contactEmail?: string;
  targetPosition: string;
  experienceLevel: string;
  employmentType?: string;
  expectedSalary?: string;
  expectedSalaryAmount?: number;
  salaryCurrency?: string;
  careerField?: string;
  preferredLocations?: string[];
  availability?: string;
  careerGoal?: string;
  skills: string[];
  detailedSkills?: SkillItem[];
  softSkills?: string[];
  completion: number;
}
export interface ListItemFields {
  listValues?: Record<string, string>;
}

export interface WorkExperience extends ListItemFields {
  id: string;
  role: string;
  company: string;
  location?: string;
  startDate: string;
  endDate: string;
  isCurrent?: boolean;
  description: string;
  highlights?: string[];
}

export interface EducationItem extends ListItemFields {
  id: string;
  school: string;
  degree: string;
  field: string;
  startDate: string;
  endDate: string;
  gpa?: string;
  description?: string;
  highlights?: string[];
}

export interface ProjectItem extends ListItemFields {
  id: string;
  name: string;
  role?: string;
  techStack?: string[];
  link?: string;
  description: string;
}

export interface CertificationItem extends ListItemFields {
  id: string;
  name: string;
  issuer: string;
  date: string;
  link?: string;
}

export interface LanguageItem extends ListItemFields {
  id: string;
  name: string;
  level: string;
}

export interface AwardItem {
  id: string;
  title: string;
  issuer: string;
  year: string;
  description?: string;
}

export interface ReferenceItem {
  id: string;
  fullName: string;
  company: string;
  position: string;
  email?: string;
  phone?: string;
}

export interface ActivityItem {
  id: string;
  role: string;
  organization: string;
  startDate?: string;
  endDate?: string;
  description?: string;
  highlights?: string[];
}

export interface AtsBreakdown {
  formatting: number;
  keywords: number;
  impactMetrics: number;
  structure: number;
  strengths: string[];
  improvements: string[];
  matchedKeywords: string[];
  missingKeywords: string[];
}

export interface ExtractedMeta {
  fileName?: string;
  fileSize?: string;
  extractedAt?: string;
  confidenceScore?: number;
  extractionWarnings?: string[];
  rawTextSnippet?: string;
}

export interface Resume {
  id: string;
  name: string;
  position: string;
  language: string;
  updatedAt: string;
  atsScore: number;
  atsScoreAvailable?: boolean;
  status: 'Draft' | 'Processing' | 'Ready' | 'Needs Review';
  source?: string;
  hasWordDocument?: boolean;
  originalDocumentFormat?: string;
  powerPointFields?: Record<string, Record<string, string>>;
  powerPointFormTemplateId?: string;
  isDefault?: boolean;
  /** Mẫu CV (resume_templates.id) dùng để hiển thị. */
  templateId?: string;
  fullName?: string;
  email?: string;
  phone?: string;
  location?: string;
  website?: string;
  linkedin?: string;
  github?: string;
  summary?: string;
  experience?: WorkExperience[];
  education?: EducationItem[];
  skills?: string[];
  skillListValues?: Record<string, Record<string, string>>;
  detailedSkills?: SkillItem[];
  softSkills?: string[];
  projects?: ProjectItem[];
  certifications?: CertificationItem[];
  languages?: LanguageItem[];
  awards?: AwardItem[];
  interests?: string[];
  references?: ReferenceItem[];
  activities?: ActivityItem[];
  dob?: string;
  avatarUrl?: string;
  atsBreakdown?: AtsBreakdown;
  extractedMeta?: ExtractedMeta;
}

export interface SuggestionItem {
  id: string;
  category: 'content' | 'structure' | 'keywords' | 'impact';
  priority: 'high' | 'medium' | 'low';
  title: string;
  description: string;
  section: string;
  originalText?: string;
  suggestedText?: string;
  impactGain?: string;
  applied?: boolean;
}

export interface SectionAnalysis {
  id: string;
  name: string;
  score: number;
  status: 'passed' | 'warning' | 'needs_work';
  summary: string;
  strengths: string[];
  issues: string[];
}

export interface TechnicalCheckItem {
  id: string;
  title: string;
  passed: boolean;
  category: string;
  detail: string;
}

export interface ResumeAnalysisResult {
  resumeId: string;
  resumeName: string;
  targetRole: string;
  overallScore: number;
  atsCompatibilityScore: number;
  contentQualityScore: number;
  structureScore: number;
  keywordScore: number;
  grade: 'A+' | 'A' | 'B' | 'C';
  passProbability: number;
  summaryEvaluation: string;
  sections: SectionAnalysis[];
  technicalChecklist: TechnicalCheckItem[];
  suggestions: SuggestionItem[];
  matchedKeywords: string[];
  missingKeywords: string[];
  analyzedAt: string;
}

export interface RequirementEvidenceItem {
  id: string;
  text: string;
  importance: string;
  status: 'MET' | 'PARTIAL' | 'NOT_MET' | 'MISSING_EVIDENCE' | 'UNVERIFIED';
  reason: string;
  skills: string[];
  evidence: { source: string; quote: string }[];
}

export interface RequirementEvidenceReport {
  version: string;
  scoreAvailable: boolean;
  complete: boolean;
  verificationDeferred?: boolean;
  requiredCount: number;
  preferredCount: number;
  unverifiedCount: number;
  preferredScore?: number;
  requirements: RequirementEvidenceItem[];
}

export interface SemanticMatchingDetail {
  evidenceReport?: RequirementEvidenceReport;
  /** ID dòng `job_match_results` ở backend, dùng để gửi phản hồi. */
  matchResultId?: string;
  method?: string;
  rankPosition?: number;
  semanticSimilarity?: number;
  aiRerankScore?: number;
  scoreAvailable?: boolean;
  scoreStatus?: string;
  skillCoverageScore?: number;
  requirementCoverageScore?: number;
  requirementCoverageAvailable?: boolean;
  extractionStatus?: string;
  unverifiedRequirements?: number;
  scoreKind?: string;
  recommendationBreakdown?: {
    skillWeight: number;
    positionWeight: number;
    prioritySkillWeight?: number;
    nonPrioritySkillWeight?: number;
    prioritySkills?: { matched: number; total: number };
    nonPrioritySkills?: { matched: number; total: number };
    matchedSkillCount: number;
    totalSkillCount: number;
    positionScore: number | null;
  };
  catalogVersion?: string;
  experienceStatus?: 'MATCHED' | 'INSUFFICIENT' | 'UNVERIFIED' | 'NOT_SPECIFIED';
  candidateYears?: number;
  requiredYears?: number;
  overallScore: number;
  skillsScore: number;
  experienceScore: number;
  salaryScore: number;
  domainScore: number;
  fitLevel: 'Exceptional Fit' | 'Strong Fit' | 'Moderate Fit' | 'Growth Opportunity';
  matchedSkills: string[];
  missingSkills: string[];
  reasons: string[];
  growthAreas: string[];
  recommendation: string;
}

export interface ExternalApplicationSource {
  sourceName: string; // e.g. "TopCV", "ITviec", "VietnamWorks", "LinkedIn", "Company Careers"
  sourceUrl: string;
  sourceBadgeColor?: string;
  applicationDeadline?: string;
  directApplyAvailable?: boolean;
}

export interface Job {
  id: string;
  /** Current server-side availability, retained for saved/applied job selectors. */
  status?: string;
  validThrough?: string;
  title: string;
  company: string;
  location: string;
  salary: string;
  salaryMin?: number;
  salaryMax?: number;
  type: string;
  experienceLevel?: 'Fresher' | 'Junior' | 'Middle' | 'Senior' | 'Lead';
  skills: string[];
  requiredSkills?: string[];
  match: number;
  posted: string;
  postedAt?: string;
  description: string;
  /** HTML gốc của tin (original_content), chỉ dùng để tách mục khi hiển thị. */
  contentHtml?: string;
  companyLogo?: string;
  department?: string;
  responsibilities?: string[];
  requirements?: string[];
  benefits?: string[];
  /** Kết quả bóc tách yêu cầu JD của BE (requirement_extraction): câu yêu cầu, kỹ năng và mức Bloom. */
  requirementExtraction?: unknown;
  skillProficiencyAnalysis?: {
    rubric_version: string;
    results: Array<{
      skill_id: string;
      skill_name: string;
      required_level: number | null;
      level_label: string | null;
      status: 'ASSESSED' | 'INSUFFICIENT_EVIDENCE' | 'NOT_ASSESSED';
      evidence: string;
      reason: string;
      confidence: number;
    }>;
  };
  externalSource?: ExternalApplicationSource;
  semanticMatch?: SemanticMatchingDetail;
}

export interface CvJobFitSkillAnalysis {
  name: string;
  category: 'required' | 'preferred';
  status: 'matched' | 'missing' | 'partial';
  cvMention?: string;
  importance: 'high' | 'medium' | 'low';
}

export interface CvJobFitGapItem {
  title: string;
  /** Có khi mục này là một kỹ năng JD yêu cầu mà CV còn thiếu. */
  skill?: string;
  description: string;
  impact: 'critical' | 'moderate' | 'minor';
  recommendation: string;
}

export interface CvJobFitResult {
  evidenceReport?: RequirementEvidenceReport;
  cvId: string;
  cvName: string;
  jobId: string;
  jobTitle: string;
  company: string;
  overallScore: number;
  skillsScore: number;
  experienceScore: number;
  educationScore: number;
  cultureScore: number;
  fitGrade: 'A+' | 'A' | 'B' | 'C';
  verdict: string;
  strengths: string[];
  gaps: CvJobFitGapItem[];
  skillsAnalysis: CvJobFitSkillAnalysis[];
  tailoringTips: string[];
  suggestedBulletPoints: {
    section: string;
    text: string;
  }[];
  analyzedAt: string;
  /** Điểm từng nhóm tiêu chí của rubric ATS (bỏ nhóm không áp dụng). */
  dimensions?: { code: string; label: string; score: number | null; weight?: number }[];
  /** Điểm ATS nên đạt trước khi nộp. */
  targetScore?: number;
}

export interface SalarySkillBooster {
  id: string;
  name: string;
  boostPercentage: number;
  monthlyBoostUSD: number;
  demandTag: 'Rất cao' | 'Cao' | 'Xu hướng';
}

export interface SalaryLevelData {
  level: 'Junior' | 'Middle' | 'Senior' | 'Lead';
  yearsExperience: string;
  baseMinUSD: number;
  baseMedianUSD: number;
  baseMaxUSD: number;
  p10USD: number;
  p25USD: number;
  p50USD: number;
  p75USD: number;
  p90USD: number;
}

export interface CareerSalaryTrack {
  id: string;
  name: string;
  code: string;
  icon: string;
  description: string;
  levels: Record<'Junior' | 'Middle' | 'Senior' | 'Lead', SalaryLevelData>;
  availableSkillBoosters: SalarySkillBooster[];
  marketDemandScore: number;
  annualGrowthRate: string;
  talentScarcity: 'Rất cao' | 'Cao' | 'Ổn định';
  relatedJobCount: number;
  negotiationChecklist: string[];
}

export interface SalaryCalculationResult {
  track: CareerSalaryTrack;
  level: 'Junior' | 'Middle' | 'Senior' | 'Lead';
  location: string;
  locationMultiplier: number;
  selectedSkillIds: string[];
  totalSkillBoostPercentage: number;
  minMonthlyUSD: number;
  medianMonthlyUSD: number;
  maxMonthlyUSD: number;
  minMonthlyVND: number;
  medianMonthlyVND: number;
  maxMonthlyVND: number;
  percentilesUSD: {
    p10: number;
    p25: number;
    p50: number;
    p75: number;
    p90: number;
  };
  percentilesVND: {
    p10: number;
    p25: number;
    p50: number;
    p75: number;
    p90: number;
  };
  skillBonuses: {
    skillName: string;
    boostPercentage: number;
    monthlyValueUSD: number;
    monthlyValueVND: number;
  }[];
}

export * from './assistant';
export * from './application';
export * from './subscription';
export * from './usage';
export * from './support';
export * from './feedback';
export * from './subscriptionManagement';
export * from './paymentManagement';


