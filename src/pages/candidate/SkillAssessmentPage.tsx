import { useEffect, useState, type ReactNode } from 'react';
import { AI_QUEUE_MUTATION, useCandidateAi, useRegisterAiTask } from '../../layouts/CandidateAiTasks';
import { Link, useLocation, useSearchParams } from 'react-router-dom';
import { isAxiosError } from 'axios';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowRight, ArrowUpRight, Check, ChevronDown, ClipboardList, Clock, Info, Loader2, Target, X } from 'lucide-react';
import {
  SKILL_PASS_SCORE,
  enqueueLearningPath,
  getJdAssessment,
  getLearningPathForAssessment,
  getLatestJdAssessment,
  getLatestLearningPath,
  listSavedPastedLearningPaths,
  setLearningNodeStatus,
  skillTestHref,
  enqueueJdAssessment,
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
import { boxedPicker, JobPicker, jobPickerCopy } from './cv-job-fit/JobPicker';
import { JobDescription } from '../../components/jobs/JobContent';
import { StepStrip, type StepItem } from '../../components/common/StepStrip';
import { SkillRubricButton } from '../../components/common/SkillRubric';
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

const primaryButton =
  'inline-flex min-h-11 items-center justify-center gap-3 rounded-full bg-ink px-6 py-2.5 text-sm font-medium text-white transition-colors duration-150 hover:bg-brand-800 disabled:pointer-events-none disabled:opacity-50 cursor-pointer';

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
  const passed = session.score >= SKILL_PASS_SCORE;
  const skills = [...session.skillScores].sort((a, b) => a.score - b.score);
  return (
    <div className="pt-6">
      <div className="grid gap-x-[clamp(2rem,5vw,4.5rem)] gap-y-6 md:grid-cols-[minmax(0,13rem)_minmax(0,1fr)]">
        <div>
          <p className={`text-[clamp(3.5rem,7vw,5.25rem)] font-normal leading-none tracking-[-0.04em] tabular-nums ${passed ? 'text-brand' : 'text-danger'}`}>
            {session.score}%
          </p>
          <p className="mt-4 text-[13px] text-slate-700">
            {c.resultLine(session.correct, session.total)} · {c.passMark}
          </p>
          <p className={`mt-1 text-[13px] ${passed ? 'text-brand' : 'text-danger'}`}>
            {passed ? c.passedLine : c.missingPoints(SKILL_PASS_SCORE - session.score)}
          </p>
          {session.submittedAt && <p className="mt-1 text-[12px] text-slate-500">{c.doneAt(formatDay(session.submittedAt, vi))}</p>}
        </div>
        <ul className="border-t border-border md:border-t-0">
          {skills.map((s) => {
            const ok = s.score >= SKILL_PASS_SCORE;
            return (
              <li key={s.skill} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-6 gap-y-2 border-b border-border py-3 sm:grid-cols-[minmax(7rem,9rem)_minmax(0,1fr)_minmax(8rem,auto)]">
                <span className="truncate text-[15px] text-ink">{s.skill}</span>
                <span className="order-3 col-span-2 h-[2px] w-full bg-slate-200 sm:order-none sm:col-span-1">
                  <span className={`block h-full ${ok ? 'bg-brand' : 'bg-danger'}`} style={{ width: `${Math.max(s.score, 1)}%` }} />
                </span>
                <span className={`text-right text-[13px] tabular-nums ${ok ? 'text-brand' : 'text-danger'}`}>
                  {s.score}% · {ok ? c.passed : c.needPractice}
                </span>
              </li>
            );
          })}
        </ul>
      </div>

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

/** Đánh giá kỹ năng theo JD của một công việc (kèm CV nếu có), rồi lập lộ trình học cho kỹ năng còn yếu. */
export default function SkillAssessmentPage() {
  const { isVietnamese } = useTranslation();
  const c = isVietnamese ? copy.vi : copy.en;
  const pickerCopy = isVietnamese ? jobPickerCopy.vi : jobPickerCopy.en;
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();
  const jobId = searchParams.get('jobId') ?? '';
  const cvParam = searchParams.get('cvId') ?? '';
  const [jdOpen, setJdOpen] = useState(false);
  const historySessionId = searchParams.get('assessmentSessionId') ?? '';
  const [reviewOpen, setReviewOpen] = useState(!!historySessionId);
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
  const analyzedSkillNames = new Set(proficiencyRows.map((skill) => normSkill(skill.skill_name)));
  const unassessedJobSkills = !pastedMode && job
    ? job.skills.filter((name) => !analyzedSkillNames.has(normSkill(name)))
    : [];

  const contextKey = pastedMode && selectedSessionId ? ['pasted-session', selectedSessionId] : pastedMode ? ['pasted', pastedJd] : [jobId];
  const testKey = ['jdAssessment', ...contextKey, cvId];
  const pathKey = pastedMode && selectedSessionId
    ? ['learningPath', 'pasted-session', selectedSessionId, savedRoadmapId]
    : ['learningPath', ...contextKey, cvId];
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
    mutationFn: () => enqueueJdAssessment(jobId, cvId || undefined, pastedMode ? { jdText: pastedJd.trim() } : undefined),
    onSuccess: registerAiTask,
  });
  const buildPath = useMutation({
    mutationKey: AI_QUEUE_MUTATION,
    mutationFn: () => enqueueLearningPath({ jobId: pastedMode ? undefined : jobId, assessmentId: completedTest?.id }),
    onSuccess: registerAiTask,
  });
  const requestBuildPath = () => buildPath.mutate();
  const nodeStatus = useMutation({
    mutationFn: ({ nodeId, status }: { nodeId: string; status: LearningPathNode['status'] }) => setLearningNodeStatus(path!.id, nodeId, status),
    onSuccess: (data) => queryClient.setQueryData(pathKey, data),
  });

  // Quay về từ trang làm bài (#step-2 / #step-3): cuộn tới đúng phần khi dữ liệu đã tải.
  const { hash, key: locationKey } = useLocation();
  useEffect(() => {
    if (historySessionId) setReviewOpen(true);
  }, [historySessionId, locationKey]);
  const sectionsReady = !activeTestQuery.isLoading && !pathQuery.isLoading;
  useEffect(() => {
    if (!hash || !sectionsReady) return;
    document.getElementById(hash.slice(1))?.scrollIntoView({ behavior: 'smooth' });
  }, [hash, locationKey, sectionsReady]);

  const weakSkills = completedTest?.skillScores.filter((s) => s.score < SKILL_PASS_SCORE).map((s) => s.skill) ?? [];
  const pathBeforeTest = !!path && !!completedTest?.submittedAt && new Date(path.createdAt) < new Date(completedTest.submittedAt);
  const busyAi = ai.busy;
  const startingTest = startTest.isPending || (ai.active?.kind === 'ASSESSMENT'
    && (pastedMode ? !ai.active.job_id : ai.active.job_id === jobId));
  const buildingPath = buildPath.isPending || (ai.active?.kind === 'ROADMAP'
    && (pastedMode ? ai.active.assessment_id === completedTest?.id : ai.active.job_id === jobId));
  // Lộ trình theo CV cần bài đánh giá dùng đúng CV đó (backend trả 409 nếu thiếu).
  const canBuildPath = !!completedTest || (!pastedMode && !cvId);
  const doneNodes = path?.nodes.filter((n) => n.status === 'completed').length ?? 0;
  const testPassed = !!completedTest && completedTest.score >= SKILL_PASS_SCORE;

  const summary = [
    { label: c.jobTitle, value: pastedMode ? (pastedValid ? (isVietnamese ? 'JD đã dán' : 'Pasted JD') : c.stepNone) : job?.title ?? c.stepNone, sub: pastedMode ? '' : job?.company ?? '', tone: '' },
    {
      label: c.testTitle,
      value: completedTest ? `${completedTest.score}%` : session ? c.testOpen : c.stepNone,
      sub: completedTest ? (testPassed ? c.sumPassed : c.sumNotPassed) : '',
      tone: completedTest ? (testPassed ? 'text-brand' : 'text-danger') : '',
    },
    {
      label: c.pathTitle,
      value: path ? c.sumSkills(doneNodes, path.nodes.length) : c.stepNone,
      sub: path && path.nodes.length > 0 ? c.hoursLeft(hoursLeftOf(path)) : '',
      tone: '',
    },
  ];

  const lc = isVietnamese ? layoutCopy.vi : layoutCopy.en;
  const [skillTableOpen, setSkillTableOpen] = useState(false);
  const [fitListOpen, setFitListOpen] = useState(false);

  const cvSkills = new Set(selectedCv.data?.skills?.map(normSkill));
  const jdSkills = [...new Map(
    [...proficiencyRows.map((skill) => skill.skill_name), ...unassessedJobSkills]
      .filter((name) => name.trim())
      .map((name) => [normSkill(name), name]),
  ).values()];
  const hasCvComparison = !pastedMode && !!cvId && !!selectedCv.data && jdSkills.length > 0;
  const matchedSkills = jdSkills.filter((name) => cvSkills.has(normSkill(name)));
  const missingFromCv = jdSkills.filter((name) => !cvSkills.has(normSkill(name)));
  const fitSkillGroups = [
    { status: 'matched', label: lc.fitMatched, skills: matchedSkills },
    { status: 'missing', label: lc.fitMissing, skills: missingFromCv },
  ] as const;
  const analyzing = pastedMode && proficiencyPreview.isPending;
  const analyzed = previewIsCurrent && !!proficiencyPreview.data;
  const canAnalyze = pastedMode ? !busyAi && !analyzing && pastedValid : !!job;
  const analyzeSkills = () => {
    if (pastedMode) proficiencyPreview.mutate(pastedJd.trim());
    document.getElementById('step-proficiency')?.scrollIntoView({ behavior: 'smooth' });
  };

  const testReady = !pastedMode || analyzed;

  const headAction =
    (pastedMode ? !pastedValid : !job || (!selectedSessionId && testQuery.isPending)) || busyAi ? null : !session ? (
      <button type="button" onClick={() => startTest.mutate()} disabled={!testReady} className={`${primaryButton} shrink-0`}>
        {lc.testStart}
        <ArrowRight size={15} aria-hidden="true" />
      </button>
    ) : completedTest ? (
      <button type="button" onClick={() => startTest.mutate()} className={`${primaryButton} shrink-0`}>
        {c.newTest}
        <ArrowRight size={15} aria-hidden="true" />
      </button>
    ) : (
      <Link to={skillTestHref(session.id)} className={`${primaryButton} shrink-0`}>
        {c.continueTest}
        <ArrowRight size={15} aria-hidden="true" />
      </Link>
    );

  // Bảng mức kỹ năng: sắp theo mức yêu cầu giảm dần (chỉ đổi thứ tự hiển thị).
  const levelRows = [...proficiencyRows].sort((a, b) => (b.required_level ?? 0) - (a.required_level ?? 0));
  const levelCounts = [4, 3, 2, 1].map((lv) => ({ level: lv, count: proficiencyRows.filter((s) => s.required_level === lv).length }));
  const totalSkills = proficiencyRows.length + unassessedJobSkills.length;

  const hasSkills = proficiencyRows.length + unassessedJobSkills.length > 0;
  const stepItems: StepItem[] = [
    {
      id: 'step-1',
      title: c.jobTitle,
      value: summary[0].value === c.stepNone ? (isVietnamese ? 'Chưa chọn' : 'Not selected') : summary[0].value,
      sub: summary[0].sub || (cvId ? (isVietnamese ? 'Có dùng CV' : 'With CV') : (isVietnamese ? 'Chỉ theo JD' : 'JD only')),
      state: hasAssessmentTarget ? 'done' : 'current',
    },
    {
      id: 'step-proficiency',
      title: isVietnamese ? 'Mức kỹ năng JD' : 'JD skill levels',
      value: hasSkills ? (hasCvComparison ? `${matchedSkills.length}/${jdSkills.length} ${isVietnamese ? 'có trong CV' : 'in CV'}` : lc.skillCount(totalSkills)) : (isVietnamese ? 'Chưa có' : 'Not yet'),
      state: hasSkills ? 'done' : hasAssessmentTarget ? 'current' : 'todo',
    },
    {
      id: 'step-2',
      title: c.testTitle,
      value: summary[1].value === c.stepNone ? lc.testNone : summary[1].value,
      sub: summary[1].sub,
      tone: completedTest ? (testPassed ? 'good' : 'bad') : undefined,
      state: completedTest ? 'done' : hasSkills ? 'current' : 'todo',
    },
    {
      id: 'step-3',
      title: c.pathTitle,
      value: summary[2].value === c.stepNone ? lc.pathNoneSub : summary[2].value,
      sub: summary[2].sub,
      state: path ? (doneNodes === path.nodes.length && path.nodes.length > 0 ? 'done' : 'current') : completedTest ? 'current' : 'todo',
    },
  ];

  const testInfo = (
    <div className="flex flex-col gap-5 p-4 sm:p-5 lg:flex-row lg:items-center lg:justify-between">
      <dl className="grid flex-1 gap-4 sm:grid-cols-3">
        {lc.testInfo.map((item, index) => {
          const Icon = testInfoIcons[index];
          return (
            <div key={item.label} className="grid min-w-0 grid-cols-[auto_minmax(0,1fr)] gap-x-3">
              <span className="row-span-2 grid h-9 w-9 place-items-center rounded-lg bg-brand/10 text-brand" aria-hidden="true">
                <Icon size={16} />
              </span>
              <dt className="text-xs text-slate-600">{item.label}</dt>
              <dd className="mt-0.5 text-sm font-medium text-ink">{item.value}</dd>
            </div>
          );
        })}
      </dl>
      {headAction}
    </div>
  );

  return (
    <div className="w-full max-w-[min(100%,76rem)] pb-[clamp(2rem,5vw,4rem)]">
      <nav className="flex flex-wrap items-baseline gap-1.5 text-[13px] text-slate-600">
        <span>{c.crumbGroup}</span>
        <span>/</span>
        <span className="font-medium text-brand">{c.crumbPage}</span>
      </nav>

      <header className="mt-3">
        <h1 className="text-[clamp(2rem,3.4vw,3rem)] font-normal leading-[1.12] tracking-[-0.035em] text-ink">
          {c.heroA} <span className="text-brand">{c.heroB}</span>
        </h1>
        <p className="mt-4 max-w-[39rem] text-[15px] leading-7 text-slate-600">{c.introShort}</p>
      </header>

      {/* Thanh bước 01–04, cùng kiểu trang So khớp CV */}
      <StepStrip label={isVietnamese ? 'Các bước đánh giá kỹ năng' : 'Skill assessment steps'} steps={stepItems} />

      <div className="grid gap-x-[clamp(2rem,4vw,3.5rem)] lg:grid-cols-[minmax(0,1fr)_minmax(16rem,19rem)]">
        <div className="min-w-0">
          {/* 01 Công việc mục tiêu */}
          <Section id="step-1" index="01" title={c.jobTitle}>
            <div role="tablist" aria-label={isVietnamese ? 'Nguồn JD' : 'JD source'} className="mt-4 inline-flex rounded-full border border-border bg-white p-1">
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
                  className={`cursor-pointer rounded-full px-4 py-2 text-[13px] transition-colors ${pastedMode === tab.value ? 'bg-ink font-medium text-white' : 'text-slate-700 hover:text-ink'}`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
            {pastedMode && (
              <>
                <p className="mt-2 text-[12px] text-slate-500">
                  {isVietnamese ? 'Chưa có tin trong hệ thống? Dán nội dung JD từ TopCV, ITviec, LinkedIn… vào đây.' : 'Job not in the catalogue? Paste the JD from TopCV, ITviec, LinkedIn…'}
                </p>
                <label className="mt-4 block text-[13px] text-slate-600">{isVietnamese ? 'Nội dung JD (30–50.000 ký tự)' : 'JD text (30–50,000 characters)'}
                  <textarea value={pastedJd} maxLength={50000} rows={8} disabled={busyAi} placeholder={isVietnamese ? 'Dán phần mô tả công việc và yêu cầu ứng viên…' : 'Paste the job description and requirements…'} onChange={(event) => editPastedJd(event.target.value)} className="mt-1.5 block w-full rounded-lg border border-border bg-white p-3 text-sm leading-6 text-ink outline-none transition-colors focus:border-ink" />
                  <span className="mt-1 block text-right text-[12px] tabular-nums text-slate-500">{pastedJd.trim().length.toLocaleString()} / 50.000</span>
                </label>
              </>
            )}
            <div className={`grid gap-x-4 gap-y-4 ${pastedMode ? 'pt-2' : 'pt-5'} ${!pastedMode ? 'md:grid-cols-2' : ''}`}>
              {!pastedMode && <div className="min-w-0">
                <p className="text-[13px] text-slate-600">{c.jobLabel}</p>
                <div className={`mt-1.5 ${boxedPicker}`}>
                  {jobsQuery.isPending ? (
                    <p className="flex h-11 items-center rounded-lg border border-border bg-white px-4 text-sm text-slate-500">…</p>
                  ) : (
                    <JobPicker jobs={jobsQuery.data ?? []} selectedId={jobId} activity={activity} onSelect={selectJob} c={pickerCopy} label={c.jobLabel} />
                  )}
                </div>
              </div>}
              <div className={`min-w-0 ${pastedMode ? 'md:max-w-[50%] md:pr-2' : ''}`}>
                <div className="flex items-baseline justify-between gap-3">
                  <label htmlFor="assess-cv" className="block text-[13px] text-slate-600">
                    {c.cvLabel}
                  </label>
                  {cvsLoaded && readyCvs.length === 0 && (
                    <Link to="/candidate/resumes" className={`${textLink} text-[12px] text-ink`}>{lc.cvManage}</Link>
                  )}
                </div>
                <div className="relative mt-1.5">
                  <select id="assess-cv" value={cvId} onChange={(e) => selectCv(e.target.value)} disabled={busyAi || readyCvs.length === 0} className={boxField}>
                    {readyCvs.map((cv) => (
                      <option key={cv.id} value={cv.id}>
                        {cv.name}
                      </option>
                    ))}
                    <option value="">{!cvsLoaded ? '…' : readyCvs.length === 0 ? lc.cvNoneReady : c.cvNone}</option>
                  </select>
                  <ChevronDown size={15} aria-hidden="true" className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-slate-500" />
                </div>
              </div>
            </div>

            <div className="mt-4 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              {!pastedMode && job ? (
                <p className="flex flex-wrap items-baseline gap-x-4 gap-y-1 text-[13px] leading-6 text-slate-600">
                  <span>{[job.company, job.location].filter(Boolean).join(' · ')}</span>
                  <button type="button" onClick={() => setJdOpen((o) => !o)} aria-expanded={jdOpen} className={`${textLink} text-[13px] text-ink`}>
                    {jdOpen ? c.hideJd : c.readJd}
                  </button>
                  <Link to={`/candidate/jobs/${job.id}`} className={`${textLink} text-[13px] text-ink`}>
                    {c.viewJob}
                  </Link>
                </p>
              ) : !hasAssessmentTarget ? (
                <p className="text-[13px] text-slate-500">{targetHint}</p>
              ) : <span />}
              {/* Mục 01: đánh giá kỹ năng JD (+ CV nếu có). Làm bài test nằm ở mục 03. */}
              <button type="button" onClick={analyzeSkills} disabled={!canAnalyze} className={`${primaryButton} shrink-0`}>
                {analyzing && <Loader2 size={15} className="animate-spin" aria-hidden="true" />}
                {analyzing ? lc.analyzing : pastedMode ? (analyzed ? lc.reanalyze : lc.analyze) : lc.viewSkills}
                {!analyzing && <ArrowRight size={15} aria-hidden="true" />}
              </button>
            </div>
            {hasAssessmentTarget && cvsLoaded && (cvId ? (
              <p className="mt-2 text-[12px] text-slate-500 sm:text-right">{pastedMode ? lc.pastedCvLimit : lc.withCvLine}</p>
            ) : (
              <div role="note" className="mt-4 border-l-2 border-warning pl-4 text-[13px] leading-6">
                <p className="font-medium text-ink">{lc.noCvTitle}</p>
                <p className="text-slate-600">{readyCvs.length > 0 ? lc.noCvBody : lc.noCvBodyNoCv}</p>
              </div>
            ))}

            {!pastedMode && jdOpen && job && (
              <div className="mt-5 border-t border-border">
                <JobDescription job={job} moreLabel={c.moreJd} lessLabel={c.lessJd} />
              </div>
            )}
          </Section>

          {/* 02 Mức kỹ năng JD yêu cầu */}
          <Section
            id="step-proficiency"
            index="02"
            title={isVietnamese ? 'Mức kỹ năng JD yêu cầu' : 'Required skill proficiency'}
            action={totalSkills > 0 ? <span className="text-[13px] tabular-nums text-slate-500">{lc.skillCount(totalSkills)}</span> : undefined}
          >
            {pastedMode && pastedValid && !previewIsCurrent && !proficiencyPreview.isPending && (
              <p className="border-b border-border py-4 text-[13px] text-slate-600">{lc.pastedHint}</p>
            )}
            {pastedMode && proficiencyPreview.isPending && <Working text={lc.analyzingLong} />}
            {pastedMode && previewIsCurrent && proficiencyPreview.isError && (
              <p role="alert" className="mt-3 text-[13px] text-danger">
                {authErrorMessage(proficiencyPreview.error, isVietnamese ? 'Không phân tích được JD.' : 'Could not analyze the JD.')}
              </p>
            )}
            {!pastedMode && cvId && selectedCv.isFetching && !selectedCv.data && <Loading />}
            {!pastedMode && selectedCv.isError && <ErrorLine error={selectedCv.error} c={c} />}
            {hasCvComparison && (
              <div className="space-y-3 border-b border-border py-4">
                <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-2">
                  <p className="text-[15px] text-ink">
                    {lc.fitSummary(matchedSkills.length, jdSkills.length)}
                  </p>
                  <span className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
                    <button type="button" onClick={() => setFitListOpen((o) => !o)} aria-expanded={fitListOpen} className={`${textLink} inline-flex items-center gap-1 text-[13px] text-ink`}>
                      {fitListOpen ? (isVietnamese ? 'Ẩn danh sách' : 'Hide lists') : (isVietnamese ? 'Xem danh sách' : 'Show lists')}
                      <ChevronDown size={13} aria-hidden="true" className={`transition-transform ${fitListOpen ? 'rotate-180' : ''}`} />
                    </button>
                    <Link to={`/candidate/cv-job-fit?jobId=${jobId}&cvId=${cvId}`} className={`${textLink} text-[13px] text-ink`}>{lc.fitDetail}</Link>
                  </span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-ink/10" aria-hidden="true">
                  <div className="h-full rounded-full bg-brand" style={{ width: `${jdSkills.length ? Math.round((matchedSkills.length / jdSkills.length) * 100) : 0}%` }} />
                </div>
                {fitListOpen && <dl className="grid items-start gap-3 md:grid-cols-2">
                  {fitSkillGroups.map(({ status, label, skills }) => {
                    const { Icon, tone } = fitSkillStyles[status];
                    return (
                      <div key={status} className="min-w-0 overflow-hidden rounded-xl border border-border bg-surface">
                        <dt className={`flex items-center gap-2 px-4 py-3 text-sm font-semibold ${tone}`}>
                          <Icon size={16} className="shrink-0" aria-hidden="true" />
                          <span>{label}</span>
                          <span className="ml-auto rounded-full border border-ink/15 px-2 py-0.5 text-xs tabular-nums">
                            {skills.length}
                          </span>
                        </dt>
                        <dd className="px-4 text-sm">
                          {skills.length ? (
                            <ul className="divide-y divide-border">
                              {skills.map((name) => <li key={normSkill(name)} className="break-words py-2.5 text-ink">{name}</li>)}
                            </ul>
                          ) : (
                            <p className="py-3 text-slate-600">{lc.fitEmpty}</p>
                          )}
                        </dd>
                      </div>
                    );
                  })}
                </dl>}
              </div>
            )}
            {cvId && selectedCv.data && hasAssessmentTarget && (pastedMode ? pastedValid : !!job) && (
              <ExperienceFit cv={selectedCv.data} job={pastedMode ? undefined : job} jdText={pastedMode ? pastedJd : undefined} className="mt-4" />
            )}
            {!hasAssessmentTarget ? (
              <Muted>{targetHint}</Muted>
            ) : !pastedMode && !job ? (
              <Loading />
            ) : !proficiencyRows.length && !unassessedJobSkills.length ? (
              pastedMode && !previewIsCurrent ? null : <Muted>{isVietnamese ? 'Chưa nhận diện được kỹ năng từ JD.' : 'No skills have been identified from this job description.'}</Muted>
            ) : (
              <>
                <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 pt-4">
                  {proficiencyRows.length > 0 ? (
                    <ul className="flex flex-wrap items-center gap-x-6 gap-y-2 text-[13px] text-slate-600">
                      {levelCounts.map(({ level, count }) => (
                        <li key={level} className="flex items-center gap-2">
                          <LevelDots level={level} />
                          <span>{lc.levels[level - 1]}</span>
                          <span className="font-medium tabular-nums text-ink">{count}</span>
                        </li>
                      ))}
                      <li><SkillRubricButton label={isVietnamese ? 'Xem thang mức L0–L4' : 'View the L0–L4 scale'} /></li>
                    </ul>
                  ) : <span />}
                  <button
                    type="button"
                    onClick={() => setSkillTableOpen((o) => !o)}
                    aria-expanded={skillTableOpen}
                    className="inline-flex items-center gap-1.5 rounded-full border border-ink/20 px-3.5 py-1.5 text-[13px] text-ink transition-colors hover:border-ink"
                  >
                    {skillTableOpen
                      ? (isVietnamese ? 'Ẩn bảng chi tiết' : 'Hide details')
                      : (isVietnamese ? `Xem bảng chi tiết (${totalSkills})` : `Show details (${totalSkills})`)}
                    <ChevronDown size={14} aria-hidden="true" className={`transition-transform ${skillTableOpen ? 'rotate-180' : ''}`} />
                  </button>
                </div>
                {skillTableOpen && <>
                <div className={`mt-3 hidden gap-x-5 border-b border-ink pb-2 text-[12px] font-medium text-slate-600 md:grid ${hasCvComparison ? rowColsCv : rowCols}`}>
                  <span>{lc.colSkill}</span>
                  <span className="inline-flex items-center gap-1.5">{lc.colLevel}<SkillRubricButton className="h-4 w-4" /></span>
                  {hasCvComparison && <span>{lc.colCv}</span>}
                  <span>{lc.colMeaning}</span>
                </div>
                <ul className="border-t border-ink md:border-t-0">
                  {levelRows.map((skill) => {
                    const level = skill.status === 'NOT_ASSESSED' ? null : skill.required_level;
                    const label = skill.status === 'NOT_ASSESSED'
                      ? (isVietnamese ? 'Chưa đánh giá' : 'Not assessed')
                      : level === null
                        ? (isVietnamese ? 'Chưa đủ bằng chứng' : 'Insufficient evidence')
                        : lc.levels[level - 1] ?? skill.level_label ?? `${level}/4`;
                    const meaning = level !== null && lc.meanings[level - 1]
                      ? lc.meanings[level - 1]
                      : skill.status === 'NOT_ASSESSED' && isVietnamese ? 'AI chưa trả kết quả cho kỹ năng này.' : skill.reason;
                    const detail = [skill.evidence && `“${skill.evidence}”`, skill.reason].filter(Boolean).join('\n');
                    return (
                      <SkillLevelRow key={skill.skill_id} name={skill.skill_name} level={level} label={label} meaning={meaning} title={detail || undefined} cv={hasCvComparison ? cvCell(cvSkills.has(normSkill(skill.skill_name)), lc) : undefined} />
                    );
                  })}
                  {unassessedJobSkills.map((skill) => (
                    <SkillLevelRow
                      key={`unassessed-${skill}`}
                      name={skill}
                      cv={hasCvComparison ? cvCell(cvSkills.has(normSkill(skill)), lc) : undefined}
                      level={null}
                      label={isVietnamese ? 'Chưa phân tích mức độ' : 'Proficiency not analyzed'}
                      meaning={isVietnamese
                        ? 'Kỹ năng được nhận diện trong tin tuyển dụng; chưa có kết quả đánh giá mức yêu cầu.'
                        : 'This skill was identified in the job description; its required proficiency has not been assessed yet.'}
                    />
                  ))}
                </ul>
                </>}
                <p className="mt-3 text-[12px] leading-5 text-slate-500">{lc.levelNote}</p>
              </>
            )}
          </Section>

          {/* 03 Bài đánh giá / kết quả */}
          <Section
            id="step-2"
            index="03"
            title={completedTest && !busyAi ? c.resultTitle : c.testTitle}
            action={
              completedTest && !busyAi ? (
                <button type="button" onClick={() => setReviewOpen((o) => !o)} aria-expanded={reviewOpen} className={`${textLink} text-[13px] text-brand hover:text-ink`}>
                  {reviewOpen ? c.hideReview : c.review}
                </button>
              ) : undefined
            }
          >
            {!hasAssessmentTarget ? (
              <Muted>{targetHint}</Muted>
            ) : activeTestQuery.isLoading ? (
              <Loading />
            ) : activeTestQuery.isError ? (
              <ErrorLine error={activeTestQuery.error} c={c} />
            ) : startingTest ? (
              <Working text={c.testCreating} />
            ) : !session ? (
              <div className="mt-4 overflow-hidden rounded-xl border border-border bg-surface">
                {testInfo}
                {!testReady ? (
                  <p className="border-t border-border px-4 py-3 text-sm leading-6 text-ink sm:px-5">
                    {lc.testNeedsAnalysis}{' '}
                    <button type="button" onClick={() => document.getElementById('step-1')?.scrollIntoView({ behavior: 'smooth' })} className={`${textLink} text-[13px] text-ink`}>{lc.goStep1}</button>
                  </p>
                ) : hasCvComparison ? (
                  <div className="space-y-3 border-t border-border px-4 py-4 sm:px-5">
                    <p className="text-sm leading-6 text-slate-700">{lc.testFromFit}</p>
                    {missingFromCv.length > 0 && (
                      <details className="group rounded-lg border border-border">
                        <summary className="flex cursor-pointer list-none items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium text-ink focus-visible:outline focus-visible:outline-brand [&::-webkit-details-marker]:hidden">
                          <span>{lc.testWeak}</span>
                          <span className="rounded-full bg-brand/10 px-2 py-0.5 text-xs tabular-nums text-brand">{missingFromCv.length}</span>
                          <ChevronDown size={15} className="ml-auto shrink-0 text-slate-500 transition-transform group-open:rotate-180" aria-hidden="true" />
                        </summary>
                        <ul className="divide-y divide-border border-t border-border px-3 text-sm">
                          {missingFromCv.map((name) => <li key={normSkill(name)} className="break-words py-2.5 text-ink">{name}</li>)}
                        </ul>
                      </details>
                    )}
                  </div>
                ) : null}
                <p className="flex items-start gap-2 border-t border-border bg-brand/5 px-4 py-3 text-[13px] leading-5 text-slate-700 sm:px-5">
                  <Info size={15} className="mt-0.5 shrink-0 text-brand" aria-hidden="true" />
                  <span>{lc.testNote}</span>
                </p>
              </div>
            ) : session.status === 'in_progress' ? (
              <OpenTest session={session} c={c} />
            ) : (
              <>
                <AssessmentResult key={session.id} session={session} c={c} vi={isVietnamese} reviewOpen={reviewOpen} />
                {headAction && <div className="mt-6 flex justify-end">{headAction}</div>}
              </>
            )}
            <ErrorLine error={startTest.error} c={c} />
          </Section>

          {/* 04 Lộ trình học */}
          <Section
            id="step-3"
            index="04"
            title={c.pathTitle}
            action={
              path && !busyAi && canBuildPath ? (
                <button type="button" onClick={requestBuildPath} className={`${textLink} text-[13px] text-brand hover:text-ink`}>
                  {c.pathRebuild}
                </button>
              ) : undefined
            }
          >
            {!hasAssessmentTarget ? (
              <Muted>{targetHint}</Muted>
            ) : canLoadPath && pathQuery.isPending ? (
              <Loading />
            ) : pathQuery.isError ? (
              <ErrorLine error={pathQuery.error} c={c} />
            ) : buildingPath ? (
              <Working text={c.pathCreating} />
            ) : !path ? (
              <div className="flex flex-col gap-4 py-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="max-w-[44rem]">
                  <p className="text-[15px] leading-7 text-ink">
                    {completedTest ? (weakSkills.length ? c.pathWeak(weakSkills.join(', ')) : c.pathAllPass) : cvId ? c.pathNeedsTest : c.pathLocked}
                    {' '}{c.pathNote}
                  </p>
                  {canBuildPath && <p className="mt-1 text-[13px] text-slate-500">
                    {isVietnamese ? 'Tạo lộ trình cần gói AI trả phí hoặc đủ token đã mua.' : 'Creating a path requires a paid AI plan or enough purchased tokens.'}
                  </p>}
                </div>
                {completedTest ? (
                  <button type="button" onClick={requestBuildPath} disabled={busyAi} className={`${primaryButton} shrink-0`}>
                    {c.pathCreate}
                    <ArrowRight size={15} aria-hidden="true" />
                  </button>
                ) : (
                  canBuildPath && (
                    <button type="button" onClick={requestBuildPath} disabled={busyAi} className={`${textLink} shrink-0 text-[13px] text-slate-600`}>
                      {c.pathWithoutTest}
                    </button>
                  )
                )}
              </div>
            ) : (
              <div>
                {(path.outdated || pathBeforeTest) && (
                  <p className="mt-4 border-l-2 border-warning pl-4 text-sm leading-6 text-ink">
                    {path.outdated ? c.outdated : c.pathStale}
                  </p>
                )}
                {!pastedMode && job && hoursLeftOf(path) > 0 && (
                  <DeadlineFit hoursLeft={hoursLeftOf(path)} deadline={job.validThrough ?? job.externalSource?.applicationDeadline} className="mt-4" />
                )}
                <PathView path={path} c={c} busy={nodeStatus.isPending} onStatus={(nodeId, status) => nodeStatus.mutate({ nodeId, status })} />
              </div>
            )}
            <RoadmapBuildError error={buildPath.error} c={c} vi={isVietnamese} />
            <ErrorLine error={nodeStatus.error} c={c} />
          </Section>
        </div>

        {/* Cột phải: độ phù hợp CV, lịch sử kiểm tra, lộ trình đã lưu */}
        <aside className="min-w-0 lg:pt-[clamp(3rem,6vw,4.5rem)]">
          {!pastedMode && job && (
            <Link
              to={`/candidate/cv-job-fit?jobId=${job.id}${cvId ? `&cvId=${cvId}` : ''}`}
              className="group mt-[clamp(3rem,6vw,4.5rem)] flex items-center justify-between gap-4 border-y border-border border-t-ink py-5 lg:mt-0"
            >
              <span className="min-w-0">
                <span className="block text-[15px] font-medium text-ink transition-colors group-hover:text-brand">{lc.fitTitle}</span>
                <span className="mt-1 block text-[13px] leading-5 text-slate-600">{lc.fitSub}</span>
              </span>
              <ArrowRight size={16} aria-hidden="true" className="shrink-0 text-brand transition-transform group-hover:translate-x-0.5" />
            </Link>
          )}

          <section id="step-history" className="mt-[clamp(2rem,4vw,2.5rem)] scroll-mt-6">
            <AssessmentHistory
              vi={isVietnamese}
              onOpen={(item) => {
                setPastedMode(false);
                updateParams({ jobId: item.jobId, cvId: item.resumeId || 'none', pastedSessionId: '', assessmentSessionId: '', roadmapId: '' });
                setReviewOpen(false);
                document.getElementById('step-1')?.scrollIntoView({ behavior: 'smooth' });
              }}
            />
          </section>

          <section id="saved-pasted-paths" className="mt-[clamp(2rem,4vw,2.5rem)] scroll-mt-6">
            <h2 className="border-b border-ink pb-2.5 text-[15px] font-medium text-ink">{isVietnamese ? 'Lộ trình đã lưu từ JD dán' : 'Saved paths from pasted JDs'}</h2>
            {savedPaths.isPending ? <Loading /> : savedPaths.isError ? <ErrorLine error={savedPaths.error} c={c} /> :
              savedPaths.data.length === 0 ? (
                <p className="py-4 text-[13px] leading-6 text-slate-600">{lc.savedEmpty}</p>
              ) : (
                <ul>
                  {savedPaths.data.map(({ id, assessmentId, title, createdAt }) => (
                    <li key={id} className="border-b border-border py-3">
                      <Link to={`/candidate/skill-assessment?${new URLSearchParams({ pastedSessionId: assessmentId, roadmapId: id })}#step-3`} className="block text-[14px] leading-5 text-ink transition-colors hover:text-brand">
                        {title}
                      </Link>
                      <time dateTime={createdAt} className="mt-0.5 block text-[12px] text-slate-500">
                        {new Date(createdAt).toLocaleDateString(isVietnamese ? 'vi-VN' : 'en-GB')}
                      </time>
                    </li>
                  ))}
                </ul>
              )}
          </section>
        </aside>
      </div>
    </div>
  );
}

