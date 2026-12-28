import { useState } from 'react';
import type { ReactNode, SelectHTMLAttributes } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate } from 'react-router-dom';
import { Check, ChevronDown, X } from 'lucide-react';
import { getCandidateProfile, updateCandidateProfile, getResumes } from '../../services/candidateService';
import type { CandidateProfile, SkillItem } from '../../types/domain';
import { ErrorState, Loading } from '../../components/ui';
import { LocationAutocomplete } from '../../components/common/LocationAutocomplete';
import { ACCOUNT_PATH } from '../../services/cvIdentity';
import { useTranslation } from '../../i18n';
import { SKILL_LEVELS, SkillRubricButton, levelFromItem, levelInfo } from '../../components/common/SkillRubric';

interface ProfilePageProps {
  isEditMode?: boolean;
}

const POPULAR_TECH_SKILLS = [
  'React',
  'TypeScript',
  'Next.js',
  'Node.js',
  'Tailwind CSS',
  'Python',
  'AI / LLM Prompting',
  'Docker',
  'GraphQL',
  'PostgreSQL',
  'CI/CD Pipelines',
];

const POPULAR_SOFT_SKILLS = [
  'Giải quyết vấn đề (Problem Solving)',
  'Làm việc nhóm & Giao tiếp (Teamwork)',
  'Quản lý thời gian (Time Management)',
  'Phương pháp Agile / Scrum',
  'Tư duy phản biện (Critical Thinking)',
  'Lãnh đạo & Hướng dẫn (Mentoring)',
];

const PREFERRED_LOCATION_OPTIONS = [
  'Hồ Chí Minh',
  'Hà Nội',
  'Đà Nẵng',
  'Remote (Làm việc từ xa)',
  'Hybrid (Linh hoạt)',
];

// Short page-only strings that have no i18n key yet.
const copy = {
  vi: {
    pageLabel: 'Hồ sơ nghề nghiệp',
    edit: 'Sửa',
    skillsTitle: 'Kỹ năng',
    goals: 'Mục tiêu',
    completionShort: (p: number) => `Hoàn thiện ${p}%`,
    missing: (list: string) => `Còn thiếu ${list}`,
    complete: 'Hồ sơ đã đầy đủ',
    and: 'và',
    moreItems: (n: number) => `${n} mục khác`,
    missingLabels: {
      name: 'họ tên',
      headline: 'tiêu đề hồ sơ',
      location: 'địa điểm',
      target: 'vị trí mục tiêu',
      level: 'cấp bậc',
      salary: 'mức lương',
      goal: 'mục tiêu',
      bio: 'giới thiệu',
      skills: 'kỹ năng',
      phone: 'số điện thoại',
    },
    addLocation: 'Thêm địa điểm',
    addBio: 'Thêm giới thiệu bản thân',
    addGoal: 'Thêm mục tiêu nghề nghiệp',
    addTarget: 'Thêm vị trí mục tiêu',
    addSalary: 'Thêm mức lương kỳ vọng',
    addLevel: 'Thêm cấp bậc',
    addSkills: 'Thêm kỹ năng chuyên môn',
    addSoft: 'Thêm kỹ năng mềm',
    jobSuggestions: 'Gợi ý việc làm',
    matchingReadyText: 'AI Matching đã sẵn sàng',
    matchingNeeds: 'Cần vị trí mục tiêu và kỹ năng',
    technical: 'Chuyên môn',
    fromAssessment: 'Đánh giá kỹ năng',
    cvAndAts: 'CV & điểm ATS',
    uploadCv: 'Tải CV lên',
    inUse: 'Đang dùng',
    noScore: 'Chưa chấm',
    viewAllCvs: (n: number) => `Xem tất cả ${n} CV`,
    noCv: 'Bạn chưa có CV nào.',
    createCv: 'Tạo CV đầu tiên',
    matchingReady: 'AI Matching Ready',
    completion: (p: number) => `Hoàn thiện hồ sơ ${p}%`,
    completionHigh: 'Rất ấn tượng! Hồ sơ đạt tiêu chuẩn cao',
    completionNotice: 'Ảnh hưởng độ chính xác gợi ý của hệ thống',
    links: 'Liên kết',
    headline: 'Tiêu đề hồ sơ',
    location: 'Địa điểm',
    email: 'Email đăng nhập',
    contactEmail: 'Email trên CV',
    emailBoth: 'Email trên CV và đăng nhập',
    cvName: 'Tên CV',
    status: 'Trạng thái',
    identityNote: 'Họ tên, ngày sinh, số điện thoại và email liên hệ dùng chung cho mọi CV, được sửa ở trang Tài khoản.',
    identityLink: 'Mở trang Tài khoản',
    identitySaveReminder: 'Lưu các thay đổi trong hồ sơ trước khi chuyển sang trang Tài khoản.',
    dateOfBirth: 'Ngày sinh',
    bio: 'Giới thiệu',
    bioEmpty: 'Chưa cập nhật tiểu sử bản thân.',
    level: 'Cấp bậc',
    availability: 'Thời gian nhận việc',
    preferencesNote:
      'Các tiêu chí này được dùng để tự động xếp hạng những việc làm phù hợp nhất với bạn.',
    softSkills: 'Kỹ năng mềm',
    softEmpty: 'Chưa bổ sung kỹ năng mềm.',
    otherSkills: 'Từ khoá kỹ năng khác',
    atsScore: 'Điểm ATS',
    activeCv: 'CV đang dùng',
    allCvs: 'Danh sách CV',
    manageCv: 'Quản lý CV',
    exploreJobs: 'Khám phá việc làm',
    updated: 'Cập nhật',
    notLinked: 'Chưa liên kết',
    editLabel: 'Chỉnh sửa hồ sơ',
    personalNote:
      'Thông tin hiển thị cho nhà tuyển dụng và được sử dụng trong các bản CV tạo tự động.',
    preferencesEditNote:
      'Thiết lập vị trí mong muốn, mức lương kỳ vọng và hình thức làm việc để AI đề xuất công việc chính xác nhất.',
    skillsEditNote:
      'Thêm hoặc xóa các kỹ năng và mức độ thành thạo tương ứng để AI đối sánh chính xác với yêu cầu tuyển dụng.',
    currentSkills: 'Kỹ năng hiện có',
    add: 'Thêm',
    removeSkill: 'Xóa kỹ năng',
    locationPlaceholder: 'Ví dụ: Hồ Chí Minh, Việt Nam',
    customLocationPlaceholder: 'Thêm địa điểm khác (VD: Cần Thơ, Singapore...)',
    careerFieldPlaceholder: 'Ví dụ: Công nghệ phần mềm / Fintech & AI Platform',
    editCrumb: 'Chỉnh sửa',
    editHeading: 'Chỉnh sửa hồ sơ.',
    editTagline: 'Càng đủ, gợi ý càng chính xác.',
    personalTitle: 'Thông tin cá nhân',
    personalEditNote: 'Hiển thị cho nhà tuyển dụng và dùng trong các bản CV tạo tự động.',
    identityEditNote:
      'Tên, ngày sinh, số điện thoại và email trên CV dùng chung cho mọi CV. Lưu thay đổi ở đây trước khi',
    identityEditLink: 'sửa ở trang Tài khoản',
    birthPrefix: 'Sinh ngày',
    bioEditPlaceholder: 'Kinh nghiệm, thế mạnh và điều bạn quan tâm trong công nghệ',
    preferencesTitle: 'Mục tiêu & nguyện vọng',
    preferencesShortNote: 'AI dựa vào phần này để đề xuất công việc.',
    goalEditPlaceholder: 'Định hướng của bạn trong 1–3 năm tới',
    unit: 'Đơn vị',
    otherLocation: 'Địa điểm khác',
    skillsSectionTitle: 'Kỹ năng & chuyên môn',
    skillsShortNote: 'Mức thành thạo giúp đối sánh với yêu cầu tuyển dụng.',
    viewRubric: 'Xem thang đánh giá',
    technicalSkills: 'Kỹ năng chuyên môn',
    addSkillPlaceholder: 'Thêm kỹ năng',
    addSoftPlaceholder: 'Thêm kỹ năng mềm',
    suggest: 'Gợi ý',
    linksNote: 'Mạng xã hội và portfolio.',
    requiredNote: 'Mục có dấu * là bắt buộc.',
    saveError: 'Chưa lưu được thay đổi. Vui lòng thử lại.',
  },
  en: {
    pageLabel: 'Career profile',
    edit: 'Edit',
    skillsTitle: 'Skills',
    goals: 'Goals',
    completionShort: (p: number) => `${p}% complete`,
    missing: (list: string) => `Missing ${list}`,
    complete: 'Profile complete',
    and: 'and',
    moreItems: (n: number) => `${n} more`,
    missingLabels: {
      name: 'name',
      headline: 'headline',
      location: 'location',
      target: 'target role',
      level: 'level',
      salary: 'salary',
      goal: 'goal',
      bio: 'about',
      skills: 'skills',
      phone: 'phone',
    },
    addLocation: 'Add location',
    addBio: 'Add a short bio',
    addGoal: 'Add a career goal',
    addTarget: 'Add a target role',
    addSalary: 'Add expected salary',
    addLevel: 'Add level',
    addSkills: 'Add skills',
    addSoft: 'Add soft skills',
    jobSuggestions: 'Job suggestions',
    matchingReadyText: 'AI Matching is ready',
    matchingNeeds: 'Needs a target role and skills',
    technical: 'Technical',
    fromAssessment: 'Skill assessment',
    cvAndAts: 'CVs & ATS score',
    uploadCv: 'Upload CV',
    inUse: 'In use',
    noScore: 'Not scored',
    viewAllCvs: (n: number) => `See all ${n} CVs`,
    noCv: 'You have no CVs yet.',
    createCv: 'Create your first CV',
    matchingReady: 'AI Matching Ready',
    completion: (p: number) => `Profile ${p}% complete`,
    completionHigh: 'Impressive! Your profile meets a high standard',
    completionNotice: 'Affects how accurate recommendations are',
    links: 'Links',
    headline: 'Headline',
    location: 'Location',
    email: 'Sign-in email',
    contactEmail: 'Contact email on CVs',
    emailBoth: 'Email on CVs and sign-in',
    cvName: 'CV',
    status: 'Status',
    identityNote: 'Your full name, date of birth, phone number and contact email are shared by all your CVs and are edited on the Account page.',
    identityLink: 'Open the Account page',
    identitySaveReminder: 'Save your profile changes before going to the Account page.',
    dateOfBirth: 'Date of birth',
    bio: 'About',
    bioEmpty: 'No bio yet.',
    level: 'Level',
    availability: 'Availability',
    preferencesNote: 'These criteria are used to rank the jobs that fit you best.',
    softSkills: 'Soft skills',
    softEmpty: 'No soft skills added yet.',
    otherSkills: 'Other skill keywords',
    atsScore: 'ATS score',
    activeCv: 'Active CV',
    allCvs: 'Your CVs',
    manageCv: 'Manage CVs',
    exploreJobs: 'Explore jobs',
    updated: 'Updated',
    notLinked: 'Not linked',
    editLabel: 'Edit profile',
    personalNote: 'Shown to recruiters and used in automatically generated CVs.',
    preferencesEditNote:
      'Set your target role, expected salary and work type so recommendations are as accurate as possible.',
    skillsEditNote:
      'Add or remove skills and their proficiency so matching follows job requirements closely.',
    currentSkills: 'Current skills',
    add: 'Add',
    removeSkill: 'Remove skill',
    locationPlaceholder: 'e.g. Ho Chi Minh City, Vietnam',
    customLocationPlaceholder: 'Add another location (e.g. Can Tho, Singapore...)',
    careerFieldPlaceholder: 'e.g. Software / Fintech & AI Platform',
    editCrumb: 'Edit',
    editHeading: 'Edit profile.',
    editTagline: 'The fuller it is, the better the matches.',
    personalTitle: 'Personal information',
    personalEditNote: 'Shown to recruiters and used in automatically generated CVs.',
    identityEditNote:
      'Your name, date of birth, phone number and email are shared by all your CVs. Save your changes here before you',
    identityEditLink: 'edit them on the Account page',
    birthPrefix: 'Born',
    bioEditPlaceholder: 'Your experience, strengths and what interests you in tech',
    preferencesTitle: 'Goals & preferences',
    preferencesShortNote: 'AI uses this section to recommend jobs.',
    goalEditPlaceholder: 'Where you want to be in the next 1–3 years',
    unit: 'Unit',
    otherLocation: 'Other location',
    skillsSectionTitle: 'Skills & expertise',
    skillsShortNote: 'Proficiency helps match you against job requirements.',
    viewRubric: 'View skill rubric',
    technicalSkills: 'Technical skills',
    addSkillPlaceholder: 'Add a skill',
    addSoftPlaceholder: 'Add a soft skill',
    suggest: 'Suggested',
    linksNote: 'Social profiles and portfolio.',
    requiredNote: 'Fields marked * are required.',
    saveError: 'Your changes were not saved. Please try again.',
  },
};

