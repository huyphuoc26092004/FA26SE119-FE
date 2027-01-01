import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { dialogs, notifyFailure, toast } from '../../app/notifications';
import { careerReportKey, getCareerReport, saveCareerReport, startCareerDraft, type CareerReport, type ReportAction } from '../../services/careerReportService';
import { getConsultationCandidateResumes } from '../../services/consultationService';
import CareerReportForm from './CareerReportForm';
import CareerReportView from './CareerReportView';
import { publishError } from './careerReportFields';

const button = 'rounded-lg border border-border px-4 py-2 text-sm font-medium disabled:opacity-50';
const labels = { EMPTY: 'Chưa tạo', DRAFT: 'Bản nháp', PUBLISHED: 'Đã công bố', UNPUBLISHED: 'Đã thu hồi' };
const completion = { DRAFT: 'Đã lưu bản nháp.', PUBLISHED: 'Đã công bố báo cáo và gửi thông báo.', UNPUBLISHED: 'Đã thu hồi công bố.' };

function ReportDialog({ title, close, children }: { title: string; close: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => { ref.current?.showModal(); }, []);
  return <dialog ref={ref} onCancel={close} aria-labelledby={titleId}
    className="m-auto max-h-[90vh] w-[min(92vw,48rem)] overflow-auto rounded-xl border border-border bg-white p-5 backdrop:bg-slate-950/40">
    <div className="mb-4 flex items-center justify-between gap-3">
      <h3 id={titleId} className="text-lg font-semibold">{title}</h3>
      <button type="button" className={button} onClick={close}>Đóng</button>
    </div>
    {children}
  </dialog>;
}

interface WorkspaceProps {
  consultationId: string;
  writable: boolean;
  skills?: string[];
}

export default function CareerReportWorkspace(props: WorkspaceProps) {
  const query = useQuery({
    queryKey: careerReportKey(props.consultationId, 'consultant'),
    queryFn: () => getCareerReport(props.consultationId),
  });
  if (query.isPending) return <p role="status">Đang tải báo cáo tư vấn…</p>;
  if (!query.data) return <p role="alert" className="text-danger">{query.error?.message || 'Không thể tải báo cáo.'}</p>;
  return <Workspace {...props} initial={query.data} />;
}

