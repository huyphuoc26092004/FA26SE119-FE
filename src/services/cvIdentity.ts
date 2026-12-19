import { useQuery } from '@tanstack/react-query';
import { getAccount, type AccountProfile } from './accountService';

/**
 * Backend (từ V53) lấy họ tên, ngày sinh, số điện thoại và email liên hệ của MỌI CV
 * từ hồ sơ cá nhân (/me). Thiếu một trường thì tạo, sửa hay tải CV lên đều bị từ chối
 * (400), nên FE kiểm tra trước và dẫn người dùng tới trang tài khoản để bổ sung.
 */
export const IDENTITY_LABELS = {
  vi: { fullName: 'Họ và tên', dateOfBirth: 'Ngày sinh', phone: 'Số điện thoại', contactEmail: 'Email liên hệ' },
  en: { fullName: 'Full name', dateOfBirth: 'Date of birth', phone: 'Phone number', contactEmail: 'Contact email' },
} as const;

type IdentityKey = keyof (typeof IDENTITY_LABELS)['vi'];
const KEYS: IdentityKey[] = ['fullName', 'dateOfBirth', 'phone', 'contactEmail'];

export const ACCOUNT_PATH = '/candidate/account';

/** Tên các trường còn trống trong hồ sơ cá nhân; chưa tải được hồ sơ thì trả về rỗng. */
export function missingIdentity(account: AccountProfile | undefined, lang: 'vi' | 'en'): string[] {
  if (!account) return [];
  return KEYS.filter((key) => !account[key]?.trim()).map((key) => IDENTITY_LABELS[lang][key]);
}

/**
 * Hồ sơ cá nhân dùng cho CV. Tải lại khi người dùng quay về tab (họ bổ sung hồ sơ ở tab
 * khác), để nút đang bị khoá tự mở mà không phải tải lại trang.
 */
export function useCvIdentity(enabled = true) {
  return useQuery({ queryKey: ['me'], queryFn: getAccount, enabled, refetchOnWindowFocus: 'always' });
}
