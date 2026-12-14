/**
 * Ảnh ứng viên lưu thẳng trong dữ liệu CV (data URL) nên phải nhỏ:
 * backend giữ mỗi trường trình bày tối đa 20.000 ký tự. Ảnh được cắt về tỉ lệ 3:4
 * (giữa khung) rồi nén JPEG, giảm dần kích thước/chất lượng đến khi vừa giới hạn.
 */
export const MAX_PHOTO_CHARS = 19_500;
export const MAX_PHOTO_UPLOAD_BYTES = 10 * 1024 * 1024;

function loadImage(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('invalid-image'));
    };
    img.src = url;
  });
}

export async function compressCvPhoto(file: File): Promise<string> {
  if (!/^image\/(jpeg|png|webp)$/.test(file.type)) throw new Error('unsupported-type');
  if (file.size > MAX_PHOTO_UPLOAD_BYTES) throw new Error('too-large');
  const img = await loadImage(file);
  // Cắt giữa ảnh theo tỉ lệ 3:4 (ảnh thẻ).
  const ratio = 3 / 4;
  let sw = img.naturalWidth;
  let sh = img.naturalHeight;
  if (sw / sh > ratio) sw = Math.round(sh * ratio);
  else sh = Math.round(sw / ratio);
  const sx = Math.round((img.naturalWidth - sw) / 2);
  const sy = Math.round((img.naturalHeight - sh) / 2);

  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('no-canvas');
  for (const width of [240, 210, 180, 150, 120]) {
    canvas.width = width;
    canvas.height = Math.round(width / ratio);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height);
    for (const quality of [0.85, 0.75, 0.65, 0.55]) {
      const data = canvas.toDataURL('image/jpeg', quality);
      if (data.length <= MAX_PHOTO_CHARS) return data;
    }
  }
  throw new Error('too-large');
}
