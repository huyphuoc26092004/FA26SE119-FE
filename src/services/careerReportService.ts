import { apiClient } from './apiClient';
import { normalizeConsultationAdvice } from './consultationReportService';

export type ReportFields = Record<string, string | number | undefined>;
export interface ReportPosition {
  [key: string]: string | number | ReportFields | undefined;
  salary?: ReportFields;
}
export interface ReportJob {
  id: string;
  title?: string;
  company?: string;
  location?: string;
}
export interface CareerReportContent {
  overview?: ReportFields;
  positions?: ReportPosition[];
  skillGaps?: ReportFields[];
  application?: ReportFields;
  cv?: ReportFields;
  interview?: ReportFields;
  roadmap?: ReportFields[];
  jobs?: ReportJob[];
  conclusion?: ReportFields;
}

export type ReportAction = 'DRAFT' | 'PUBLISHED' | 'UNPUBLISHED';
export interface CareerReport {
  consultationId: string;
  status: 'EMPTY' | ReportAction;
  version: number;
  content?: CareerReportContent | null;
  legacyAdvice?: unknown;
  consultantName?: string;
  consultationAt?: string;
  publishedAt?: string;
  updatedAt?: string;
  hasUnpublishedChanges?: boolean;
  assessedSkills?: { name: string; level?: string | null }[];
}

const path = (id: string) => `/consultations/${encodeURIComponent(id)}/career-report`;
export const careerReportKey = (id: string, audience: 'consultant' | 'candidate') =>
  ['career-consultation-report', audience, id] as const;
export const getCareerReport = (id: string) =>
  apiClient.get<CareerReport>(path(id)).then(({ data }) => data);
export const saveCareerReport = (id: string, expectedVersion: number, status: ReportAction, content?: CareerReportContent) =>
  apiClient.put<CareerReport>(path(id), { expectedVersion, status, content }).then(({ data }) => data);

export function startCareerDraft(report: CareerReport): CareerReportContent {
  if (report.content) return report.content;
  if (!report.legacyAdvice) return {};
  const advice = normalizeConsultationAdvice(report.legacyAdvice);
  return {
    cv: {
      revisions: [advice.cvAdvice.summary, ...advice.cvAdvice.formattingTips, ...advice.cvAdvice.actionItems].filter(Boolean).join('\n'),
      skills: advice.cvAdvice.missingKeywordsToInject.join('\n'),
      experience: advice.cvAdvice.starImprovements.map(({ before, afterStar, note }) => [before, afterStar, note].filter(Boolean).join('\n')).join('\n\n'),
    },
    application: {
      strategy: [advice.applicationAdvice?.summary, ...advice.applicationAdvice?.coverLetterTips ?? [],
        ...advice.applicationAdvice?.emailTips ?? [], ...advice.applicationAdvice?.applicationChecklist ?? []].filter(Boolean).join('\n'),
      negotiation: [...advice.salaryAdvice?.negotiationTactics ?? [], ...advice.salaryAdvice?.compensationPackageTips ?? [],
        advice.salaryAdvice?.sampleScript].filter(Boolean).join('\n'),
    },
    interview: {
      knowledge: advice.interviewAdvice?.technicalTips.join('\n'),
      tips: [...advice.interviewAdvice?.behavioralTips ?? [], ...advice.interviewAdvice?.mockInterviewFeedback ?? [],
        ...advice.interviewAdvice?.reverseQuestions ?? [], ...advice.interviewAdvice?.pitfallsToAvoid ?? []].join('\n'),
    },
    conclusion: { direction: advice.careerAdvice.recommendedPositioning, nextSteps: [
      ...advice.careerAdvice.shortTermRoadmap, ...advice.careerAdvice.longTermRoadmap, ...advice.careerAdvice.strategicRecommendations,
    ].join('\n') },
  };
}
