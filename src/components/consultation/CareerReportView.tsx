import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import type { CareerReport } from '../../services/careerReportService';
import { phaseFields, positionFields, salaryFields, sections, skillFields, type Field, type SectionKey } from './careerReportFields';

const hasValue = (value: unknown): value is string | number =>
  typeof value === 'number' ? Number.isFinite(value) : typeof value === 'string' && value.trim().length > 0;

function Values({ fields, data }: { fields: Field[]; data?: Record<string, unknown> }) {
  const populated = fields.filter(([key]) => hasValue(data?.[key]));
  if (!populated.length) return null;
  return <dl className="grid gap-4 sm:grid-cols-2">
    {populated.map(([key, label, choices]) => {
      const value = data?.[key];
      const fit = key === 'fitPercent' && typeof value === 'number' && value >= 0 && value <= 100;
      const display = choices && choices !== 'number' ? choices[String(value)] ?? String(value)
        : typeof value === 'number' ? value.toLocaleString('vi-VN') : String(value);
      return <div key={key} className="min-w-0">
        <dt className="text-xs font-medium text-slate-600">{label.replace(/ \((bắt buộc|mặc định).*\)$/, '')}</dt>
        <dd className="mt-1 whitespace-pre-wrap break-words text-sm text-ink">
          {fit ? <span className="flex items-center gap-2"><progress className="w-24 accent-brand" max={100} value={value} aria-label={label} />{display}%</span> : display}
        </dd>
      </div>;
    })}
  </dl>;
}

function Card({ title, children }: { title: string; children: ReactNode }) {
  return <section className="rounded-xl border border-border bg-white p-4 sm:p-5">
    <h3 className="mb-4 font-semibold text-ink">{title}</h3>
    {children}
  </section>;
}

const hasFields = (data?: Record<string, unknown>) => Object.values(data ?? {}).some(hasValue);

export default function CareerReportView({ report }: { report: CareerReport }) {
  const { content } = report;
  const metadata = [
    ['Tư vấn viên', report.consultantName], ['Ngày tư vấn', report.consultationAt],
    ['Công bố', report.publishedAt], ['Cập nhật', report.updatedAt],
  ];
  const section = (key: SectionKey) => hasFields(content?.[key]) &&
    <Card title={sections[key].title}><Values data={content?.[key]} fields={sections[key].fields} /></Card>;

  return <div className="space-y-4">
    {metadata.some(([, value]) => value) && <dl className="flex flex-wrap gap-x-6 gap-y-2 text-sm">
      {metadata.filter(([, value]) => value).map(([label, value]) => <div key={label}>
        <dt className="text-xs text-slate-500">{label}</dt>
        <dd>{label === 'Tư vấn viên' ? value : new Date(value!).toLocaleString('vi-VN')}</dd>
      </div>)}
    </dl>}
    {section('overview')}
    {content?.positions?.some((position) => hasFields(position) || hasFields(position.salary)) &&
      <Card title="Vị trí công việc phù hợp"><div className="space-y-4">
        {content.positions.filter((position) => hasFields(position) || hasFields(position.salary)).map((position, index) => <article key={index} className="rounded-lg border border-border p-4">
          <Values fields={positionFields} data={position} />
          {hasFields(position.salary) && <div className="mt-4 border-t border-border pt-4">
            <h4 className="mb-1 font-medium">Mức lương kỳ vọng</h4>
            <p className="mb-3 text-xs text-slate-500">Mức lương chỉ mang tính tham khảo.</p>
            <Values fields={salaryFields} data={{
              ...position.salary,
              currency: position.salary?.currency || 'VND',
              period: position.salary?.period || 'MONTH',
            }} />
          </div>}
        </article>)}
      </div></Card>}
    {content?.skillGaps?.some(hasFields) && <Card title="Khoảng cách kỹ năng"><div className="grid gap-4 lg:grid-cols-2">
      {content.skillGaps.filter(hasFields).map((skill, index) => <article key={index} className="rounded-lg border border-border p-3">
        <Values fields={skillFields} data={skill} />
      </article>)}
    </div></Card>}
    {section('application')}
    {content?.roadmap?.some(hasFields) && <Card title="Lộ trình phát triển">
      <ol className="space-y-5 border-l-2 border-brand/30 pl-4">
        {content.roadmap.filter(hasFields).map((phase, index) => <li key={index}><Values fields={phaseFields} data={phase} /></li>)}
      </ol>
    </Card>}
    {section('cv')}
    {section('interview')}
    {!!content?.jobs?.length && <Card title="Công việc đề xuất"><ul className="space-y-2 text-sm">
      {content.jobs.map((job) => <li key={job.id}>
        <Link className="font-medium text-brand underline" to={`/candidate/jobs/${encodeURIComponent(job.id)}`}>{job.title || 'Xem mô tả công việc'}</Link>
        {[job.company, job.location].filter(Boolean).length > 0 && <p className="text-slate-600">{[job.company, job.location].filter(Boolean).join(' · ')}</p>}
      </li>)}
    </ul></Card>}
    {section('conclusion')}
  </div>;
}
