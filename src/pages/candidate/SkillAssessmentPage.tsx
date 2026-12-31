import { RoadmapSkillGroups } from './learning-path/RoadmapSkillGroups';
import { assessmentJobTitle } from '../../utils/assessmentJobTitle';
import { dialogs } from '../../app/notifications';
import { confirmJobDeadline } from '../../utils/jobDeadline';
import { useEffect, useState, type ReactNode } from 'react';
import { AI_QUEUE_MUTATION, useCandidateAi, useRegisterAiTask } from '../../layouts/CandidateAiTasks';
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { isAxiosError } from 'axios';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowRight, ArrowUpRight, Check, ChevronDown, ClipboardList, Clock, Info, Loader2, Target, X } from 'lucide-react';
import {
  SKILL_PASS_SCORE,
  confirmAssessmentSkillLevel,
  enqueueLearningPath,
  getJdAssessment,
  getLearningPathForAssessment,
  getLatestJdAssessment,
  getLatestLearningPath,
  listSavedPastedLearningPaths,
  setLearningNodeStatus,
  skillTestHref,
  enqueueJdAssessment,
  getAssessmentBudget,
  type AssessmentConfiguration,
  type JdAssessment,
  type LearningPath,
  type LearningPathNode,
} from '../../services/skillPathService';
import type { LearningResource } from '../../types/assessment';
import { authErrorMessage } from '../../services/authService';
import { analyzeJdSkillProficiency, getJobById, getJobs, getResumeById, getResumes } from '../../services/candidateService';
import { AssessmentHistory } from './skill-assessment/AssessmentHistory';
import { JOB_ACTIVITY_QUERY_KEY, getJobActivity } from '../../services/jobActivityService';
import { Loading } from '../../components/ui';
import { useTranslation } from '../../i18n';
import { JobPicker, jobPickerCopy } from './cv-job-fit/JobPicker';
import { JobDescription } from '../../components/jobs/JobContent';
import { ExperienceFit } from '../../components/jobs/ExperienceFit';
import { DeadlineFit } from '../../components/jobs/DeadlineFit';
import { canonicalSkill } from '../../utils/skillTools';
import { foldText } from '../../utils/textSearch';

const copy = {
  vi: {
    crumbGroup: 'Phát triển',
    crumbPage: 'Đánh giá kỹ năng',
    heroA: 'Đánh giá kỹ năng theo JD.',
    heroB: 'CV không bắt buộc.',
    introShort: 'Tìm công việc bạn nhắm tới hoặc dán thẳng JD. Hệ thống nhận diện kỹ năng trong JD, tạo câu hỏi đánh giá và lập lộ trình cho phần còn yếu.',
    sumNotPassed: `Chưa đạt mức ${SKILL_PASS_SCORE}`,
    sumPassed: `Đạt mức ${SKILL_PASS_SCORE}`,
    sumSkills: (d: number, n: number) => `${d} / ${n} kỹ năng`,
    hoursLeft: (h: number) => `${h} giờ còn lại`,
    newTest: 'Làm bài mới',
    resultTitle: 'Kết quả bài đánh giá',
    missingPoints: (n: number) => `Chưa đạt, còn thiếu ${n} điểm`,
    passedLine: 'Đã đạt mức yêu cầu',
    pathSummary: (n: number, h: number, d: number) => `${n} kỹ năng · ${h} giờ còn lại · Đã xong ${d}/${n}.`,
    noResShort: 'Chưa có tài liệu trong thư viện',
    afterShort: (names: string) => `Nên học sau: ${names}`,
    reasonScore: (s: number) => `Điểm bài đánh giá ${s}/100`,
    fitTitle: 'Xem độ phù hợp của CV với công việc này',
    fitSub: (t: string) => `So khớp CV với JD ${t} và nhận gợi ý sửa CV.`,
    title: 'Đánh giá kỹ năng.',
    titleLine: 'Theo JD, CV không bắt buộc.',
    intro: 'Chọn công việc bạn nhắm tới, và CV nếu bạn có. Hệ thống đối chiếu JD với CV, ra câu hỏi về đúng các kỹ năng đó, chấm điểm từng kỹ năng rồi lập lộ trình học cho phần còn yếu.',
    cvLabel: 'CV dùng để đánh giá (không bắt buộc)',
    cvNone: 'Không dùng CV, chỉ theo JD',
    cvWith: 'Câu hỏi và lộ trình dựa trên CV này đối chiếu với JD.',
    cvWithout: 'Câu hỏi và lộ trình chỉ dựa trên JD và hồ sơ nghề nghiệp.',
    withCv: (name: string) => `CV: ${name}`,
    pathNeedsTest: 'Khi dùng CV, cần làm xong bài đánh giá rồi mới lập lộ trình.',
    steps: ['Công việc mục tiêu', 'Bài đánh giá', 'Lộ trình học'],
    stepNone: 'Chưa có',
    jobTitle: 'Công việc mục tiêu',
    jobNote: 'Bài đánh giá dựa trên kỹ năng trong JD của công việc này.',
    jobLabel: 'Công việc',
    pickFirst: 'Chọn một công việc để bắt đầu.',
    recent: 'Đã đánh giá gần đây',
    recentEmpty: 'Chưa có bài nào.',
    skills: 'Kỹ năng trong JD',
    readJd: 'Đọc JD',
    hideJd: 'Thu gọn JD',
    moreJd: 'Xem thêm',
    lessJd: 'Thu gọn',
    viewJob: 'Chi tiết công việc',
    responsibilities: 'Bạn sẽ làm gì',
    requirements: 'Yêu cầu',
    testTitle: 'Bài đánh giá',
    testNote: `Câu hỏi trắc nghiệm do AI tạo từ JD. Kỹ năng dưới ${SKILL_PASS_SCORE} điểm sẽ vào lộ trình học.`,
    testIntro: 'Bài làm trên một trang riêng, mỗi lần một câu. Bạn có một quỹ thời gian chung cho cả bài, tính theo 1 phút 30 giây nhân với số câu hỏi.',
    testCost: 'Tạo bài dùng một lượt AI.',
    testStart: 'Bắt đầu đánh giá',
    testCreating: 'Đang tạo câu hỏi từ JD. Việc này có thể mất vài phút.',
    question: (cur: number, total: number) => `Câu ${cur} / ${total}`,
    prev: 'Câu trước',
    next: 'Câu tiếp',
    submit: 'Nộp bài',
    submitting: 'Đang chấm',
    answered: (n: number, total: number) => `Đã trả lời ${n}/${total}`,
    answerAll: 'Trả lời đủ các câu để nộp bài.',
    timeRemaining: 'Thời gian còn lại',
    quizTotalTime: 'Tổng thời gian',
    timeExpired: 'Đã hết giờ. Hệ thống chấm các câu trả lời đã lưu.',
    resultLabel: 'Điểm bài đánh giá',
    resultLine: (c: number, t: number) => `${c}/${t} câu đúng`,
    passMark: `Mức đạt ${SKILL_PASS_SCORE}`,
    bySkill: 'Theo từng kỹ năng',
    needPractice: 'Cần luyện thêm',
    passed: 'Đạt',
    review: 'Xem lại đáp án',
    hideReview: 'Ẩn đáp án',
    yourAnswer: 'Bạn chọn',
    correctAnswer: 'Đáp án đúng',
    noAnswer: 'Không trả lời',
    retake: 'Làm bài mới',
    doneAt: (d: string) => `Nộp ngày ${d}`,
    testDone: (score: number) => `${score}%`,
    testOpen: 'Đang làm dở',
    continueTest: 'Tiếp tục làm bài',
    openTestLine: 'Bạn có một bài đang làm dở. Bài làm trên một trang riêng, câu trả lời được lưu sau mỗi lần chọn.',
    openTestStats: (a: number, n: number, m: string) => `Đã trả lời ${a}/${n} câu · còn ${m}`,
    openTestExpired: (a: number, n: number) => `Đã trả lời ${a}/${n} câu · đã hết giờ, mở bài để nộp`,
    pathTitle: 'Lộ trình học',
    pathNote: 'Chỉ gồm kỹ năng bắt buộc của JD mà CV và hồ sơ chưa có, hoặc bài đánh giá dưới 70 điểm.',
    pathLocked: 'Làm xong bài đánh giá để lộ trình biết bạn yếu kỹ năng nào.',
    pathWithoutTest: 'Lập lộ trình không cần làm bài',
    pathWeak: (names: string) => `Kỹ năng cần cải thiện: ${names}.`,
    pathAllPass: 'Bạn đạt mọi kỹ năng trong bài. Lộ trình chỉ gồm kỹ năng bắt buộc mà hồ sơ chưa thể hiện.',
    pathCreate: 'Lập lộ trình học',
    pathCreating: 'Đang lập lộ trình học. Việc này có thể mất vài phút.',
    pathRebuild: 'Lập lại theo bài mới nhất',
    pathStale: 'Lộ trình này lập trước bài đánh giá mới nhất.',
    outdated: 'Hồ sơ hoặc bài đánh giá đã thay đổi sau khi lập lộ trình này.',
    pathEmpty: 'Chưa có nội dung học được xác định từ dữ liệu hiện tại. Điều này không xác nhận bạn đã đáp ứng toàn bộ JD; hãy kiểm tra các yêu cầu cần xác minh.',
    pathFallback: 'Gemini quá tải lúc tạo lộ trình. Nội dung ôn tập cơ bản được tạo từ các kỹ năng trong JD.',
    pathDone: (n: number, progress: number) => `${n} kỹ năng · ${progress}%`,
    hours: (h: number) => `${h} giờ`,
    progress: 'Tiến độ',
    totalTime: 'Thời gian ước tính',
    skillsCount: 'Kỹ năng cần học',
    status: { not_started: 'Chưa học', in_progress: 'Đang học', completed: 'Đã xong' } as Record<LearningPathNode['status'], string>,
    reason: { NEEDS_PRACTICE: 'Bài đánh giá dưới 70 điểm', MISSING_EVIDENCE: 'CV và hồ sơ chưa có', OPTIONAL_REVIEW: 'Ôn tập tùy chọn' },
    finishNode: 'Đánh dấu đã xong',
    resetNode: 'Bỏ đánh dấu',
    after: (names: string) => `Học sau: ${names}`,
    resources: (n: number) => `Tài liệu (${n})`,
    noResources: 'Chưa có tài liệu trong thư viện cho kỹ năng này.',
    free: 'Miễn phí',
    paid: 'Trả phí',
    loadError: 'Không tải được dữ liệu.',
    timeout: 'Quá thời gian chờ AI trả kết quả. Vui lòng thử lại sau.',
    network: 'Mất kết nối trong lúc xử lý. Kiểm tra kết nối rồi thử lại.',
    aiInvalid: 'AI chưa tạo được kết quả hợp lệ. Chưa có gì được lưu.',
    aiProvider: 'Nhà cung cấp AI không xử lý được yêu cầu. Vui lòng kiểm tra cấu hình model hoặc liên hệ quản trị viên.',
    fitLink: 'Xem độ phù hợp của CV với công việc này',
  },
  en: {
    crumbGroup: 'Growth',
    crumbPage: 'Skill assessment',
    heroA: 'Assess your skills against the job description.',
    heroB: 'CV optional.',
    introShort: 'Pick the job you are aiming for. We write questions on exactly the skills in the JD, score each skill and build a path for the weak ones.',
    sumNotPassed: `Below the ${SKILL_PASS_SCORE} pass mark`,
    sumPassed: `Passed the ${SKILL_PASS_SCORE} mark`,
    sumSkills: (d: number, n: number) => `${d} / ${n} skills`,
    hoursLeft: (h: number) => `${h} h left`,
    newTest: 'New assessment',
    resultTitle: 'Assessment result',
    missingPoints: (n: number) => `Not passed, ${n} points short`,
    passedLine: 'Pass mark reached',
    pathSummary: (n: number, h: number, d: number) => `${n} skills · ${h} h left · ${d}/${n} done.`,
    noResShort: 'No library resources yet',
    afterShort: (names: string) => `Learn after: ${names}`,
    reasonScore: (s: number) => `Assessment score ${s}/100`,
    fitTitle: 'See how your CV fits this job',
    fitSub: (t: string) => `Match your CV with the ${t} JD and get CV fixes.`,
    title: 'Skill assessment.',
    titleLine: 'From the JD, CV optional.',
    intro: 'Pick the job you are aiming for, and your CV if you have one. We compare the JD with the CV, write questions on exactly those skills, score each skill and build a learning path for the weak ones.',
    cvLabel: 'CV to assess with (optional)',
    cvNone: 'No CV, JD only',
    cvWith: 'Questions and the path use this CV against the JD.',
    cvWithout: 'Questions and the path use only the JD and your career profile.',
    withCv: (name: string) => `CV: ${name}`,
    pathNeedsTest: 'With a CV, finish the assessment before building the path.',
    steps: ['Target job', 'Assessment', 'Learning path'],
    stepNone: 'Not yet',
    jobTitle: 'Target job',
    jobNote: 'The assessment uses the skills in this job description.',
    jobLabel: 'Job',
    pickFirst: 'Pick a job to start.',
    recent: 'Recently assessed',
    recentEmpty: 'None yet.',
    skills: 'Skills in the JD',
    readJd: 'Read the JD',
    hideJd: 'Hide the JD',
    moreJd: 'Show more',
    lessJd: 'Show less',
    viewJob: 'Job details',
    responsibilities: 'What you will do',
    requirements: 'Requirements',
    testTitle: 'Assessment',
    testNote: `Multiple-choice questions written from the JD. Skills under ${SKILL_PASS_SCORE} go into the learning path.`,
    testIntro: 'The test opens on its own page, one question at a time. It has one shared time limit of 90 seconds multiplied by the number of questions.',
    testCost: 'Creating it uses one AI request.',
    testStart: 'Start assessment',
    testCreating: 'Writing questions from the JD. This can take a few minutes.',
    question: (cur: number, total: number) => `Question ${cur} of ${total}`,
    prev: 'Previous',
    next: 'Next',
    submit: 'Submit',
    submitting: 'Scoring',
    answered: (n: number, total: number) => `${n}/${total} answered`,
    answerAll: 'Answer every question to submit.',
    timeRemaining: 'Time remaining',
    quizTotalTime: 'Total time',
    timeExpired: 'Time is up. Your saved answers will be scored.',
    resultLabel: 'Assessment score',
    resultLine: (c: number, t: number) => `${c}/${t} correct`,
    passMark: `Pass mark ${SKILL_PASS_SCORE}`,
    bySkill: 'By skill',
    needPractice: 'Needs practice',
    passed: 'Passed',
    review: 'Review answers',
    hideReview: 'Hide answers',
    yourAnswer: 'Your answer',
    correctAnswer: 'Correct answer',
    noAnswer: 'No answer',
    retake: 'Take a new one',
    doneAt: (d: string) => `Submitted ${d}`,
    testDone: (score: number) => `${score}%`,
    testOpen: 'In progress',
    continueTest: 'Continue the test',
    openTestLine: 'You have a test in progress. It opens on its own page and every answer is saved as you pick it.',
    openTestStats: (a: number, n: number, m: string) => `${a}/${n} answered · ${m} left`,
    openTestExpired: (a: number, n: number) => `${a}/${n} answered · time is up, open it to submit`,
    pathTitle: 'Learning path',
    pathNote: 'Only the required JD skills missing from your CV and profile, or scored under 70 in the assessment.',
    pathLocked: 'Finish the assessment so the path knows which skills are weak.',
    pathWithoutTest: 'Build a path without the test',
    pathWeak: (names: string) => `Skills to improve: ${names}.`,
    pathAllPass: 'You passed every skill in the test. The path only covers required skills your profile does not show.',
    pathCreate: 'Build learning path',
    pathCreating: 'Building your learning path. This can take a few minutes.',
    pathRebuild: 'Rebuild from the latest test',
    pathStale: 'This path was built before your latest assessment.',
    outdated: 'Your profile or assessment changed after this path was built.',
    pathEmpty: 'No learning items were identified from the current evidence. This does not confirm that you meet the entire JD; review requirements needing verification.',
    pathFallback: 'Gemini was at capacity when this basic practice roadmap was created from the job description.',
    pathDone: (n: number, progress: number) => `${n} skills · ${progress}%`,
    hours: (h: number) => `${h} h`,
    progress: 'Progress',
    totalTime: 'Estimated time',
    skillsCount: 'Skills to learn',
    status: { not_started: 'Not started', in_progress: 'Learning', completed: 'Done' } as Record<LearningPathNode['status'], string>,
    reason: { NEEDS_PRACTICE: 'Assessment under 70', MISSING_EVIDENCE: 'Not in CV or profile', OPTIONAL_REVIEW: 'Optional practice' },
    finishNode: 'Mark as done',
    resetNode: 'Undo',
    after: (names: string) => `After: ${names}`,
    resources: (n: number) => `Resources (${n})`,
    noResources: 'No library resources for this skill yet.',
    free: 'Free',
    paid: 'Paid',
    loadError: 'Could not load data.',
    timeout: 'The AI request timed out. Please try again later.',
    network: 'The connection was lost while processing. Check your connection and try again.',
    aiInvalid: 'AI could not complete a valid result. Nothing was saved.',
    aiProvider: 'The AI provider could not process the request. Please check model configuration or contact an administrator.',
    fitLink: 'See how your CV fits this job',
  },
};

