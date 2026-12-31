import { useEffect, useState } from 'react';
import { Info, X } from 'lucide-react';
import type { SkillItem } from '../../types/domain';

/**
 * Thang mức kỹ năng L0–L4 dùng chung (trình tạo CV, so khớp CV, đánh giá kỹ năng).
 * L0 = chưa có kỹ năng; L1–L4 tương ứng Beginner → Expert đang lưu trong CV.
 */
export const SKILL_LEVELS = [
  {
    level: 0,
    code: 'L0',
    label: 'No experience',
    desc: 'Chưa học hoặc mới chỉ nghe qua.',
    evidence: 'Không có dự án hay bài tập nào dùng kỹ năng này.',
    descEn: 'You have not learned this skill yet or have only heard of it.',
    evidenceEn: 'No projects or exercises using this skill yet.',
  },
  {
    level: 1,
    code: 'L1',
    label: 'Beginner',
    desc: 'Hiểu khái niệm, làm được bài tập hoặc ví dụ theo hướng dẫn.',
    evidence: 'Khoá học, bài tập lớn, dự án môn học.',
    descEn: 'You understand the basics and can complete guided exercises.',
    evidenceEn: 'Courses, assignments or coursework projects.',
  },
  {
    level: 2,
    code: 'L2',
    label: 'Intermediate',
    desc: 'Tự làm được việc đơn giản trong dự án thật, vẫn cần người review.',
    evidence: 'Thực tập hoặc dự án cá nhân có sản phẩm chạy được.',
    descEn: 'You can complete simple tasks in a real project and still need review.',
    evidenceEn: 'An internship or a working personal project.',
  },
  {
    level: 3,
    code: 'L3',
    label: 'Advanced',
    desc: 'Làm độc lập phần việc phức tạp, tự xử lý lỗi và tối ưu.',
    evidence: 'Từ 1–2 năm dùng trong công việc, có kết quả đo được.',
    descEn: 'You work independently on complex tasks, troubleshoot and optimize.',
    evidenceEn: 'Professional use with measurable results, typically over one to two years.',
  },
  {
    level: 4,
    code: 'L4',
    label: 'Expert',
    desc: 'Thiết kế giải pháp, đặt chuẩn cho nhóm và hướng dẫn người khác.',
    evidence: 'Dẫn dắt dự án, review code, đào tạo thành viên mới.',
    descEn: 'You design solutions, set standards for the team and mentor others.',
    evidenceEn: 'Leading projects, reviewing code or training new team members.',
  },
] as const;

export type SkillLevelNumber = 0 | 1 | 2 | 3 | 4;

export function SkillLevelPicker({ label, value, onChange, vietnamese = true, includeZero = false }: {
  label: string;
  value: SkillLevelNumber | undefined;
  onChange: (level: SkillLevelNumber) => void;
  vietnamese?: boolean;
  includeZero?: boolean;
}) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-1">
      {SKILL_LEVELS.slice(includeZero ? 0 : 1).map((level) => (
        <button
          key={level.code}
          type="button"
          aria-pressed={value === level.level}
          title={`${level.code} · ${level.label}: ${vietnamese ? level.desc : level.descEn}`}
          onClick={() => onChange(level.level)}
          className={`rounded-full border px-2.5 py-0.5 text-xs tabular-nums transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand ${
            value === level.level ? 'border-brand bg-brand text-white' : 'border-ink/15 text-slate-600 hover:border-ink hover:text-ink'
          }`}
        >
          {level.code} {level.label}
        </button>
      ))}
    </div>
  );
}

const ITEM_LEVELS: NonNullable<SkillItem['level']>[] = ['Beginner', 'Intermediate', 'Advanced', 'Expert'];

export const levelFromItem = (level?: SkillItem['level']): SkillLevelNumber =>
  (level ? ITEM_LEVELS.indexOf(level) + 1 : 0) as SkillLevelNumber;
export const itemFromLevel = (level: SkillLevelNumber): SkillItem['level'] =>
  level > 0 ? ITEM_LEVELS[level - 1] : undefined;
export const levelInfo = (level: number) => SKILL_LEVELS[Math.max(0, Math.min(4, Math.round(level)))];

/** Bảng rubric trong hộp thoại. `highlight`: tô đậm một mức (ví dụ mức JD yêu cầu). */
export function SkillRubricDialog({ open, onClose, highlight }: { open: boolean; onClose: () => void; highlight?: number[] }) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/45 p-4" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="skill-rubric-title"
        onClick={(e) => e.stopPropagation()}
        className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-canvas p-6 shadow-xl sm:p-8"
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-sm text-brand">Thang đánh giá</p>
            <h2 id="skill-rubric-title" className="mt-1 text-2xl font-light text-ink">Mức kỹ năng L0 – L4</h2>
          </div>
          <button type="button" onClick={onClose} aria-label="Đóng" className="rounded-full p-1.5 text-slate-500 hover:bg-ink/5 hover:text-ink">
            <X size={18} />
          </button>
        </div>
        <table className="mt-6 w-full border-collapse text-left text-sm">
          <thead>
            <tr className="border-b border-ink/40 text-[13px] text-slate-500">
              <th className="py-2 pr-4 font-normal">Mức</th>
              <th className="py-2 pr-4 font-normal">Bạn làm được gì</th>
              <th className="hidden py-2 font-normal sm:table-cell">Bằng chứng thường gặp</th>
            </tr>
          </thead>
          <tbody>
            {SKILL_LEVELS.map((row) => {
              const on = highlight?.includes(row.level);
              return (
                <tr key={row.code} className={`border-b border-ink/10 align-top ${on ? 'bg-brand/5' : ''}`}>
                  <td className="whitespace-nowrap py-3 pr-4">
                    <span className={`font-medium tabular-nums ${on ? 'text-brand' : 'text-ink'}`}>{row.code}</span>
                    <span className="block text-[13px] text-slate-600">{row.label}</span>
                  </td>
                  <td className="py-3 pr-4 leading-6 text-ink">{row.desc}</td>
                  <td className="hidden py-3 leading-6 text-slate-600 sm:table-cell">{row.evidence}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
        <p className="mt-4 text-[13px] leading-6 text-slate-500">
          Mức kỹ năng dùng để so khớp với JD và tạo bài đánh giá. Mức này không được in lên CV.
        </p>
      </div>
    </div>
  );
}

/** Nút "!" nhỏ mở bảng rubric. */
export function SkillRubricButton({ label = 'Xem thang mức kỹ năng', highlight, className = '', text }: { label?: string; highlight?: number[]; className?: string; text?: string }) {
  const [open, setOpen] = useState(false);
  if (text) {
    return (
      <>
        <button type="button" onClick={() => setOpen(true)} className={`inline-flex items-center gap-1.5 text-[13px] text-ink underline decoration-ink/30 underline-offset-4 transition-colors hover:text-brand ${className}`}>
          <Info size={13} aria-hidden="true" className="text-brand" />
          {text}
        </button>
        <SkillRubricDialog open={open} onClose={() => setOpen(false)} highlight={highlight} />
      </>
    );
  }
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={label}
        title={label}
        className={`inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-current text-slate-500 transition-colors hover:text-brand ${className}`}
      >
        <Info size={12} aria-hidden="true" />
      </button>
      <SkillRubricDialog open={open} onClose={() => setOpen(false)} highlight={highlight} />
    </>
  );
}
