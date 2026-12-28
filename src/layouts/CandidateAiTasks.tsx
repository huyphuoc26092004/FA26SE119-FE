import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { useIsMutating, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { Check, CircleAlert, CircleSlash, Loader2, X } from 'lucide-react';
import { useTranslation } from '../i18n';
import type { Job } from '../types/domain';
import { apiClient } from '../services/apiClient';
import { useAuthStore } from '../stores/authStore';
import { translateDetail } from '../services/authService';

type TaskKind = 'ROADMAP' | 'ASSESSMENT' | 'AI';
type TaskStatus = 'QUEUED' | 'RUNNING' | 'SUCCEEDED' | 'FAILED' | 'CANCELLED';

export interface AiTask {
  id: string;
  kind: TaskKind;
  status: TaskStatus;
  result_id?: string | null;
  job_id?: string | null;
  assessment_id?: string | null;
  message?: string | null;
  completed_at?: string | null;
}

export const AI_QUEUE_MUTATION = ['candidate-ai-queue'];
const keyFor = (owner?: string) => ['candidate-ai-tasks', owner];
const RECENT_RESULT_MS = 10 * 60_000;
const readStored = (key: string) => {
  try { return localStorage.getItem(key) ?? undefined; } catch { return undefined; }
};
const isActive = (task: AiTask) => task.status === 'QUEUED' || task.status === 'RUNNING';

const AiContext = createContext<{ busy: boolean; active?: AiTask; completed?: AiTask }>({ busy: false });
export const useCandidateAi = () => useContext(AiContext);

export function useRegisterAiTask() {
  const owner = useAuthStore((state) => state.user?.id);
  const client = useQueryClient();
  return (task: AiTask) => {
    client.setQueryData<AiTask[]>(keyFor(owner), (previous) =>
      [task, ...(previous ?? []).filter((item) => item.id !== task.id)]);
    void client.invalidateQueries({ queryKey: keyFor(owner) });
  };
}

function resultHref(task: AiTask) {
  if (!task.result_id) return undefined;
  if (task.kind === 'ASSESSMENT') return '/candidate/skill-assessment/test/' + encodeURIComponent(task.result_id);
  if (task.kind !== 'ROADMAP') return undefined;
  if (task.job_id) {
    return '/candidate/learning-path?' + new URLSearchParams({ jobId: task.job_id, roadmapId: task.result_id });
  }
  if (task.assessment_id) {
    const search = new URLSearchParams({ pastedSessionId: task.assessment_id, roadmapId: task.result_id });
    return '/candidate/skill-assessment/learning-path?' + search;
  }
  return '/candidate/learning-path?' + new URLSearchParams({ roadmapId: task.result_id });
}

/** Mở lại đúng chỗ tạo tác vụ để chạy lại sau khi lỗi. */
function retryHref(task: AiTask) {
  if (task.kind === 'ROADMAP' && task.job_id) {
    return '/candidate/learning-path?' + new URLSearchParams({ jobId: task.job_id, build: '1' });
  }
  if (task.kind === 'ASSESSMENT' && task.job_id) {
    return '/candidate/skill-assessment/result?' + new URLSearchParams({ jobId: task.job_id });
  }
  if (task.kind === 'ROADMAP' && task.assessment_id) {
    return '/candidate/skill-assessment/learning-path?' + new URLSearchParams({ pastedSessionId: task.assessment_id });
  }
  if (task.kind === 'ROADMAP') return '/candidate/learning-path?source=pasted';
}

const toastCopy = {
  vi: {
    roadmap: 'Lộ trình học', assessment: 'Bài kiểm tra', task: 'Tác vụ AI',
    buildingRoadmap: 'Đang tạo lộ trình học', buildingAssessment: 'Đang tạo bài kiểm tra', working: 'AI đang xử lý',
    roadmapWait: 'Hệ thống sẽ báo khi lộ trình sẵn sàng. Bạn có thể chuyển trang.',
    assessmentWait: 'Hệ thống sẽ báo khi bài kiểm tra sẵn sàng. Bạn có thể chuyển trang.',
    genericWait: 'Hệ thống sẽ báo khi xong. Bạn có thể chuyển trang.',
    roadmapDone: 'Lộ trình học đã sẵn sàng', assessmentDone: 'Bài kiểm tra đã sẵn sàng', done: 'Tác vụ AI đã hoàn tất',
    readyFor: (job?: string) => job ? `Dành cho vị trí ${job}.` : 'Bạn có thể xem ngay bây giờ.',
    taskReady: 'Kết quả đã sẵn sàng.',
    failed: (name: string) => `${name} chưa hoàn tất`,
    failedBody: 'Đã có lỗi khi xử lý. Kết quả chưa được lưu.',
    quotaRoadmap: 'Đã hết lượt tạo lộ trình', quotaAssessment: 'Đã hết lượt tạo bài kiểm tra', quotaTask: 'Đã hết lượt dùng AI',
    quotaBody: 'Gói hiện tại đã dùng hết lượt AI trong kỳ này.',
    upgrade: 'Nâng cấp gói', buyMore: 'Mua thêm lượt',
    cancelled: (name: string) => `Đã dừng ${name.toLowerCase()}`,
    cancelledBody: 'Tác vụ đã dừng theo yêu cầu của bạn.',
    viewRoadmap: 'Xem lộ trình', viewAssessment: 'Làm bài', viewResult: 'Xem kết quả',
    retry: 'Thử lại', report: 'Báo lỗi', stop: 'Dừng', stopping: 'Đang dừng…',
    stopFailed: 'Chưa dừng được tác vụ. Vui lòng thử lại.', close: 'Đóng thông báo',
  },
  en: {
    roadmap: 'Learning roadmap', assessment: 'Assessment', task: 'AI task',
    buildingRoadmap: 'Building learning path', buildingAssessment: 'Building assessment', working: 'AI is working',
    roadmapWait: 'We will let you know when the path is ready. You can leave this page.',
    assessmentWait: 'We will let you know when the assessment is ready. You can leave this page.',
    genericWait: 'We will let you know when it is done. You can leave this page.',
    roadmapDone: 'Learning path is ready', assessmentDone: 'Assessment is ready', done: 'AI task completed',
    readyFor: (job?: string) => job ? `For ${job}.` : 'You can open it now.',
    taskReady: 'Your result is ready.',
    failed: (name: string) => `${name} failed`,
    failedBody: 'Something went wrong. Nothing was saved.',
    quotaRoadmap: 'No roadmap credits left', quotaAssessment: 'No assessment credits left', quotaTask: 'No AI credits left',
    quotaBody: 'Your plan has used all of its AI credits for this period.',
    upgrade: 'Upgrade plan', buyMore: 'Buy more credits',
    cancelled: (name: string) => `${name} cancelled`,
    cancelledBody: 'The task was stopped at your request.',
    viewRoadmap: 'View path', viewAssessment: 'Take the test', viewResult: 'View result',
    retry: 'Try again', report: 'Report a problem', stop: 'Stop', stopping: 'Stopping…',
    stopFailed: 'Could not stop the task. Try again.', close: 'Close notification',
  },
};

/** Lỗi hết hạn mức AI: hiện thẻ riêng với nút nâng cấp gói. */
const QUOTA_ERROR = /quota exceeded|paid AI plan or sufficient purchased tokens/i;

/**
 * Backend task failures are English. translateDetail covers the known ones; anything it leaves in
 * English falls back to the generic Vietnamese body so a raw backend sentence never reaches the toast.
 */
function vietnameseTaskError(message: string, fallback: string) {
  const translated = translateDetail(message);
  return /[àáảãạăằắẳẵặâầấẩẫậđèéẻẽẹêềếểễệìíỉĩịòóỏõọôồốổỗộơờớởỡợùúủũụưừứửữựỳýỷỹỵ]/i.test(translated)
    ? translated
    : fallback;
}
/** Chỉ hạn mức token chung mới gỡ được bằng cách mua thêm token; hạn mức riêng của tính năng hay số lượt gọi thì không. */
const TOPUP_HELPS = /^AI token quota exceeded|paid AI plan or sufficient purchased tokens/i;

export function CandidateAiTasks({ children }: { children: ReactNode }) {
  const owner = useAuthStore((state) => state.user?.id);
  const { isVietnamese: vi } = useTranslation();
  const client = useQueryClient();
  const starting = useIsMutating({ mutationKey: AI_QUEUE_MUTATION }) > 0;
  const query = useQuery({
    queryKey: keyFor(owner),
    queryFn: () => apiClient.get<AiTask[]>('/ai-tasks').then(({ data }) => data),
    enabled: !!owner,
    refetchOnWindowFocus: 'always',
    refetchInterval: (state) => state.state.data?.some(isActive) || starting ? 2500 : 8000,
  });
  const cancellation = useMutation({
    mutationFn: (id: string) => apiClient.post('/ai-tasks/' + encodeURIComponent(id) + '/cancel'),
    onSuccess: async (_, id) => {
      const key = keyFor(owner);
      await client.cancelQueries({ queryKey: key });
      client.setQueryData<AiTask[]>(key, (tasks) => tasks?.map((task) => task.id === id
        ? { ...task, status: 'CANCELLED', completed_at: new Date().toISOString() }
        : task));
    },
    onSettled: () => client.invalidateQueries({ queryKey: keyFor(owner) }),
  });
  const active = query.data?.find(isActive);
  // Only announce a result that finished recently; older ones were seen already (the toast used to come back
  // on every reload because the dismissal lived only in memory).
  const completed = query.data?.find((task) => !isActive(task) && task.completed_at
    && Date.now() - new Date(task.completed_at).getTime() < RECENT_RESULT_MS);
  const dismissKey = 'candidate-ai-dismissed:' + (owner ?? '');
  const [dismissed, setDismissedState] = useState<string | undefined>(() => readStored(dismissKey));
  const setDismissed = (id?: string) => {
    setDismissedState(id);
    try { if (id) localStorage.setItem(dismissKey, id); } catch { /* storage unavailable */ }
  };
  const seenResults = useRef(new Set<string>());
  const seenFinished = useRef(new Set<string>());
  const primedFinished = useRef(false);
  useEffect(() => {
    const ready = new Set<TaskKind>();
    for (const task of query.data ?? []) {
      if (task.status !== 'SUCCEEDED' || seenResults.current.has(task.id)) continue;
      seenResults.current.add(task.id);
      ready.add(task.kind);
    }
    // Every finished AI task (also a failed one) may have spent tokens: refresh the sidebar balance.
    const finished = (query.data ?? []).filter((task) => !isActive(task) && !seenFinished.current.has(task.id));
    finished.forEach((task) => seenFinished.current.add(task.id));
    if (finished.length && primedFinished.current) {
      void client.invalidateQueries({ queryKey: ['tokenWallet'] });
      void client.invalidateQueries({ queryKey: ['userSubscription'] });
    }
    if (query.data) primedFinished.current = true;
    if (ready.has('ROADMAP')) void client.invalidateQueries({ queryKey: ['learningPath'] });
    if (ready.has('ASSESSMENT')) {
      void client.invalidateQueries({ queryKey: ['jdAssessment'] });
      void client.invalidateQueries({ queryKey: ['jdAssessments'] });
    }
  }, [query.data, client]);

  const [hiddenActive, setHiddenActive] = useState<string>();
  const busy = !!active || starting;
  const notice = active ?? (completed?.id !== dismissed ? completed : undefined);
  const kind = notice?.kind;
  const href = notice && resultHref(notice);
  const retry = notice && retryHref(notice);
  const jobTitle = notice?.job_id
    ? (client.getQueryData<Job>(['job', notice.job_id]) ?? client.getQueryData<Job[]>(['jobs'])?.find((job) => job.id === notice.job_id))?.title
    : undefined;
  const showBusy = busy && !(active && active.id === hiddenActive);
  const state: 'loading' | 'success' | 'error' | 'cancelled' | undefined = busy
    ? (showBusy ? 'loading' : undefined)
    : !notice ? undefined
    : notice.status === 'FAILED' ? 'error'
    : notice.status === 'CANCELLED' ? 'cancelled'
    : 'success';
  const close = () => (busy ? setHiddenActive(active?.id) : setDismissed(notice?.id));

  const t = vi ? toastCopy.vi : toastCopy.en;
  const rawMessage = notice?.message ?? '';
  const quota = state === 'error' && QUOTA_ERROR.test(rawMessage);
  const name = kind === 'ROADMAP' ? t.roadmap : kind === 'ASSESSMENT' ? t.assessment : t.task;
  const title = state === 'loading'
    ? (kind === 'ROADMAP' ? t.buildingRoadmap : kind === 'ASSESSMENT' ? t.buildingAssessment : t.working)
    : quota ? (kind === 'ROADMAP' ? t.quotaRoadmap : kind === 'ASSESSMENT' ? t.quotaAssessment : t.quotaTask)
    : state === 'error' ? t.failed(name)
    : state === 'cancelled' ? t.cancelled(name)
    : kind === 'ROADMAP' ? t.roadmapDone
    : kind === 'ASSESSMENT' ? t.assessmentDone
    : t.done;
  const body = state === 'loading'
    ? (kind === 'ROADMAP' ? t.roadmapWait : kind === 'ASSESSMENT' ? t.assessmentWait : t.genericWait)
    : state === 'error' ? (notice?.message ? (vi ? vietnameseTaskError(notice.message, t.failedBody) : notice.message) : quota ? t.quotaBody : t.failedBody)
    : state === 'cancelled' ? t.cancelledBody
    : kind === 'ROADMAP' || kind === 'ASSESSMENT' ? t.readyFor(jobTitle)
    : t.taskReady;
  const viewLabel = kind === 'ROADMAP' ? t.viewRoadmap : kind === 'ASSESSMENT' ? t.viewAssessment : t.viewResult;
  const timed = state === 'success' || state === 'cancelled';
  const icon = state === 'loading'
    ? { box: 'bg-slate-100 text-slate-600', el: <Loader2 size={12} strokeWidth={2.4} className="animate-spin" /> }
    : quota
      ? { box: 'bg-[#f7ead7] text-[#a26a1f]', el: <CircleAlert size={13} strokeWidth={2} /> }
      : state === 'error'
        ? { box: 'bg-[#f6e2dc] text-danger', el: <CircleAlert size={13} strokeWidth={2} /> }
        : state === 'cancelled'
          ? { box: 'bg-slate-100 text-slate-600', el: <CircleSlash size={13} strokeWidth={2} /> }
          : { box: 'bg-brand-100 text-brand', el: <Check size={13} strokeWidth={2.4} /> };
  const primary = 'inline-flex h-7 items-center rounded-full bg-brand px-3.5 text-[12.5px] font-medium text-white transition-colors hover:bg-brand-800';
  const secondary = 'inline-flex h-7 items-center text-[12.5px] text-slate-600 transition-colors hover:text-ink';

  return (
    <AiContext.Provider value={{ busy, active, completed }}>
      {children}
      {state && (
        <aside
          key={(notice?.id ?? 'starting') + state}
          role={state === 'error' ? 'alert' : 'status'}
          aria-live={state === 'error' ? 'assertive' : 'polite'}
          aria-label={vi ? 'Trạng thái tác vụ AI' : 'AI task status'}
          className="group animate-fade-in fixed bottom-24 right-4 z-40 w-[min(22.5rem,calc(100vw-2rem))] rounded-xl border border-border bg-white text-ink shadow-[0_6px_20px_rgba(23,32,28,0.08)] sm:right-6"
        >
          <div className="flex gap-3 py-3.5 pl-3.5 pr-3">
            <span aria-hidden="true" className={`mt-px grid size-6 shrink-0 place-items-center rounded-full ${icon.box}`}>{icon.el}</span>
            <div className="min-w-0 flex-1">
              <p className="text-[14px] font-medium leading-snug">{title}</p>
              <p className="mt-0.5 break-words text-[12.5px] leading-[1.45] text-slate-600">{body}</p>
              {state === 'loading' && (
                <div aria-hidden="true" className="mt-3 h-1 overflow-hidden rounded-full bg-slate-100">
                  <div className="h-full w-2/5 rounded-full bg-brand [animation:toast-progress_1.6s_ease-in-out_infinite]" />
                </div>
              )}
              {state === 'loading' && active && (
                <div className="mt-2 flex items-center">
                  <button
                    type="button"
                    disabled={cancellation.isPending}
                    onClick={() => cancellation.mutate(active.id)}
                    className={`${secondary} cursor-pointer hover:text-danger disabled:opacity-50`}
                  >
                    {cancellation.isPending ? t.stopping : t.stop}
                  </button>
                </div>
              )}
              {state === 'loading' && active && cancellation.isError && cancellation.variables === active.id && (
                <p role="alert" className="mt-1 text-xs text-danger">{t.stopFailed}</p>
              )}
              {state === 'success' && href && (
                <div className="mt-3 flex items-center gap-4">
                  <Link className={primary} to={href} onClick={close}>{viewLabel}</Link>
                </div>
              )}
              {quota && (
                <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 whitespace-nowrap">
                  <Link className={primary} to="/candidate/subscription" onClick={close}>{t.upgrade}</Link>
                  {TOPUP_HELPS.test(rawMessage) && (
                    <Link className={secondary} to="/candidate/subscription" onClick={close}>{t.buyMore}</Link>
                  )}
                </div>
              )}
              {state === 'error' && !quota && (
                <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 whitespace-nowrap">
                  {retry && <Link className={primary} to={retry} onClick={close}>{t.retry}</Link>}
                  <Link className={secondary} to="/candidate/support" onClick={close}>{t.report}</Link>
                </div>
              )}
            </div>
            <button
              type="button"
              onClick={close}
              aria-label={t.close}
              className="-mr-0.5 -mt-0.5 grid size-6 shrink-0 cursor-pointer place-items-center rounded-full text-slate-400 transition-colors hover:bg-slate-100 hover:text-ink"
            >
              <X size={14} strokeWidth={1.8} aria-hidden="true" />
            </button>
          </div>
          {/* Thông báo xong/đã dừng tự đóng sau 8 giây (dừng đếm khi rê chuột); bộ đếm không hiện ra. */}
          {timed && (
            <span
              aria-hidden="true"
              className="pointer-events-none absolute size-px overflow-hidden opacity-0 [animation:toast-timer_8s_linear_forwards] group-hover:[animation-play-state:paused]"
              onAnimationEnd={close}
            />
          )}
        </aside>
      )}
    </AiContext.Provider>
  );
}
