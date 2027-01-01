import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from '../../i18n';
import { getConsultationPrivateNotes, saveConsultationPrivateNotes, type ConsultationPrivateNotes, type ConsultationRubric } from '../../services/consultationReportService';
import CareerReportWorkspace from './CareerReportWorkspace';

interface ReportEditorProps {
  consultationId: string;
  writable: boolean;
  notesWritable?: boolean;
  skills?: string[];
}

const rubricLabels: Record<keyof ConsultationRubric, string> = {
  cvQuality: 'Chất lượng CV', technicalDepth: 'Chiều sâu kỹ thuật', communication: 'Giao tiếp', marketReadiness: 'Sẵn sàng thị trường',
};

export default function ConsultationReportEditor({ consultationId, writable, notesWritable = writable, skills }: ReportEditorProps) {
  const notes = useQuery({
    queryKey: ['consultation-private-notes', consultationId],
    queryFn: () => getConsultationPrivateNotes(consultationId),
  });

  return <div className="space-y-8">
    <CareerReportWorkspace consultationId={consultationId} writable={writable} skills={skills} />
    {notes.isPending && <p role="status">Đang tải ghi chú tư vấn…</p>}
    {notes.error && <p role="alert" className="text-danger">{notes.error.message}</p>}
    {notes.data && <PrivateNotes key={consultationId} consultationId={consultationId} initial={notes.data} writable={notesWritable} />}
  </div>;
}

function PrivateNotes({ consultationId, initial, writable }: {
  consultationId: string; initial: ConsultationPrivateNotes; writable: boolean;
}) {
  const { isVietnamese: vi } = useTranslation();
  const client = useQueryClient();
  const [version, setVersion] = useState(initial.version);
  const [notes, setNotes] = useState(initial.notes);
  const [rubric, setRubric] = useState<ConsultationRubric>({
    cvQuality: initial.rubric?.cvQuality ?? 0,
    technicalDepth: initial.rubric?.technicalDepth ?? 0,
    communication: initial.rubric?.communication ?? 0,
    marketReadiness: initial.rubric?.marketReadiness ?? 0,
  });
  const save = useMutation({
    mutationFn: () => saveConsultationPrivateNotes(consultationId, { expectedVersion: version, notes, rubric }),
    onSuccess: (saved) => {
      setVersion(saved.version);
      client.setQueryData(['consultation-private-notes', consultationId], saved);
    },
  });

  return <section className="space-y-4">
    <h2 className="text-xl font-medium">{vi ? 'Ghi chú riêng của tư vấn viên' : 'Consultant private notes'}</h2>
    <fieldset disabled={!writable || save.isPending} className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        {(Object.keys(rubricLabels) as (keyof ConsultationRubric)[]).map((key) => <label key={key} className="text-sm">
          {rubricLabels[key]} · {rubric[key]}/10
          <input type="range" className="mt-2 block w-full" min={0} max={10} value={rubric[key]}
            onChange={(event) => setRubric({ ...rubric, [key]: Number(event.target.value) })} />
        </label>)}
      </div>
      <label className="block text-sm">{vi ? 'Nhận xét nội bộ' : 'Internal notes'}
        <textarea className="mt-2 w-full rounded-lg border border-border p-3 text-sm" rows={4} maxLength={10000}
          value={notes} onChange={(event) => setNotes(event.target.value)} />
      </label>
      {writable && <button className="rounded-lg bg-ink px-4 py-2 text-sm text-white" type="button" onClick={() => save.mutate()}>
        {save.isPending ? 'Đang lưu…' : 'Lưu ghi chú riêng'}
      </button>}
    </fieldset>
    {save.isSuccess && <p role="status" className="text-sm text-brand">Đã lưu ghi chú riêng.</p>}
    {save.error && <p role="alert" className="text-sm text-danger">{save.error.message}</p>}
  </section>;
}
