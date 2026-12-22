import { Link } from 'react-router-dom';
import { CcvLogo } from '../brand/CcvLogo';
import type { UserRole } from '../../types/domain';

type FooterLink = { label: string; to: string };

const PUBLIC_COLUMNS: { title: string; links: FooterLink[] }[] = [
  {
    title: 'Khám phá',
    links: [
      { label: 'Việc làm', to: '/jobs' },
      { label: 'Dùng thử ngay', to: '/guest-trial' },
      { label: 'Tính năng', to: '/#features' },
    ],
  },
  {
    title: 'Dành cho ứng viên',
    links: [
      { label: 'Tạo CV theo mẫu', to: '/candidate/resumes/create' },
      { label: 'So khớp CV với việc làm', to: '/candidate/cv-job-fit' },
      { label: 'Đánh giá kỹ năng', to: '/candidate/skill-assessment' },
      { label: 'Lộ trình học', to: '/candidate/learning-path' },
    ],
  },
  {
    title: 'Tài khoản',
    links: [
      { label: 'Đăng nhập', to: '/login' },
      { label: 'Đăng ký', to: '/register' },
      { label: 'Quên mật khẩu', to: '/forgot-password' },
    ],
  },
];

const WORKSPACE_LINKS: Record<UserRole, FooterLink[]> = {
  CANDIDATE: [
    { label: 'Việc làm', to: '/candidate/jobs' },
    { label: 'CV của tôi', to: '/candidate/resumes' },
    { label: 'Gói dịch vụ', to: '/candidate/subscription' },
    { label: 'Hỗ trợ', to: '/candidate/support' },
  ],
  ADMIN: [
    { label: 'Tổng quan', to: '/admin' },
    { label: 'Người dùng', to: '/admin/users' },
    { label: 'Hỗ trợ', to: '/admin/support' },
  ],
  MANAGER: [
    { label: 'Tổng quan', to: '/manager' },
    { label: 'Lịch làm việc', to: '/manager/work-schedule' },
    { label: 'Hỗ trợ', to: '/manager/support' },
  ],
  CAREER_CONSULTANT: [
    { label: 'Tổng quan', to: '/consultant' },
    { label: 'Buổi tư vấn', to: '/consultant/consultations' },
    { label: 'Lịch làm việc', to: '/consultant/work-schedule' },
  ],
  STAFF: [
    { label: 'Tổng quan', to: '/staff' },
    { label: 'Việc làm', to: '/staff/jobs' },
    { label: 'Phản hồi', to: '/staff/feedback' },
  ],
};

const year = new Date().getFullYear();
const linkClass = 'text-slate-600 transition-colors hover:text-brand';

/**
 * Footer chung của web.
 * - `public`: trang công khai, có logo, mô tả và các cột liên kết.
 * - `workspace`: khu vực sau đăng nhập, một dòng gọn để không chiếm chỗ.
 */
export function SiteFooter({ variant = 'public', role }: { variant?: 'public' | 'workspace'; role?: UserRole | null }) {
  if (variant === 'workspace') {
    const links = role ? WORKSPACE_LINKS[role] : [];
    return (
      <footer className="mt-16 border-t border-ink/10 py-6 text-[13px] text-slate-500">
        <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <p>
            © {year} CCV · Career &amp; CV Matching. Đồ án tốt nghiệp FA26SE119, Đại học FPT.
          </p>
          {links.length > 0 && (
            <nav aria-label="Liên kết cuối trang" className="flex flex-wrap gap-x-5 gap-y-1">
              {links.map((link) => (
                <Link key={link.to} to={link.to} className={linkClass}>{link.label}</Link>
              ))}
            </nav>
          )}
        </div>
      </footer>
    );
  }

  return (
    <footer className="border-t border-ink/15 bg-canvas">
      <div className="mx-auto max-w-[1680px] px-5 pb-8 pt-14 sm:px-8 lg:px-[clamp(2rem,4vw,5rem)]">
        <div className="grid gap-10 md:grid-cols-[minmax(0,1.3fr)_repeat(3,minmax(0,1fr))] md:gap-8">
          <div className="max-w-sm">
            <Link to="/" aria-label="CCV" className="inline-flex"><CcvLogo height={30} /></Link>
            <p className="mt-4 text-sm leading-6 text-slate-600">
              Nền tảng AI giúp ứng viên tạo CV theo đúng yêu cầu tuyển dụng, so khớp CV với JD,
              đánh giá kỹ năng và gợi ý lộ trình học để sẵn sàng ứng tuyển.
            </p>
          </div>
          {PUBLIC_COLUMNS.map((column) => (
            <nav key={column.title} aria-label={column.title}>
              <p className="text-sm font-medium text-ink">{column.title}</p>
              <ul className="mt-4 space-y-2.5 text-sm">
                {column.links.map((link) => (
                  <li key={link.to}>
                    {link.to.includes('#')
                      ? <a href={link.to} className={linkClass}>{link.label}</a>
                      : <Link to={link.to} className={linkClass}>{link.label}</Link>}
                  </li>
                ))}
              </ul>
            </nav>
          ))}
        </div>
        <div className="mt-12 flex flex-col gap-2 border-t border-ink/10 pt-6 text-xs text-slate-500 md:flex-row md:items-center md:justify-between">
          <p>© {year} CCV · Career &amp; CV Matching. Mã đồ án FA26SE119.</p>
          <p>Đồ án tốt nghiệp Đại học FPT · Dữ liệu việc làm tổng hợp từ ITviec, TopCV.</p>
        </div>
      </div>
    </footer>
  );
}

export default SiteFooter;
