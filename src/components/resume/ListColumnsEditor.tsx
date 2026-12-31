import { useState } from 'react';
import { primaryButton } from '../admin/AdminKit';
import { listColumns, listColumnsField, listFieldOptions } from './powerPointFields';
import { columnKey, type ListFieldKind } from './customListFields';

export function ListColumnsEditor({ field, vi, disabled, apply }: {
  field: string;
  vi: boolean;
  disabled: boolean;
  apply: (field: string) => void;
}) {
  const configuration = listColumns(field);
  const [selection, setSelection] = useState(() => configuration?.columns ?? []);
  const [label, setLabel] = useState('');
  const [kind, setKind] = useState<ListFieldKind>('text');
  const [choices, setChoices] = useState('');
  if (!configuration) return null;
  const options = listFieldOptions(configuration.group);
  const order = [...selection, ...options.map((_, index) => index).filter((index) => !selection.includes(index))];
  const values = [...new Set(choices.split(/\r?\n/).map((value) => value.trim()).filter(Boolean))];
  const atLimit = selection.filter((column) => typeof column !== 'number').length >= 3;
  const canAdd = Boolean(label.trim()) && !atLimit && (kind !== 'choice'
    || (values.length >= 2 && values.length <= 6 && values.every((value) => value.length <= 40)));
  const move = (position: number, direction: -1 | 1) => {
    const next = [...selection];
    const other = position + direction;
    [next[position], next[other]] = [next[other], next[position]];
    setSelection(next);
  };
  return (
    <fieldset className="grid gap-3" disabled={disabled}>
      <legend className="mb-2 text-sm font-medium text-ink">{vi ? 'Các trường có trong danh sách' : 'Fields included in this list'}</legend>
      {order.map((column) => {
        const key = columnKey(column);
        const label = typeof column === 'number' ? options[column][vi ? 1 : 2] : column.label;
        const position = selection.indexOf(column);
        const selected = position >= 0;
        return <div key={key} className="flex items-center justify-between gap-2 text-sm">
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={selected}
              onChange={() => setSelection((current) => selected ? current.filter((item) => item !== column) : [...current, column])} />
            {selected ? `${position + 1}. ${label}` : label}
          </label>
          {selected && <div className="flex gap-2">
            <button type="button" className="underline disabled:opacity-40" disabled={position === 0}
              aria-label={vi ? `Đưa ${label} lên` : `Move ${label} up`} onClick={() => move(position, -1)}>
              {vi ? 'Lên' : 'Up'}
            </button>
            <button type="button" className="underline disabled:opacity-40" disabled={position === selection.length - 1}
              aria-label={vi ? `Đưa ${label} xuống` : `Move ${label} down`} onClick={() => move(position, 1)}>
              {vi ? 'Xuống' : 'Down'}
            </button>
          </div>}
        </div>;
      })}
      <div className="grid gap-2 border-t border-border pt-3 text-sm">
        <label className="grid gap-1">
          {vi ? 'Tên trường tự thêm' : 'Custom field name'}
          <input className="rounded border border-border p-2" maxLength={50} value={label}
            onChange={(event) => setLabel(event.target.value)} />
        </label>
        <label className="grid gap-1">
          {vi ? 'Kiểu thông tin ứng viên nhập' : 'Candidate input type'}
          <select className="rounded border border-border p-2" value={kind}
            onChange={(event) => setKind(event.target.value as ListFieldKind)}>
            <option value="text">{vi ? 'Văn bản' : 'Text'}</option>
            <option value="number">{vi ? 'Số' : 'Number'}</option>
            <option value="date">{vi ? 'Ngày' : 'Date'}</option>
            <option value="choice">{vi ? 'Chọn một giá trị' : 'Single choice'}</option>
          </select>
        </label>
        {kind === 'choice' && <label className="grid gap-1">
          {vi ? 'Nhập từ 2 đến 6 lựa chọn, mỗi dòng một giá trị' : 'Enter 2 to 6 options, one per line'}
          <textarea className="rounded border border-border p-2" rows={3} maxLength={250} value={choices}
            onChange={(event) => setChoices(event.target.value)} />
        </label>}
        <button type="button" className="justify-self-start underline disabled:opacity-40" disabled={!canAdd}
          onClick={() => {
            const id = crypto.randomUUID().slice(0, 8);
            setSelection((current) => [...current, { id, label: label.trim(), kind, options: kind === 'choice' ? values : [] }]);
            setLabel('');
            setChoices('');
          }}>
          {atLimit ? (vi ? 'Đã đủ 3 trường tự thêm' : '3 custom fields added') : (vi ? 'Thêm trường vào danh sách' : 'Add field to this list')}
        </button>
      </div>
      <button type="button" className={primaryButton} disabled={!selection.length}
        onMouseDown={(event) => event.preventDefault()}
        onClick={() => apply(listColumnsField(configuration.group, selection))}>
        {vi ? 'Lưu trường cho danh sách' : 'Save list fields'}
      </button>
    </fieldset>
  );
}
