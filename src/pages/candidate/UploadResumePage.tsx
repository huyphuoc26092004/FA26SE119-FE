import { useState, useRef } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, ArrowRight, X } from 'lucide-react';
import type { ReactNode } from 'react';
import { simulateAiCvExtraction, updateResume } from '../../services/candidateService';
import { ResumePhotoField } from './resume-builder/ResumePhotoField';
import { authErrorMessage } from '../../services/authService';
import type { Resume, WorkExperience } from '../../types/domain';
import { useTranslation } from '../../i18n';
import {
  getProfilePersonal,
  normalizeDob,
  personalFromCv,
  samePersonal,
  savePersonalToProfile,
  syncPersonalToOtherResumes,
  type PersonalInfo,
} from '../../services/cvPersonalInfo';
import { formatDob } from '../../utils/resumeTemplateRender';
import { SkillLevelEditor, SkillSuggestions } from './resume-builder/SkillLevelEditor';
import { dedupeSkills, extractSkills, sameSkill } from '../../utils/skillTools';
import { AiSuggest } from './resume-builder/BuilderAssist';

/** Chỉ nhận CV dạng PDF hoặc DOCX (định dạng nhà tuyển dụng nhận phổ biến). */
const ACCEPTED_CV = /\.(pdf|docx)$/i;

/** Các ô thông tin cá nhân so với hồ sơ khi tải CV lên. */
const PERSONAL_ROWS = ['fullName', 'dob', 'email', 'phone', 'location'] as const;

