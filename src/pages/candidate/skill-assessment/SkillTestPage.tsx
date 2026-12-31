import { dialogs, notifyFailure, useNotificationStore } from '../../../app/notifications';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, ArrowRight, Check, Clock, Flag, Loader2, X } from 'lucide-react';
import {
  getJdAssessment,
  saveJdAssessmentAnswer,
  submitJdAssessment,
  type JdAssessment,
} from '../../../services/skillPathService';
import { useTranslation } from '../../../i18n';
import { Loading } from '../../../components/ui';
import { SiteFooter } from '../../../components/common/SiteFooter';
import { ErrorLine, skillPathCopy, type Copy } from '../SkillAssessmentPage';

const copy = {
  vi: {
    exit: 'Thoát',
    exitHint: 'Câu trả lời đã được lưu. Thời gian vẫn tiếp tục chạy.',
    kicker: 'Bài đánh giá kỹ năng',
    resultKicker: 'Kết quả bài đánh giá',
    untitled: 'Bài đánh giá theo JD',
    remaining: 'Còn lại',
    saved: 'Đã lưu',
    saving: 'Đang lưu',
    selectAll: 'Chọn tất cả đáp án đúng.',
    keys: 'Phím A–D để chọn đáp án, ← → để chuyển câu.',
    navigator: 'Danh sách câu hỏi',
    legendDone: 'Đã trả lời',
    legendTodo: 'Chưa trả lời',
    flag: 'Gắn cờ xem lại',
    unflag: 'Bỏ cờ',
    flagged: 'Đã gắn cờ',
    confirmTitle: 'Nộp bài?',
    confirmAll: 'Bạn đã trả lời tất cả câu hỏi. Sau khi nộp sẽ không sửa được nữa.',
    confirmMissing: (n: number) => `Bạn còn ${n} câu chưa trả lời. Câu bỏ trống được tính là sai.`,
    keepGoing: 'Làm tiếp',
    back: 'Về trang đánh giá',
    buildPath: 'Lập lộ trình học',
    newTest: 'Làm bài mới',
    notFound: 'Không tìm thấy bài đánh giá này.',
  },
  en: {
    exit: 'Exit',
    exitHint: 'Your answers are saved. The timer keeps running.',
    kicker: 'Skill assessment',
    resultKicker: 'Assessment result',
    untitled: 'JD assessment',
    remaining: 'Left',
    saved: 'Saved',
    saving: 'Saving',
    selectAll: 'Select all correct answers.',
    keys: 'Press A–D to answer, ← → to move between questions.',
    navigator: 'Questions',
    legendDone: 'Answered',
    legendTodo: 'Not answered',
    flag: 'Flag for review',
    unflag: 'Remove flag',
    flagged: 'Flagged for review',
    confirmTitle: 'Submit the test?',
    confirmAll: 'Every question is answered. You cannot change answers after submitting.',
    confirmMissing: (n: number) => `${n} questions are still unanswered. Blank answers count as wrong.`,
    keepGoing: 'Keep going',
    back: 'Back to assessment',
    buildPath: 'Build learning path',
    newTest: 'Take a new one',
    notFound: 'This assessment was not found.',
  },
};
type TestCopy = typeof copy.vi;

const actionButton =
  'inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-[#256b42] px-6 py-2.5 text-sm font-medium text-white transition-colors duration-150 hover:bg-[#1c5534] disabled:pointer-events-none disabled:opacity-50 cursor-pointer';
const outlineButton =
  'inline-flex min-h-11 items-center justify-center gap-2 rounded-full border border-slate-400 px-5 py-2.5 text-sm text-ink transition-colors duration-150 hover:border-ink disabled:pointer-events-none disabled:opacity-40 cursor-pointer';

const formatTime = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;

/** Đường dẫn tới một bước của luồng đánh giá, giữ đúng công việc và CV của bài. */
function assessmentHref(session: JdAssessment | undefined, step: 'result' | 'test-result' = 'result') {
  if (!session) return '/candidate/skill-assessment';
  const params = new URLSearchParams({ cvId: session.resumeId || 'none' });
  if (session.jobId) params.set('jobId', session.jobId);
  else params.set('pastedSessionId', session.id);
  return `/candidate/skill-assessment/${step}?${params}`;
}

