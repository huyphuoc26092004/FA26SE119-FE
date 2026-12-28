import type { ReactNode, SelectHTMLAttributes } from 'react';
import { ChevronDown } from 'lucide-react';

/*
 * Khối dùng chung cho các trang vận hành của admin (Nhật ký hệ thống, Nhật ký kiểm toán,
 * Khóa học, Phân tích & thống kê): tiêu đề 2 dòng đậm, tab chia đều có số đếm,
 * ô lọc gạch chân có nhãn phía trên, bảng kẻ dòng và phân trang chữ.
 */

export const opsSelect =
  'w-full cursor-pointer appearance-none border-0 border-b border-slate-300 bg-transparent py-2.5 pl-1.5 pr-8 text-[15px] text-ink outline-none transition-colors focus:border-brand';
export const opsInput =
  'w-full border-0 border-b border-slate-300 bg-transparent px-0 py-2.5 text-[15px] text-ink outline-none placeholder:text-slate-500 transition-colors focus:border-brand';
export const opsOutlineButton =
  'inline-flex min-h-11 items-center justify-center rounded-full border border-slate-300 px-7 text-[15px] text-ink transition-colors hover:border-ink disabled:pointer-events-none disabled:text-slate-400 disabled:border-slate-200 cursor-pointer';
export const opsActionButton =
  'inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-[#256b42] px-7 text-[15px] font-semibold text-white transition-colors hover:bg-[#1c5534] disabled:pointer-events-none disabled:opacity-50 cursor-pointer whitespace-nowrap';
export const opsSectionTitle = 'text-lg font-semibold tracking-[-0.01em] text-ink';
export const opsTh = 'py-3 pr-6 text-[14px] font-normal text-slate-500 last:pr-0';
/** Ô bảng: không đặt màu chữ để tông trạng thái/hành động ghi đè được; màu mực lấy từ tbody. */
export const opsTd = 'py-4 pr-6 text-[15px] font-medium last:pr-0';

/** Tiêu đề trang: nhãn nhỏ, dòng 1 đậm màu mực, dòng 2 xám; vùng phải căn đáy. */
export function OpsHeadline({
  eyebrow,
  line1,
  line2,
  aside,
}: {
  eyebrow: ReactNode;
  line1: ReactNode;
  line2: ReactNode;
  aside?: ReactNode;
}) {
  return (
    <header>
      <p className="text-[13px] text-slate-600">{eyebrow}</p>
      <div className="mt-[clamp(1.25rem,2.5vw,2rem)] flex flex-wrap items-end justify-between gap-x-10 gap-y-5">
        <h1 className="min-w-0 text-[clamp(2.25rem,4vw,3.25rem)] font-semibold leading-[1.1] tracking-[-0.035em] text-ink">
          {line1}
          <span className="block text-slate-500">{line2}</span>
        </h1>
        {aside && <div className="flex shrink-0 items-end gap-4 pb-1">{aside}</div>}
      </div>
    </header>
  );
}

/** Tab chia đều bề ngang, kẻ trên; tab đang chọn kẻ xanh đậm. */
export function StatTabs<T extends string>({
  value,
  onChange,
  tabs,
  label = 'Nhóm',
}: {
  value: T;
  onChange: (value: T) => void;
  tabs: { value: T; label: ReactNode; sub?: ReactNode }[];
  label?: string;
}) {
  return (
    <div
      role="tablist"
      aria-label={label}
      className="grid grid-cols-2 gap-x-[clamp(1rem,1.5vw,1.5rem)] gap-y-4 sm:[grid-template-columns:repeat(var(--tab-count),minmax(0,1fr))]"
      style={{ ['--tab-count' as string]: tabs.length }}
    >
      {tabs.map((tab) => {
        const active = tab.value === value;
        return (
          <button
            key={tab.value}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(tab.value)}
            className={`min-w-0 border-t-2 pt-4 text-left transition-colors ${
              active ? 'border-brand' : 'border-slate-200 hover:border-slate-400'
            }`}
          >
            <span className={`block truncate text-[15px] ${active ? 'font-semibold text-brand' : 'text-slate-600'}`}>
              {tab.label}
            </span>
            {tab.sub !== undefined && (
              <span className="mt-1 block truncate text-[14px] text-slate-500">{tab.sub}</span>
            )}
          </button>
        );
      })}
    </div>
  );
}

/** Ô chọn gạch chân có mũi tên nhỏ bên phải. */
export function OpsSelect({ className = '', children, ...props }: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <span className="relative block">
      <select {...props} className={`${opsSelect} ${className}`}>
        {children}
      </select>
      <ChevronDown size={15} strokeWidth={1.6} aria-hidden="true" className="pointer-events-none absolute right-1 top-1/2 -translate-y-1/2 text-ink" />
    </span>
  );
}

