import { useState } from 'react';
import type { ReactNode } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, Check, Plus, Save, X } from 'lucide-react';
import { getCandidateProfile, updateCandidateProfile, getResumes } from '../../services/candidateService';
import type { CandidateProfile, SkillItem } from '../../types/domain';
import { Button, ErrorState, Input, inputClassName, Loading } from '../../components/ui';
import { LocationAutocomplete } from '../../components/common/LocationAutocomplete';
import { ACCOUNT_PATH } from '../../services/cvIdentity';
import { useTranslation } from '../../i18n';
import { SKILL_LEVELS, levelFromItem, levelInfo } from '../../components/common/SkillRubric';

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
  },
};

const textLink =
  'inline-flex items-center gap-1 border-b border-current pb-px text-sm transition-colors duration-150 hover:text-brand cursor-pointer';

const fieldControl =
  'w-full rounded-control border border-slate-300 bg-surface px-3.5 py-2.5 text-sm text-ink outline-none transition-colors duration-150 placeholder:text-slate-500 focus-visible:border-brand';

const chip = (active: boolean) =>
  `rounded-full border px-3 py-1 text-xs transition-colors duration-150 cursor-pointer ${
    active
      ? 'border-ink bg-ink text-white'
      : 'border-slate-300 text-slate-700 hover:border-ink hover:text-ink'
  }`;

const suggestion = (taken: boolean) =>
  `rounded-full border px-2.5 py-1 text-xs transition-colors duration-150 ${
    taken
      ? 'border-transparent text-slate-400 line-through cursor-default'
      : 'border-slate-300 text-slate-700 hover:border-brand hover:text-brand cursor-pointer'
  }`;

/** Numbered section heading with a dark rule underneath. */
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
        <h2 className="flex items-baseline gap-3 text-[clamp(1.375rem,2.2vw,1.75rem)] font-normal tracking-[-0.01em] text-ink">
          <span className="text-xs tabular-nums tracking-normal text-slate-500">{index}</span>
          {title}
        </h2>
        {action}
      </div>
      {note && <p className="mt-2 max-w-2xl text-[13px] leading-6 text-slate-600">{note}</p>}
    </div>
  );
}

/** Label / value row separated by a thin divider; stacks on small screens. */
function Row({ label, children, htmlFor }: { label: string; children: ReactNode; htmlFor?: string }) {
  return (
    <div className="grid gap-1.5 border-b border-border py-4 sm:grid-cols-[minmax(8rem,13rem)_1fr] sm:gap-8">
      {htmlFor ? (
        <label htmlFor={htmlFor} className="pt-0.5 text-[13px] text-slate-600 sm:pt-2.5">
          {label}
        </label>
      ) : (
        <p className="pt-0.5 text-[13px] text-slate-600">{label}</p>
      )}
      <div className="min-w-0 text-[15px] leading-7 text-ink">{children}</div>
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

const sideLink = 'text-sm text-brand transition-colors duration-150 hover:text-ink cursor-pointer';

/** Mục ở chế độ xem: tiêu đề + lối tắt bên trái, nội dung bên phải, ngăn bằng một vạch mảnh. */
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
    <section
      id={id}
      className="grid scroll-mt-6 gap-x-8 gap-y-5 border-b border-border py-[clamp(2rem,4vw,2.75rem)] md:grid-cols-[15.5rem_1fr]"
    >
      <div>
        <h2 className="text-[1.3125rem] font-normal leading-tight tracking-[-0.01em] text-ink">{title}</h2>
        {action && <div className="mt-1.5">{action}</div>}
      </div>
      <div className="min-w-0">{children}</div>
    </section>
  );
}

function FieldGrid({ children, className = '' }: { children: ReactNode; className?: string }) {
  return (
    <div className={`grid gap-x-[clamp(1.5rem,3vw,3rem)] gap-y-6 sm:grid-cols-2 ${className}`}>{children}</div>
  );
}

