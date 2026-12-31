import { create } from 'zustand';

export type ToastTone = 'success' | 'error' | 'warning' | 'info' | 'loading';

interface ToastEntry {
  id: number;
  message: string;
  tone: ToastTone;
}

interface DialogOptions {
  message: string;
  title?: string;
  tone?: 'warning' | 'danger' | 'info';
  confirmLabel?: string;
  cancelLabel?: string;
  inputLabel?: string;
  dismissOnly?: boolean;
  signal?: AbortSignal;
  onConfirm?: (value: string) => void | Promise<void>;
}

interface DialogRequest extends DialogOptions {
  id: number;
  resolve: (value: string | null) => void;
}

export const useNotificationStore = create<{
  toasts: ToastEntry[];
  dialog: DialogRequest | null;
}>(() => ({ toasts: [], dialog: null }));

let toastId = 0;
let dialogId = 0;
const timers = new Map<number, ReturnType<typeof setTimeout>>();

function dismiss(id: number) {
  clearTimeout(timers.get(id));
  timers.delete(id);
  useNotificationStore.setState(({ toasts }) => ({ toasts: toasts.filter((entry) => entry.id !== id) }));
}

function schedule(id: number, tone: ToastTone) {
  clearTimeout(timers.get(id));
  timers.delete(id);
  if (tone !== 'loading') timers.set(id, setTimeout(() => dismiss(id), 4500));
}

function emit(message: string, tone: ToastTone) {
  const text = message.trim();
  if (!text) return 0;
  const existing = useNotificationStore.getState().toasts.find((entry) => entry.message === text && entry.tone === tone);
  if (existing) return existing.id;
  const id = ++toastId;
  useNotificationStore.setState(({ toasts }) => ({ toasts: [...toasts, { id, message: text, tone }] }));
  schedule(id, tone);
  return id;
}

export const toast = {
  success: (message: string) => emit(message, 'success'),
  error: (message: string) => emit(message, 'error'),
  warning: (message: string) => emit(message, 'warning'),
  info: (message: string) => emit(message, 'info'),
  loading: (message: string) => emit(message, 'loading'),
  dismiss,
  update(id: number, message: string, tone: ToastTone) {
    const entries = useNotificationStore.getState().toasts;
    if (!entries.some((entry) => entry.id === id)) return;
    const text = message.trim();
    if (!text || entries.some((entry) => entry.id !== id && entry.message === text && entry.tone === tone)) {
      dismiss(id);
      return;
    }
    useNotificationStore.setState({ toasts: entries.map((entry) => entry.id === id ? { id, message: text, tone } : entry) });
    schedule(id, tone);
  },
};

function request(options: string | DialogOptions): Promise<string | null> {
  if (useNotificationStore.getState().dialog) return Promise.resolve(null);
  const config = typeof options === 'string' ? { message: options } : options;
  const { signal } = config;
  if (signal?.aborted) return Promise.resolve(null);
  return new Promise((resolve) => {
    const abort = () => settleDialog(dialog, null);
    const dialog: DialogRequest = { ...config, id: ++dialogId, resolve: (value) => {
      signal?.removeEventListener('abort', abort);
      resolve(value);
    } };
    signal?.addEventListener('abort', abort, { once: true });
    useNotificationStore.setState({ dialog });
  });
}

export const dialogs = {
  confirm: async (options: string | DialogOptions) => (await request(options)) !== null,
  notice: async (options: DialogOptions) => { await request({ ...options, tone: 'info', dismissOnly: true }); },
  input: (options: string | DialogOptions) => request(
    typeof options === 'string' ? { message: options, inputLabel: options }
      : { ...options, inputLabel: options.inputLabel ?? options.message },
  ),
};

export function settleDialog(dialog: DialogRequest, value: string | null) {
  if (useNotificationStore.getState().dialog !== dialog) return;
  useNotificationStore.setState({ dialog: null });
  dialog.resolve(value);
}

export function notificationLanguageIsVietnamese() {
  return typeof document !== 'undefined' && document.documentElement.lang === 'vi';
}

const reportedErrors = new WeakSet<object>();

/** Keep server details out of notifications and show each failed request once. */
export function notifyFailure(error: unknown, localizedMessage?: string, loadingId?: number) {
  if (typeof error === 'object' && error !== null) {
    if (reportedErrors.has(error)) {
      if (loadingId) toast.dismiss(loadingId);
      return;
    }
    reportedErrors.add(error);
  }
  const vi = notificationLanguageIsVietnamese();
  const message = localizedMessage ?? (vi
    ? 'Không thể hoàn tất thao tác. Vui lòng thử lại.'
    : 'Could not complete the action. Please try again.');
  if (loadingId) toast.update(loadingId, message, 'error');
  else toast.error(message);
}

export function clearNotifications() {
  const { toasts, dialog } = useNotificationStore.getState();
  toasts.forEach(({ id }) => dismiss(id));
  if (dialog) settleDialog(dialog, null);
}
