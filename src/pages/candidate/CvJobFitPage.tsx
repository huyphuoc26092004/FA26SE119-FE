import { resumeTargetJob } from '../../utils/resumeTargetJob';
import { AI_QUEUE_MUTATION, useCandidateAi } from '../../layouts/CandidateAiTasks';
import { useState, useMemo, useEffect } from 'react';
import axios from 'axios';
import { useSearchParams, Link} from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { ArrowLeftRight, ArrowRight, ArrowUpRight, Bookmark, Check, ChevronDown, Loader2, X } from 'lucide-react';
import { getResumes, getJobs, getJobById, getCvJobFitAnalysis, getPastedJdCvFit } from '../../services/candidateService';
import {
  JOB_ACTIVITY_QUERY_KEY,
  formatActivityDate,
  getJobActivity,
  markJobApplied,
  openApplySource,
  refreshJobActivity,
  toggleSavedJob,
} from '../../services/jobActivityService';
import type { CvJobFitResult } from '../../types/domain';
import { ErrorState, Loading } from '../../components/ui';
import { authErrorMessage } from '../../services/authService';
import { useTranslation } from '../../i18n';
import { AiRecommendationFeedbackWidget } from '../../components/feedback/AiRecommendationFeedbackWidget';
import { skillAssessmentHref } from '../../services/skillPathService';
import { JobPicker, jobPickerCopy, lineField } from './cv-job-fit/JobPicker';
import { JobDescription } from '../../components/jobs/JobContent';
import { selectableJobs } from './cv-job-fit/jobSelection';
import { SkillCoverage } from '../../components/jobs/SkillCoverage';
import { ExperienceFit } from '../../components/jobs/ExperienceFit';
import { sameSkill } from '../../utils/skillTools';
import { ScoreBreakdownDialog } from '../../components/jobs/ScoreBreakdownDialog';
import { formatGain, skillGainPoints } from '../../utils/atsGain';

