import { useId, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { getJobs } from '../../services/candidateService';
import type { CareerReportContent, ReportFields } from '../../services/careerReportService';
import { phaseFields, positionFields, salaryFields, sections, skillFields, type Field, type SectionKey } from './careerReportFields';

const input = 'mt-1 block w-full rounded-lg border border-border bg-white p-2 text-sm disabled:bg-slate-50';
const button = 'rounded-lg border border-border px-3 py-2 text-sm font-medium text-brand disabled:opacity-50';

function Fields({ definitions, values, change, skillList, levelList }: {
  definitions: Field[];
  values?: Record<string, unknown>;
  change: (key: string, value: string | number | undefined) => void;
  skillList?: string;
  levelList?: string;
}) {
  return <div className="grid gap-4 sm:grid-cols-2">
    {definitions.map(([key, label, choices]) => {
      const value = values?.[key];
      const display = typeof value === 'string' || typeof value === 'number' ? value : '';
      return <label key={key} className="text-sm font-medium text-ink">{label}
        {choices === 'number' ? <input className={input} type="number" step="any" min={0} max={key === 'fitPercent' ? 100 : undefined}
          value={display} onChange={(event) => change(key, event.target.value === '' ? undefined : event.target.valueAsNumber)} />
          : choices ? <select className={input} value={display} onChange={(event) => change(key, event.target.value)}>
            <option value="">Chọn nếu có thông tin</option>
            {Object.entries(choices).map(([id, text]) => <option key={id} value={id}>{text}</option>)}
          </select>
          : (key === 'name' && skillList || (key === 'current' || key === 'target') && levelList) ?
            <input className={input} list={key === 'name' ? skillList : levelList} maxLength={10000} value={display}
            onChange={(event) => change(key, event.target.value)} />
          : <textarea rows={2} className={input} maxLength={10000} value={display} onChange={(event) => change(key, event.target.value)} />}
      </label>;
    })}
  </div>;
}

export default function CareerReportForm({ content, onChange, confirmRemove, skills, writable }: {
  content: CareerReportContent;
  onChange: (content: CareerReportContent) => void;
  confirmRemove: (remove: () => void) => void;
  skills: string[];
  writable: boolean;
}) {
  const skillList = useId();
  const levelList = useId();
  const [search, setSearch] = useState('');
  const [submittedSearch, setSubmittedSearch] = useState<string>();
  const jobs = useQuery({
    queryKey: ['career-report-jobs', submittedSearch],
    queryFn: () => getJobs({ search: submittedSearch }),
    enabled: writable && submittedSearch !== undefined,
  });
  const section = (key: SectionKey) => <section className="space-y-3">
    <h3 className="font-semibold">{sections[key].title}</h3>
    <Fields definitions={sections[key].fields} values={content[key]}
      change={(field, value) => onChange({ ...content, [key]: { ...content[key], [field]: value } })} />
  </section>;

  function list(key: 'skillGaps' | 'roadmap', title: string, singular: string, definitions: Field[]) {
    const rows = content[key] ?? [];
    const update = (index: number, row: ReportFields) =>
      onChange({ ...content, [key]: rows.map((old, i) => i === index ? row : old) });
    return <section className="space-y-3">
      <h3 className="font-semibold">{title}</h3>
      {rows.map((row, index) => <div key={index} className="space-y-3 rounded-xl border border-border p-4">
        <Fields definitions={definitions} values={row} skillList={key === 'skillGaps' ? skillList : undefined}
          levelList={key === 'skillGaps' ? levelList : undefined}
          change={(field, value) => update(index, { ...row, [field]: value })} />
        {writable && <button type="button" className={button} onClick={() => confirmRemove(
          () => onChange({ ...content, [key]: rows.filter((_, i) => i !== index) }),
        )}>Xóa {singular}</button>}
      </div>)}
      {writable && <button type="button" className={button} disabled={rows.length >= 30}
        onClick={() => onChange({ ...content, [key]: [...rows, {}] })}>Thêm {singular}</button>}
    </section>;
  }

  const positions = content.positions ?? [];
  const selectedJobs = content.jobs ?? [];
  return <div className="space-y-7">
    <datalist id={skillList}>{skills.map((name) => <option key={name} value={name} />)}</datalist>
    <datalist id={levelList}>{['BEGINNER', 'INTERMEDIATE', 'ADVANCED', 'EXPERT'].map((level) => <option key={level} value={level} />)}</datalist>
    {section('overview')}
    <section className="space-y-3">
      <h3 className="font-semibold">Vị trí công việc phù hợp</h3>
      {positions.map((position, index) => {
        const update = (patch: typeof position) => onChange({ ...content, positions: positions.map(
          (previous, i) => i === index ? { ...previous, ...patch } : previous,
        ) });
        return <div key={index} className="space-y-4 rounded-xl border border-border p-4">
          <Fields definitions={positionFields} values={position} change={(key, value) => update({ [key]: value })} />
          <details className="space-y-3 border-t border-border pt-3">
            <summary className="cursor-pointer text-sm font-medium">Mức lương kỳ vọng</summary>
            <p className="text-xs text-slate-500">Mức lương chỉ mang tính tham khảo. Có thể để trống khi chưa đủ thông tin.</p>
            <Fields definitions={salaryFields} values={position.salary}
              change={(key, value) => update({ salary: { ...position.salary, [key]: value } })} />
          </details>
          {writable && <button type="button" className={button} onClick={() => confirmRemove(
            () => onChange({ ...content, positions: positions.filter((_, i) => i !== index) }),
          )}>Xóa vị trí</button>}
        </div>;
      })}
      {writable && <button type="button" className={button} disabled={positions.length >= 30}
        onClick={() => onChange({ ...content, positions: [...positions, {}] })}>Thêm vị trí</button>}
    </section>
    {list('skillGaps', 'Khoảng cách kỹ năng', 'kỹ năng', skillFields)}
    {section('application')}
    {section('cv')}
    {section('interview')}
    {list('roadmap', 'Lộ trình phát triển', 'giai đoạn', phaseFields)}
    {(writable || selectedJobs.length > 0) && <section className="space-y-3">
      <h3 className="font-semibold">Công việc đề xuất</h3>
      {writable && <div className="flex flex-wrap items-end gap-2">
        <label className="min-w-40 flex-1 text-sm">Tìm JD theo tên<input className={input} value={search} onChange={(event) => setSearch(event.target.value)} /></label>
        <button type="button" className={button} onClick={() => setSubmittedSearch(search.trim())}>Tìm JD</button>
      </div>}
      {jobs.isFetching && <p role="status">Đang tìm JD…</p>}
      {jobs.error && <p role="alert" className="text-danger">{jobs.error.message}</p>}
      {jobs.data?.length === 0 && <p className="text-sm text-slate-600">Không tìm thấy JD.</p>}
      {!!jobs.data?.length && <label className="block text-sm">Chọn JD để đề xuất
        <select className={input} value="" disabled={selectedJobs.length >= 30} onChange={(event) => {
          const job = jobs.data.find(({ id }) => id === event.target.value);
          if (job) onChange({ ...content, jobs: [...selectedJobs, { id: job.id, title: job.title, company: job.company, location: job.location }] });
        }}>
          <option value="">Chọn JD</option>
          {jobs.data.filter(({ id }) => !selectedJobs.some((job) => job.id === id)).map((job) =>
            <option key={job.id} value={job.id}>{job.title} · {job.company}</option>)}
        </select>
      </label>}
      <ul className="space-y-2">{selectedJobs.map((job) => <li key={job.id} className="flex flex-wrap items-center justify-between gap-2 text-sm">
        <span>{job.title || job.id}{job.company ? ` · ${job.company}` : ''}</span>
        {writable && <button type="button" className={button} onClick={() => confirmRemove(
          () => onChange({ ...content, jobs: selectedJobs.filter(({ id }) => id !== job.id) }),
        )}>Xóa JD</button>}
      </li>)}</ul>
    </section>}
    {section('conclusion')}
  </div>;
}
