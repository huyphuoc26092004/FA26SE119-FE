import { Check } from 'lucide-react';

export interface StepItem {
  id: string;
  title: string;
  /** Giá trị ngắn hiện dưới tiêu đề (điểm, số kỹ năng…). */
  value?: string;
  sub?: string;
  state: 'done' | 'current' | 'todo';
  tone?: 'good' | 'bad';
}

/**
 * Thanh bước 01–04 cùng kiểu với trang So khớp CV: mỗi ô có số thứ tự, tên bước và trạng thái,
 * bấm để cuộn tới mục tương ứng.
 */
export function StepStrip({ steps, label }: { steps: StepItem[]; label: string }) {
  return (
    <nav aria-label={label} className="mt-[clamp(2rem,4vw,2.5rem)] border-t border-ink">
      <ol className="grid sm:grid-cols-2 lg:grid-cols-4">
        {steps.map((step, i) => {
          const done = step.state === 'done';
          const current = step.state === 'current';
          return (
            <li
              key={step.id}
              className={`border-b border-border ${i > 0 ? 'lg:border-l' : ''} ${i % 2 === 1 ? 'sm:border-l' : ''}`}
            >
              <a
                href={`#${step.id}`}
                onClick={(e) => {
                  e.preventDefault();
                  document.getElementById(step.id)?.scrollIntoView({ behavior: 'smooth' });
                }}
                aria-current={current ? 'step' : undefined}
                className={`group relative flex h-full min-w-0 flex-col py-4 pr-4 transition-colors hover:bg-ink/[0.02] ${i > 0 ? 'lg:pl-5' : ''} ${i % 2 === 1 ? 'sm:pl-5' : ''}`}
              >
                <span className="flex items-center gap-2 text-xs tabular-nums">
                  <span
                    className={`grid h-5 w-5 place-items-center rounded-full border text-[10px] ${
                      done ? 'border-brand bg-brand text-white' : current ? 'border-brand text-brand' : 'border-slate-300 text-slate-500'
                    }`}
                  >
                    {done ? <Check size={11} aria-hidden="true" /> : i + 1}
                  </span>
                  <span className={done || current ? 'text-brand' : 'text-slate-500'}>{String(i + 1).padStart(2, '0')}</span>
                </span>
                <span className={`mt-1.5 block text-[15px] ${current ? 'font-medium text-ink' : 'text-slate-700'}`}>{step.title}</span>
                {step.value && (
                  <span
                    className={`mt-0.5 block truncate text-sm tabular-nums ${
                      step.tone === 'good' ? 'text-brand' : step.tone === 'bad' ? 'text-danger' : done ? 'text-ink' : 'text-slate-500'
                    }`}
                  >
                    {step.value}
                  </span>
                )}
                {step.sub && <span className="mt-0.5 block truncate text-[12px] text-slate-500">{step.sub}</span>}
                {current && <span aria-hidden="true" className="absolute inset-x-0 -bottom-px h-[2px] bg-brand" />}
              </a>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
