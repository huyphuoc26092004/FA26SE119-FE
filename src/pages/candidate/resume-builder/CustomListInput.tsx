import type { CustomListField } from '../../../components/resume/customListFields';

export function CustomListInput({ field, value, vi, onChange }: {
  field: CustomListField;
  value: string;
  vi: boolean;
  onChange: (value: string) => void;
}) {
  const className = 'block w-full rounded-md border border-border bg-surface px-3 py-2 text-sm text-ink';
  return <label className="grid gap-1 text-sm text-slate-600">
    {field.label}
    {field.kind === 'choice' ? (
      <select className={className} value={value} onChange={(event) => onChange(event.target.value)}>
        <option value="">{vi ? 'Chọn giá trị' : 'Choose a value'}</option>
        {field.options.map((option) => <option key={option} value={option}>{option}</option>)}
      </select>
    ) : <input className={className} type={field.kind} value={value}
      maxLength={field.kind === 'text' ? 255 : undefined} step={field.kind === 'number' ? 'any' : undefined}
      onChange={(event) => onChange(event.target.value)} />}
  </label>;
}
