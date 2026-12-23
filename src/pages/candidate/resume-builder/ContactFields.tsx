import { useId, useState } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { z } from 'zod';
import type { Resume } from '../../../types/domain';
import { LocationAutocomplete } from '../../../components/common/LocationAutocomplete';

const inputClass =
  'w-full border-0 border-b border-slate-300 bg-transparent px-0 py-2 text-[15px] text-ink placeholder:text-slate-400 focus:border-ink focus:outline-none focus:ring-0';

const DIAL_CODES = ['+84', '+1', '+44', '+61', '+65', '+81', '+82', '+86', '+49', '+33'];

const emailSchema = z.email();

export function emailError(value: string | undefined, lang: 'vi' | 'en') {
  const email = value?.trim();
  if (email && !emailSchema.safeParse(email).success) {
    return lang === 'vi'
      ? 'Nhập email đúng định dạng, ví dụ ten@example.com.'
      : 'Enter a valid email address, such as name@example.com.';
  }
}

export function phoneError(value: string | undefined, lang: 'vi' | 'en') {
  if (value?.trim() && !/^(?:0\d{9,10}|\+84[1-9]\d{8,9}|\+(?!84)[1-9]\d{7,14})$/.test(value.replace(/[\s().-]/g, ''))) {
    return lang === 'vi'
      ? 'Nhập số điện thoại hợp lệ theo mã quốc gia đã chọn.'
      : 'Enter a valid phone number for the selected country code.';
  }
}

const copy = {
  vi: {
    firstName: 'Tên',
    lastName: 'Họ',
    dob: 'Ngày sinh',
    position: 'Chức danh mong muốn',
    positionPh: 'Software Engineer',
    positionHelp: 'Chức danh này hiển thị trên CV và được dùng khi chọn CV này làm nguồn gợi ý việc làm. Hãy nhập tên vị trí cụ thể, ví dụ “Frontend Developer”. Chức danh quá chung hoặc lệch với hướng ứng tuyển có thể làm gợi ý kém phù hợp.',
    phone: 'Điện thoại',
    email: 'Email',
    more: 'Thông tin thêm',
    address: 'Địa chỉ',
    addressPh: 'Thủ Đức',
    city: 'Thành phố',
    cityPh: 'Hồ Chí Minh',
    country: 'Quốc gia',
    countryPh: 'Việt Nam',
  },
  en: {
    firstName: 'First name',
    lastName: 'Last name',
    dob: 'Date of birth',
    position: 'Desired job title',
    positionPh: 'Software Engineer',
    positionHelp: 'This title appears on your CV and is used when this CV is selected for job recommendations. Enter a specific title, such as “Frontend Developer”. A broad or unrelated title may lead to less relevant suggestions.',
    phone: 'Phone',
    email: 'Email',
    more: 'More details',
    address: 'Address',
    addressPh: 'Street, district',
    city: 'City',
    cityPh: 'Ho Chi Minh City',
    country: 'Country',
    countryPh: 'Vietnam',
  },
};

/** Ngày sinh hợp lệ: không ở tương lai và ứng viên từ 15 đến 80 tuổi. */
export function dobError(value: string | undefined, lang: 'vi' | 'en') {
  const text = value?.trim();
  if (!text) return;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text);
  const year = match ? Number(match[1]) : NaN;
  const now = new Date().getFullYear();
  if (!match || Number.isNaN(Date.parse(text)) || year > now - 15 || year < now - 80) {
    return lang === 'vi' ? 'Nhập ngày sinh hợp lệ (từ 15 đến 80 tuổi).' : 'Enter a valid date of birth (age 15 to 80).';
  }
}

/** "Nguyễn Minh Quang" → họ "Nguyễn Minh", tên "Quang" (từ cuối là tên). */
export function splitName(fullName = '') {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length <= 1) return { last: '', first: parts[0] ?? '' };
  return { last: parts.slice(0, -1).join(' '), first: parts[parts.length - 1] };
}

