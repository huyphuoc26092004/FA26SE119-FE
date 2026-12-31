import { useUnsavedNavigation } from '../../utils/useUnsavedNavigation';
import { dialogs } from '../../app/notifications';
import { Suspense, useDeferredValue, useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react';
import { ArrowLeft, ArrowRight, ChevronDown, Plus, X } from 'lucide-react';
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AI_QUEUE_MUTATION, useCandidateAi } from '../../layouts/CandidateAiTasks';
import {
  createResume,
  generateTailoredResume,
  getGeneration,
  getGenerationCandidate,
  getJobById,
  getResumeById,
  getResumeTemplates,
  getGuestResumeTemplates,
  getLocalResumeTemplates,
  previewResumeTemplate,
  updateResume,
  usesServerTemplatePreview,
  type CvTemplate,
} from '../../services/candidateService';
import { toIsoDate, toLanguageCode } from '../../services/candidateMappers';
import { authErrorMessage } from '../../services/authService';
import type {
  AwardItem,
  CertificationItem,
  EducationItem,
  LanguageItem,
  ProjectItem,
  Resume,
  WorkExperience,
} from '../../types/domain';
import { ErrorState, Loading } from '../../components/ui';
import { ResumePaper } from '../../components/resume/ResumePaper';
import { TemplateLockBadge, TemplatePlanBadge, TemplatePlanNotice } from '../../components/resume/TemplatePlanNotice';
import { renderTemplateWithResume, SKILL_GROUPS } from '../../utils/resumeTemplateRender';
import { useTranslation } from '../../i18n';
import { AiSuggest, StepTipsPanel } from './resume-builder/BuilderAssist';
import { STEP_TIPS, stepChecks, type BuilderStep } from './resume-builder/builderTips';
import { missingIdentity as missingIdentityOf, useCvIdentity } from '../../services/cvIdentity';
import { ProfileIdentityNotice } from '../../components/resume/ProfileIdentityNotice';
import { ContactFields, emailError, phoneError } from './resume-builder/ContactFields';
import { ResumePhotoField } from './resume-builder/ResumePhotoField';
import { SkillLevelEditor, SkillSuggestions } from './resume-builder/SkillLevelEditor';
import { getDocumentTemplateFields, openResumeWord, previewPowerPoint, previewResumeWord, readResumeWordFields, saveResumeWord, type PdfEditFormat } from '../../services/resumeWordService';
import { PowerPointFieldsForm } from './resume-builder/PowerPointFieldsForm';
import { CustomListInput } from './resume-builder/CustomListInput';
import { columnKey, type ListColumn } from '../../components/resume/customListFields';
import { groupTemplateFields, importedHtmlTemplateFields } from './resume-builder/templateFormFields';
import { listColumns } from '../../components/resume/powerPointFields';
import { readJdReview, type JdReview } from './resume-builder/jdSkills';
import { dedupeSkills, extractSkills, sameSkill } from '../../utils/skillTools';
import { lazyDocument } from '../../components/resume/lazyDocument';
import { rememberResumeTargetJob } from '../../utils/resumeTargetJob';

const WordDocumentEditor = lazyDocument(() => import('../../components/resume/EditableCvDocument'));
const WordDocumentPreview = lazyDocument(() => import('../../components/resume/WordDocumentPreview'));

// Short page-only strings that have no i18n key yet.
const copy = {
  vi: {
    back: 'CV của tôi',
    newLabel: 'Tạo CV mới',
    editLabel: 'Chỉnh sửa CV',
    cvName: 'Tên CV',
    cvNamePlaceholder: 'Ví dụ: CV Frontend Developer',
    cvLanguage: 'Ngôn ngữ CV',
    sections: 'Các mục trong CV',
    saveDraft: 'Lưu nháp',
    save: 'Lưu CV',
    saving: 'Đang lưu…',
    saved: 'Đã lưu nháp.',
    unsaved: 'Có thay đổi chưa lưu',
    completeness: 'Độ hoàn thiện',
    edit: 'Chỉnh sửa',
    preview: 'Xem trước',
    template: 'Mẫu',
    changeTemplate: 'Đổi mẫu',
    localTemplateDefaultPdf: 'Mẫu xem trước có sẵn. PDF sẽ dùng bố cục mặc định.',
    localTemplateSavedPdf: 'Mẫu này chỉ để xem trước. PDF dùng mẫu đã lưu trong CV.',
    pages: (n: number) => `${n} trang A4`,
    next: (label: string) => `Tiếp: ${label}`,
    prev: 'Quay lại',
    finish: 'Hoàn tất & lưu CV',
    guestSave: 'Đăng ký để lưu và tải PDF',
    guestNote: 'Bản dùng thử chỉ xem trước, không tải về được.',
    guestTemplate: 'Đăng ký để dùng thêm mẫu',
    loadError: 'Không tải được CV hoặc mẫu CV.',
    saveError: 'Không lưu được CV.',
    noTemplates: 'Chưa có mẫu CV nào đang bật. Hãy nhờ quản trị viên bật ít nhất một mẫu.',
    remove: 'Xoá',
    untitled: '(Chưa đặt tên)',
    present: 'Hiện tại',
    namePlaceholder: 'Họ và tên',
    steps: {
      personal: 'Liên hệ',
      summary: 'Tóm tắt',
      experience: 'Kinh nghiệm',
      education: 'Học vấn',
      skills: 'Kỹ năng',
      projects: 'Dự án',
      certifications: 'Chứng chỉ',
      finish: 'Hoàn tất',
    },
    hints: {
      personal: 'Thêm thông tin liên hệ cập nhật để nhà tuyển dụng và nhà chiêu mộ dễ dàng liên lạc với bạn.',
      summary: '2–4 câu tóm tắt bạn là ai, thế mạnh chính và mục tiêu nghề nghiệp.',
      experience: 'Bắt đầu từ công việc gần nhất. Trong ô Mô tả, mỗi dòng là một gạch đầu dòng.',
      education: 'Trường, bằng cấp và chuyên ngành. GPA có thể bỏ trống.',
      skills: 'Gõ kỹ năng rồi nhấn Enter. Nên có 6–12 kỹ năng sát với vị trí ứng tuyển.',
      projects: 'Dự án cá nhân, đồ án hoặc dự án ở công ty mà bạn muốn nêu bật.',
      certifications: 'Chứng chỉ và giải thưởng, nếu có.',
      finish: 'Thêm dự án, chứng chỉ hoặc giải thưởng nếu có, rồi lưu CV.',
    },
    f: {
      position: 'Vị trí mong muốn',
      positionPh: 'Frontend Developer',
      fullName: 'Họ và tên',
      email: 'Email',
      phone: 'Số điện thoại',
      location: 'Địa chỉ',
      locationPh: 'TP. Hồ Chí Minh',
      website: 'Website',
      linkedin: 'LinkedIn',
      github: 'GitHub',
      summary: 'Giới thiệu bản thân',
      chars: (n: number) => `${n} ký tự`,
      role: 'Chức danh',
      company: 'Công ty',
      expLocation: 'Địa điểm',
      start: 'Bắt đầu',
      end: 'Kết thúc',
      datePh: 'MM/YYYY',
      current: 'Tôi đang làm ở đây',
      description: 'Mô tả',
      highlights: 'Điểm nổi bật (mỗi dòng một ý)',
      addExperience: 'Thêm kinh nghiệm',
      school: 'Trường (không bắt buộc)',
      degree: 'Bằng cấp',
      degreePh: 'Cử nhân',
      field: 'Chuyên ngành',
      gpa: 'GPA',
      addEducation: 'Thêm học vấn',
      skills: 'Kỹ năng',
      skillPh: 'React, TypeScript…',
      gitSkillNote: 'Khi liệt kê Git, hãy ghi rõ GitHub hoặc GitLab nếu bạn đã dùng nền tảng đó để hệ thống đối chiếu đúng yêu cầu tuyển dụng.',
      add: 'Thêm',
      languages: 'Ngoại ngữ',
      langName: 'Ngôn ngữ',
      langLevel: 'Chứng chỉ, điểm hoặc trình độ',
      langLevelPh: 'IELTS 7.0',
      addLanguage: 'Thêm ngoại ngữ',
      projectName: 'Tên dự án',
      projectRole: 'Vai trò',
      tech: 'Công nghệ (cách nhau bởi dấu phẩy)',
      link: 'Đường dẫn',
      addProject: 'Thêm dự án',
      certName: 'Tên chứng chỉ',
      issuer: 'Đơn vị cấp',
      date: 'Thời gian',
      addCert: 'Thêm chứng chỉ',
      awards: 'Giải thưởng',
      awardTitle: 'Tên giải thưởng',
      year: 'Năm',
      addAward: 'Thêm giải thưởng',
    },
  },
  en: {
    back: 'My CVs',
    newLabel: 'New CV',
    editLabel: 'Edit CV',
    cvName: 'CV name',
    cvNamePlaceholder: 'e.g. Frontend Developer CV',
    cvLanguage: 'CV language',
    sections: 'CV sections',
    saveDraft: 'Save draft',
    save: 'Save CV',
    saving: 'Saving…',
    saved: 'Draft saved.',
    unsaved: 'Unsaved changes',
    completeness: 'Completeness',
    edit: 'Edit',
    preview: 'Preview',
    template: 'Template',
    changeTemplate: 'Change template',
    localTemplateDefaultPdf: 'Built-in preview template. The PDF will use the default layout.',
    localTemplateSavedPdf: 'This template is for preview only. The PDF uses the saved CV template.',
    pages: (n: number) => `${n} A4 page${n > 1 ? 's' : ''}`,
    next: (label: string) => `Next: ${label}`,
    prev: 'Back',
    finish: 'Finish & save CV',
    guestSave: 'Sign up to save & get PDF',
    guestNote: 'The trial is preview only; downloads need an account.',
    guestTemplate: 'Sign up for more templates',
    loadError: 'Could not load the CV or templates.',
    saveError: 'Could not save the CV.',
    noTemplates: 'No CV templates are enabled. Ask an admin to enable at least one.',
    remove: 'Remove',
    untitled: '(Untitled)',
    present: 'Present',
    namePlaceholder: 'Your name',
    steps: {
      personal: 'Contact',
      summary: 'Summary',
      experience: 'Experience',
      education: 'Education',
      skills: 'Skills',
      projects: 'Projects',
      certifications: 'Certifications',
      finish: 'Finish',
    },
    hints: {
      personal: 'Add up-to-date contact details so employers and recruiters can easily reach you.',
      summary: '2–4 sentences on who you are, your main strengths and your goal.',
      experience: 'Start with your latest job. Each line in Description becomes a bullet.',
      education: 'School, degree and major. GPA is optional.',
      skills: 'Type a skill and press Enter. Aim for 6–12 skills that fit the role.',
      projects: 'Personal, school or work projects worth showing.',
      certifications: 'Certificates and awards, if any.',
      finish: 'Add projects, certificates or awards if you have them, then save your CV.',
    },
    f: {
      position: 'Target position',
      positionPh: 'Frontend Developer',
      fullName: 'Full name',
      email: 'Email',
      phone: 'Phone',
      location: 'Address',
      locationPh: 'Ho Chi Minh City',
      website: 'Website',
      linkedin: 'LinkedIn',
      github: 'GitHub',
      summary: 'Professional summary',
      chars: (n: number) => `${n} characters`,
      role: 'Job title',
      company: 'Company',
      expLocation: 'Location',
      start: 'Start',
      end: 'End',
      datePh: 'MM/YYYY',
      current: 'I currently work here',
      description: 'Description',
      highlights: 'Highlights (one per line)',
      addExperience: 'Add experience',
      school: 'School (optional)',
      degree: 'Degree',
      degreePh: 'Bachelor',
      field: 'Major',
      gpa: 'GPA',
      addEducation: 'Add education',
      skills: 'Skills',
      skillPh: 'React, TypeScript…',
      gitSkillNote: 'When listing Git, also name GitHub or GitLab if you have used it so your CV matches the right job requirements.',
      add: 'Add',
      languages: 'Languages',
      langName: 'Language',
      langLevel: 'Certificate, score or level',
      langLevelPh: 'IELTS 7.0',
      addLanguage: 'Add language',
      projectName: 'Project name',
      projectRole: 'Role',
      tech: 'Technologies (comma separated)',
      link: 'Link',
      addProject: 'Add project',
      certName: 'Certificate name',
      issuer: 'Issuer',
      date: 'Date',
      addCert: 'Add certificate',
      awards: 'Awards',
      awardTitle: 'Award title',
      year: 'Year',
      addAward: 'Add award',
    },
  },
};