// Short page-only strings that have no i18n key yet.
const copy = {
  vi: {
    back: 'Quay lại CV của tôi',
    pageLabel: 'Tải CV lên',
    headline: 'Có sẵn CV rồi.',
    headlineAccent: 'Trích xuất thông tin để kiểm tra.',
    intro:
      'Tải lên file PDF hoặc DOCX. AI tự trích xuất thông tin và chấm điểm ATS, bạn chỉ cần kiểm tra lại.',
    choose: 'Chọn file CV từ máy của bạn',
    dropHint: 'hoặc kéo thả file vào đây',
    formats: 'Chỉ nhận PDF hoặc DOCX · tối đa 10 MB',
    wrongFormat: 'Chỉ nhận file CV dạng PDF hoặc DOCX.',
    dob: 'Ngày sinh',
    conflictTitle: 'Khác với hồ sơ của bạn',
    conflictNote: 'Hồ sơ ứng viên là nguồn thông tin cá nhân chung cho mọi CV. Chọn giá trị đúng; khi lưu, hồ sơ và các CV khác sẽ được cập nhật theo để không bị lệch.',
    conflictCv: 'Trong CV',
    conflictProfile: 'Trong hồ sơ',
    useProfile: 'Dùng theo hồ sơ',
    useAllProfile: 'Dùng tất cả theo hồ sơ',
    syncNote: 'Khi lưu, họ tên, ngày sinh và liên hệ ở trên được ghi vào hồ sơ và đồng bộ sang các CV khác của bạn.',
    convert: 'Lưu và chuyển sang mẫu của hệ thống',
    convertNote: 'Đổ nội dung CV này vào một mẫu của hệ thống (có ô ảnh, ngày sinh) để chỉnh sửa hoặc làm theo JD.',
    labels: { fullName: 'Họ và tên', dob: 'Ngày sinh', email: 'Email', phone: 'Số điện thoại', location: 'Địa chỉ' },
    browse: 'Duyệt file',
    uploadFailed: 'Không tải lên được CV. Vui lòng thử lại.',
    parsingHeadline: 'Đang đọc CV.',
    parsingAccent: 'Chỉ mất vài giây.',
    parsingFile: 'Đang phân tích tệp',
    done: 'Xong',
    running: 'Đang chạy',
    reviewLabel: 'Kiểm tra CV',
    reviewHeadline: 'Đã đọc xong CV.',
    reviewAccent: 'Kiểm tra lại trước khi lưu.',
    reviewIntro:
      'Vui lòng đối chiếu thông tin đã trích xuất với CV gốc, sửa các mục chưa đúng và bổ sung phần còn thiếu trước khi lưu.',
    uploadAnother: 'Tải tệp khác',
    sectionGeneral: 'Thông tin chung & liên hệ',
    cvName: 'Tên bản CV *',
    targetRole: 'Vị trí ứng tuyển mục tiêu *',
    fullName: 'Họ và tên',
    email: 'Email',
    phone: 'Số điện thoại',
    location: 'Địa điểm / thành phố',
    summary: 'Tóm tắt chuyên môn (Professional Summary)',
    sectionSkills: 'Kỹ năng chuyên môn',
    skillsNote: 'Bấm × để xoá kỹ năng nhận diện sai, hoặc nhập để thêm kỹ năng còn thiếu.',
    skillCount: (n: number) => `${n} kỹ năng`,
    skillPlaceholder: 'Nhập kỹ năng bổ sung (VD: Docker, AWS, Next.js…)',
    add: 'Thêm',
    removeSkill: (s: string) => `Xoá ${s}`,
    sectionExperience: 'Kinh nghiệm làm việc',
    experienceNote: 'Kiểm tra thời gian, chức danh và mô tả công việc đã trích xuất.',
    addRole: '+ Thêm vị trí',
    role: 'Chức danh / vị trí',
    company: 'Tên công ty',
    start: 'Thời gian bắt đầu',
    end: 'Thời gian kết thúc',
    description: 'Mô tả trách nhiệm & thành tựu',
    remove: 'Xoá',
    atsTitle: 'Điểm ATS ước tính',
    atsNote: 'Điểm do hệ thống chấm khi phân tích CV; chưa có điểm thì hiện dấu —.',
    format: 'Định dạng & bố cục',
    keywords: 'Từ khoá chuyên môn',
    quantified: 'Định lượng thành tích',
    fileTitle: 'Thông tin tệp',
    fileName: 'Tên tệp gốc',
    fileSize: 'Kích thước',
    extractedAt: 'Thời gian trích xuất',
    justNow: 'Vừa xong',
    warnings: 'Ghi chú khi trích xuất',
    showRaw: 'Xem văn bản thô',
    hideRaw: 'Ẩn văn bản thô',
    noRaw: 'Không có dữ liệu thô.',
    saveNote: 'Kiểm tra kỹ các thông tin trước khi lưu bản CV.',
  },
  en: {
    back: 'Back to my CVs',
    pageLabel: 'Upload CV',
    headline: 'Already have a CV?',
    headlineAccent: 'Extract the details for review.',
    intro:
      'Upload a PDF or DOCX file. AI extracts the details and scores it for ATS — you only need to review.',
    choose: 'Choose a CV file from your computer',
    dropHint: 'or drag and drop it here',
    formats: 'PDF or DOCX only · up to 10 MB',
    wrongFormat: 'Only PDF or DOCX CV files are accepted.',
    dob: 'Date of birth',
    conflictTitle: 'Different from your profile',
    conflictNote: 'Your profile is the single source of personal details for every CV. Pick the right value; on save, your profile and other CVs are updated so they stay consistent.',
    conflictCv: 'In this CV',
    conflictProfile: 'In your profile',
    useProfile: 'Use profile value',
    useAllProfile: 'Use all profile values',
    syncNote: 'On save, the name, birth date and contact details above are written to your profile and synced to your other CVs.',
    convert: 'Save and switch to a system template',
    convertNote: 'Pour this CV into a system template (with photo and birth date) to edit it or tailor it to a JD.',
    labels: { fullName: 'Full name', dob: 'Date of birth', email: 'Email', phone: 'Phone', location: 'Address' },
    browse: 'Browse files',
    uploadFailed: 'Could not upload the CV. Please try again.',
    parsingHeadline: 'Reading your CV.',
    parsingAccent: 'This takes a few seconds.',
    parsingFile: 'Analysing file',
    done: 'Done',
    running: 'Running',
    reviewLabel: 'Review CV',
    reviewHeadline: 'Your CV has been read.',
    reviewAccent: 'Check it before saving.',
    reviewIntro:
      'Compare the extracted details with your original CV, correct any errors and fill in missing information before saving.',
    uploadAnother: 'Upload another file',
    sectionGeneral: 'General & contact details',
    cvName: 'CV name *',
    targetRole: 'Target position *',
    fullName: 'Full name',
    email: 'Email',
    phone: 'Phone',
    location: 'Location / city',
    summary: 'Professional summary',
    sectionSkills: 'Skills',
    skillsNote: 'Click × to remove a wrongly detected skill, or type to add a missing one.',
    skillCount: (n: number) => `${n} skills`,
    skillPlaceholder: 'Add a skill (e.g. Docker, AWS, Next.js…)',
    add: 'Add',
    removeSkill: (s: string) => `Remove ${s}`,
    sectionExperience: 'Work experience',
    experienceNote: 'Check dates, titles and descriptions that were extracted.',
    addRole: '+ Add position',
    role: 'Job title',
    company: 'Company',
    start: 'Start date',
    end: 'End date',
    description: 'Responsibilities & achievements',
    remove: 'Remove',
    atsTitle: 'Estimated ATS score',
    atsNote: 'Scored by the system when the CV is analysed; shows — until then.',
    format: 'Format & layout',
    keywords: 'Domain keywords',
    quantified: 'Quantified results',
    fileTitle: 'File details',
    fileName: 'Original file',
    fileSize: 'Size',
    extractedAt: 'Extracted',
    justNow: 'Just now',
    warnings: 'Extraction notes',
    showRaw: 'Show raw text',
    hideRaw: 'Hide raw text',
    noRaw: 'No raw data.',
    saveNote: 'Check every detail before saving the CV.',
  },
};

const textLink =
  'inline-flex items-center gap-1 border-b border-current pb-px text-sm transition-colors duration-150 hover:text-brand cursor-pointer';

