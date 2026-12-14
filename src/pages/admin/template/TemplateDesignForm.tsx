import { useState } from 'react';
import { ArrowDown, ArrowUp, GripVertical } from 'lucide-react';
import { fieldLabel, underlineInput } from '../../../components/admin/AdminKit';
import {
  ACCENT_SWATCHES,
  SECTION_TITLES,
  type FontKind,
  type LayoutKind,
  type PhotoMode,
  type TemplateDesign,
} from '../../../utils/templateDesign';

const LAYOUTS: { value: LayoutKind; label: string; hint: string }[] = [
  { value: 'single', label: 'Một cột', hint: 'Gọn, dễ đọc, hợp hệ thống lọc ATS' },
  { value: 'sidebar', label: 'Hai cột', hint: 'Cột bên tô màu cho ảnh, liên hệ, kỹ năng' },
  { value: 'banner', label: 'Đầu trang nổi bật', hint: 'Dải màu lớn chứa ảnh và họ tên' },
];

const FONTS: { value: FontKind; label: string }[] = [
  { value: 'sans', label: 'Không chân (hiện đại)' },
  { value: 'modern', label: 'Helvetica (tối giản)' },
  { value: 'serif', label: 'Có chân (trang trọng)' },
];

const PHOTOS: { value: PhotoMode; label: string }[] = [
  { value: 'square-left', label: 'Ảnh 3x4, bên trái' },
  { value: 'square-right', label: 'Ảnh 3x4, bên phải' },
  { value: 'round-left', label: 'Ảnh tròn, bên trái' },
  { value: 'round-right', label: 'Ảnh tròn, bên phải' },
  { value: 'none', label: 'Không có ảnh' },
];

/** Mini bản vẽ bố cục cho nút chọn. */
function LayoutSketch({ kind }: { kind: LayoutKind }) {
  return (
    <svg viewBox="0 0 42 56" className="h-14 w-11" aria-hidden="true">
      <rect x="0.5" y="0.5" width="41" height="55" fill="#fff" stroke="#cbd5e1" />
      {kind === 'sidebar' && <rect x="1" y="1" width="14" height="54" fill="currentColor" opacity="0.8" />}
      {kind === 'banner' && <rect x="1" y="1" width="40" height="13" fill="currentColor" opacity="0.8" />}
      {kind === 'single' && <rect x="5" y="5" width="8" height="10" fill="#cbd5e1" />}
      {[22, 29, 36, 43].map((y) => (
        <rect key={y} x={kind === 'sidebar' ? 18 : 5} y={y} width={kind === 'sidebar' ? 20 : 32} height="3" fill="#cbd5e1" />
      ))}
    </svg>
  );
}

const pill = (active: boolean) =>
  `cursor-pointer rounded-md border px-2.5 py-1.5 text-left text-xs transition-colors ${
    active ? 'border-ink bg-ink text-white' : 'border-slate-300 bg-white text-slate-700 hover:border-ink'
  }`;