// ─── Layout helpers (chỉ giao diện) ─────────────────────────────────────────

const boxField =
  'flex h-11 w-full min-w-0 cursor-pointer appearance-none items-center rounded-lg border border-border bg-white py-2 pl-4 pr-10 text-left text-[14px] text-ink outline-none transition-colors hover:border-slate-400 focus-visible:border-ink disabled:opacity-60';

function LevelDots({ level }: { level: number }) {
  return (
    <span className="inline-flex gap-[3px]" aria-hidden="true">
      {[1, 2, 3, 4].map((i) => (
        <span key={i} className={`h-[7px] w-[7px] rounded-[1.5px] ${i <= level ? 'bg-brand' : 'bg-slate-300'}`} />
      ))}
    </span>
  );
}

function LevelBar({ level }: { level: number | null }) {
  return (
    <span className="inline-flex shrink-0 gap-1" aria-hidden="true">
      {[1, 2, 3, 4].map((i) => (
        <span key={i} className={`h-[5px] w-[22px] rounded-full ${level !== null && i <= level ? 'bg-brand' : 'bg-slate-200'}`} />
      ))}
    </span>
  );
}

const rowCols = 'md:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)_minmax(0,1.3fr)]';
const rowColsCv = 'md:grid-cols-[minmax(0,1fr)_minmax(0,0.95fr)_minmax(0,0.7fr)_minmax(0,1.2fr)]';

