import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ArrowRight } from 'lucide-react';
import ConsultantExpertiseEditor from '../../components/consultation/ConsultantExpertiseEditor';
import { useBookingClock } from '../../components/consultation/useBookingClock';
import { bookingPollInterval } from '../../utils/bookingMeeting';
import { useTranslation } from '../../i18n';
import { getMyConsultantProfile, listBookings } from '../../services/bookingService';
import { listWorkShifts } from '../../services/workShiftService';
import { useAuthStore } from '../../stores/authStore';
import { textLink } from '../../components/consultation/ConsultantKit';

const DAY = 86_400_000;
const SHIFT_WINDOW_DAYS = 14;

export default function ConsultantDashboardPage() {
  const { isVietnamese: vi } = useTranslation();
  const locale = vi ? 'vi-VN' : 'en-GB';
  const now = useBookingClock();
  const userName = useAuthStore((state) => state.user?.name) ?? '';
  const [editing, setEditing] = useState(false);
  const [range] = useState(() => {
    const start = new Date();
    start.setHours(0, 0, 0, 0);
    return { from: start.toISOString(), to: new Date(start.getTime() + SHIFT_WINDOW_DAYS * DAY).toISOString() };
  });

  const bookings = useQuery({ queryKey: ['consultation-bookings'], queryFn: listBookings,
    refetchInterval: (query) => bookingPollInterval(query.state.data) });
  const profile = useQuery({ queryKey: ['consultant-profile'], queryFn: getMyConsultantProfile });
  // readOnly WorkShiftPanel dùng cùng UUID rỗng: BE trả ca của tư vấn viên đang đăng nhập.
  const shifts = useQuery({
    queryKey: ['work-shifts', 'dashboard', range.from],
    queryFn: () => listWorkShifts('00000000-0000-0000-0000-000000000000', range.from, range.to),
  });

  const rows = bookings.data ?? [];
  const loaded = !!bookings.data;
  const pending = rows.filter(row => row.status === 'PENDING' && new Date(row.starts_at).getTime() > now);
  const upcoming = rows.filter(row => row.status === 'ACCEPTED' && new Date(row.ends_at).getTime() > now)
    .sort((a, b) => new Date(a.starts_at).getTime() - new Date(b.starts_at).getTime());
  const completed = rows.filter(row => row.status === 'COMPLETED');
  const reviewed = completed.filter(row => row.rating != null);
  const average = reviewed.length ? reviewed.reduce((sum, row) => sum + Number(row.rating), 0) / reviewed.length : null;
  const nextShifts = (shifts.data ?? [])
    .filter(shift => !shift.cancelled_at && new Date(shift.ends_at).getTime() > now)
    .sort((a, b) => new Date(a.starts_at).getTime() - new Date(b.starts_at).getTime());

  const time = (iso: string) => new Date(iso).toLocaleTimeString(locale, { timeZone: 'Asia/Ho_Chi_Minh', hour: '2-digit', minute: '2-digit' });
  const day = (iso: string) => new Date(iso).toLocaleDateString(locale, { timeZone: 'Asia/Ho_Chi_Minh', weekday: 'long', day: '2-digit', month: '2-digit' });
  const count = (n: number) => (loaded ? String(n) : '—');

  const firstName = userName.trim().split(' ').slice(-1)[0] ?? '';
  const greeting = vi ? (firstName ? `Xin chào, ${firstName}.` : 'Xin chào.') : (firstName ? `Hello, ${firstName}.` : 'Hello.');
  const headline = !loaded
    ? (vi ? 'Tổng quan công việc tư vấn.' : 'Your consulting overview.')
    : pending.length > 0
      ? (vi ? `${pending.length} yêu cầu đang chờ bạn.` : `${pending.length} request${pending.length > 1 ? 's' : ''} waiting for you.`)
      : (vi ? 'Không có yêu cầu nào đang chờ.' : 'No requests waiting.');
  const nextSession = upcoming[0];
  const stats = [
    { to: '/consultant/consultations', label: vi ? 'Chờ tiếp nhận' : 'Awaiting review', value: count(pending.length), detail: vi ? 'Cần xử lý trước giờ tư vấn' : 'Answer before the slot starts' },
    { to: '/consultant/consultations', label: vi ? 'Lịch sắp diễn ra' : 'Upcoming sessions', value: count(upcoming.length),
      detail: nextSession ? `${vi ? 'Gần nhất' : 'Next'} ${time(nextSession.starts_at)}, ${new Date(nextSession.starts_at).toLocaleDateString('en-GB', { timeZone: 'Asia/Ho_Chi_Minh', day: '2-digit', month: '2-digit' })}` : (vi ? 'Chưa có lịch đã xác nhận' : 'No confirmed sessions') },
    { to: undefined, label: vi ? 'Đã hoàn tất' : 'Completed sessions', value: count(completed.length), detail: vi ? 'Tổng số buổi tư vấn' : 'All-time sessions' },
    { to: undefined, label: vi ? 'Đánh giá trung bình' : 'Average rating', value: average == null ? '—' : `${average.toFixed(1)}/5`,
      detail: loaded ? (vi ? `${reviewed.length} lượt đánh giá` : `${reviewed.length} reviews`) : '—' },
  ];
  const sectionHead = 'flex flex-wrap items-baseline justify-between gap-3 border-b border-ink pb-4';
  const sectionTitle = 'text-[clamp(1.375rem,2.2vw,1.75rem)] font-normal tracking-[-0.01em] text-ink';

  return (
    <div className="w-full max-w-[min(100%,84rem)] pb-[clamp(2rem,5vw,4rem)]">
      <header>
        <p className="text-sm text-brand">{vi ? 'Bảng điều khiển · Cố vấn viên' : 'Dashboard · Consultant'}</p>
        <h1 className="mt-[clamp(1.25rem,3vw,2rem)] text-[clamp(2.25rem,5vw,4rem)] font-normal leading-[1.08] tracking-[-0.03em] text-ink">
          {greeting}
          <span className="block text-brand">{headline}</span>
        </h1>
        <div className="mt-[clamp(1.25rem,2.5vw,1.75rem)] flex flex-wrap items-baseline gap-x-7 gap-y-3">
          <p className="max-w-[36rem] text-[15px] leading-7 text-slate-600">
            {vi ? 'Tổng quan yêu cầu tư vấn, lịch sắp tới và ca làm việc của bạn.' : 'An overview of your consultation requests, upcoming sessions and work shifts.'}
          </p>
          {pending.length > 0 && (
            <Link to="/consultant/consultations" className={`${textLink} text-brand hover:text-ink`}>
              {vi ? 'Xem yêu cầu' : 'Review requests'} <ArrowRight size={14} aria-hidden="true" />
            </Link>
          )}
        </div>
      </header>

      <section className="mt-[clamp(2.5rem,5vw,3.75rem)] grid grid-cols-2 border-y border-t-ink border-b-border lg:grid-cols-4">
        {stats.map((stat, index) => {
          const body = (
            <>
              <p className="text-[13px] text-slate-600">{stat.label}</p>
              <p className="mt-2 text-[clamp(2rem,3.4vw,2.75rem)] font-normal leading-none tracking-[-0.02em] text-ink tabular-nums">{stat.value}</p>
              <p className="mt-2.5 text-[13px] text-slate-600">{stat.detail}</p>
            </>
          );
          const cell = `block py-5 sm:py-6 ${index % 2 === 1 ? 'border-l border-border pl-[clamp(1rem,3vw,2.5rem)]' : ''} ${
            index >= 2 ? 'border-t border-border lg:border-t-0' : ''
          } ${index === 2 ? 'lg:border-l lg:pl-[clamp(1rem,3vw,2.5rem)]' : ''}`;
          return stat.to
            ? <Link key={stat.label} to={stat.to} className={`${cell} transition-colors hover:text-brand`}>{body}</Link>
            : <div key={stat.label} className={cell}>{body}</div>;
        })}
      </section>

      {bookings.isError && <p className="mt-4 text-sm text-danger" role="alert">{bookings.error.message}</p>}

      <div className="mt-[clamp(3rem,6vw,4.5rem)] grid gap-x-14 gap-y-14 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
        <section aria-labelledby="upcoming-sessions">
          <div className={sectionHead}>
            <h2 id="upcoming-sessions" className={sectionTitle}>{vi ? 'Lịch tư vấn sắp tới' : 'Upcoming sessions'}</h2>
            <Link to="/consultant/consultations" className={`${textLink} text-brand hover:text-ink`}>{vi ? 'Tất cả yêu cầu' : 'All requests'}</Link>
          </div>
          {bookings.isPending ? <p className="py-6 text-sm text-slate-500">{vi ? 'Đang tải…' : 'Loading…'}</p>
            : upcoming.length === 0 ? <p className="border-b border-border py-6 text-sm text-slate-500">{vi ? 'Chưa có lịch tư vấn đã xác nhận.' : 'No confirmed sessions yet.'}</p>
            : <ul>
              {upcoming.slice(0, 4).map(booking => (
                <li key={booking.id} className="grid grid-cols-[4.5rem_minmax(0,1fr)] items-baseline gap-x-5 gap-y-2 border-b border-border py-5 sm:grid-cols-[5rem_minmax(0,1fr)_auto]">
                  <div>
                    <p className="text-[clamp(1.25rem,1.6vw,1.5rem)] font-light leading-none tracking-[-0.02em] text-ink tabular-nums">{time(booking.starts_at)}</p>
                    <p className="mt-1.5 text-[12px] tabular-nums text-slate-500">
                      {new Date(booking.starts_at).toLocaleDateString('en-GB', { timeZone: 'Asia/Ho_Chi_Minh', day: '2-digit', month: '2-digit' })}
                    </p>
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-[17px] text-ink">{booking.subject}</p>
                    <p className="mt-1 truncate text-sm text-slate-600">{booking.candidate_name} · <span className="first-letter:uppercase">{day(booking.starts_at)}</span></p>
                  </div>
                  {booking.thread_id && (
                    <Link to={`/consultant/consultations/${booking.thread_id}`} className={`${textLink} col-start-2 justify-self-start text-ink sm:col-start-auto`}>
                      {vi ? 'Chuẩn bị' : 'Prepare'}
                    </Link>
                  )}
                </li>
              ))}
            </ul>}
        </section>

        <section aria-labelledby="upcoming-shifts">
          <div className={sectionHead}>
            <h2 id="upcoming-shifts" className={sectionTitle}>{vi ? 'Ca làm việc sắp tới' : 'Upcoming shifts'}</h2>
            <Link to="/consultant/work-schedule" className={`${textLink} text-brand hover:text-ink`}>{vi ? 'Xem ca làm việc' : 'View work shifts'}</Link>
          </div>
          {shifts.isPending ? <p className="py-6 text-sm text-slate-500">{vi ? 'Đang tải…' : 'Loading…'}</p>
            : shifts.isError ? <p className="py-6 text-sm text-danger" role="alert">{shifts.error.message}</p>
            : nextShifts.length === 0 ? <p className="border-b border-border py-6 text-sm text-slate-500">{vi ? `Chưa có ca nào trong ${SHIFT_WINDOW_DAYS} ngày tới.` : `No shifts in the next ${SHIFT_WINDOW_DAYS} days.`}</p>
            : <ul>
              {nextShifts.slice(0, 4).map((shift, index) => (
                <li key={shift.id} className="flex items-baseline justify-between gap-4 border-b border-border py-5">
                  <span className="flex items-baseline gap-3">
                    <span className={`h-1.5 w-1.5 shrink-0 translate-y-[-2px] rounded-full ${index === 0 ? 'bg-brand' : 'bg-slate-300'}`} aria-hidden="true" />
                    <span className="text-[15px] text-ink first-letter:uppercase">{day(shift.starts_at)}</span>
                  </span>
                  <span className="text-[15px] tabular-nums text-slate-600">{time(shift.starts_at)} – {time(shift.ends_at)}</span>
                </li>
              ))}
            </ul>}
        </section>
      </div>

      <section className="mt-[clamp(3rem,6vw,4.5rem)]" aria-labelledby="consulting-expertise">
        <div className="flex flex-wrap items-baseline justify-between gap-3 border-b border-slate-400 pb-4">
          <h2 id="consulting-expertise" className={sectionTitle}>{vi ? 'Chuyên môn tư vấn' : 'Consulting expertise'}</h2>
          <button type="button" className={`${textLink} text-ink`} onClick={() => setEditing(!editing)} aria-expanded={editing}>
            {editing ? (vi ? 'Đóng' : 'Close') : (vi ? 'Cập nhật chuyên môn' : 'Update expertise')}
          </button>
        </div>
        {editing ? <div className="pt-6"><ConsultantExpertiseEditor /></div>
          : profile.isPending ? <p className="py-6 text-sm text-slate-500">{vi ? 'Đang tải chuyên môn…' : 'Loading expertise…'}</p>
          : profile.isError ? <p className="py-6 text-sm text-danger" role="alert">{profile.error.message}</p>
          : profile.data.target_roles.length === 0
            ? <p className="py-6 text-sm text-amber-800">{vi ? 'Chọn ít nhất một lĩnh vực để ứng viên có thể tìm thấy bạn.' : 'Select at least one area so candidates can find you.'}</p>
            : <div className="grid gap-x-14 gap-y-4 py-6 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
              <div>
                <p className="text-[13px] text-slate-600">{vi ? 'Lĩnh vực' : 'Areas'} · {profile.data.target_roles.length}</p>
                <ul className="mt-3 flex flex-wrap gap-2">
                  {profile.data.target_roles.map(role => <li key={role} className="rounded-full border border-slate-300 px-3 py-1 text-sm text-ink">{role}</li>)}
                </ul>
              </div>
              <div>
                <p className="text-[13px] text-slate-600">{vi ? 'Giới thiệu với ứng viên' : 'Introduction for candidates'}</p>
                <p className="mt-3 whitespace-pre-wrap break-words text-[15px] leading-7 text-slate-700">
                  {profile.data.bio || (vi ? 'Chưa có phần giới thiệu.' : 'No introduction yet.')}
                </p>
              </div>
            </div>}
      </section>
    </div>
  );
}