function TopBar({ session, t, timer }: { session?: JdAssessment; t: TestCopy; timer?: { remaining: number; total: number } }) {
  const done = session?.status === 'completed';
  return (
    <header className="sticky top-0 z-20 border-b border-border bg-canvas/95 backdrop-blur">
      <div className="mx-auto flex max-w-[72rem] items-center gap-4 px-4 py-3 sm:px-8">
        <Link to={assessmentHref(session)} title={done ? undefined : t.exitHint} className="inline-flex shrink-0 items-center gap-1.5 text-[13px] text-slate-600 transition-colors hover:text-ink">
          <X size={15} aria-hidden="true" />
          {t.exit}
        </Link>
        <div className="min-w-0 flex-1 border-l border-border pl-4">
          <p className="text-[11px] uppercase tracking-[0.08em] text-slate-500">{done ? t.resultKicker : t.kicker}</p>
          <p className="truncate text-[15px] text-ink">{session?.jobTitle || t.untitled}</p>
        </div>
        {timer && (
          <div
            role="timer"
            aria-label={t.remaining}
            className={`inline-flex shrink-0 items-center gap-2 rounded-full border px-3.5 py-1.5 text-[15px] tabular-nums ${
              timer.remaining <= 60 ? 'border-danger text-danger' : 'border-border text-ink'
            }`}
          >
            <Clock size={15} aria-hidden="true" />
            {formatTime(timer.remaining)}
            <span className="hidden text-[12px] text-slate-500 sm:inline">/ {formatTime(timer.total)}</span>
          </div>
        )}
      </div>
    </header>
  );
}

const flaggedQuestionsKey = (sessionId: string) => 'assessment:flagged-questions:' + sessionId;

function readFlaggedQuestions(session: JdAssessment) {
  try {
    const stored: unknown = JSON.parse(sessionStorage.getItem(flaggedQuestionsKey(session.id)) ?? '[]');
    if (Array.isArray(stored)) {
      const known = new Set(session.questions.map(({ id }) => id));
      return new Set<string>(stored.filter((id): id is string => typeof id === 'string' && known.has(id)));
    }
  } catch {
    // Flags can still be tracked in memory when storage is unavailable.
  }
  return new Set<string>();
}