function Workspace({ consultationId, writable, skills = [], initial }: WorkspaceProps & { initial: CareerReport }) {
  const client = useQueryClient();
  const [report, setReport] = useState(initial);
  const assessedSkills = report.assessedSkills ?? [];
  const suggestedSkills = [...new Set([...skills, ...assessedSkills.map(({ name }) => name)])];
  const [content, setContent] = useState(() => startCareerDraft(initial));
  const [preview, setPreview] = useState(false);
  const resumes = useQuery({
    queryKey: ['consultation-candidate-resumes', consultationId],
    queryFn: () => getConsultationCandidateResumes(consultationId),
    enabled: writable,
  });
  const save = useMutation({
    mutationFn: (action: ReportAction) =>
      saveCareerReport(consultationId, report.version, action, action === 'UNPUBLISHED' ? undefined : content),
    onSuccess: (saved, action) => {
      const next = { ...saved, assessedSkills: report.assessedSkills };
      setReport(next);
      if (action !== 'UNPUBLISHED') setContent(startCareerDraft(saved));
      client.setQueryData(careerReportKey(consultationId, 'consultant'), next);
      void client.invalidateQueries({ queryKey: careerReportKey(consultationId, 'candidate') });
      toast.success(completion[action]);
    },
    onError: (error) => notifyFailure(error, 'Không thể cập nhật báo cáo.'),
  });
  const ask = async (title: string, message: string, action: () => void, destructive = false) => {
    if (await dialogs.confirm({ title, message, confirmLabel: 'Xác nhận', tone: destructive ? 'danger' : 'info' })) action();
  };
  const publish = () => {
    const error = publishError(content);
    if (error) {
      toast.error(error);
      return;
    }
    void ask('Công bố báo cáo', 'Ứng viên sẽ xem được nội dung này và nhận thông báo.', () => save.mutate('PUBLISHED'));
  };

  return <section className="space-y-5 rounded-2xl border border-border bg-white p-4 sm:p-6">
    <div className="flex flex-wrap items-center gap-3">
      <h2 className="text-xl font-semibold">Báo cáo tư vấn nghề nghiệp</h2>
      <span className="rounded-full bg-brand/10 px-3 py-1 text-xs font-medium text-brand">{labels[report.status]}</span>
    </div>
    {report.updatedAt && <p className="text-sm text-slate-600">Cập nhật gần nhất {new Date(report.updatedAt).toLocaleString('vi-VN')}</p>}
    {report.hasUnpublishedChanges && <p className="text-sm text-slate-600">Có bản nháp đang chờ công bố.</p>}
    {!writable && <p className="text-sm text-slate-600">Có thể soạn báo cáo sau khi buổi tư vấn hoàn tất.</p>}
    {writable && (!!suggestedSkills.length || !!resumes.data?.length) && <details className="rounded-lg border border-border p-3 text-sm">
      <summary className="cursor-pointer font-medium">CV và kỹ năng tham khảo</summary>
      {!!resumes.data?.length && <p className="mt-2">CV · {resumes.data.map(({ title }) => title).join(' · ')}</p>}
      {!!skills.length && <p className="mt-2">Kỹ năng · {skills.join(' · ')}</p>}
      {!!assessedSkills.length && <ul className="mt-2 list-disc space-y-1 pl-5" aria-label="Kết quả đánh giá kỹ năng gần nhất">
        {assessedSkills.map(({ name, level }, index) => <li key={index}>{name} · {level || 'Chưa xác định cấp độ'}</li>)}
      </ul>}
    </details>}
    {(writable || report.status !== 'EMPTY') && <fieldset disabled={!writable || save.isPending}>
      <CareerReportForm content={content} onChange={setContent} skills={suggestedSkills} writable={writable}
        confirmRemove={(remove) => void ask('Xóa mục khỏi bản nháp', 'Xác nhận xóa mục đã chọn.', remove, true)} />
    </fieldset>}
    {(writable || report.status !== 'EMPTY') && <div className="flex flex-wrap gap-2">
      {writable && <button type="button" className={button} disabled={save.isPending} onClick={() => save.mutate('DRAFT')}>Lưu bản nháp</button>}
      <button type="button" className={button} disabled={save.isPending} onClick={() => setPreview(true)}>Xem trước</button>
      {writable && <>
        <button type="button" className={`${button} bg-ink text-white`} disabled={save.isPending} onClick={publish}>Công bố báo cáo</button>
        {report.status === 'PUBLISHED' && <button type="button" className={button} disabled={save.isPending}
          onClick={() => void ask('Thu hồi công bố', 'Ứng viên sẽ không còn xem được báo cáo.',
            () => save.mutate('UNPUBLISHED'), true)}>Thu hồi công bố</button>}
      </>}
    </div>}
    {save.isError && <div className="space-y-2">
      <p role="alert" className="text-sm text-danger">{save.error.message}</p>
      <button type="button" className="text-sm text-brand underline"
        onClick={() => void ask('Tải lại báo cáo', 'Các chỉnh sửa chưa lưu sẽ bị bỏ.', () => {
          void getCareerReport(consultationId).then((fresh) => {
            setReport(fresh);
            setContent(startCareerDraft(fresh));
            client.setQueryData(careerReportKey(consultationId, 'consultant'), fresh);
            save.reset();
          }).catch((error: unknown) => notifyFailure(error, 'Không thể tải lại báo cáo.'));
        })}>Tải lại từ máy chủ</button>
    </div>}
    {preview && <ReportDialog title="Xem trước báo cáo" close={() => setPreview(false)}>
      <CareerReportView report={{ ...report, content }} />
    </ReportDialog>}
  </section>;
}