function Field({ label, children, wide }: { label: string; children: ReactNode; wide?: boolean }) {
  return (
    <div className={`min-w-0 ${wide ? 'sm:col-span-2' : ''}`}>
      <p className="text-[13px] text-slate-500">{label}</p>
      <div className="mt-1 text-[15px] leading-6 text-ink">{children}</div>
    </div>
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
  const [newSkillLevel, setNewSkillLevel] = useState<'Expert' | 'Advanced' | 'Intermediate' | 'Beginner'>('Advanced');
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

  const handleAddSkill = (skillToAdd?: string, levelToAdd?: 'Expert' | 'Advanced' | 'Intermediate' | 'Beginner') => {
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

  // Proficiency shown as coloured text instead of a badge
  const getLevelTextClass = (level?: string) => {
    switch (level) {
      case 'Expert':
      case 'Advanced':
        return 'text-brand';
      case 'Intermediate':
        return 'text-warning';
      default:
        return 'text-slate-500';
    }
  };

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
  const identityRows = (
    <>
      <div className="border-b border-border py-4 text-[13px] leading-6 text-slate-600">
        <p className="max-w-2xl">{c.identityNote}</p>
        <p>{c.identitySaveReminder}</p>
        <Link to={ACCOUNT_PATH} className={`${textLink} mt-1 text-brand`}>
          {c.identityLink}
        </Link>
      </div>
      <Row label={t('profile.fullName')}>{profile.name || '—'}</Row>
      <Row label={c.dateOfBirth}>
        {profile.dateOfBirth ? profile.dateOfBirth.split('-').reverse().join('/') : '—'}
      </Row>
      <Row label={t('profile.phoneLabel')}>{profile.phone || '—'}</Row>
      <Row label={c.contactEmail}>{profile.contactEmail || '—'}</Row>
      <Row label={c.email}>{profile.email || '—'}</Row>
    </>
  );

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

  // Kỹ năng chuyên môn gom theo cấp độ, cấp cao đứng trước.
  const LEVEL_ORDER = ['Expert', 'Advanced', 'Intermediate', 'Beginner'];
  const skillGroups = [
    ...LEVEL_ORDER.map((level) => ({
      label: `${c.technical} · ${formatLevelName(level).replace(' · ', ' ')}`,
      items: skillRows.filter((item) => (item.level || 'Advanced') === level),
    })),
    {
      label: `${c.technical} · ${formatLevelName(undefined)}`,
      items: skillRows.filter((item) => item.level && !LEVEL_ORDER.includes(item.level)),
    },
    { label: c.otherSkills, items: otherSkills.map((name) => ({ name }) as SkillItem) },
  ].filter((group) => group.items.length > 0);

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
    { id: 'personal', label: t('profile.tabPersonal') },
    { id: 'preferences', label: t('profile.tabPreferences') },
    { id: 'skills', label: t('profile.tabSkills') },
    { id: 'links', label: c.links },
  ] as const;

  const currentSkills = formData.skills || profile.skills;
  const currentDetailed = formData.detailedSkills || profile.detailedSkills || [];
  const currentSoft = formData.softSkills || profile.softSkills || [];
  const currentLocations = formData.preferredLocations || profile.preferredLocations || [];

  return (
    <div className="w-full max-w-[min(100%,84rem)] pb-[clamp(2rem,5vw,4rem)]">
      {isEditing ? (
        <header>
          <p className="text-sm text-brand">{c.editLabel}</p>
          <h1 className="mt-[clamp(1.25rem,3vw,2rem)] text-[clamp(2rem,4.2vw,3.5rem)] font-normal leading-[1.08] tracking-[-0.03em] text-ink">
            {t('profile.editTitle')}
          </h1>
          <p className="mt-4 max-w-2xl text-[15px] leading-7 text-slate-600">{t('profile.editSubtitle')}</p>
          <div className="mt-6 flex flex-wrap items-center gap-3">
            <Button type="button" variant="secondary" onClick={cancelEditing}>
              <ArrowLeft size={16} />
              {t('profile.cancel')}
            </Button>
            <Button type="button" variant="primary" onClick={handleSave} disabled={updateMutation.isPending}>
              <Save size={16} />
              {updateMutation.isPending ? t('profile.saving') : t('profile.saveChanges')}
            </Button>
          </div>

          {/* Anchor links */}
          <nav className="mt-[clamp(1.75rem,3.5vw,2.5rem)] flex flex-wrap gap-x-5 gap-y-3" aria-label={c.pageLabel}>
            {editAnchors.map((anchor) => (
              <button
                key={anchor.id}
                type="button"
                onClick={() => {
                  setActiveTab(anchor.id);
                  scrollToSection(`profile-edit-${anchor.id}`);
                }}
                className={`${textLink} ${activeTab === anchor.id ? 'text-brand' : 'text-ink'}`}
              >
                {anchor.label}
              </button>
            ))}
          </nav>
        </header>
      ) : (
        <header>
          <div className="flex flex-wrap items-end justify-between gap-x-10 gap-y-6">
            <div className="min-w-0">
              <h1 className="text-[clamp(2.25rem,4.4vw,3.25rem)] font-light leading-[1.12] tracking-[-0.03em] text-ink">
                {profile.name || '—'}
                {role && <span className="block text-brand">{role}</span>}
              </h1>
              {metaLine.length > 0 && (
                <p className="mt-4 text-[15px] leading-7 text-slate-600">{metaLine.join(' · ')}</p>
              )}
            </div>
            <button
              type="button"
              onClick={startEditing}
              className="inline-flex shrink-0 items-center rounded-full bg-ink px-6 py-3 text-[15px] font-medium text-white transition-colors duration-150 hover:bg-brand cursor-pointer"
            >
              {t('profile.editProfile')}
            </button>
          </div>

          {/* Completion row */}
          <div className="mt-[clamp(1.75rem,3vw,2.25rem)] grid items-center gap-x-8 gap-y-3 border-y border-border py-5 md:grid-cols-[15.5rem_1fr_auto]">
            <p className="text-[15px] font-medium text-ink">{c.completionShort(profile.completion)}</p>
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
            <p className="text-sm text-slate-600 md:text-right">
              {missing.length > 0
                ? c.missing(
                    missing.length > 3
                      ? `${missing.slice(0, 2).join(', ')} ${c.and} ${c.moreItems(missing.length - 2)}`
                      : joinVi(missing, c.and),
                  )
                : c.complete}
            </p>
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
            title={t('profile.tabPersonal')}
            action={
              <Link to={ACCOUNT_PATH} className={sideLink}>
                {c.identityLink}
              </Link>
            }
          >
            <FieldGrid>
              <Field label={t('profile.fullName')}>{profile.name || '—'}</Field>
              <Field label={c.dateOfBirth}>
                {profile.dateOfBirth ? profile.dateOfBirth.split('-').reverse().join('/') : '—'}
              </Field>
              <Field label={t('profile.phoneLabel')}>{profile.phone || '—'}</Field>
              <Field label={c.location}>
                {profile.location || addLink(c.addLocation, 'personal')}
              </Field>
              <Field label={c.contactEmail}>
                <span className="break-all">{profile.contactEmail || '—'}</span>
              </Field>
              <Field label={c.email}>
                <span className="break-all">{profile.email || '—'}</span>
              </Field>
              <Field label={c.bio} wide>
                {profile.bio ? (
                  <span className="whitespace-pre-line">{profile.bio}</span>
                ) : (
                  addLink(c.addBio, 'personal')
                )}
              </Field>
            </FieldGrid>
            <p className="mt-6 max-w-3xl text-[13px] leading-6 text-slate-500">{c.identityNote}</p>
          </ViewSection>

          {/* Goals & preferences */}
          <ViewSection id="profile-preferences" title={c.goals} action={editLink('preferences')}>
            {profile.careerGoal ? (
              <p className="max-w-4xl text-[clamp(1rem,1.3vw,1.125rem)] leading-[1.7] text-ink">
                {profile.careerGoal}
              </p>
            ) : (
              <p className="text-[15px]">{addLink(c.addGoal, 'preferences')}</p>
            )}
            <FieldGrid className="mt-8">
              <Field label={t('profile.targetPosition')}>
                {profile.targetPosition || addLink(c.addTarget, 'preferences')}
              </Field>
              <Field label={t('profile.expectedSalary')}>
                {profile.expectedSalaryAmount
                  ? `${profile.expectedSalaryAmount.toLocaleString('vi-VN')} ${profile.salaryCurrency || 'VND'}`
                  : addLink(c.addSalary, 'preferences')}
              </Field>
              <Field label={c.level}>{profile.experienceLevel || addLink(c.addLevel, 'preferences')}</Field>
              <Field label={t('profile.employmentType')}>{employmentType || '—'}</Field>
              <Field label={t('profile.preferredLocation')}>
                {profile.preferredLocations && profile.preferredLocations.length > 0
                  ? profile.preferredLocations.join(' · ')
                  : profile.location || '—'}
              </Field>
              <Field label={c.availability}>{availability || '—'}</Field>
              <Field label={t('profile.careerField')}>{profile.careerField || '—'}</Field>
              <Field label={c.jobSuggestions}>
                {matchingReady ? c.matchingReadyText : (
                  <span className="text-slate-500">{c.matchingNeeds}</span>
                )}
              </Field>
            </FieldGrid>
          </ViewSection>

          {/* Skills */}
          <ViewSection id="profile-skills" title={c.skillsTitle} action={editLink('skills')}>
            <FieldGrid>
              <div className="space-y-6">
                {skillGroups.length > 0 ? (
                  skillGroups.map((group) => (
                    <div key={group.label}>
                      <p className="text-[13px] text-slate-500">{group.label}</p>
                      <ul className="mt-2 space-y-1.5">
                        {group.items.map((item) => (
                          <li key={item.name} className="text-[15px] leading-6 text-ink">
                            {item.name}
                            {item.source === 'assessment' && (
                              <span className="text-[13px] text-slate-500"> · {c.fromAssessment}</span>
                            )}
                          </li>
                        ))}
                      </ul>
                    </div>
                  ))
                ) : (
                  <div>
                    <p className="text-[13px] text-slate-500">{c.technical}</p>
                    <p className="mt-2 text-[15px]">{addLink(c.addSkills, 'skills')}</p>
                  </div>
                )}
              </div>
              <div>
                <p className="text-[13px] text-slate-500">{c.softSkills}</p>
                {profile.softSkills && profile.softSkills.length > 0 ? (
                  <ul className="mt-2 space-y-1.5">
                    {profile.softSkills.map((soft) => (
                      <li key={soft} className="text-[15px] leading-6 text-ink">{soft}</li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-2 text-[15px]">{addLink(c.addSoft, 'skills')}</p>
                )}
              </div>
            </FieldGrid>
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
                <ul className="space-y-6">
                  {sortedResumes.slice(0, 4).map((resume) => (
                    <li key={resume.id}>
                      <Link
                        to={`/candidate/resumes/${resume.id}`}
                        className="group flex items-start justify-between gap-6"
                      >
                        <span className="min-w-0">
                          <span
                            className={`block truncate text-[15px] leading-6 text-ink transition-colors group-hover:text-brand ${resume.isDefault ? 'font-medium' : ''}`}
                          >
                            {resume.name}
                          </span>
                          <span className="mt-0.5 block text-[13px] text-slate-500">
                            <span className={resume.isDefault ? 'text-brand' : ''}>
                              {resume.isDefault ? c.inUse : statusLabel(resume.status)}
                            </span>
                            {resume.updatedAt && ` · ${formatShortDate(resume.updatedAt)}`}
                          </span>
                        </span>
                        <span className="shrink-0 pt-1 tabular-nums">
                          {resume.atsScoreAvailable === false ? (
                            <span className="text-[13px] text-slate-500">{c.noScore}</span>
                          ) : (
                            <>
                              <span className={`text-[1.375rem] leading-none tracking-[-0.01em] ${resume.isDefault ? 'text-brand' : 'text-ink'}`}>
                                {resume.atsScore}
                              </span>
                              <span className="text-[13px] text-slate-500"> /100</span>
                            </>
                          )}
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
                <Link to="/candidate/resumes" className={`${sideLink} mt-7 inline-block`}>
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
            <div className="grid gap-6 sm:grid-cols-3 sm:gap-x-[clamp(1.5rem,3vw,3rem)]">
              {socialLinks.map((item) => (
                <Field key={item.label} label={item.label}>
                  {item.url ? (
                    <a
                      href={/^https?:\/\//i.test(item.url) ? item.url : `https://${item.url}`}
                      target="_blank"
                      rel="noreferrer"
                      className="break-all transition-colors hover:text-brand"
                    >
                      {item.url.replace(/^https?:\/\/(www\.)?/i, '').replace(/^linkedin\.com\//i, '').replace(/\/$/, '')}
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
          <div className="space-y-[clamp(3rem,6vw,4.5rem)] pt-[clamp(3rem,6vw,4.5rem)]">
            {/* 01 Personal info */}
            <section id="profile-edit-personal" className="scroll-mt-6">
              <SectionHead index="01" title={t('profile.tabPersonal')} note={c.personalNote} />
              {identityRows}
              <Row label={`${c.headline} *`} htmlFor="pf-headline">
                <Input
                  id="pf-headline"
                  required
                  value={formData.headline ?? profile.headline}
                  onChange={(e) => setFormData((prev) => ({ ...prev, headline: e.target.value }))}
                  placeholder={t('profile.headlinePlaceholder')}
                />
              </Row>
              <Row label={c.location} htmlFor="pf-location">
                <LocationAutocomplete
                  id="pf-location"
                  value={formData.location ?? profile.location ?? ''}
                  onChange={(location) => setFormData((prev) => ({ ...prev, location }))}
                  placeholder={c.locationPlaceholder}
                  className={inputClassName}
                />
              </Row>
              <Row label={c.bio} htmlFor="pf-bio">
                <textarea
                  id="pf-bio"
                  rows={4}
                  value={formData.bio ?? profile.bio ?? ''}
                  onChange={(e) => setFormData((prev) => ({ ...prev, bio: e.target.value }))}
                  placeholder={t('profile.bioPlaceholder')}
                  className={`${fieldControl} leading-6`}
                />
              </Row>
            </section>

            {/* 02 Goals & preferences */}
            <section id="profile-edit-preferences" className="scroll-mt-6">
              <SectionHead index="02" title={t('profile.tabPreferences')} note={c.preferencesEditNote} />
              <Row label={t('profile.careerGoal')} htmlFor="pf-goal">
                <textarea
                  id="pf-goal"
                  rows={3}
                  value={formData.careerGoal ?? profile.careerGoal ?? ''}
                  onChange={(e) => setFormData((prev) => ({ ...prev, careerGoal: e.target.value }))}
                  placeholder={t('profile.careerObjectivePlaceholder')}
                  className={`${fieldControl} leading-6`}
                />
              </Row>
              <Row label={`${t('profile.targetPosition')} *`} htmlFor="pf-target">
                <Input
                  id="pf-target"
                  required
                  value={formData.targetPosition ?? profile.targetPosition}
                  onChange={(e) =>
                    setFormData((prev) => ({ ...prev, targetPosition: e.target.value }))
                  }
                  placeholder={t('profile.targetRolePlaceholder')}
                />
              </Row>
              <Row label={`${c.level} *`} htmlFor="pf-level">
                <select
                  id="pf-level"
                  value={formData.experienceLevel ?? profile.experienceLevel}
                  onChange={(e) =>
                    setFormData((prev) => ({ ...prev, experienceLevel: e.target.value }))
                  }
                  className={fieldControl}
                >
                  <option value="Entry-level (0-1 năm)">Fresher / Entry-level (0 - 1 năm)</option>
                  <option value="Junior (1-2 năm)">Junior Level (1 - 2 năm)</option>
                  <option value="Mid-level (2-4 năm)">Middle Level (2 - 4 năm)</option>
                  <option value="Senior Level (4+ years)">Senior Level (4+ năm kinh nghiệm)</option>
                  <option value="Lead / Principal (6+ years)">Tech Lead / Principal (6+ năm)</option>
                  <option value="Engineering Manager">Engineering Manager / Director</option>
                </select>
              </Row>
              <Row label={t('profile.expectedSalary')} htmlFor="pf-expected-salary">
                <div className="grid gap-3 sm:grid-cols-2 sm:items-end">
                  <Input
                    id="pf-expected-salary"
                    type="number"
                    min={0}
                    step="any"
                    value={('expectedSalaryAmount' in formData
                      ? formData.expectedSalaryAmount
                      : profile.expectedSalaryAmount) ?? ''}
                    onChange={(e) => {
                      const amount = e.target.valueAsNumber;
                      setFormData((prev) => ({
                        ...prev,
                        expectedSalaryAmount: amount > 0 ? amount : undefined,
                      }));
                    }}
                  />
                  <label className="block">
                    <span className="mb-1 block text-xs text-slate-600">{t('profile.salaryUnit')}</span>
                    <select
                      value={formData.salaryCurrency ?? profile.salaryCurrency ?? 'VND'}
                      onChange={(e) =>
                        setFormData((prev) => ({
                          ...prev,
                          salaryCurrency: e.target.value,
                        }))
                      }
                      className={fieldControl}
                    >
                      <option value="VND">VNĐ (Việt Nam Đồng)</option>
                      <option value="USD">USD (Đô la Mỹ)</option>
                      <option value="EUR">EUR (Euro)</option>
                    </select>
                  </label>
                </div>
              </Row>
              <Row label={t('profile.employmentType')} htmlFor="pf-employment">
                <select
                  id="pf-employment"
                  value={formData.employmentType ?? profile.employmentType ?? 'Full-time / Hybrid / Remote'}
                  onChange={(e) =>
                    setFormData((prev) => ({ ...prev, employmentType: e.target.value }))
                  }
                  className={fieldControl}
                >
                  <option value="Full-time / Toàn thời gian">Full-time (Toàn thời gian)</option>
                  <option value="Full-time / Hybrid / Remote">Full-time / Hybrid / Remote (Linh hoạt)</option>
                  <option value="Remote Only / Làm việc từ xa">Remote Only (100% Từ xa)</option>
                  <option value="Part-time / Bán thời gian">Part-time (Bán thời gian)</option>
                  <option value="Contract / Freelance">Contract / Freelance (Hợp đồng dự án)</option>
                </select>
              </Row>
              <Row label={t('profile.preferredLocation')}>
                <div className="flex flex-wrap gap-2">
                  {PREFERRED_LOCATION_OPTIONS.map((loc) => {
                    const isSelected = currentLocations.includes(loc);
                    return (
                      <button
                        key={loc}
                        type="button"
                        aria-pressed={isSelected}
                        onClick={() => handleToggleLocation(loc)}
                        className={chip(isSelected)}
                      >
                        {isSelected ? '✓ ' : '+ '}
                        {loc}
                      </button>
                    );
                  })}
                  {currentLocations
                    .filter((loc) => !PREFERRED_LOCATION_OPTIONS.includes(loc))
                    .map((loc) => (
                      <button
                        key={loc}
                        type="button"
                        aria-pressed
                        onClick={() => handleToggleLocation(loc)}
                        className={chip(true)}
                      >
                        ✓ {loc}
                      </button>
                    ))}
                </div>
                <div className="mt-3 flex max-w-md gap-2">
                  <LocationAutocomplete
                    aria-label={c.customLocationPlaceholder}
                    value={newLocationInput}
                    onChange={setNewLocationInput}
                    onPick={handleAddCustomLocation}
                    onEnter={() => handleAddCustomLocation()}
                    placeholder={c.customLocationPlaceholder}
                    className={inputClassName}
                  />
                  <Button type="button" variant="secondary" onClick={() => handleAddCustomLocation()}>
                    {c.add}
                  </Button>
                </div>
              </Row>
              <Row label={t('profile.careerField')} htmlFor="pf-field">
                <Input
                  id="pf-field"
                  value={formData.careerField ?? profile.careerField ?? ''}
                  onChange={(e) => setFormData((prev) => ({ ...prev, careerField: e.target.value }))}
                  placeholder={c.careerFieldPlaceholder}
                />
              </Row>
              <Row label={c.availability} htmlFor="pf-availability">
                <select
                  id="pf-availability"
                  value={
                    formData.availability ??
                    profile.availability ??
                    'Sẵn sàng trong vòng 2 tuần (2-week notice period)'
                  }
                  onChange={(e) =>
                    setFormData((prev) => ({ ...prev, availability: e.target.value }))
                  }
                  className={fieldControl}
                >
                  <option value="Sẵn sàng nhận việc ngay lập tức (Immediately)">
                    Sẵn sàng ngay lập tức (Immediately)
                  </option>
                  <option value="Sẵn sàng trong vòng 2 tuần (2-week notice period)">
                    Sẵn sàng trong vòng 2 tuần (2-week notice period)
                  </option>
                  <option value="Sẵn sàng trong vòng 1 tháng (1-month notice period)">
                    Sẵn sàng trong vòng 1 tháng (1-month notice period)
                  </option>
                  <option value="Đang cân nhắc các cơ hội tốt (Open to offers)">
                    Đang mở rộng cân nhắc cơ hội (Open to offers)
                  </option>
                </select>
              </Row>
            </section>

            {/* 03 Skills */}
            <section id="profile-edit-skills" className="scroll-mt-6">
              <SectionHead index="03" title={t('profile.tabSkills')} note={c.skillsEditNote} />
              <Row label={t('profile.addSkillButton')} htmlFor="pf-new-skill">
                <div className="flex flex-col gap-2 sm:flex-row">
                  <Input
                    id="pf-new-skill"
                    value={newSkillName}
                    onChange={(e) => setNewSkillName(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleAddSkill();
                      }
                    }}
                    placeholder={t('profile.addSkillPlaceholder')}
                  />
                  <select
                    value={newSkillLevel}
                    onChange={(e) => setNewSkillLevel(e.target.value as typeof newSkillLevel)}
                    className={`${fieldControl} sm:w-44`}
                    aria-label={t('profile.skillLevelLabel')}
                    aria-describedby="pf-skill-level-note"
                  >
                    {SKILL_LEVELS.slice(1).map(({ label }) =>
                      <option key={label} value={label}>{formatLevelName(label)}</option>)}
                  </select>
                  <Button type="button" variant="primary" onClick={() => handleAddSkill()}>
                    <Plus size={16} />
                    {c.add}
                  </Button>
                </div>
                <div id="pf-skill-level-note" aria-live="polite"
                  className="mt-3 rounded-md border border-border bg-surface px-3 py-2.5 text-sm">
                  <p className="font-medium text-ink">{formatLevelName(newSkillLevel)}</p>
                  <p className="mt-1 text-slate-600">{language === 'vi' ? newSkillRubric.desc : newSkillRubric.descEn}</p>
                  <p className="mt-1 text-xs text-slate-600">
                    <span className="font-medium">{language === 'vi' ? 'Ví dụ minh chứng' : 'Example evidence'}</span>
                    {' · '}{language === 'vi' ? newSkillRubric.evidence : newSkillRubric.evidenceEn}
                  </p>
                </div>
                <p className="mt-3 text-xs text-slate-600">{t('profile.suggestedSkills')}</p>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {POPULAR_TECH_SKILLS.map((item) => {
                    const alreadyHas = currentSkills.includes(item);
                    return (
                      <button
                        key={item}
                        type="button"
                        disabled={alreadyHas}
                        onClick={() => handleAddSkill(item, newSkillLevel)}
                        className={suggestion(alreadyHas)}
                      >
                        + {item}
                      </button>
                    );
                  })}
                </div>
              </Row>

              <div className="border-b border-border py-4">
                <p className="text-[13px] text-slate-600">
                  {c.currentSkills} ({currentSkills.length})
                </p>
                <ul className="mt-1 grid sm:grid-cols-2 sm:gap-x-[clamp(2rem,4vw,3.5rem)]">
                  {currentSkills.map((skillName) => {
                    const detailed = currentDetailed.find((s) => s.name === skillName);
                    return (
                      <li
                        key={skillName}
                        className="flex items-center justify-between gap-4 border-b border-border py-2.5 last:border-b-0 sm:[&:nth-last-child(2):nth-child(odd)]:border-b-0"
                      >
                        <span className="min-w-0 text-[15px] text-ink">{skillName}</span>
                        <span className="flex shrink-0 items-center gap-3">
                          <span className={`text-[13px] ${getLevelTextClass(detailed?.level)}`}>
                            {formatLevelName(detailed?.level)}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleRemoveSkill(skillName)}
                            className="p-1 text-slate-400 transition-colors hover:text-danger cursor-pointer"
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
              </div>

              <Row label={c.softSkills} htmlFor="pf-new-soft">
                <div className="flex max-w-xl gap-2">
                  <Input
                    id="pf-new-soft"
                    value={newSoftSkill}
                    onChange={(e) => setNewSoftSkill(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleAddSoftSkill();
                      }
                    }}
                    placeholder={t('profile.addSoftSkillPlaceholder')}
                  />
                  <Button type="button" variant="secondary" onClick={() => handleAddSoftSkill()}>
                    <Plus size={15} />
                    {c.add}
                  </Button>
                </div>
                <p className="mt-3 text-xs text-slate-600">{t('profile.suggestedSoftSkills')}</p>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {POPULAR_SOFT_SKILLS.map((item) => {
                    const alreadyHas = currentSoft.includes(item);
                    return (
                      <button
                        key={item}
                        type="button"
                        disabled={alreadyHas}
                        onClick={() => handleAddSoftSkill(item)}
                        className={suggestion(alreadyHas)}
                      >
                        + {item}
                      </button>
                    );
                  })}
                </div>
                {currentSoft.length > 0 && (
                  <ul className="mt-4 border-t border-border">
                    {currentSoft.map((soft) => (
                      <li
                        key={soft}
                        className="flex items-center justify-between gap-4 border-b border-border py-2.5 last:border-b-0"
                      >
                        <span className="min-w-0">{soft}</span>
                        <button
                          type="button"
                          onClick={() => handleRemoveSoftSkill(soft)}
                          className="p-1 text-slate-400 transition-colors hover:text-danger cursor-pointer"
                          aria-label={`${c.removeSkill}: ${soft}`}
                        >
                          <X size={14} />
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </Row>
            </section>

            {/* 04 Links */}
            <section id="profile-edit-links" className="scroll-mt-6">
              <SectionHead index="04" title={t('profile.socialLinks')} />
              <Row label="LinkedIn" htmlFor="pf-linkedin">
                <Input
                  id="pf-linkedin"
                  value={formData.linkedin ?? profile.linkedin ?? ''}
                  onChange={(e) => setFormData((prev) => ({ ...prev, linkedin: e.target.value }))}
                  placeholder="https://linkedin.com/in/username"
                />
              </Row>
              <Row label="GitHub" htmlFor="pf-github">
                <Input
                  id="pf-github"
                  value={formData.github ?? profile.github ?? ''}
                  onChange={(e) => setFormData((prev) => ({ ...prev, github: e.target.value }))}
                  placeholder="https://github.com/username"
                />
              </Row>
              <Row label="Portfolio" htmlFor="pf-website">
                <Input
                  id="pf-website"
                  value={formData.website ?? profile.website ?? ''}
                  onChange={(e) => setFormData((prev) => ({ ...prev, website: e.target.value }))}
                  placeholder="https://yourportfolio.dev"
                />
              </Row>
            </section>
          </div>

          {/* Sticky save bar */}
          <div className="sticky bottom-0 z-20 mt-10 flex flex-col gap-3 border-t border-ink bg-canvas/95 py-4 backdrop-blur-sm sm:flex-row sm:items-center sm:justify-between sm:gap-6">
            <span className="text-[13px] text-slate-600">{t('profile.profileCompletionNotice')}</span>
            <div className="flex shrink-0 items-center gap-3">
              <Button type="button" variant="secondary" onClick={cancelEditing}>
                {t('profile.cancel')}
              </Button>
              <Button type="submit" variant="primary" disabled={updateMutation.isPending}>
                <Save size={16} />
                {updateMutation.isPending ? t('profile.saving') : t('profile.saveChanges')}
              </Button>
            </div>
          </div>
        </form>
      )}
    </div>
  );
}
