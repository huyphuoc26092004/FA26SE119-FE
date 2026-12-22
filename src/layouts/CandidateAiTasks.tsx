import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { useIsMutating, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { CircleAlert, CircleCheck, CircleSlash, Loader2, X } from 'lucide-react';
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

const AiContext = createContext<{ busy: boolean; active?: AiTask }>({ busy: false });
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
    return '/candidate/skill-assessment?' + search + '#step-3';
  }
}

/** Mở lại đúng chỗ tạo tác vụ để chạy lại sau khi lỗi. */
function retryHref(task: AiTask) {
  if (task.kind === 'ROADMAP' && task.job_id) {
    return '/candidate/learning-path?' + new URLSearchParams({ jobId: task.job_id, build: '1' });
  }
  if (task.kind === 'ASSESSMENT' && task.job_id) {
    return '/candidate/skill-assessment?' + new URLSearchParams({ jobId: task.job_id });
  }
  if (task.kind === 'ROADMAP' && task.assessment_id) {
    return '/candidate/skill-assessment?' + new URLSearchParams({ pastedSessionId: task.assessment_id }) + '#step-3';
  }
}

const toastCopy = {
  vi: {
    roadmap: 'Lộ trình học', assessment: 'Bài kiểm tra', task: 'Tác vụ AI',
    buildingRoadmap: 'Đang tạo lộ trình học…', buildingAssessment: 'Đang tạo bài kiểm tra…', working: 'AI đang xử lý…',
    roadmapWait: 'Hệ thống sẽ báo khi lộ trình sẵn sàng. Bạn có thể chuyển trang.',
    assessmentWait: 'Hệ thống sẽ báo khi bài kiểm tra sẵn sàng. Bạn có thể chuyển trang.',
    genericWait: 'Hệ thống sẽ báo khi xong. Bạn có thể chuyển trang.',
    done: 'Tác vụ AI đã hoàn tất',
    roadmapReady: (job?: string) => job ? `Lộ trình học cho ${job} đã sẵn sàng.` : 'Lộ trình học đã sẵn sàng.',
    assessmentReady: (job?: string) => job ? `Bài kiểm tra cho ${job} đã sẵn sàng.` : 'Bài kiểm tra đã sẵn sàng.',
    taskReady: 'Kết quả đã sẵn sàng.',
    failed: (name: string) => `${name} chưa hoàn tất`,
    failedBody: 'Đã có lỗi khi xử lý. Kết quả chưa được lưu.',
    cancelled: (name: string) => `Đã dừng ${name.toLowerCase()}`,
    cancelledBody: 'Tác vụ đã dừng theo yêu cầu của bạn.',
    viewRoadmap: 'Xem lộ trình', viewAssessment: 'Làm bài kiểm tra', viewResult: 'Xem kết quả',
    retry: 'Thử tạo lại', report: 'Báo lỗi', stop: 'Dừng tác vụ', stopping: 'Đang dừng…',
    stopFailed: 'Chưa dừng được tác vụ. Vui lòng thử lại.', close: 'Đóng thông báo',
  },
  en: {
    roadmap: 'Learning roadmap', assessment: 'Assessment', task: 'AI task',
    buildingRoadmap: 'Building learning path…', buildingAssessment: 'Building assessment…', working: 'AI is working…',
    roadmapWait: 'We will let you know when the path is ready. You can leave this page.',
    assessmentWait: 'We will let you know when the assessment is ready. You can leave this page.',
    genericWait: 'We will let you know when it is done. You can leave this page.',
    done: 'AI task completed',
    roadmapReady: (job?: string) => job ? `The learning path for ${job} is ready.` : 'Your learning path is ready.',
    assessmentReady: (job?: string) => job ? `The assessment for ${job} is ready.` : 'Your assessment is ready.',
    taskReady: 'Your result is ready.',
    failed: (name: string) => `${name} failed`,
    failedBody: 'Something went wrong. Nothing was saved.',
    cancelled: (name: string) => `${name} cancelled`,
    cancelledBody: 'The task was stopped at your request.',
    viewRoadmap: 'View path', viewAssessment: 'Take the test', viewResult: 'View result',
    retry: 'Try again', report: 'Report a problem', stop: 'Stop task', stopping: 'Stopping…',
    stopFailed: 'Could not stop the task. Try again.', close: 'Close notification',
  },
};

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
  useEffect(() => {
    const ready = new Set<TaskKind>();
    for (const task of query.data ?? []) {
      if (task.status !== 'SUCCEEDED' || seenResults.current.has(task.id)) continue;
      seenResults.current.add(task.id);
      ready.add(task.kind);
    }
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
  const name = kind === 'ROADMAP' ? t.roadmap : kind === 'ASSESSMENT' ? t.assessment : t.task;
  const title = state === 'loading'
    ? (kind === 'ROADMAP' ? t.buildingRoadmap : kind === 'ASSESSMENT' ? t.buildingAssessment : t.working)
    : state === 'error' ? t.failed(name)
    : state === 'cancelled' ? t.cancelled(name)
    : t.done;
  const body = state === 'loading'
    ? (kind === 'ROADMAP' ? t.roadmapWait : kind === 'ASSESSMENT' ? t.assessmentWait : t.genericWait)
    : state === 'error' ? (notice?.message ? (vi ? translateDetail(notice.message) : notice.message) : t.failedBody)
    : state === 'cancelled' ? t.cancelledBody
    : kind === 'ROADMAP' ? t.roadmapReady(jobTitle)
    : kind === 'ASSESSMENT' ? t.assessmentReady(jobTitle)
    : t.taskReady;
  const viewLabel = kind === 'ROADMAP' ? t.viewRoadmap : kind === 'ASSESSMENT' ? t.viewAssessment : t.viewResult;
  const timed = state === 'success' || state === 'cancelled';
  const icon = state === 'loading'
    ? { box: 'bg-[#e4ecf5] text-[#3d6a99]', el: <Loader2 size={16} strokeWidth={2} className="animate-spin" /> }
    : state === 'error'
      ? { box: 'bg-[#f6e2dc] text-danger', el: <CircleAlert size={16} strokeWidth={1.8} /> }
      : state === 'cancelled'
        ? { box: 'bg-slate-100 text-slate-600', el: <CircleSlash size={16} strokeWidth={1.8} /> }
        : { box: 'bg-brand-100 text-brand', el: <CircleCheck size={16} strokeWidth={1.8} /> };

  return (
    <AiContext.Provider value={{ busy, active }}>
      {children}
      {state && (
        <aside
          key={(notice?.id ?? 'starting') + state}
          role={state === 'error' ? 'alert' : 'status'}
          aria-live={state === 'error' ? 'assertive' : 'polite'}
          aria-label={vi ? 'Trạng thái tác vụ AI' : 'AI task status'}
          className="group animate-fade-in fixed right-4 top-4 z-40 w-[min(23.5rem,calc(100vw-2rem))] overflow-hidden rounded-2xl border border-border bg-white text-ink shadow-[0_8px_28px_rgba(23,32,28,0.10)] sm:right-6 sm:top-6"
        >
          <div className="flex gap-3.5 py-4 pl-4 pr-3">
            <span aria-hidden="true" className={`grid size-9 shrink-0 place-items-center rounded-full ${icon.box}`}>{icon.el}</span>
            <div className="min-w-0 flex-1 pt-0.5">
              <p className="text-[15px] font-medium leading-snug">{title}</p>
              <p className="mt-1 break-words text-[13px] leading-5 text-slate-600">{body}</p>
              {state === 'loading' && active && (
                <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-1 text-[13px]">
                  <button
                    type="button"
                    disabled={cancellation.isPending}
                    onClick={() => cancellation.mutate(active.id)}
                    className="cursor-pointer border-b border-current pb-px text-slate-600 transition-colors hover:text-danger disabled:opacity-50"
                  >
                    {cancellation.isPending ? t.stopping : t.stop}
                  </button>
                </div>
              )}
              {state === 'loading' && active && cancellation.isError && cancellation.variables === active.id && (
                <p role="alert" className="mt-2 text-xs text-danger">{t.stopFailed}</p>
              )}
              {state === 'success' && href && (
                <div className="mt-3 text-[13px]">
                  <Link className="border-b border-current pb-px font-medium text-brand transition-colors hover:text-ink" to={href} onClick={close}>
                    {viewLabel}
                  </Link>
                </div>
              )}
              {state === 'error' && (
                <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-1 whitespace-nowrap text-[13px]">
                  {retry && (
                    <Link className="font-medium text-brand transition-colors hover:text-ink" to={retry} onClick={close}>
                      {t.retry}
                    </Link>
                  )}
                  <Link className="border-b border-current pb-px text-slate-600 transition-colors hover:text-ink" to="/candidate/support" onClick={close}>
                    {t.report}
                  </Link>
                </div>
              )}
            </div>
            <button
              type="button"
              onClick={close}
              aria-label={t.close}
              className="grid size-7 shrink-0 cursor-pointer place-items-center rounded-full text-slate-500 transition-colors hover:bg-slate-100 hover:text-ink"
            >
              <X size={15} strokeWidth={1.8} aria-hidden="true" />
            </button>
          </div>
          {timed && (
            <div aria-hidden="true" className="h-[3px] bg-transparent">
              <div
                className="h-full origin-left bg-brand-300 [animation:toast-timer_8s_linear_forwards] group-hover:[animation-play-state:paused]"
                onAnimationEnd={close}
              />
            </div>
          )}
        </aside>
      )}
    </AiContext.Provider>
  );
}
