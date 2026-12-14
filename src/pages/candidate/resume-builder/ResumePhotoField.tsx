import { useId, useState } from 'react';

const supportedTypes = ['image/jpeg', 'image/png', 'image/webp'];
const maxFileBytes = 5 * 1024 * 1024;

async function preparePhoto(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file);
  try {
    const side = Math.min(bitmap.width, bitmap.height);
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = Math.min(side, 384);
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Canvas unavailable');
    context.fillStyle = '#fff';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(bitmap, (bitmap.width - side) / 2, (bitmap.height - side) / 2,
      side, side, 0, 0, canvas.width, canvas.height);
    const photo = canvas.toDataURL('image/jpeg', 0.8);
    if (!photo.startsWith('data:image/jpeg;base64,') || photo.length > 250_000) {
      throw new Error('Unable to encode CV photo');
    }
    return photo;
  } finally {
    bitmap.close();
  }
}

interface ResumePhotoFieldProps {
  lang: 'vi' | 'en';
  photo?: string;
  busy: boolean;
  disabled?: boolean;
  onBusyChange: (busy: boolean) => void;
  onChange: (photo: string | undefined) => void;
}

export function ResumePhotoField({ lang, photo, busy, disabled, onBusyChange, onChange }: ResumePhotoFieldProps) {
  const vi = lang === 'vi';
  const inputId = useId();
  const [error, setError] = useState('');
  const label = vi ? 'Ảnh ứng viên (tùy chọn)' : 'Candidate photo (optional)';

  async function selectPhoto(file: File) {
    setError('');
    if (!supportedTypes.includes(file.type) || file.size > maxFileBytes) {
      setError(vi ? 'Chọn ảnh JPG, PNG hoặc WebP tối đa 5 MB.' : 'Choose a JPG, PNG or WebP image up to 5 MB.');
      return;
    }
    onBusyChange(true);
    try {
      onChange(await preparePhoto(file));
    } catch {
      setError(vi ? 'Không đọc được ảnh. Hãy thử tệp khác.' : 'Could not read the image. Try another file.');
    } finally {
      onBusyChange(false);
    }
  }

  return (
    <div className="mb-6 flex flex-wrap items-center gap-4">
      {photo && <img src={photo} alt={label} className="h-16 w-16 rounded-md object-cover" />}
      <div className="min-w-0">
        <label htmlFor={inputId} className="block text-sm font-medium text-ink">{label}</label>
        <input
          id={inputId}
          type="file"
          accept={supportedTypes.join(',')}
          disabled={busy || disabled}
          aria-describedby={`${inputId}-help`}
          className="my-1 block w-full text-sm text-ink file:mr-2 file:rounded-md file:border-0 file:bg-slate-100 file:px-3 file:py-1.5"
          onChange={(event) => {
            const file = event.currentTarget.files?.[0];
            event.currentTarget.value = '';
            if (file) void selectPhoto(file);
          }}
        />
        <p id={`${inputId}-help`} className="text-xs text-slate-500">
          {vi ? 'JPG, PNG hoặc WebP · Tối đa 5 MB · Ảnh được cắt vuông ở giữa.' : 'JPG, PNG or WebP · Up to 5 MB · Center-cropped to a square.'}
        </p>
        {busy && <p role="status" className="text-xs">{vi ? 'Đang xử lý ảnh…' : 'Processing photo…'}</p>}
        {error && <p role="alert" className="text-xs text-danger">{error}</p>}
        {photo && (
          <button type="button" disabled={busy || disabled} className="mt-1 text-sm text-brand underline" onClick={() => {
            setError('');
            onChange(undefined);
          }}>
            {vi ? 'Xóa ảnh' : 'Remove photo'}
          </button>
        )}
      </div>
    </div>
  );
}
