import { Suspense, useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import type { Resume } from '../../../types/domain';
import { previewResumeTemplate, usesServerTemplatePreview, type CvTemplate } from '../../../services/candidateService';
import { toLanguageCode } from '../../../services/candidateMappers';
import { openResumeWord } from '../../../services/resumeWordService';
import { authErrorMessage } from '../../../services/authService';
import { renderTemplateWithResume } from '../../../utils/resumeTemplateRender';
import { ResumePaper } from '../../../components/resume/ResumePaper';
import { lazyDocument } from '../../../components/resume/lazyDocument';
import { Loading } from '../../../components/ui';

const WordDocumentPreview = lazyDocument(() => import('../../../components/resume/WordDocumentPreview'));

interface Props {
  cv: Resume;
  template: CvTemplate;
  title: string;
  loadError: string;
}

/**
 * Shows the CV in the template the candidate chose in the editor: the saved Word file for a Word CV,
 * otherwise the template filled with the CV data (no placeholder hints, like the final document).
 */
export function SavedTemplatePreview({ cv, template, title, loadError }: Props) {
  const lang = toLanguageCode(cv.language);
  const word = Boolean(cv.hasWordDocument);
  const server = !word && usesServerTemplatePreview(template);

  const wordFile = useQuery({
    queryKey: ['resume-word-preview', cv.id, cv.updatedAt],
    queryFn: () => openResumeWord(cv.id),
    enabled: word,
    retry: false,
  });
  const serverHtml = useQuery({
    queryKey: ['resume-saved-template-preview', cv.id, template.id, lang, cv.updatedAt],
    queryFn: () => previewResumeTemplate(template.id, cv, lang),
    enabled: server,
    retry: false,
  });
  const localHtml = useMemo(
    () => (!word && !server ? renderTemplateWithResume(template.htmlContent, cv, { lang, placeholders: false }) : ''),
    [word, server, template.htmlContent, cv, lang],
  );

  const failed = word ? wordFile.isError : server ? serverHtml.isError : false;
  if (failed) {
    return (
      <p role="alert" className="rounded-2xl border border-slate-200 bg-white p-5 text-sm text-slate-700">
        {authErrorMessage(word ? wordFile.error : serverHtml.error, loadError)}
      </p>
    );
  }
  if (word) {
    return wordFile.data ? (
      <div className="mx-auto max-w-[794px] border border-slate-200 bg-white">
        <Suspense fallback={<Loading />}>
          <WordDocumentPreview word={wordFile.data} title={title} height="1123px" />
        </Suspense>
      </div>
    ) : <Loading />;
  }
  const html = server ? serverHtml.data?.html ?? '' : localHtml;
  return html ? (
    <div className="mx-auto max-w-[794px] border border-slate-200 bg-slate-100 p-3">
      <ResumePaper html={html} title={title} showPageBreaks />
    </div>
  ) : <Loading />;
}
