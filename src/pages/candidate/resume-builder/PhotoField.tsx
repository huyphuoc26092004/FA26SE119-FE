import { useId, useRef, useState } from 'react';
import { ImagePlus, Trash2, UserRound } from 'lucide-react';
import { compressCvPhoto } from '../../../utils/cvPhoto';
import { isSafePhoto } from '../../../utils/resumeTemplateRender';

const copy = {
  vi: {
    label: 'Ảnh ứng viên',
    hint: 'Ảnh thẻ 3x4, nền sáng, rõ mặt. JPG, PNG hoặc WebP, tối đa 10 MB.',
    choose: 'Chọn ảnh',
    change: 'Đổi ảnh',
    remove: 'Xoá ảnh',
    working: 'Đang xử lý ảnh…',
    errType: 'Chỉ nhận ảnh JPG, PNG hoặc WebP.',
    errSize: 'Ảnh quá lớn, hãy chọn ảnh dưới 10 MB.',
    errRead: 'Không đọc được ảnh này, hãy thử ảnh khác.',
  },
  en: {
    label: 'Photo',
    hint: 'A clear ID-style photo (3x4), light background. JPG, PNG or WebP, up to 10 MB.',
    choose: 'Choose photo',
    change: 'Change photo',
    remove: 'Remove photo',
    working: 'Processing photo…',
    errType: 'Only JPG, PNG or WebP images are accepted.',
    errSize: 'The image is too large; pick one under 10 MB.',
    errRead: 'Could not read this image, try another one.',
  },
};

/** Ô chọn ảnh 3x4 cho CV; ảnh được nén ngay trên trình duyệt trước khi lưu. */
export function PhotoField({ value, lang, onChange }: { value?: string; lang: 'vi' | 'en'; onChange: (dataUrl: string) => void }) {
  const t = copy[lang];
  const inputId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const photo = isSafePhoto(value) ? value : '';

  const pick = async (file?: File) => {
    if (!file) return;
    setBusy(true);
    setError('');
    try {
      onChange(await compressCvPhoto(file));
    } catch (e) {
      const code = e instanceof Error ? e.message : '';
      setError(code === 'unsupported-type' ? t.errType : code === 'too-large' ? t.errSize : t.errRead);
    } finally {
      setBusy(false);
      if (inputRef.current) inputRef.current.value = '';
    }
  };

  return (
    <div className="flex items-start gap-5">
      <div className="grid h-[7.5rem] w-[5.625rem] shrink-0 place-items-center overflow-hidden border border-dashed border-slate-300 bg-slate-50 text-slate-400">
        {photo ? <img src={photo} alt={t.label} className="h-full w-full object-cover" /> : <UserRound size={34} aria-hidden="true" />}
      </div>
      <div className="min-w-0">
        <span className="text-[13px] text-slate-500">{t.label}</span>
        <p className="mt-1 max-w-[22rem] text-[13px] leading-5 text-slate-500">{t.hint}</p>
        <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-2">
          <label htmlFor={inputId} className="inline-flex cursor-pointer items-center gap-1.5 border-b border-current pb-px text-sm text-ink transition-colors hover:text-brand">
            <ImagePlus size={15} aria-hidden="true" />
            {busy ? t.working : photo ? t.change : t.choose}
          </label>
          <input
            ref={inputRef}
            id={inputId}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className="sr-only"
            disabled={busy}
            onChange={(e) => pick(e.target.files?.[0])}
          />
          {photo && (
            <button type="button" onClick={() => onChange('')} className="inline-flex cursor-pointer items-center gap-1.5 text-sm text-slate-500 hover:text-danger">
              <Trash2 size={14} aria-hidden="true" />
              {t.remove}
            </button>
          )}
        </div>
        {error && <p role="alert" className="mt-2 text-xs text-danger">{error}</p>}
      </div>
    </div>
  );
}
