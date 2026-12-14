import { useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { useCandidateAi } from '../../../layouts/CandidateAiTasks';

const copy = {
  vi: {
    title: 'Soạn CV bằng AI',
    intro: 'AI viết nội dung CV từ hồ sơ nghề nghiệp, những gì bạn đã nhập bên dưới và ghi chú ở đây. Bạn xem lại rồi mới lưu.',
    notes: 'Kinh nghiệm, dự án, kỹ năng của bạn',
    notesPh: 'Ví dụ: Thực tập frontend 6 tháng tại công ty A, làm trang quản trị bằng React. Đồ án: website bán sách, dùng Spring Boot và PostgreSQL.',
    goal: 'Mục tiêu nghề nghiệp (không bắt buộc)',
    goalPh: 'Ví dụ: Frontend Developer tại công ty sản phẩm',
    run: 'Soạn CV',
    running: 'AI đang soạn CV…',
    wait: 'Có thể mất vài phút. Nếu bạn rời trang, CV soạn xong sẽ nằm trong mục CV của tôi.',
    needFacts: 'Ghi vài dòng về kinh nghiệm, dự án hoặc kỹ năng để AI không phải đoán.',
    busy: 'AI đang xử lý một tác vụ khác. Hãy đợi tác vụ đó xong.',
  },
  en: {
    title: 'Write this CV with AI',
    intro: 'AI writes the CV from your career profile, what you entered below and your notes here. You review it before saving.',
    notes: 'Your experience, projects and skills',
    notesPh: 'e.g. 6-month frontend internship at company A, built an admin site in React. Capstone: online bookshop with Spring Boot and PostgreSQL.',
    goal: 'Career goal (optional)',
    goalPh: 'e.g. Frontend Developer at a product company',
    run: 'Write CV',
    running: 'AI is writing your CV…',
    wait: 'This can take a few minutes. If you leave, the finished CV will be in My CVs.',
    needFacts: 'Add a few lines about your experience, projects or skills so the AI does not have to guess.',
    busy: 'AI is working on another task. Wait for it to finish.',
  },
};

const inputClass =
  'mt-1 w-full border-0 border-b border-slate-300 bg-transparent px-0 py-2 text-[15px] text-ink placeholder:text-slate-400 focus:border-ink focus:outline-none focus:ring-0';

/** Soạn cả CV bằng AI (POST /resumes/build); chỉ hiện khi tạo CV mới. */
export function AiBuildPanel({
  lang,
  hasFacts,
  building,
  error,
  onBuild,
}: {
  lang: 'vi' | 'en';
  /** Form đã có kinh nghiệm, học vấn, dự án hoặc kỹ năng. */
  hasFacts: boolean;
  building: boolean;
  error?: string;
  onBuild: (input: { notes: string; careerGoal: string }) => void;
}) {
  const c = copy[lang];
  const { busy } = useCandidateAi();
  const [open, setOpen] = useState(false);
  const [notes, setNotes] = useState('');
  const [careerGoal, setCareerGoal] = useState('');
  const ready = hasFacts || notes.trim().length >= 20;

  return (
    <section className="mt-6 border-y border-border">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="flex w-full cursor-pointer items-center justify-between gap-4 py-4 text-left text-[15px] text-brand"
      >
        {c.title}
        <ChevronDown size={16} aria-hidden="true" className={`shrink-0 text-slate-400 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && (
        <div className="max-w-[48rem] pb-6">
          <p className="text-sm leading-6 text-slate-600">{c.intro}</p>
          <label className="mt-5 block text-[13px] text-slate-500">
            {c.notes}
            <textarea rows={4} maxLength={10_000} value={notes} disabled={building} placeholder={c.notesPh} onChange={(e) => setNotes(e.target.value)} className={inputClass} />
          </label>
          <label className="mt-4 block text-[13px] text-slate-500">
            {c.goal}
            <input maxLength={500} value={careerGoal} disabled={building} placeholder={c.goalPh} onChange={(e) => setCareerGoal(e.target.value)} className={inputClass} />
          </label>
          <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-2">
            <button
              type="button"
              onClick={() => onBuild({ notes: notes.trim(), careerGoal: careerGoal.trim() })}
              disabled={building || busy || !ready}
              className="inline-flex min-h-11 cursor-pointer items-center justify-center rounded-full bg-ink px-6 py-2.5 text-sm font-medium text-white transition-colors hover:bg-brand-800 disabled:pointer-events-none disabled:opacity-50"
            >
              {building ? c.running : c.run}
            </button>
            <p role="status" className="min-w-0 flex-1 text-[13px] leading-5 text-slate-500">
              {building ? c.wait : busy ? c.busy : ready ? '' : c.needFacts}
            </p>
          </div>
          {error && <p role="alert" className="mt-3 whitespace-pre-line text-sm text-danger">{error}</p>}
        </div>
      )}
    </section>
  );
}
