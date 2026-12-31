import { forwardRef, useState, type Ref } from 'react';
import { Link } from 'react-router-dom';
import { Check, Copy, Download, ListOrdered, Mail, PenLine, Printer, Wand2 } from 'lucide-react';
import type { ApplicationContentType, ApplicationLanguage } from '../../../types/domain';
import { countWords } from '../../../services/applicationService';
import { useTranslation } from '../../../i18n';

interface ApplicationEditorProps {
  contentType: ApplicationContentType;
  language: ApplicationLanguage;
  subject: string;
  subjectRef?: Ref<HTMLInputElement>;
  content: string;
  onChangeSubject: (subject: string) => void;
  onChangeContent: (content: string) => void;
  /** Used to fill the starter outline. */
  jobTitle?: string;
  company?: string;
  candidateName?: string;
  /** Link to the CV–job fit analysis for the current selection. */
  fitHref?: string;
  disabled?: boolean;
}

const copy = {
  vi: {
    subject: 'Tiêu đề:',
    subjectPlaceholder: 'VD: Ứng tuyển vị trí Frontend Developer – Nguyễn Văn A',
    body: 'Viết thư của bạn',
    letterPlaceholder: 'Kính gửi Anh/Chị phụ trách tuyển dụng,\n\nViết thư của bạn ở đây…',
    emailPlaceholder: 'Kính gửi Anh/Chị,\n\nViết email ứng tuyển của bạn ở đây…',
    words: (n: number) => `${n} từ`,
    target: (min: number, max: number) => `nên ${min}–${max} từ`,
    tooShort: 'hơi ngắn',
    tooLong: 'hơi dài',
    good: 'độ dài vừa',
    outline: 'Gợi ý bố cục',
    hideOutline: 'Ẩn gợi ý',
    insertOutline: 'Chèn khung thư mẫu',
    outlineSteps: {
      cover_letter: [
        ['Lời chào', 'Gửi đúng người hoặc “Anh/Chị phụ trách tuyển dụng”.'],
        ['Mở đầu', 'Vị trí bạn ứng tuyển và vì sao bạn quan tâm đến công ty.'],
        ['Kinh nghiệm phù hợp', '2–3 việc thật trong CV khớp với yêu cầu của tin, có kết quả cụ thể.'],
        ['Vì sao là bạn', 'Điều bạn mang lại cho nhóm, gắn với mô tả công việc.'],
        ['Kết thư', 'Mong muốn được phỏng vấn, cảm ơn, ký tên và thông tin liên hệ.'],
      ],
      application_email: [
        ['Tiêu đề', 'Vị trí + họ tên, để nhà tuyển dụng tìm lại dễ.'],
        ['Lời chào', 'Ngắn gọn, lịch sự.'],
        ['Giới thiệu', 'Bạn là ai và ứng tuyển vị trí nào.'],
        ['Điểm nổi bật', '1–2 câu về kinh nghiệm khớp nhất với tin.'],
        ['Đính kèm & kết', 'Nhắc CV đính kèm, cảm ơn, ký tên.'],
      ],
    } as Record<string, string[][]>,
    copy: 'Sao chép',
    copied: 'Đã sao chép',
    txt: 'Tải .txt',
    print: 'In / lưu PDF',
    mail: 'Mở email',
    to: 'Gửi tới',
    recruiter: 'Bộ phận tuyển dụng',
    fit: 'Xem độ phù hợp CV – công việc',
    subjectLabel: 'Tiêu đề',
  },
  en: {
    subject: 'Email subject',
    subjectPlaceholder: 'e.g. Application for Frontend Developer – Jane Doe',
    body: 'Content',
    letterPlaceholder: 'Dear Hiring Manager,\n\nWrite your letter here…',
    emailPlaceholder: 'Dear Hiring Team,\n\nWrite your application email here…',
    words: (n: number) => `${n} words`,
    target: (min: number, max: number) => `aim for ${min}–${max}`,
    tooShort: 'a bit short',
    tooLong: 'a bit long',
    good: 'good length',
    outline: 'Suggested outline',
    hideOutline: 'Hide outline',
    insertOutline: 'Insert starter outline',
    outlineSteps: {
      cover_letter: [
        ['Greeting', 'Address the right person, or “Dear Hiring Manager”.'],
        ['Opening', 'The role you are applying for and why the company interests you.'],
        ['Relevant experience', '2–3 real items from your CV that match the job, with concrete results.'],
        ['Why you', 'What you bring to the team, tied to the job description.'],
        ['Closing', 'Ask for an interview, thank them, sign with your contact details.'],
      ],
      application_email: [
        ['Subject', 'Role + your name, so it is easy to find.'],
        ['Greeting', 'Short and polite.'],
        ['Introduction', 'Who you are and which role you are applying for.'],
        ['Highlight', '1–2 sentences on your most relevant experience.'],
        ['Attachment & close', 'Mention the attached CV, thank them, sign off.'],
      ],
    } as Record<string, string[][]>,
    copy: 'Copy',
    copied: 'Copied',
    txt: 'Download .txt',
    print: 'Print / save PDF',
    mail: 'Open in email app',
    to: 'To',
    recruiter: 'Hiring team',
    fit: 'View CV–job fit',
    subjectLabel: 'Subject',
  },
};

