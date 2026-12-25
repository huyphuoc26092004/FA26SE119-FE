import { useId, type ReactNode } from 'react';
import type { EducationItem, Resume, WorkExperience } from '../../../types/domain';
import { fields as fieldMetadata, indexedFieldPattern, powerPointFieldLabel } from '../../../components/resume/powerPointFields';
import type { CvSuggestParams } from '../../../services/assistantService';
import { AiSuggest } from './BuilderAssist';

type Row = WorkExperience | EducationItem;
type Section = 'experience' | 'education';
type ListKey = 'projects' | 'certifications' | 'languages';
type Prop = 'fullName' | 'position' | 'email' | 'phone' | 'location' | 'dob' | 'summary' | 'github' | 'linkedin' | 'website';

const personalFields: Record<string, Prop> = {
  fullName: 'fullName', position: 'position', email: 'email', phone: 'phone',
  address: 'location', dateOfBirth: 'dob', professionalSummary: 'summary',
  github: 'github', linkedin: 'linkedin', website: 'website',
};

const detailFields = {
  experience: {
    Company: 'company', Role: 'role', Location: 'location', StartDate: 'startDate',
    EndDate: 'endDate', Description: 'description', Highlights: 'highlights',
  },
  education: {
    School: 'school', Degree: 'degree', Major: 'field', StartDate: 'startDate',
    EndDate: 'endDate', Gpa: 'gpa', Description: 'description', Highlights: 'highlights',
  },
} as const;

const listFields = {
  projects: [['name', 'Tên dự án', 'Project name'], ['role', 'Vai trò', 'Role'], ['description', 'Mô tả', 'Description']],
  certifications: [['name', 'Tên chứng chỉ', 'Certificate name'], ['issuer', 'Đơn vị cấp', 'Issuer'], ['date', 'Ngày cấp', 'Issue date']],
  languages: [['name', 'Ngoại ngữ', 'Language'], ['level', 'Trình độ', 'Proficiency']],
} as const;

const aggregateDetails = {
  experiences: ['Company', 'Role', 'StartDate', 'EndDate', 'Description'],
  education: ['School', 'Degree', 'Major', 'Description'],
} as const;

function newRow(section: Section, id: string): Row {
  const dates = { id, startDate: '', endDate: '' };
  return section === 'experience'
    ? { ...dates, role: '', company: '', description: '' }
    : { ...dates, school: '', degree: '', field: '' };
}

