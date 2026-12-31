import { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AlertTriangle, CheckCircle2, CircleAlert, Info, LoaderCircle, X } from 'lucide-react';
import { useTranslation } from '../i18n';
import { notifyFailure, settleDialog, toast, useNotificationStore, type ToastTone } from './notifications';

const visuals = {
  success: [CheckCircle2, 'border-emerald-300 text-emerald-700'],
  error: [CircleAlert, 'border-red-300 text-red-700'],
  warning: [AlertTriangle, 'border-amber-300 text-amber-800'],
  info: [Info, 'border-blue-300 text-blue-700'],
  loading: [LoaderCircle, 'border-blue-300 text-blue-700 animate-spin'],
} satisfies Record<ToastTone, readonly [typeof Info, string]>;

function ActionDialog({ dialog }: { dialog: NonNullable<ReturnType<typeof useNotificationStore.getState>['dialog']> }) {
  const { isVietnamese: vi } = useTranslation();
  const ref = useRef<HTMLDialogElement>(null);
  const submitting = useRef(false);
  const [busy, setBusy] = useState(false);
  const [value, setValue] = useState('');
  const [failed, setFailed] = useState(false);
  const titleId = useId();
  const descriptionId = useId();
  const danger = dialog.tone === 'danger';
  const Icon = dialog.tone === 'info' ? Info : AlertTriangle;

  useEffect(() => {
    const node = ref.current;
    const opener = document.activeElement;
    node?.showModal();
    return () => {
      node?.close();
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus();
    };
  }, []);

  const cancel = () => {
    if (!submitting.current) settleDialog(dialog, null);
  };

  const submit = async () => {
    if (submitting.current) return;
    const answer = value.trim();
    if (dialog.inputLabel && !answer) return;
    if (!dialog.onConfirm) {
      settleDialog(dialog, answer);
      return;
    }
    setFailed(false);
    submitting.current = true;
    setBusy(true);
    try {
      await dialog.onConfirm(answer);
      settleDialog(dialog, answer);
    } catch (error) {
      setFailed(true);
      notifyFailure(error);
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  };

  return (
    <dialog ref={ref} aria-labelledby={titleId} aria-describedby={descriptionId}
      className="m-auto w-[calc(100%-2rem)] max-w-lg max-h-[calc(100dvh-2rem)] overflow-y-auto rounded-xl border border-border bg-canvas p-0 text-ink shadow-xl backdrop:bg-black/50"
      onCancel={(event) => { event.preventDefault(); cancel(); }}
      onKeyDown={(event) => { if (event.key === 'Escape') event.stopPropagation(); }}>
      <form className="space-y-4 p-5 sm:p-6" aria-busy={busy}
        onSubmit={(event) => { event.preventDefault(); void submit(); }}>
        <div className="flex items-center gap-3">
          <Icon size={22} aria-hidden="true" className={danger ? 'text-danger' : 'text-brand'} />
          <h2 id={titleId} className="text-lg font-semibold">
            {dialog.title ?? (dialog.inputLabel ? (vi ? 'Nhập thông tin' : 'Enter information') : (vi ? 'Xác nhận thao tác' : 'Confirm action'))}
          </h2>
        </div>
        <p id={descriptionId} className="whitespace-pre-wrap break-words text-sm leading-6">{dialog.message}</p>
        {dialog.inputLabel && <label className="block text-sm">
          <span className="sr-only">{dialog.inputLabel}</span>
          <textarea autoFocus required value={value} disabled={busy} onChange={(event) => setValue(event.target.value)}
            rows={3} className="w-full rounded-md border border-border bg-canvas p-2" />
        </label>}
        {failed && <p role="alert" className="text-sm text-danger">
          {vi ? 'Không thể hoàn tất thao tác. Vui lòng thử lại.' : 'Could not complete the action. Please try again.'}
        </p>}
        <div className="flex flex-wrap justify-end gap-2">
          {!dialog.dismissOnly && <button type="button" autoFocus={!dialog.inputLabel} disabled={busy} onClick={cancel}
            className="rounded-md border border-border px-4 py-2 text-sm">
            {dialog.cancelLabel ?? (vi ? 'Hủy' : 'Cancel')}
          </button>}
          <button type="submit" autoFocus={dialog.dismissOnly} disabled={busy || Boolean(dialog.inputLabel && !value.trim())}
            className={`inline-flex items-center gap-2 rounded-md px-4 py-2 text-sm text-white disabled:opacity-50 ${danger ? 'bg-danger' : dialog.tone === 'warning' ? 'bg-amber-700' : 'bg-brand'}`}>
            {busy && <LoaderCircle size={16} className="animate-spin" aria-hidden="true" />}
            {busy ? (vi ? 'Đang xử lý' : 'Processing') : dialog.confirmLabel ?? (dialog.dismissOnly ? (vi ? 'Đóng' : 'Close') : (vi ? 'Xác nhận' : 'Confirm'))}
          </button>
        </div>
      </form>
    </dialog>
  );
}

export default function NotificationHost() {
  const { isVietnamese: vi } = useTranslation();
  const entries = useNotificationStore((state) => state.toasts);
  const dialog = useNotificationStore((state) => state.dialog);

  return createPortal(
    <>
      <div className="pointer-events-none fixed right-4 top-4 z-[100] flex w-[calc(100%-2rem)] max-w-sm flex-col gap-2">
        {entries.map(({ id, tone, message }) => {
          const [Icon, color] = visuals[tone];
          return (
            <div key={id} role={tone === 'error' ? 'alert' : 'status'}
              className="pointer-events-auto flex items-start gap-3 rounded-lg border border-border bg-canvas p-3 text-sm text-ink shadow-lg">
              <span className={`shrink-0 rounded-full border p-1 ${color}`}><Icon size={16} aria-hidden="true" /></span>
              <span className="flex-1 break-words pt-0.5">{message}</span>
              <button type="button" onClick={() => toast.dismiss(id)} aria-label={vi ? 'Đóng thông báo' : 'Dismiss notification'}>
                <X size={16} aria-hidden="true" />
              </button>
            </div>
          );
        })}
      </div>
      {dialog && <ActionDialog key={dialog.id} dialog={dialog} />}
    </>,
    document.body,
  );
}
