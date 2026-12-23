import type { Resume } from '../types/domain';
import { apiClient } from './apiClient';
import { toResume, toStructuredData } from './candidateMappers';

export type PdfEditFormat = 'docx' | 'pptx';
export type PowerPointText = string[][][];
export type PowerPointTextRow = { slide: number; paragraph: number; text: string };
export type PowerPointBindingSuggestion = { slide: number; paragraph: number; fragment: string; field: string };
export type PowerPointFrameBounds = { x: number; y: number; width: number; height: number };
export type PowerPointField = PowerPointFrameBounds & { slide: number; field: string };
export type PowerPointFrameChange = PowerPointField & { shapeId: number };
export type PowerPointInsertion = { slide: number; paragraph: number } & (
  { field: string; mode: 'inline' | 'below' }
  | { sourceParagraph: number; mode: 'merge' }
);
export type DocumentTemplateFields = { format: PdfEditFormat; fields: string[]; slideCount: number };
export type PowerPointSlide = {
  image: string;
  width: number;
  height: number;
  regions: { paragraph: number; x: number; y: number; width: number; height: number }[];
  frames: (PowerPointFrameBounds & { shapeId: number; paragraph: number; field: string })[];
};

const POWERPOINT_MIME = 'application/vnd.openxmlformats-officedocument.presentationml.presentation';

export const isPowerPoint = (file: Blob) => file.type === POWERPOINT_MIME;
export const editableExtension = (file: Blob) => isPowerPoint(file) ? 'pptx' : 'docx';

function wordFile(file: Blob, name: string): FormData {
  const form = new FormData();
  form.append('file', file, name);
  return form;
}

export async function prepareWordTemplate(file: File, format?: PdfEditFormat): Promise<Blob> {
  const { data } = await apiClient.post<Blob>('/admin/resume-templates/word-source', wordFile(file, file.name), {
    headers: { 'Content-Type': 'multipart/form-data' }, params: { format }, responseType: 'blob', timeout: 120_000,
  });
  return data;
}

export async function getWordTemplate(id: string): Promise<Blob> {
  return (await apiClient.get<Blob>(`/admin/resume-templates/${encodeURIComponent(id)}/word-source`, {
    responseType: 'blob',
  })).data;
}

export async function getDocumentTemplateSample(id: string, language: 'vi' | 'en', audience: 'admin' | 'candidate'): Promise<Blob> {
  const root = audience === 'admin' ? '/admin/resume-templates' : '/resumes/templates';
  return (await apiClient.get<Blob>(`${root}/${encodeURIComponent(id)}/document-sample`, {
    params: { language }, responseType: 'blob', timeout: 120_000,
  })).data;
}

export async function getDocumentTemplateFields(id: string): Promise<DocumentTemplateFields> {
  return (await apiClient.get<DocumentTemplateFields>(`/resumes/templates/${encodeURIComponent(id)}/document-fields`)).data;
}

export async function suggestPowerPointBindings(rows: PowerPointTextRow[], format: PdfEditFormat = 'pptx'): Promise<PowerPointBindingSuggestion[]> {
  const { data } = await apiClient.post<PowerPointBindingSuggestion[]>(
    `/admin/resume-templates/${format === 'docx' ? 'docx' : 'pptx'}-field-suggestions`, rows, { timeout: 120_000 },
  );
  return data;
}

export async function previewResumeWord(id: string, cv: Partial<Resume>, language: 'vi' | 'en'): Promise<Blob> {
  return (await apiClient.post<Blob>(`/resumes/templates/${encodeURIComponent(id)}/word-preview`, {
    language, structuredData: toStructuredData(cv),
  }, { responseType: 'blob' })).data;
}

export async function openResumeWord(id: string, format?: PdfEditFormat): Promise<Blob> {
  return (await apiClient.get<Blob>(`/resumes/${encodeURIComponent(id)}/word`, { responseType: 'blob', params: { format } })).data;
}

export async function readResumeWordFields(id: string): Promise<Resume> {
  const { data } = await apiClient.get(`/resumes/${encodeURIComponent(id)}/word-review`);
  return toResume(data);
}

export async function saveResumeWord(id: string, word: Blob): Promise<void> {
  await apiClient.put(`/resumes/${encodeURIComponent(id)}/word`, wordFile(word, `cv.${editableExtension(word)}`), {
    headers: { 'Content-Type': 'multipart/form-data' }, timeout: 120_000,
  });
}

export async function inspectPowerPoint(file: Blob): Promise<PowerPointText> {
  const { data } = await apiClient.post<PowerPointText>('/resumes/powerpoint/inspect', wordFile(file, 'cv.pptx'), {
    headers: { 'Content-Type': 'multipart/form-data' }, timeout: 120_000,
  });
  return data;
}

export async function previewPowerPoint(file: Blob, slide: number, frameEditor = false): Promise<PowerPointSlide> {
  const { data } = await apiClient.post<PowerPointSlide>('/resumes/powerpoint/preview', wordFile(file, 'cv.pptx'), {
    headers: { 'Content-Type': 'multipart/form-data' }, params: { slide, frameEditor }, timeout: 120_000,
  });
  return data;
}

export async function editPowerPoint(file: Blob, text: PowerPointText, additions: PowerPointField[], moves: PowerPointFrameChange[], insertion?: PowerPointInsertion): Promise<Blob> {
  const form = wordFile(file, 'cv.pptx');
  form.append('edits', new Blob([JSON.stringify({ text, additions, moves, insertion })], { type: 'application/json' }), 'edits.json');
  const { data } = await apiClient.post<Blob>('/resumes/powerpoint/edit', form, {
    headers: { 'Content-Type': 'multipart/form-data' }, responseType: 'blob', timeout: 120_000,
  });
  return data;
}

export function downloadWord(word: Blob, name: string) {
  const url = URL.createObjectURL(word);
  const link = document.createElement('a');
  link.href = url;
  link.download = (name.trim().replace(/\.(docx|pptx|pdf)$/i, '') || 'CV') + '.' + editableExtension(word);
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