const primaryButton =
  'inline-flex min-h-11 items-center justify-center gap-3 rounded-full bg-ink px-6 py-2.5 text-sm font-medium text-white transition-colors duration-150 hover:bg-brand-800 disabled:pointer-events-none disabled:opacity-50 cursor-pointer';

const lineInput =
  'w-full border-0 border-b border-slate-300 bg-transparent px-0 py-2 text-[15px] text-ink outline-none transition-colors duration-150 placeholder:text-slate-400 focus-visible:border-ink';

/** Small label above an underlined control. */
function Field({
  label,
  htmlFor,
  className = '',
  children,
}: {
  label: string;
  htmlFor?: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div className={`min-w-0 ${className}`}>
      <label htmlFor={htmlFor} className="block text-xs text-slate-600">
        {label}
      </label>
      {children}
    </div>
  );
}

/** Numbered section heading with a rule underneath. */
function SectionHead({
  index,
  title,
  note,
  action,
}: {
  index: string;
  title: string;
  note?: string;
  action?: ReactNode;
}) {
  return (
    <div className="border-b border-ink pb-3">
      <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-2">
        <h2 className="flex items-baseline gap-3 text-[clamp(1.25rem,2vw,1.625rem)] font-normal tracking-[-0.01em] text-ink">
          <span className="text-xs tabular-nums tracking-normal text-slate-500">{index}</span>
          {title}
        </h2>
        {action}
      </div>
      {note && <p className="mt-2 max-w-2xl text-[13px] leading-6 text-slate-600">{note}</p>}
    </div>
  );
}