function SkillLevelRow({ name, level, label, meaning, title, cv }: { name: string; level: number | null; label: string; meaning: string; title?: string; cv?: ReactNode }) {
  return (
    <li title={title} className={`grid grid-cols-1 gap-x-5 gap-y-1.5 border-b border-border py-3 md:items-center ${cv ? rowColsCv : rowCols}`}>
      <span className="min-w-0 text-[15px] font-medium text-ink">{name}</span>
      <span className="flex items-center gap-2.5">
        <LevelBar level={level} />
        <span className={`text-[13px] ${level === null ? 'text-slate-500' : 'text-ink'}`}>{label}</span>
      </span>
      {cv}
      <span className="text-[13px] leading-5 text-slate-600">{meaning}</span>
    </li>
  );
}


/** Khoá so sánh kỹ năng: gộp các cách viết khác nhau (ReactJS = React) trước khi so CV với JD. */
const normSkill = (name: string) => foldText(canonicalSkill(name));

const fitSkillStyles = {
  matched: { Icon: Check, tone: 'bg-brand/10 text-brand' },
  missing: { Icon: X, tone: 'bg-red-50 text-red-800' },
};

function cvCell(found: boolean, lc: typeof layoutCopy.vi) {
  return (
    <span className={`flex items-center gap-2 text-[13px] ${found ? 'text-brand' : 'text-slate-500'}`}>
      <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${found ? 'bg-brand' : 'bg-slate-300'}`} aria-hidden="true" />
      {found ? lc.cvFound : lc.cvUnknown}
    </span>
  );
}

const layoutCopy = {
  vi: {
    testNone: 'Chưa làm',
    testNoneSub: 'Bước tiếp theo',
    pathNoneSub: 'Có sau bài đánh giá',
    skillCount: (n: number) => `${n} kỹ năng`,
    levels: ['L1 · Cơ bản', 'L2 · Trung bình', 'L3 · Khá', 'L4 · Thành thạo'],
    meanings: [
      'Biết khái niệm, dùng được khi có hướng dẫn.',
      'Tự làm được việc thường gặp.',
      'Làm độc lập, xử lý được tình huống khó.',
      'Thiết kế giải pháp, hướng dẫn người khác.',
    ],
    colSkill: 'Kỹ năng',
    colLevel: 'Mức JD yêu cầu',
    colMeaning: 'Nghĩa là',
    levelNote: 'Mức yêu cầu do AI đọc từ JD. Điểm của bạn cho từng kỹ năng hiện ở mục 03 sau khi làm bài đánh giá.',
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
    analyze: 'Đánh giá kỹ năng',
    reanalyze: 'Đánh giá lại',
    analyzing: 'Đang đánh giá…',
    analyzingLong: 'Đang đối chiếu kỹ năng trong JD với CV. Việc này có thể mất một lúc.',
    viewSkills: 'Xem kỹ năng JD',
    withCvLine: 'So kỹ năng JD yêu cầu với CV đã chọn, kết quả hiện ở mục 02. Kết quả cho biết kỹ năng nào có trong CV.',
    pastedCvLimit: 'Với JD dán, hệ thống mới đọc được mức kỹ năng JD yêu cầu; so với CV hiện chỉ áp dụng cho công việc có trong hệ thống.',
    pastedHint: 'Bấm "Đánh giá kỹ năng" ở mục 01 để AI đọc mức kỹ năng JD yêu cầu.',
    colCv: 'Có trong CV?',
    cvFound: 'Có',
    cvUnknown: 'Không',
    fitSummary: (m: number, n: number) => `CV có ${m}/${n} kỹ năng ghi nhận từ JD.`,
    fitMatched: 'Kỹ năng có trong CV',
    fitMissing: 'Kỹ năng chưa thấy trong CV',
    fitEmpty: 'Không có kỹ năng nào trong nhóm này',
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
    levels: ['L1 · Basic', 'L2 · Intermediate', 'L3 · Advanced', 'L4 · Expert'],
    meanings: [
      'Knows the concepts, can use it with guidance.',
      'Handles common tasks independently.',
      'Works independently, handles hard cases.',
      'Designs solutions and mentors others.',
    ],
    colSkill: 'Skill',
    colLevel: 'Required level',
    colMeaning: 'Meaning',
    levelNote: 'Required levels are read from the JD by AI. Your per-skill scores appear in section 03 after the assessment.',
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
    analyze: 'Assess skills',
    reanalyze: 'Assess again',
    analyzing: 'Assessing…',
    analyzingLong: 'Comparing the JD skills with your CV. This can take a while.',
    viewSkills: 'View JD skills',
    withCvLine: 'Compares the JD skills with the selected CV; results show in section 02. This shows which skills are listed in the CV.',
    pastedCvLimit: 'For a pasted JD we can read the required levels; CV comparison works only for listed jobs for now.',
    pastedHint: 'Press "Assess skills" in section 01 to read the required levels from the JD.',
    colCv: 'In your CV?',
    cvFound: 'Yes',
    cvUnknown: 'No',
    fitSummary: (m: number, n: number) => `Your CV lists ${m}/${n} skills identified in the JD.`,
    fitMatched: 'Skills listed in the CV',
    fitMissing: 'Skills not listed in the CV',
    fitEmpty: 'No skills in this group',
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