type SkillLevelName = NonNullable<SkillItem['level']>;

/** Ô nhập kiểu gạch chân như mockup: không viền hộp, chỉ một vạch dưới. */
const lineControl =
  'w-full rounded-none border-0 border-b border-slate-300 bg-transparent px-0 py-2 text-[15px] text-ink outline-none transition-colors duration-150 placeholder:text-slate-500 focus:border-brand';

const addButton =
  'shrink-0 pb-2 text-sm font-medium text-brand transition-colors duration-150 hover:text-ink cursor-pointer';

const locationChip = (active: boolean) =>
  `rounded-full border px-3.5 py-1.5 text-[13px] transition-colors duration-150 cursor-pointer ${
    active
      ? 'border-brand-200 bg-brand-100/70 text-brand'
      : 'border-slate-300 text-slate-700 hover:border-ink hover:text-ink'
  }`;

/** Mục của form sửa: tiêu đề nhỏ + ghi chú, các mục ngăn bằng một vạch mảnh. */
function EditSection({
  id,
  title,
  note,
  action,
  children,
}: {
  id: string;
  title: string;
  note?: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section
      id={`profile-edit-${id}`}
      className="scroll-mt-6 border-t border-border py-[clamp(1.75rem,3.5vw,2.25rem)] first:border-t-0 first:pt-0"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-[17px] font-medium tracking-[-0.01em] text-ink">{title}</h2>
        {action}
      </div>
      {note && <p className="mt-1 text-[13px] text-slate-500">{note}</p>}
      <div className="mt-6 space-y-6">{children}</div>
    </section>
  );
}

function EditField({ label, htmlFor, children }: { label: string; htmlFor?: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <label htmlFor={htmlFor} className="block text-[13px] text-slate-500">
        {label}
      </label>
      <div className="mt-1">{children}</div>
    </div>
  );
}

