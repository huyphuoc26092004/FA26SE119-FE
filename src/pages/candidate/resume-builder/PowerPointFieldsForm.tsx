import type { EducationItem, Resume, WorkExperience } from '../../../types/domain';
import { indexedFieldPattern, powerPointFieldLabel } from '../../../components/resume/powerPointFields';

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

function Input({ label, value, multiline = false, readOnly = false, onChange }: {
  label: string; value: string; multiline?: boolean; readOnly?: boolean; onChange: (value: string) => void;
}) {
  const control = {
    value, readOnly, maxLength: multiline ? 2000 : 255,
    className: 'mt-1 block w-full rounded-md border border-border bg-white px-3 py-2 text-sm text-ink read-only:bg-slate-50',
    onChange: (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => onChange(event.target.value),
  };
  return <label className={multiline ? 'block sm:col-span-2' : 'block'}>
    <span className="text-sm text-slate-700">{label}</span>
    {multiline ? <textarea rows={3} {...control} /> : <input type="text" {...control} />}
  </label>;
}

export function PowerPointFieldsForm({ fields, cv, templateId, vi, lockIdentity, update }: {
  fields: string[]; cv: Partial<Resume>; templateId: string; vi: boolean; lockIdentity: boolean;
  update: (patch: Partial<Resume>) => void;
}) {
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
    return <Input key={key} label={powerPointFieldLabel(key, vi)} value={Array.isArray(current) ? current.join('\n') : current ?? ''}
      multiline={property === 'description' || property === 'highlights'} onChange={(value) => changeDetail(section, index, property, value)} />;
  };

  const addLabel = vi ? 'Thêm mục' : 'Add entry';
  const removeLabel = vi ? 'Xóa mục' : 'Remove entry';
  return <div className="grid gap-4 sm:grid-cols-2">
    {fields.map((field) => {
      const label = powerPointFieldLabel(field, vi);
      if (field.startsWith('custom:')) {
        return <Input key={field} label={label} value={custom[field] ?? ''} multiline onChange={(value) =>
          setTemplateValue(field, value)} />;
      }
      const skill = /^skill(\d+)$/.exec(field);
      if (skill) {
        return <Input key={field} label={label} value={custom[field] ?? cv.skills?.[Number(skill[1]) - 1] ?? ''}
          onChange={(value) => setTemplateValue(field, value)} />;
      }
      const highlight = /^experience(\d+)Highlight(\d+)$/.exec(field);
      if (highlight) {
        const experience = cv.experience?.[Number(highlight[1]) - 1];
        const lines = experience?.highlights?.length ? experience.highlights : experience?.description?.split(/\r?\n/);
        return <Input key={field} label={label} value={custom[field] ?? lines?.[Number(highlight[2]) - 1] ?? ''}
          multiline onChange={(value) => setTemplateValue(field, value)} />;
      }
      if (Object.hasOwn(personalFields, field)) {
        const prop = personalFields[field];
        return <Input key={field} label={label} value={cv[prop] ?? ''} multiline={prop === 'summary'}
          readOnly={lockIdentity && ['fullName', 'email', 'phone', 'dob'].includes(prop)}
          onChange={(value) => update({ [prop]: value })} />;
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
          {rows.map((row, index) => <div key={row.id} className="grid gap-3 border-b border-border pb-3 sm:grid-cols-2">
            {listFields[key].map(([property, vietnamese, english]) =>
              <Input key={property} label={vi ? vietnamese : english} value={row[property] ?? ''} multiline={property === 'description'}
                onChange={(value) => change(rows.map((item, i) => i === index ? { ...item, [property]: value } : item))} />)}
            <button className="justify-self-start text-sm underline" type="button" onClick={() => change(rows.filter((_, i) => i !== index))}>{removeLabel}</button>
          </div>)}
          <button className="justify-self-start text-sm underline" type="button" onClick={() => change([...rows, { id: crypto.randomUUID(), name: '' }])}>{addLabel}</button>
        </fieldset>;
      }
      return null;
    })}
  </div>;
}