const testInfoIcons = [ClipboardList, Clock, Target];

export type Copy = typeof copy.vi;
/** Câu chữ dùng chung với trang Lộ trình học (PathView, ErrorLine…). */
export const skillPathCopy = copy;

const textLink =
  'inline-flex items-center gap-1 border-b border-current pb-px text-sm transition-colors duration-150 hover:text-brand cursor-pointer disabled:pointer-events-none disabled:opacity-40';

// Nút hành động chính màu xanh lá như bản thiết kế luồng từng bước.
const primaryButton =
  'inline-flex min-h-11 items-center justify-center gap-3 rounded-full bg-[#256b42] px-6 py-2.5 text-sm font-medium text-white transition-colors duration-150 hover:bg-[#1c5534] disabled:pointer-events-none disabled:opacity-50 cursor-pointer';

const outlineButton =
  'inline-flex min-h-11 items-center justify-center gap-2 rounded-full border border-slate-400 px-5 py-2.5 text-sm text-ink transition-colors duration-150 hover:border-ink cursor-pointer';

const pad2 = (n: number) => String(n).padStart(2, '0');

function formatDay(iso: string | undefined, vi: boolean) {
  if (!iso) return '';
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString(vi ? 'vi-VN' : 'en-GB');
}

export function Section({ id, index, title, note, action, children }: { id: string; index: string; title: string; note?: string; action?: ReactNode; children: ReactNode }) {
  return (
    <section id={id} className="mt-[clamp(3rem,6vw,4.5rem)] scroll-mt-6">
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
      {children}
    </section>
  );
}

export function Working({ text }: { text: string }) {
  return (
    <p role="status" className="flex items-center gap-2 border-b border-border py-6 text-[15px] text-ink">
      <Loader2 size={15} className="animate-spin text-brand" aria-hidden="true" />
      {text}
    </p>
  );
}

export function ErrorLine({ error, c }: { error: unknown; c: Copy }) {
  if (!error) return null;
  // Bước gọi AI dài: tách lỗi hết giờ chờ và lỗi mất kết nối giữa chừng cho dễ tìm nguyên nhân.
  const providerFailure = isAxiosError(error)
    && /AI provider/i.test(String((error.response?.data as { detail?: string } | undefined)?.detail ?? ''));
  const message = !isAxiosError(error)
    ? authErrorMessage(error, c.loadError)
    : !error.response
      ? error.code === 'ECONNABORTED'
        ? c.timeout
        : c.network
      : error.response.status === 502
        ? providerFailure ? c.aiProvider : c.aiInvalid
        : authErrorMessage(error, c.loadError);
  return <p className="mt-3 text-[13px] leading-6 text-danger">{message}</p>;
}

export function Muted({ children }: { children: ReactNode }) {
  return <p className="border-b border-border py-6 text-[15px] leading-7 text-slate-500">{children}</p>;
}

export function RoadmapBuildError({ error, c, vi }: { error: unknown; c: Copy; vi: boolean }) {
  const status = isAxiosError(error) ? error.response?.status : undefined;
  if (status !== 402 && status !== 429) return <ErrorLine error={error} c={c} />;
  return (
    <div role="alert" className="mt-3 text-[13px] leading-6">
      <p className="text-danger">{status === 402
        ? (vi ? 'Bạn cần gói AI trả phí hoặc đủ token đã mua để tạo lộ trình.' : 'A paid AI plan or enough purchased tokens are required to create a roadmap.')
        : (vi ? 'Bạn đã hết hạn mức AI khả dụng để tạo lộ trình.' : 'You have reached your available AI quota for roadmaps.')}</p>
      <Link to="/candidate/subscription" className={textLink}>{vi ? 'Xem gói AI và nạp token' : 'View AI plans and top up'}</Link>
    </div>
  );
}

// ─── Assessment ─────────────────────────────────────────────────────────────

