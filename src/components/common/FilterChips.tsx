import { useState } from 'react';
import { ChevronDown } from 'lucide-react';

/**
 * Nút lọc dạng viên thuốc mở danh sách checkbox (chọn nhiều, OR trong nhóm).
 * Dùng chung cho "Khám phá việc làm" và "CV của tôi" để hai trang lọc giống nhau.
 */
export function CheckGroup({ title, options, selected, onToggle }: {
  title: string;
  options: { value: string; label: string; count: number }[];
  selected: string[];
  onToggle: (value: string) => void;
}) {
  const [open, setOpen] = useState(false);
  return (
    <div className="relative" onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOpen(false); }}>
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className={`inline-flex min-h-10 items-center gap-2 rounded-full border px-4 text-sm transition-colors ${
          selected.length ? 'border-brand bg-brand/5 text-brand' : 'border-ink/20 text-ink hover:border-ink'
        }`}
      >
        {title}
        {selected.length > 0 && <span className="rounded-full bg-brand px-1.5 text-[11px] text-white">{selected.length}</span>}
        <ChevronDown size={14} className={`transition-transform ${open ? 'rotate-180' : ''}`} aria-hidden="true" />
      </button>
      {open && (
        <fieldset className="absolute left-0 top-full z-30 mt-2 w-64 rounded-xl border border-ink/15 bg-canvas p-3 shadow-lg">
          <legend className="sr-only">{title}</legend>
          <ul className="max-h-72 space-y-1 overflow-y-auto">
            {options.map((option) => {
              const checked = selected.includes(option.value);
              const empty = option.count === 0 && !checked;
              return (
                <li key={option.value}>
                  <label className={`flex cursor-pointer items-center gap-2.5 rounded-lg px-2 py-1.5 text-sm hover:bg-ink/5 ${empty ? 'text-slate-400' : 'text-slate-700'}`}>
                    <input
                      type="checkbox"
                      checked={checked}
                      disabled={empty}
                      onChange={() => onToggle(option.value)}
                      className="h-4 w-4 accent-[var(--color-brand)]"
                    />
                    <span className="min-w-0 flex-1 truncate">{option.label}</span>
                    <span className="text-xs tabular-nums text-slate-500">{option.count}</span>
                  </label>
                </li>
              );
            })}
          </ul>
        </fieldset>
      )}
    </div>
  );
}
