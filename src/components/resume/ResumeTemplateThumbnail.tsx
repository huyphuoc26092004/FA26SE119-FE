import { useEffect, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from '../../i18n';
import { A4_HEIGHT_PX, A4_WIDTH_PX, needsServerTemplateRender } from '../../utils/resumeTemplateRender';
import { renderTemplateWithSampleData } from '../../utils/resumeTemplatePreview';
import type { TemplatePreview } from '../../types/resumeTemplate';
import { DocumentTemplatePreview } from './DocumentTemplatePreview';
import { getDocumentTemplateSample } from '../../services/resumeWordService';

interface Props {
  id: string;
  name: string;
  htmlContent: string;
  cssContent?: string | null;
  language: 'vi' | 'en';
  audience: 'admin' | 'candidate';
  loadSample: () => Promise<TemplatePreview>;
  /** Word/PowerPoint templates: load the real document instead of the fallback HTML. */
  hasWordDocument?: boolean;
  updatedAt?: string;
}

export function ResumeTemplateThumbnail({ id, name, htmlContent, cssContent, language, audience, loadSample, hasWordDocument, updatedAt }: Props) {
  const { isVietnamese } = useTranslation();
  const ref = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0.3);
  const [visible, setVisible] = useState(false);
  const documentTemplate = Boolean(hasWordDocument);
  const serverRendered = !documentTemplate && needsServerTemplateRender(htmlContent, cssContent);
  const lazyLoaded = serverRendered || documentTemplate;
  const preview = useQuery({
    queryKey: ['cv-template-sample', audience, id, htmlContent, cssContent, language],
    queryFn: loadSample,
    enabled: serverRendered && visible,
    staleTime: 5 * 60_000,
    retry: false,
  });

  useEffect(() => {
    const box = ref.current;
    if (!box) return;
    const update = () => setScale(box.clientWidth / A4_WIDTH_PX);
    update();
    const observer = new ResizeObserver(update);
    observer.observe(box);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!lazyLoaded || !ref.current) return;
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) {
        setVisible(true);
        observer.disconnect();
      }
    });
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, [lazyLoaded]);

  const html = serverRendered ? preview.data?.html : renderTemplateWithSampleData(htmlContent, language);
  if (documentTemplate) {
    return (
      <div ref={ref} className="pointer-events-none relative aspect-[210/297] w-full select-none overflow-hidden bg-white">
        {visible && <div aria-hidden="true" className="absolute left-0 top-0 origin-top-left bg-white"
          style={{ width: A4_WIDTH_PX, height: A4_HEIGHT_PX, transform: `scale(${scale})` }}>
          <DocumentTemplatePreview queryKey={['sample', audience, id, language, updatedAt]}
            loadDocument={() => getDocumentTemplateSample(id, language, audience)} title={name} />
        </div>}
      </div>
    );
  }
  return (
    <div ref={ref} className="pointer-events-none relative aspect-[4/5] w-full select-none overflow-hidden bg-white">
      {html ? <iframe
        title={name}
        srcDoc={html}
        tabIndex={-1}
        aria-hidden="true"
        sandbox=""
        className="absolute left-0 top-0 origin-top-left border-0 bg-white"
        style={{ width: A4_WIDTH_PX, height: A4_HEIGHT_PX, transform: `scale(${scale})` }}
      /> : visible && <div role="status" className="grid h-full place-items-center p-4 text-sm text-slate-600">
        {preview.isError
          ? (isVietnamese ? 'Không thể xem trước mẫu' : 'Preview unavailable')
          : (isVietnamese ? 'Đang tải mẫu…' : 'Loading preview…')}
      </div>}
    </div>
  );
}