const LENGTH_TARGET: Record<string, [number, number]> = {
  cover_letter: [200, 350],
  application_email: [80, 160],
};

function starterOutline(
  type: ApplicationContentType,
  english: boolean,
  job?: string,
  company?: string,
  name?: string,
) {
  const role = job || (english ? '[position]' : '[vị trí]');
  const org = company || (english ? '[company]' : '[công ty]');
  const me = name || (english ? '[Your name]' : '[Họ tên]');
  if (english) {
    return type === 'application_email'
      ? `Dear Hiring Team at ${org},\n\nMy name is ${me} and I would like to apply for the ${role} position.\n\n[1–2 sentences on your most relevant experience]\n\nPlease find my CV attached. Thank you for your time and consideration.\n\nBest regards,\n${me}\n[Phone] · [Email]`
      : `Dear Hiring Manager,\n\nI am writing to apply for the ${role} position at ${org}. [Why this company and role interest you]\n\n[Experience 1 from your CV that matches a requirement, with a result]\n\n[Experience 2 / a project that shows a required skill]\n\n[What you would bring to the team]\n\nI would welcome the chance to discuss how I can contribute. Thank you for your consideration.\n\nSincerely,\n${me}\n[Phone] · [Email]`;
  }
  return type === 'application_email'
    ? `Kính gửi Anh/Chị phụ trách tuyển dụng ${org},\n\nTôi là ${me}, xin ứng tuyển vị trí ${role}.\n\n[1–2 câu về kinh nghiệm phù hợp nhất với vị trí]\n\nTôi xin gửi kèm CV để Anh/Chị tham khảo. Cảm ơn Anh/Chị đã dành thời gian.\n\nTrân trọng,\n${me}\n[Số điện thoại] · [Email]`
    : `Kính gửi Anh/Chị phụ trách tuyển dụng,\n\nTôi viết thư này để ứng tuyển vị trí ${role} tại ${org}. [Vì sao bạn quan tâm đến công ty và vị trí]\n\n[Kinh nghiệm 1 trong CV khớp với yêu cầu, kèm kết quả]\n\n[Kinh nghiệm 2 / dự án thể hiện kỹ năng được yêu cầu]\n\n[Điều bạn có thể đóng góp cho nhóm]\n\nTôi rất mong có cơ hội được trao đổi thêm. Cảm ơn Anh/Chị đã xem xét hồ sơ.\n\nTrân trọng,\n${me}\n[Số điện thoại] · [Email]`;
}

const ghostBtn =
  'inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-[13px] transition-colors duration-150 hover:bg-ink/[0.05] hover:text-ink disabled:pointer-events-none disabled:opacity-40 cursor-pointer';

const textLink =
  'inline-flex items-center gap-1 border-b border-current pb-px text-[13px] transition-colors duration-150 hover:text-brand disabled:pointer-events-none disabled:opacity-40 cursor-pointer';