type Copy = (typeof copy)['vi'];
type StepKey = keyof Copy['steps'];
// Bố cục theo mẫu: Liên hệ → Kinh nghiệm → Học vấn → Kỹ năng → Tóm tắt → Hoàn tất (dự án, chứng chỉ, lưu).
const STEPS = ['personal', 'experience', 'education', 'skills', 'summary', 'finish'] as const;
type WizardStep = (typeof STEPS)[number];

const primaryButton =
  'inline-flex min-h-11 items-center justify-center gap-3 rounded-full bg-ink px-6 py-2.5 text-sm font-medium text-white transition-colors duration-150 hover:bg-brand-800 disabled:pointer-events-none disabled:opacity-50 cursor-pointer';
const textLink =
  'inline-flex items-center gap-1 border-b border-current pb-px text-sm transition-colors duration-150 hover:text-brand cursor-pointer disabled:pointer-events-none disabled:opacity-50';
const inputClass =
  'w-full border-0 border-b border-slate-300 bg-transparent px-0 py-2 text-[15px] text-ink placeholder:text-slate-400 focus:border-ink focus:outline-none focus:ring-0';

const newId = (prefix: string) => `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;

const emptyExperience = (): WorkExperience => ({ id: newId('exp'), role: '', company: '', startDate: '', endDate: '', description: '', highlights: [] });
const emptyEducation = (): EducationItem => ({ id: newId('edu'), school: '', degree: '', field: '', startDate: '', endDate: '' });
const emptyProject = (): ProjectItem => ({ id: newId('proj'), name: '', description: '', techStack: [] });
const emptyCert = (): CertificationItem => ({ id: newId('cert'), name: '', issuer: '', date: '' });
const emptyAward = (): AwardItem => ({ id: newId('award'), title: '', issuer: '', year: '' });
const emptyLanguage = (): LanguageItem => ({ id: newId('lang'), name: '', level: '' });

const blankCv = (language: string): Partial<Resume> => ({
  name: '',
  position: '',
  language,
  fullName: '',
  email: '',
  phone: '',
  location: '',
  summary: '',
  experience: [],
  education: [],
  skills: [],
  projects: [],
  certifications: [],
  awards: [],
  languages: [],
});

const filled = (v?: string) => Boolean(v && v.trim());

/** Bỏ các mục người dùng thêm nhưng để trống trước khi gửi lên backend. */
function cleanCv(cv: Partial<Resume>, keepIndexedRows = false): Partial<Resume> {
  const experienceHasContent = (e: WorkExperience) => [e.role, e.company, e.location, e.startDate, e.endDate, e.description, ...(e.highlights ?? []), ...Object.values(e.listValues ?? {})].some(filled);
  const educationHasContent = (e: EducationItem) => [e.school, e.degree, e.field, e.startDate, e.endDate, e.gpa, e.description, ...(e.highlights ?? []), ...Object.values(e.listValues ?? {})].some(filled);
  function cleanRows<T>(rows: T[] | undefined, hasContent: (row: T) => boolean) {
    if (!rows || !keepIndexedRows) return rows?.filter(hasContent);
    let end = rows.length;
    while (end > 0 && !hasContent(rows[end - 1])) end -= 1;
    return rows.slice(0, end);
  }
  return {
    ...cv,
    email: cv.email?.trim(),
    phone: cv.phone?.trim(),
    experience: cleanRows(cv.experience, experienceHasContent),
    education: cleanRows(cv.education, educationHasContent),
    projects: cv.projects?.filter((p) => [p.name, p.role, p.description, ...Object.values(p.listValues ?? {})].some(filled)),
    certifications: cv.certifications?.filter((x) => filled(x.name)),
    awards: cv.awards?.filter((x) => filled(x.title)),
    languages: cv.languages?.filter((x) => [x.name, x.level, ...Object.values(x.listValues ?? {})].some(filled)),
    skills: cv.skills?.map((s) => s.trim()).filter(Boolean),
  };
}

function dateError(
  value: string | undefined,
  lang: 'vi' | 'en',
  allowFuture = false
) {
  if (!value?.trim()) return undefined;
  const iso = toIsoDate(value);
  const date = iso ? new Date(iso) : undefined;
  const vi = lang === 'vi';

  if (!iso || !date || !Number.isFinite(date.valueOf()) 
      || date.toISOString().slice(0, 10) !== iso 
      || iso.startsWith('0000')) {
    return vi
      ? 'Nhập thời gian theo định dạng MM/YYYY.'
      : 'Enter a valid date in MM/YYYY format.';
  }

  const now = new Date();
  const today = [now.getFullYear(), now.getMonth() + 1, now.getDate()]
    .map((part) => String(part).padStart(2, '0')).join('-');

  if (!allowFuture && iso > today) {
    return vi
      ? 'Thời gian không được nằm trong tương lai.'
      : 'Dates cannot be in the future.';
  }
}

function endDateError(
  startValue: string | undefined,
  endValue: string | undefined,
  lang: 'vi' | 'en'
) {
  const error = dateError(endValue, lang, true);
  if (error) return error;

  const start = toIsoDate(startValue);
  const end = toIsoDate(endValue);

  if (start && end && end < start && !dateError(startValue, lang)) {
    return lang === 'vi'
      ? 'Thời gian kết thúc phải từ thời gian bắt đầu trở đi.'
      : 'End date must be on or after the start date.';
  }
}

function awardYearError(value: string | undefined, lang: 'vi' | 'en') {
  if (value?.trim() && !/^\d{4}$/.test(value.trim())) {
    return lang === 'vi' ? 'Nhập năm nhận giải theo định dạng YYYY.' : 'Enter the award year in YYYY format.';
  }
  return dateError(value, lang);
}

function validateCv(cv: Partial<Resume>, lang: 'vi' | 'en', lockIdentity: boolean, steps: readonly WizardStep[], boundFields?: string[]) {
  const contact = lockIdentity ? undefined : emailError(cv.email, lang) || phoneError(cv.phone, lang);
  if (contact) return { step: 'personal' as const, message: contact };

  for (const step of ['experience', 'education'] as const) {
    if (!steps.includes(step)) continue;
    for (const item of cv[step] ?? []) {
      const ongoing = step === 'experience' && 'isCurrent' in item && item.isCurrent;
      const message = dateError(item.startDate, lang)
        || (ongoing ? undefined : endDateError(item.startDate, item.endDate, lang));
      if (message) return { step, id: item.id, message };
    }
  }

  if (boundFields?.some((field) => field === 'certificationsIssuer' || field === 'certificationsDate'
    || listColumns(field)?.group === 'certifications')
    && cv.certifications?.some((item) => !filled(item.name)
      && [item.issuer, item.date, ...Object.values(item.listValues ?? {})].some(filled))) {
    const message = lang === 'vi' ? 'Nhập tên để lưu chứng chỉ.' : 'Enter a name to save the certificate.';
    return { step: 'finish' as const, message };
  }
  for (const item of [...(cv.certifications ?? []), ...(cv.awards ?? [])]) {
    const message = 'year' in item
      ? awardYearError(item.year, lang)
      : dateError('date' in item ? item.date : undefined, lang);
    if (message) return { step: 'finish' as const, id: item.id, message };
  }
}

function completeness(cv: Partial<Resume>): number {
  const checks = [
    filled(cv.fullName),
    filled(cv.email),
    filled(cv.phone),
    filled(cv.position),
    filled(cv.summary) && cv.summary!.trim().length >= 60,
    (cv.experience ?? []).some((e) => filled(e.role)),
    (cv.education ?? []).some((e) => filled(e.school) || filled(e.degree) || filled(e.field)),
    (cv.skills ?? []).length >= 3,
    (cv.projects ?? []).some((p) => filled(p.name)) || (cv.certifications ?? []).some((x) => filled(x.name)),
  ];
  return Math.round((checks.filter(Boolean).length / checks.length) * 100);
}

// ---- Form primitives ----

function Field({
  label,
  value,
  onChange,
  placeholder,
  type = 'text',
  className = '',
  disabled = false,
  error,
}: {
  label: string;
  value?: string;
  onChange: (value: string) => void;
  placeholder?: string;
  type?: string;
  className?: string;
  disabled?: boolean;
  error?: string;
}) {
  const errorId = useId();
  return (
    <label className={`block ${className}`}>
      <span className="text-[13px] text-slate-500">{label}</span>
      <input
        type={type}
        value={value ?? ''}
        placeholder={placeholder}
        disabled={disabled}
        aria-invalid={!!error}
        aria-describedby={error ? errorId : undefined}
        onChange={(e) => onChange(e.target.value)}
        className={`${inputClass} disabled:text-slate-500`}
      />
      {error && <span id={errorId} className="block text-xs text-danger">{error}</span>}
    </label>
  );
}

function TextArea({
  label,
  value,
  onChange,
  rows = 4,
  placeholder,
  footer,
}: {
  label: string;
  value?: string;
  onChange: (value: string) => void;
  rows?: number;
  placeholder?: string;
  footer?: ReactNode;
}) {
  return (
    <label className="block">
      <span className="text-[13px] text-slate-500">{label}</span>
      <textarea
        rows={rows}
        value={value ?? ''}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
        className="mt-2 w-full resize-y border border-slate-300 bg-white/60 px-3 py-2.5 text-[15px] leading-7 text-ink placeholder:text-slate-400 focus:border-ink focus:outline-none"
      />
      {footer && <span className="mt-1 block text-right text-xs text-slate-400">{footer}</span>}
    </label>
  );
}

/** Một dòng có thể mở/đóng trong danh sách (kinh nghiệm, học vấn…). */
function ItemRow({
  index,
  title,
  subtitle,
  open,
  onToggle,
  onRemove,
  removeLabel,
  children,
}: {
  index: number;
  title: string;
  subtitle?: string;
  open: boolean;
  onToggle: () => void;
  onRemove: () => void;
  removeLabel: string;
  children: ReactNode;
}) {
  return (
    <li className="border-b border-border">
      <div className="flex items-center gap-4 py-4">
        <button type="button" onClick={onToggle} aria-expanded={open} className="flex min-w-0 flex-1 cursor-pointer items-baseline gap-3 text-left">
          <span className="text-sm tabular-nums text-slate-400">#{index + 1}</span>
          <span className="min-w-0">
            <span className="block truncate text-[15px] text-ink">{title}</span>
            {subtitle && <span className="block truncate text-sm text-slate-500">{subtitle}</span>}
          </span>
          <ChevronDown size={16} aria-hidden="true" className={`ml-auto shrink-0 self-center text-slate-400 transition-transform ${open ? 'rotate-180' : ''}`} />
        </button>
        <button type="button" onClick={onRemove} className="shrink-0 cursor-pointer text-sm text-slate-500 hover:text-danger">
          {removeLabel}
        </button>
      </div>
      {open && <div className="grid gap-5 pb-6 sm:grid-cols-2">{children}</div>}
    </li>
  );
}

function AddButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="mt-5 inline-flex cursor-pointer items-center gap-2 text-sm text-brand hover:text-ink">
      <Plus size={15} aria-hidden="true" />
      {label}
    </button>
  );
}

type SkillGroup = (typeof SKILL_GROUPS)[number]['id'];

function SkillInput({ skills, onChange, placeholder, label, addLabel, removeLabel }: {
  skills: string[]; onChange: (skills: string[]) => void; placeholder: string; label: string; addLabel: string; removeLabel: string;
}) {
  const [draft, setDraft] = useState('');
  const add = (value: string) => {
    const parts = value.split(/[,;\r\n]+/).map((s) => s.trim().replace(/^[•▪◦]\s*/, '')).filter(Boolean);
    if (!parts.length) return;
    onChange(dedupeSkills([...skills, ...parts]));
    setDraft('');
  };
  return (
    <div>
      <div className="flex items-end gap-4">
        <input
          aria-label={label}
          value={draft}
          placeholder={placeholder}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
              e.preventDefault();
              add(draft);
            }
          }}
          onPaste={(e) => {
            const pasted = e.clipboardData.getData('text');
            if (/[\r\n]/.test(pasted.trim())) {
              e.preventDefault();
              add([draft, pasted].filter(Boolean).join('\n'));
            }
          }}
          className={inputClass}
        />
        <button type="button" onClick={() => add(draft)} disabled={!draft.trim()}
          className={`${textLink} mb-2 shrink-0 text-ink disabled:opacity-50`}>
          {addLabel}
        </button>
      </div>
      {skills.length > 0 && (
        <ul className="mt-4 flex flex-wrap gap-2">
          {skills.map((skill) => (
            <li key={skill} className="inline-flex items-center gap-1.5 rounded-full border border-slate-300 py-1 pl-3 pr-1.5 text-sm text-ink">
              {skill}
              <button
                type="button"
                aria-label={`${removeLabel} ${skill}`}
                onClick={() => onChange(skills.filter((s) => s !== skill))}
                className="cursor-pointer rounded-full p-0.5 text-slate-400 hover:bg-slate-100 hover:text-ink"
              >
                <X size={13} aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

// ---- Page ----

/** Chế độ dùng thử của khách: 1 mẫu, không lưu, không tải về, không gợi ý AI. */
export interface GuestBuilderOptions {
  initialCv?: Partial<Resume>;
  onRequireSignup: () => void;
}

export default function ResumeBuilderPage() {
  return <ResumeBuilder />;
}

export function ResumeBuilder({ guest }: { guest?: GuestBuilderOptions } = {}) {
  const params = useParams<{ templateId?: string; resumeId?: string }>();
  const routeTemplateId = guest ? undefined : params.templateId;
  const resumeId = guest ? undefined : params.resumeId;
  const isEdit = Boolean(resumeId);
  const { isVietnamese } = useTranslation();
  const navigate = useNavigate();
  // Mở từ trang Độ phù hợp CV: lưu xong quay lại đó để chấm lại.
  const [searchParams] = useSearchParams();
  const generationId = guest ? undefined : searchParams.get('generation') || undefined;
  const location = useLocation();
  const queuedWord = (location.state as { pendingWord?: { bytes: Blob; key: string } } | null)?.pendingWord;
  const [wordDraft, setWordDraft] = useState<{ bytes: Blob; key: string } | undefined>(queuedWord);
  const [editingWord, setEditingWord] = useState<Blob>();
  const [loadingWord, setLoadingWord] = useState(false);
  const [sawPowerPointTemplate, setSawPowerPointTemplate] = useState(false);
  const [powerPointSlide, setPowerPointSlide] = useState(0);
  const routeReview = (location.state as { jdSkillReview?: { sessionId: string; data: JdReview } } | null)?.jdSkillReview;
  const jdReview = useMemo(() => {
    if (!generationId) return undefined;
    if (routeReview?.sessionId === generationId && routeReview.data) return routeReview.data;
    const saved = readJdReview(generationId);
    return saved?.needsConfirmation ? undefined : saved?.review;
  }, [generationId, routeReview]);
  const targetJobId = !guest && !isEdit && !generationId ? searchParams.get('jobId') : null;
  const targetJobQuery = useQuery({
    queryKey: ['job', targetJobId],
    queryFn: () => getJobById(targetJobId!),
    enabled: !!targetJobId,
  });
  const preparing = !!generationId && !isEdit;
  const { busy: aiBusy } = useCandidateAi();
  const generationQuery = useQuery({
    queryKey: ['resume-generation', generationId],
    queryFn: () => getGeneration(generationId!),
    enabled: !!generationId,
    retry: false,
  });
  useEffect(() => {
    const generation = generationQuery.data;
    if (generation?.jobId && generation.resumeId) rememberResumeTargetJob(generation.resumeId, generation.jobId);
  }, [generationQuery.data]);
  const candidateQuery = useQuery({
    queryKey: ['generation-candidate', generationId, routeTemplateId],
    queryFn: () => getGenerationCandidate(generationId!),
    enabled: preparing,
    retry: false,
  });
  const generateMutation = useMutation({
    mutationKey: AI_QUEUE_MUTATION,
    mutationFn: ({ data, regenerate }: { data: Partial<Resume>; regenerate: boolean }) =>
      generateTailoredResume(generationId!, data, regenerate),
  });
  const returnTo = searchParams.get('returnTo');
  const backTo = returnTo?.startsWith('/candidate/') ? returnTo : null;
  const queryClient = useQueryClient();

  // Khách dùng thử lấy mẫu từ GET /guest/templates; lỗi mạng thì vẫn có mẫu trong FE để thử.
  const templatesQuery = useQuery({
    queryKey: guest ? ['resume-templates', 'guest'] : ['resume-templates'],
    queryFn: guest ? () => getGuestResumeTemplates().catch(getLocalResumeTemplates) : getResumeTemplates,
    refetchOnMount: 'always',
    refetchOnWindowFocus: !guest && 'always',
  });
  const resumeQuery = useQuery({
    queryKey: ['resume', resumeId],
    queryFn: () => getResumeById(resumeId!),
    enabled: isEdit,
  });

  // BE chỉ ghi đè theo hồ sơ khi sửa CV thủ công; CV tạo bằng AI mở lại từ danh sách thì FE phải tự khoá và lấy từ hồ sơ.
  const useProfileIdentity = !guest
    && (!isEdit || !!generationId || ['MANUAL', 'AI_BUILDER'].includes(resumeQuery.data?.source ?? ''));
  const lockIdentity = useProfileIdentity || resumeQuery.data?.source === 'UPLOAD';
  const accountQuery = useCvIdentity(useProfileIdentity);
  const account = accountQuery.data;
  const [draftCv, setCv] = useState<Partial<Resume> | null>(
    isEdit || preparing ? null : { ...blankCv(isVietnamese ? 'Vietnamese' : 'English'), ...guest?.initialCv },
  );
  const [templateChoice, setTemplateChoice] = useState<{ routeId?: string; id: string }>();
  const templateId = templateChoice && templateChoice.routeId === routeTemplateId
    ? templateChoice.id
    : routeTemplateId ?? (preparing ? generationQuery.data?.templateId : resumeQuery.data?.templateId);
  const [lockedChoiceId, setLockedChoiceId] = useState<string>();
  const [activeStep, setActiveStep] = useState<WizardStep>('personal');
  const [emptySkillGroups, setEmptySkillGroups] = useState<SkillGroup[]>([]);
  const [choosingSkillGroup, setChoosingSkillGroup] = useState(false);
  const [openItem, setOpenItem] = useState<string | null>(null);
  const stepFormRef = useRef<HTMLDivElement>(null);
  const [mobileView, setMobileView] = useState<'edit' | 'preview'>(isEdit && generationId ? 'preview' : 'edit');
  const [pageCount, setPageCount] = useState(1);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [notice, setNotice] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null);

  // CV có sẵn: nạp một lần khi dữ liệu về.
  useEffect(() => {
    if (resumeQuery.data && !draftCv) {
      setCv({ ...blankCv(resumeQuery.data.language), ...resumeQuery.data });
    }
  }, [resumeQuery.data, draftCv]);

  useEffect(() => {
    const seed = candidateQuery.data?.cv;
    if (seed && !draftCv) {
      setCv({
        ...blankCv(seed.language), ...seed, name: '',
        ...(jdReview ? {
          skills: jdReview.skills.map(({ name }) => name),
          detailedSkills: jdReview.skills,
          languages: jdReview.languages,
        } : {}),
      });
    }
  }, [candidateQuery.data, draftCv, jdReview]);

  useEffect(() => {
    const job = targetJobQuery.data;
    if (!job) return;
    setCv((current) => current ? {
      ...current,
      position: current.position || job.title,
      name: current.name || `CV – ${[job.title, job.company].filter(Boolean).join(' – ')}`,
    } : current);
  }, [targetJobQuery.data]);

  const allowLeave = useUnsavedNavigation(dirty, isVietnamese
    ? 'CV có thay đổi chưa lưu. Bạn có muốn rời trang và bỏ các thay đổi?'
    : 'Your CV has unsaved changes. Leave this page and discard the changes?');

  const templates = useMemo(() => (guest ? (templatesQuery.data ?? []).slice(0, 1) : templatesQuery.data ?? []), [templatesQuery.data, guest]);
  const template: CvTemplate | undefined = templates.find((t) => t.id === templateId)
    ?? (generationId ? undefined : templates.find((t) => t.canUse) ?? templates[0]);
  const lockedTemplate = !guest && template?.canUse === false;
  const lockedChoice = templates.find((t) => t.id === lockedChoiceId && !t.canUse);
  const needsDocumentFields = Boolean(!guest && !lockedTemplate && template?.hasWordDocument);
  const documentFields = useQuery({
    queryKey: ['document-template-fields', template?.id],
    queryFn: () => getDocumentTemplateFields(template!.id),
    enabled: needsDocumentFields,
    retry: false,
  });
  const isPowerPointTemplate = needsDocumentFields && documentFields.data?.format === 'pptx';
  const isWordTemplate = needsDocumentFields && documentFields.data?.format === 'docx';
  const waitingForDocument = needsDocumentFields && !documentFields.isSuccess;
  const importedFields = useMemo(() => !guest && template && !template.hasWordDocument
    ? importedHtmlTemplateFields(template.htmlContent) : undefined, [guest, template]);
  const boundFields = needsDocumentFields ? documentFields.data?.fields : importedFields;
  const groupedFields = boundFields?.length ? groupTemplateFields(boundFields) : undefined;
  const steps = groupedFields
    ? STEPS.filter((key) => key === 'personal' || key === 'finish' || groupedFields[key].length > 0)
    : STEPS;
  const step = Math.max(0, steps.indexOf(activeStep));
  const stepKey = steps[step];
  const stepFields = groupedFields?.[stepKey] ?? [];
  const keepIndexedRows = isPowerPointTemplate || (isWordTemplate && Boolean(boundFields?.length))
    || sawPowerPointTemplate || Boolean(draftCv?.powerPointFormTemplateId);
  useEffect(() => {
    if (isPowerPointTemplate) setSawPowerPointTemplate(true);
  }, [isPowerPointTemplate]);
  useEffect(() => {
    setPowerPointSlide(0);
  }, [template?.id]);

  const cv = useMemo(() => draftCv && useProfileIdentity && account ? {
    ...draftCv,
    fullName: account.fullName,
    dob: account.dateOfBirth,
    phone: account.phone,
    email: account.contactEmail,
  } : draftCv, [draftCv, useProfileIdentity, account]);
  const deferredCv = useDeferredValue(cv);
  const cvLang = cv?.language ? toLanguageCode(cv.language) : isVietnamese ? 'vi' : 'en';
  const c = copy[cvLang];
  const serverRendered = !isPowerPointTemplate && !isWordTemplate && template != null && usesServerTemplatePreview(template);
  const [previewDraft, setPreviewDraft] = useState<Partial<Resume>>();
  useEffect(() => {
    if ((!serverRendered && !isPowerPointTemplate && !isWordTemplate) || !deferredCv) return;
    const timeout = window.setTimeout(() => setPreviewDraft(cleanCv(deferredCv, keepIndexedRows)), 350);
    return () => window.clearTimeout(timeout);
  }, [serverRendered, isPowerPointTemplate, isWordTemplate, keepIndexedRows, deferredCv]);
  const powerPointDocument = useQuery({
    queryKey: ['candidate-pptx-document', template?.id, cvLang, previewDraft],
    queryFn: () => previewResumeWord(template!.id, previewDraft!, cvLang),
    enabled: isPowerPointTemplate && previewDraft != null,
    gcTime: 0,
    retry: false,
  });
  const wordPreview = useQuery({
    queryKey: ['candidate-docx-document', template?.id, cvLang, previewDraft],
    queryFn: () => previewResumeWord(template!.id, previewDraft!, cvLang),
    enabled: isWordTemplate && previewDraft != null,
    gcTime: 0,
    retry: false,
    placeholderData: (previous, query) => query?.queryKey[1] === template?.id ? previous : undefined,
  });
  const powerPointPreview = useQuery({
    queryKey: ['candidate-pptx-slide', template?.id, powerPointDocument.dataUpdatedAt, powerPointSlide],
    queryFn: () => previewPowerPoint(powerPointDocument.data!, powerPointSlide),
    enabled: isPowerPointTemplate && powerPointDocument.isSuccess
      && powerPointSlide < (documentFields.data?.slideCount ?? 0),
    gcTime: 0,
    retry: false,
    placeholderData: (previous, query) => query?.queryKey[1] === template?.id ? previous : undefined,
  });
  const serverPreview = useQuery({
    queryKey: ['candidate-template-preview', Boolean(guest), template?.id, cvLang, previewDraft],
    queryFn: () => previewResumeTemplate(template!.id, previewDraft!, cvLang, Boolean(guest)),
    enabled: !lockedTemplate && serverRendered && previewDraft != null,
    retry: false,
    gcTime: 0,
  });
  const localPreviewHtml = useMemo(
    () =>
      !lockedTemplate && !serverRendered && template && deferredCv
        ? renderTemplateWithResume(template.htmlContent, deferredCv, {
            lang: cvLang,
            namePlaceholder: c.namePlaceholder,
            placeholders: true,
          })
        : '',
    [lockedTemplate, serverRendered, template, deferredCv, cvLang, c.namePlaceholder],
  );
  const previewHtml = serverRendered ? serverPreview.data?.html ?? '' : localPreviewHtml;

  if (templatesQuery.isLoading || (isEdit && resumeQuery.isLoading)) return <Loading />;
  if (generationQuery.isError || candidateQuery.isError) {
    return <ErrorState message={authErrorMessage(generationQuery.error ?? candidateQuery.error, c.loadError)} />;
  }
  if (generationId && generationQuery.isLoading) return <Loading />;
  if (templatesQuery.error || resumeQuery.error) return <ErrorState message={c.loadError} />;
  if (!template) return <ErrorState message={c.noTemplates} />;
  if (useProfileIdentity && accountQuery.isError) return <ErrorState message={c.loadError} />;
  if (!cv || (useProfileIdentity && !account)) return <Loading />;

  const update = (patch: Partial<Resume>) => {
    setCv((prev) => ({ ...prev, ...patch }));
    allowLeave.current = false;
    setDirty(true);
    setNotice(null);
  };
  const updateSkills = (skills: string[]) => update({
    skills,
    detailedSkills: cv.detailedSkills?.filter(({ name }) => skills.some((skill) => sameSkill(skill, name))),
  });
  const categoryOf = (name: string) =>
    cv.detailedSkills?.find((skill) => sameSkill(skill.name, name))?.category;
  const ungroupedSkills = (cv.skills ?? []).filter((name) => !categoryOf(name));
  const activeSkillGroups = SKILL_GROUPS.filter(({ id }) =>
    emptySkillGroups.includes(id) || (cv.skills ?? []).some((name) => categoryOf(name) === id),
  );
  const availableSkillGroups = SKILL_GROUPS.filter((group) => !activeSkillGroups.includes(group));
  const updateSkillGroup = (category: SkillGroup, names: string[]) => {
    const skills = dedupeSkills([
      ...(cv.skills ?? []).filter((name) => categoryOf(name) !== category),
      ...names,
    ]);
    update({
      skills,
      detailedSkills: skills.flatMap((name) => {
        const previous = cv.detailedSkills?.find((skill) => sameSkill(skill.name, name));
        if (names.some((skill) => sameSkill(skill, name))) return [{ ...previous, name, category }];
        return previous ? [previous] : [];
      }),
    });
  };
  // Kỹ năng nhắc tới trong kinh nghiệm/dự án nhưng chưa có trong mục Kỹ năng.
  const skillSuggestions = extractSkills([
    ...(cv.experience ?? []).flatMap((e) => [e.role, e.description, ...(e.highlights ?? [])]),
    ...(cv.projects ?? []).flatMap((p) => [p.name, p.description, ...(p.techStack ?? [])]),
    ...(cv.certifications ?? []).map((x) => x.name),
  ].filter(Boolean).join('\n')).filter((skill) => !(cv.skills ?? []).some((s) => sameSkill(s, skill)));

  function listOps<T extends { id: string }>(key: 'experience' | 'education' | 'projects' | 'certifications' | 'awards' | 'languages', make: () => T) {
    const items = ((cv?.[key] as T[] | undefined) ?? []) as T[];
    return {
      items,
      add: () => {
        const item = make();
        update({ [key]: [...items, item] } as Partial<Resume>);
        setOpenItem(item.id);
      },
      change: (id: string, patch: Partial<T>) =>
        update({ [key]: items.map((it) => (it.id === id ? { ...it, ...patch } : it)) } as Partial<Resume>),
      remove: (id: string) => update({ [key]: items.filter((it) => it.id !== id) } as Partial<Resume>),
    };
  }

  const experience = listOps('experience', emptyExperience);
  const education = listOps('education', emptyEducation);
  const projects = listOps('projects', emptyProject);
  const certifications = listOps('certifications', emptyCert);
  const awards = listOps('awards', emptyAward);
  const languages = listOps('languages', emptyLanguage);

  const toggle = (id: string) => setOpenItem((prev) => (prev === id ? null : id));

  const issue = validateCv(cv, cvLang, lockIdentity, steps, boundFields);
  const issueStep = issue ? steps.indexOf(issue.step) : steps.length;
  const isForwardBlocked = (index: number) => index > step && index > issueStep;

  const canRegenerate = !!generationId && generationQuery.data?.resumeId === resumeId
    && resumeQuery.data?.status !== 'Ready';
  const missingIdentityNames = useProfileIdentity ? missingIdentityOf(account, cvLang) : [];
  // BE từ chối tạo/sửa CV thủ công hoặc CV tạo theo JD khi hồ sơ cá nhân thiếu họ tên, ngày sinh, SĐT hay email.
  const missingIdentity = missingIdentityNames.length > 0;
  const generateLabel = cvLang === 'vi' ? 'Tạo nội dung bằng AI' : 'Generate with AI';
  const generatingLabel = cvLang === 'vi' ? 'Đang tạo nội dung CV…' : 'Generating CV content…';
  const generationLink = generationId ? `?generation=${encodeURIComponent(generationId)}` : '';
  const openSections = (['summary', 'experience', 'education', 'skills', 'projects', 'certifications'] as const)
    .filter((field) => candidateQuery.data?.missing.includes(field) &&
      (field === 'summary' ? !cv.summary?.trim() : !cv[field]?.length));

  const wordTemplate = template.hasWordDocument && (!isEdit || templateId === template.id || resumeQuery.data?.templateId === template.id);
  const wordKey = wordTemplate ? template.id : "original";
  const canOpenWord = isEdit && !guest && !lockedTemplate && (wordTemplate || resumeQuery.data?.hasWordDocument);
  const uploadedPdf = resumeQuery.data?.source === "UPLOAD" && resumeQuery.data.originalDocumentFormat === "pdf";
  const openWord = async (fillAgain = false, format?: PdfEditFormat) => {
    setNotice(null);
    setLoadingWord(true);
    try {
      const draft = !fillAgain && wordDraft?.key === wordKey ? wordDraft.bytes : undefined;
      const useSavedDocument = isEdit && !fillAgain && (!wordTemplate || resumeQuery.data?.templateId === template.id);
      setEditingWord(draft ?? (useSavedDocument ? await openResumeWord(resumeId!, format) : await previewResumeWord(template.id, cv, cvLang)));
    } catch (error) {
      setNotice({ tone: "error", text: authErrorMessage(error, cvLang === "vi" ? "Không mở được tài liệu." : "Could not open the document.") });
    } finally {
      setLoadingWord(false);
    }
  };

  const reviewWordFields = async () => {
    if (!resumeId || !await dialogs.confirm(cvLang === "vi" ? "Đọc lại các mục CV từ tài liệu đã lưu? Hãy kiểm tra kết quả trước khi lưu CV." : "Read fields from the saved document? Review the results before saving the CV.")) return;
    setLoadingWord(true);
    try {
      const data = await readResumeWordFields(resumeId);
      setCv((previous) => ({
        ...previous, position: data.position, summary: data.summary, skills: data.skills,
        detailedSkills: data.detailedSkills, experience: data.experience, education: data.education,
        projects: data.projects, certifications: data.certifications, languages: data.languages,
      }));
      allowLeave.current = false;
      setDirty(true);
    } catch (error) {
      setNotice({ tone: "error", text: authErrorMessage(error, c.loadError) });
    } finally {
      setLoadingWord(false);
    }
  };

  const save = async (asDraft: boolean, regenerate = false) => {
    if (photoBusy || lockedTemplate || waitingForDocument) return;
    if (guest) return guest.onRequireSignup();
    const generating = preparing || regenerate;
    if (generating && aiBusy) return;
    if (missingIdentity) {
      setMobileView('edit');
      setNotice({
        tone: 'error',
        text: (cvLang === 'vi' ? 'Hồ sơ cá nhân còn thiếu: ' : 'Your personal profile is missing: ') + missingIdentityNames.join(', '),
      });
      return;
    }
    if (issue) {
      goTo(issueStep);
      setOpenItem(issue.id ?? null);
      setMobileView('edit');
      setNotice({ tone: 'error', text: issue.message });
      return;
    }
    const cleaned = cleanCv(cv, keepIndexedRows);
    const name =
      cleaned.name?.trim() ||
      [cleaned.position?.trim(), cleaned.fullName?.trim()].filter(Boolean).join(' – ') ||
      (cvLang === 'en' ? 'New CV' : 'CV mới');
    const payload: Partial<Resume> = {
      ...cleaned,
      name,
      templateId: template.source === 'api' ? template.id : cleaned.templateId,
      powerPointFormTemplateId: isPowerPointTemplate ? template.id : cleaned.powerPointFormTemplateId,
      status: asDraft ? 'Draft' : 'Ready',
    };
    setSaving(true);
    setNotice(null);
    try {
      const saved = generating ? await generateMutation.mutateAsync({ data: payload, regenerate })
        : isEdit ? await updateResume(resumeId!, payload) : await createResume(payload);
      const documentDraft = !isPowerPointTemplate && wordDraft?.key === wordKey ? wordDraft : undefined;
      if (documentDraft) {
        try {
          await saveResumeWord(saved.id, documentDraft.bytes);
          setWordDraft(undefined);
        } catch (error) {
          if (!isEdit) {
            allowLeave.current = true;
            navigate("/candidate/resumes/" + saved.id + "/edit" + generationLink, { replace: true, state: { pendingWord: documentDraft } });
          }
          throw error;
        }
      }
      allowLeave.current = true;
      setDirty(false);
      queryClient.invalidateQueries({ queryKey: ['resumes'] });
      queryClient.setQueryData(['resume', saved.id], saved);
      if (generating) {
        queryClient.invalidateQueries({ queryKey: ['resume-generation', generationId] });
        setCv(saved);
        setMobileView('preview');
        setNotice({ tone: 'ok', text: cvLang === 'vi' ? 'Đã tạo bản nháp. Xem lại và lưu CV khi sẵn sàng.' : 'Draft generated. Review your CV before saving.' });
        if (!isEdit) navigate(`/candidate/resumes/${saved.id}/edit${generationLink}`, { replace: true });
      } else if (asDraft) {
        setCv((prev) => ({ ...prev, name }));
        setNotice({ tone: 'ok', text: c.saved });
        if (!isEdit) navigate(`/candidate/resumes/${saved.id}/edit?mode=form`, { replace: true });
      } else {
        if (backTo) queryClient.invalidateQueries({ queryKey: ['cvJobFit'] });
        navigate(backTo ?? `/candidate/resumes/${saved.id}`);
      }
    } catch (error) {
      setNotice({ tone: 'error', text: authErrorMessage(error, c.saveError) });
    } finally {
      setSaving(false);
    }
  };

  const percent = completeness(cv);
  const tipsKey: BuilderStep = stepKey === 'finish' ? 'projects' : stepKey;
  const isLast = step === steps.length - 1;
  const f = c.f;
  const experienceEntered = experience.items.some((item) =>
    item.role?.trim() || item.company?.trim() || item.description?.trim() || item.highlights?.some((line) => line.trim()),
  ) || Object.entries(cv.powerPointFields?.[template.id] ?? {}).some(([field, value]) =>
    stepFields.includes(field) && /^experience\d+Highlight\d+$/.test(field) && value.trim(),
  );
  const focusBoundExperience = Boolean(groupedFields && (!stepFields.includes('experiences') || experience.items.length > 0));
  const openExperienceFromNote = () => {
    if (focusBoundExperience) {
      stepFormRef.current?.querySelector<HTMLElement>('input:not([readonly]), textarea:not([readonly])')?.focus();
    } else {
      experience.add();
    }
  };
  const skillNamesInput = (
    <>
      <p className="text-[13px] text-slate-500">{f.skills}</p>
      <div className="mt-1">
        <SkillInput skills={ungroupedSkills}
          onChange={(names) => updateSkills(dedupeSkills([
            ...names,
            ...(cv.skills ?? []).filter((name) => categoryOf(name)),
          ]))}
          placeholder={f.skillPh} label={f.skills}
          addLabel={f.add} removeLabel={cvLang === 'vi' ? 'Xóa kỹ năng' : 'Remove skill'} />
      </div>
      {activeSkillGroups.map(({ id, vi, en }) => (
        <fieldset key={id} className="mt-5 rounded-lg border border-border px-4 pb-4">
          <legend className="px-2 text-sm font-medium text-ink">{cvLang === 'vi' ? vi : en}</legend>
          <SkillInput skills={(cv.skills ?? []).filter((name) => categoryOf(name) === id)}
            onChange={(names) => updateSkillGroup(id, names)} placeholder={f.skillPh}
            label={cvLang === 'vi' ? vi : en} addLabel={f.add}
            removeLabel={cvLang === 'vi' ? 'Xóa kỹ năng' : 'Remove skill'} />
          <button type="button" className="mt-3 text-sm text-slate-600 underline underline-offset-4"
            onClick={() => {
              setEmptySkillGroups((groups) => groups.filter((group) => group !== id));
              update({ detailedSkills: cv.detailedSkills?.map((skill) =>
                skill.category === id ? { ...skill, category: undefined } : skill,
              ) });
            }}>
            {cvLang === 'vi' ? 'Bỏ nhóm' : 'Remove group'}
          </button>
        </fieldset>
      ))}
      {availableSkillGroups.length > 0 && (
        <div className="mt-4">
          {choosingSkillGroup ? (
            <select value="" className="rounded-md border border-border bg-surface px-3 py-2 text-sm"
              aria-label={cvLang === 'vi' ? 'Loại kỹ năng' : 'Skill type'}
              onChange={(event) => {
                const group = availableSkillGroups.find(({ id }) => id === event.target.value);
                if (!group) return;
                setEmptySkillGroups((groups) => [...groups, group.id]);
                setChoosingSkillGroup(false);
              }}>
              <option value="" disabled>{cvLang === 'vi' ? 'Chọn loại kỹ năng' : 'Select skill type'}</option>
              {availableSkillGroups.map(({ id, vi, en }) => (
                <option key={id} value={id}>{cvLang === 'vi' ? vi : en}</option>
              ))}
            </select>
          ) : (
            <button type="button" className="text-sm text-brand underline underline-offset-4"
              onClick={() => setChoosingSkillGroup(true)}>
              {cvLang === 'vi' ? '+ Thêm nhóm kỹ năng' : '+ Add skill group'}
            </button>
          )}
        </div>
      )}
      <SkillSuggestions suggestions={skillSuggestions}
        onAdd={(added) => updateSkills(dedupeSkills([...(cv.skills ?? []), ...added]))} />
    </>
  );
  const skillLevelsInput = <SkillLevelEditor skills={cv.skills ?? []} detailed={cv.detailedSkills}
    onChange={(detailedSkills) => update({ detailedSkills })} />;
  const skillList = <>{skillNamesInput}{skillLevelsInput}</>;
  const skillColumns = [...new Map(stepFields.flatMap((field): ListColumn[] => {
    const list = listColumns(field);
    if (field === 'skills') return [0, 1];
    return list?.group === 'skills' ? list.columns : [];
  }).map((column) => [columnKey(column), column] as const)).values()];
  if (skillColumns.length && !skillColumns.includes(0)) skillColumns.unshift(0);
  const templateStepFields = stepFields.filter((field) => listColumns(field)?.group !== 'skills');

  const renderStep = (key: StepKey = stepKey): ReactNode => {
    switch (key) {
      case 'personal':
        return (
          <>
            {useProfileIdentity && (
              <Link to="/candidate/account" target="_blank" rel="noreferrer" className={textLink}>
                {cvLang === 'vi' ? 'Cập nhật thông tin trong hồ sơ cá nhân' : 'Update your personal profile'}
              </Link>
            )}
            {groupedFields
              ? <PowerPointFieldsForm fields={groupedFields.personal} cv={cv} templateId={template.id}
                  vi={cvLang === 'vi'} lockIdentity={lockIdentity} lockPosition={!!generationId} assist={{ resumeId }} update={update} />
              : <ContactFields cv={cv} lang={cvLang} onChange={update} lockIdentity={lockIdentity} profileOnly={!!generationId} />}
            {(!groupedFields || groupedFields.personal.includes('photo')) && <ResumePhotoField
              lang={cvLang}
              photo={cv.avatarUrl}
              busy={photoBusy}
              disabled={saving}
              onBusyChange={setPhotoBusy}
              onChange={(avatarUrl) => update({ avatarUrl })}
            />}
          </>
        );
      case 'summary':
        return (
          <>
          <TextArea
            label={f.summary}
            rows={7}
            value={cv.summary}
            onChange={(v) => update({ summary: v })}
            footer={f.chars(cv.summary?.length ?? 0)}
          />
          <AiSuggest
                      guest={!!guest}
            lang={cvLang}
            onApply={(text) => update({ summary: text })}
            params={() => ({
              resumeId,
              field: 'summary',
              language: cvLang,
              position: cv.position,
              skills: cv.skills,
              current: cv.summary,
              background: (cv.experience ?? [])
                .filter((e) => e.role || e.company)
                .map((e) => [e.role, e.company, [e.startDate, e.isCurrent ? c.present : e.endDate].filter(Boolean).join('–')].filter(Boolean).join(', '))
                .join('; '),
            })}
          />
          </>
        );
      case 'experience':
        return (
          <>
            <ul className="border-t border-border">
              {experience.items.map((e, i) => (
                <ItemRow
                  key={e.id}
                  index={i}
                  title={e.role || c.untitled}
                  subtitle={[e.company, [e.startDate, e.isCurrent ? c.present : e.endDate].filter(Boolean).join(' – ')].filter(Boolean).join(' · ')}
                  open={openItem === e.id}
                  onToggle={() => toggle(e.id)}
                  onRemove={() => experience.remove(e.id)}
                  removeLabel={c.remove}
                >
                  <Field label={f.role} value={e.role} onChange={(v) => experience.change(e.id, { role: v })} />
                  <Field label={f.company} value={e.company} onChange={(v) => experience.change(e.id, { company: v })} />
                  <Field label={f.start} value={e.startDate} error={dateError(e.startDate, cvLang)} placeholder={f.datePh} onChange={(v) => experience.change(e.id, { startDate: v })} />
                  <div>
                    <Field
                      label={f.end}
                      value={e.isCurrent ? c.present : e.endDate}
                      error={e.isCurrent ? undefined : endDateError(e.startDate, e.endDate, cvLang)}
                      placeholder={f.datePh}
                      disabled={Boolean(e.isCurrent)}
                      onChange={(v) => experience.change(e.id, { endDate: v })}
                    />
                    <label className="mt-2 inline-flex cursor-pointer items-center gap-2 text-sm text-slate-600">
                      <input
                        type="checkbox"
                        checked={Boolean(e.isCurrent)}
                        onChange={(ev) => experience.change(e.id, { isCurrent: ev.target.checked, endDate: '' })}
                        className="accent-[var(--color-brand)]"
                      />
                      {f.current}
                    </label>
                  </div>
                  <Field className="sm:col-span-2" label={f.expLocation} value={e.location} onChange={(v) => experience.change(e.id, { location: v })} />
                  <div className="sm:col-span-2">
                    <TextArea label={f.description} rows={5} value={e.description} onChange={(v) => experience.change(e.id, { description: v })} />
                    {(e.highlights ?? []).some((h) => h.trim()) && (
                      <button
                        type="button"
                        onClick={() =>
                          experience.change(e.id, {
                            description: [e.description?.trim(), ...(e.highlights ?? []).filter((h) => h.trim())].filter(Boolean).join('\n'),
                            highlights: [],
                          })
                        }
                        className="mt-2 text-[13px] text-brand underline underline-offset-4"
                      >
                        {cvLang === 'vi' ? 'Gộp “điểm nổi bật” cũ vào mô tả' : 'Merge old highlights into the description'}
                      </button>
                    )}
                    <AiSuggest
                      guest={!!guest}
                      lang={cvLang}
                      onApply={(text) => experience.change(e.id, { description: text })}
                      params={() => ({
                        resumeId,
                        field: 'experience',
                        language: cvLang,
                        position: cv.position,
                        skills: cv.skills,
                        title: e.role,
                        subtitle: [e.company, e.location].filter(Boolean).join(', '),
                        current: e.description,
                      })}
                    />
                  </div>
                </ItemRow>
              ))}
            </ul>
            <AddButton label={f.addExperience} onClick={experience.add} />
          </>
        );
      case 'education':
        return (
          <>
            <ul className="border-t border-border">
              {education.items.map((e, i) => (
                <ItemRow
                  key={e.id}
                  index={i}
                  title={e.school || c.untitled}
                  subtitle={[e.degree, e.field].filter(Boolean).join(' · ')}
                  open={openItem === e.id}
                  onToggle={() => toggle(e.id)}
                  onRemove={() => education.remove(e.id)}
                  removeLabel={c.remove}
                >
                  <Field className="sm:col-span-2" label={f.school} value={e.school} onChange={(v) => education.change(e.id, { school: v })} />
                  <Field label={f.degree} value={e.degree} placeholder={f.degreePh} onChange={(v) => education.change(e.id, { degree: v })} />
                  <Field label={f.field} value={e.field} onChange={(v) => education.change(e.id, { field: v })} />
                  <Field label={f.start} value={e.startDate} error={dateError(e.startDate, cvLang)} placeholder={f.datePh} onChange={(v) => education.change(e.id, { startDate: v })} />
                  <Field label={f.end} value={e.endDate} error={endDateError(e.startDate,e.endDate, cvLang)} placeholder={f.datePh} onChange={(v) => education.change(e.id, { endDate: v })} />
                  <Field label={f.gpa} value={e.gpa} placeholder="3.5/4" onChange={(v) => education.change(e.id, { gpa: v })} />
                  <div className="sm:col-span-2">
                    <TextArea label={f.description} rows={5} value={e.description} onChange={(v) => education.change(e.id, { description: v })} />
                    <AiSuggest
                      guest={!!guest}
                      lang={cvLang}
                      onApply={(description) => education.change(e.id, { description })}
                      params={() => ({
                        resumeId,
                        field: 'education',
                        language: cvLang,
                        title: e.school,
                        subtitle: [e.degree, e.field].filter(Boolean).join(' · '),
                        current: e.description,
                      })}
                    />
                  </div>
                </ItemRow>
              ))}
            </ul>
            <AddButton label={f.addEducation} onClick={education.add} />
          </>
        );
      case 'skills':
        return (
          <>
            {skillList}
            <p className="mt-10 text-[13px] text-slate-500">{f.languages}</p>
            <ul className="mt-2 border-t border-border">
              {languages.items.map((l) => (
                <li key={l.id} className="grid grid-cols-[1fr_1fr_auto] items-end gap-5 border-b border-border py-3">
                  <Field label={f.langName} value={l.name} placeholder="English" onChange={(v) => languages.change(l.id, { name: v })} />
                  <Field label={f.langLevel} value={l.level} placeholder={f.langLevelPh} onChange={(v) => languages.change(l.id, { level: v })} />
                  <button type="button" onClick={() => languages.remove(l.id)} className="mb-2 cursor-pointer text-sm text-slate-500 hover:text-danger">
                    {c.remove}
                  </button>
                </li>
              ))}
            </ul>
            <AddButton label={f.addLanguage} onClick={languages.add} />
          </>
        );
      case 'finish':
        return (
          <>
            <h3 className="text-[15px] font-medium text-ink">{c.steps.projects}</h3>
            <p className="mt-1 text-[13px] text-slate-500">{c.hints.projects}</p>
            <div className="mt-4">{renderStep('projects')}</div>
            <h3 className="mt-12 text-[15px] font-medium text-ink">{c.steps.certifications}</h3>
            <p className="mt-1 text-[13px] text-slate-500">{c.hints.certifications}</p>
            <div className="mt-4">{renderStep('certifications')}</div>
          </>
        );
      case 'projects':
        return (
          <>
            <ul className="border-t border-border">
              {projects.items.map((p, i) => (
                <ItemRow
                  key={p.id}
                  index={i}
                  title={p.name || c.untitled}
                  subtitle={p.role}
                  open={openItem === p.id}
                  onToggle={() => toggle(p.id)}
                  onRemove={() => projects.remove(p.id)}
                  removeLabel={c.remove}
                >
                  <Field label={f.projectName} value={p.name} onChange={(v) => projects.change(p.id, { name: v })} />
                  <Field label={f.projectRole} value={p.role} onChange={(v) => projects.change(p.id, { role: v })} />
                  <Field
                    className="sm:col-span-2"
                    label={f.tech}
                    value={(p.techStack ?? []).join(', ')}
                    onChange={(v) => projects.change(p.id, { techStack: v.split(',').map((s) => s.trimStart()) })}
                  />
                  <Field className="sm:col-span-2" label={f.link} value={p.link} onChange={(v) => projects.change(p.id, { link: v })} />
                  <div className="sm:col-span-2">
                    <TextArea label={f.description} rows={4} value={p.description} onChange={(v) => projects.change(p.id, { description: v })} />
                    <AiSuggest
                      guest={!!guest}
                      lang={cvLang}
                      onApply={(text) => projects.change(p.id, { description: text })}
                      params={() => ({
                        resumeId,
                        field: 'project',
                        language: cvLang,
                        title: p.name,
                        subtitle: [p.role, (p.techStack ?? []).filter(Boolean).join(', ')].filter(Boolean).join(' · '),
                        current: p.description,
                      })}
                    />
                  </div>
                </ItemRow>
              ))}
            </ul>
            <AddButton label={f.addProject} onClick={projects.add} />
          </>
        );
      case 'certifications':
        return (
          <>
            <ul className="border-t border-border">
              {certifications.items.map((x, i) => (
                <ItemRow
                  key={x.id}
                  index={i}
                  title={x.name || c.untitled}
                  subtitle={[x.issuer, x.date].filter(Boolean).join(' · ')}
                  open={openItem === x.id}
                  onToggle={() => toggle(x.id)}
                  onRemove={() => certifications.remove(x.id)}
                  removeLabel={c.remove}
                >
                  <Field className="sm:col-span-2" label={f.certName} value={x.name} onChange={(v) => certifications.change(x.id, { name: v })} />
                  <Field label={f.issuer} value={x.issuer} onChange={(v) => certifications.change(x.id, { issuer: v })} />
                  <Field label={f.date} value={x.date} error={dateError(x.date, cvLang)} placeholder={f.datePh} onChange={(v) => certifications.change(x.id, { date: v })} />
                  <Field className="sm:col-span-2" label={f.link} value={x.link} onChange={(v) => certifications.change(x.id, { link: v })} />
                </ItemRow>
              ))}
            </ul>
            <AddButton label={f.addCert} onClick={certifications.add} />

            <p className="mt-12 text-[13px] text-slate-500">{f.awards}</p>
            <ul className="mt-2 border-t border-border">
              {awards.items.map((a, i) => (
                <ItemRow
                  key={a.id}
                  index={i}
                  title={a.title || c.untitled}
                  subtitle={[a.issuer, a.year].filter(Boolean).join(' · ')}
                  open={openItem === a.id}
                  onToggle={() => toggle(a.id)}
                  onRemove={() => awards.remove(a.id)}
                  removeLabel={c.remove}
                >
                  <Field className="sm:col-span-2" label={f.awardTitle} value={a.title} onChange={(v) => awards.change(a.id, { title: v })} />
                  <Field label={f.issuer} value={a.issuer} onChange={(v) => awards.change(a.id, { issuer: v })} />
                  <Field label={f.year} value={a.year} error={awardYearError(a.year, cvLang)} placeholder="2025" onChange={(v) => awards.change(a.id, { year: v })} />
                  <div className="sm:col-span-2">
                    <TextArea label={f.description} rows={2} value={a.description} onChange={(v) => awards.change(a.id, { description: v })} />
                  </div>
                </ItemRow>
              ))}
            </ul>
            <AddButton label={f.addAward} onClick={awards.add} />
          </>
        );
    }
  };

  const goTo = (index: number) => {
    if (isForwardBlocked(index)) return;
    setActiveStep(steps[index]);
    setOpenItem(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div lang={cvLang} className="w-full pb-[clamp(2rem,5vw,4rem)]">
      {/* Top bar */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        {guest ? (
          <span className="text-sm text-slate-600">{c.guestNote}</span>
        ) : (
          <Link to={preparing ? `/candidate/resumes/ai-builder?session=${encodeURIComponent(generationId)}` : '/candidate/resumes'}
            className="inline-flex items-center gap-2 text-sm text-slate-600 hover:text-brand">
            <ArrowLeft size={15} aria-hidden="true" />
            {preparing ? (cvLang === 'vi' ? 'Chọn mẫu CV khác' : 'Choose another template') : c.back}
          </Link>
        )}
        {guest ? (
          <button type="button" onClick={guest.onRequireSignup} className={primaryButton}>
            {c.guestSave}
          </button>
        ) : (
        <div className="flex items-center gap-6">
          {notice ? (
            <span role="status" className={`max-w-[22rem] whitespace-pre-line text-sm ${notice.tone === 'error' ? 'text-danger' : 'text-brand'}`}>
              <span className="whitespace-pre-line">{notice.text}</span>
            </span>
          ) : (
            dirty && <span className="hidden text-sm text-slate-500 sm:inline">{c.unsaved}</span>
          )}
          {canOpenWord && !isPowerPointTemplate && !waitingForDocument && (
            <button type="button" onClick={() => void openWord()} disabled={saving || photoBusy || loadingWord} className={textLink + " text-ink"}>
              {cvLang === "vi" ? "Chỉnh sửa tài liệu" : "Edit document"}
            </button>
          )}
          {canOpenWord && uploadedPdf && !wordTemplate && (
            <>
              <button type="button" onClick={() => void openWord(false, "docx")} disabled={saving || photoBusy || loadingWord} className={textLink}>
                {cvLang === "vi" ? "Mở dưới dạng Word" : "Open as Word"}
              </button>
              <button type="button" onClick={() => void openWord(false, "pptx")} disabled={saving || photoBusy || loadingWord} className={textLink}>
                {cvLang === "vi" ? "Mở dưới dạng PowerPoint" : "Open as PowerPoint"}
              </button>
            </>
          )}
          {canOpenWord && !isPowerPointTemplate && !waitingForDocument && wordTemplate && (isEdit || wordDraft?.key === wordKey) && (
            <button type="button" onClick={() => void openWord(true)} disabled={saving || photoBusy || loadingWord} className={textLink + " text-ink"}>
              {cvLang === "vi" ? "Điền lại tài liệu từ form" : "Refill document from form"}
            </button>
          )}
          {canOpenWord && !isPowerPointTemplate && !waitingForDocument && isEdit && !wordDraft && (
            <button type="button" onClick={() => void reviewWordFields()} disabled={saving || loadingWord} className={textLink + " text-ink"}>
              {cvLang === "vi" ? "Đọc lại từ tài liệu" : "Read fields from document"}
            </button>
          )}
          {canRegenerate && <button type="button" onClick={() => save(false, true)} disabled={lockedTemplate || saving || photoBusy || aiBusy || missingIdentity} className={`${textLink} text-ink`}>
            {cvLang === 'vi' ? 'Tạo lại bằng AI' : 'Regenerate with AI'}
          </button>}
          {!preparing && <button type="button" onClick={() => save(true)} disabled={lockedTemplate || waitingForDocument || saving || photoBusy || missingIdentity} className={`${textLink} text-ink`}>
            {c.saveDraft}
          </button>}
          <button type="button" onClick={() => save(false)} disabled={lockedTemplate || waitingForDocument || saving || photoBusy || missingIdentity || (preparing && aiBusy)} className={primaryButton}>
            {generateMutation.isPending ? generatingLabel : preparing ? generateLabel : saving ? c.saving : c.save}
          </button>
        </div>
        )}
      </div>
      {editingWord && <Suspense fallback={<p role="status">{cvLang === "vi" ? "Đang tải trình chỉnh sửa…" : "Loading editor…"}</p>}>
        <WordDocumentEditor title={cv.name || "CV"} word={editingWord}
          onClose={() => setEditingWord(undefined)} onSave={async (bytes) => {
            if (isEdit && (!wordTemplate || resumeQuery.data?.templateId === template.id)) {
              await saveResumeWord(resumeId!, bytes);
              setWordDraft(undefined);
            } else {
              setWordDraft({ bytes, key: wordKey });
              allowLeave.current = false;
              setDirty(true);
              setNotice({ tone: "ok", text: cvLang === "vi" ? "Đã giữ tài liệu trong bản nháp. Lưu CV để lưu lên hệ thống." : "Document changes are staged. Save the CV to store them." });
            }
          }} />
      </Suspense>}
      <ProfileIdentityNotice        className="mt-4"
        missing={missingIdentityNames}
        lang={cvLang}
        action={cvLang === 'vi' ? (preparing ? 'tạo CV theo JD' : 'lưu CV') : (preparing ? 'generate this CV' : 'save this CV')}
      />
      {preparing && !isPowerPointTemplate && !waitingForDocument && <div className="mt-4 space-y-2 rounded-lg border border-border bg-surface p-4 text-sm text-slate-700">
        <p>{cvLang === 'vi'
          ? 'Nhập những thông tin bạn có về kinh nghiệm, học vấn, kỹ năng, dự án, chứng chỉ, giải thưởng và ngoại ngữ. Vị trí ứng tuyển lấy từ JD. Thông tin liên hệ lấy từ hồ sơ cá nhân. AI sẽ viết phần Giới thiệu bản thân và sắp xếp nội dung từ thông tin bạn nhập. Bạn có thể chỉnh sửa bản nháp trước khi lưu.'
          : 'Enter any experience, education, skills, projects, certifications, awards and languages you have. The job title comes from the JD. Contact details come from your personal profile. AI will draft your professional summary and organize your entries. You can edit the draft before saving.'}</p>
        {openSections.length > 0 && (
          <p>{cvLang === 'vi' ? 'Mục còn trống trong mẫu' : 'Empty template sections'}{' · '}
            {openSections.map(field => c.steps[field]).join(', ')}.
          </p>
        )}
      </div>}

      {/* Mobile switch */}
      <div className="mt-6 flex border-b border-border lg:hidden" role="tablist">
        {(['edit', 'preview'] as const).map((view) => (
          <button
            key={view}
            type="button"
            role="tab"
            aria-selected={mobileView === view}
            onClick={() => setMobileView(view)}
            className={`-mb-px flex-1 cursor-pointer border-b-2 pb-3 text-sm ${mobileView === view ? 'border-ink text-ink' : 'border-transparent text-slate-500'}`}
          >
            {view === 'edit' ? c.edit : c.preview}
          </button>
        ))}
      </div>

      <div className="mt-6 grid grid-cols-[minmax(0,1fr)] gap-[clamp(2rem,4vw,4rem)] lg:mt-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        {/* Form */}
        <section className={mobileView === 'edit' ? '' : 'hidden lg:block'} aria-label={c.edit}>
          <p className="text-sm text-brand">{isEdit ? c.editLabel : c.newLabel}</p>
          <div className="mt-4 grid gap-6 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
            <label className="block">
              <span className="text-[13px] text-slate-500">{c.cvName}</span>
              <input
                value={cv.name ?? ''}
                placeholder={c.cvNamePlaceholder}
                onChange={(e) => update({ name: e.target.value })}
                className="w-full border-0 border-b border-slate-300 bg-transparent px-0 py-2 text-[clamp(1.25rem,2vw,1.625rem)] tracking-[-0.01em] text-ink placeholder:text-slate-300 focus:border-ink focus:outline-none focus:ring-0"
              />
            </label>
            <div>
              <span className="text-[13px] text-slate-500">{c.cvLanguage}</span>
              <div className="mt-2 flex gap-4">
                {(['Vietnamese', 'English'] as const).map((lang) => (
                  <button
                    key={lang}
                    type="button"
                    onClick={() => update({ language: lang })}
                    aria-pressed={cvLang === toLanguageCode(lang)}
                    className={`cursor-pointer border-b pb-1 text-sm ${cvLang === toLanguageCode(lang) ? 'border-ink text-ink' : 'border-transparent text-slate-500 hover:text-ink'}`}
                  >
                    {lang === 'Vietnamese' ? 'Tiếng Việt' : 'English'}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {waitingForDocument ? (
            <div className="mt-8">
              {documentFields.isError ? <>
                <p role="alert" className="text-sm text-danger">{cvLang === 'vi' ? 'Không đọc được các trường của mẫu.' : 'Could not load the template fields.'}</p>
                <button type="button" className={textLink} onClick={() => void documentFields.refetch()}>{cvLang === 'vi' ? 'Thử lại' : 'Retry'}</button>
              </> : <Loading />}
            </div>
          ) : <>
          {/* Completeness */}
          <div className="mt-8">
            <div className="flex items-baseline justify-between text-sm">
              <span className="text-slate-500">{c.completeness}</span>
              <span className="tabular-nums text-ink">{percent}%</span>
            </div>
            <div className="mt-2 h-px w-full bg-slate-200">
              <div className="h-px bg-brand transition-[width] duration-300" style={{ width: `${percent}%` }} />
            </div>
          </div>

          {/* Steps */}
          <nav className="mt-8 border-b border-border" aria-label={c.sections}>
            <ol className="flex flex-wrap gap-x-6 gap-y-1">
              {steps.map((key, i) => (
                <li key={key}>
                  <button
                    type="button"
                    onClick={() => goTo(i)}
                    disabled={isForwardBlocked(i)}
                    aria-current={i === step ? 'step' : undefined}
                    className={`-mb-px flex cursor-pointer items-baseline gap-2 border-b-2 pb-3 text-sm transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${
                      i === step ? 'border-ink text-ink' : 'border-transparent text-slate-500 hover:text-ink'
                    }`}
                  >
                    <span className="tabular-nums text-slate-400">{String(i + 1).padStart(2, '0')}</span>
                    {c.steps[key]}
                  </button>
                </li>
              ))}
            </ol>
          </nav>

          <div className="mt-8">
            <h2 className="text-[clamp(1.375rem,2.2vw,1.75rem)] font-normal tracking-[-0.01em] text-ink">{c.steps[stepKey]}</h2>
            <p className="mt-2 max-w-[36rem] text-[15px] leading-7 text-slate-600">{c.hints[stepKey]}</p>
            <StepTipsPanel tips={STEP_TIPS[cvLang][tipsKey]} checks={stepChecks(tipsKey, cv, cvLang)} lang={cvLang} />
            <div ref={stepFormRef} className="mt-8 space-y-6">
              {!groupedFields || stepKey === 'personal' ? renderStep() : (
                <>
                  {skillColumns.map((column) => typeof column === 'number'
                    ? <div key={column}>{column === 0 ? skillNamesInput : skillLevelsInput}</div>
                    : <div key={column.id} className="grid gap-3">
                        {(cv.skills ?? []).map((name) => <fieldset key={name}>
                          <legend className="text-sm font-medium">{name}</legend>
                          <CustomListInput field={column} vi={cvLang === 'vi'} value={cv.skillListValues?.[name]?.[column.id] ?? ''}
                            onChange={(value) => update({ skillListValues: { ...cv.skillListValues,
                              [name]: { ...cv.skillListValues?.[name], [column.id]: value },
                            } })} />
                        </fieldset>)}
                      </div>)}
                  {templateStepFields.length > 0 && <PowerPointFieldsForm fields={templateStepFields} cv={cv} templateId={template.id}
                    vi={cvLang === 'vi'} lockIdentity={lockIdentity} assist={{ resumeId }} update={update} />}
                  {stepKey === 'finish' && needsDocumentFields &&
                    <UnmappedDocumentNotice fields={boundFields ?? []} vi={cvLang === 'vi'} />}
                </>
              )}
              {stepKey === 'skills' && (
                <p role="note" className="text-[13px] leading-6 text-slate-500">{f.gitSkillNote}</p>
              )}
            </div>
          </div>

          {stepKey === 'experience' && !experienceEntered && (
            <div role="note" className="mt-10 rounded-xl border border-warning/40 bg-amber-50/60 p-4 text-sm leading-6 text-ink">
              <p className="font-medium">
                {cvLang === 'vi' ? 'Bạn đang bỏ qua phần Kinh nghiệm' : 'You are skipping Experience'}
              </p>
              <p className="mt-1 text-slate-700">
                {cvLang === 'vi' ? 'CV không có kinh nghiệm thường gặp các vấn đề sau:' : 'A CV without experience usually runs into:'}
              </p>
              <ul className="mt-1 list-disc pl-5 text-slate-700">
                {(cvLang === 'vi'
                  ? ['Khó đánh giá CV: hệ thống và nhà tuyển dụng không có bằng chứng về kỹ năng.', 'Khó tìm được công việc phù hợp: gợi ý việc làm và điểm ATS sẽ thấp hơn.', 'Tư vấn viên khó góp ý cụ thể cho bạn.']
                  : ['Hard to evaluate: no evidence of your skills for the system or recruiters.', 'Harder to find a matching job: recommendations and ATS scores drop.', 'Consultants have less to give specific feedback on.']
                ).map((line) => <li key={line}>{line}</li>)}
              </ul>
              <p className="mt-2 text-slate-700">
                {cvLang === 'vi'
                  ? 'Chưa đi làm? Bạn có thể ghi thực tập, dự án môn học, đồ án, việc làm thêm hoặc hoạt động câu lạc bộ.'
                  : 'No job yet? Add internships, course projects, a capstone, part-time work or club activities.'}
              </p>
              <button type="button" onClick={openExperienceFromNote} className="mt-3 inline-flex items-center gap-1.5 text-sm text-brand underline underline-offset-4">
                <Plus size={14} aria-hidden="true" />
                {focusBoundExperience ? (cvLang === 'vi' ? 'Điền kinh nghiệm' : 'Enter experience') : f.addExperience}
              </button>
            </div>
          )}

          <div className="mt-12 flex flex-wrap items-center justify-between gap-4 border-t border-border pt-6">
            {step > 0 ? (
              <button type="button" onClick={() => goTo(step - 1)} className={`${textLink} text-ink`}>
                <ArrowLeft size={14} aria-hidden="true" />
                {c.prev}
              </button>
            ) : (
              <span />
            )}
            {isLast ? (
              <button type="button" onClick={() => save(false)} disabled={lockedTemplate || saving || photoBusy || missingIdentity || (preparing && aiBusy)} className={primaryButton}>
                {guest ? c.guestSave : generateMutation.isPending ? generatingLabel : preparing ? generateLabel : saving ? c.saving : c.finish}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => goTo(step + 1)}
                disabled={isForwardBlocked(step + 1)}
                className={`${primaryButton} disabled:cursor-not-allowed disabled:opacity-50`}
              >
                {c.next(c.steps[steps[step + 1]])}
                <ArrowRight size={16} aria-hidden="true" />
              </button>
            )}
          </div>
          </>}
        </section>

        {/* Live preview */}
        <aside className={mobileView === 'preview' ? '' : 'hidden lg:block'} aria-label={c.preview}>
          <div className="lg:sticky lg:top-6">
            <div className="flex flex-wrap items-end justify-between gap-4 border-b border-border pb-3">
              <label className="block min-w-0">
                <span className="text-[13px] text-slate-500">{c.template}</span>
                {guest ? (
                  <span className="mt-1 block text-[15px] text-ink">
                    {template.name}
                    <button type="button" onClick={guest.onRequireSignup} className="ml-3 cursor-pointer border-b border-brand text-[13px] text-brand">
                      {c.guestTemplate}
                    </button>
                  </span>
                ) : generationId ? (
                  <span className="mt-1 block text-[15px] text-ink">{template.name}</span>
                ) : (
                <select
                  value={template.id}
                  onChange={(e) => {
                    const selected = templates.find((t) => t.id === e.target.value);
                    if (!selected?.canUse) {
                      setLockedChoiceId(e.target.value);
                      return;
                    }
                    setLockedChoiceId(undefined);
                    setTemplateChoice({ routeId: routeTemplateId, id: selected.id });
                    allowLeave.current = false;
                    setDirty(true);
                  }}
                  aria-label={c.changeTemplate}
                  className="mt-1 block max-w-full cursor-pointer truncate border-0 bg-transparent p-0 pr-6 text-[15px] text-ink focus:outline-none focus:ring-0"
                >
                  {templates.map((t) => (
                    <option key={t.id} value={t.id}>
                      {!guest && !t.canUse ? '🔒 ' : t.requiresPaidPlan ? '👑 ' : ''}{t.name}
                    </option>
                  ))}
                </select>
                )}
              </label>
              {!guest && (template.canUse ? template.requiresPaidPlan && <TemplatePlanBadge vi={cvLang === 'vi'} /> : <TemplateLockBadge template={template} vi={cvLang === 'vi'} />)}
              {isPowerPointTemplate ? (
                <label className="flex items-center gap-2 text-sm text-slate-600">Slide
                  <select value={powerPointSlide} onChange={(event) => setPowerPointSlide(Number(event.target.value))} className="rounded-md border border-border px-2 py-1">
                    {Array.from({ length: documentFields.data?.slideCount ?? 0 }, (_, index) => <option key={index} value={index}>{index + 1}</option>)}
                  </select>
                </label>
              ) : <span className="text-sm tabular-nums text-slate-500">{c.pages(pageCount)}</span>}
            </div>
            {template.source === 'local' && !guest && (
              <p className="mt-3 text-[13px] leading-6 text-slate-600">
                {cv.templateId ? c.localTemplateSavedPdf : c.localTemplateDefaultPdf}
              </p>
            )}
            <div className="mt-5 max-h-none overflow-y-auto border border-border bg-slate-100 p-[clamp(0.75rem,1.5vw,1.25rem)] lg:max-h-[calc(var(--vh100)-9rem)]">
              <div
                className={`mx-auto max-w-[794px] shadow-[0_1px_2px_rgba(23,32,28,0.08)] ${guest ? 'select-none print:hidden [&_iframe]:pointer-events-none' : ''}`}
                onContextMenu={guest ? (e) => e.preventDefault() : undefined}
              >
                {lockedTemplate ? (
                  <TemplatePlanNotice template={template} vi={cvLang === 'vi'} />
                ) : waitingForDocument ? <Loading />
                : isPowerPointTemplate ? (
                  powerPointPreview.data ? <img className="mx-auto block w-full bg-white" src={powerPointPreview.data.image} alt={`Slide ${powerPointSlide + 1}`} />
                    : <p className="bg-white p-5 text-sm" role={powerPointPreview.isError || powerPointDocument.isError ? 'alert' : 'status'}>
                      {powerPointPreview.isError || powerPointDocument.isError ? c.loadError : c.preview}
                    </p>
                ) : isWordTemplate ? (
                  wordPreview.data ? <Suspense fallback={<Loading />}>
                    <WordDocumentPreview word={wordPreview.data} title={c.preview} height="1123px" />
                  </Suspense>
                    : <p className="bg-white p-5 text-sm" role={wordPreview.isError ? 'alert' : 'status'}>
                      {wordPreview.isError ? authErrorMessage(wordPreview.error, c.loadError) : c.preview}
                    </p>
                ) : serverRendered && !previewHtml ? (
                  <p className="bg-white p-5 text-sm" role={serverPreview.isError ? 'alert' : 'status'}>
                    {serverPreview.isError ? authErrorMessage(serverPreview.error, c.loadError) : c.preview}
                  </p>
                ) : <ResumePaper html={previewHtml} title={c.preview} showPageBreaks onPageCount={setPageCount} />}
              </div>
            </div>
            {!lockedTemplate && lockedChoice && <TemplatePlanNotice template={lockedChoice} vi={cvLang === 'vi'} />}
          </div>
        </aside>
      </div>
    </div>
  );
}

/**
 * A Word/PowerPoint template only fills the fields its author bound. Any other text in the file stays the
 * template's sample content, so tell the candidate which of their CV parts have no place in it.
 */
function UnmappedDocumentNotice({ fields, vi }: { fields: string[]; vi: boolean }) {
  const has = (pattern: RegExp) => fields.some((field) => pattern.test(field));
  // Liệt kê mọi phần chính mà mẫu không tự điền, kể cả khi ứng viên chưa nhập: chữ ở đó trong file là của mẫu.
  const missing = [
    !has(/^email$/i) && (vi ? 'Email' : 'Email'),
    !has(/^phone$/i) && (vi ? 'Số điện thoại' : 'Phone'),
    !has(/^professionalSummary$/i) && (vi ? 'Giới thiệu bản thân' : 'Summary'),
    !has(/^experience/i) && (vi ? 'Kinh nghiệm' : 'Experience'),
    !has(/^education/i) && (vi ? 'Học vấn' : 'Education'),
    !has(/^skill/i) && (vi ? 'Kỹ năng' : 'Skills'),
  ].filter((label): label is string => Boolean(label));
  if (!missing.length) return null;
  return (
    <p role="note" className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm leading-6 text-amber-900">
      {vi
        ? `Mẫu này không tự điền: ${missing.join(', ')}. Nếu tài liệu có những phần này thì đó vẫn là nội dung mẫu, không phải của bạn. Hãy sửa trực tiếp bằng "Chỉnh sửa tài liệu" trước khi lưu, hoặc chọn mẫu khác.`
        : `This template does not fill: ${missing.join(', ')}. If the document has these parts, they still show the template's sample text, not yours. Edit them with "Edit document" before saving, or choose another template.`}
    </p>
  );
}