function Input({ label, value, multiline = false, readOnly = false, help, suggestion, onChange }: {
  label: string; value: string; multiline?: boolean; readOnly?: boolean; onChange: (value: string) => void;
  help?: string; suggestion?: ReactNode;
}) {
  const helpId = useId();
  const control = {
    value, readOnly, maxLength: multiline ? 2000 : 255,
    'aria-describedby': help ? helpId : undefined,
    className: 'block w-full border-0 border-b border-slate-300 bg-transparent px-0 py-2 text-[15px] leading-7 text-ink focus:border-ink focus:outline-none focus:ring-0',
    onChange: (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => onChange(event.target.value),
  };
  return <div className={multiline ? 'sm:col-span-2' : undefined}>
    <label className="block">
      <span className="text-[13px] text-slate-500">{label}</span>
      {multiline ? <textarea rows={3} {...control} /> : <input type="text" {...control} />}
    </label>
    {help && <p id={helpId} className="mt-1.5 text-xs leading-5 text-slate-600">{help}</p>}
    {suggestion}
  </div>;
}

export function PowerPointFieldsForm({ fields, cv, templateId, vi, lockIdentity, lockPosition, assist, update }: {
  fields: string[]; cv: Partial<Resume>; templateId: string; vi: boolean; lockIdentity: boolean;
  lockPosition?: boolean;
  assist?: { resumeId?: string };
  update: (patch: Partial<Resume>) => void;
}) {
  const language = vi ? 'vi' : 'en';
  const help = (field: string) => assist ? fieldMetadata.find(([key]) => key === field)?.[vi ? 3 : 4] : undefined;
  const suggest = (context: Omit<CvSuggestParams, 'resumeId' | 'language'>, onApply: (value: string) => void) =>
    assist && <AiSuggest lang={language} params={() => ({
      resumeId: assist.resumeId, language, position: cv.position, skills: cv.skills, ...context,
    })} onApply={(value) => onApply(value.slice(0, 2000))} />;
  const custom = cv.powerPointFields?.[templateId] ?? {};
  const setTemplateValue = (field: string, value: string) =>
    update({ powerPointFields: { ...cv.powerPointFields, [templateId]: { ...custom, [field]: value } } });
  const changeDetail = (section: Section, index: number, property: string, value: string) => {
    const rows = [...(cv[section] ?? [])];
    while (rows.length <= index) rows.push(newRow(section, crypto.randomUUID()));
    rows[index] = {
      ...rows[index],
      [property]: property === 'highlights' ? value.split('\n') : value,
      ...(section === 'experience' && property === 'endDate' ? { isCurrent: /^(present|hiện tại)$/i.test(value.trim()) } : {}),
    };
    update(section === 'experience' ? { experience: rows as WorkExperience[] } : { education: rows as EducationItem[] });
  };

  const detail = (section: Section, index: number, suffix: string, numbered: boolean) => {
    const key = `${section}${numbered ? index + 1 : ''}${suffix}`;
    const property = (detailFields[section] as Record<string, string>)[suffix];
    if (!property) return null;
    const fields = cv[section]?.[index] as unknown as Record<string, string | string[] | undefined> | undefined;
    const current = fields?.[property];
    const value = Array.isArray(current) ? current.join('\n') : current ?? '';
    const onChange = (next: string) => changeDetail(section, index, property, next);
    const narrative = property === 'description' || property === 'highlights';
    const context = section === 'experience' ? {
      title: cv.experience?.[index]?.role,
      subtitle: [cv.experience?.[index]?.company, cv.experience?.[index]?.location].filter(Boolean).join(' · '),
    } : {
      title: cv.education?.[index]?.school,
      subtitle: [cv.education?.[index]?.degree, cv.education?.[index]?.field].filter(Boolean).join(' · '),
    };
    return <Input key={key} label={powerPointFieldLabel(key, vi)} value={value} multiline={narrative}
      help={help(section + suffix)} onChange={onChange}
      suggestion={narrative ? suggest({ field: section, current: value, ...context }, onChange) : undefined} />;
  };

  const addLabel = vi ? 'Thêm mục' : 'Add entry';
  const removeLabel = vi ? 'Xóa mục' : 'Remove entry';
  return <div className="grid gap-6 sm:grid-cols-2">
    {fields.map((field) => {
      const label = powerPointFieldLabel(field, vi);
      if (field.startsWith('custom:')) {
        return <Input key={field} label={label} value={custom[field] ?? ''} multiline
          help={assist && (vi ? 'Điền thông tin thực tế phù hợp với tên trường trên mẫu.' : 'Enter factual information that fits the field label.')}
          onChange={(value) =>
          setTemplateValue(field, value)} />;
      }
      const skill = /^skill(\d+)$/.exec(field);
      if (skill) {
        return <Input key={field} label={label} value={custom[field] ?? cv.skills?.[Number(skill[1]) - 1] ?? ''}
          help={assist && (vi ? 'Nhập một kỹ năng cho dòng này.' : 'Enter one skill for this line.')}
          onChange={(value) => setTemplateValue(field, value)} />;
      }
      const highlight = /^experience(\d+)Highlight(\d+)$/.exec(field);
      if (highlight) {
        const experience = cv.experience?.[Number(highlight[1]) - 1];
        const lines = experience?.highlights?.length ? experience.highlights : experience?.description?.split(/\r?\n/);
        const value = custom[field] ?? lines?.[Number(highlight[2]) - 1] ?? '';
        const onChange = (next: string) => setTemplateValue(field, next);
        return <Input key={field} label={label} value={value} multiline help={help('experienceHighlights')}
          onChange={onChange} suggestion={suggest({
            field: 'experience', title: experience?.role, subtitle: experience?.company, current: value,
          }, (text) => onChange(text.split(/\r?\n/).find((line) => line.trim()) ?? text))} />;
      }
      if (Object.hasOwn(personalFields, field)) {
        const prop = personalFields[field];
        const onChange = (value: string) => update({ [prop]: value });
        return <Input key={field} label={label} value={cv[prop] ?? ''} multiline={prop === 'summary'}
          readOnly={prop === 'position' ? lockPosition : lockIdentity && ['fullName', 'email', 'phone', 'dob'].includes(prop)}
          help={help(field)} onChange={onChange}
          suggestion={prop === 'summary' ? suggest({
            field: 'summary', current: cv.summary,
            background: (cv.experience ?? []).map((item) => [item.role, item.company].filter(Boolean).join(' · ')).filter(Boolean).join('; '),
          }, onChange) : undefined} />;
      }
      if (field === 'skills') {
        return <Input key={field} label={label} value={(cv.skills ?? []).join(',')} multiline
          onChange={(value) => update({ skills: value.split(',') })} />;
      }
      const indexed = indexedFieldPattern.exec(field);
      if (indexed?.[2]) {
        const section = indexed[1] as Section;
        const aggregate = section === 'experience' ? 'experiences' : 'education';
        const columns: readonly string[] = aggregateDetails[aggregate];
        if (fields.includes(aggregate) && columns.includes(indexed[3])) return null;
        return detail(section, Number(indexed[2]) - 1, indexed[3], true);
      }
      if (field === 'experiences' || field === 'education') {
        const section = field === 'experiences' ? 'experience' : 'education';
        const rows = cv[section] ?? [];
        return <fieldset key={field} className="grid gap-3 rounded-lg border border-border p-4 sm:col-span-2">
          <legend className="px-2 text-sm font-medium">{label}</legend>
          {help(field) && <p className="text-xs leading-5 text-slate-600">{help(field)}</p>}
          {rows.map((row, index) => <div key={row.id} className="grid gap-3 border-b border-border pb-3 sm:grid-cols-2">
            <p className="text-xs text-slate-600">{vi ? 'Mục' : 'Entry'} {index + 1}</p>
            <button type="button" className="justify-self-end text-sm underline" onClick={() => {
              // Clearing a row keeps every other indexed field bound to the same entry.
              const next = rows.map((item, rowIndex) => rowIndex === index ? newRow(section, row.id) : item);
              update(section === 'experience' ? { experience: next as WorkExperience[] } : { education: next as EducationItem[] });
            }}>{vi ? 'Xóa nội dung mục' : 'Clear entry'}</button>
            {aggregateDetails[field].map((suffix) => detail(section, index, suffix, false))}
          </div>)}
          <button type="button" className="justify-self-start text-sm underline" onClick={() => {
            const next = [...rows, newRow(section, crypto.randomUUID())];
            update(section === 'experience' ? { experience: next as WorkExperience[] } : { education: next as EducationItem[] });
          }}>{addLabel}</button>
        </fieldset>;
      }
      if (Object.hasOwn(listFields, field)) {
        const key = field as ListKey;
        const rows = (cv[key] ?? []) as unknown as Record<string, string>[];
        const change = (next: Record<string, string>[]) => update({ [key]: next } as Partial<Resume>);
        return <fieldset key={field} className="grid gap-3 rounded-lg border border-border p-4 sm:col-span-2">
          <legend className="px-2 text-sm font-medium">{label}</legend>
          {help(field) && <p className="text-xs leading-5 text-slate-600">{help(field)}</p>}
          {rows.map((row, index) => <div key={row.id} className="grid gap-3 border-b border-border pb-3 sm:grid-cols-2">
            {listFields[key].map(([property, vietnamese, english]) => {
              const onChange = (value: string) => change(rows.map((item, i) => i === index ? { ...item, [property]: value } : item));
              const description = property === 'description';
              return <Input key={property} label={vi ? vietnamese : english} value={row[property] ?? ''} multiline={description}
                onChange={onChange} suggestion={key === 'projects' && description ? suggest({
                  field: 'project', title: row.name, subtitle: row.role, current: row.description,
                }, onChange) : undefined} />;
            })}
            <button className="justify-self-start text-sm underline" type="button" onClick={() => change(rows.filter((_, i) => i !== index))}>{removeLabel}</button>
          </div>)}
          <button className="justify-self-start text-sm underline" type="button" onClick={() => change([...rows, { id: crypto.randomUUID(), name: '' }])}>{addLabel}</button>
        </fieldset>;
      }
      return null;
    })}
  </div>;
}
