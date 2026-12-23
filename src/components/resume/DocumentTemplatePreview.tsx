import { Suspense, useState } from 'react';
import { isAxiosError } from 'axios';
import { useQuery } from '@tanstack/react-query';
import { isPowerPoint, previewPowerPoint } from '../../services/resumeWordService';
import { useTranslation } from '../../i18n';
import { lazyDocument } from './lazyDocument';

const WordDocumentPreview = lazyDocument(() => import('./WordDocumentPreview'));

interface Props {
  /** Cache key for the document, e.g. ['admin', templateId]. */
  queryKey: readonly unknown[];
  loadDocument: () => Promise<Blob>;
  title: string;
  enabled?: boolean;
  height?: string | number;
}

/**
 * Shows a Word (DOCX) or PowerPoint (PPTX) template as it really looks, instead of the
 * fallback HTML stored with document templates.
 */
export function DocumentTemplatePreview({ queryKey, loadDocument, title, enabled = true, height = '100%' }: Props) {
  const { isVietnamese: vi } = useTranslation();
  const file = useQuery({ queryKey: ['template-document', ...queryKey], queryFn: loadDocument, enabled, staleTime: 5 * 60_000, retry: false });
  const [failedDocument, setFailedDocument] = useState<Blob>();
  const slide = useQuery({
    queryKey: ['template-document-slide', ...queryKey, file.dataUpdatedAt],
    queryFn: () => previewPowerPoint(file.data!, 0),
    enabled: Boolean(file.data && isPowerPoint(file.data)),
    staleTime: 5 * 60_000,
    retry: false,
  });
  const denied = isAxiosError(file.error) && [401, 403].includes(file.error.response?.status ?? 0);
  const status = (failed: boolean) => (
    <div role={failed ? 'alert' : 'status'} className="grid h-full place-items-center p-4 text-sm text-slate-600">
      {denied ? (vi ? 'Cần quyền truy cập để xem mẫu' : 'Access required to preview')
        : failed ? (vi ? 'Không thể xem trước mẫu' : 'Preview unavailable')
          : (vi ? 'Đang tải mẫu…' : 'Loading preview…')}
    </div>
  );
  if (file.isError || slide.isError || (file.data && file.data === failedDocument)) return status(true);
  if (!file.data) return status(false);
  if (isPowerPoint(file.data)) {
    return slide.data ? <img src={slide.data.image} alt={title} className="block w-full bg-white" /> : status(false);
  }
  return (
    <Suspense fallback={status(false)}>
      <WordDocumentPreview key={file.dataUpdatedAt} word={file.data} title={title} height={height}
        onError={() => setFailedDocument(file.data)} />
    </Suspense>
  );
}
