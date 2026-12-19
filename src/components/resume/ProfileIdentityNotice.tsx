import { Link } from 'react-router-dom';
import { ArrowUpRight } from 'lucide-react';
import { ACCOUNT_PATH } from '../../services/cvIdentity';

export function ProfileIdentityNotice({ missing, lang, action, className = '' }: {
  missing: string[];
  lang: 'vi' | 'en';
  /** Việc đang bị chặn, ví dụ "tải CV lên". */
  action: string;
  className?: string;
}) {
  if (missing.length === 0) return null;
  const vi = lang === 'vi';
  return (
    <div role="alert" className={`border-l-2 border-danger bg-red-50/60 px-5 py-4 text-sm leading-6 ${className}`}>
      <p className="font-medium text-ink">
        {vi ? `Hồ sơ cá nhân còn thiếu thông tin nên chưa thể ${action}.` : `Your personal profile is incomplete, so you cannot ${action} yet.`}
      </p>
      <p className="mt-1 text-slate-600">
        {vi
          ? 'Mọi CV đều lấy họ tên, ngày sinh, số điện thoại và email từ hồ sơ cá nhân. Còn thiếu:'
          : 'Every CV takes the full name, date of birth, phone number and email from your personal profile. Missing:'}
      </p>
      <ul className="mt-1 list-disc pl-5 text-danger">
        {missing.map((label) => <li key={label}>{label}</li>)}
      </ul>
      <Link
        to={ACCOUNT_PATH}
        target="_blank"
        rel="noreferrer"
        className="mt-3 inline-flex items-center gap-1 border-b border-current pb-px text-brand transition-colors hover:text-ink"
      >
        {vi ? 'Bổ sung trong hồ sơ cá nhân' : 'Complete your personal profile'}
        <ArrowUpRight size={14} aria-hidden="true" />
      </Link>
      <p className="mt-2 text-xs text-slate-500">
        {vi ? 'Lưu xong, quay lại trang này. Thông tin được tải lại tự động.' : 'After saving, come back to this page. It reloads automatically.'}
      </p>
    </div>
  );
}