function LineSelect({
  value,
  onChange,
  children,
  ...rest
}: Omit<SelectHTMLAttributes<HTMLSelectElement>, 'onChange'> & {
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <div className="relative">
      <select
        {...rest}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={`${lineControl} appearance-none pl-0.5 pr-7 cursor-pointer`}
      >
        {children}
      </select>
      <ChevronDown
        size={14}
        aria-hidden="true"
        className="pointer-events-none absolute right-1 top-1/2 -translate-y-1/2 text-slate-500"
      />
    </div>
  );
}

function SuggestionRow({ label, items, onPick }: { label: string; items: string[]; onPick: (item: string) => void }) {
  if (items.length === 0) return null;
  return (
    <div className="mt-3 flex flex-wrap items-baseline gap-x-5 gap-y-1.5 text-[13px]">
      <span className="text-slate-500">{label}</span>
      {items.map((item) => (
        <button
          key={item}
          type="button"
          onClick={() => onPick(item)}
          className="text-brand transition-colors duration-150 hover:text-ink cursor-pointer"
        >
          + {item}
        </button>
      ))}
    </div>
  );
}

/** Splits "Main text (detail)" so the detail can be shown in a quieter tone. */
function splitDetail(value: string) {
  const index = value.indexOf(' (');
  if (index <= 0) return { main: value, detail: '' };
  return { main: value.slice(0, index), detail: value.slice(index + 1) };
}

