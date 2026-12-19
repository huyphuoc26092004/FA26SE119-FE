/**
 * Thông tin cá nhân của CV (họ tên, ngày sinh, SĐT, email liên hệ) do backend quản lý từ
 * BE V53: bảng `users` là nguồn duy nhất, BE tự điền vào CV thủ công / CV tạo theo JD và
 * đối chiếu với tệp khi tải CV lên. FE không còn tự đồng bộ hồ sơ sang các CV.
 * Kiểm tra hồ sơ thiếu trường: xem `cvIdentity.ts`.
 */

/** "26/09/2004" hoặc "2004-09-26" → "2004-09-26"; không đọc được thì giữ nguyên. */
export function normalizeDob(value?: string): string {
  const text = value?.trim() ?? '';
  const vn = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(text);
  if (vn) return `${vn[3]}-${vn[2].padStart(2, '0')}-${vn[1].padStart(2, '0')}`;
  return text;
}
