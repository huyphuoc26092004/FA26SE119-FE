import type { CandidateProfile, Resume } from '../types/domain';
import { getCandidateProfile, getResumeById, getResumes, updateCandidateProfile, updateResume } from './candidateService';

/**
 * Thông tin cá nhân của ứng viên (họ tên, ngày sinh, ảnh, liên hệ) có MỘT nguồn là
 * hồ sơ ứng viên. CV nào cũng lấy từ hồ sơ khi mở trình tạo CV; sửa trong CV thì ghi
 * ngược lại hồ sơ và đồng bộ sang các CV khác, để các CV không lệch nhau.
 */
export const PERSONAL_KEYS = ['fullName', 'dob', 'avatarUrl', 'email', 'phone', 'location', 'website', 'linkedin', 'github'] as const;
export type PersonalKey = (typeof PERSONAL_KEYS)[number];
export type PersonalInfo = Partial<Pick<Resume, PersonalKey>>;

const clean = (v?: string) => v?.trim() ?? '';

/** "26/09/2004" hoặc "2004-09-26" → "2004-09-26"; không đọc được thì giữ nguyên. */
export function normalizeDob(value?: string): string {
  const text = clean(value);
  const vn = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(text);
  if (vn) return `${vn[3]}-${vn[2].padStart(2, '0')}-${vn[1].padStart(2, '0')}`;
  return text;
}

export function personalFromProfile(profile: CandidateProfile): PersonalInfo {
  return {
    fullName: clean(profile.name),
    dob: normalizeDob(profile.dob),
    avatarUrl: clean(profile.avatar),
    email: clean(profile.contactEmail) || clean(profile.email),
    phone: clean(profile.phone),
    location: clean(profile.address),
    website: clean(profile.website),
    linkedin: clean(profile.linkedin),
    github: clean(profile.github),
  };
}

export function personalFromCv(cv: Partial<Resume>): PersonalInfo {
  return Object.fromEntries(PERSONAL_KEYS.map((k) => [k, k === 'dob' ? normalizeDob(cv.dob) : clean(cv[k] as string | undefined)])) as PersonalInfo;
}

export const samePersonal = (a: PersonalInfo, b: PersonalInfo) => PERSONAL_KEYS.every((k) => clean(a[k]) === clean(b[k]));

/**
 * Điền thông tin từ hồ sơ vào CV. Ô nào hồ sơ còn trống thì giữ giá trị trong CV
 * (để CV cũ không mất dữ liệu trước khi hồ sơ được điền lần đầu).
 */
export function applyProfileToCv(cv: Partial<Resume>, profile: PersonalInfo): Partial<Resume> {
  const next: Partial<Resume> = { ...cv, dob: normalizeDob(cv.dob) };
  for (const key of PERSONAL_KEYS) {
    const value = clean(profile[key]);
    if (value) next[key] = value;
  }
  return next;
}

/** Ghi thông tin cá nhân của CV vào hồ sơ ứng viên (nguồn chung). */
export async function savePersonalToProfile(info: PersonalInfo): Promise<CandidateProfile> {
  return updateCandidateProfile({
    name: clean(info.fullName),
    dob: clean(info.dob) || undefined,
    avatar: clean(info.avatarUrl) || undefined,
    contactEmail: clean(info.email) || undefined,
    phone: clean(info.phone) || undefined,
    address: clean(info.location) || undefined,
    website: clean(info.website) || undefined,
    linkedin: clean(info.linkedin) || undefined,
    github: clean(info.github) || undefined,
  });
}

/**
 * Đồng bộ thông tin cá nhân sang các CV khác của ứng viên. Chỉ đụng CV nháp hoặc đã
 * hoàn tất; CV đang chờ kiểm tra sau khi tải lên để ứng viên tự xác nhận.
 * Trả về số CV đã cập nhật.
 */
export async function syncPersonalToOtherResumes(info: PersonalInfo, exceptId?: string): Promise<number> {
  const list = await getResumes();
  let updated = 0;
  for (const item of list) {
    if (item.id === exceptId || (item.status !== 'Ready' && item.status !== 'Draft')) continue;
    const full = await getResumeById(item.id);
    if (!full) continue;
    const next = applyProfileToCv(full, info);
    if (samePersonal(personalFromCv(full), personalFromCv(next))) continue;
    await updateResume(full.id, { ...next, status: full.status });
    updated += 1;
  }
  return updated;
}

/** Hồ sơ ứng viên dạng thông tin cá nhân; lỗi mạng thì coi như hồ sơ trống. */
export async function getProfilePersonal(): Promise<PersonalInfo> {
  try {
    return personalFromProfile(await getCandidateProfile());
  } catch {
    return {};
  }
}
