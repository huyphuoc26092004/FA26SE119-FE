import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { careerReportKey, getCareerReport } from '../../services/careerReportService';
import { normalizeConsultationAdvice } from '../../services/consultationReportService';
import ConsultationAdviceBuilder from './ConsultationAdviceBuilder';
import CareerReportView from './CareerReportView';
import { useTranslation } from '../../i18n';

export default function PublishedConsultationAdvice({ consultationId, candidateName = '', candidateRole = '', bare = false }: {
  consultationId: string; candidateName?: string; candidateRole?: string; bare?: boolean;
}) {
  const [toggled, setOpen] = useState(false);
  const open = bare || toggled;
  const { isVietnamese: vi } = useTranslation();
  const report = useQuery({
    queryKey: careerReportKey(consultationId, 'candidate'),
    queryFn: () => getCareerReport(consultationId),
    enabled: open,
    staleTime: 0,
    gcTime: 0,
  });
  const published = !report.isFetching && report.isSuccess && report.data.status === 'PUBLISHED' ? report.data : undefined;
  const legacy = published?.legacyAdvice ? normalizeConsultationAdvice(published.legacyAdvice) : undefined;
  const body = open && <div className={bare ? 'space-y-5' : 'mt-5 space-y-5'}>
    {report.isFetching && <p role="status" className="text-sm text-slate-500">{vi ? 'Đang tải báo cáo tư vấn…' : 'Loading report…'}</p>}
    {report.error && <p role="alert" className="text-sm text-danger">{report.error.message}</p>}
    {!report.isFetching && report.isSuccess && !published && <p className="text-sm text-slate-500">
      {vi ? 'Chưa có báo cáo tư vấn được công bố.' : 'No career consultation report has been published.'}
    </p>}
    {published && <CareerReportView report={published} />}
    {legacy && <div className="space-y-4">
      {legacy.applicationAdvice?.summary && <section className="space-y-2">
        <h3 className="font-medium">Lời khuyên ứng tuyển</h3>
        <p className="whitespace-pre-wrap text-sm">{legacy.applicationAdvice.summary}</p>
        {[...legacy.applicationAdvice.coverLetterTips, ...legacy.applicationAdvice.emailTips, ...legacy.applicationAdvice.applicationChecklist]
          .map((item, index) => <p key={index} className="whitespace-pre-wrap text-sm">{item}</p>)}
      </section>}
      <ConsultationAdviceBuilder key={published?.version} initialAdvice={legacy} candidateName={candidateName} candidateRole={candidateRole} readOnly />
    </div>}
  </div>;
  if (bare) return body || null;
  return <details className="mt-5 rounded-xl border border-border p-4" onToggle={(event) => setOpen(event.currentTarget.open)}>
    <summary className="cursor-pointer text-sm font-medium text-brand">{vi ? 'Xem báo cáo tư vấn nghề nghiệp' : 'View career consultation report'}</summary>
    {body}
  </details>;
}