const copy = {
  vi: {
    crumbResumes: 'CV của tôi',
    crumbPage: 'Độ phù hợp CV',
    fitHead: (score: number) => `CV phù hợp ${score}% với công việc.`,
    introResult: (cv: string, job: string) =>
      `Kết quả ATS cho ${/^cv\b/i.test(cv) ? '' : 'CV '}${cv} và tin tuyển dụng ${job}.`,
    scoreTitle: 'Điểm phù hợp ATS',
    grade: (g: string) => `Hạng ${g}`,
    missingPoints: (n: number) => `Còn thiếu ${n} điểm`,
    reachedTarget: 'Đã đạt mức nên có',
    analysisSources: 'Nguồn phân tích ATS',
    sourceCv: 'CV được phân tích',
    sourceJob: 'Mô tả công việc (JD)',
    analysisNote: 'Kết quả ATS đối chiếu yêu cầu trong mô tả công việc với minh chứng trong CV đã chọn.',
    missingKeywords: 'Yêu cầu chưa tìm thấy minh chứng trong CV',
    scoreVerdict: 'Nhận xét tổng quan',
    gapsNoteA: 'Sửa CV với những gì bạn đã có. Kỹ năng chưa có thì đánh giá và học ở trang',
    noGaps: 'Không có mục nào cần sửa gấp.',
    skillGapRequired: 'JD yêu cầu bắt buộc, CV chưa nhắc đến',
    skillGapPreferred: 'JD ưu tiên, CV chưa nhắc đến',
    skillFix: 'nếu đã dùng, ghi vào kinh nghiệm hoặc dự án. Nếu chưa, học theo lộ trình.',
    noData:
      'Chưa đủ dữ liệu để so khớp: Bạn cần có ít nhất một bản CV và danh sách việc làm để thực hiện phân tích độ phù hợp.',
    fitLine: (score: number) => `Phù hợp ${score}%.`,
    verdictLine: (score: number): string =>
      score >= 85
        ? 'Sẵn sàng để ứng tuyển.'
        : score >= 70
          ? 'Cần bổ sung vài kỹ năng.'
          : 'Còn khá nhiều khoảng trống.',
    idleTitle: 'So khớp CV',
    idleLine: 'với công việc bạn nhắm tới.',
    loadingTitle: 'Đang so khớp',
    loadingLine: 'CV với công việc.',
    intro: 'Chọn CV và tin tuyển dụng, rồi bấm Bắt đầu so khớp để xem điểm phù hợp, điểm cần cải thiện và gợi ý sửa CV.',
    startMatch: 'Bắt đầu so khớp',
    rematch: 'So khớp lại',
    matching: 'Đang so khớp',
    runNote: 'Chỉ chạy khi bạn bấm. Kết quả dựa trên yêu cầu JD và thông tin thực tế trong CV.',
    lastRun: (d: string) => `Kết quả lúc ${d}. Bấm So khớp lại nếu bạn vừa sửa CV.`,
    idleBody: 'Chưa so khớp cặp CV và công việc này.',
    idleSteps: ['Điểm phù hợp ATS', 'Điểm mạnh và điểm cần cải thiện', 'Kỹ năng JD có và chưa có trong CV', 'Gợi ý viết lại CV'],
    workingBody: 'Đang đọc CV và JD để chấm điểm. Việc này có thể mất một lúc.',
    fitError: 'Không so khớp được CV với việc làm này.',
    staleSelection: 'CV hoặc tin tuyển dụng đã thay đổi hoặc không còn khả dụng. Danh sách đang được cập nhật; hãy chọn lại CV và công việc rồi bấm so khớp.',
    unavailableSelection: 'CV hoặc tin tuyển dụng trong đường dẫn không còn khả dụng; hãy chọn lại CV và công việc để so khớp.',
    noCv: 'Bạn chưa có CV nào để so khớp.',
    uploadCv: 'Tải CV lên',
    noCvSkill: 'Chưa có CV? Vẫn có thể đánh giá kỹ năng theo JD',
    noJobsYet: 'Chưa có tin tuyển dụng nào để so khớp.',
    nextTitle: 'Bước tiếp theo',
    nextBody: 'Làm bài đánh giá theo JD để biết kỹ năng nào còn yếu, rồi nhận lộ trình học cho phần đó.',
    nextLink: 'Đánh giá kỹ năng',
    cvLabel: 'Bản CV dùng để so sánh',
    cvHint: 'Chọn bản CV bạn định nộp cho vị trí này.',
    jobLabel: 'Vị trí bạn muốn ứng tuyển',
    jobHint: 'Chọn tin tuyển dụng để hệ thống đối chiếu với CV.',
    ats: (n: number) => `ATS ${n}/100`,
    updated: (d: string) => `Cập nhật ${d}`,
    statusApplied: (d: string) => (d ? `Bạn đã ứng tuyển ${d}.` : 'Bạn đã ứng tuyển việc này.'),
    statusSaved: (d: string) => (d ? `Bạn đã lưu ${d}.` : 'Bạn đã lưu việc này.'),
    save: 'Lưu việc này',
    savedToast: 'Đã lưu. Việc này sẽ nằm ở nhóm Đã lưu và được Trợ lý dùng để tư vấn.',
    unsavedToast: 'Đã bỏ lưu việc này.',
    viewCv: 'Xem CV',
    viewJob: 'Chi tiết công việc',
    readJd: 'Đọc mô tả đầy đủ',
    hideJd: 'Thu gọn mô tả',
    moreJd: 'Xem thêm',
    lessJd: 'Thu gọn',
    jdTitle: 'Mô tả công việc',
    company: 'Công ty',
    department: 'Bộ phận',
    location: 'Địa điểm',
    salary: 'Mức lương',
    jobType: 'Hình thức',
    level: 'Cấp bậc',
    posted: 'Đăng tuyển',
    deadline: 'Hạn nộp',
    source: 'Nguồn',
    skills: 'Kỹ năng yêu cầu',
    responsibilities: 'Bạn sẽ làm gì',
    requirements: 'Yêu cầu',
    benefits: 'Quyền lợi',
    appliedBtn: 'Đã ứng tuyển',
    applyAt: (src: string) => `Ứng tuyển tại ${src}`,
    sourceFallback: 'nguồn gốc',
    scoreLabel: (grade: string) => `Điểm phù hợp · Hạng ${grade}`,
    updatedAt: (d: string) => `Cập nhật ${d}`,
    strengths: 'Điểm mạnh của CV',
    gaps: 'Cần sửa trong CV',
    gapsNote: 'Sửa CV với những gì bạn đã có. Kỹ năng chưa có thì đánh giá và học ở trang Đánh giá kỹ năng.',
    learnSkill: 'Học kỹ năng này',
    fixCv: 'Sửa CV',
    target: (n: number) => `Nên đạt từ ${n}`,
    impact: { critical: 'Cần bổ sung ngay', moderate: 'Khuyên dùng', minor: 'Tối ưu thêm' },
    fix: 'Cách khắc phục:',
    skillsTitle: 'Kỹ năng theo yêu cầu',
    skillsNote: (req: number, pref: number) =>
      req + pref === 0
        ? 'CV đã thể hiện đủ các kỹ năng trong tin tuyển dụng.'
        : `Thiếu ${req} kỹ năng bắt buộc và ${pref} kỹ năng ưu tiên trong CV hiện tại.`,
    showSkills: (n: number) => `Xem chi tiết ${n} kỹ năng`,
    hideSkills: 'Thu gọn',
    colSkill: 'Kỹ năng',
    colPriority: 'Mức ưu tiên',
    colStatus: 'Trong CV',
    colDetail: 'Chi tiết',
    required: 'Bắt buộc',
    preferred: 'Ưu tiên thêm',
    matched: 'Đã có',
    partial: 'Một phần',
    missing: 'Chưa có',
    tailorTitle: 'Gợi ý viết lại CV',
    editCv: 'Chỉnh sửa CV ngay',
    insertAt: (s: string) => `Vị trí chèn: ${s}`,
    copy: 'Sao chép',
    copied: 'Đã sao chép',
    copiedToast: 'Đã sao chép đoạn văn bản STAR vào bộ nhớ tạm!',
    ctaQuestion: 'Muốn hiểu rõ hơn mức độ phù hợp với công việc này?',
    askAssistant: 'Tư vấn với Trợ lý AI',
    writeLetter: 'Soạn thư ứng tuyển',
    feedbackQ: 'Phân tích này có hữu ích không?',
    useful: 'Hữu ích',
    notAccurate: 'Chưa chuẩn',
    modalRole: 'Vị trí ứng tuyển',
    modalFit: 'Độ phù hợp',
    modalTip: (cv: string, score: number) =>
      `Bản CV “${cv}” đạt độ phù hợp ${score}%. Hãy chuẩn bị sẵn tệp PDF của CV này để nộp trực tiếp trên website của doanh nghiệp.`,
    redirecting: 'Đang chuyển hướng…',
    close: 'Đóng',
    resultsTitle: 'Kết quả so khớp',
    statusIdle: 'Chưa so khớp cặp CV và công việc này',
    statusRunning: 'Đang so khớp, có thể mất một lúc',
    statusDone: (d: string) => `Đã so khớp lúc ${d}`,
    statusFailed: 'So khớp chưa thành công',
    previewSteps: [
      { title: 'Điểm phù hợp ATS', body: 'Điểm 0–100 và mức khớp từ khoá giữa CV với JD.' },
      { title: 'Điểm mạnh và điểm cần cải thiện', body: 'Đối chiếu yêu cầu JD với kinh nghiệm thật trong CV.' },
      { title: 'Kỹ năng JD có và chưa có', body: 'Kỹ năng còn thiếu có thể đưa thẳng vào lộ trình học.' },
      { title: 'Gợi ý viết lại CV', body: 'Từng câu gợi ý cụ thể, bạn chọn áp dụng hoặc bỏ qua.' },
    ],
    sumScore: (grade: string) => `Hạng ${grade}`,
    sumStrengths: (s: number, g: number) => `${s} điểm mạnh · ${g} mục cần sửa`,
    sumSkills: (have: number, total: number) => `${have}/${total} kỹ năng`,
    sumSkillsNote: 'JD nêu, CV đã thể hiện.',
    sumTips: (n: number) => (n ? `${n} gợi ý` : 'Chưa có gợi ý'),
    sumTipsNote: 'Câu viết lại và vị trí chèn trong CV.',
    jumpTo: 'Xem phần này',
    noTips: 'Chưa có gợi ý viết lại nào cho cặp CV và công việc này.',
    history: 'Lịch sử so khớp',
    historyHide: 'Ẩn lịch sử',
    historyNote: 'Các lần so khớp gần đây trên trình duyệt này. Chọn một dòng để mở lại kết quả.',
    historyEmpty: 'Chưa có lần so khớp nào. Kết quả sẽ hiện ở đây sau lần bấm Bắt đầu so khớp đầu tiên.',
    historyCurrent: 'Đang xem',
    pairMark: 'So sánh CV với công việc',
  },
  en: {
    crumbResumes: 'My CVs',
    crumbPage: 'CV fit',
    fitHead: (score: number) => `Your CV is a ${score}% fit.`,
    introResult: (cv: string, job: string) =>
      `ATS results for ${/^cv\b/i.test(cv) ? '' : 'CV '}${cv} and the ${job} posting.`,
    scoreTitle: 'ATS fit score',
    grade: (g: string) => `Grade ${g}`,
    missingPoints: (n: number) => `${n} points short`,
    reachedTarget: 'Target reached',
    analysisSources: 'ATS analysis sources',
    sourceCv: 'CV analyzed',
    sourceJob: 'Job description',
    analysisNote: 'The ATS analysis compares the job description requirements with evidence in the selected CV.',
    missingKeywords: 'Requirements without evidence in the CV',
    scoreVerdict: 'Overall assessment',
    gapsNoteA: 'Fix your CV with what you already have. Assess and learn missing skills on',
    noGaps: 'Nothing urgent to fix.',
    skillGapRequired: 'Required by the JD, not in your CV',
    skillGapPreferred: 'Preferred by the JD, not in your CV',
    skillFix: 'if you have used it, add it to experience or projects. If not, follow the learning path.',
    noData: 'Not enough data to compare: you need at least one CV and a list of jobs to run a fit analysis.',
    fitLine: (score: number) => `${score}% fit.`,
    verdictLine: (score: number): string =>
      score >= 85 ? 'Ready to apply.' : score >= 70 ? 'A few skills to add.' : 'Several gaps to close.',
    idleTitle: 'Match your CV',
    idleLine: 'to the job you want.',
    loadingTitle: 'Matching your',
    loadingLine: 'CV to the job.',
    intro: 'Pick a CV and a job posting, then press Start matching to see the fit score, what to improve and CV rewrite tips.',
    startMatch: 'Start matching',
    rematch: 'Match again',
    matching: 'Matching',
    runNote: 'Runs only when you press it. Results compare JD requirements with information in your CV.',
    lastRun: (d: string) => `Result from ${d}. Match again if you just edited the CV.`,
    idleBody: 'This CV and job have not been matched yet.',
    idleSteps: ['ATS fit score', 'Strengths and what to improve', 'JD skills found and missing in the CV', 'CV rewrite tips'],
    workingBody: 'Reading the CV and JD to score them. This can take a while.',
    fitError: 'Could not match this CV with the job.',
    staleSelection: 'The CV or job has changed or is no longer available. The lists are being refreshed; select an available CV and job before matching again.',
    unavailableSelection: 'The CV or job in this link is unavailable. Select an available CV and job before matching.',
    noCv: 'You have no CV to match yet.',
    uploadCv: 'Upload a CV',
    noCvSkill: 'No CV? You can still assess your skills from the JD',
    noJobsYet: 'There are no job postings to match yet.',
    nextTitle: 'Next step',
    nextBody: 'Take a JD-based assessment to find weak skills, then get a learning path for them.',
    nextLink: 'Skill assessment',
    cvLabel: 'CV to compare',
    cvHint: 'Pick the CV you plan to send for this role.',
    jobLabel: 'Role you want to apply for',
    jobHint: 'Pick a job posting to check your CV against.',
    ats: (n: number) => `ATS ${n}/100`,
    updated: (d: string) => `Updated ${d}`,
    statusApplied: (d: string) => (d ? `You applied ${d}.` : 'You applied for this job.'),
    statusSaved: (d: string) => (d ? `You saved this ${d}.` : 'You saved this job.'),
    save: 'Save this job',
    savedToast: 'Saved. It now sits in your Saved group and the assistant will use it.',
    unsavedToast: 'Removed from saved jobs.',
    viewCv: 'View CV',
    viewJob: 'Job details',
    readJd: 'Read full description',
    hideJd: 'Hide description',
    moreJd: 'Show more',
    lessJd: 'Show less',
    jdTitle: 'Job description',
    company: 'Company',
    department: 'Department',
    location: 'Location',
    salary: 'Salary',
    jobType: 'Type',
    level: 'Level',
    posted: 'Posted',
    deadline: 'Deadline',
    source: 'Source',
    skills: 'Required skills',
    responsibilities: 'What you will do',
    requirements: 'Requirements',
    benefits: 'Benefits',
    appliedBtn: 'Applied',
    applyAt: (src: string) => `Apply on ${src}`,
    sourceFallback: 'source',
    scoreLabel: (grade: string) => `Fit score · Grade ${grade}`,
    updatedAt: (d: string) => `Updated ${d}`,
    strengths: 'CV strengths',
    gaps: 'What to fix in your CV',
    gapsNote: 'Fix your CV with what you already have. Assess and learn missing skills on the Skill assessment page.',
    learnSkill: 'Learn this skill',
    fixCv: 'Edit CV',
    target: (n: number) => `Aim for ${n}+`,
    impact: { critical: 'Add now', moderate: 'Recommended', minor: 'Nice to have' },
    fix: 'How to fix:',
    skillsTitle: 'Skills by requirement',
    skillsNote: (req: number, pref: number) =>
      req + pref === 0
        ? 'Your CV covers every skill in the posting.'
        : `${req} required and ${pref} preferred skills are missing from this CV.`,
    showSkills: (n: number) => `Show all ${n} skills`,
    hideSkills: 'Collapse',
    colSkill: 'Skill',
    colPriority: 'Priority',
    colStatus: 'In CV',
    colDetail: 'Detail',
    required: 'Required',
    preferred: 'Preferred',
    matched: 'Found',
    partial: 'Partial',
    missing: 'Missing',
    tailorTitle: 'CV rewrite tips',
    editCv: 'Edit CV now',
    insertAt: (s: string) => `Insert in: ${s}`,
    copy: 'Copy',
    copied: 'Copied',
    copiedToast: 'STAR bullet copied to clipboard!',
    ctaQuestion: 'Want to understand this match in more depth?',
    askAssistant: 'Ask the assistant',
    writeLetter: 'Write cover letter',
    feedbackQ: 'Was this analysis helpful?',
    useful: 'Helpful',
    notAccurate: 'Not accurate',
    modalRole: 'Applying for',
    modalFit: 'Fit',
    modalTip: (cv: string, score: number) =>
      `Your CV “${cv}” scores ${score}% for this role. Keep a PDF of it ready to upload on the employer's website.`,
    redirecting: 'Redirecting…',
    close: 'Close',
    resultsTitle: 'Match results',
    statusIdle: 'This CV and job have not been matched yet',
    statusRunning: 'Matching, this can take a while',
    statusDone: (d: string) => `Matched at ${d}`,
    statusFailed: 'Matching did not finish',
    previewSteps: [
      { title: 'ATS fit score', body: 'A 0–100 score and keyword match between your CV and the JD.' },
      { title: 'Strengths and what to improve', body: 'JD requirements checked against real experience in your CV.' },
      { title: 'JD skills found and missing', body: 'Missing skills can go straight into a learning path.' },
      { title: 'CV rewrite tips', body: 'Concrete sentences you can apply or skip.' },
    ],
    sumScore: (grade: string) => `Grade ${grade}`,
    sumStrengths: (s: number, g: number) => `${s} strengths · ${g} to fix`,
    sumSkills: (have: number, total: number) => `${have}/${total} skills`,
    sumSkillsNote: 'Listed in the JD and shown in your CV.',
    sumTips: (n: number) => (n ? `${n} tips` : 'No tips yet'),
    sumTipsNote: 'Rewritten lines and where to put them.',
    jumpTo: 'Go to section',
    noTips: 'No rewrite tips for this CV and job.',
    history: 'Match history',
    historyHide: 'Hide history',
    historyNote: 'Recent matches in this browser. Pick a row to reopen its result.',
    historyEmpty: 'No matches yet. Results appear here after you press Start matching.',
    historyCurrent: 'Viewing',
    pairMark: 'Compare CV with job',
  },
};