function TestRunner({ session, c, t, onSubmit, submitting, submitError }: { session: JdAssessment; c: Copy; t: TestCopy; onSubmit: () => Promise<void>; submitting: boolean; submitError: unknown }) {
  const [index, setIndex] = useState(() => Math.max(0, session.questions.findIndex((q) => !session.answers[q.id])));
  const [answers, setAnswers] = useState<Record<string, string>>(session.answers);
  const [flagged, setFlagged] = useState(() => readFlaggedQuestions(session));
  useEffect(() => {
    try {
      if (flagged.size) sessionStorage.setItem(flaggedQuestionsKey(session.id), JSON.stringify([...flagged]));
      else sessionStorage.removeItem(flaggedQuestionsKey(session.id));
    } catch {
      // Flags stay available in memory for this view.
    }
  }, [flagged, session.id]);
  const submitConfirmation = useRef<AbortController | null>(null);
  useEffect(() => () => submitConfirmation.current?.abort(), []);
  const [now, setNow] = useState(Date.now);
  const didAutoSubmit = useRef(false);
  const deadline = Date.parse(session.expiresAt);
  const timed = Number.isFinite(deadline);
  const remaining = timed ? Math.max(0, Math.ceil((deadline - now) / 1000)) : session.timeLimitSeconds;
  const expired = timed && remaining === 0;

  const save = useMutation({
    mutationFn: ({ questionId, optionId }: { questionId: string; optionId: string }) => saveJdAssessmentAnswer(session.id, questionId, optionId),
    // Hiện lựa chọn ngay, trả lại lựa chọn cũ nếu lưu lỗi.
    onMutate: ({ questionId, optionId }) => {
      const previous = answers[questionId];
      setAnswers((a) => ({ ...a, [questionId]: optionId }));
      return { questionId, previous };
    },
    onError: (_e, _v, ctx) => {
      if (!ctx) return;
      setAnswers((a) => {
        const next = { ...a };
        if (ctx.previous) next[ctx.questionId] = ctx.previous;
        else delete next[ctx.questionId];
        return next;
      });
    },
  });
  const saving = save.isPending;
  const locked = expired || submitting;

  useEffect(() => {
    if (!timed || expired) return;
    const timer = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(timer);
  }, [timed, expired]);
  useEffect(() => {
    if (!expired || saving || submitting || didAutoSubmit.current) return;
    didAutoSubmit.current = true;
    submitConfirmation.current?.abort();
    void onSubmit().catch(notifyFailure);
  }, [expired, saving, submitting, onSubmit]);

  const questions = session.questions;
  const current = questions[index];
  const answered = questions.filter((q) => answers[q.id]).length;
  const last = index === questions.length - 1;
  const requestSubmit = async () => {
    if (expired || submitting || saving || submitConfirmation.current) return;
    const controller = new AbortController();
    submitConfirmation.current = controller;
    const missing = questions.length - answered;
    try {
      await dialogs.confirm({
        title: t.confirmTitle,
        message: missing ? t.confirmMissing(missing) : t.confirmAll,
        confirmLabel: c.submit,
        cancelLabel: t.keepGoing,
        signal: controller.signal,
        onConfirm: onSubmit,
      });
    } finally {
      submitConfirmation.current = null;
    }
  };

  const choose = useCallback(
    (optionId: string) => {
      if (!current || locked || saving || (timed && Date.now() >= deadline)) return;
      const previous = answers[current.id] ?? '';
      let selected = optionId;
      if (current.multipleAnswers) {
        selected = previous.includes(optionId)
          ? previous.replace(optionId, '')
          : [...previous, optionId].sort().join('');
      }
      if (previous === selected) return;
      save.mutate({ questionId: current.id, optionId: selected });
    },
    [current, locked, saving, timed, deadline, answers, save],
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (useNotificationStore.getState().dialog || e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.target instanceof HTMLElement && ['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName)) return;
      if (e.key === 'ArrowLeft') setIndex((i) => Math.max(0, i - 1));
      else if (e.key === 'ArrowRight') setIndex((i) => Math.min(questions.length - 1, i + 1));
      else {
        const key = e.key.toUpperCase();
        const byLetter = current?.options.find((o) => o.id.toUpperCase() === key);
        const byNumber = /^[1-9]$/.test(key) ? current?.options[Number(key) - 1] : undefined;
        const option = byLetter ?? byNumber;
        if (option) choose(option.id);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [current, questions.length, choose]);

  if (!current) return null;
  const isFlagged = flagged.has(current.id);
  const toggleFlag = () => {
    if (locked) return;
    setFlagged((previous) => {
      const next = new Set(previous);
      if (!next.delete(current.id)) next.add(current.id);
      return next;
    });
  };
  const progress = Math.round((answered / questions.length) * 100);

  return (
    <>
      <TopBar session={session} t={t} timer={timed ? { remaining, total: session.timeLimitSeconds } : undefined} />
      <div className="h-[3px] w-full bg-slate-200" aria-hidden="true">
        <div className="h-full bg-[#256b42] transition-[width] duration-300" style={{ width: `${progress}%` }} />
      </div>

      <main className="mx-auto grid w-full max-w-[72rem] flex-1 gap-x-12 gap-y-10 px-4 pb-32 pt-[clamp(2rem,5vw,3.5rem)] sm:px-8 lg:grid-cols-[minmax(0,1fr)_16rem]">
        <section aria-live="polite" className="min-w-0">
          <p className="flex flex-wrap items-baseline gap-x-3 text-[13px] text-slate-600">
            <span className="tabular-nums text-ink">{c.question(index + 1, questions.length)}</span>
            {current.topic && <span className="rounded-full bg-brand-50 px-2.5 py-0.5 text-[12px] text-brand">{current.topic}</span>}
          </p>
          <button
            type="button"
            aria-pressed={isFlagged}
            aria-label={t.flag}
            disabled={locked}
            onClick={toggleFlag}
            className={`mt-3 inline-flex min-h-9 items-center gap-2 rounded-md border px-3 text-sm disabled:opacity-50 ${
              isFlagged ? 'border-amber-300 bg-amber-50 text-amber-800' : 'border-border text-slate-600 hover:border-amber-500'
            }`}
          >
            <Flag size={15} aria-hidden="true" fill={isFlagged ? 'currentColor' : 'none'} />
            {isFlagged ? t.unflag : t.flag}
          </button>
          <h1 className="mt-4 max-w-[46rem] text-[clamp(1.25rem,2.1vw,1.75rem)] font-normal leading-[1.5] tracking-[-0.01em] text-ink">{current.text}</h1>

          {current.multipleAnswers && <p className="mt-3 text-sm text-slate-600">{t.selectAll}</p>}
          <div role={current.multipleAnswers ? 'group' : 'radiogroup'} aria-label={current.text} className="mt-8 grid max-w-[46rem] gap-3">
            {current.options.map((option) => {
              const selected = answers[current.id]?.includes(option.id) ?? false;
              return (
                <button
                  key={option.id}
                  type="button"
                  role={current.multipleAnswers ? 'checkbox' : 'radio'}
                  aria-checked={selected}
                  disabled={locked || saving}
                  onClick={() => choose(option.id)}
                  className={`group flex w-full items-start gap-4 rounded-xl border px-4 py-4 text-left transition-colors duration-150 cursor-pointer disabled:cursor-default sm:px-5 ${
                    selected ? 'border-brand bg-brand-50' : 'border-border bg-surface hover:border-slate-400'
                  }`}
                >
                  <span
                    aria-hidden="true"
                    className={`flex h-8 w-8 shrink-0 items-center justify-center border text-[13px] ${current.multipleAnswers ? 'rounded' : 'rounded-full'} ${
                      selected ? 'border-brand bg-brand text-white' : 'border-slate-300 text-slate-600 group-hover:border-ink'
                    }`}
                  >
                    {selected ? <Check size={15} /> : option.id}
                  </span>
                  <span className={`pt-1 text-[16px] leading-7 ${selected ? 'text-ink' : 'text-slate-700'}`}>{option.text}</span>
                </button>
              );
            })}
          </div>

          <p className="mt-4 flex min-h-5 flex-wrap items-center gap-x-4 text-[12px] text-slate-500">
            {saving ? (
              <span className="inline-flex items-center gap-1.5"><Loader2 size={12} className="animate-spin" aria-hidden="true" />{t.saving}</span>
            ) : answers[current.id] ? (
              <span className="inline-flex items-center gap-1.5 text-brand"><Check size={12} aria-hidden="true" />{t.saved}</span>
            ) : null}
            <span className="hidden sm:inline">{t.keys}</span>
          </p>
          {expired && <p role="status" className="mt-3 text-[13px] text-slate-700">{c.timeExpired}</p>}
          <ErrorLine error={save.error ?? submitError} c={c} />
        </section>

        <aside className="lg:sticky lg:top-24 lg:self-start">
          <div className="flex items-baseline justify-between border-b border-border pb-3">
            <p className="text-[13px] text-ink">{t.navigator}</p>
            <p className="text-[13px] tabular-nums text-slate-600">{c.answered(answered, questions.length)}</p>
          </div>
          <div className="mt-4 grid grid-cols-[repeat(auto-fill,minmax(2.5rem,1fr))] gap-2">
            {questions.map((q, i) => (
              <button
                key={q.id}
                type="button"
                onClick={() => setIndex(i)}
                aria-label={[c.question(i + 1, questions.length), answers[q.id] ? t.legendDone : t.legendTodo, flagged.has(q.id) ? t.flagged : ''].filter(Boolean).join(' · ')}
                aria-current={i === index ? 'step' : undefined}
                className={`relative h-10 rounded-lg border text-[13px] tabular-nums transition-colors cursor-pointer ${
                  i === index
                    ? 'border-ink bg-ink text-white'
                    : answers[q.id]
                      ? 'border-brand bg-brand-50 text-brand'
                      : 'border-border bg-surface text-slate-500 hover:border-ink'
                }`}
              >
                {i + 1}
                {flagged.has(q.id) && <Flag size={12} fill="currentColor" className={`absolute right-0.5 top-0.5 ${i === index ? 'text-amber-300' : 'text-amber-700'}`} aria-hidden="true" />}
              </button>
            ))}
          </div>
          <div className="mt-4 flex flex-wrap gap-x-4 gap-y-2 text-[12px] text-slate-500">
            <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm border border-brand bg-brand-50" />{t.legendDone}</span>
            <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm border border-border bg-surface" />{t.legendTodo}</span>
            <span className="inline-flex items-center gap-1.5"><Flag size={12} fill="currentColor" className="text-amber-700" aria-hidden="true" />{t.flagged}</span>
          </div>
          <button type="button" onClick={requestSubmit} disabled={locked || saving} className={`${actionButton} mt-6 hidden w-full lg:inline-flex`}>
            {submitting && <Loader2 size={15} className="animate-spin" aria-hidden="true" />}
            {submitting ? c.submitting : c.submit}
          </button>
        </aside>
      </main>

      <footer className="fixed inset-x-0 bottom-0 z-20 border-t border-border bg-canvas/95 backdrop-blur">
        <div className="mx-auto flex max-w-[72rem] items-center justify-between gap-3 px-4 py-3 sm:px-8">
          <button type="button" onClick={() => setIndex((i) => Math.max(0, i - 1))} disabled={index === 0} className={outlineButton}>
            <ArrowLeft size={15} aria-hidden="true" />
            <span className="hidden sm:inline">{c.prev}</span>
          </button>
          <p className="text-[13px] tabular-nums text-slate-600">{index + 1} / {questions.length}</p>
          {last ? (
            <button type="button" onClick={requestSubmit} disabled={locked || saving} className={actionButton}>
              {submitting && <Loader2 size={15} className="animate-spin" aria-hidden="true" />}
              {submitting ? c.submitting : c.submit}
            </button>
          ) : (
            <button type="button" onClick={() => setIndex((i) => i + 1)} className={actionButton}>
              {c.next}
              <ArrowRight size={15} aria-hidden="true" />
            </button>
          )}
        </div>
      </footer>

    </>
  );
}

/** Trang làm bài đánh giá kỹ năng (bước 03), tách khỏi trang chính để tập trung; nộp xong chuyển sang trang kết quả bài kiểm tra. */
export default function SkillTestPage() {
  const { sessionId = '' } = useParams();
  const { isVietnamese } = useTranslation();
  const c = isVietnamese ? skillPathCopy.vi : skillPathCopy.en;
  const t = isVietnamese ? copy.vi : copy.en;
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const key = ['jdAssessment', 'session', sessionId];
  const query = useQuery({ queryKey: key, queryFn: () => getJdAssessment(sessionId), enabled: !!sessionId, staleTime: Infinity });

  const submit = useMutation({
    mutationFn: () => submitJdAssessment(sessionId),
    onSuccess: (data) => {
      queryClient.setQueryData(key, data);
      queryClient.invalidateQueries({ queryKey: ['jdAssessment'], predicate: (q) => q.queryKey[1] !== 'session' });
      if (data.jobId) queryClient.setQueryData(['jdAssessment', data.jobId, data.resumeId || ''], data);
      queryClient.invalidateQueries({ queryKey: ['jdAssessments'] });
      queryClient.invalidateQueries({ queryKey: ['profile'] });
      // Nộp bài làm lộ trình cũ hết hiệu lực ở backend.
      queryClient.invalidateQueries({ queryKey: ['learningPath'] });
      navigate(assessmentHref(data, 'test-result'), { replace: true });
    },
  });
  const { mutateAsync: submitMutate } = submit;
  const onSubmit = useCallback(async () => { await submitMutate(); }, [submitMutate]);

  const session = query.data;
  return (
    <div className="flex min-h-screen flex-col bg-canvas text-ink">
      {query.isPending ? (
        <>
          <TopBar t={t} />
          <div className="mx-auto w-full max-w-[72rem] px-4 py-16 sm:px-8"><Loading /></div>
        </>
      ) : query.isError || !session ? (
        <>
          <TopBar t={t} />
          <div className="mx-auto w-full max-w-[72rem] px-4 py-16 sm:px-8">
            <p className="text-[15px] text-ink">{t.notFound}</p>
            <ErrorLine error={query.error} c={c} />
            <button type="button" onClick={() => navigate('/candidate/skill-assessment')} className={`${outlineButton} mt-6`}>
              {t.back}
            </button>
          </div>
        </>
      ) : session.status === 'completed' ? (
        // Bài đã nộp: kết quả nằm ở trang riêng của bước 04.
        <Navigate to={assessmentHref(session, 'test-result')} replace />
      ) : (
        <TestRunner key={session.id} session={session} c={c} t={t} onSubmit={onSubmit} submitting={submit.isPending} submitError={submit.error} />
      )}
      <div className={`mx-auto mt-auto w-full max-w-[72rem] px-4 sm:px-8 ${session && session.status !== 'completed' ? 'pb-32' : ''}`}>
        <SiteFooter variant="workspace" role="CANDIDATE" />
      </div>
    </div>
  );
}
