import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { getConsultationAdviceReport } from '../../services/consultationReportService';
import ConsultationAdviceBuilder from './ConsultationAdviceBuilder';
import { useTranslation } from '../../i18n';

/** `bare`: chỉ hiện nội dung phiếu (đã mở sẵn), nút bật/tắt do trang cha đặt. */
export default function PublishedConsultationAdvice({ consultationId, candidateName = '', candidateRole = '', bare = false }: {
  consultationId: string; candidateName?: string; candidateRole?: string; bare?: boolean;
}) {
  const [toggled, setOpen] = useState(false);
  const open = bare || toggled;
  const { isVietnamese: vi } = useTranslation();
  const report = useQuery({ queryKey: ['candidate-consultation-report', consultationId], queryFn: () => getConsultationAdviceReport(consultationId), enabled: open, staleTime: 0 });
  const application = report.data?.advice.applicationAdvice;
  const body = open && <div className={bare ? 'space-y-5' : 'mt-5 space-y-5'}>
      {report.isPending && <p className="text-sm text-slate-500">{vi ? 'Đang tải phiếu tư vấn…' : 'Loading report…'}</p>}{report.error && <p role="alert" className="text-sm text-danger">{report.error.message}</p>}
      {report.data?.status !== 'PUBLISHED' && report.isSuccess && <p className="text-sm text-slate-500">{vi ? 'Tư vấn viên chưa gửi phiếu tư vấn.' : 'Your consultant has not published a report yet.'}</p>}
      {report.data?.status === 'PUBLISHED' && <>
        <p className="text-xs text-slate-500">{vi ? 'Cập nhật' : 'Updated'}: {new Date(report.data.updatedAt || report.data.publishedAt || '').toLocaleString(vi ? 'vi-VN' : 'en-GB')}</p>
        <section className="space-y-3"><h3 className="font-medium">{vi ? 'Lời khuyên ứng tuyển' : 'Application advice'}</h3><p className="whitespace-pre-wrap text-sm leading-6">{application?.summary}</p>{([['coverLetterTips', 'Thư ứng tuyển'], ['emailTips', 'Email ứng tuyển'], ['applicationChecklist', 'Việc cần làm']] as const).map(([key, title]) => application?.[key].length ? <div key={key}><h4 className="text-sm font-medium">{title}</h4><ul className="mt-2 list-disc space-y-1 pl-5 text-sm">{application[key].map((item, index) => <li key={index}>{item}</li>)}</ul></div> : null)}</section>
        <ConsultationAdviceBuilder key={report.data.version} initialAdvice={report.data.advice} candidateName={candidateName} candidateRole={candidateRole} readOnly />
      </>}
    </div>;
  if (bare) return body || null;
  return <details className="mt-5 rounded-xl border border-border p-4" onToggle={(event) => setOpen(event.currentTarget.open)}>
    <summary className="cursor-pointer text-sm font-medium text-brand">{vi ? 'Xem phiếu tư vấn của tư vấn viên' : 'View consultant advice report'}</summary>
    {body}
  </details>;
}