/** Bài đang làm dở: chỉ tóm tắt, việc làm bài diễn ra ở trang riêng. */
function OpenTest({ session, c }: { session: JdAssessment; c: Copy }) {
  const answered = session.questions.filter((q) => session.answers[q.id]).length;
  const total = session.questions.length;
  const deadline = Date.parse(session.expiresAt);
  const left = Number.isFinite(deadline) ? Math.max(0, Math.ceil((deadline - Date.now()) / 1000)) : session.timeLimitSeconds;
  const time = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`;
  return (
    <div className="flex flex-col gap-4 border-b border-border py-6 sm:flex-row sm:items-center sm:justify-between">
      <div>
        <p className="max-w-xl text-[15px] leading-7 text-ink">{c.openTestLine}</p>
        <p className="mt-1 text-[13px] tabular-nums text-slate-500">{left > 0 ? c.openTestStats(answered, total, time) : c.openTestExpired(answered, total)}</p>
      </div>
      <Link to={skillTestHref(session.id)} className={`${primaryButton} shrink-0`}>
        {c.continueTest}
        <ArrowRight size={15} aria-hidden="true" />
      </Link>
    </div>
  );
}

export function AssessmentResult({ session, c, vi, reviewOpen }: { session: JdAssessment; c: Copy; vi: boolean; reviewOpen: boolean }) {
  const queryClient = useQueryClient();
  const confirmLevel = useMutation({
    mutationFn: (skill: string) => confirmAssessmentSkillLevel(session.id, skill),
    onSuccess: (updated) => {
      queryClient.setQueryData(['jdAssessment', 'session', session.id], updated);
      if (updated.jobId) queryClient.setQueryData(['jdAssessment', updated.jobId, updated.resumeId || ''], updated);
      void queryClient.invalidateQueries({ queryKey: ['profile'] });
      void queryClient.invalidateQueries({ queryKey: ['jdAssessment'] });
      void queryClient.invalidateQueries({ queryKey: ['learningPath'] });
    },
  });
  const skills = [...session.skillScores].sort((a, b) => a.score - b.score);
  const evidence = session.skillEvidence ?? [];
  const evidenceLabels: Record<string, string> = vi ? {
    NOT_ASSESSED: 'Chưa đánh giá', SUPPORTING_ONLY: 'Chỉ có bằng chứng hỗ trợ',
    INSUFFICIENT_EVIDENCE: 'Chưa đủ bằng chứng', LIMITED_EVIDENCE: 'Bằng chứng sơ bộ',
    SUFFICIENT_EVIDENCE: 'Có bằng chứng đánh giá', REQUIREMENT_UNKNOWN: 'JD chưa xác định level',
    BELOW_REQUIREMENT: 'Dưới yêu cầu', MEETS_REQUIREMENT: 'Đáp ứng yêu cầu', EXCEEDS_REQUIREMENT: 'Vượt yêu cầu',
  } : {
    NOT_ASSESSED: 'Not assessed', SUPPORTING_ONLY: 'Supporting evidence only',
    INSUFFICIENT_EVIDENCE: 'Insufficient evidence', LIMITED_EVIDENCE: 'Preliminary evidence',
    SUFFICIENT_EVIDENCE: 'Evidence available', REQUIREMENT_UNKNOWN: 'JD level unspecified',
    BELOW_REQUIREMENT: 'Below requirement', MEETS_REQUIREMENT: 'Meets requirement', EXCEEDS_REQUIREMENT: 'Exceeds requirement',
  };
  return (
    <div className="pt-6">
      {session.coverage && <p className="mb-4 text-sm text-slate-600">
        {vi ? 'Phủ trực tiếp' : 'Direct coverage'} {session.coverage.direct}/{session.coverage.total} ·{' '}
        {vi ? 'Bắt buộc' : 'Mandatory'} {session.coverage.mandatoryDirect}/{session.coverage.mandatory} ·{' '}
        {vi ? 'Chỉ hỗ trợ' : 'Supporting only'} {session.coverage.supporting} ·{' '}
        {vi ? 'Chưa đánh giá' : 'Unassessed'} {session.coverage.unassessed}
      </p>}
      <div className="grid gap-x-[clamp(2rem,5vw,4.5rem)] gap-y-6 md:grid-cols-[minmax(0,13rem)_minmax(0,1fr)]">
        <div>
          <p className={`text-[clamp(3.5rem,7vw,5.25rem)] font-normal leading-none tracking-[-0.04em] tabular-nums text-ink`}>
            {session.score}%
          </p>
          <p className="mt-4 text-[13px] text-slate-700">
            {c.resultLine(session.correct, session.total)}
          </p>
          {session.submittedAt && <p className="mt-1 text-[12px] text-slate-500">{c.doneAt(formatDay(session.submittedAt, vi))}</p>}
        </div>
        <ul className="border-t border-border md:border-t-0">
          {evidence.map((item) => (
            <li key={item.skill} className="border-b border-border py-3 text-sm">
              <p className="font-medium text-ink">{item.skill}</p>
              <p className="text-slate-600">
                {vi ? 'JD yêu cầu' : 'JD target'} {item.required ? 'L' + item.required : '—'} ·{' '}
                {vi ? 'Ước tính' : 'Estimated'} {item.estimated ? 'L' + item.estimated : '—'} ·{' '}
                {vi ? 'Xác nhận' : 'Confirmed'} {item.confirmed ? 'L' + item.confirmed : '—'}
              </p>
              <p className="text-slate-600">
                {item.direct > 0 && <>{vi ? 'Trực tiếp' : 'Direct'} {item.correct}/{item.direct} · </>}
                {item.supporting > 0 && <>{vi ? 'Hỗ trợ' : 'Supporting'} {item.supportingCorrect}/{item.supporting} · </>}
                {evidenceLabels[item.status]}
                {item.match !== item.status && <> · {evidenceLabels[item.match]}</>}
                {item.alternative && <> · {vi ? 'Phương án thay thế trong JD' : 'JD alternative'}</>}
              </p>
            </li>
          ))}
          {skills.map((s) => {
            if (evidence.length > 0 && s.profileStatus !== 'KEPT_HIGHER') return null;
            return (
              <li key={s.skill} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-6 gap-y-2 border-b border-border py-3 sm:grid-cols-[minmax(7rem,9rem)_minmax(0,1fr)_minmax(8rem,auto)]">
                <span className="truncate text-[15px] text-ink">{s.skill}</span>
                <span className="order-3 col-span-2 h-[2px] w-full bg-slate-200 sm:order-none sm:col-span-1">
                  <span className={`block h-full bg-slate-400`} style={{ width: `${Math.max(s.score, 1)}%` }} />
                </span>
                <span className={`text-right text-[13px] tabular-nums text-slate-600`}>
                  {s.correct}/{s.total}
                  {s.assessedLevel != null && s.assessedLevel > 0 ? <span className="block">L{s.assessedLevel}</span> : (
                    <span className="block text-slate-600">
                      {vi ? 'Chưa đủ dữ liệu để xếp mức' : 'Insufficient evidence to assign a level'}
                    </span>
                  )}
                  {s.profileStatus === 'APPLIED' && <span className="block text-slate-600">
                    {vi ? 'Đã cập nhật hồ sơ' : 'Added to profile'}
                  </span>}
                  {s.profileStatus === 'KEPT_HIGHER' && <span className="block text-slate-600">
                    {vi ? 'Hồ sơ giữ mức hiện tại' : 'Current profile level retained'}
                  </span>}
                  {s.previousProfileLevel != null && s.profileStatus === 'KEPT_HIGHER' && (
                    <button type="button" disabled={confirmLevel.isPending} className="text-brand underline"
                      onClick={async () => {
                        const message = vi
                          ? `Đổi mức ${s.skill} trong hồ sơ từ L${s.previousProfileLevel} xuống L${s.assessedLevel}?`
                          : `Lower ${s.skill} on your profile from L${s.previousProfileLevel} to L${s.assessedLevel}?`;
                        if (await dialogs.confirm(message)) confirmLevel.mutate(s.skill);
                      }}>{vi ? 'Dùng mức từ bài test' : 'Use assessed level'}</button>
                  )}
                </span>
              </li>
            );
          })}
        </ul>
      </div>
      {confirmLevel.isError && <p role="alert" className="mt-3 text-sm text-danger">
        {authErrorMessage(confirmLevel.error, vi ? 'Không cập nhật được mức kỹ năng.' : 'Could not update the skill level.')}
      </p>}

      {reviewOpen && (
        <ol className="mt-8 border-t border-border">
          {session.questions.map((q, i) => {
            const picked = session.answers[q.id];
            const right = !!picked && picked === q.correctOptionId;
            return (
              <li key={q.id} className="grid grid-cols-[2.25rem_minmax(0,1fr)] gap-x-3 border-b border-border py-4">
                <span className="pt-0.5 text-xs tabular-nums text-slate-500">{pad2(i + 1)}</span>
                <div className="min-w-0">
                  <p className={`text-[12px] ${right ? 'text-brand' : 'text-danger'}`}>{q.topic}</p>
                  <p className="mt-1 text-[15px] leading-7 text-ink">{q.text}</p>
                  <dl className="mt-1.5 space-y-1 text-[13px] leading-6">
                    <div className="flex flex-wrap gap-x-2">
                      <dt className="text-slate-500">{c.yourAnswer}:</dt>
                      <dd className={right ? 'text-brand' : 'text-danger'}>{q.options.filter((o) => picked?.includes(o.id)).map((o) => o.text).join(' · ') || c.noAnswer}</dd>
                    </div>
                    <div className="flex flex-wrap gap-x-2">
                      <dt className="text-slate-500">{c.correctAnswer}:</dt>
                      <dd className="text-ink">{q.options.filter((o) => q.correctOptionId.includes(o.id)).map((o) => o.text).join(' · ')}</dd>
                    </div>
                  </dl>
                  {q.explanation && <p className="mt-2 max-w-[44rem] border-l border-brand pl-4 text-sm leading-7 text-slate-700">{q.explanation}</p>}
                </div>
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
}

// ─── Learning path ──────────────────────────────────────────────────────────

function ResourceList({ resources, c }: { resources: LearningResource[]; c: Copy }) {
  if (resources.length === 0) return <p className="mt-3 text-[13px] text-slate-500">{c.noResources}</p>;
  return (
    <ul className="mt-3 border-t border-border">
      {resources.map((r) => (
        <li key={r.id}>
          <a href={r.url} target="_blank" rel="noopener noreferrer" className="group flex items-baseline justify-between gap-4 border-b border-border py-3">
            <span className="min-w-0">
              <span className="block truncate text-[15px] text-ink transition-colors group-hover:text-brand">{r.title}</span>
              <span className="mt-0.5 block text-[12px] text-slate-500">{[r.provider, r.duration, r.isFree ? c.free : c.paid].filter(Boolean).join(' · ')}</span>
            </span>
            <ArrowUpRight size={15} aria-hidden="true" className="shrink-0 text-slate-400 group-hover:text-brand" />
          </a>
        </li>
      ))}
    </ul>
  );
}

function NodeRow({ node, index, path, c, onStatus, busy }: { node: LearningPathNode; index: number; path: LearningPath; c: Copy; onStatus: (status: LearningPathNode['status']) => void; busy: boolean }) {
  const [open, setOpen] = useState(false);
  const gap = path.missing.find((m) => m.skill.toLowerCase() === node.skill.toLowerCase());
  const after = node.prerequisiteIds.map((id) => path.nodes.find((n) => n.id === id)?.skill).filter(Boolean).join(', ');
  const done = node.status === 'completed';
  const reason = gap
    ? gap.status === 'NEEDS_PRACTICE' && gap.score !== undefined
      ? c.reasonScore(gap.score)
      : c.reason[gap.status]
    : '';
  const action = `${textLink} whitespace-nowrap text-[13px]`;
  return (
    <li className="grid grid-cols-[2.25rem_minmax(0,1fr)] gap-x-3 border-b border-border py-6 sm:grid-cols-[2.5rem_minmax(0,1fr)_auto]">
      <span className={`pt-1.5 text-xs tabular-nums ${done ? 'text-brand' : 'text-slate-500'}`}>{done ? <Check size={13} aria-label={c.status.completed} /> : pad2(index + 1)}</span>
      <div className="min-w-0">
        <h3 className={`text-[clamp(1.0625rem,1.5vw,1.25rem)] font-normal ${done ? 'text-brand' : 'text-ink'}`}>{node.skill}</h3>
        {gap?.status === 'OPTIONAL_REVIEW' && <p className="mt-1 text-xs text-slate-600">{c.reason.OPTIONAL_REVIEW}</p>}
        {node.description && <p className="mt-1.5 max-w-[42rem] text-[15px] leading-7 text-slate-700">{node.description}</p>}
        {after && <p className="mt-1.5 text-[13px] text-slate-500">{c.afterShort(after)}</p>}
        <p className="mt-3 flex flex-wrap items-baseline gap-x-5 gap-y-2">
          {node.status === 'in_progress' && <span className="text-[13px] text-ink">{c.status.in_progress}</span>}
          {node.resources.length > 0 ? (
            <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} className={`${action} text-ink`}>
              {c.resources(node.resources.length)}
            </button>
          ) : (
            <span className="text-[13px] text-slate-500">{c.noResShort}</span>
          )}
          {!done ? (
            <button type="button" disabled={busy} onClick={() => onStatus('completed')} className={`${action} text-ink`}>
              {c.finishNode}
            </button>
          ) : (
            <button type="button" disabled={busy} onClick={() => onStatus('not_started')} className={`${action} text-slate-600`}>
              {c.resetNode}
            </button>
          )}
        </p>
        {open && <ResourceList resources={node.resources} c={c} />}
      </div>
      <p className="col-start-2 mt-2 text-[13px] text-slate-500 sm:col-start-3 sm:mt-1 sm:text-right">
        {[node.hours > 0 ? c.hours(node.hours) : '', ''].filter(Boolean).join('')}
        {reason && gap?.status !== 'OPTIONAL_REVIEW' && (
          <span className={gap?.status === 'NEEDS_PRACTICE' ? 'text-danger' : ''}>
            {node.hours > 0 ? ' · ' : ''}
            {reason}
          </span>
        )}
      </p>
    </li>
  );
}

const hoursLeftOf = (path: LearningPath) => path.nodes.filter((n) => n.status !== 'completed').reduce((sum, n) => sum + n.hours, 0);

export function SkillEvidence({ path }: { path: LearningPath }) {
  const { isVietnamese } = useTranslation();
  return <>
            {path.gapAnalysisVersion === 'jd-skills-v3' && <details className="mt-4 border-b border-border pb-4" open>
              <summary className="cursor-pointer text-sm">{isVietnamese ? `Đối chiếu ${path.skillStates.length} kỹ năng JD · ${path.nodes.length} nội dung học` : `${path.skillStates.length} JD skills reviewed · ${path.nodes.length} learning items`}</summary>
              <p className="mt-2 text-xs text-slate-600">{isVietnamese ? 'Đề xuất các kỹ năng JD chưa có trong hồ sơ hoặc bài đánh giá chưa đạt. Kỹ năng ưu tiên và lựa chọn thay thế không đồng nghĩa bắt buộc học tất cả.' : 'Recommend JD skills absent from the profile or below the assessment threshold. Optional skills and alternatives remain optional.'}</p>
              <ul className="mt-3 space-y-2 text-sm">
                {path.skillStates.map((skill) => <li key={skill.skill}>
                  <span className="font-medium">{skill.skill}</span> · {isVietnamese ? ({ SATISFIED: 'Đạt ngưỡng bài đánh giá', MISSING: 'Đề xuất học', NEEDS_IMPROVEMENT: 'Cần cải thiện', DECLARED: 'Đã khai trong hồ sơ', UNVERIFIED: 'Chưa xác minh' })[skill.status] : skill.status}
                  {' · '}{isVietnamese ? skill.priority === 'REQUIRED' ? 'Bắt buộc' : skill.priority === 'OPTIONAL' ? 'Ưu tiên / tùy chọn' : 'Kỹ năng liên quan JD' : skill.priority}
                </li>)}
              </ul>
            </details>}
  </>;
}

export function PathView({ path, c, busy, onStatus }: { path: LearningPath; c: Copy; busy: boolean; onStatus: (nodeId: string, status: LearningPathNode['status']) => void }) {
  if (path.nodes.length === 0) return <><SkillEvidence path={path} /><p className="border-b border-border py-6 text-[15px] leading-7 text-slate-700">{c.pathEmpty}</p></>;
  const doneNodes = path.nodes.filter((n) => n.status === 'completed').length;
  return (
    <>
      <SkillEvidence path={path} />
      {path.generationSource === 'CATALOG_FALLBACK' && <p className="pt-4 text-sm text-slate-600">{c.pathFallback}</p>}
      <p className="pt-4 text-[13px] leading-6 text-slate-600">
        <span className="text-ink">{c.pathSummary(path.nodes.length, hoursLeftOf(path), doneNodes)}</span> {c.pathNote}
      </p>
      <ol className="mt-2">
        {path.nodes.map((node, i) => (
          <NodeRow key={node.id} node={node} index={i} path={path} c={c} busy={busy} onStatus={(status) => onStatus(node.id, status)} />
        ))}
      </ol>
    </>
  );
}

// ─── Page ───────────────────────────────────────────────────────────────────

/** Mỗi bước của luồng là một trang riêng: /candidate/skill-assessment[/result|/test-result|/learning-path]. Bài kiểm tra ở /test/:id. */
type FlowStep = 'goal' | 'result' | 'test-result' | 'learning-path';
const FLOW_STEPS: FlowStep[] = ['goal', 'result', 'test-result', 'learning-path'];
const isFlowStep = (value: string | undefined): value is FlowStep => !!value && (FLOW_STEPS as string[]).includes(value);

const flowCopy = {
  vi: {
    steps: ['Mục tiêu công việc', 'Kết quả đánh giá', 'Bài kiểm tra', 'Kết quả bài kiểm tra', 'Lộ trình học'],
    stepsLabel: 'Các bước đánh giá kỹ năng',
    goalA: 'Bạn đang nhắm tới công việc nào?',
    goalB: 'Chọn công việc, CV không bắt buộc.',
    goalIntro: 'Hệ thống đối chiếu JD với CV của bạn, cho biết kỹ năng nào đã có và còn thiếu. Bài kiểm tra ở bước sau dựa trên kết quả này.',
    assess: 'Đánh giá kỹ năng',
    assessHint: 'Đối chiếu JD với CV đã chọn. Bước này chưa tạo bài kiểm tra.',
    recent: 'Gần đây',
    savedEmpty: 'Chưa có lộ trình nào. Chọn “Dán JD trực tiếp” ở trên để tạo lộ trình cho công việc chưa có trong hệ thống.',
    changeJob: 'Đổi công việc',
    resultA: 'Kết quả đánh giá kỹ năng.',
    pastedJd: 'JD đã dán',
    cvMatch: (m: number, n: number) => `CV khớp với JD · ${m}/${n} kỹ năng`,
    jdOnly: (n: number) => `${n} kỹ năng trong JD · chưa so với CV`,
    testBlockTitle: 'Kiểm tra lại bằng một bài đánh giá',
    testBlockBody: (n: number) => n > 0
      ? `Câu hỏi bám theo kỹ năng của JD, chú ý ${n} kỹ năng chưa thấy trong CV. Bài làm trên một trang riêng.`
      : 'Câu hỏi bám theo kỹ năng của JD. Bài làm trên một trang riêng.',
    takeTest: 'Làm bài đánh giá',
    doneTestLine: (score: number) => `Bạn đã làm bài cho công việc này: ${score}%.`,
    viewTestResult: 'Xem kết quả bài kiểm tra',
    skipToPath: 'Bỏ qua bài kiểm tra, lập lộ trình luôn',
    needTarget: 'Chưa chọn công việc hoặc JD.',
    backToGoal: 'Quay lại bước 01',
    testResultA: 'Kết quả bài kiểm tra.',
    noTestYet: 'Chưa có bài kiểm tra nào đã nộp cho công việc này.',
    backToResult: 'Về kết quả đánh giá',
    pathWillHave: 'Lộ trình học sẽ gồm',
    pathAllPassShort: 'Bạn đạt mọi kỹ năng trong bài. Lộ trình sẽ chỉ gồm kỹ năng bắt buộc mà hồ sơ chưa thể hiện.',
    viewPath: 'Xem lộ trình học',
    pathA: 'Lộ trình học của bạn.',
    basedOn: 'Lộ trình này dựa trên',
    basedTest: (score: number, d: string) => `Bài kiểm tra ${score}%${d ? ` · ${d}` : ''}`,
    basedNoTest: 'Chưa làm bài kiểm tra',
    otherJob: 'Đánh giá công việc khác',
    backToTestResult: 'Xem lại kết quả bài kiểm tra',
    cost: 'Dùng một lượt AI. Có thể mất vài phút.',
  },
  en: {
    steps: ['Target job', 'Skill result', 'Assessment', 'Assessment result', 'Learning path'],
    stepsLabel: 'Skill assessment steps',
    goalA: 'Which job are you aiming for?',
    goalB: 'Pick a job, CV optional.',
    goalIntro: 'We compare the JD with your CV and show which skills you have and which are missing. The assessment in a later step builds on this result.',
    assess: 'Assess skills',
    assessHint: 'Compares the JD with the selected CV. No assessment is created yet.',
    recent: 'Recent',
    savedEmpty: 'No saved paths yet. Use “Paste a JD” above to build a path for a job that is not listed.',
    changeJob: 'Change job',
    resultA: 'Skill assessment result.',
    pastedJd: 'Pasted JD',
    cvMatch: (m: number, n: number) => `CV matches the JD · ${m}/${n} skills`,
    jdOnly: (n: number) => `${n} skills in the JD · not compared with a CV`,
    testBlockTitle: 'Check it with an assessment',
    testBlockBody: (n: number) => n > 0
      ? `Questions follow the JD skills, focusing on ${n} skills not found in your CV. The test opens on its own page.`
      : 'Questions follow the JD skills. The test opens on its own page.',
    takeTest: 'Take the assessment',
    doneTestLine: (score: number) => `You already took an assessment for this job: ${score}%.`,
    viewTestResult: 'View assessment result',
    skipToPath: 'Skip the assessment and build a path',
    needTarget: 'No job or JD selected yet.',
    backToGoal: 'Back to step 01',
    testResultA: 'Assessment result.',
    noTestYet: 'No submitted assessment for this job yet.',
    backToResult: 'Back to skill result',
    pathWillHave: 'The learning path will cover',
    pathAllPassShort: 'You passed every skill in the test. The path will only cover required skills your profile does not show yet.',
    viewPath: 'View learning path',
    pathA: 'Your learning path.',
    basedOn: 'This path is based on',
    basedTest: (score: number, d: string) => `Assessment ${score}%${d ? ` · ${d}` : ''}`,
    basedNoTest: 'No assessment taken',
    otherJob: 'Assess another job',
    backToTestResult: 'Back to assessment result',
    cost: 'Uses one AI request. It can take a few minutes.',
  },
};

/** Thanh 5 bước; bước đã qua bấm được để quay lại. */
function FlowSteps({ current, labels, label, links }: { current: number; labels: string[]; label: string; links: (string | undefined)[] }) {
  return (
    <ol aria-label={label} className="mt-6 grid grid-cols-5 gap-2 overflow-x-auto sm:gap-3">
      {labels.map((title, i) => {
        const state = i < current ? 'done' : i === current ? 'current' : 'todo';
        const body = (
          <>
            <span className="tabular-nums">{state === 'done' ? <Check size={12} className="inline align-[-1px]" aria-hidden="true" /> : pad2(i + 1)}</span>{' '}
            <span className="hidden sm:inline">{title}</span>
          </>
        );
        const cls = `block border-t-2 pt-2 text-[12px] leading-5 sm:text-[13px] ${
          state === 'todo' ? 'border-slate-300 text-slate-500' : state === 'current' ? 'border-brand font-medium text-ink' : 'border-brand text-brand'
        }`;
        const to = state === 'done' ? links[i] : undefined;
        return (
          <li key={title} aria-current={state === 'current' ? 'step' : undefined} className="min-w-[3rem]">
            {to ? <Link to={to} className={`${cls} transition-colors hover:text-ink`}>{body}</Link> : <span className={cls}>{body}</span>}
            <span className="sr-only sm:hidden">{title}</span>
          </li>
        );
      })}
    </ol>
  );
}

function PageHead({ a, b, side }: { a: string; b?: string; side?: ReactNode }) {
  return (
    <header className="mt-8 flex flex-wrap items-end justify-between gap-x-10 gap-y-4">
      <h1 className="min-w-0 flex-[999_1_26rem] text-[clamp(2rem,3.4vw,3rem)] font-normal leading-[1.12] tracking-[-0.035em] text-ink">
        {a}
        {b && <span className="block text-slate-500">{b}</span>}
      </h1>
      {side && <div className="flex-[1_1_12rem] sm:text-right">{side}</div>}
    </header>
  );
}

/** Đánh giá kỹ năng theo JD của một công việc (kèm CV nếu có), rồi lập lộ trình học cho kỹ năng còn yếu. */
export default function SkillAssessmentPage() {
  const { isVietnamese } = useTranslation();
  const c = isVietnamese ? copy.vi : copy.en;
  const fc = isVietnamese ? flowCopy.vi : flowCopy.en;
  const pickerCopy = isVietnamese ? jobPickerCopy.vi : jobPickerCopy.en;
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const { step: stepParam } = useParams();
  const step: FlowStep = isFlowStep(stepParam) ? stepParam : 'goal';
  const [searchParams, setSearchParams] = useSearchParams();
  const jobId = searchParams.get('jobId') ?? '';
  const cvParam = searchParams.get('cvId') ?? '';
  const [jdOpen, setJdOpen] = useState(false);
  const historySessionId = searchParams.get('assessmentSessionId') ?? '';
  const [reviewOpen, setReviewOpen] = useState(false);
  const pastedSessionId = searchParams.get('pastedSessionId') ?? '';
  const [pasteSelected, setPastedMode] = useState(false);
  const selectedSessionId = historySessionId || pastedSessionId;
  const pastedMode = selectedSessionId ? !jobId : pasteSelected;
  const savedRoadmapId = pastedMode && selectedSessionId ? searchParams.get('roadmapId') ?? '' : '';
  const [pastedJd, setPastedJd] = useState('');
  const pastedValid = pastedJd.trim().length >= 30;
  const targetHint = pastedMode ? (isVietnamese ? 'Dán nội dung JD để bắt đầu.' : 'Paste the JD to get started.') : c.pickFirst;

  // Chỉ CV đã xác nhận (READY) mới dùng được cho bài đánh giá; không có CV thì ẩn ô chọn CV.
  const resumesQuery = useQuery({ queryKey: ['resumes'], queryFn: getResumes });
  const readyCvs = (resumesQuery.data ?? []).filter((r) => r.status === 'Ready');
  const cvsLoaded = !resumesQuery.isPending;
  const defaultCv = readyCvs.find((r) => r.isDefault) ?? readyCvs[0];
  const cvId = cvParam === 'none' ? '' : readyCvs.some((r) => r.id === cvParam) ? cvParam : (defaultCv?.id ?? '');

  const jobsQuery = useQuery({ queryKey: ['jobs'], queryFn: () => getJobs() });
  const { data: activity } = useQuery({ queryKey: JOB_ACTIVITY_QUERY_KEY, queryFn: getJobActivity });
  const { data: job } = useQuery({ queryKey: ['job', jobId], queryFn: () => getJobById(jobId), enabled: !!jobId });

  const proficiencyPreview = useMutation({
    mutationKey: AI_QUEUE_MUTATION, mutationFn: analyzeJdSkillProficiency });
  const previewIsCurrent = proficiencyPreview.variables === pastedJd.trim();

  const selectedCv = useQuery({
    queryKey: ['resume', cvId],
    queryFn: () => getResumeById(cvId),
    enabled: !!cvId && (pastedMode || !!job),
  });

  const skillProficiency = pastedMode
    ? (previewIsCurrent ? proficiencyPreview.data : undefined)
    : job?.skillProficiencyAnalysis;
  const proficiencyRows = skillProficiency?.results ?? [];
  const jdLevels = new Map(proficiencyRows.map((skill) => [normSkill(skill.skill_name), skill.required_level]));
  const jdLevelLabel = (name: string) => {
    const level = jdLevels.get(normSkill(name));
    const levelLabel = level == null
      ? (isVietnamese ? 'Chưa xác định mức JD' : 'JD level unavailable')
      : `${isVietnamese ? 'Mức JD' : 'JD level'} · L${level}`;
    const option = deepOptions.find((skill) => normSkill(skill.skill_name) === normSkill(name));
    const requirement = requirementLabel(option);
    return requirement ? `${requirement} · ${levelLabel}` : levelLabel;
  };
  const analyzedSkillNames = new Set(proficiencyRows.map((skill) => normSkill(skill.skill_name)));
  const unassessedJobSkills = !pastedMode && job
    ? job.skills.filter((name) => !analyzedSkillNames.has(normSkill(name)))
    : [];

  const contextKey = pastedMode && selectedSessionId ? ['pasted-session', selectedSessionId] : pastedMode ? ['pasted', pastedJd] : [jobId];
  const testKey = ['jdAssessment', ...contextKey, cvId];
  const pathKey = pastedMode && selectedSessionId
    ? ['learningPath', 'pasted-session', selectedSessionId, savedRoadmapId]
    : ['learningPath', ...contextKey, cvId];
  const [budgetChoice, setBudgetChoice] = useState<{ target: string; config: AssessmentConfiguration; mode?: string }>();
  const [deepChoice, setDeepChoice] = useState<{ target: string; skills: string[] }>();
  const budgetTarget = pastedMode ? pastedJd.trim() : jobId;
  const chosenBudget = budgetChoice?.target === budgetTarget ? budgetChoice.config : undefined;
  const budgetQuery = useQuery({
    queryKey: ['assessmentBudget', budgetTarget, pastedMode, chosenBudget],
    queryFn: () => getAssessmentBudget(jobId, pastedMode ? { jdText: pastedJd.trim() } : undefined, chosenBudget),
    enabled: pastedMode ? pastedValid : !!jobId,
    retry: false,
  });
  const budget = budgetQuery.data;
  const foundationLabel = isVietnamese ? 'Kiến thức nền' : 'Foundation';
  const practicalLabel = isVietnamese ? 'Vận dụng' : 'Practical';
  const isDeep = deepChoice?.target === budgetTarget;
  const deepOptions = budget?.deep_skill_options ?? [];
  const requirementLabel = (skill?: (typeof deepOptions)[number]) => {
    if (skill?.priority == null) return undefined;
    if (skill.priority <= 2) return isVietnamese ? 'Bắt buộc' : 'Required';
    if (skill.mandatory_alternative) return isVietnamese ? 'Lựa chọn thay thế cho yêu cầu bắt buộc' : 'Alternative for a required criterion';
    if (skill.priority === 3) return isVietnamese ? 'Ưu tiên' : 'Preferred';
    return undefined;
  };
  const selectedDeep = deepOptions.filter((skill) => deepChoice?.skills.includes(skill.skill_name));
  const deepTotal = selectedDeep.reduce((sum, skill) => sum + skill.question_count, 0);
  const deepFoundation = selectedDeep.reduce((sum, skill) => sum + skill.foundation_count, 0);
  const configuration = isDeep ? {
    questionCount: deepTotal,
    foundationQuestionCount: deepFoundation,
    deepSkills: selectedDeep.map((skill) => skill.skill_name),
  } : chosenBudget ?? (budget ? {
    questionCount: budget.configured_question_count,
    foundationQuestionCount: budget.configured_foundation_count,
  } : undefined);
  const budgetWarnings: string[] = [];
  if (budget && configuration && !isDeep) {
    if (budget.warnings.includes('INDEPENDENT_COVERAGE_LIMITED')) {
      budgetWarnings.push(isVietnamese
        ? `Chưa đủ câu để hỏi trực tiếp từng kỹ năng. Đề có ${configuration.questionCount} câu, cần ít nhất ${budget.minimum_coverage_question_count} câu.`
        : `Not enough questions to test each skill directly. The test has ${configuration.questionCount} questions and needs at least ${budget.minimum_coverage_question_count}.`);
    }
    if (budget.warnings.includes('PROFICIENCY_EVIDENCE_LIMITED')) {
      budgetWarnings.push(isVietnamese
        ? 'Bài này có thể chưa đủ câu để xác định trình độ ở một số kỹ năng. Bạn có thể chọn Đánh giá chuyên sâu để kiểm tra kỹ hơn những kỹ năng cần xác định trình độ.'
        : 'This test may have too few questions to determine your level in some skills. Choose In-depth assessment to evaluate those skills more closely.');
    }
    if (budget.warnings.includes('PART_BUDGET_LIMITED')) {
      const parts = [
        { label: foundationLabel, current: configuration.foundationQuestionCount, recommended: budget.recommended_foundation_count },
        { label: practicalLabel, current: configuration.questionCount - configuration.foundationQuestionCount, recommended: budget.recommended_practical_count },
      ];
      for (const { label, current, recommended } of parts) {
        if (current < recommended) {
          budgetWarnings.push(isVietnamese
            ? `Phần ${label} có ${current} câu, ít hơn mức đề xuất là ${recommended} câu.`
            : `The ${label} section has ${current} questions, below the recommendation of ${recommended}.`);
        }
      }
    }
  }
  const testQuery = useQuery({ queryKey: testKey, queryFn: () => getLatestJdAssessment(jobId, cvId), enabled: !selectedSessionId && !pastedMode && !!jobId && cvsLoaded });
  const canLoadPath = pastedMode ? !!selectedSessionId : !!jobId && cvsLoaded;
  const pathQuery = useQuery({
    queryKey: pathKey,
    queryFn: () => pastedMode ? getLearningPathForAssessment(selectedSessionId, savedRoadmapId) : getLatestLearningPath(jobId, cvId),
    enabled: canLoadPath,
  });
  const savedPaths = useQuery({ queryKey: ['learningPath', 'saved-pasted'], queryFn: listSavedPastedLearningPaths });
  const selectedSessionQuery = useQuery({
    queryKey: ['jdAssessment', 'session', selectedSessionId],
    queryFn: () => getJdAssessment(selectedSessionId),
    enabled: !!selectedSessionId,
    staleTime: Infinity,
  });
  const activeTestQuery = selectedSessionId ? selectedSessionQuery : testQuery;
  const session = activeTestQuery.data ?? null;
  const hasAssessmentTarget = pastedMode ? pastedValid || !!selectedSessionId : !!jobId;
  const path = pathQuery.data ?? null;
  const completedTest = session?.status === 'completed' ? session : null;

  /** Link tới một bước, giữ công việc/CV/phiên đang xem. Bài đã ghim từ lịch sử chỉ giữ ở trang kết quả bài kiểm tra. */
  const hrefFor = (target: FlowStep, patch: Record<string, string> = {}) => {
    const next = new URLSearchParams(searchParams);
    if (target !== 'test-result' && !pastedMode) next.delete('assessmentSessionId');
    Object.entries(patch).forEach(([key, value]) => {
      if (value) next.set(key, value);
      else next.delete(key);
    });
    const query = next.toString();
    return `/candidate/skill-assessment${target === 'goal' ? '' : `/${target}`}${query ? `?${query}` : ''}`;
  };

  const updateParams = (patch: Record<string, string>) => {
    const next = new URLSearchParams(searchParams);
    Object.entries(patch).forEach(([key, value]) => {
      if (value) next.set(key, value);
      else next.delete(key);
    });
    setSearchParams(next, { replace: true });
  };
  const selectJob = (id: string) => {
    updateParams({ jobId: id, pastedSessionId: '', assessmentSessionId: '', roadmapId: '' });
    setJdOpen(false);
    setReviewOpen(false);
  };
  const selectCv = (id: string) => {
    updateParams({ cvId: id || 'none', pastedSessionId: '', assessmentSessionId: '', roadmapId: '' });
    setReviewOpen(false);
  };

  const editPastedJd = (value: string) => {
    setPastedJd(value);
    if (selectedSessionId) {
      setPastedMode(true);
      updateParams({ pastedSessionId: '', assessmentSessionId: '', roadmapId: '' });
    }
  };

  const ai = useCandidateAi();
  const registerAiTask = useRegisterAiTask();
  const startTest = useMutation({
    mutationKey: AI_QUEUE_MUTATION,
    mutationFn: () => {
      if (pastedMode && !(previewIsCurrent && proficiencyPreview.isSuccess && proficiencyRows.length)) {
        throw new Error(isVietnamese ? 'Hãy phân tích kỹ năng trong JD trước.' : 'Analyze JD skills first.');
      }
      if (!configuration || !budget) throw new Error(isVietnamese ? 'Chưa tải được cấu hình bài.' : 'Assessment settings are unavailable.');
      return enqueueJdAssessment(jobId, cvId || undefined, pastedMode ? { jdText: pastedJd.trim() } : undefined, configuration);
    },
    onSuccess: registerAiTask,
  });
  const buildPath = useMutation({
    mutationKey: AI_QUEUE_MUTATION,
    mutationFn: () => enqueueLearningPath({ jobId: pastedMode ? undefined : jobId, assessmentId: completedTest?.id }),
    onSuccess: registerAiTask,
  });
  // Bấm tạo lộ trình ở bước nào cũng chuyển sang trang Lộ trình học để theo dõi tiến trình.
  const requestBuildPath = async () => {
    if (!pastedMode && (!job || !await confirmJobDeadline(job, isVietnamese))) return;
    buildPath.mutate();
    if (step !== 'learning-path') navigate(hrefFor('learning-path'));
  };
  const nodeStatus = useMutation({
    mutationFn: ({ nodeId, status }: { nodeId: string; status: LearningPathNode['status'] }) => setLearningNodeStatus(path!.id, nodeId, status),
    onSuccess: (data) => queryClient.setQueryData(pathKey, data),
  });

  // Link cũ (#step-2, #step-3, ?assessmentSessionId) mở thẳng trang của bước tương ứng.
  const { hash } = useLocation();
  const search = searchParams.toString();
  useEffect(() => {
    if (step !== 'goal') return;
    const target = hash === '#step-3' ? 'learning-path'
      : hash === '#step-2' || searchParams.get('assessmentSessionId') ? 'test-result'
        : hash === '#step-proficiency' ? 'result' : '';
    if (target) navigate(`/candidate/skill-assessment/${target}${search ? `?${search}` : ''}`, { replace: true });
  }, [step, hash, search, searchParams, navigate]);
  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [step]);

  const testedEvidence = completedTest?.skillEvidence ?? [];
  const weakSkills = testedEvidence.length
    ? testedEvidence.filter((skill) => skill.match === 'BELOW_REQUIREMENT')
      .map((skill) => ({ skill: skill.skill, score: Math.round(100 * skill.correct / skill.direct) }))
    : completedTest?.skillScores.filter((s) => s.score < SKILL_PASS_SCORE) ?? [];
  const pathBeforeTest = !!path && !!completedTest?.submittedAt && new Date(path.createdAt) < new Date(completedTest.submittedAt);
  const busyAi = ai.busy;
  const startingTest = startTest.isPending || (ai.active?.kind === 'ASSESSMENT'
    && (pastedMode ? !ai.active.job_id : ai.active.job_id === jobId));
  const buildingPath = buildPath.isPending || (ai.active?.kind === 'ROADMAP'
    && (pastedMode ? ai.active.assessment_id === completedTest?.id : ai.active.job_id === jobId));
  // Lộ trình theo CV cần bài đánh giá dùng đúng CV đó (backend trả 409 nếu thiếu).
  const canBuildPath = !!completedTest || (!pastedMode && !cvId);

  const lc = isVietnamese ? layoutCopy.vi : layoutCopy.en;
  const cvSkills = new Set([...(selectedCv.data?.skills ?? []), ...(selectedCv.data?.softSkills ?? [])].map(normSkill));
  const jdSkills = [...new Map(
    [...proficiencyRows.map((skill) => skill.skill_name), ...unassessedJobSkills]
      .filter((name) => name.trim())
      .map((name) => [normSkill(name), name]),
  ).values()];
  const hasCvComparison = !pastedMode && !!cvId && !!selectedCv.data && jdSkills.length > 0;
  const matchedSkills = jdSkills.filter((name) => cvSkills.has(normSkill(name)));
  const missingFromCv = jdSkills.filter((name) => !cvSkills.has(normSkill(name)));
  const matchPct = jdSkills.length ? Math.round((matchedSkills.length / jdSkills.length) * 100) : 0;
  const analyzing = pastedMode && proficiencyPreview.isPending;
  const analyzed = previewIsCurrent && proficiencyPreview.isSuccess && proficiencyRows.length > 0;
  const testReady = !pastedMode || analyzed;
  const hasSkills = jdSkills.length > 0;
  const targetTitle = pastedMode
    ? (session?.jobTitle || fc.pastedJd)
    : assessmentJobTitle(job?.title ?? session?.jobTitle ?? '');

  // Bước 01 → 02: với JD dán thì chạy phân tích kỹ năng JD rồi sang trang kết quả.
  const canGoResult = pastedMode ? (pastedValid || !!selectedSessionId) && !analyzing && !busyAi : !!jobId;
  const goToResult = () => {
    if (pastedMode && pastedValid && !(previewIsCurrent && proficiencyPreview.isSuccess)) proficiencyPreview.mutate(pastedJd.trim());
    navigate(hrefFor('result', { cvId: cvId || 'none' }));
  };

  const requestTest = async (goToSetup = false) => {
    if (!budget || !configuration || (isDeep && (deepTotal === 0 || deepTotal > 20))) return;
    if (budgetWarnings.length > 0) {
      const confirmation = isVietnamese ? 'Bạn có muốn tiếp tục tạo bài?' : 'Generate the assessment anyway?';
      if (!await dialogs.confirm([...budgetWarnings.map((warning) => `• ${warning}`), confirmation].join('\n\n'))) return;
    }
    if (!pastedMode && (!job || !await confirmJobDeadline(job, isVietnamese))) return;
    startTest.mutate();
    if (goToSetup) navigate(hrefFor('result'));
  };

  const startButton = (label: string) => (
    <button type="button" onClick={() => requestTest()} disabled={!testReady || busyAi || !budget || (isDeep && (deepTotal === 0 || deepTotal > 20))} className={`${primaryButton} shrink-0`}>
      {label}
      <ArrowRight size={15} aria-hidden="true" />
    </button>
  );

  const testInfo = (
    <dl className="grid gap-4 py-5 sm:grid-cols-3">
      {lc.testInfo.map((item, index) => {
        const Icon = testInfoIcons[index];
        return (
          <div key={item.label} className="grid min-w-0 grid-cols-[auto_minmax(0,1fr)] gap-x-3">
            <span className="row-span-2 pt-0.5 text-brand" aria-hidden="true">
              <Icon size={16} />
            </span>
            <dt className="text-xs text-slate-600">{item.label}</dt>
            <dd className="mt-0.5 text-sm font-medium text-ink">{item.value}</dd>
          </div>
        );
      })}
    </dl>
  );

  const stepIndex = { goal: 0, result: 1, 'test-result': 3, 'learning-path': 4 }[step];
  const stepLinks = [
    hrefFor('goal'),
    hasAssessmentTarget ? hrefFor('result') : undefined,
    session && session.status === 'in_progress' ? skillTestHref(session.id) : undefined,
    completedTest ? hrefFor('test-result') : undefined,
    undefined,
  ];

  const needTarget = (
    <div className="mt-10 border-y border-border py-6">
      <p className="text-[15px] text-ink">{fc.needTarget}</p>
      <Link to={hrefFor('goal')} className={`${textLink} mt-3 text-ink`}>{fc.backToGoal}</Link>
    </div>
  );

  const asideCls = 'min-w-0 lg:border-l lg:border-border lg:pl-[clamp(1.5rem,3vw,2.25rem)]';
  const asideHead = 'border-b border-ink pb-2.5 text-[13px] text-slate-600';

  // ── Bước 01: mục tiêu công việc ──
  const goalView = (
    <>
      <PageHead a={fc.goalA} b={fc.goalB} />
      <p className="mt-4 max-w-[40rem] text-[15px] leading-7 text-slate-600">{fc.goalIntro}</p>

      {/* Biểu mẫu chọn mục tiêu: một khối liền, phân bằng đường kẻ, không dùng thẻ. */}
      <section aria-label={c.jobTitle} className="mt-[clamp(2rem,4vw,2.75rem)] border-t border-ink pt-6">
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
          <div role="tablist" aria-label={isVietnamese ? 'Nguồn JD' : 'JD source'} className="inline-flex gap-6 border-b border-border">
            {[
              { value: false, label: isVietnamese ? 'Tìm công việc' : 'Search jobs' },
              { value: true, label: isVietnamese ? 'Dán JD trực tiếp' : 'Paste a JD' },
            ].map((tab) => (
              <button
                key={String(tab.value)}
                type="button"
                role="tab"
                aria-selected={pastedMode === tab.value}
                disabled={busyAi}
                onClick={() => {
                  setPastedMode(tab.value);
                  if (tab.value !== pastedMode && selectedSessionId) updateParams({ pastedSessionId: '', assessmentSessionId: '', roadmapId: '' });
                }}
                className={`-mb-px cursor-pointer border-b-2 pb-2.5 pt-1 text-[14px] transition-colors ${pastedMode === tab.value ? 'border-ink font-medium text-ink' : 'border-transparent text-slate-600 hover:text-ink'}`}
              >
                {tab.label}
              </button>
            ))}
          </div>
          {pastedMode && (
            <p className="text-[12px] text-slate-500">
              {isVietnamese ? 'Dán JD từ TopCV, ITviec, LinkedIn… khi công việc chưa có trong hệ thống.' : 'Paste a JD from TopCV, ITviec, LinkedIn… when the job is not listed.'}
            </p>
          )}
        </div>

        {pastedMode && (
          <label className="mt-5 block text-[13px] text-slate-600">{isVietnamese ? 'Nội dung JD (30–50.000 ký tự)' : 'JD text (30–50,000 characters)'}
            <textarea value={pastedJd} maxLength={50000} rows={7} disabled={busyAi} placeholder={isVietnamese ? 'Dán phần mô tả công việc và yêu cầu ứng viên…' : 'Paste the job description and requirements…'} onChange={(event) => editPastedJd(event.target.value)} className="mt-1.5 block w-full rounded-lg border border-slate-400 bg-transparent p-3 text-sm leading-6 text-ink outline-none transition-colors focus:border-ink" />
            <span className="mt-1 block text-right text-[12px] tabular-nums text-slate-500">{pastedJd.trim().length.toLocaleString()} / 50.000</span>
          </label>
        )}

        <div className={`grid gap-x-5 gap-y-4 ${pastedMode ? 'mt-1' : 'mt-5'} md:grid-cols-2`}>
          {!pastedMode && (
            <div className="min-w-0">
              <p className="text-[13px] text-slate-600">{c.jobLabel}</p>
              <div className="mt-1">
                {jobsQuery.isPending ? (
                  <p className="flex h-11 items-center border-b border-slate-400 text-sm text-slate-500">…</p>
                ) : (
                  <JobPicker jobs={(jobsQuery.data ?? []).map((item) => ({ ...item, title: assessmentJobTitle(item.title) }))} selectedId={jobId} activity={activity} onSelect={selectJob} c={pickerCopy} label={c.jobLabel} />
                )}
              </div>
            </div>
          )}
          <div className="min-w-0">
            <div className="flex items-baseline justify-between gap-3">
              <label htmlFor="assess-cv" className="block text-[13px] text-slate-600">{c.cvLabel}</label>
              {cvsLoaded && readyCvs.length === 0 && (
                <Link to="/candidate/resumes" className={`${textLink} text-[12px] text-ink`}>{lc.cvManage}</Link>
              )}
            </div>
            <div className="relative mt-1">
              <select id="assess-cv" value={cvId} onChange={(e) => selectCv(e.target.value)} disabled={busyAi || readyCvs.length === 0} className={lineSelect}>
                {readyCvs.map((cv) => (
                  <option key={cv.id} value={cv.id}>{cv.name}</option>
                ))}
                <option value="">{!cvsLoaded ? '…' : readyCvs.length === 0 ? lc.cvNoneReady : c.cvNone}</option>
              </select>
              <ChevronDown size={15} aria-hidden="true" className="pointer-events-none absolute right-0 top-1/2 -translate-y-1/2 text-slate-500" />
            </div>
          </div>
        </div>

        {!pastedMode && job && (
          <p className="mt-3 flex flex-wrap items-baseline gap-x-4 gap-y-1 text-[13px] leading-6 text-slate-600">
            <span>{[job.company, job.location].filter(Boolean).join(' · ')}</span>
            <button type="button" onClick={() => setJdOpen((o) => !o)} aria-expanded={jdOpen} className={`${textLink} text-[13px] text-ink`}>
              {jdOpen ? c.hideJd : c.readJd}
            </button>
            <Link to={`/candidate/jobs/${job.id}`} className={`${textLink} text-[13px] text-ink`}>{c.viewJob}</Link>
          </p>
        )}
        {!pastedMode && jdOpen && job && (
          <div className="mt-4 border-t border-border">
            <JobDescription job={job} moreLabel={c.moreJd} lessLabel={c.lessJd} />
          </div>
        )}
        {hasAssessmentTarget && cvsLoaded && !cvId && (
          <div role="note" className="mt-5 border-l-2 border-warning pl-4 text-[13px] leading-6">
            <p className="font-medium text-ink">{lc.noCvTitle}</p>
            <p className="text-slate-600">{readyCvs.length > 0 ? lc.noCvBody : lc.noCvBodyNoCv}</p>
          </div>
        )}

        <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-3 border-t border-border pt-6">
          <button type="button" onClick={goToResult} disabled={!canGoResult} className={`${primaryButton} shrink-0`}>
            {fc.assess}
            <ArrowRight size={15} aria-hidden="true" />
          </button>
          <span className="min-w-0 flex-1 text-[13px] leading-5 text-slate-500">
            {!hasAssessmentTarget ? targetHint : pastedMode && cvId ? lc.pastedCvLimit : fc.assessHint}
          </span>
        </div>
      </section>

      {/* Gần đây: lịch sử kiểm tra và lộ trình từ JD dán đặt cạnh nhau, chỉ hiện vài mục đầu. */}
      <section aria-labelledby="recent-title" className="mt-[clamp(3rem,6vw,4.5rem)]">
        <h2 id="recent-title" className="text-[clamp(1.25rem,2vw,1.5rem)] font-normal tracking-[-0.01em] text-ink">{fc.recent}</h2>
        <div className="mt-5 grid gap-x-[clamp(2rem,4vw,3.5rem)] gap-y-10 md:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
          <div id="step-history" className="min-w-0 scroll-mt-6">
            <AssessmentHistory
              vi={isVietnamese}
              limit={5}
              onOpen={(item) => {
                setPastedMode(false);
                navigate(`/candidate/skill-assessment/result?${new URLSearchParams({ jobId: item.jobId, cvId: item.resumeId || 'none' })}`);
              }}
            />
          </div>
          <div id="saved-pasted-paths" className="min-w-0 scroll-mt-6">
            <h3 className="border-b border-ink pb-2.5 text-[15px] font-medium text-ink">{isVietnamese ? 'Lộ trình đã lưu từ JD dán' : 'Saved paths from pasted JDs'}</h3>
            {savedPaths.isPending ? <Loading /> : savedPaths.isError ? <ErrorLine error={savedPaths.error} c={c} /> :
              savedPaths.data.length === 0 ? (
                <p className="py-4 text-[13px] leading-6 text-slate-600">{fc.savedEmpty}</p>
              ) : (
                <ul>
                  {savedPaths.data.slice(0, 5).map(({ id, assessmentId, title, createdAt }) => (
                    <li key={id} className="border-b border-border py-3">
                      <Link to={`/candidate/skill-assessment/learning-path?${new URLSearchParams({ pastedSessionId: assessmentId, roadmapId: id })}`} className="block text-[14px] leading-5 text-ink transition-colors hover:text-brand">
                        {title}
                      </Link>
                      <time dateTime={createdAt} className="mt-0.5 block text-[12px] text-slate-500">
                        {new Date(createdAt).toLocaleDateString(isVietnamese ? 'vi-VN' : 'en-GB')}
                      </time>
                    </li>
                  ))}
                </ul>
              )}
          </div>
        </div>
      </section>
    </>
  );

  // ── Bước 02: kết quả đánh giá kỹ năng (JD so với CV) ──
  const resultView = !hasAssessmentTarget ? needTarget : (
    <>
      <Link to={hrefFor('goal')} className="mt-8 inline-flex items-center gap-1 text-[13px] text-brand hover:text-ink">← {fc.changeJob}</Link>
      <PageHead
        a={fc.resultA}
        b={targetTitle}
        side={hasCvComparison ? (
          <>
            <p className="text-[clamp(3.5rem,7vw,4.75rem)] leading-none tracking-[-0.04em] tabular-nums text-brand">{matchPct}%</p>
            <p className="mt-2 text-[13px] text-slate-600">{fc.cvMatch(matchedSkills.length, jdSkills.length)}</p>
          </>
        ) : hasSkills ? <p className="text-[13px] text-slate-600">{fc.jdOnly(jdSkills.length)}</p> : undefined}
      />
      {hasCvComparison && (
        <div className="mt-5 h-1.5 w-full overflow-hidden rounded-full bg-ink/10" aria-hidden="true">
          <div className="h-full rounded-full bg-brand" style={{ width: `${matchPct}%` }} />
        </div>
      )}

      <div className="mt-[clamp(2rem,4vw,3rem)] grid gap-x-[clamp(2rem,4vw,3.5rem)] gap-y-12 lg:grid-cols-[minmax(0,1fr)_minmax(16rem,19rem)]">
        <div className="min-w-0">
          {pastedMode && proficiencyPreview.isPending && <Working text={lc.analyzingLong} />}
          {pastedMode && previewIsCurrent && proficiencyPreview.isError && (
            <p role="alert" className="mt-3 text-[13px] text-danger">
              {authErrorMessage(proficiencyPreview.error, isVietnamese ? 'Không phân tích được JD.' : 'Could not analyze the JD.')}
            </p>
          )}
          {!pastedMode && cvId && selectedCv.isFetching && !selectedCv.data && <Loading />}
          {!pastedMode && selectedCv.isError && <ErrorLine error={selectedCv.error} c={c} />}
          {!pastedMode && !job ? (
            <Loading />
          ) : !hasSkills ? (
            (pastedMode && (proficiencyPreview.isPending || (!previewIsCurrent && !selectedSessionId))) ? null
              : <Muted>{isVietnamese ? 'Chưa nhận diện được kỹ năng từ JD.' : 'No skills have been identified from this job description.'}</Muted>
          ) : (
            <div className={`grid gap-x-8 gap-y-6 border-b border-border pb-6 ${hasCvComparison && matchedSkills.length > 0 && missingFromCv.length > 0 ? 'md:grid-cols-2' : ''}`}>
              {hasCvComparison ? (
                <>
                  {matchedSkills.length > 0 && <SkillGroup title={lc.groupHave} items={matchedSkills} tone="good" label={lc.cvFound} levelLabel={jdLevelLabel} />}
                  {missingFromCv.length > 0 && <SkillGroup title={lc.groupMissing} items={missingFromCv} tone="bad" label={lc.cvUnknown} levelLabel={jdLevelLabel} />}
                </>
              ) : (
                <SkillGroup title={lc.colSkill} items={jdSkills} levelLabel={jdLevelLabel} />
              )}
            </div>
          )}
          {cvId && selectedCv.data && (pastedMode ? pastedValid : !!job) && (
            <ExperienceFit cv={selectedCv.data} job={pastedMode ? undefined : job} jdText={pastedMode ? pastedJd : undefined} flat />
          )}

          {/* Khối chuyển sang bước bài kiểm tra */}
          <section className="mt-[clamp(2rem,4vw,3rem)] border-t border-ink">
            {activeTestQuery.isLoading ? (
              <Loading />
            ) : activeTestQuery.isError ? (
              <ErrorLine error={activeTestQuery.error} c={c} />
            ) : startingTest ? (
              <Working text={c.testCreating} />
            ) : session?.status === 'in_progress' ? (
              <OpenTest session={session} c={c} />
            ) : (
              <>
                <div className="flex flex-col gap-4 pt-5 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0 max-w-[40rem]">
                    <h2 className="text-[17px] font-medium text-ink">{fc.testBlockTitle}</h2>
                    <p className="mt-1 text-[14px] leading-6 text-slate-600">
                      {completedTest ? fc.doneTestLine(completedTest.score) + ' ' : ''}
                      {fc.testBlockBody(hasCvComparison ? missingFromCv.length : 0)}
                    </p>
                  </div>
                  {completedTest ? (
                    <Link to={hrefFor('test-result')} className={`${primaryButton} shrink-0`}>
                      {fc.viewTestResult}
                      <ArrowRight size={15} aria-hidden="true" />
                    </Link>
                  ) : startButton(fc.takeTest)}
                </div>
                {budgetQuery.isError && <ErrorLine error={budgetQuery.error} c={c} />}
                {configuration && budget && (
                  <div className="space-y-3 border-y border-border py-4 text-sm">
                    <p>{budget.total_skills} {isVietnamese ? 'kỹ năng' : 'skills'} · {budget.mandatory_skills} {isVietnamese ? 'bắt buộc' : 'mandatory'} ·{' '}
                      {budget.preferred_skills} {isVietnamese ? 'bổ sung' : 'preferred'} ·{' '}
                      {isVietnamese ? 'Tối thiểu để phủ trực tiếp' : 'Minimum for direct coverage'} {budget.minimum_coverage_question_count} ·{' '}
                      {isVietnamese ? 'Đề xuất' : 'Recommended'} {budget.recommended_question_count}
                      {' '}({budget.recommended_foundation_count} {foundationLabel} / {budget.recommended_practical_count} {practicalLabel})</p>
                    <dl className="flex flex-wrap items-center gap-x-5 gap-y-2 tabular-nums">
                      <div className="flex items-baseline gap-2">
                        <dt>{isVietnamese ? 'Tổng số câu' : 'Questions'}</dt>
                        <dd className="font-semibold">{configuration.questionCount}</dd>
                      </div>
                      <div className="flex items-baseline gap-2">
                        <dt>{foundationLabel}</dt>
                        <dd className="font-semibold">{configuration.foundationQuestionCount}</dd>
                      </div>
                      <div className="flex items-baseline gap-2">
                        <dt>{practicalLabel}</dt>
                        <dd className="font-semibold">{configuration.questionCount - configuration.foundationQuestionCount}</dd>
                      </div>
                    </dl>
                    <fieldset>
                      <legend className="mb-2 font-medium text-ink">
                        {isVietnamese ? 'Chế độ đánh giá' : 'Assessment mode'}
                      </legend>
                      <div className="grid gap-2 sm:grid-cols-3">
                        {[
                          {
                            mode: 'quick',
                            name: isVietnamese ? 'Sàng lọc nhanh' : 'Quick · Initial screening',
                            description: isVietnamese
                              ? 'Hỏi khoảng một câu mỗi kỹ năng để khảo sát kiến thức ban đầu.'
                              : 'Use about one question per skill to check initial knowledge.',
                            total: budget.minimum_coverage_question_count,
                            foundation: Math.floor(Math.max(2, Math.min(80, budget.minimum_coverage_question_count)) / 2),
                          },
                          {
                            mode: 'standard',
                            name: isVietnamese ? 'Tiêu chuẩn · Đề xuất' : 'Standard · Recommended',
                            description: isVietnamese
                              ? 'Cân bằng số kỹ năng được hỏi và số câu dành cho kỹ năng bắt buộc.'
                              : 'Balance skill coverage with more questions for mandatory skills.',
                            total: budget.recommended_question_count,
                            foundation: budget.recommended_foundation_count,
                          },
                          {
                            mode: 'deep',
                            name: isVietnamese ? 'Đánh giá chuyên sâu' : 'Deep · In-depth assessment',
                            description: isVietnamese
                              ? 'Dành thêm câu ở nhiều mức độ để có thêm bằng chứng khi xếp mức kỹ năng.'
                              : 'Use more questions across difficulty levels to gather proficiency evidence.',
                            total: budget.deep_assessment_question_count,
                            foundation: budget.deep_foundation_count,
                          },
                        ].map(({ mode, name, description, total, foundation }) => {
                          const questionCount = Math.max(2, Math.min(80, total));
                          const foundationQuestionCount = Math.min(foundation, questionCount - 1);
                          const isSelected = (isDeep ? 'deep' : chosenBudget ? budgetChoice?.mode : 'standard') === mode;
                          return (
                            <button key={name} type="button" aria-pressed={isSelected}
                              className={`rounded-md border p-3 text-left hover:border-brand ${isSelected ? 'border-brand' : 'border-border'}`}
                              onClick={() => {
                                if (mode === 'deep') {
                                  if (!isDeep) {
                                    setDeepChoice({ target: budgetTarget, skills: [] });
                                    setBudgetChoice(undefined);
                                  }
                                } else {
                                  setDeepChoice(undefined);
                                  setBudgetChoice({ target: budgetTarget, mode, config: { questionCount, foundationQuestionCount } });
                                }
                              }}>
                              <span className="block font-medium text-ink">{name}</span>
                              <span className="mt-1 block text-slate-600">{description}</span>
                              <span className="mt-2 block text-xs text-slate-600">
                                {mode === 'deep' ? (isVietnamese ? 'Tối đa 20 câu mỗi lượt' : 'Up to 20 questions per round') : <>{questionCount} {isVietnamese ? 'câu' : 'questions'} · {foundationQuestionCount} {foundationLabel} /{' '}
                                {questionCount - foundationQuestionCount} {practicalLabel}</>}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </fieldset>
                    {isDeep && (
                      <fieldset className="rounded-lg border border-border px-3 pb-3">
                        <legend className="px-1 font-medium">{isVietnamese ? 'Chọn kỹ năng cho lượt này' : 'Choose skills for this round'}</legend>
                        <p className="mb-2 text-slate-600">
                          {isVietnamese
                            ? 'Nếu tổng vượt 20 câu, bỏ bớt kỹ năng và chọn nhóm còn lại ở lượt sau.'
                            : 'If the total exceeds 20 questions, remove some skills and select them in a later round.'}
                        </p>
                        <div className="grid gap-2 sm:grid-cols-2">
                          {deepOptions.map((skill) => (
                            <label key={skill.skill_name} className="flex items-center gap-2">
                              <input type="checkbox" checked={deepChoice.skills.includes(skill.skill_name)}
                                onChange={(event) => {
                                  const checked = event.currentTarget.checked;
                                  setDeepChoice({
                                    target: budgetTarget,
                                    skills: checked ? [...deepChoice.skills, skill.skill_name]
                                      : deepChoice.skills.filter((name) => name !== skill.skill_name),
                                  });
                                }} />
                              <span>{skill.skill_name}{requirementLabel(skill) && <> · <strong>{requirementLabel(skill)}</strong></>} · {skill.required_level == null
                                ? (isVietnamese ? 'JD chưa có mức' : 'JD level unspecified')
                                : 'L' + skill.required_level} · {skill.question_count} {isVietnamese ? 'câu' : 'questions'}</span>
                            </label>
                          ))}
                        </div>
                        {deepTotal > 20 && <p role="status" className="mt-2 text-danger">
                          {isVietnamese ? 'Nhóm này vượt giới hạn 20 câu mỗi lượt.' : 'This selection exceeds 20 questions per round.'}
                        </p>}
                      </fieldset>
                    )}
                    {budgetWarnings.length > 0 && (
                      <ul role="status" className="list-disc space-y-1 pl-5 text-slate-600">
                        {budgetWarnings.map((warning) => <li key={warning}>{warning}</li>)}
                      </ul>
                    )}
                  </div>
                )}
                {testInfo}
                <p className="flex items-start gap-2 border-t border-border py-3 text-[13px] leading-5 text-slate-600">
                  <Info size={15} className="mt-0.5 shrink-0 text-brand" aria-hidden="true" />
                  <span>{lc.testNote}</span>
                </p>
                {completedTest && (
                  <button type="button" onClick={() => requestTest()} disabled={!testReady || busyAi || !budget || (isDeep && (deepTotal === 0 || deepTotal > 20))} className={`${textLink} mt-1 text-[13px] text-ink`}>
                    {c.newTest}
                  </button>
                )}
                {!completedTest && canBuildPath && (
                  <Link to={hrefFor('learning-path')} className={`${textLink} mt-1 text-[13px] text-slate-600`}>{fc.skipToPath}</Link>
                )}
              </>
            )}
            <ErrorLine error={startTest.error} c={c} />
          </section>
        </div>

        <aside className={asideCls}>
          {!pastedMode && job && (
            <>
              <p className={asideHead}>{c.jobTitle}</p>
              <p className="pt-3 text-[15px] font-medium text-ink">{assessmentJobTitle(job.title)}</p>
              <p className="mt-0.5 text-[13px] text-slate-600">{[job.company, job.location].filter(Boolean).join(' · ')}</p>
              <Link to={`/candidate/jobs/${job.id}`} className={`${textLink} mt-3 text-[13px] text-ink`}>{c.viewJob}</Link>
              <Link
                to={`/candidate/cv-job-fit?jobId=${job.id}${cvId ? `&cvId=${cvId}` : ''}`}
                className="group mt-8 flex items-center justify-between gap-4 border-y border-border border-t-ink py-5"
              >
                <span className="min-w-0">
                  <span className="block text-[15px] font-medium text-ink transition-colors group-hover:text-brand">{lc.fitTitle}</span>
                  <span className="mt-1 block text-[13px] leading-5 text-slate-600">{lc.fitSub}</span>
                </span>
                <ArrowRight size={16} aria-hidden="true" className="shrink-0 text-brand transition-transform group-hover:translate-x-0.5" />
              </Link>
            </>
          )}
          {!cvId && cvsLoaded && (
            <div role="note" className="mt-6 border-l-2 border-warning pl-4 text-[13px] leading-6 first:mt-0">
              <p className="font-medium text-ink">{lc.noCvTitle}</p>
              <p className="text-slate-600">{readyCvs.length > 0 ? lc.noCvBody : lc.noCvBodyNoCv}</p>
            </div>
          )}
        </aside>
      </div>
    </>
  );

  // ── Bước 04: kết quả bài kiểm tra ──
  const testResultView = !hasAssessmentTarget ? needTarget : activeTestQuery.isLoading ? <Loading /> : !completedTest ? (
    <div className="mt-10">
      {session?.status === 'in_progress' ? <OpenTest session={session} c={c} /> : (
        <div className="border-y border-border py-6">
          <p className="text-[15px] text-ink">{fc.noTestYet}</p>
          <Link to={hrefFor('result')} className={`${textLink} mt-3 text-ink`}>{fc.backToResult}</Link>
        </div>
      )}
      <ErrorLine error={activeTestQuery.error} c={c} />
    </div>
  ) : (
    <>
      <PageHead
        a={fc.testResultA}
        b={targetTitle}
      />
      <div className="mt-[clamp(1.5rem,3vw,2.5rem)] grid gap-x-[clamp(2rem,4vw,3.5rem)] gap-y-12 lg:grid-cols-[minmax(0,1fr)_minmax(16rem,19rem)]">
        <div className="min-w-0">
          <AssessmentResult key={completedTest.id} session={completedTest} c={c} vi={isVietnamese} reviewOpen={reviewOpen} />
          <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-3">
            <button type="button" onClick={() => setReviewOpen((o) => !o)} aria-expanded={reviewOpen} className={`${textLink} text-[13px] text-brand hover:text-ink`}>
              {reviewOpen ? c.hideReview : c.review}
            </button>
            <button type="button" onClick={() => requestTest(true)} disabled={!testReady || busyAi || !budget || (isDeep && (deepTotal === 0 || deepTotal > 20))} className={`${textLink} text-[13px] text-ink`}>
              {c.newTest}
            </button>
          </div>
          <ErrorLine error={startTest.error} c={c} />
        </div>
        <aside className={asideCls}>
          <p className={asideHead}>{fc.pathWillHave}</p>
          <RoadmapSkillGroups vi={isVietnamese} required={job?.requiredSkills} improvements={completedTest ? weakSkills : undefined} />
          <p className="mt-2 text-[12px] leading-5 text-slate-500">{c.pathNote}</p>
          <div className="mt-5 flex flex-col items-start gap-3">
            {path && !pathBeforeTest && !path.outdated ? (
              <>
                <Link to={hrefFor('learning-path')} className={primaryButton}>
                  {fc.viewPath}
                  <ArrowRight size={15} aria-hidden="true" />
                </Link>
                <button type="button" onClick={requestBuildPath} disabled={busyAi} className={`${textLink} text-[13px] text-slate-600`}>{c.pathRebuild}</button>
              </>
            ) : (
              <button type="button" onClick={requestBuildPath} disabled={busyAi || buildingPath} className={primaryButton}>
                {c.pathCreate}
                <ArrowRight size={15} aria-hidden="true" />
              </button>
            )}
            <p className="text-[12px] text-slate-500">{fc.cost}</p>
          </div>
        </aside>
      </div>
    </>
  );

  // ── Bước 05: lộ trình học ──
  const pathView = !hasAssessmentTarget ? needTarget : (
    <>
      <PageHead a={fc.pathA} b={targetTitle} />
      <div className="mt-[clamp(1.5rem,3vw,2.5rem)] grid gap-x-[clamp(2rem,4vw,3.5rem)] gap-y-12 lg:grid-cols-[minmax(0,1fr)_minmax(16rem,19rem)]">
        <div className="min-w-0">
          {canLoadPath && pathQuery.isPending ? (
            <Loading />
          ) : pathQuery.isError ? (
            <ErrorLine error={pathQuery.error} c={c} />
          ) : buildingPath ? (
            <Working text={c.pathCreating} />
          ) : !path ? (
            <div className="flex flex-col gap-4 border-y border-border py-5 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0 max-w-[44rem] flex-1">
              <RoadmapSkillGroups vi={isVietnamese} required={job?.requiredSkills} improvements={completedTest ? weakSkills : undefined} />
                <p className="text-[15px] leading-7 text-ink">
                  {completedTest ? c.pathNote : cvId ? c.pathNeedsTest : c.pathLocked}
                </p>
                {canBuildPath && <p className="mt-1 text-[13px] text-slate-500">
                  {isVietnamese ? 'Tạo lộ trình cần gói AI trả phí hoặc đủ token đã mua.' : 'Creating a path requires a paid AI plan or enough purchased tokens.'}
                </p>}
              </div>
              {canBuildPath ? (
                <button type="button" onClick={requestBuildPath} disabled={busyAi} className={`${primaryButton} shrink-0`}>
                  {completedTest ? c.pathCreate : c.pathWithoutTest}
                  <ArrowRight size={15} aria-hidden="true" />
                </button>
              ) : (
                <Link to={hrefFor('result')} className={`${primaryButton} shrink-0`}>{fc.takeTest}</Link>
              )}
            </div>
          ) : (
            <div>
              {(path.outdated || pathBeforeTest) && (
                <p className="mb-2 border-l-2 border-warning pl-4 text-sm leading-6 text-ink">
                  {path.outdated ? c.outdated : c.pathStale}
                </p>
              )}
              {!pastedMode && job && hoursLeftOf(path) > 0 && (
                <DeadlineFit hoursLeft={hoursLeftOf(path)} deadline={job.validThrough ?? job.externalSource?.applicationDeadline} className="mt-2" />
              )}
              <PathView path={path} c={c} busy={nodeStatus.isPending} onStatus={(nodeId, status) => nodeStatus.mutate({ nodeId, status })} />
            </div>
          )}
          <RoadmapBuildError error={buildPath.error} c={c} vi={isVietnamese} />
          <ErrorLine error={nodeStatus.error} c={c} />
        </div>
        <aside className={asideCls}>
          <p className={asideHead}>{fc.basedOn}</p>
          <p className="border-b border-border py-2.5 text-[14px] text-ink">
            {completedTest ? fc.basedTest(completedTest.score, formatDay(completedTest.submittedAt, isVietnamese)) : fc.basedNoTest}
          </p>
          <p className="border-b border-border py-2.5 text-[14px] text-ink">
            {cvId ? (readyCvs.find((r) => r.id === cvId)?.name ?? 'CV') : c.cvNone}
          </p>
          <div className="mt-5 flex flex-col items-start gap-3">
            {path && !buildingPath && canBuildPath && (
              <button type="button" onClick={requestBuildPath} disabled={busyAi} className={`${textLink} text-[13px] text-brand hover:text-ink`}>
                {c.pathRebuild}
              </button>
            )}
            {completedTest && <Link to={hrefFor('test-result')} className={`${textLink} text-[13px] text-ink`}>← {fc.backToTestResult}</Link>}
            <Link to="/candidate/skill-assessment" className={outlineButton}>{fc.otherJob}</Link>
          </div>
        </aside>
      </div>
    </>
  );

  return (
    <div className="w-full max-w-[min(100%,76rem)] pb-[clamp(2rem,5vw,4rem)]">
      <nav className="flex flex-wrap items-baseline gap-1.5 text-[13px] text-slate-600">
        <span>{c.crumbGroup}</span>
        <span>/</span>
        <Link to="/candidate/skill-assessment" className="font-medium text-brand">{c.crumbPage}</Link>
      </nav>
      <FlowSteps current={stepIndex} labels={fc.steps} label={fc.stepsLabel} links={stepLinks} />
      {step === 'goal' ? goalView : step === 'result' ? resultView : step === 'test-result' ? testResultView : pathView}
    </div>
  );
}

// ─── Layout helpers (chỉ giao diện) ─────────────────────────────────────────

/** Nhóm kỹ năng dạng chip, gọn hơn bảng một kỹ năng mỗi dòng. */
function SkillGroup({ title, items, tone, label, levelLabel }: {
  title: string;
  items: string[];
  tone?: 'good' | 'bad';
  label?: string;
  levelLabel?: (name: string) => string;
}) {
  const Icon = tone === 'good' ? Check : tone === 'bad' ? X : null;
  return (
    <div className="min-w-0">
      <p className="flex items-baseline gap-2 text-[13px] text-slate-600">
        {title}
        <span className={`tabular-nums ${tone === 'good' ? 'text-brand' : tone === 'bad' ? 'text-danger' : 'text-slate-500'}`}>{items.length}</span>
      </p>
      <ul className="mt-3 flex flex-wrap gap-2">
        {items.map((name) => (
          <li
            key={normSkill(name)}
            className={`inline-flex max-w-full items-center gap-1.5 rounded-full border px-3 py-1.5 text-[13px] leading-5 ${
              tone === 'good' ? 'border-brand/40 text-brand' : 'border-border text-ink'
            }`}
          >
            {Icon && <Icon size={13} className={`shrink-0 ${tone === 'good' ? 'text-brand' : 'text-danger'}`} role="img" aria-label={label} />}
            <span className="min-w-0 break-words">
              {name}
              {levelLabel && <span className="block text-xs text-slate-600">{levelLabel(name)}</span>}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

const lineSelect =
  'flex h-11 w-full min-w-0 cursor-pointer appearance-none items-center border-0 border-b border-slate-400 bg-transparent py-2 pr-8 text-left text-[15px] text-ink outline-none transition-colors hover:border-ink focus-visible:border-ink disabled:opacity-60';


/** Khoá so sánh kỹ năng: gộp các cách viết khác nhau (ReactJS = React) trước khi so CV với JD. */
const normSkill = (name: string) => foldText(canonicalSkill(name));

const layoutCopy = {
  vi: {
    testNone: 'Chưa làm',
    testNoneSub: 'Bước tiếp theo',
    pathNoneSub: 'Có sau bài đánh giá',
    skillCount: (n: number) => `${n} kỹ năng`,
    colSkill: 'Kỹ năng',
    testInfo: [
      { label: 'Hình thức', value: 'Trắc nghiệm, từng câu' },
      { label: 'Thời gian', value: '1 phút 30 giây / câu' },
      { label: 'Ngưỡng đạt', value: `${SKILL_PASS_SCORE} điểm` },
    ],
    testStart: 'Bắt đầu bài đánh giá',
    testNeedsAnalysis: 'Bài test được tạo từ kết quả đánh giá kỹ năng JD và CV. Hãy bấm "Đánh giá kỹ năng" ở mục 01 trước.',
    goStep1: 'Lên mục 01',
    testFromFit: 'Bài test dùng kỹ năng trong JD, với CV đã chọn làm ngữ cảnh.',
    testWeak: 'Kỹ năng chưa thấy trong CV',
    testWeakCount: (n: number) => `Tập trung ${n} kỹ năng chưa thấy trong CV (mục 02)`,
    groupMissing: 'Chưa thấy trong CV',
    groupHave: 'Đã có trong CV',
    nextStep: 'Bước tiếp theo',
    goTo: (n: string) => `Đi tới mục ${n}`,
    analyze: 'Phân tích kỹ năng JD',
    reanalyze: 'Đánh giá lại',
    analyzing: 'Đang đánh giá…',
    analyzingLong: 'Đang đối chiếu kỹ năng trong JD với CV. Việc này có thể mất một lúc.',
    viewSkills: 'Xem kỹ năng JD',
    withCvLine: 'So kỹ năng JD yêu cầu với CV đã chọn, kết quả hiện ở mục 02. Kết quả cho biết kỹ năng nào có trong CV.',
    pastedCvLimit: 'Với JD dán, hệ thống mới đọc được mức kỹ năng JD yêu cầu; so với CV hiện chỉ áp dụng cho công việc có trong hệ thống.',
    pastedHint: 'Bấm “Phân tích kỹ năng JD” ở mục 01 trước khi tạo bài đánh giá.',
    colCv: 'Có trong CV?',
    cvFound: 'Có',
    cvUnknown: 'Không',
    fitSummary: (m: number, n: number) => `CV có ${m}/${n} kỹ năng ghi nhận từ JD.`,
    fitDetail: 'Xem độ phù hợp CV với JD',
    cvNoneReady: 'Chưa có CV đã xác nhận',
    cvManage: 'Quản lý CV',
    noCvTitle: 'Đang đánh giá chỉ theo JD (không dùng CV)',
    noCvBody: 'Kết quả chỉ cho biết JD yêu cầu kỹ năng nào ở mức nào, chưa so với kỹ năng và kinh nghiệm thực tế của bạn, nên có thể không phản ánh đúng bạn đang ở đâu. Chọn một CV ở trên để xem bạn đáp ứng đến đâu.',
    noCvBodyNoCv: 'Kết quả chỉ cho biết JD yêu cầu kỹ năng nào ở mức nào, chưa so với kỹ năng và kinh nghiệm thực tế của bạn, nên có thể không phản ánh đúng bạn đang ở đâu. Tạo và xác nhận một CV để xem bạn đáp ứng đến đâu.',
    testNote: `Bài làm trên trang riêng, mỗi lần một câu, dùng chung một quỹ thời gian. Tạo bài dùng một lượt AI. Kỹ năng dưới ${SKILL_PASS_SCORE} điểm sẽ vào lộ trình học.`,
    fitTitle: 'Xem độ phù hợp CV',
    fitSub: 'So khớp CV với JD này và nhận gợi ý sửa CV.',
    savedEmpty: 'Chưa có lộ trình nào. Dán JD trực tiếp ở mục 01 để tạo lộ trình không cần công việc có sẵn.',
  },
  en: {
    testNone: 'Not taken',
    testNoneSub: 'Next step',
    pathNoneSub: 'Available after the assessment',
    skillCount: (n: number) => `${n} skills`,
    colSkill: 'Skill',
    testInfo: [
      { label: 'Format', value: 'Multiple choice, one at a time' },
      { label: 'Time', value: '90 seconds / question' },
      { label: 'Pass mark', value: `${SKILL_PASS_SCORE} points` },
    ],
    testStart: 'Start the assessment',
    testNeedsAnalysis: 'The test is built from the JD and CV skill assessment. Press "Assess skills" in section 01 first.',
    goStep1: 'Go to section 01',
    testFromFit: 'The assessment uses skills from the JD and the selected CV for context.',
    testWeak: 'Skills not listed in the CV',
    testWeakCount: (n: number) => `Focus on ${n} skills not in the CV (section 02)`,
    groupMissing: 'Not found in the CV',
    groupHave: 'Already in the CV',
    nextStep: 'Next step',
    goTo: (n: string) => `Go to section ${n}`,
    analyze: 'Analyze JD skills',
    reanalyze: 'Assess again',
    analyzing: 'Assessing…',
    analyzingLong: 'Comparing the JD skills with your CV. This can take a while.',
    viewSkills: 'View JD skills',
    withCvLine: 'Compares the JD skills with the selected CV; results show in section 02. This shows which skills are listed in the CV.',
    pastedCvLimit: 'For a pasted JD we can read the required levels; CV comparison works only for listed jobs for now.',
    pastedHint: 'Select “Analyze JD skills” in section 01 before starting an assessment.',
    colCv: 'In your CV?',
    cvFound: 'Yes',
    cvUnknown: 'No',
    fitSummary: (m: number, n: number) => `Your CV lists ${m}/${n} skills identified in the JD.`,
    fitDetail: 'View overall CV–JD fit',
    cvNoneReady: 'No confirmed CV yet',
    cvManage: 'Manage CVs',
    noCvTitle: 'You are assessing without a CV',
    noCvBody: 'The result only shows which skills the JD needs and at what level, not how your real skills and experience compare, so it may not reflect where you stand. Pick a CV above to see how you match.',
    noCvBodyNoCv: 'The result only shows which skills the JD needs and at what level, not how your real skills and experience compare, so it may not reflect where you stand. Create and confirm a CV to see how you match.',
    testNote: `The test opens on its own page, one question at a time, with one shared time limit. Creating it uses one AI request. Skills under ${SKILL_PASS_SCORE} go into the learning path.`,
    fitTitle: 'See CV fit',
    fitSub: 'Match your CV with this JD and get CV fixes.',
    savedEmpty: 'No saved paths yet. Paste a JD in section 01 to build a path without a listed job.',
  },
};