/** Ô lọc: nhãn nhỏ phía trên, ô gạch chân. */
export function FilterField({ label, children }: { label: ReactNode; children: ReactNode }) {
  return (
    <label className="block min-w-0">
      <span className="block text-[14px] text-slate-500">{label}</span>
      <span className="mt-1.5 block">{children}</span>
    </label>
  );
}

/** Hàng ô lọc: ô đầu (tìm kiếm) rộng hơn, các ô còn lại chia đều. */
export function FilterGrid({ count, children }: { count: number; children: ReactNode }) {
  return (
    <div
      className="grid gap-x-[clamp(1.25rem,2vw,2.25rem)] gap-y-5 sm:grid-cols-2 lg:[grid-template-columns:var(--filter-cols)]"
      style={{ ['--filter-cols' as string]: `minmax(0,1.6fr) repeat(${Math.max(count - 1, 1)}, minmax(0,1fr))` }}
    >
      {children}
    </div>
  );
}

/** Phân trang chữ: Trang trước · Trang x/y · Trang sau. */
export function OpsPager({ page, pageCount, onChange }: { page: number; pageCount: number; onChange: (page: number) => void }) {
  if (pageCount <= 1) return null;
  return (
    <nav aria-label="Phân trang" className="flex items-center justify-end gap-[clamp(1.25rem,2.5vw,2.5rem)] pt-6 text-[15px]">
      <button
        type="button"
        className="font-medium text-brand transition-colors hover:text-brand-800 disabled:cursor-default disabled:text-brand/40"
        disabled={page <= 1}
        onClick={() => onChange(page - 1)}
      >
        Trang trước
      </button>
      <span className="tabular-nums text-slate-600">
        Trang {page}/{pageCount}
      </span>
      <button
        type="button"
        className="font-semibold text-brand transition-colors hover:text-brand-800 disabled:cursor-default disabled:font-medium disabled:text-brand/40"
        disabled={page >= pageCount}
        onClick={() => onChange(page + 1)}
      >
        Trang sau
      </button>
    </nav>
  );
}

/** Trạng thái rỗng giữa bảng. */
export function OpsEmpty({ title, detail }: { title: ReactNode; detail?: ReactNode }) {
  return (
    <div className="border-b border-border py-[clamp(3rem,6vw,5.5rem)] text-center">
      <p className="text-[17px] font-semibold text-ink">{title}</p>
      {detail && <p className="mt-2 text-[14px] text-slate-600">{detail}</p>}
    </div>
  );
}

/** Trạng thái chung của bản ghi nền (lập chỉ mục, thu thập, kho vector…). */
const STATUS: Record<string, { label: string; tone: string }> = {
  COMPLETED: { label: 'Hoàn tất', tone: 'text-brand' },
  SUCCESS: { label: 'Hoàn tất', tone: 'text-brand' },
  SUCCEEDED: { label: 'Hoàn tất', tone: 'text-brand' },
  DONE: { label: 'Hoàn tất', tone: 'text-brand' },
  INDEXED: { label: 'Đã lập chỉ mục', tone: 'text-brand' },
  READY: { label: 'Sẵn sàng', tone: 'text-brand' },
  ACTIVE: { label: 'Đang hoạt động', tone: 'text-brand' },
  PARTIAL: { label: 'Một phần', tone: 'text-[#8a6416]' },
  PARTIAL_SUCCESS: { label: 'Một phần', tone: 'text-[#8a6416]' },
  RUNNING: { label: 'Đang chạy', tone: 'text-ink' },
  PROCESSING: { label: 'Đang chạy', tone: 'text-ink' },
  IN_PROGRESS: { label: 'Đang chạy', tone: 'text-ink' },
  STARTED: { label: 'Đang chạy', tone: 'text-ink' },
  PENDING: { label: 'Chờ xử lý', tone: 'text-slate-500' },
  QUEUED: { label: 'Chờ xử lý', tone: 'text-slate-500' },
  FAILED: { label: 'Thất bại', tone: 'text-danger' },
  ERROR: { label: 'Lỗi', tone: 'text-danger' },
  CANCELLED: { label: 'Đã huỷ', tone: 'text-slate-500' },
  CANCELED: { label: 'Đã huỷ', tone: 'text-slate-500' },
  INACTIVE: { label: 'Ngừng hoạt động', tone: 'text-slate-500' },
};

export function statusInfo(raw: string) {
  const key = raw.trim().toUpperCase();
  return STATUS[key] ?? { label: raw, tone: 'text-ink' };
}