/** Where the candidate writes their own letter or email. The textarea ref lets the page jump to a fix. */
export const ApplicationEditor = forwardRef<HTMLTextAreaElement, ApplicationEditorProps>(function ApplicationEditor(
  {
    contentType,
    language,
    subject,
    subjectRef,
    content,
    onChangeSubject,
    onChangeContent,
    jobTitle,
    company,
    candidateName,
    fitHref,
    disabled,
  },
  ref,
) {
  const { isVietnamese } = useTranslation();
  const c = isVietnamese ? copy.vi : copy.en;
  const [showOutline, setShowOutline] = useState(false);
  const [copied, setCopied] = useState(false);

  const isEmail = contentType === 'application_email';
  const words = countWords(content);
  const [min, max] = LENGTH_TARGET[contentType] ?? LENGTH_TARGET.cover_letter;
  const lengthState = words === 0 ? '' : words < min ? c.tooShort : words > max ? c.tooLong : c.good;
  const fullText = isEmail && subject.trim() ? `${c.subjectLabel}: ${subject.trim()}\n\n${content}` : content;
  const fileName = [jobTitle, company].filter(Boolean).join('-').replace(/\s+/g, '-').toLowerCase() || 'thu-ung-tuyen';

  const handleCopy = () => {
    void navigator.clipboard?.writeText(fullText);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleDownload = () => {
    const blob = new Blob([fullText], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${fileName}.txt`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const handlePrint = () => {
    const win = window.open('', '_blank');
    if (!win) return;
    const escape = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    win.document.write(`<!DOCTYPE html><html><head><title>${escape(fileName)}</title><style>
      body{font-family:'Be Vietnam Pro',-apple-system,'Segoe UI',Roboto,Arial,sans-serif;padding:48px 64px;color:#17201c;line-height:1.65;font-size:12.5pt;max-width:780px;margin:0 auto}
      .subject{font-weight:500;margin-bottom:20px}.content{white-space:pre-wrap}@media print{body{padding:0}}
    </style></head><body>
      ${isEmail && subject.trim() ? `<div class="subject">${escape(c.subjectLabel)}: ${escape(subject.trim())}</div>` : ''}
      <div class="content">${escape(content)}</div>
      <script>window.onload=function(){window.print()}</script>
    </body></html>`);
    win.document.close();
  };

  const handleMail = () => {
    window.open(`mailto:?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(content)}`, '_blank');
  };

  const outline = c.outlineSteps[contentType] ?? c.outlineSteps.cover_letter;

  return (
    <div>
      {/* Thanh công cụ phía trên tờ thư */}
      <div className="mt-6 flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
        <label htmlFor="app-body" className="inline-flex items-center gap-2 text-[15px] font-medium text-ink">
          <PenLine size={16} className="text-brand" aria-hidden="true" />
          {c.body}
        </label>
        <div className="flex flex-wrap items-center gap-2">
          {!content.trim() && (
            <button
              type="button"
              disabled={disabled}
              onClick={() => onChangeContent(starterOutline(contentType, !isVietnamese, jobTitle, company, candidateName))}
              className="inline-flex h-8 items-center gap-1.5 rounded-full bg-ink px-3.5 text-[13px] text-white transition-colors hover:bg-brand disabled:opacity-50"
            >
              <Wand2 size={13} aria-hidden="true" />
              {c.insertOutline}
            </button>
          )}
          <button
            type="button"
            onClick={() => setShowOutline((v) => !v)}
            aria-expanded={showOutline}
            className={`inline-flex h-8 items-center gap-1.5 rounded-full border px-3.5 text-[13px] transition-colors ${showOutline ? 'border-brand/40 bg-brand/[0.06] text-brand' : 'border-ink/15 bg-white text-ink hover:border-ink/40'}`}
          >
            <ListOrdered size={13} aria-hidden="true" />
            {showOutline ? c.hideOutline : c.outline}
          </button>
        </div>
      </div>

      {showOutline && (
        <ol className="mt-3 grid gap-x-8 rounded-xl bg-white/60 px-5 py-1 ring-1 ring-ink/[0.06] sm:grid-cols-2">
          {outline.map(([name, desc], i) => (
            <li key={name} className="flex gap-3 border-b border-ink/[0.06] py-2.5 last:border-b-0 sm:[&:nth-last-child(2)]:border-b-0">
              <span className="pt-0.5 text-xs tabular-nums text-brand">{String(i + 1).padStart(2, '0')}</span>
              <span className="text-[13px] leading-5">
                <span className="text-ink">{name}.</span> <span className="text-slate-600">{desc}</span>
              </span>
            </li>
          ))}
        </ol>
      )}

      {/* Tờ thư: nền trắng, viền mảnh, bóng rất nhẹ */}
      <div className="mt-3 rounded-xl bg-white shadow-[0_1px_0_rgba(20,35,30,0.04),0_12px_32px_-20px_rgba(20,35,30,0.25)] ring-1 ring-ink/[0.08] transition-shadow focus-within:ring-brand/40">
        {isEmail && (
          <div className="px-6 sm:px-12">
            {(company || jobTitle) && (
              <div className="flex items-baseline gap-4 border-b border-ink/[0.07] py-3.5 text-[14px]">
                <span className="w-16 shrink-0 text-slate-400">{c.to}</span>
                <span className="min-w-0 truncate text-slate-700">
                  {c.recruiter}
                  {company ? ` · ${company}` : ''}
                </span>
              </div>
            )}
            <div className="flex items-baseline gap-4 border-b border-ink/[0.07]">
              <label htmlFor="app-subject" className="w-16 shrink-0 text-[14px] text-slate-400">
                {c.subjectLabel}
              </label>
              <input
                id="app-subject"
                ref={subjectRef}
                type="text"
                value={subject}
                maxLength={300}
                disabled={disabled}
                onChange={(e) => onChangeSubject(e.target.value)}
                placeholder={c.subjectPlaceholder}
                className="h-12 w-full min-w-0 border-0 bg-transparent text-[15px] font-medium text-ink outline-none placeholder:font-normal placeholder:text-slate-400"
              />
            </div>
          </div>
        )}

        <textarea
          id="app-body"
          ref={ref}
          rows={18}
          value={content}
          disabled={disabled}
          lang={language === 'English' ? 'en' : 'vi'}
          spellCheck
          onChange={(e) => onChangeContent(e.target.value)}
          placeholder={isEmail ? c.emailPlaceholder : c.letterPlaceholder}
          className="block min-h-[clamp(24rem,60vh,42rem)] w-full resize-y rounded-xl border-0 bg-transparent px-6 py-7 text-[clamp(1rem,1.15vw,1.0625rem)] leading-[1.9] text-ink outline-none placeholder:text-slate-400 disabled:opacity-60 selection:bg-brand-100 sm:px-12 sm:py-10"
        />
      </div>

      {/* Dưới tờ thư: độ dài bên trái, xuất thư bên phải */}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-x-8 gap-y-3">
        <div className="flex items-center gap-3 text-[13px]">
          <div className="relative h-1 w-28 rounded-full bg-ink/10" aria-hidden="true">
            <div
              className="absolute inset-y-0 rounded-full bg-brand-200"
              style={{ left: `${(min / (max * 1.3)) * 100}%`, width: `${((max - min) / (max * 1.3)) * 100}%` }}
            />
            <div
              className={`absolute inset-y-0 rounded-full ${lengthState === c.good ? 'bg-brand' : words === 0 ? 'bg-transparent' : 'bg-amber-600'}`}
              style={{ width: `${Math.min(100, (words / (max * 1.3)) * 100)}%` }}
            />
          </div>
          <p className="tabular-nums text-slate-500">
            <span className="text-ink">{c.words(words)}</span>
            <span className="mx-1.5 text-slate-300">/</span>
            {c.target(min, max)}
            {lengthState && (
              <span className={`ml-2 ${lengthState === c.good ? 'text-brand' : 'text-amber-700'}`}>{lengthState}</span>
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1">
          <button type="button" onClick={handleCopy} disabled={!content.trim()} className={`${ghostBtn} ${copied ? 'text-brand' : 'text-slate-700'}`}>
            {copied ? <Check size={14} aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />}
            {copied ? c.copied : c.copy}
          </button>
          <button type="button" onClick={handleDownload} disabled={!content.trim()} className={`${ghostBtn} text-slate-700`}>
            <Download size={14} aria-hidden="true" />
            {c.txt}
          </button>
          <button type="button" onClick={handlePrint} disabled={!content.trim()} className={`${ghostBtn} text-slate-700`}>
            <Printer size={14} aria-hidden="true" />
            {c.print}
          </button>
          {isEmail && (
            <button type="button" onClick={handleMail} disabled={!content.trim()} className={`${ghostBtn} text-slate-700`}>
              <Mail size={14} aria-hidden="true" />
              {c.mail}
            </button>
          )}
        </div>
      </div>

      {fitHref && (
        <Link to={fitHref} className={`${textLink} mt-3 text-ink`}>
          {c.fit}
        </Link>
      )}
    </div>
  );
});