/** "2026-12-27T01:53:00Z" → "08:53 27/12/26" (giờ máy); chuỗi không phải ngày giữ nguyên. */
function formatShortDate(value: string): string {
  const date = new Date(value);
  if (!value || Number.isNaN(date.getTime())) return value;
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(date.getHours())}:${pad(date.getMinutes())} ${pad(date.getDate())}/${pad(date.getMonth() + 1)}/${String(date.getFullYear()).slice(-2)}`;
}

/** "A", "A và B", "A, B và C". */
function joinVi(items: string[], and: string): string {
  if (items.length <= 1) return items.join('');
  return `${items.slice(0, -1).join(', ')} ${and} ${items[items.length - 1]}`;
}

const sideLink = 'text-sm font-medium text-brand transition-colors duration-150 hover:text-ink cursor-pointer';

/** Mục ở chế độ xem: tiêu đề bên trái, lối tắt bên phải, nội dung bên dưới, ngăn bằng một vạch mảnh. */
function ViewSection({
  id,
  title,
  action,
  children,
}: {
  id: string;
  title: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section id={id} className="scroll-mt-6 border-b border-border last:border-b-0 py-[clamp(2rem,4vw,2.5rem)]">
      <div className="flex items-baseline justify-between gap-6">
        <h2 className="text-[1.1875rem] font-medium leading-tight tracking-[-0.01em] text-ink">{title}</h2>
        {action && <div className="shrink-0">{action}</div>}
      </div>
      <div className="mt-6 min-w-0">{children}</div>
    </section>
  );
}

function FieldGrid({ children, className = '' }: { children: ReactNode; className?: string }) {
  return (
    <div className={`grid gap-x-[clamp(1.5rem,3vw,2.5rem)] gap-y-6 sm:grid-cols-2 lg:grid-cols-4 ${className}`}>
      {children}
    </div>
  );
}

function Field({ label, children, wide }: { label: string; children: ReactNode; wide?: boolean }) {
  return (
    <div className={`min-w-0 ${wide ? 'sm:col-span-2 lg:col-span-4' : ''}`}>
      <p className="text-[13px] text-slate-500">{label}</p>
      <div className="mt-1 text-[15px] leading-6 text-ink">{children}</div>
    </div>
  );
}

/** Lưới kỹ năng: tên đậm, dòng phụ nhỏ bên dưới (cấp độ hoặc tên tiếng Anh). */
function SkillGrid({ items }: { items: { key: string; name: string; sub?: string; strong?: boolean }[] }) {
  return (
    <ul className="mt-3 grid grid-cols-2 gap-x-[clamp(1.25rem,2.5vw,2rem)] gap-y-5 sm:grid-cols-3 lg:grid-cols-5">
      {items.map((item) => (
        <li key={item.key} className="min-w-0">
          <p className={`text-[15px] leading-6 text-ink ${item.strong ? 'font-medium' : ''}`}>{item.name}</p>
          {item.sub && <p className="text-[13px] leading-5 text-slate-500">{item.sub}</p>}
        </li>
      ))}
    </ul>
  );
}

export default function ProfilePage({ isEditMode = false }: ProfilePageProps) {
  const { t, language } = useTranslation();
  const c = language === 'vi' ? copy.vi : copy.en;
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [isEditing, setIsEditing] = useState<boolean>(isEditMode);
  const [activeTab, setActiveTab] = useState<'overview' | 'personal' | 'preferences' | 'skills' | 'links'>('overview');
  const [saveSuccessMsg, setSaveSuccessMsg] = useState<string | null>(null);

  // Form states for editing
  const [formData, setFormData] = useState<Partial<CandidateProfile>>({});
  const [newSkillName, setNewSkillName] = useState('');
  const [newSkillLevel, setNewSkillLevel] = useState<SkillLevelName>('Advanced');
  const newSkillRubric = levelInfo(levelFromItem(newSkillLevel));
  const [newSoftSkill, setNewSoftSkill] = useState('');
  const [newLocationInput, setNewLocationInput] = useState('');

  const { data: profile, isPending } = useQuery({
    queryKey: ['profile'],
    queryFn: getCandidateProfile,
    // Người dùng có thể vừa sửa thông tin ở trang Tài khoản trong tab khác.
    refetchOnWindowFocus: 'always',
  });

  const { data: resumes } = useQuery({
    queryKey: ['resumes'],
    queryFn: getResumes,
  });

  // Sync form data when entering edit mode
  const startEditing = () => {
    if (profile) {
      setFormData({
        ...profile,
        preferredLocations: profile.preferredLocations ? [...profile.preferredLocations] : [],
        skills: profile.skills ? [...profile.skills] : [],
        detailedSkills: profile.detailedSkills ? [...profile.detailedSkills] : [],
        softSkills: profile.softSkills ? [...profile.softSkills] : [],
      });
    }
    setIsEditing(true);
    setSaveSuccessMsg(null);
  };

  const cancelEditing = () => {
    setIsEditing(false);
    setSaveSuccessMsg(null);
    if (isEditMode) {
      navigate('/candidate/profile');
    }
  };

  const updateMutation = useMutation({
    mutationFn: (updates: Partial<CandidateProfile>) => updateCandidateProfile(updates),
    onSuccess: (updated) => {
      queryClient.setQueryData(['profile'], updated);
      queryClient.invalidateQueries({ queryKey: ['profile'] });
      queryClient.invalidateQueries({ queryKey: ['me'] });
      setIsEditing(false);
      setSaveSuccessMsg(t('profile.updateSuccess'));
      setTimeout(() => setSaveSuccessMsg(null), 5000);
      if (isEditMode) {
        navigate('/candidate/profile');
      }
    },
  });

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    updateMutation.mutate(formData);
  };

  const handleAddSkill = (skillToAdd?: string, levelToAdd?: SkillLevelName) => {
    const name = (skillToAdd || newSkillName).trim();
    const level = levelToAdd || newSkillLevel;
    if (!name) return;

    const currentSkills = formData.skills || profile?.skills || [];
    const currentDetailed = formData.detailedSkills || profile?.detailedSkills || [];

    if (!currentSkills.includes(name)) {
      const updatedSkills = [...currentSkills, name];
      const updatedDetailed: SkillItem[] = [
        ...currentDetailed.filter((s) => s.name !== name),
        { name, level, category: 'technical' },
      ];
      setFormData((prev) => ({
        ...prev,
        skills: updatedSkills,
        detailedSkills: updatedDetailed,
      }));
    }
    setNewSkillName('');
  };

  // Đổi mức của một kỹ năng ngay trong danh sách, giữ nguyên thứ tự.
  const handleChangeSkillLevel = (name: string, level: SkillLevelName) => {
    const currentDetailed = formData.detailedSkills || profile?.detailedSkills || [];
    const exists = currentDetailed.some((s) => s.name === name);
    setFormData((prev) => ({
      ...prev,
      detailedSkills: exists
        ? currentDetailed.map((s) => (s.name === name ? { ...s, level } : s))
        : [...currentDetailed, { name, level, category: 'technical' }],
    }));
  };

  const handleRemoveSkill = (skillToRemove: string) => {
    const currentSkills = formData.skills || profile?.skills || [];
    const currentDetailed = formData.detailedSkills || profile?.detailedSkills || [];
    setFormData((prev) => ({
      ...prev,
      skills: currentSkills.filter((s) => s !== skillToRemove),
      detailedSkills: currentDetailed.filter((s) => s.name !== skillToRemove),
    }));
  };

  const handleAddSoftSkill = (softSkillToAdd?: string) => {
    const name = (softSkillToAdd || newSoftSkill).trim();
    if (!name) return;
    const currentSoft = formData.softSkills || profile?.softSkills || [];
    if (!currentSoft.includes(name)) {
      setFormData((prev) => ({
        ...prev,
        softSkills: [...currentSoft, name],
      }));
    }
    setNewSoftSkill('');
  };

  const handleRemoveSoftSkill = (skillToRemove: string) => {
    const currentSoft = formData.softSkills || profile?.softSkills || [];
    setFormData((prev) => ({
      ...prev,
      softSkills: currentSoft.filter((s) => s !== skillToRemove),
    }));
  };

  const handleToggleLocation = (loc: string) => {
    const currentLocs = formData.preferredLocations || profile?.preferredLocations || [];
    if (currentLocs.includes(loc)) {
      setFormData((prev) => ({
        ...prev,
        preferredLocations: currentLocs.filter((l) => l !== loc),
      }));
    } else {
      setFormData((prev) => ({
        ...prev,
        preferredLocations: [...currentLocs, loc],
      }));
    }
  };

  const handleAddCustomLocation = (picked?: string) => {
    const val = (picked ?? newLocationInput).trim();
    if (!val) return;
    const currentLocs = formData.preferredLocations || profile?.preferredLocations || [];
    if (!currentLocs.includes(val)) {
      setFormData((prev) => ({
        ...prev,
        preferredLocations: [...currentLocs, val],
      }));
    }
    setNewLocationInput('');
  };

  if (isPending) {
    return <Loading />;
  }

  if (!profile) {
    return <ErrorState />;
  }

  const formatLevelName = (level?: string) => {
    switch (level) {
      case 'Expert': return `L4 · ${t('profile.levelExpert')}`;
      case 'Advanced': return `L3 · ${t('profile.levelAdvanced')}`;
      case 'Intermediate': return `L2 · ${t('profile.levelIntermediate')}`;
      case 'Beginner': return `L1 · ${t('profile.levelBeginner')}`;
      default: return level || t('profile.levelAdvanced');
    }
  };

  const scrollToSection = (id: string) => {
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  // Opens the edit form and jumps to the matching section
  const editSection = (section: string) => {
    if (!isEditing) startEditing();
    setTimeout(() => scrollToSection(`profile-edit-${section}`), 60);
  };

  const editLink = (section: string) => (
    <button type="button" onClick={() => editSection(section)} className={sideLink}>
      {c.edit}
    </button>
  );

  // Ô còn trống: thay "—" bằng một lối tắt mở form sửa đúng mục đó.
  const addLink = (label: string, section: string) => (
    <button
      type="button"
      onClick={() => editSection(section)}
      className="text-brand transition-colors hover:text-ink cursor-pointer"
    >
      {label}
    </button>
  );

  const statusLabel = (status: string) => {
    switch (status) {
      case 'Ready':
        return t('resumes.statusReady');
      case 'Draft':
        return t('resumes.statusDraft');
      default:
        return t('resumes.statusReview');
    }
  };

  // Nguồn duy nhất là trang Tài khoản, nên ở form sửa chỉ hiển thị.
  const identityLine = [
    profile.dateOfBirth ? `${c.birthPrefix} ${profile.dateOfBirth.split('-').reverse().join('/')}` : '',
    profile.phone,
    profile.contactEmail || profile.email,
  ]
    .filter(Boolean)
    .join(' · ');

  const headlineParts = profile.headline.split(' · ').filter(Boolean);
  const role = headlineParts[0] || profile.targetPosition;
  const metaLine = headlineParts.slice(1);

  const availability = profile.availability ? splitDetail(profile.availability).main : '';
  const employmentType = profile.employmentType ? profile.employmentType.split(' / ').join(' · ') : '';

  const detailedSkills = profile.detailedSkills ?? [];
  const detailedNames = new Set(detailedSkills.map((s) => s.name));
  const otherSkills = detailedSkills.length > 0 ? profile.skills.filter((s) => !detailedNames.has(s)) : [];
  const skillRows: SkillItem[] =
    detailedSkills.length > 0 ? detailedSkills : profile.skills.map((name) => ({ name, level: 'Advanced' }));

  // Kỹ năng chuyên môn: cấp cao đứng trước.
  const LEVEL_ORDER = ['Expert', 'Advanced', 'Intermediate', 'Beginner'];
  const levelRank = (level?: string) => {
    const index = LEVEL_ORDER.indexOf(level || 'Advanced');
    return index < 0 ? LEVEL_ORDER.length : index;
  };
  const technicalItems = [...skillRows]
    .sort((x, y) => levelRank(x.level) - levelRank(y.level))
    .map((item) => ({
      key: item.name,
      name: item.name,
      sub: `${formatLevelName(item.level || 'Advanced')}${item.source === 'assessment' ? ` · ${c.fromAssessment}` : ''}`,
      strong: true,
    }));
  const softItems = (profile.softSkills ?? []).map((soft) => {
    const { main, detail } = splitDetail(soft);
    return { key: soft, name: main, sub: detail.replace(/^\(|\)$/g, '') };
  });
  const sameEmail =
    !profile.contactEmail || !profile.email || profile.contactEmail.toLowerCase() === profile.email.toLowerCase();

  // CV đang dùng lên đầu, còn lại theo lần cập nhật gần nhất.
  const sortedResumes = [...(resumes ?? [])].sort((a, b) => {
    if (a.isDefault !== b.isDefault) return a.isDefault ? -1 : 1;
    return (Date.parse(b.updatedAt) || 0) - (Date.parse(a.updatedAt) || 0);
  });

  const socialLinks = [
    { label: 'LinkedIn', url: profile.linkedin },
    { label: 'GitHub', url: profile.github },
    { label: 'Portfolio', url: profile.website },
  ];

  // Cùng bộ tiêu chí với điểm hoàn thiện trong candidateMappers.toCandidateProfile.
  const missing = [
    [profile.name, c.missingLabels.name],
    [profile.headline, c.missingLabels.headline],
    [profile.location, c.missingLabels.location],
    [profile.targetPosition, c.missingLabels.target],
    [profile.experienceLevel, c.missingLabels.level],
    [profile.expectedSalaryAmount, c.missingLabels.salary],
    [profile.careerGoal, c.missingLabels.goal],
    [profile.bio, c.missingLabels.bio],
    [profile.skills.length > 0, c.missingLabels.skills],
    [profile.phone, c.missingLabels.phone],
  ]
    .filter(([value]) => !value)
    .map(([, label]) => label as string);

  const matchingReady = Boolean(profile.targetPosition) && profile.skills.length > 0;

  const editAnchors = [
    { id: 'personal', label: c.personalTitle },
    { id: 'preferences', label: c.preferencesTitle },
    { id: 'skills', label: c.skillsSectionTitle },
    { id: 'links', label: c.links },
  ] as const;

  const currentSkills = formData.skills || profile.skills;
  const currentDetailed = formData.detailedSkills || profile.detailedSkills || [];
  const currentSoft = formData.softSkills || profile.softSkills || [];
  const currentLocations = formData.preferredLocations || profile.preferredLocations || [];
  const salaryAmount =
    'expectedSalaryAmount' in formData ? formData.expectedSalaryAmount : profile.expectedSalaryAmount;

  return (
    <div className={`w-full pb-[clamp(2rem,5vw,4rem)] ${isEditing ? '' : 'max-w-[min(100%,84rem)]'}`}>
      {isEditing ? (
        <header>
          <nav aria-label="breadcrumb" className="text-[13px] text-slate-500">
            <button type="button" onClick={cancelEditing} className="transition-colors hover:text-ink cursor-pointer">
              {c.pageLabel}
            </button>
            <span aria-hidden="true"> / </span>
            <span className="text-slate-600">{c.editCrumb}</span>
          </nav>
          <h1 className="mt-[clamp(1.25rem,3vw,1.75rem)] text-[clamp(2rem,4.4vw,3.25rem)] font-medium leading-[1.14] tracking-[-0.03em] text-ink">
            {c.editHeading}
            <span className="block text-slate-500">{c.editTagline}</span>
          </h1>

          {/* Bốn mục của form, bấm để cuộn tới */}
          <nav
            className="mt-[clamp(1.75rem,3.5vw,2.25rem)] grid grid-cols-2 gap-x-3 gap-y-4 sm:grid-cols-4"
            aria-label={c.editLabel}
          >
            {editAnchors.map((anchor, index) => (
              <button
                key={anchor.id}
                type="button"
                onClick={() => {
                  setActiveTab(anchor.id);
                  scrollToSection(`profile-edit-${anchor.id}`);
                }}
                aria-current={activeTab === anchor.id ? 'true' : undefined}
                className={`border-t-2 pt-2.5 text-left text-[13px] transition-colors duration-150 cursor-pointer ${
                  activeTab === anchor.id
                    ? 'border-brand font-medium text-ink'
                    : 'border-brand/70 text-slate-700 hover:border-brand hover:text-ink'
                }`}
              >
                {String(index + 1).padStart(2, '0')} {anchor.label}
              </button>
            ))}
          </nav>
        </header>
      ) : (
        <header>
          <p className="text-[13px] text-slate-500">{c.pageLabel}</p>
          <div className="mt-[clamp(1.25rem,3vw,1.75rem)] flex flex-wrap items-end justify-between gap-x-10 gap-y-6">
            <div className="min-w-0">
              <h1 className="text-[clamp(2.25rem,4.4vw,3.25rem)] font-medium leading-[1.12] tracking-[-0.03em] text-ink">
                {profile.name ? `${profile.name.replace(/\.$/, '')}.` : '—'}
                {role && <span className="block text-slate-600">{role}</span>}
              </h1>
              {metaLine.length > 0 && (
                <p className="mt-4 text-[15px] leading-7 text-slate-600">{metaLine.join(' · ')}</p>
              )}
            </div>
            <button
              type="button"
              onClick={startEditing}
              className="inline-flex shrink-0 items-center rounded-full bg-brand px-6 py-3 text-[15px] font-medium text-white transition-colors duration-150 hover:bg-ink cursor-pointer"
            >
              {t('profile.editProfile')}
            </button>
          </div>

          {/* Completion */}
          <div className="mt-[clamp(1.75rem,3vw,2.25rem)] border-b border-border pb-[clamp(1.75rem,3vw,2.25rem)]">
            <div
              className="h-[3px] w-full bg-slate-200"
              role="progressbar"
              aria-valuenow={profile.completion}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-label={t('dashboard.profileCompletion')}
            >
              <div
                className="h-full bg-brand transition-[width] duration-500"
                style={{ width: `${profile.completion}%` }}
              />
            </div>
            <div className="mt-3 flex flex-wrap items-baseline justify-between gap-x-8 gap-y-1">
              <p className="text-sm font-medium text-ink">{c.completionShort(profile.completion)}</p>
              <p className="text-sm text-slate-600">
                {missing.length > 0
                  ? c.missing(
                      missing.length > 3
                        ? `${missing.slice(0, 2).join(', ')} ${c.and} ${c.moreItems(missing.length - 2)}`
                        : joinVi(missing, c.and),
                    )
                  : c.complete}
              </p>
            </div>
          </div>
        </header>
      )}

      {/* Success notification */}
      {saveSuccessMsg && (
        <div
          role="status"
          className="mt-8 flex items-center justify-between gap-4 border-y border-brand-200 py-3 text-sm text-brand"
        >
          <span className="inline-flex items-center gap-2">
            <Check size={16} aria-hidden="true" />
            {saveSuccessMsg}
          </span>
          <button
            type="button"
            onClick={() => setSaveSuccessMsg(null)}
            className="p-1 text-brand transition-colors hover:text-ink cursor-pointer"
            aria-label="Close"
          >
            <X size={16} />
          </button>
        </div>
      )}

      {/* VIEW PROFILE MODE */}
      {!isEditing && (
        <div>
          {/* Personal info */}
          <ViewSection
            id="profile-personal"
            title={c.personalTitle}
            action={
              <Link to={ACCOUNT_PATH} className={sideLink}>
                {c.identityLink}
              </Link>
            }
          >
            <FieldGrid>
              <Field label={c.dateOfBirth}>
                {profile.dateOfBirth ? profile.dateOfBirth.split('-').reverse().join('/') : '—'}
              </Field>
              <Field label={t('profile.phoneLabel')}>{profile.phone || '—'}</Field>
              {sameEmail ? (
                <Field label={c.emailBoth}>
                  <span className="break-all">{profile.contactEmail || profile.email || '—'}</span>
                </Field>
              ) : (
                <>
                  <Field label={c.contactEmail}>
                    <span className="break-all">{profile.contactEmail || '—'}</span>
                  </Field>
                  <Field label={c.email}>
                    <span className="break-all">{profile.email || '—'}</span>
                  </Field>
                </>
              )}
              <Field label={c.location}>
                {profile.location || addLink(c.addLocation, 'personal')}
              </Field>
              <Field label={c.bio} wide>
                {profile.bio ? (
                  <span className="whitespace-pre-line">{profile.bio}</span>
                ) : (
                  addLink(c.addBio, 'personal')
                )}
              </Field>
            </FieldGrid>
          </ViewSection>

          {/* Goals & preferences */}
          <ViewSection id="profile-preferences" title={c.preferencesTitle} action={editLink('preferences')}>
            {profile.careerGoal ? (
              <p className="max-w-5xl text-[clamp(1rem,1.25vw,1.0625rem)] leading-[1.75] text-ink">
                {profile.careerGoal}
              </p>
            ) : (
              <p className="text-[15px]">{addLink(c.addGoal, 'preferences')}</p>
            )}
            <FieldGrid className="mt-7">
              <Field label={t('profile.targetPosition')}>
                {profile.targetPosition || addLink(c.addTarget, 'preferences')}
              </Field>
              <Field label={c.level}>{profile.experienceLevel || addLink(c.addLevel, 'preferences')}</Field>
              <Field label={t('profile.expectedSalary')}>
                {profile.expectedSalaryAmount
                  ? `${profile.expectedSalaryAmount.toLocaleString('vi-VN')} ${profile.salaryCurrency || 'VND'}`
                  : addLink(c.addSalary, 'preferences')}
              </Field>
              <Field label={t('profile.employmentType')}>{employmentType || '—'}</Field>
              <Field label={t('profile.preferredLocation')}>
                {profile.preferredLocations && profile.preferredLocations.length > 0
                  ? profile.preferredLocations.join(' · ')
                  : profile.location || '—'}
              </Field>
              <Field label={t('profile.careerField')}>{profile.careerField || '—'}</Field>
              <Field label={c.availability}>{availability || '—'}</Field>
              <Field label={c.jobSuggestions}>
                {matchingReady ? c.matchingReadyText : (
                  <span className="text-slate-500">{c.matchingNeeds}</span>
                )}
              </Field>
            </FieldGrid>
          </ViewSection>

          {/* Skills */}
          <ViewSection
            id="profile-skills"
            title={c.skillsSectionTitle}
            action={
              <div className="flex items-center gap-5">
                <SkillRubricButton text={c.viewRubric} />
                {editLink('skills')}
              </div>
            }
          >
            <div>
              <p className="text-[13px] text-slate-500">{c.technical}</p>
              {technicalItems.length > 0 ? (
                <SkillGrid items={technicalItems} />
              ) : (
                <p className="mt-2 text-[15px]">{addLink(c.addSkills, 'skills')}</p>
              )}
            </div>
            {otherSkills.length > 0 && (
              <div className="mt-8">
                <p className="text-[13px] text-slate-500">{c.otherSkills}</p>
                <SkillGrid items={otherSkills.map((name) => ({ key: name, name, strong: true }))} />
              </div>
            )}
            <div className="mt-8">
              <p className="text-[13px] text-slate-500">{c.softSkills}</p>
              {softItems.length > 0 ? (
                <SkillGrid items={softItems} />
              ) : (
                <p className="mt-2 text-[15px]">{addLink(c.addSoft, 'skills')}</p>
              )}
            </div>
          </ViewSection>

          {/* CV & ATS */}
          <ViewSection
            id="profile-resumes"
            title={c.cvAndAts}
            action={
              <Link to="/candidate/resumes/upload" className={sideLink}>
                {c.uploadCv}
              </Link>
            }
          >
            {sortedResumes.length > 0 ? (
              <>
                <div>
                  <table className="w-full table-fixed border-collapse text-left">
                    <thead>
                      <tr className="border-b border-border text-[13px] text-slate-500">
                        <th scope="col" className="pb-2.5 pr-6 font-normal">{c.cvName}</th>
                        <th scope="col" className="hidden w-[18%] pb-2.5 pr-6 font-normal sm:table-cell">{c.status}</th>
                        <th scope="col" className="hidden w-[20%] pb-2.5 pr-6 font-normal sm:table-cell">{c.updated}</th>
                        <th scope="col" className="w-[6.5rem] pb-2.5 text-right font-normal">{c.atsScore}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {sortedResumes.slice(0, 4).map((resume) => (
                        <tr key={resume.id} className="border-b border-border last:border-b-0">
                          <td className="py-3.5 pr-6">
                            <Link
                              to={`/candidate/resumes/${resume.id}`}
                              className="block truncate text-[15px] font-medium text-ink transition-colors hover:text-brand"
                            >
                              {resume.name}
                            </Link>
                          </td>
                          <td className={`hidden py-3.5 pr-6 text-[15px] sm:table-cell ${resume.isDefault ? 'text-brand' : 'text-slate-600'}`}>
                            {resume.isDefault ? c.inUse : statusLabel(resume.status)}
                          </td>
                          <td className="hidden py-3.5 pr-6 text-[15px] tabular-nums text-slate-600 sm:table-cell">
                            {resume.updatedAt ? formatShortDate(resume.updatedAt) : '—'}
                          </td>
                          <td className="py-3.5 text-right tabular-nums">
                            {resume.atsScoreAvailable === false ? (
                              <span className="text-[13px] text-slate-500">{c.noScore}</span>
                            ) : (
                              <span className={`text-[1.0625rem] font-semibold ${resume.isDefault ? 'text-brand' : 'text-ink'}`}>
                                {resume.atsScore}
                              </span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <Link to="/candidate/resumes" className={`${sideLink} mt-5 inline-block`}>
                  {c.viewAllCvs(sortedResumes.length)}
                </Link>
              </>
            ) : (
              <p className="text-[15px] text-slate-600">
                {c.noCv}{' '}
                <Link to="/candidate/resumes/create" className={sideLink}>
                  {c.createCv}
                </Link>
              </p>
            )}
          </ViewSection>

          {/* Links */}
          <ViewSection id="profile-links" title={c.links} action={editLink('links')}>
            <div className="grid gap-6 sm:grid-cols-3 sm:gap-x-[clamp(1.5rem,3vw,2.5rem)]">
              {socialLinks.map((item) => (
                <Field key={item.label} label={item.label}>
                  {item.url ? (
                    <a
                      href={/^https?:\/\//i.test(item.url) ? item.url : `https://${item.url}`}
                      target="_blank"
                      rel="noreferrer"
                      className="break-all transition-colors hover:text-brand"
                    >
                      {item.url.replace(/^https?:\/\/(www\.)?/i, '').replace(/\/$/, '')}
                    </a>
                  ) : (
                    <span className="text-slate-500">{c.notLinked}</span>
                  )}
                </Field>
              ))}
            </div>
          </ViewSection>
        </div>
      )}

      {/* EDIT PROFILE MODE */}
      {isEditing && (
        <form onSubmit={handleSave} className="animate-fade-in">
          <div className="mt-[clamp(2rem,4vw,2.75rem)]">
            {/* 01 Personal info */}
            <EditSection id="personal" title={c.personalTitle} note={c.personalEditNote}>
              <div>
                <p className="text-[17px] font-medium text-ink">{profile.name || '—'}</p>
                <p className="mt-1 text-sm text-slate-700">{identityLine || '—'}</p>
                <p className="mt-2 text-[13px] leading-5 text-slate-500">
                  {c.identityEditNote}{' '}
                  <Link
                    to={ACCOUNT_PATH}
                    className="text-brand underline underline-offset-2 transition-colors hover:text-ink"
                  >
                    {c.identityEditLink}
                  </Link>
                  .
                </p>
              </div>
              <EditField label={`${c.headline} *`} htmlFor="pf-headline">
                <input
                  id="pf-headline"
                  required
                  value={formData.headline ?? profile.headline}
                  onChange={(e) => setFormData((prev) => ({ ...prev, headline: e.target.value }))}
                  placeholder={t('profile.headlinePlaceholder')}
                  className={lineControl}
                />
              </EditField>
              <EditField label={c.location} htmlFor="pf-location">
                <LocationAutocomplete
                  id="pf-location"
                  value={formData.location ?? profile.location ?? ''}
                  onChange={(location) => setFormData((prev) => ({ ...prev, location }))}
                  placeholder={c.locationPlaceholder}
                  className={lineControl}
                />
              </EditField>
              <EditField label={c.bio} htmlFor="pf-bio">
                <textarea
                  id="pf-bio"
                  rows={3}
                  value={formData.bio ?? profile.bio ?? ''}
                  onChange={(e) => setFormData((prev) => ({ ...prev, bio: e.target.value }))}
                  placeholder={c.bioEditPlaceholder}
                  className={`${lineControl} resize-y leading-6`}
                />
              </EditField>
            </EditSection>

            {/* 02 Goals & preferences */}
            <EditSection id="preferences" title={c.preferencesTitle} note={c.preferencesShortNote}>
              <EditField label={t('profile.careerGoal')} htmlFor="pf-goal">
                <textarea
                  id="pf-goal"
                  rows={2}
                  value={formData.careerGoal ?? profile.careerGoal ?? ''}
                  onChange={(e) => setFormData((prev) => ({ ...prev, careerGoal: e.target.value }))}
                  placeholder={c.goalEditPlaceholder}
                  className={`${lineControl} resize-y leading-6`}
                />
              </EditField>
              <EditField label={`${t('profile.targetPosition')} *`} htmlFor="pf-target">
                <input
                  id="pf-target"
                  required
                  value={formData.targetPosition ?? profile.targetPosition}
                  onChange={(e) => setFormData((prev) => ({ ...prev, targetPosition: e.target.value }))}
                  placeholder={t('profile.targetRolePlaceholder')}
                  className={lineControl}
                />
              </EditField>
              <EditField label={`${c.level} *`} htmlFor="pf-level">
                <LineSelect
                  id="pf-level"
                  value={formData.experienceLevel ?? profile.experienceLevel}
                  onChange={(value) => setFormData((prev) => ({ ...prev, experienceLevel: value }))}
                >
                  <option value="Entry-level (0-1 năm)">Fresher / Entry-level (0 - 1 năm)</option>
                  <option value="Junior (1-2 năm)">Junior Level (1 - 2 năm)</option>
                  <option value="Mid-level (2-4 năm)">Middle Level (2 - 4 năm)</option>
                  <option value="Senior Level (4+ years)">Senior Level (4+ năm kinh nghiệm)</option>
                  <option value="Lead / Principal (6+ years)">Tech Lead / Principal (6+ năm)</option>
                  <option value="Engineering Manager">Engineering Manager / Director</option>
                </LineSelect>
              </EditField>
              <div className="grid grid-cols-[1fr_6.5rem] gap-x-[clamp(1rem,2vw,1.5rem)] sm:grid-cols-[1fr_8rem]">
                <EditField label={t('profile.expectedSalary')} htmlFor="pf-expected-salary">
                  <input
                    id="pf-expected-salary"
                    inputMode="numeric"
                    autoComplete="off"
                    value={salaryAmount ? salaryAmount.toLocaleString('vi-VN') : ''}
                    onChange={(e) => {
                      const amount = Number(e.target.value.replace(/\D/g, ''));
                      setFormData((prev) => ({
                        ...prev,
                        expectedSalaryAmount: amount > 0 ? amount : undefined,
                      }));
                    }}
                    placeholder="0"
                    className={`${lineControl} tabular-nums`}
                  />
                </EditField>
                <EditField label={c.unit} htmlFor="pf-salary-currency">
                  <LineSelect
                    id="pf-salary-currency"
                    value={formData.salaryCurrency ?? profile.salaryCurrency ?? 'VND'}
                    onChange={(value) => setFormData((prev) => ({ ...prev, salaryCurrency: value }))}
                  >
                    <option value="VND">VNĐ</option>
                    <option value="USD">USD</option>
                    <option value="EUR">EUR</option>
                  </LineSelect>
                </EditField>
              </div>
              <EditField label={t('profile.employmentType')} htmlFor="pf-employment">
                <LineSelect
                  id="pf-employment"
                  value={formData.employmentType ?? profile.employmentType ?? 'Full-time / Hybrid / Remote'}
                  onChange={(value) => setFormData((prev) => ({ ...prev, employmentType: value }))}
                >
                  <option value="Full-time / Toàn thời gian">Full-time (Toàn thời gian)</option>
                  <option value="Full-time / Hybrid / Remote">Full-time / Hybrid / Remote (Linh hoạt)</option>
                  <option value="Remote Only / Làm việc từ xa">Remote Only (100% Từ xa)</option>
                  <option value="Part-time / Bán thời gian">Part-time (Bán thời gian)</option>
                  <option value="Contract / Freelance">Contract / Freelance (Hợp đồng dự án)</option>
                </LineSelect>
              </EditField>
              <EditField label={t('profile.careerField')} htmlFor="pf-field">
                <input
                  id="pf-field"
                  value={formData.careerField ?? profile.careerField ?? ''}
                  onChange={(e) => setFormData((prev) => ({ ...prev, careerField: e.target.value }))}
                  placeholder={c.careerFieldPlaceholder}
                  className={lineControl}
                />
              </EditField>
              <EditField label={c.availability} htmlFor="pf-availability">
                <LineSelect
                  id="pf-availability"
                  value={
                    formData.availability ??
                    profile.availability ??
                    'Sẵn sàng trong vòng 2 tuần (2-week notice period)'
                  }
                  onChange={(value) => setFormData((prev) => ({ ...prev, availability: value }))}
                >
                  <option value="Sẵn sàng nhận việc ngay lập tức (Immediately)">Sẵn sàng ngay lập tức</option>
                  <option value="Sẵn sàng trong vòng 2 tuần (2-week notice period)">Sẵn sàng trong vòng 2 tuần</option>
                  <option value="Sẵn sàng trong vòng 1 tháng (1-month notice period)">Sẵn sàng trong vòng 1 tháng</option>
                  <option value="Đang cân nhắc các cơ hội tốt (Open to offers)">Đang cân nhắc cơ hội tốt</option>
                </LineSelect>
              </EditField>
              <div>
                <p className="text-[13px] text-slate-500">{t('profile.preferredLocation')}</p>
                <div className="mt-2.5 flex flex-wrap gap-2">
                  {[
                    ...PREFERRED_LOCATION_OPTIONS,
                    ...currentLocations.filter((loc) => !PREFERRED_LOCATION_OPTIONS.includes(loc)),
                  ].map((loc) => {
                    const isSelected = currentLocations.includes(loc);
                    return (
                      <button
                        key={loc}
                        type="button"
                        aria-pressed={isSelected}
                        onClick={() => handleToggleLocation(loc)}
                        className={locationChip(isSelected)}
                      >
                        {isSelected && '✓ '}
                        {loc}
                      </button>
                    );
                  })}
                </div>
                <div className="mt-3 flex items-end gap-4">
                  <div className="min-w-0 flex-1">
                    <LocationAutocomplete
                      aria-label={c.otherLocation}
                      value={newLocationInput}
                      onChange={setNewLocationInput}
                      onPick={handleAddCustomLocation}
                      onEnter={() => handleAddCustomLocation()}
                      placeholder={c.otherLocation}
                      className={lineControl}
                    />
                  </div>
                  <button type="button" onClick={() => handleAddCustomLocation()} className={addButton}>
                    {c.add}
                  </button>
                </div>
              </div>
            </EditSection>

            {/* 03 Skills */}
            <EditSection
              id="skills"
              title={c.skillsSectionTitle}
              note={c.skillsShortNote}
              action={<SkillRubricButton text={c.viewRubric} />}
            >
              <div>
                <p className="text-[13px] text-slate-500">
                  {c.technicalSkills} · {currentSkills.length}
                </p>
                {currentSkills.length > 0 && (
                  <ul className="mt-1">
                    {currentSkills.map((skillName) => {
                      const level = currentDetailed.find((s) => s.name === skillName)?.level ?? 'Advanced';
                      return (
                        <li
                          key={skillName}
                          className="flex items-center justify-between gap-4 border-b border-border py-2"
                        >
                          <span className="min-w-0 text-[15px] font-medium text-ink">{skillName}</span>
                          <span className="flex shrink-0 items-center gap-3">
                            <span className="relative">
                              <select
                                value={level}
                                onChange={(e) => handleChangeSkillLevel(skillName, e.target.value as SkillLevelName)}
                                aria-label={`${t('profile.skillLevelLabel')}: ${skillName}`}
                                className="appearance-none bg-transparent py-1 pl-2 pr-6 text-right text-[13px] text-brand outline-none cursor-pointer focus-visible:underline"
                              >
                                {SKILL_LEVELS.slice(1).map(({ label }) => (
                                  <option key={label} value={label}>
                                    {formatLevelName(label)}
                                  </option>
                                ))}
                              </select>
                              <ChevronDown
                                size={13}
                                aria-hidden="true"
                                className="pointer-events-none absolute right-1 top-1/2 -translate-y-1/2 text-slate-400"
                              />
                            </span>
                            <button
                              type="button"
                              onClick={() => handleRemoveSkill(skillName)}
                              className="p-1 text-slate-500 transition-colors hover:text-danger cursor-pointer"
                              title={c.removeSkill}
                              aria-label={`${c.removeSkill}: ${skillName}`}
                            >
                              <X size={14} />
                            </button>
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                )}
                <div className="mt-5 grid grid-cols-[1fr_auto] items-end gap-x-4 gap-y-3 sm:grid-cols-[1fr_9.5rem_auto]">
                  <input
                    id="pf-new-skill"
                    aria-label={c.addSkillPlaceholder}
                    value={newSkillName}
                    onChange={(e) => setNewSkillName(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleAddSkill();
                      }
                    }}
                    placeholder={c.addSkillPlaceholder}
                    className={`${lineControl} col-span-2 sm:col-span-1`}
                  />
                  <LineSelect
                    value={newSkillLevel}
                    onChange={(value) => setNewSkillLevel(value as SkillLevelName)}
                    aria-label={t('profile.skillLevelLabel')}
                    aria-describedby="pf-skill-level-note"
                  >
                    {SKILL_LEVELS.slice(1).map(({ label }) => (
                      <option key={label} value={label}>
                        {formatLevelName(label)}
                      </option>
                    ))}
                  </LineSelect>
                  <button type="button" onClick={() => handleAddSkill()} className={addButton}>
                    {c.add}
                  </button>
                </div>
                <p id="pf-skill-level-note" aria-live="polite" className="mt-2.5 text-[13px] leading-5 text-slate-500">
                  {newSkillRubric.code}: {language === 'vi' ? newSkillRubric.desc : newSkillRubric.descEn}{' '}
                  {language === 'vi' ? 'Ví dụ minh chứng' : 'Example evidence'}:{' '}
                  {(language === 'vi' ? newSkillRubric.evidence : newSkillRubric.evidenceEn).replace(/^\S/, (ch) =>
                    ch.toLowerCase(),
                  )}
                </p>
                <SuggestionRow
                  label={c.suggest}
                  items={POPULAR_TECH_SKILLS.filter((item) => !currentSkills.includes(item))}
                  onPick={(item) => handleAddSkill(item, newSkillLevel)}
                />
              </div>

              <div className="pt-2">
                <p className="text-[13px] text-slate-500">
                  {c.softSkills} · {currentSoft.length}
                </p>
                {currentSoft.length > 0 && (
                  <ul className="mt-1">
                    {currentSoft.map((soft) => (
                      <li key={soft} className="flex items-center justify-between gap-4 border-b border-border py-2">
                        <span className="min-w-0 text-[15px] text-ink">{soft}</span>
                        <button
                          type="button"
                          onClick={() => handleRemoveSoftSkill(soft)}
                          className="p-1 text-slate-500 transition-colors hover:text-danger cursor-pointer"
                          title={c.removeSkill}
                          aria-label={`${c.removeSkill}: ${soft}`}
                        >
                          <X size={14} />
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
                <div className="mt-5 flex items-end gap-4">
                  <input
                    id="pf-new-soft"
                    aria-label={c.addSoftPlaceholder}
                    value={newSoftSkill}
                    onChange={(e) => setNewSoftSkill(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleAddSoftSkill();
                      }
                    }}
                    placeholder={c.addSoftPlaceholder}
                    className={`${lineControl} min-w-0 flex-1`}
                  />
                  <button type="button" onClick={() => handleAddSoftSkill()} className={addButton}>
                    {c.add}
                  </button>
                </div>
                <SuggestionRow
                  label={c.suggest}
                  items={POPULAR_SOFT_SKILLS.filter((item) => !currentSoft.includes(item))}
                  onPick={(item) => handleAddSoftSkill(item)}
                />
              </div>
            </EditSection>

            {/* 04 Links */}
            <EditSection id="links" title={c.links} note={c.linksNote}>
              <EditField label="LinkedIn" htmlFor="pf-linkedin">
                <input
                  id="pf-linkedin"
                  type="url"
                  value={formData.linkedin ?? profile.linkedin ?? ''}
                  onChange={(e) => setFormData((prev) => ({ ...prev, linkedin: e.target.value }))}
                  placeholder="https://linkedin.com/in/username"
                  className={lineControl}
                />
              </EditField>
              <EditField label="GitHub" htmlFor="pf-github">
                <input
                  id="pf-github"
                  type="url"
                  value={formData.github ?? profile.github ?? ''}
                  onChange={(e) => setFormData((prev) => ({ ...prev, github: e.target.value }))}
                  placeholder="https://github.com/username"
                  className={lineControl}
                />
              </EditField>
              <EditField label="Portfolio" htmlFor="pf-website">
                <input
                  id="pf-website"
                  type="url"
                  value={formData.website ?? profile.website ?? ''}
                  onChange={(e) => setFormData((prev) => ({ ...prev, website: e.target.value }))}
                  placeholder="https://yourportfolio.dev"
                  className={lineControl}
                />
              </EditField>
            </EditSection>
          </div>

          {/* Thanh lưu dính đáy */}
          <div className="sticky bottom-0 z-20 mt-10 flex flex-wrap items-center justify-between gap-x-6 gap-y-3 border-t border-ink bg-canvas/95 py-4 backdrop-blur-sm">
            <span className="text-[13px] text-slate-600">{c.requiredNote}</span>
            <div className="flex shrink-0 items-center gap-3">
              <button
                type="button"
                onClick={cancelEditing}
                className="inline-flex min-h-10 items-center rounded-full border border-slate-300 px-5 text-sm font-medium text-ink transition-colors duration-150 hover:border-ink cursor-pointer"
              >
                {t('profile.cancel')}
              </button>
              <button
                type="submit"
                disabled={updateMutation.isPending}
                className="inline-flex min-h-10 items-center rounded-full bg-brand px-6 text-sm font-medium text-white transition-colors duration-150 hover:bg-brand-800 cursor-pointer disabled:pointer-events-none disabled:opacity-60"
              >
                {updateMutation.isPending ? t('profile.saving') : t('profile.saveChanges')}
              </button>
            </div>
          </div>
          {updateMutation.isError && (
            <p role="alert" className="pb-4 text-sm text-danger">
              {c.saveError}
            </p>
          )}
        </form>
      )}
    </div>
  );
}
