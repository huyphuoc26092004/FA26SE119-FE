import { listFieldOptions } from './powerPointFields';

export function ListFieldSelect({ group, value, vi, className, onChange }: {
  group: string;
  value: string;
  vi: boolean;
  className: string;
  onChange: (value: string) => void;
}) {
  const options = listFieldOptions(group);
  if (!options.length) return null;
  return (
    <label className="grid gap-1 text-xs font-medium text-slate-600">
      {vi ? 'Trường trong danh sách' : 'Field within the list'}
      <select className={className} value={value} onChange={(event) => onChange(event.target.value)}>
        <option value="">{vi ? 'Cả danh sách' : 'Entire list'}</option>
        {options.filter(([key]) => key !== 'skillLevel').map(([key, vietnamese, english]) => (
          <option key={key} value={key}>{vi ? vietnamese : english}</option>
        ))}
      </select>
    </label>
  );
}