export function splitPhone(phone = '') {
  const text = phone.trim();
  const knownCode = DIAL_CODES.find((code) => text.startsWith(code));
  if (knownCode) return { code: knownCode, number: text.slice(knownCode.length).trim() };
  const match = text.match(/^(\+\d{1,3})\s+(.*)$/);
  return match ? { code: match[1], number: match[2] } : { code: '+84', number: phone.trim() };
}

/** Địa chỉ lưu chung một ô "địa chỉ, thành phố, quốc gia"; tách từ phải sang trái. */
export function splitLocation(location = '') {
  const parts = location.split(',').map((p) => p.trim()).filter(Boolean);
  if (parts.length >= 3) return { address: parts.slice(0, -2).join(', '), city: parts[parts.length - 2], country: parts[parts.length - 1] };
  if (parts.length === 2) return { address: parts[0], city: parts[1], country: '' };
  return { address: '', city: parts[0] ?? '', country: '' };
}

function Field({ label, value, onChange, placeholder, type = 'text', className = '', error, help, readOnly }: {
  label: string;
  value: string;
  onChange?: (v: string) => void;
  readOnly?: boolean;
  placeholder?: string;
  type?: string;
  className?: string;
  error?: string;
  help?: string;
}) {
  const descriptionId = useId();
  return (
    <label className={`block ${className}`}>
      <span className="text-[13px] text-slate-500">{label}</span>
      <input type={type} aria-invalid={!!error} aria-describedby={error || help ? descriptionId : undefined} value={value} placeholder={placeholder} readOnly={readOnly} onChange={onChange && ((e) => onChange(e.target.value))} className={inputClass} />
      {(error || help) && (
        <span id={descriptionId} className={error ? 'block text-xs text-danger' : 'mt-2 block text-sm text-slate-600'}>
          {error || help}
        </span>
      )}
    </label>
  );
}