/** Form thiết kế mẫu CV: không cần biết HTML/CSS. */
export function TemplateDesignForm({
  design,
  lang,
  onChange,
}: {
  design: TemplateDesign;
  lang: 'vi' | 'en';
  onChange: (next: TemplateDesign) => void;
}) {
  const set = (patch: Partial<TemplateDesign>) => onChange({ ...design, ...patch });
  const setSection = (index: number, patch: Partial<TemplateDesign['sections'][number]>) =>
    set({ sections: design.sections.map((s, i) => (i === index ? { ...s, ...patch } : s)) });
  // Kéo thả để sắp xếp mục; mũi tên lên/xuống vẫn dùng được (bàn phím, màn hình cảm ứng).
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [overIndex, setOverIndex] = useState<number | null>(null);
  const moveTo = (from: number, to: number) => {
    if (from === to) return;
    const next = [...design.sections];
    const [item] = next.splice(from, 1);
    next.splice(to, 0, item);
    set({ sections: next });
  };
  const move = (index: number, by: -1 | 1) => {
    const next = [...design.sections];
    const target = index + by;
    if (target < 0 || target >= next.length) return;
    [next[index], next[target]] = [next[target], next[index]];
    set({ sections: next });
  };

  return (
    <div className="space-y-6">
      <fieldset>
        <legend className={fieldLabel}>Bố cục</legend>
        <div className="mt-2 grid grid-cols-3 gap-2">
          {LAYOUTS.map((l) => (
            <button
              key={l.value}
              type="button"
              aria-pressed={design.layout === l.value}
              onClick={() => set({ layout: l.value })}
              title={l.hint}
              className={`flex cursor-pointer flex-col items-center gap-1.5 rounded-lg border p-2 text-xs transition-colors ${
                design.layout === l.value ? 'border-ink bg-slate-50 text-ink' : 'border-slate-200 text-slate-600 hover:border-slate-400'
              }`}
              style={{ color: design.layout === l.value ? design.accent : undefined }}
            >
              <LayoutSketch kind={l.value} />
              <span className="text-ink">{l.label}</span>
            </button>
          ))}
        </div>
      </fieldset>

      <fieldset>
        <legend className={fieldLabel}>Màu chủ đạo</legend>
        <div className="mt-2 flex flex-wrap items-center gap-2">
          {ACCENT_SWATCHES.map((c) => (
            <button
              key={c}
              type="button"
              aria-label={`Màu ${c}`}
              aria-pressed={design.accent.toLowerCase() === c}
              onClick={() => set({ accent: c })}
              className={`h-7 w-7 cursor-pointer rounded-full ring-offset-2 transition ${design.accent.toLowerCase() === c ? 'ring-2 ring-ink' : ''}`}
              style={{ background: c }}
            />
          ))}
          <label className="ml-1 inline-flex cursor-pointer items-center gap-1.5 text-xs text-slate-600">
            <input type="color" value={design.accent} onChange={(e) => set({ accent: e.target.value })} className="h-7 w-9 cursor-pointer border-0 bg-transparent p-0" />
            Màu khác
          </label>
        </div>
      </fieldset>

      <div className="grid grid-cols-2 gap-4">
        <label className="block">
          <span className={fieldLabel}>Kiểu chữ</span>
          <select value={design.font} onChange={(e) => set({ font: e.target.value as FontKind })} className={underlineInput}>
            {FONTS.map((f) => (
              <option key={f.value} value={f.value}>
                {f.label}
              </option>
            ))}
          </select>
        </label>
        <label className="block">
          <span className={fieldLabel}>Cỡ chữ nội dung</span>
          <select value={design.fontSize} onChange={(e) => set({ fontSize: Number(e.target.value) as TemplateDesign['fontSize'] })} className={underlineInput}>
            <option value={12}>Nhỏ (12px)</option>
            <option value={13}>Vừa (13px)</option>
            <option value={14}>Lớn (14px)</option>
          </select>
        </label>
      </div>

      <fieldset>
        <legend className={fieldLabel}>Ảnh ứng viên</legend>
        <div className="mt-2 flex flex-wrap gap-2">
          {PHOTOS.map((p) => (
            <button key={p.value} type="button" aria-pressed={design.photo === p.value} onClick={() => set({ photo: p.value })} className={pill(design.photo === p.value)}>
              {p.label}
            </button>
          ))}
        </div>
        <label className="mt-3 inline-flex cursor-pointer items-center gap-2 text-sm text-ink">
          <input type="checkbox" className="accent-brand" checked={design.showDob} onChange={(e) => set({ showDob: e.target.checked })} />
          Có dòng ngày sinh
        </label>
      </fieldset>

      <fieldset>
        <legend className={fieldLabel}>Các mục và thứ tự</legend>
        <p className="mt-1 text-[11px] leading-5 text-slate-500">
          Bỏ chọn để ẩn mục. Kéo biểu tượng ⋮⋮ (hoặc dùng mũi tên) để đổi thứ tự, sửa tên mục ngay trong ô.
          {design.layout === 'sidebar' && ' Đánh dấu "Cột bên" để đưa mục sang cột màu.'}
        </p>
        <ol className="mt-2 divide-y divide-border rounded-lg border border-border bg-white">
          {design.sections.map((s, i) => (
            <li
              key={s.key}
              onDragOver={(e) => {
                e.preventDefault();
                e.dataTransfer.dropEffect = 'move';
                if (overIndex !== i) setOverIndex(i);
              }}
              onDrop={(e) => {
                e.preventDefault();
                if (dragIndex !== null) moveTo(dragIndex, i);
                setDragIndex(null);
                setOverIndex(null);
              }}
              onDragEnd={() => {
                setDragIndex(null);
                setOverIndex(null);
              }}
              className={`flex items-center gap-2 px-2.5 py-2 transition-colors ${s.enabled ? '' : 'opacity-50'} ${
                dragIndex === i ? 'bg-slate-100' : ''
              } ${overIndex === i && dragIndex !== null && dragIndex !== i ? 'bg-brand-50 shadow-[inset_0_2px_0_0_var(--color-brand,#256b42)]' : ''}`}
            >
              <span
                draggable
                onDragStart={(e) => {
                  setDragIndex(i);
                  e.dataTransfer.effectAllowed = 'move';
                  e.dataTransfer.setData('text/plain', s.key);
                  const row = e.currentTarget.closest('li');
                  if (row) e.dataTransfer.setDragImage(row, 12, 12);
                }}
                className="shrink-0 cursor-grab text-slate-400 active:cursor-grabbing"
                title="Kéo để đổi thứ tự"
                aria-hidden="true"
              >
                <GripVertical size={14} />
              </span>
              <input
                type="checkbox"
                aria-label={`Hiện mục ${s.title}`}
                className="accent-brand"
                checked={s.enabled}
                onChange={(e) => setSection(i, { enabled: e.target.checked })}
              />
              <input
                value={s.title}
                maxLength={60}
                onChange={(e) => setSection(i, { title: e.target.value })}
                placeholder={SECTION_TITLES[lang][s.key]}
                aria-label={`Tên mục ${SECTION_TITLES[lang][s.key]}`}
                className="min-w-0 flex-1 border-0 border-b border-transparent bg-transparent px-0 py-0.5 text-sm text-ink focus:border-ink focus:outline-none focus:ring-0"
              />
              {design.layout === 'sidebar' && (
                <label className="inline-flex shrink-0 cursor-pointer items-center gap-1 text-[11px] text-slate-600">
                  <input type="checkbox" className="accent-brand" checked={s.side} disabled={!s.enabled} onChange={(e) => setSection(i, { side: e.target.checked })} />
                  Cột bên
                </label>
              )}
              <button type="button" aria-label="Đưa lên" disabled={i === 0} onClick={() => move(i, -1)} className="cursor-pointer p-1 text-slate-500 hover:text-ink disabled:opacity-30">
                <ArrowUp size={14} />
              </button>
              <button
                type="button"
                aria-label="Đưa xuống"
                disabled={i === design.sections.length - 1}
                onClick={() => move(i, 1)}
                className="cursor-pointer p-1 text-slate-500 hover:text-ink disabled:opacity-30"
              >
                <ArrowDown size={14} />
              </button>
            </li>
          ))}
        </ol>
      </fieldset>
    </div>
  );
}
