import { lazy, type ComponentType } from 'react';
import { useTranslation } from '../../i18n';

/**
 * Lazy-loads the Word/PowerPoint editor bundles. When the chunk fails to load (stale deploy, dev server
 * restarted, offline) the router would otherwise show "Unexpected Application Error"; this shows a short
 * notice instead, with a way out.
 */
function DocumentLoadError({ onClose }: { onClose?: () => void }) {
  const { isVietnamese: vi } = useTranslation();
  return (
    <div role="alert" className="fixed inset-x-4 bottom-4 z-[80] mx-auto max-w-md rounded-lg border border-border bg-white p-4 text-sm text-ink shadow-lg">
      <p>{vi ? 'Không tải được trình xem tài liệu. Hãy tải lại trang rồi thử lại.' : 'Could not load the document viewer. Reload the page and try again.'}</p>
      <div className="mt-3 flex gap-3">
        <button type="button" className="cursor-pointer text-brand underline" onClick={() => window.location.reload()}>
          {vi ? 'Tải lại trang' : 'Reload page'}
        </button>
        {onClose && <button type="button" className="cursor-pointer text-slate-600 underline" onClick={onClose}>{vi ? 'Đóng' : 'Close'}</button>}
      </div>
    </div>
  );
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function lazyDocument<C extends ComponentType<any>>(load: () => Promise<{ default: C }>) {
  return lazy(() => load().catch(() => ({ default: DocumentLoadError as unknown as C })));
}