const textLink =
  'inline-flex items-center gap-1 border-b border-current pb-px text-sm transition-colors duration-150 hover:text-brand cursor-pointer';

const primaryButton =
  'inline-flex min-h-11 items-center justify-center gap-3 rounded-full bg-ink px-6 py-2.5 text-sm font-medium text-white transition-colors duration-150 hover:bg-brand-800 disabled:pointer-events-none disabled:opacity-50 cursor-pointer';

// Kết quả so khớp được lưu lại theo cặp CV + job, để mở lại trang không phải chạy AI lần nữa.
const FIT_STORE_KEY = 'careerpilot-cv-fit-ats-v4';
const FIT_STORE_LIMIT = 30;

interface StoredFit {
  fit: CvJobFitResult;
  savedAt: string;
}

const fitKey = (cvId: string, jobId: string) => `${cvId}:${jobId}`;

function readStoredFits(): Record<string, StoredFit> {
  try {
    const parsed = JSON.parse(localStorage.getItem(FIT_STORE_KEY) || '{}');
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function writeStoredFits(all: Record<string, StoredFit>) {
  const latest = Object.entries(all)
    .sort((a, b) => b[1].savedAt.localeCompare(a[1].savedAt))
    .slice(0, FIT_STORE_LIMIT);
  try {
    localStorage.setItem(FIT_STORE_KEY, JSON.stringify(Object.fromEntries(latest)));
  } catch {
    // Bộ nhớ trình duyệt đầy: vẫn hiện kết quả trong phiên này.
  }
}

const sectionGap = 'mt-[clamp(2.5rem,5vw,3.5rem)]';
const scoreText = (n: number) => (n < 50 ? 'text-danger' : n < 75 ? 'text-warning' : 'text-brand');
const scoreBar = (n: number) => (n < 50 ? 'bg-danger' : n < 75 ? 'bg-warning' : 'bg-brand');

function formatStamp(iso: string, vi: boolean) {
  const d = new Date(iso);
  return Number.isNaN(d.getTime())
    ? ''
    : d.toLocaleString(vi ? 'vi-VN' : 'en-GB', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit', year: 'numeric' });
}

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
  action?: React.ReactNode;
}) {
  return (
    <div className="border-b border-ink pb-3">
      <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-2">
        <h2 className="flex items-baseline gap-3 text-[clamp(1.25rem,2vw,1.625rem)] font-normal tracking-[-0.01em] text-ink">
          <span className="text-xs tabular-nums text-slate-500">{index}</span>
          {title}
        </h2>
        {action}
      </div>
      {note && <p className="mt-2 max-w-2xl text-[13px] leading-6 text-slate-600">{note}</p>}
    </div>
  );
}

export default function CvJobFitPage() {
  const { busy: aiBusy } = useCandidateAi();
  const { t, isVietnamese } = useTranslation();
  const c = isVietnamese ? copy.vi : copy.en;
  const pickerCopy = isVietnamese ? jobPickerCopy.vi : jobPickerCopy.en;
  const [searchParams, setSearchParams] = useSearchParams();
  const queryClient = useQueryClient();

  const queryCvId = searchParams.get('cvId') || searchParams.get('resumeId');
  const queryJobId = searchParams.get('jobId');

  const { data: resumes, isPending: isResumesPending, error: resumesError } = useQuery({ queryKey: ['resumes'], queryFn: getResumes });
  const { data: catalogJobs, isPending: isJobsPending, error: jobsError } = useQuery({ queryKey: ['jobs'], queryFn: () => getJobs() });
  const { data: activity, isFetched: isActivityFetched } = useQuery({
    queryKey: JOB_ACTIVITY_QUERY_KEY,
    queryFn: getJobActivity,
  });
  const needsExplicitJob = !!queryJobId && !!catalogJobs && !catalogJobs.some((job) => job.id === queryJobId);
  const explicitJob = useQuery({
    queryKey: ['fit-job', queryJobId],
    queryFn: () => getJobById(queryJobId!),
    enabled: needsExplicitJob,
    retry: false,
  });
  const jobs = useMemo(() => selectableJobs(catalogJobs ?? [], activity,
    needsExplicitJob && !explicitJob.error && explicitJob.data?.id === queryJobId ? explicitJob.data : undefined)
    .filter((job) => job.id !== queryJobId || !needsExplicitJob
      || (!explicitJob.error && explicitJob.data?.id === queryJobId)),
  [catalogJobs, activity, needsExplicitJob, explicitJob.data, explicitJob.error, queryJobId]);

  const [requestedCvId, setSelectedCvId] = useState<string>('');
  const [requestedJobId, setSelectedJobId] = useState<string>('');
  // A remembered selection is usable only while it exists in the current account/catalog response.
  const selectedCvId = resumes?.some((resume) => resume.id === requestedCvId) ? requestedCvId : '';
  const selectedJobId = jobs?.some((job) => job.id === requestedJobId) ? requestedJobId : '';
  const [selectionError, setSelectionError] = useState('');
  const [pastedMode, setPastedMode] = useState(false);
  const [pastedJd, setPastedJd] = useState('');
  const jdText = pastedJd.trim();
  const canMatchPasted = jdText.length >= 30 && jdText.length <= 20_000;
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [redirectModalOpen, setRedirectModalOpen] = useState(false);
  const [copiedIndex, setCopiedIndex] = useState<number | null>(null);
  const [jdOpen, setJdOpen] = useState(false);
  const [breakdownOpen, setBreakdownOpen] = useState(false);
  const [skillsOpen, setSkillsOpen] = useState(false);
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [storedFits, setStoredFits] = useState<Record<string, StoredFit>>(readStoredFits);

  useEffect(() => {
    if (resumes) {
      if (queryCvId) {
        setSelectedCvId(resumes.some((r) => r.id === queryCvId) ? queryCvId : '');
      } else if (!selectedCvId) {
        setSelectedCvId(resumes.find((resume) => resume.isDefault)?.id ?? resumes[0]?.id ?? '');
      }
    }
  }, [resumes, queryCvId, selectedCvId]);

  // A CV generated for a job opens on that job when the URL names none.
  const rememberedJobId = !queryJobId ? resumeTargetJob(queryCvId || selectedCvId) : undefined;
  useEffect(() => {
    if (!rememberedJobId) return;
    const newParams = new URLSearchParams(searchParams);
    newParams.set('jobId', rememberedJobId);
    setSearchParams(newParams, { replace: true });
  }, [rememberedJobId, searchParams, setSearchParams]);

  // Default target: the URL job, else the latest applied job, else the latest saved one.
  // Chọn job chỉ đổi lựa chọn; không gọi AI cho tới khi bấm "Bắt đầu so khớp".
  useEffect(() => {
    if (jobs) {
      if (queryJobId) {
        setSelectedJobId(jobs.some((j) => j.id === queryJobId) ? queryJobId : '');
      } else if (!selectedJobId && isActivityFetched) {
        const eligibleIds = new Set(jobs.map((job) => job.id));
        const preferred = [...(activity?.applied ?? []), ...(activity?.saved ?? [])]
          .find((tracked) => eligibleIds.has(tracked.job.id));
        setSelectedJobId(preferred?.job.id ?? jobs[0]?.id ?? '');
      }
    }
  }, [jobs, queryJobId, isActivityFetched, activity, selectedJobId]);

  const isApplied = !!activity?.appliedIds.includes(selectedJobId);
  const isSaved = !!activity?.savedIds.includes(selectedJobId);
  const tracked = [...(activity?.applied ?? []), ...(activity?.saved ?? [])];
  const currentTracked = tracked.find((t) => t.job.id === selectedJobId);

  // Chấm ATS theo CV và JD khi người dùng bấm nút.
  const matchMutation = useMutation({
    mutationKey: AI_QUEUE_MUTATION,
    mutationFn: async ({ cvId, jobId, pasted }: { cvId: string; jobId: string; pasted?: string }): Promise<StoredFit> => {
      const fit = pasted ? await getPastedJdCvFit(cvId, pasted) : await getCvJobFitAnalysis(cvId, jobId);
      return {
        fit,
        savedAt: new Date().toISOString(),
      };
    },
    onSuccess: (result, { cvId, jobId, pasted }) => {
      setSelectionError('');
      if (pasted) return;
      setStoredFits((prev) => {
        const next = { ...prev, [fitKey(cvId, jobId)]: result };
        writeStoredFits(next);
        return next;
      });
    },
    onError: (error) => {
      if (axios.isAxiosError(error) && error.response?.status === 404) {
        setSelectionError(c.staleSelection);
        void queryClient.invalidateQueries({ queryKey: ['resumes'] });
        void queryClient.invalidateQueries({ queryKey: ['jobs'] });
        void queryClient.invalidateQueries({ queryKey: JOB_ACTIVITY_QUERY_KEY });
        void queryClient.invalidateQueries({ queryKey: ['fit-job'] });
      }
    },
  });

  const pairKey = fitKey(selectedCvId, selectedJobId);
  const attempt = matchMutation.variables;
  const sameAttempt = attempt?.cvId === selectedCvId && (pastedMode
    ? attempt.pasted === jdText
    : !attempt.pasted && attempt.jobId === selectedJobId);
  const runningThisPair = matchMutation.isPending && sameAttempt;
  const failedThisPair = matchMutation.isError && sameAttempt;
  const stored = pastedMode ? (sameAttempt ? matchMutation.data : undefined) : storedFits[pairKey];
  const fitResult = stored?.fit;

  const startMatch = () => {
    if (aiBusy || !selectedCvId || resumesError || matchMutation.isPending
      || (pastedMode ? !canMatchPasted : !selectedJobId || jobsError)) return;
    setSelectionError('');
    matchMutation.mutate({ cvId: selectedCvId, jobId: pastedMode ? '' : selectedJobId, pasted: pastedMode ? jdText : undefined });
  };

  const currentCv = useMemo(() => resumes?.find((r) => r.id === selectedCvId), [resumes, selectedCvId]);
  const currentJob = useMemo(() => pastedMode ? undefined : jobs?.find((j) => j.id === selectedJobId), [jobs, selectedJobId, pastedMode]);
  const unavailableLink = (!!queryCvId && !!resumes && !resumes.some((resume) => resume.id === queryCvId))
    || (!!queryJobId && !isJobsPending && (!needsExplicitJob || !explicitJob.isPending)
      && !jobs.some((job) => job.id === queryJobId));
  const selectionNotice = selectionError || (unavailableLink ? c.unavailableSelection : '');

  // Lịch sử: các kết quả ATS đã chạy (BE trả về, lưu theo cặp CV + việc). Chỉ giữ cặp mà CV và việc còn tồn tại.
  const historyItems = useMemo(() => Object.entries(storedFits)
    .flatMap(([key, entry]) => {
      const [cvId, jobId] = key.split(':');
      const cv = resumes?.find((r) => r.id === cvId);
      const job = jobs.find((j) => j.id === jobId);
      if (!cv || !job || !entry?.fit) return [];
      return [{
        cvId,
        jobId,
        cvName: cv.name,
        jobLabel: [job.title, job.company].filter(Boolean).join(' · '),
        score: entry.fit.overallScore,
        savedAt: entry.savedAt,
      }];
    })
    .sort((a, b) => b.savedAt.localeCompare(a.savedAt)), [storedFits, resumes, jobs]);

  const handleSelectPair = (cvId: string, jobId: string) => {
    setSelectedCvId(cvId);
    setSelectedJobId(jobId);
    setJdOpen(false);
    const newParams = new URLSearchParams(searchParams);
    newParams.set('cvId', cvId);
    newParams.set('jobId', jobId);
    setSearchParams(newParams, { replace: true });
  };

  const handleSelectCv = (id: string) => {
    setSelectedCvId(id);
    const newParams = new URLSearchParams(searchParams);
    newParams.set('cvId', id);
    const targetJob = resumeTargetJob(id);
    if (targetJob) newParams.set('jobId', targetJob);
    setSearchParams(newParams, { replace: true });
  };

  const handleSelectJob = (id: string) => {
    setSelectedJobId(id);
    setJdOpen(false);
    const newParams = new URLSearchParams(searchParams);
    newParams.set('jobId', id);
    setSearchParams(newParams, { replace: true });
  };

  const applyMutation = useMutation({
    mutationFn: () => markJobApplied(selectedJobId),
    onSuccess: () => {
      refreshJobActivity(queryClient);
      setRedirectModalOpen(false);
    },
  });

  const saveMutation = useMutation({
    mutationFn: () => toggleSavedJob(selectedJobId),
    onSuccess: (res) => {
      refreshJobActivity(queryClient);
      setToastMessage(res.saved ? c.savedToast : c.unsavedToast);
      setTimeout(() => setToastMessage(null), 3000);
    },
  });

  const handleCopy = (text: string, index: number) => {
    navigator.clipboard?.writeText(text);
    setCopiedIndex(index);
    setToastMessage(c.copiedToast);
    setTimeout(() => {
      setCopiedIndex(null);
      setToastMessage(null);
    }, 2500);
  };

  if (isResumesPending) return <Loading />;
  if (resumesError) return <ErrorState message={authErrorMessage(resumesError, c.fitError)} />;
  if (!resumes?.length) {
    return (
      <div className="w-full max-w-[min(100%,84rem)] pb-[clamp(2rem,5vw,4rem)]">
        <h1 className="text-[clamp(2.25rem,5vw,4.25rem)] font-normal leading-[1.08] tracking-[-0.03em] text-ink">
          {c.idleTitle}
          <span className="block text-brand">{c.idleLine}</span>
        </h1>
        <div className="mt-[clamp(2rem,4vw,2.75rem)] border-t border-slate-400 py-6">
          {selectionNotice && <p role="alert" className="mb-3 text-[15px] leading-7 text-danger">{selectionNotice}</p>}
          <p className="text-[15px] leading-7 text-ink">{c.noCv}</p>
          <p className="mt-4 flex flex-wrap gap-x-6 gap-y-3">
            {!resumes?.length && (
              <Link to="/candidate/resumes/upload" className={`${textLink} text-ink`}>
                {c.uploadCv}
              </Link>
            )}
            <Link to={skillAssessmentHref()} className={`${textLink} text-ink`}>
              {c.noCvSkill}
            </Link>
          </p>
        </div>
      </div>
    );
  }

  const impactTone = {
    critical: 'text-danger',
    moderate: 'text-warning',
    minor: 'text-slate-600',
  } as const;

  const dims = [
    { code: 'HARD_SKILLS', label: isVietnamese ? 'Kỹ năng công nghệ' : 'Technical skills' },
    { code: 'EXPERIENCE', label: isVietnamese ? 'Kinh nghiệm' : 'Experience' },
    { code: 'EDUCATION', label: isVietnamese ? 'Học vấn' : 'Education' },
  ].map((dimension) => ({
    ...dimension,
    score: fitResult?.dimensions?.find(({ code }) => code === dimension.code)?.score,
  }));
  // Rubric ats-v1 có nhóm riêng (ROLE_FIT, SECTIONS…): hiện đúng các nhóm BE đã chấm thay vì 3 nhóm cố định.
  const shownDims = fitResult?.dimensions?.some((d) => d.weight != null)
    ? fitResult.dimensions.filter((d) => d.score != null).map((d) => ({ code: d.code, label: d.label || d.code, score: d.score ?? undefined }))
    : dims;

  const missingRequired = fitResult?.skillsAnalysis.filter((s) => s.status !== 'matched' && s.category === 'required').length ?? 0;
  const missingPreferred = fitResult?.skillsAnalysis.filter((s) => s.status !== 'matched' && s.category === 'preferred').length ?? 0;
  const matchedSkillNames = new Set(
    fitResult?.skillsAnalysis.filter((s) => s.status === 'matched').map((s) => s.name.toLowerCase()) ?? []
  );

  const editCvHref = `/candidate/resumes/${selectedCvId}/edit?returnTo=${encodeURIComponent(
    `/candidate/cv-job-fit?cvId=${selectedCvId}&jobId=${selectedJobId}`,
  )}`;
  const assessHref = skillAssessmentHref(pastedMode ? '' : selectedJobId, selectedCvId);
  const missingNames = fitResult?.skillsAnalysis.filter((s) => s.status === 'missing').map((s) => s.name) ?? [];
  const strengthList = fitResult?.strengths ?? [];
  const hasTailoring = !!fitResult && (fitResult.tailoringTips.length > 0 || fitResult.suggestedBulletPoints.length > 0);

  const jobMeta: { label: string; value?: string }[] = currentJob
    ? [
        { label: c.company, value: currentJob.company },
        { label: c.department, value: currentJob.department },
        { label: c.location, value: currentJob.location },
        { label: c.salary, value: currentJob.salary },
        { label: c.jobType, value: currentJob.type },
        { label: c.level, value: currentJob.experienceLevel },
        { label: c.posted, value: currentJob.posted },
        { label: c.deadline, value: currentJob.externalSource?.applicationDeadline },
        { label: c.source, value: currentJob.externalSource?.sourceName },
      ].filter((m) => !!m.value)
    : [];

  const resultStatus = runningThisPair
    ? { dot: 'bg-brand animate-pulse', text: c.statusRunning }
    : failedThisPair && !fitResult
      ? { dot: 'bg-danger', text: c.statusFailed }
      : stored
        ? { dot: 'bg-brand', text: c.statusDone(formatStamp(stored.savedAt, isVietnamese)) }
        : { dot: 'bg-slate-400', text: c.statusIdle };
  const skillsHave = fitResult?.skillsAnalysis.filter((s) => s.status === 'matched').length ?? 0;
  const tipCount = fitResult ? fitResult.tailoringTips.length + fitResult.suggestedBulletPoints.length : 0;
  const summaries = fitResult
    ? [
        { href: '#fit-score', value: `${fitResult.overallScore}%`, tone: scoreText(fitResult.overallScore), note: c.sumScore(fitResult.fitGrade) },
        { href: '#improve', value: c.sumStrengths(strengthList.length, fitResult.gaps.length), tone: 'text-ink', note: c.previewSteps[1].body },
        { href: '#skills', value: fitResult.skillsAnalysis.length ? c.sumSkills(skillsHave, fitResult.skillsAnalysis.length) : '—', tone: 'text-ink', note: c.sumSkillsNote },
        { href: '#tailor', value: c.sumTips(tipCount), tone: 'text-ink', note: c.sumTipsNote },
      ]
    : null;
  const metaLink = `${textLink} text-[13px] text-ink`;

  return (
    <div className="w-full max-w-[min(100%,84rem)] pb-[clamp(2rem,5vw,4rem)]">
      {toastMessage && (
        <div
          role="status"
          className="fixed inset-x-4 bottom-4 z-50 mx-auto flex max-w-lg items-start justify-between gap-4 bg-ink px-5 py-3.5 text-sm text-white sm:inset-x-auto sm:right-6 sm:bottom-6"
        >
          <p className="leading-6">{toastMessage}</p>
          <button
            type="button"
            onClick={() => setToastMessage(null)}
            aria-label={c.close}
            className="shrink-0 p-1 text-slate-300 transition-colors hover:text-white cursor-pointer"
          >
            <X size={16} />
          </button>
        </div>
      )}

      <nav className="flex flex-wrap items-baseline gap-1.5 text-[13px] text-slate-600">
        <Link to="/candidate/resumes" className="border-b border-current pb-px transition-colors hover:text-ink">
          {c.crumbResumes}
        </Link>
        <span>/</span>
        <span className="font-medium text-brand">{c.crumbPage}</span>
      </nav>

      {/* Headline: chưa so khớp / đang so khớp / kết quả */}
      <header className="mt-3">
        <h1 className="max-w-[22ch] text-[clamp(2.5rem,5.2vw,4.5rem)] font-normal leading-[1.06] tracking-[-0.035em] text-ink">
          {runningThisPair ? c.loadingTitle : fitResult ? c.fitHead(fitResult.overallScore) : c.idleTitle}{' '}
          <span className={fitResult && !runningThisPair ? scoreText(fitResult.overallScore) : 'text-brand'}>
            {runningThisPair ? c.loadingLine : fitResult ? c.verdictLine(fitResult.overallScore) : c.idleLine}
          </span>
        </h1>
        <div className="mt-5 flex flex-col gap-4 md:flex-row md:items-end md:justify-between md:gap-10">
          <p className="max-w-[40rem] text-[clamp(1rem,1.25vw,1.125rem)] leading-8 text-slate-600">
            {fitResult && currentCv && currentJob ? c.introResult(currentCv.name, currentJob.title) : c.intro}
          </p>
          <button
            type="button"
            onClick={() => setHistoryOpen((o) => !o)}
            aria-expanded={historyOpen}
            aria-controls="fit-history"
            className={`${textLink} shrink-0 self-start text-ink md:self-auto`}
          >
            {historyOpen ? c.historyHide : c.history}
            {historyItems.length > 0 && <span className="tabular-nums text-slate-500">({historyItems.length})</span>}
          </button>
        </div>
      </header>

      {/* Lịch sử so khớp: các kết quả đã chạy, mở lại không phải gọi AI */}
      {historyOpen && (
        <section id="fit-history" aria-label={c.history} className="mt-6 border-t border-border">
          <p className="py-3 text-[13px] leading-6 text-slate-600">{c.historyNote}</p>
          {historyItems.length === 0 ? (
            <p className="border-t border-border py-4 text-sm text-slate-600">{c.historyEmpty}</p>
          ) : (
            <ul className="border-t border-border">
              {historyItems.map((item) => {
                const current = item.cvId === selectedCvId && item.jobId === selectedJobId;
                return (
                  <li key={`${item.cvId}:${item.jobId}`} className="border-b border-border">
                    <button
                      type="button"
                      onClick={() => handleSelectPair(item.cvId, item.jobId)}
                      aria-current={current || undefined}
                      className="group grid w-full cursor-pointer grid-cols-[minmax(0,1fr)_auto] items-baseline gap-x-6 gap-y-1 py-3 text-left sm:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)_4rem_auto]"
                    >
                      <span className="truncate text-sm text-ink group-hover:text-brand">{item.cvName}</span>
                      <span className={`text-right text-[15px] tabular-nums sm:order-3 ${scoreText(item.score)}`}>{item.score}%</span>
                      <span className="truncate text-sm text-slate-600 sm:order-2">{item.jobLabel}</span>
                      <span className="text-right text-[12px] tabular-nums text-slate-500 sm:order-4">
                        {current ? <span className="text-brand">{c.historyCurrent}</span> : formatStamp(item.savedAt, isVietnamese)}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      )}

      {/* Chọn CV + việc làm */}
      <section className="mt-[clamp(2.25rem,4.5vw,3.25rem)] border-t border-ink">
        <div className="grid md:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)]">
          <div className="min-w-0 py-6 md:pr-[clamp(1.5rem,3vw,2.5rem)]">
            <label htmlFor="fit-cv" className="flex items-baseline gap-3 text-[13px] text-slate-600">
              <span className="font-medium tabular-nums text-brand">01</span>
              {c.cvLabel}
            </label>
            <div className="relative mt-3">
              <select
                id="fit-cv"
                value={selectedCvId}
                onChange={(e) => handleSelectCv(e.target.value)}
                className={`${lineField} appearance-none pr-7`}
              >
                <option value="" disabled>{c.cvHint}</option>
                {resumes.map((cv) => (
                  <option key={cv.id} value={cv.id}>
                    {cv.name}
                  </option>
                ))}
              </select>
              <ChevronDown size={15} aria-hidden="true" className="pointer-events-none absolute right-0 top-1/2 -translate-y-1/2 text-slate-500" />
            </div>
            <p className="mt-3 flex flex-wrap items-baseline gap-x-5 gap-y-1 text-[13px] leading-6 text-slate-600">
              <span>
                {currentCv ? `${c.ats(currentCv.atsScore)} · ${c.updated(formatStamp(currentCv.updatedAt, isVietnamese) || currentCv.updatedAt)}` : c.cvHint}
              </span>
              {currentCv && (
                <Link to={`/candidate/resumes/${currentCv.id}`} className={metaLink}>
                  {c.viewCv}
                </Link>
              )}
            </p>
          </div>

          {/* Dấu nối giữa hai lựa chọn (chỉ để nhìn, không phải nút) */}
          <div className="relative flex items-center justify-center md:w-14" role="presentation">
            <span className="absolute inset-x-0 top-1/2 h-px bg-border md:inset-x-auto md:inset-y-0 md:left-1/2 md:top-0 md:h-auto md:w-px" />
            <span
              title={c.pairMark}
              className="relative flex h-11 w-11 items-center justify-center rounded-full border border-border bg-canvas text-brand"
            >
              <ArrowLeftRight size={15} aria-hidden="true" />
            </span>
          </div>

          <div className="min-w-0 py-6 md:pl-[clamp(1.5rem,3vw,2.5rem)]">
            <p className="flex items-baseline gap-3 text-[13px] text-slate-600">
              <span className="font-medium tabular-nums text-brand">02</span>
              {c.jobLabel}
            </p>
            <div className="mt-3 flex flex-wrap gap-3">
              <button type="button" aria-pressed={!pastedMode} className={metaLink} onClick={() => setPastedMode(false)}>
                {isVietnamese ? 'Chọn việc làm' : 'Choose a job'}
              </button>
              <button type="button" aria-pressed={pastedMode} className={metaLink} onClick={() => setPastedMode(true)}>
                {isVietnamese ? 'Dán JD trực tiếp' : 'Paste a job description'}
              </button>
            </div>
            {pastedMode ? (
              <textarea className="mt-3 w-full rounded-lg border border-border bg-surface p-3 text-sm"
                aria-label={isVietnamese ? 'Mô tả công việc' : 'Job description'}
                placeholder={isVietnamese ? 'Dán mô tả công việc (ít nhất 30 ký tự)' : 'Paste the job description (at least 30 characters)'}
                rows={5} maxLength={20_000} value={pastedJd} onChange={(event) => setPastedJd(event.target.value)} />
            ) : <div className="mt-3">
              {isJobsPending || (needsExplicitJob && explicitJob.isPending) ? <Loading /> : jobsError ? (
                <p role="alert" className="text-sm text-danger">{authErrorMessage(jobsError, c.fitError)}</p>
              ) : jobs.length > 0 ? (
                <JobPicker jobs={jobs} selectedId={selectedJobId} activity={activity} includeTrackedJobs={false} onSelect={handleSelectJob} c={pickerCopy} label={c.jobLabel} />
              ) : <p className="text-sm text-slate-600">{c.noJobsYet}</p>}
            </div>}
            {currentJob ? (
              <>
                <p className="mt-3 flex flex-wrap items-baseline gap-x-5 gap-y-1 text-[13px] leading-6 text-slate-600">
                  {currentTracked && (
                    <span className="inline-flex items-center gap-1 font-medium text-brand">
                      {currentTracked.status === 'applied' ? (
                        <Check size={12} aria-hidden="true" />
                      ) : (
                        <Bookmark size={12} aria-hidden="true" className="fill-brand" />
                      )}
                      {currentTracked.status === 'applied'
                        ? c.statusApplied(formatActivityDate(currentTracked.appliedAt, isVietnamese))
                        : c.statusSaved(formatActivityDate(currentTracked.savedAt, isVietnamese))}
                    </span>
                  )}
                  {currentJob.location && <span>{currentJob.location}</span>}
                </p>
                <p className="mt-1 flex flex-wrap items-baseline gap-x-5 gap-y-2">
                  <button type="button" onClick={() => setJdOpen((o) => !o)} aria-expanded={jdOpen} className={metaLink}>
                    {jdOpen ? c.hideJd : c.readJd}
                  </button>
                  <Link to={`/candidate/jobs/${currentJob.id}`} className={metaLink}>
                    {c.viewJob}
                  </Link>
                  {!isApplied && !isSaved && (
                    <button
                      type="button"
                      onClick={() => saveMutation.mutate()}
                      disabled={saveMutation.isPending}
                      className={`${metaLink} disabled:opacity-50`}
                    >
                      {c.save}
                    </button>
                  )}
                  {isApplied ? (
                    <span className="inline-flex items-center gap-1 text-[13px] text-brand">
                      <Check size={13} aria-hidden="true" />
                      {c.appliedBtn}
                    </span>
                  ) : (
                    <button type="button" onClick={() => setRedirectModalOpen(true)} className={metaLink}>
                      {c.applyAt(currentJob.externalSource?.sourceName || c.sourceFallback)}
                      <ArrowUpRight size={13} aria-hidden="true" />
                    </button>
                  )}
                </p>
              </>
            ) : !pastedMode && (
              <p className="mt-3 text-[13px] text-slate-500">{c.jobHint}</p>
            )}
          </div>
        </div>

        {/* Ghi chú + nút so khớp */}
        <div className="flex flex-col gap-4 border-y border-border py-5 sm:flex-row sm:items-center sm:justify-between sm:gap-8">
          <p className="text-[13px] leading-6 text-slate-600">
            {stored && !runningThisPair ? c.lastRun(formatStamp(stored.savedAt, isVietnamese)) : c.runNote}
          </p>
          <button
            type="button"
            onClick={startMatch}
            disabled={aiBusy || !currentCv || (pastedMode ? !canMatchPasted : !currentJob) || matchMutation.isPending}
            className={`${primaryButton} group w-full shrink-0 px-7 sm:w-auto`}
          >
            {runningThisPair && <Loader2 size={15} className="animate-spin" aria-hidden="true" />}
            {runningThisPair ? c.matching : fitResult ? c.rematch : c.startMatch}
            {!runningThisPair && <ArrowRight size={15} aria-hidden="true" className="transition-transform duration-150 group-hover:translate-x-0.5" />}
          </button>
        </div>
        {(selectionNotice || failedThisPair) && (
          <p role="alert" className="mt-3 text-[13px] leading-6 text-danger">
            {selectionNotice || authErrorMessage(matchMutation.error, c.fitError)}
          </p>
        )}
      </section>

      {/* Mô tả công việc đầy đủ */}
      {jdOpen && currentJob && (
        <section className="mt-6 border-b border-border pb-6" aria-label={c.jdTitle}>
          <h2 className="text-[clamp(1.125rem,1.6vw,1.375rem)] font-normal text-ink">
            {c.jdTitle}: {currentJob.title}
          </h2>
          <dl className="mt-4 grid border-t border-border sm:grid-cols-2 sm:gap-x-8 lg:grid-cols-3">
            {jobMeta.map((m) => (
              <div key={m.label} className="flex items-baseline justify-between gap-4 border-b border-border py-2.5 text-sm">
                <dt className="shrink-0 text-slate-600">{m.label}</dt>
                <dd className="min-w-0 text-right text-ink">{m.value}</dd>
              </div>
            ))}
          </dl>
          {currentJob.skills?.length > 0 && (
            <p className="mt-5 text-sm leading-7">
              <span className="text-slate-600">{c.skills}: </span>
              {currentJob.skills.map((s, idx) => (
                <span key={s}>
                  <span className={[...matchedSkillNames].some((m) => sameSkill(m, s)) ? 'text-brand' : 'text-ink'}>{s}</span>
                  {idx < currentJob.skills.length - 1 && <span className="text-slate-400"> · </span>}
                </span>
              ))}
            </p>
          )}
          <div className="mt-2 max-w-[52rem]">
            <JobDescription job={currentJob} moreLabel={c.moreJd} lessLabel={c.lessJd} />
          </div>
        </section>
      )}

      {/* Kết quả so khớp: 4 cột tóm tắt (chưa chạy: mô tả; đã chạy: số liệu thật, bấm để tới phần chi tiết) */}
      <section aria-labelledby="fit-results-title" className="mt-[clamp(2.75rem,5.5vw,4rem)]">
        <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-2 border-b border-ink pb-4">
          <h2 id="fit-results-title" className="text-[clamp(1.5rem,2.4vw,2.125rem)] font-normal tracking-[-0.02em] text-ink">
            {c.resultsTitle}
          </h2>
          <p role="status" className="flex items-center gap-2 text-[13px] text-slate-600">
            <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${resultStatus.dot}`} aria-hidden="true" />
            {resultStatus.text}
          </p>
        </div>
        <ol className={`grid border-b border-border sm:grid-cols-2 lg:grid-cols-4 ${runningThisPair ? 'opacity-60' : ''}`}>
          {c.previewSteps.map((step, index) => {
            const summary = summaries?.[index];
            const cell = `${index > 0 ? 'border-t border-border sm:border-t-0' : ''} ${index % 2 === 1 ? 'sm:border-l sm:pl-6' : ''} ${index > 0 ? 'lg:border-l lg:pl-6' : ''} ${index >= 2 ? 'sm:border-t lg:border-t-0' : ''}`;
            const body = (
              <>
                <span className="text-xs tabular-nums text-slate-500">{String(index + 1).padStart(2, '0')}</span>
                <span className="mt-2 block text-[clamp(1.0625rem,1.35vw,1.25rem)] leading-snug text-ink transition-colors group-hover:text-brand">{step.title}</span>
                {summary ? (
                  <>
                    <span className={`mt-3 block leading-tight tabular-nums ${index === 0 ? 'text-[clamp(1.75rem,2.6vw,2.25rem)]' : 'text-[clamp(1rem,1.3vw,1.125rem)]'} ${summary.tone}`}>{summary.value}</span>
                    <span className="mt-1 block text-[13px] leading-6 text-slate-600">{summary.note}</span>
                  </>
                ) : (
                  <span className="mt-2 block text-[14px] leading-6 text-slate-600">{step.body}</span>
                )}
              </>
            );
            return (
              <li key={step.title} className={`min-w-0 pr-4 ${cell}`}>
                {summary ? (
                  <a href={summary.href} title={c.jumpTo} className="group block h-full py-6">
                    {body}
                  </a>
                ) : (
                  <div className="py-6">{body}</div>
                )}
              </li>
            );
          })}
        </ol>
        {runningThisPair && !fitResult && (
          <p className="flex items-center gap-2 py-5 text-[15px] text-ink">
            <Loader2 size={15} className="animate-spin text-brand" aria-hidden="true" />
            {c.workingBody}
          </p>
        )}
      </section>

      {fitResult && (
        <div className={`transition-opacity ${runningThisPair ? 'opacity-50' : ''}`}>
          {/* 01 Điểm phù hợp */}
          <section id="fit-score" className={`${sectionGap} scroll-mt-6`}>
            <SectionHead index="01" title={c.scoreTitle} />
            <div className="grid gap-x-[clamp(2rem,5vw,4.5rem)] gap-y-6 pt-4 md:grid-cols-[minmax(0,12rem)_minmax(0,1fr)]">
              <div className="pt-2">
                <button
                  type="button"
                  onClick={() => setBreakdownOpen(true)}
                  title={isVietnamese ? 'Xem cách tính điểm' : 'See how the score is calculated'}
                  className={`group text-left text-[clamp(3.5rem,6.5vw,5.25rem)] font-normal leading-none tracking-[-0.04em] tabular-nums ${scoreText(fitResult.overallScore)}`}
                >
                  {fitResult.overallScore}%
                </button>
                <button type="button" onClick={() => setBreakdownOpen(true)} className={`${textLink} mt-3 block text-[13px] text-ink`}>
                  {isVietnamese ? 'Vì sao ra điểm này?' : 'Why this score?'}
                </button>
                <p className="mt-3 text-[13px] text-slate-600">
                  {c.grade(fitResult.fitGrade)}
                  {fitResult.targetScore ? ` · ${c.target(fitResult.targetScore)}` : ''}
                </p>
                {fitResult.targetScore && fitResult.overallScore < fitResult.targetScore ? (
                  <p className="text-[13px] text-danger">{c.missingPoints(fitResult.targetScore - fitResult.overallScore)}</p>
                ) : fitResult.targetScore ? (
                  <p className="text-[13px] text-brand">{c.reachedTarget}</p>
                ) : null}
              </div>
              <ul>
                {shownDims.map((dim) => (
                  <li key={dim.code} className="grid grid-cols-[minmax(0,1fr)_minmax(4rem,0.9fr)_3rem] items-center gap-x-5 border-b border-border py-2.5 text-sm">
                    <span className="truncate text-ink">{dim.label}</span>
                    <span className="h-[2px] w-full bg-slate-200">
                      {dim.score != null && <span className={`block h-full transition-[width] duration-500 ${scoreBar(dim.score)}`} style={{ width: `${dim.score}%` }} />}
                    </span>
                    {dim.score == null
                      ? <span className="text-right text-slate-600" aria-label={isVietnamese ? 'Chưa có điểm' : 'Score unavailable'}>—</span>
                      : <span className={`text-right tabular-nums ${scoreText(dim.score)}`}>{dim.score}%</span>}
                  </li>
                ))}
                {shownDims.every(({ score }) => score === undefined) && (
                  <li className="py-2.5 text-sm text-slate-600">
                    {isVietnamese ? 'Kết quả ATS này chưa có điểm thành phần.' : 'This ATS result has no component scores.'}
                  </li>
                )}
              </ul>
            </div>
            <ScoreBreakdownDialog
              open={breakdownOpen}
              onClose={() => setBreakdownOpen(false)}
              fit={fitResult}
              cv={currentCv}
              job={currentJob}
              learnHref={assessHref}
            />

            {/* Nguồn phân tích + nhận xét: hàng kẻ mảnh, không khung */}
            <dl className="mt-8 grid border-t border-border sm:grid-cols-2 sm:gap-x-8">
              <div className="min-w-0 border-b border-border py-3">
                <dt className="text-[13px] text-slate-600">{c.sourceCv}</dt>
                <dd className="mt-0.5 break-words text-sm text-ink">{fitResult.cvName || currentCv?.name || '—'}</dd>
              </div>
              <div className="min-w-0 border-b border-border py-3">
                <dt className="text-[13px] text-slate-600">{c.sourceJob}</dt>
                <dd className="mt-0.5 break-words text-sm text-ink">
                  {[fitResult.jobTitle || currentJob?.title, fitResult.company || currentJob?.company].filter(Boolean).join(' · ') || '—'}
                </dd>
              </div>
            </dl>
            <p className="mt-3 text-[13px] leading-6 text-slate-600">{c.analysisNote}</p>
            {fitResult.verdict && (
              <div className="mt-5 border-l-2 border-brand pl-4">
                <h3 className="text-[13px] font-medium text-ink">{c.scoreVerdict}</h3>
                <p className="mt-1 max-w-4xl break-words text-[15px] leading-7 text-slate-700">{fitResult.verdict}</p>
              </div>
            )}
            {missingNames.length > 0 && (
              <div className="mt-6">
                <h3 className="text-[13px] font-medium text-slate-600">{c.missingKeywords}</h3>
                <ul className="mt-2 border-t border-border">
                  {missingNames.map((item, index) => {
                    const gain = skillGainPoints(fitResult, item);
                    return (
                      <li key={index} className="flex items-baseline justify-between gap-4 border-b border-border py-2.5 text-sm leading-6 text-ink">
                        <span className="min-w-0 break-words">{item}</span>
                        {gain ? <span className="shrink-0 text-[12px] tabular-nums text-brand">{isVietnamese ? 'khoảng' : 'about'} {formatGain(gain)}</span> : null}
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}
          </section>

          {/* 02 Điểm mạnh và điểm cần cải thiện */}
          <section id="improve" className={`${sectionGap} scroll-mt-6`}>
            <SectionHead index="02" title={c.previewSteps[1].title} />
            {strengthList.length > 0 && (
              <div className="mt-5">
                <p className="text-[13px] font-medium text-brand">{c.strengths}</p>
                <ul className="mt-1">
                  {strengthList.map((str, idx) => (
                    <li key={idx} className="flex items-baseline gap-3 border-b border-border py-3 text-[15px] leading-7 text-ink">
                      <Check size={14} aria-hidden="true" className="shrink-0 translate-y-0.5 text-brand" />
                      <span className="min-w-0">{str}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <p className="mt-6 text-[13px] font-medium text-slate-600">{c.gaps}</p>
            <p className="mt-1 text-[13px] leading-6 text-slate-600">
              {c.gapsNoteA}{' '}
              <Link to={assessHref} className={`${textLink} text-[13px] text-brand hover:text-ink`}>
                {c.nextLink}
              </Link>
              .
            </p>
            {fitResult.gaps.length === 0 && <p className="mt-4 border-b border-border pb-3 text-[15px] text-ink">{c.noGaps}</p>}
            {(['critical', 'moderate', 'minor'] as const).map((level) => {
              const items = fitResult.gaps.filter((g) => g.impact === level);
              if (items.length === 0) return null;
              const skillItems = items.filter((g) => g.skill);
              const otherItems = items.filter((g) => !g.skill);
              return (
                <div key={level} className="mt-6 border-b border-border pb-2">
                  <p className={`text-[13px] font-medium ${impactTone[level]}`}>
                    {c.impact[level]} ({items.length})
                  </p>
                  {skillItems.length > 0 && (
                    <div className="mt-2">
                      <h3 className="text-[15px] font-normal text-ink">{level === 'critical' ? c.skillGapRequired : c.skillGapPreferred}</h3>
                      <p className="mt-1 text-[13px] leading-6 text-slate-600">
                        <span className="text-brand">{c.fix}</span> {c.skillFix}
                      </p>
                      <ul className="mt-2 border-t border-border">
                        {skillItems.map((g) => {
                          const gain = g.skill ? skillGainPoints(fitResult, g.skill) : null;
                          return (
                            <li key={g.title} className="flex items-baseline justify-between gap-4 border-b border-border py-2 text-sm last:border-b-0">
                              <span className="text-ink">
                                {g.skill}
                                {gain ? (
                                  <span className="ml-2 text-[12px] tabular-nums text-brand" title={isVietnamese ? 'Ước tính điểm tăng nếu CV có kỹ năng này trong kinh nghiệm/dự án' : 'Estimated gain if your CV shows this skill'}>
                                    {isVietnamese ? 'khoảng' : 'about'} {formatGain(gain)}
                                  </span>
                                ) : null}
                              </span>
                              <span className="flex shrink-0 gap-x-5">
                                <Link to={editCvHref} className={`${textLink} text-[13px] text-ink`}>
                                  {c.fixCv}
                                </Link>
                                <Link to={assessHref} className={`${textLink} text-[13px] text-brand hover:text-ink`}>
                                  {c.learnSkill}
                                </Link>
                              </span>
                            </li>
                          );
                        })}
                      </ul>
                    </div>
                  )}
                  {otherItems.map((g, idx) => (
                    <div key={`${g.title}-${idx}`} className={`flex items-start justify-between gap-6 py-3 ${skillItems.length > 0 || idx > 0 ? 'border-t border-border' : ''}`}>
                      <div className="min-w-0">
                        <h3 className="text-[15px] font-normal text-ink">{g.title}</h3>
                        <p className="mt-0.5 text-[13px] leading-6 text-slate-600">{g.description}</p>
                        {g.recommendation && (
                          <p className="text-[13px] leading-6 text-slate-700">
                            <span className="text-brand">{c.fix}</span> {g.recommendation}
                          </p>
                        )}
                      </div>
                      <Link to={editCvHref} className={`${textLink} shrink-0 text-[13px] text-ink`}>
                        {c.fixCv}
                      </Link>
                    </div>
                  ))}
                </div>
              );
            })}
          </section>

          {/* 03 Kỹ năng JD có và chưa có */}
          <section id="skills" className={`${sectionGap} scroll-mt-6`}>
            <SectionHead index="03" title={c.previewSteps[2].title} note={c.skillsNote(missingRequired, missingPreferred)} />
            <div className="grid gap-x-[clamp(1.5rem,3vw,2.5rem)] lg:grid-cols-2">
              <SkillCoverage cv={currentCv} job={currentJob} analysis={fitResult.skillsAnalysis} flat />
              <ExperienceFit cv={currentCv} job={currentJob} jdText={pastedMode ? jdText : undefined} flat />
            </div>
            {fitResult.skillsAnalysis.length > 0 && (
              <div className="flex justify-end border-b border-border py-3">
                <button type="button" onClick={() => setSkillsOpen((o) => !o)} aria-expanded={skillsOpen} className={`${textLink} text-[13px] text-ink`}>
                  {skillsOpen ? c.hideSkills : c.showSkills(fitResult.skillsAnalysis.length)}
                </button>
              </div>
            )}
            {skillsOpen && (
              <div>
                <div className="hidden grid-cols-[minmax(0,1.2fr)_minmax(0,0.8fr)_minmax(0,0.8fr)_minmax(0,2fr)] gap-6 border-b border-border py-2.5 text-[13px] text-slate-500 md:grid">
                  <span>{c.colSkill}</span>
                  <span>{c.colPriority}</span>
                  <span>{c.colStatus}</span>
                  <span>{c.colDetail}</span>
                </div>
                <ul>
                  {fitResult.skillsAnalysis.map((sk) => (
                    <li
                      key={sk.name}
                      className="grid grid-cols-2 gap-x-6 gap-y-1 border-b border-border py-3 text-sm md:grid-cols-[minmax(0,1.2fr)_minmax(0,0.8fr)_minmax(0,0.8fr)_minmax(0,2fr)]"
                    >
                      <span className="text-ink">{sk.name}</span>
                      <span className={`text-right md:order-3 md:text-left ${sk.status === 'matched' ? 'text-brand' : sk.status === 'partial' ? 'text-warning' : 'text-danger'}`}>
                        {sk.status === 'matched' ? c.matched : sk.status === 'partial' ? c.partial : c.missing}
                      </span>
                      <span className="text-[13px] text-slate-600 md:order-2 md:text-sm">{sk.category === 'required' ? c.required : c.preferred}</span>
                      <span className="col-span-2 text-[13px] leading-6 text-slate-600 md:order-4 md:col-span-1 md:text-sm">{sk.cvMention || '—'}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            <Link to={assessHref} className="group flex items-center justify-between gap-6 border-b border-border py-4">
              <span className="min-w-0">
                <span className="block text-[15px] text-ink transition-colors group-hover:text-brand">{c.nextLink}</span>
                <span className="mt-0.5 block text-[13px] leading-6 text-slate-600">{c.nextBody}</span>
              </span>
              <ArrowRight size={17} aria-hidden="true" className="shrink-0 text-ink transition-all group-hover:translate-x-0.5 group-hover:text-brand" />
            </Link>
          </section>

          {/* 04 Gợi ý viết lại CV */}
          <section id="tailor" className={`${sectionGap} scroll-mt-6`}>
            <SectionHead
              index="04"
              title={c.tailorTitle}
              action={
                <Link to={editCvHref} className={`${textLink} text-[13px] text-ink`}>
                  {c.editCv}
                </Link>
              }
            />
            {!hasTailoring ? (
              <p className="border-b border-border py-4 text-[15px] text-slate-600">{c.noTips}</p>
            ) : (
              <ul>
                {fitResult.tailoringTips.map((tip, idx) => (
                  <li key={idx} className="flex items-start justify-between gap-6 border-b border-border py-3 text-[15px] leading-7 text-ink">
                    <span>{tip}</span>
                    <Link to={editCvHref} className={`${textLink} shrink-0 text-[13px] text-ink`}>
                      {c.fixCv}
                    </Link>
                  </li>
                ))}
                {fitResult.suggestedBulletPoints.map((bp, idx) => (
                  <li key={`bp-${idx}`} className="border-b border-border py-4">
                    <p className="text-[13px] text-slate-600">{c.insertAt(bp.section)}</p>
                    <p className="mt-1 max-w-4xl text-[15px] leading-7 text-ink">“{bp.text}”</p>
                    <button
                      type="button"
                      onClick={() => handleCopy(bp.text, idx)}
                      className={`${textLink} mt-1.5 text-[13px] ${copiedIndex === idx ? 'text-brand' : 'text-ink'}`}
                    >
                      {copiedIndex === idx ? c.copied : c.copy}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {/* Kết bài */}
          <section className={`${sectionGap} border-t border-ink pt-6`}>
            <p className="text-[clamp(1.0625rem,1.4vw,1.25rem)] leading-7 text-ink">{c.ctaQuestion}</p>
            <div className="mt-4 flex flex-wrap items-center gap-x-6 gap-y-4">
              {currentJob && <Link to={`/candidate/applications?cvId=${currentCv?.id}&jobId=${currentJob.id}`} className={primaryButton}>
                {c.writeLetter}
                <ArrowRight size={15} aria-hidden="true" />
              </Link>}
              <Link to={`/candidate/assistant?cvId=${currentCv?.id}${currentJob ? '&jobId=' + currentJob.id : ''}`} className={`${textLink} text-ink`}>
                {c.askAssistant}
              </Link>
            </div>

            {currentJob && currentCv && (
              <div className="mt-5">
                {!feedbackOpen ? (
                  <p className="flex flex-wrap items-baseline gap-x-4 gap-y-2 text-[13px] text-slate-600">
                    <span>{c.feedbackQ}</span>
                    <button type="button" onClick={() => setFeedbackOpen(true)} className={`${textLink} text-[13px] text-ink`}>
                      {c.useful}
                    </button>
                    <button type="button" onClick={() => setFeedbackOpen(true)} className={`${textLink} text-[13px] text-ink`}>
                      {c.notAccurate}
                    </button>
                  </p>
                ) : (
                  <AiRecommendationFeedbackWidget
                    targetType="match_explanation"
                    targetId={`fit-${currentCv.id}-${currentJob.id}`}
                    targetTitle={`Phân tích Fit CV [${currentCv.position}] với [${currentJob.title} - ${currentJob.company}]`}
                  />
                )}
              </div>
            )}
          </section>
        </div>
      )}

      {/* External Application Redirect Confirmation Modal */}
      {redirectModalOpen && currentJob && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-ink/50 p-0 sm:items-center sm:p-4"
          onClick={() => setRedirectModalOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="fit-redirect-title"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg bg-canvas px-6 pb-6 pt-5 sm:px-7"
          >
            <div className="flex items-start justify-between gap-4 border-b border-ink pb-3">
              <h3 id="fit-redirect-title" className="text-[clamp(1.125rem,1.6vw,1.375rem)] font-normal text-ink">
                {t('jobs.redirectModalTitle')}
              </h3>
              <button
                type="button"
                onClick={() => setRedirectModalOpen(false)}
                aria-label={c.close}
                className="shrink-0 p-1 text-slate-500 transition-colors hover:text-ink cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <p className="mt-4 text-[13px] text-slate-600">{c.modalRole}</p>
            <p className="mt-1 text-[17px] text-ink">{currentJob.title}</p>
            <dl className="mt-4 border-t border-border text-sm">
              {[
                { label: c.company, value: currentJob.company },
                { label: c.location, value: currentJob.location },
                { label: c.salary, value: currentJob.salary },
                { label: c.source, value: currentJob.externalSource?.sourceName || 'ITviec' },
                { label: c.modalFit, value: `${fitResult?.overallScore || currentJob.match}%` },
              ].map((row) => (
                <div key={row.label} className="flex items-baseline justify-between gap-4 border-b border-border py-2.5">
                  <dt className="text-slate-600">{row.label}</dt>
                  <dd className="text-right text-ink">{row.value}</dd>
                </div>
              ))}
            </dl>

            <p className="mt-5 border-l-2 border-brand pl-4 text-sm leading-6 text-ink">
              {c.modalTip(currentCv?.name || '', fitResult?.overallScore ?? currentJob.match)}
            </p>

            <div className="mt-6 flex flex-col-reverse items-stretch gap-4 sm:flex-row sm:items-center sm:justify-end sm:gap-6">
              <button
                type="button"
                onClick={() => setRedirectModalOpen(false)}
                className={`${textLink} self-center text-ink`}
              >
                {t('common.cancel')}
              </button>
              <button
                type="button"
                onClick={() => {
                  openApplySource(currentJob);
                  applyMutation.mutate();
                }}
                disabled={applyMutation.isPending}
                className={primaryButton}
              >
                {applyMutation.isPending ? c.redirecting : t('jobs.confirmRedirect')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