/** Bước Liên hệ theo bố cục mẫu: Tên/Họ, chức danh, điện thoại có mã vùng, email; phần "Thông tin thêm" thu gọn. */
export function ContactFields({ cv, lang, onChange, lockIdentity = false, profileOnly = false }: {
  cv: Partial<Resume>; lang: 'vi' | 'en'; onChange: (patch: Partial<Resume>) => void; lockIdentity?: boolean; profileOnly?: boolean;
}) {
  const t = copy[lang];
  const phoneErrorId = useId();
  const invalidPhone = phoneError(cv.phone, lang);
  const [name, setName] = useState(() => splitName(cv.fullName));
  const [phone, setPhone] = useState(() => splitPhone(cv.phone));
  const [place, setPlace] = useState(() => splitLocation(cv.location));
  const [more, setMore] = useState(() => !!(cv.location || cv.linkedin || cv.github || cv.website));

  const setNamePart = (patch: Partial<typeof name>) => {
    const next = { ...name, ...patch };
    setName(next);
    onChange({ fullName: [next.last.trim(), next.first.trim()].filter(Boolean).join(' ') });
  };
  const setPhonePart = (patch: Partial<typeof phone>) => {
    const next = { ...phone, ...patch };
    setPhone(next);
    const number = next.number.trim();
    // Số Việt Nam ghi theo kiểu trong nước (0…); mã vùng khác thì ghi kèm.
    onChange({ phone: !number ? '' : next.code === '+84' && number.startsWith('0') ? number : `${next.code} ${number}` });
  };
  const setPlacePart = (patch: Partial<typeof place>) => {
    const next = { ...place, ...patch };
    setPlace(next);
    onChange({ location: [next.address.trim(), next.city.trim(), next.country.trim()].filter(Boolean).join(', ') });
  };

  return (
    <div className="grid gap-6 sm:grid-cols-2">
      {lockIdentity ? (
        <>
          <Field label={lang === 'vi' ? 'Họ và tên' : 'Full name'} value={cv.fullName ?? ''} readOnly />
          <Field label={lang === 'vi' ? 'Ngày sinh' : 'Date of birth'} value={cv.dob ?? ''} readOnly />
          <Field label={t.phone} value={cv.phone ?? ''} readOnly />
          <Field label={t.email} value={cv.email ?? ''} readOnly />
        </>
      ) : (
        <>
          <Field label={t.firstName} value={name.first} onChange={(v) => setNamePart({ first: v })} />
          <Field label={t.lastName} value={name.last} onChange={(v) => setNamePart({ last: v })} />
          <label className="block">
            <span className="text-[13px] text-slate-500">{t.phone}</span>
            <span className="flex items-end gap-3">
              <select
                aria-label={lang === 'vi' ? 'Mã vùng' : 'Country code'}
                value={phone.code}
                onChange={(e) => setPhonePart({ code: e.target.value })}
                className="w-20 shrink-0 cursor-pointer border-0 border-b border-slate-300 bg-transparent px-0 py-2 text-[15px] text-ink focus:border-ink focus:outline-none focus:ring-0"
              >
                {[...new Set([phone.code, ...DIAL_CODES])].map((code) => (
                  <option key={code} value={code}>
                    {code}
                  </option>
                ))}
              </select>
              <input type="tel" aria-invalid={!!invalidPhone} aria-describedby={invalidPhone ? phoneErrorId : undefined} autoComplete="tel-national" value={phone.number} placeholder="0372 093 877" onChange={(e) => setPhonePart({ number: e.target.value })} className={inputClass} />
            </span>
            {invalidPhone && <span id={phoneErrorId} className="block text-xs text-danger">{invalidPhone}</span>}
          </label>
          <Field label={t.email} type="email" error={emailError(cv.email, lang)} value={cv.email ?? ''} onChange={(v) => onChange({ email: v })} />
        </>
      )}
      {profileOnly ? (
        <Field
          className="sm:col-span-2"
          label={lang === 'vi' ? 'Vị trí ứng tuyển' : 'Target position'}
          value={cv.position ?? ''}
          placeholder={lang === 'vi' ? 'JD chưa nêu vị trí' : 'No title specified in the JD'}
          help={lang === 'vi' ? 'Lấy từ mô tả công việc (JD) đã chọn.' : 'Taken from the selected job description.'}
          readOnly
        />
      ) : (
        <Field
          className="sm:col-span-2"
          label={t.position}
          value={cv.position ?? ''}
          placeholder={t.positionPh}
          help={t.positionHelp}
          onChange={(v) => onChange({ position: v })}
        />
      )}

      <button
        type="button"
        onClick={() => setMore((o) => !o)}
        aria-expanded={more}
        className="inline-flex w-fit items-center gap-1.5 text-[15px] text-brand sm:col-span-2"
      >
        {t.more}
        {more ? <ChevronUp size={16} aria-hidden="true" /> : <ChevronDown size={16} aria-hidden="true" />}
      </button>
      {more && (
        <>
          <label className="block">
            <span className="text-[13px] text-slate-500">{t.address}</span>
            <LocationAutocomplete
              value={place.address}
              placeholder={t.addressPh}
              onChange={(v) => setPlacePart({ address: v })}
              // Chọn "Phường Thủ Đức, Hồ Chí Minh" thì tách phường vào Địa chỉ, tỉnh/thành vào Thành phố.
              onPick={(v) => {
                const cut = v.lastIndexOf(', ');
                setPlacePart(cut < 0 ? { address: '', city: v } : { address: v.slice(0, cut), city: v.slice(cut + 2), country: place.country || (lang === 'vi' ? 'Việt Nam' : 'Vietnam') });
              }}
              className={inputClass}
            />
          </label>
          <label className="block">
            <span className="text-[13px] text-slate-500">{t.city}</span>
            <LocationAutocomplete provincesOnly value={place.city} placeholder={t.cityPh} onChange={(v) => setPlacePart({ city: v })} className={inputClass} />
          </label>
          <Field label={t.country} value={place.country} placeholder={t.countryPh} onChange={(v) => setPlacePart({ country: v })} />
          <Field label="LinkedIn" value={cv.linkedin ?? ''} placeholder="linkedin.com/in/…" onChange={(v) => onChange({ linkedin: v })} />
          <Field label="GitHub" value={cv.github ?? ''} placeholder="github.com/…" onChange={(v) => onChange({ github: v })} />
          <Field label="Website" value={cv.website ?? ''} onChange={(v) => onChange({ website: v })} />
        </>
      )}
    </div>
  );
}