export default function UploadResumePage() {
  const { t, isVietnamese } = useTranslation();
  const c = isVietnamese ? copy.vi : copy.en;
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Flow states: 'upload' -> 'parsing' -> 'review'
  const [flowState, setFlowState] = useState<'upload' | 'parsing' | 'review'>('upload');
  const [parsingStep, setParsingStep] = useState(0);
  const [selectedFileName, setSelectedFileName] = useState<string>('');
  const [selectedFileSize, setSelectedFileSize] = useState<number>(0);
  const [dragOver, setDragOver] = useState(false);
  const [showRawText, setShowRawText] = useState(false);

  // Extracted and editable data
  const [extractedData, setExtractedData] = useState<Partial<Resume>>({});
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [newSkillInput, setNewSkillInput] = useState('');
  const [photoBusy, setPhotoBusy] = useState(false);

  // Handle file selection
  const profileQuery = useQuery({ queryKey: ['profile-personal'], queryFn: getProfilePersonal, staleTime: 60_000 });
  const profile: PersonalInfo = profileQuery.data ?? {};
  const [afterSave, setAfterSave] = useState<'details' | 'template'>('details');

  const handleStartParsing = async (file: File) => {
    if (!ACCEPTED_CV.test(file.name)) {
      setUploadError(c.wrongFormat);
      return;
    }
    setSelectedFileName(file.name);
    setSelectedFileSize(file.size);
    setUploadError(null);
    setFlowState('parsing');
    setParsingStep(1);

    // Progressive step simulation for realistic AI feel
    const t1 = setTimeout(() => setParsingStep(2), 350);
    const t2 = setTimeout(() => setParsingStep(3), 700);
    const t3 = setTimeout(() => setParsingStep(4), 1050);
    const t4 = setTimeout(() => setParsingStep(5), 1350);

    try {
      const parsed = await simulateAiCvExtraction(file, isVietnamese ? 'vi' : 'en');
      clearTimeout(t1);
      clearTimeout(t2);
      clearTimeout(t3);
      clearTimeout(t4);
      setExtractedData({ ...parsed, dob: normalizeDob(parsed.dob) });
      setFlowState('review');
    } catch (error) {
      clearTimeout(t1);
      clearTimeout(t2);
      clearTimeout(t3);
      clearTimeout(t4);
      setUploadError(authErrorMessage(error, c.uploadFailed));
      setFlowState('upload');
    }
  };

  const handleFileDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragOver(false);
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      const file = e.dataTransfer.files[0];
      handleStartParsing(file);
    }
  };

  const handleFileInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const file = e.target.files[0];
      e.target.value = '';
      handleStartParsing(file);
    }
  };

  // Mutations to save confirmed CV
  const saveCvMutation = useMutation({
  mutationFn: async (data: Partial<Resume>) => {
    if (!data.id) {
      throw new Error('Không tìm thấy ID của CV đã upload');
    }
    const saved = await updateResume(data.id, data);
    // Hồ sơ là nguồn chung: ghi thông tin cá nhân đã xác nhận rồi đồng bộ các CV khác.
    const personal = personalFromCv(data);
    if (!samePersonal(personal, profile)) {
      try {
        await savePersonalToProfile(personal);
        await syncPersonalToOtherResumes(personal, saved.id);
      } catch {
        // CV đã lưu; đồng bộ lỗi thì lần mở trình tạo CV sau sẽ đồng bộ lại.
      }
    }
    return saved;
  },

  onSuccess: (saved) => {
    queryClient.invalidateQueries({ queryKey: ['resumes'] });
    queryClient.invalidateQueries({ queryKey: ['profile-personal'] });
    queryClient.invalidateQueries({ queryKey: ['profile'] });
    queryClient.invalidateQueries({ queryKey: ['me'] });
    navigate(afterSave === 'template' ? `/candidate/resumes/${saved.id}/edit` : `/candidate/resumes/${saved.id}`);
  },
});

  const handleConfirmAndSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (photoBusy || saveCvMutation.isPending) return;
    const submitter = (e.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null;
    setAfterSave(submitter?.value === 'template' ? 'template' : 'details');
    saveCvMutation.mutate(extractedData);
  };

  const fold = (key: (typeof PERSONAL_ROWS)[number], v?: string) =>
    key === 'dob' ? normalizeDob(v) : (v ?? '').trim().toLowerCase().replace(/\s+/g, ' ');
  const conflicts = PERSONAL_ROWS.filter((key) => {
    const fromProfile = profile[key];
    return Boolean(fromProfile?.trim()) && fold(key, fromProfile) !== fold(key, extractedData[key] as string | undefined);
  });
  const applyProfileValues = (keys: readonly (typeof PERSONAL_ROWS)[number][]) =>
    setExtractedData((prev) => ({ ...prev, ...Object.fromEntries(keys.map((k) => [k, profile[k]])) }));
  const shown = (key: (typeof PERSONAL_ROWS)[number], v?: string) => (key === 'dob' ? formatDob(v) : v) || '—';

  // Skill management in review mode
  const handleAddSkill = (skill: string) => {
    const trimmed = skill.trim();
    if (!trimmed) return;
    const current = extractedData.skills || [];
    if (!current.some((s) => sameSkill(s, trimmed))) {
      setExtractedData((prev) => ({
        ...prev,
        skills: dedupeSkills([...current, trimmed]),
      }));
    }
    setNewSkillInput('');
  };

  const handleRemoveSkill = (skillToRemove: string) => {
    const current = extractedData.skills || [];
    setExtractedData((prev) => ({
      ...prev,
      skills: current.filter((s) => s !== skillToRemove),
    }));
  };

  // Experience management in review mode
  const handleUpdateExperience = (index: number, field: keyof WorkExperience, value: WorkExperience[keyof WorkExperience]) => {
    const list = [...(extractedData.experience || [])];
    if (list[index]) {
      list[index] = { ...list[index], [field]: value };
      setExtractedData((prev) => ({ ...prev, experience: list }));
    }
  };

  const handleAddExperienceItem = () => {
    const newItem: WorkExperience = {
      id: `exp-${Date.now()}`,
      role: 'Vị trí công việc',
      company: 'Tên công ty',
      startDate: '01/2023',
      endDate: 'Hiện tại',
      isCurrent: true,
      description: 'Mô tả trách nhiệm và kết quả đạt được…',
    };
    setExtractedData((prev) => ({
      ...prev,
      experience: [newItem, ...(prev.experience || [])],
    }));
  };

  const handleRemoveExperience = (index: number) => {
    const list = [...(extractedData.experience || [])];
    list.splice(index, 1);
    setExtractedData((prev) => ({ ...prev, experience: list }));
  };

  const parsingSteps = [
    { step: 1, label: t('resumes.parsingStep1') },
    { step: 2, label: t('resumes.parsingStep2') },
    { step: 3, label: t('resumes.parsingStep3') },
    { step: 4, label: t('resumes.parsingStep4') },
    { step: 5, label: t('resumes.parsingStep5') },
  ];

  const heading =
    flowState === 'review'
      ? { label: c.reviewLabel, main: c.reviewHeadline, accent: c.reviewAccent, intro: c.reviewIntro }
      : flowState === 'parsing'
      ? { label: c.pageLabel, main: c.parsingHeadline, accent: c.parsingAccent, intro: c.intro }
      : { label: c.pageLabel, main: c.headline, accent: c.headlineAccent, intro: c.intro };

  return (
    <div className="w-full max-w-[min(100%,84rem)] pb-[clamp(2rem,5vw,4rem)]">
      <Link to="/candidate/resumes" className={`${textLink} text-slate-600 hover:text-ink`}>
        <ArrowLeft size={14} aria-hidden="true" />
        {c.back}
      </Link>

      {/* Headline */}
      <header className="mt-[clamp(1.75rem,3.5vw,2.5rem)]">
        <p className="text-sm text-brand">{heading.label}</p>
        <h1 className="mt-[clamp(1.25rem,3vw,2rem)] text-[clamp(2.25rem,5vw,4.25rem)] font-normal leading-[1.08] tracking-[-0.03em] text-ink">
          {heading.main}
          <span className="block text-brand">{heading.accent}</span>
        </h1>
        <p className="mt-[clamp(1.25rem,2.5vw,1.75rem)] max-w-[38rem] text-[clamp(1rem,1.3vw,1.125rem)] leading-8 text-slate-600">
          {heading.intro}
        </p>
      </header>

      {/* STEP 1: FILE UPLOAD ZONE */}
      {flowState === 'upload' && (
        <section className="mt-[clamp(2.5rem,5vw,3.5rem)]">
          <div
            role="button"
            tabIndex={0}
            aria-label={c.choose}
            className={`border-y border-t-slate-400 px-4 py-[clamp(3rem,7vw,4.5rem)] text-center transition-colors duration-150 cursor-pointer focus-visible:outline-2 focus-visible:outline-brand ${
              dragOver ? 'border-b-brand bg-brand-50' : 'border-b-border hover:bg-slate-100/60'
            }`}
            onDragOver={(e: React.DragEvent) => {
              e.preventDefault();
              setDragOver(true);
            }}
            onDragLeave={() => setDragOver(false)}
            onDrop={handleFileDrop}
            onClick={() => fileInputRef.current?.click()}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                fileInputRef.current?.click();
              }
            }}
          >
            <input
              type="file"
              ref={fileInputRef}
              onChange={handleFileInputChange}
              accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
              className="hidden"
            />
            <p className="text-[clamp(1.25rem,2vw,1.5rem)] font-normal tracking-[-0.01em] text-ink">
              {c.choose}
            </p>
            <p className="mt-2 text-sm text-slate-600">
              {c.formats} · {c.dropHint}
            </p>
            <span className={`${textLink} mt-5 text-[15px] text-brand`}>{c.browse}</span>
          </div>

          {uploadError && (
            <div className="mt-6">
              <p role="alert" className="whitespace-pre-line text-sm text-red-700">{uploadError}</p>
              <Link to="/candidate/account" className={textLink}>
                {isVietnamese ? 'Xem hồ sơ cá nhân' : 'View personal profile'}
              </Link>
            </div>
          )}
        </section>
      )}

      {/* STEP 2: PARSING PROGRESS */}
      {flowState === 'parsing' && (
        <section className="mt-[clamp(2.5rem,5vw,3.5rem)] max-w-3xl" aria-live="polite" aria-busy="true">
          <div className="border-b border-ink pb-3">
            <p className="text-[clamp(1.25rem,2vw,1.5rem)] font-normal tracking-[-0.01em] text-ink">
              {c.parsingAccent}
            </p>
            <p className="mt-1.5 break-all text-sm text-slate-600">
              {c.parsingFile}: <span className="text-ink">{selectedFileName}</span>
            </p>
          </div>
          <div
            className="h-[3px] w-full bg-slate-200"
            role="progressbar"
            aria-valuenow={Math.min(parsingStep, 5)}
            aria-valuemin={0}
            aria-valuemax={5}
          >
            <div
              className="h-full bg-brand transition-[width] duration-300"
              style={{ width: `${(Math.min(parsingStep, 5) / 5) * 100}%` }}
            />
          </div>
          <ol>
            {parsingSteps.map((s) => {
              const isDone = parsingStep > s.step;
              const isCurrent = parsingStep === s.step;
              return (
                <li
                  key={s.step}
                  className="flex items-baseline justify-between gap-6 border-b border-border py-4"
                >
                  <span
                    className={`flex items-baseline gap-4 text-[15px] ${
                      isDone || isCurrent ? 'text-ink' : 'text-slate-400'
                    }`}
                  >
                    <span className="text-xs tabular-nums text-slate-500">0{s.step}</span>
                    {s.label}
                  </span>
                  <span className={`shrink-0 text-sm ${isDone ? 'text-brand' : 'text-slate-500'}`}>
                    {isDone ? c.done : isCurrent ? c.running : ''}
                  </span>
                </li>
              );
            })}
          </ol>
        </section>
      )}

      {/* STEP 3: REVIEW AND EDIT EXTRACTED INFORMATION */}
      {flowState === 'review' && (
        <form onSubmit={handleConfirmAndSave} className="mt-[clamp(1.75rem,3.5vw,2.5rem)]">
          <div className="flex flex-wrap items-center gap-x-7 gap-y-4">
            <button type="submit" value="details" className={primaryButton} disabled={saveCvMutation.isPending || photoBusy}>
              {saveCvMutation.isPending ? t('resumes.saving') : t('resumes.confirmAndSave')}
              <ArrowRight size={16} aria-hidden="true" />
            </button>
            <button
              type="submit"
              value="template"
              title={c.convertNote}
              disabled={saveCvMutation.isPending || photoBusy}
              className={`${textLink} text-[15px] text-ink disabled:opacity-50`}
            >
              {c.convert}
            </button>
            <button
              type="button"
              onClick={() => setFlowState('upload')}
              disabled={photoBusy || saveCvMutation.isPending}
              className={`${textLink} text-[15px] text-ink`}
            >
              {c.uploadAnother}
            </button>
          </div>

          <div className="mt-[clamp(2.5rem,5vw,3.75rem)] grid gap-x-[clamp(2rem,5vw,4.5rem)] gap-y-14 lg:grid-cols-[minmax(0,1fr)_minmax(16rem,22rem)]">
            {/* Left: editable form */}
            <div className="min-w-0 space-y-[clamp(2.5rem,5vw,3.5rem)]">
              {/* General info */}
              <section>
                <SectionHead index="01" title={c.sectionGeneral} note={c.syncNote} />
                {conflicts.length > 0 && (
                  <div role="status" className="mt-6 border-l-2 border-brand bg-brand-50/60 px-5 py-4">
                    <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-2">
                      <p className="text-[15px] font-medium text-ink">{c.conflictTitle}</p>
                      <button type="button" onClick={() => applyProfileValues(conflicts)} className={`${textLink} text-brand`}>
                        {c.useAllProfile}
                      </button>
                    </div>
                    <p className="mt-1 text-[13px] leading-6 text-slate-600">{c.conflictNote}</p>
                    <ul className="mt-3 divide-y divide-border">
                      {conflicts.map((key) => (
                        <li key={key} className="grid gap-x-6 gap-y-1 py-2.5 text-sm sm:grid-cols-[8rem_minmax(0,1fr)_minmax(0,1fr)_auto] sm:items-baseline">
                          <span className="text-slate-500">{c.labels[key]}</span>
                          <span className="min-w-0 break-words text-ink">
                            <span className="text-xs text-slate-500">{c.conflictCv}: </span>
                            {shown(key, extractedData[key] as string | undefined)}
                          </span>
                          <span className="min-w-0 break-words text-ink">
                            <span className="text-xs text-slate-500">{c.conflictProfile}: </span>
                            {shown(key, profile[key])}
                          </span>
                          <button type="button" onClick={() => applyProfileValues([key])} className={`${textLink} w-fit text-ink`}>
                            {c.useProfile}
                          </button>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
                <div className="mt-6">
                  <ResumePhotoField
                    lang={isVietnamese ? 'vi' : 'en'}
                    photo={extractedData.avatarUrl}
                    busy={photoBusy}
                    disabled={saveCvMutation.isPending}
                    onBusyChange={setPhotoBusy}
                    onChange={(avatarUrl) => setExtractedData((prev) => ({ ...prev, avatarUrl }))}
                  />
                </div>
                <div className="mt-6 grid gap-x-8 gap-y-6 sm:grid-cols-2">
                  <Field label={c.cvName} htmlFor="up-name">
                    <input
                      id="up-name"
                      required
                      value={extractedData.name || ''}
                      onChange={(e) =>
                        setExtractedData((prev) => ({ ...prev, name: e.target.value }))
                      }
                      className={lineInput}
                    />
                  </Field>
                  <Field label={c.targetRole} htmlFor="up-position">
                    <input
                      id="up-position"
                      required
                      value={extractedData.position || ''}
                      onChange={(e) =>
                        setExtractedData((prev) => ({ ...prev, position: e.target.value }))
                      }
                      className={lineInput}
                    />
                  </Field>
                  <Field label={c.fullName} htmlFor="up-fullname">
                    <input
                      id="up-fullname"
                      required
                      value={extractedData.fullName || ''}
                      readOnly
                      className={lineInput}
                    />
                  </Field>
                  <Field label={c.dob} htmlFor="up-dob">
                    <input
                      id="up-dob"
                      type="date"
                      value={extractedData.dob || ''}
                      onChange={(e) => setExtractedData((prev) => ({ ...prev, dob: e.target.value }))}
                      className={lineInput}
                    />
                  </Field>
                  <Field label={c.email} htmlFor="up-email">
                    <input
                      id="up-email"
                      type="email"
                      required
                      value={extractedData.email || ''}
                      readOnly
                      placeholder="email@example.com"
                      className={lineInput}
                    />
                  </Field>
                  <Field label={c.phone} htmlFor="up-phone">
                    <input
                      id="up-phone"
                      value={extractedData.phone || ''}
                      readOnly
                      placeholder="(+84) 912 345 678"
                      className={lineInput}
                    />
                  </Field>
                  <Field label={isVietnamese ? 'Ngày sinh' : 'Date of birth'} htmlFor="up-dob">
                    <input id="up-dob" value={extractedData.dob || ''} readOnly className={lineInput} />
                  </Field>
                  <p className="text-sm text-slate-600 sm:col-span-2">
                    {isVietnamese
                      ? 'Họ và tên, ngày sinh, số điện thoại và email đã khớp với hồ sơ cá nhân.'
                      : 'Your full name, date of birth, phone number, and email match your personal profile.'}
                  </p>
                  <Field label={c.location} htmlFor="up-location">
                    <input
                      id="up-location"
                      value={extractedData.location || ''}
                      onChange={(e) =>
                        setExtractedData((prev) => ({ ...prev, location: e.target.value }))
                      }
                      placeholder="Hồ Chí Minh, Việt Nam"
                      className={lineInput}
                    />
                  </Field>
                  <Field label={c.summary} htmlFor="up-summary" className="sm:col-span-2">
                    <textarea
                      id="up-summary"
                      rows={4}
                      value={extractedData.summary || ''}
                      onChange={(e) =>
                        setExtractedData((prev) => ({ ...prev, summary: e.target.value }))
                      }
                      className={`${lineInput} resize-y leading-7`}
                    />
                    <AiSuggest
                      lang={isVietnamese ? 'vi' : 'en'}
                      onApply={(text) => setExtractedData((prev) => ({ ...prev, summary: text }))}
                      params={() => ({
                        resumeId: extractedData.id,
                        field: 'summary',
                        language: isVietnamese ? 'vi' : 'en',
                        position: extractedData.position,
                        skills: extractedData.skills,
                        current: extractedData.summary,
                        background: (extractedData.experience ?? []).map((e) => [e.role, e.company].filter(Boolean).join(' – ')).join('\n'),
                      })}
                    />
                  </Field>
                </div>
              </section>

              {/* Skills */}
              <section>
                <SectionHead
                  index="02"
                  title={c.sectionSkills}
                  note={c.skillsNote}
                  action={
                    <span className="text-[13px] text-slate-600">
                      {c.skillCount(extractedData.skills?.length || 0)}
                    </span>
                  }
                />
                <div className="mt-5 flex items-end gap-4">
                  <input
                    value={newSkillInput}
                    onChange={(e) => setNewSkillInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleAddSkill(newSkillInput);
                      }
                    }}
                    placeholder={c.skillPlaceholder}
                    aria-label={c.skillPlaceholder}
                    className={`${lineInput} max-w-md`}
                  />
                  <button
                    type="button"
                    onClick={() => handleAddSkill(newSkillInput)}
                    className={`${textLink} shrink-0 text-brand hover:text-ink`}
                  >
                    {c.add}
                  </button>
                </div>
                <ul className="mt-5 flex flex-wrap gap-x-5 gap-y-2.5">
                  {extractedData.skills?.map((skill) => (
                    <li key={skill} className="inline-flex items-center gap-1 text-sm text-ink">
                      <span className="border-b border-slate-300 pb-px">{skill}</span>
                      <button
                        type="button"
                        onClick={() => handleRemoveSkill(skill)}
                        aria-label={c.removeSkill(skill)}
                        className="p-0.5 text-slate-400 transition-colors hover:text-danger cursor-pointer"
                      >
                        <X size={13} />
                      </button>
                    </li>
                  ))}
                </ul>
                <SkillSuggestions
                  title="Kỹ năng tìm thấy trong phần kinh nghiệm, chưa có trong danh sách"
                  suggestions={extractSkills([
                    extractedData.summary,
                    ...(extractedData.experience ?? []).flatMap((e) => [e.role, e.description, ...(e.highlights ?? [])]),
                    ...(extractedData.projects ?? []).flatMap((p) => [p.name, p.description, ...(p.techStack ?? [])]),
                  ].filter(Boolean).join('\n')).filter((skill) => !(extractedData.skills ?? []).some((s) => sameSkill(s, skill)))}
                  onAdd={(added) => setExtractedData((prev) => ({ ...prev, skills: dedupeSkills([...(prev.skills ?? []), ...added]) }))}
                />
                <SkillLevelEditor
                  skills={extractedData.skills ?? []}
                  detailed={extractedData.detailedSkills}
                  onChange={(detailedSkills) => setExtractedData((prev) => ({ ...prev, detailedSkills }))}
                />
              </section>

              {/* Experience */}
              <section>
                <SectionHead
                  index="03"
                  title={c.sectionExperience}
                  note={c.experienceNote}
                  action={
                    <button
                      type="button"
                      onClick={handleAddExperienceItem}
                      className={`${textLink} text-[13px] text-ink`}
                    >
                      {c.addRole}
                    </button>
                  }
                />
                <div>
                  {extractedData.experience?.map((exp, idx) => (
                    <div key={exp.id || idx} className="border-b border-border py-6">
                      <div className="flex items-baseline justify-between gap-4">
                        <span className="text-xs tabular-nums text-slate-500">#{idx + 1}</span>
                        <button
                          type="button"
                          onClick={() => handleRemoveExperience(idx)}
                          className="text-[13px] text-danger transition-colors hover:text-ink cursor-pointer"
                        >
                          {c.remove}
                        </button>
                      </div>
                      <div className="mt-3 grid gap-x-8 gap-y-5 sm:grid-cols-2">
                        <Field label={c.role} htmlFor={`up-exp-role-${idx}`}>
                          <input
                            id={`up-exp-role-${idx}`}
                            value={exp.role}
                            onChange={(e) => handleUpdateExperience(idx, 'role', e.target.value)}
                            className={lineInput}
                          />
                        </Field>
                        <Field label={c.company} htmlFor={`up-exp-company-${idx}`}>
                          <input
                            id={`up-exp-company-${idx}`}
                            value={exp.company}
                            onChange={(e) =>
                              handleUpdateExperience(idx, 'company', e.target.value)
                            }
                            className={lineInput}
                          />
                        </Field>
                        <Field label={c.start} htmlFor={`up-exp-start-${idx}`}>
                          <input
                            id={`up-exp-start-${idx}`}
                            value={exp.startDate}
                            onChange={(e) =>
                              handleUpdateExperience(idx, 'startDate', e.target.value)
                            }
                            placeholder="MM/YYYY"
                            className={lineInput}
                          />
                        </Field>
                        <Field label={c.end} htmlFor={`up-exp-end-${idx}`}>
                          <input
                            id={`up-exp-end-${idx}`}
                            value={exp.endDate}
                            onChange={(e) => handleUpdateExperience(idx, 'endDate', e.target.value)}
                            placeholder="MM/YYYY"
                            className={lineInput}
                          />
                        </Field>
                        <Field
                          label={c.description}
                          htmlFor={`up-exp-desc-${idx}`}
                          className="sm:col-span-2"
                        >
                          <textarea
                            id={`up-exp-desc-${idx}`}
                            rows={3}
                            value={exp.description}
                            onChange={(e) =>
                              handleUpdateExperience(idx, 'description', e.target.value)
                            }
                            className={`${lineInput} resize-y leading-7`}
                          />
                          <AiSuggest
                            lang={isVietnamese ? 'vi' : 'en'}
                            onApply={(text) => handleUpdateExperience(idx, 'description', text)}
                            params={() => ({
                              resumeId: extractedData.id,
                              field: 'experience',
                              language: isVietnamese ? 'vi' : 'en',
                              position: extractedData.position,
                              skills: extractedData.skills,
                              title: exp.role,
                              subtitle: exp.company,
                              current: [exp.description, ...(exp.highlights ?? [])].filter(Boolean).join('\n'),
                            })}
                          />
                        </Field>
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            </div>

            {/* Right: review guidance and file details */}
            <aside className="min-w-0 space-y-12 lg:sticky lg:top-6 lg:self-start">
              <section className="border-t border-ink pt-4">
                <p className="text-[13px] text-slate-600">{c.atsTitle}</p>
                <p className="mt-2 text-[clamp(2.75rem,4vw,3.5rem)] font-normal leading-none tracking-[-0.02em] text-brand tabular-nums">
                  {extractedData.atsScore || '—'}
                </p>
                <p className="mt-2.5 text-sm text-slate-600">{c.atsNote}</p>
              </section>

              <section className="border-t border-ink pt-4">
                <p className="text-[13px] text-slate-600">{c.fileTitle}</p>
                <dl className="mt-3 text-sm">
                  {[
                    {
                      label: c.fileName,
                      value: extractedData.extractedMeta?.fileName || selectedFileName,
                    },
                    {
                      label: c.fileSize,
                      value: extractedData.extractedMeta?.fileSize || `${(selectedFileSize / 1024 / 1024).toFixed(1)} MB`,
                    },
                    {
                      label: c.extractedAt,
                      value: extractedData.extractedMeta?.extractedAt || c.justNow,
                    },
                  ].map((row) => (
                    <div
                      key={row.label}
                      className="grid grid-cols-[7.5rem_minmax(0,1fr)] gap-4 border-b border-border py-2.5"
                    >
                      <dt className="text-slate-600">{row.label}</dt>
                      <dd className="break-words text-right text-ink">{row.value}</dd>
                    </div>
                  ))}
                </dl>

                {extractedData.extractedMeta?.extractionWarnings && (
                  <div className="mt-5 border-l-2 border-warning pl-4 text-[13px] leading-6 text-ink">
                    <p className="text-warning">{c.warnings}</p>
                    <ul className="mt-1 space-y-1">
                      {extractedData.extractedMeta.extractionWarnings.map((w, i) => (
                        <li key={i}>{w}</li>
                      ))}
                    </ul>
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => setShowRawText(!showRawText)}
                  className={`${textLink} mt-5 text-[13px] text-ink`}
                >
                  {showRawText ? c.hideRaw : c.showRaw}
                </button>
                {showRawText && (
                  <pre className="mt-3 max-h-48 overflow-y-auto whitespace-pre-wrap border-y border-border py-3 font-mono text-xs leading-5 text-slate-700">
                    {extractedData.extractedMeta?.rawTextSnippet || c.noRaw}
                  </pre>
                )}
              </section>
            </aside>
          </div>

          {/* Bottom actions */}
          <div className="mt-[clamp(3rem,6vw,4.5rem)] flex flex-col gap-5 border-t border-ink pt-6 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-sm text-slate-600">{c.saveNote}</p>
            {saveCvMutation.isError && (
              <p role="alert" className="whitespace-pre-line text-sm text-red-700">
                {authErrorMessage(saveCvMutation.error, c.uploadFailed)}
              </p>
            )}
            <div className="flex flex-wrap items-center gap-x-7 gap-y-4">
              <button
                type="button"
                onClick={() => setFlowState('upload')}
                className={`${textLink} text-[15px] text-ink`}
              >
                {t('resumes.cancel')}
              </button>
              <button type="submit" className={primaryButton} disabled={saveCvMutation.isPending || photoBusy}>
                {saveCvMutation.isPending ? t('resumes.saving') : t('resumes.confirmAndSave')}
                <ArrowRight size={16} aria-hidden="true" />
              </button>
            </div>
          </div>
        </form>
      )}
    </div>
  );
}
