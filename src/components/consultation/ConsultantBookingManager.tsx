import { dialogs, notifyFailure, toast } from '../../app/notifications';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CalendarDays, Clock, Star } from 'lucide-react';
import { PageIntro, UnderlineTabs, smallPrimary, textLink } from './ConsultantKit';
import BookingMeetingAccess from './BookingMeetingAccess';
import BookingAttachments from './BookingAttachments';
import { ConsultantRatingAppeal } from './RatingAppeals';
import { useBookingClock } from './useBookingClock';
import { bookingPollInterval } from '../../utils/bookingMeeting';
export { useBookingClock } from './useBookingClock';
import { useTranslation } from '../../i18n';
import type { ConsultationStatus } from '../../types/consultation';
import {
  bookingAction,
  listBookings,
  type BookingStatus,
  type ConsultationBooking,
} from '../../services/bookingService';
import { tagClass, type TagTone } from '../ui/Tag';

const button = 'rounded-lg bg-brand px-4 py-2 text-sm text-white disabled:opacity-50';
const secondary = 'rounded-lg border border-border px-4 py-2 text-sm text-ink disabled:opacity-50';
export const HISTORY_STATUSES: BookingStatus[] = ['COMPLETED', 'DECLINED', 'CANCELLED'];
export const statuses: Record<BookingStatus, [string, string]> = {
  PENDING: ['Chờ tiếp nhận', 'Awaiting review'],
  ACCEPTED: ['Đã xác nhận', 'Confirmed'],
  DECLINED: ['Đã từ chối', 'Declined'],
  CANCELLED: ['Đã hủy', 'Cancelled'],
  COMPLETED: ['Đã hoàn tất', 'Completed'],
};

const BOOKING_TONE: Record<BookingStatus, TagTone> = {
  PENDING: 'warning',
  ACCEPTED: 'brand',
  DECLINED: 'danger',
  CANCELLED: 'muted',
  COMPLETED: 'success',
};

export function bookingDisplayStatus(booking: ConsultationBooking, now: number): ConsultationStatus {
  if (booking.status === 'ACCEPTED') {
    if (now >= new Date(booking.ends_at).getTime()) return 'COMPLETED';
    return now >= new Date(booking.starts_at).getTime() ? 'IN_PROGRESS' : 'SCHEDULED';
  }
  if (booking.status === 'DECLINED' || booking.status === 'CANCELLED') return 'CANCELLED';
  return booking.status;
}


function useConsultantBookingAction(booking: ConsultationBooking) {
  const { isVietnamese } = useTranslation();
  const client = useQueryClient();
  const mutation = useMutation({
    mutationFn: (action: 'accept' | 'decline' | 'complete') => bookingAction(booking.id, action),
    onSuccess: (_, action) => {
      const messages = {
        accept: ['Đã xác nhận lịch tư vấn.', 'Consultation confirmed.'],
        decline: ['Đã từ chối lịch tư vấn.', 'Consultation declined.'],
        complete: ['Đã hoàn tất buổi tư vấn.', 'Consultation completed.'],
      };
      toast.success(messages[action][isVietnamese ? 0 : 1]);
      void client.invalidateQueries({ queryKey: ['consultation-bookings'] });
      void client.invalidateQueries({ queryKey: ['consultant-inbox'] });
      void client.invalidateQueries({ queryKey: ['consultation-detail', booking.thread_id] });
      void client.invalidateQueries({ queryKey: ['consultant-thread', booking.thread_id] });
    },
    onError: (error) => notifyFailure(error),
  });

  const requestDecision = async (action: 'accept' | 'decline') => {
    if (mutation.isPending || booking.status !== 'PENDING' || Date.now() >= Date.parse(booking.starts_at)) return;
    const message = action === 'accept'
      ? (isVietnamese ? 'Bạn có muốn đồng ý và xác nhận lịch tư vấn này?' : 'Accept and confirm this consultation?')
      : (isVietnamese ? 'Bạn có muốn từ chối lịch tư vấn này?' : 'Decline this consultation?');
    await dialogs.confirm({
      message,
      tone: action === 'decline' ? 'danger' : 'info',
      onConfirm: async () => {
        if (Date.now() >= Date.parse(booking.starts_at)) {
          toast.warning(isVietnamese ? 'Khung giờ tư vấn đã bắt đầu.' : 'The consultation slot has started.');
          return;
        }
        await mutation.mutateAsync(action);
      },
    });
  };

  return { mutation, requestDecision };
}

export function ConsultantBookingCard({ booking, showLinks = true }: {
  booking: ConsultationBooking;
  showLinks?: boolean;
}) {
  const { isVietnamese: vi } = useTranslation();
  const now = useBookingClock();
  const { mutation, requestDecision } = useConsultantBookingAction(booking);
  const format = (date: string) => new Date(date).toLocaleString(vi ? 'vi-VN' : 'en-GB');
  const ended = now >= new Date(booking.ends_at).getTime();
  const started = now >= new Date(booking.starts_at).getTime();
  return (
    <article className="rounded-xl border border-border bg-white p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-xs font-medium uppercase tracking-wide text-brand">{booking.target_role}</p>
          <h3 className="mt-1 text-lg font-medium text-ink">{booking.subject}</h3>
          <p className="mt-1 text-sm text-slate-600">{booking.candidate_name}</p>
        </div>
        <span className={tagClass(BOOKING_TONE[booking.status])}>{statuses[booking.status][vi ? 0 : 1]}</span>
      </div>
      <p className="mt-3 flex items-center gap-2 text-sm text-slate-700">
        <CalendarDays size={16} aria-hidden="true" />{format(booking.starts_at)} – {format(booking.ends_at)}
      </p>
      <p className="mt-1 flex items-center gap-2 text-sm text-slate-500">
        <Clock size={16} aria-hidden="true" />{booking.duration_minutes} {vi ? 'phút' : 'minutes'}
      </p>
      <p className="mt-3 whitespace-pre-wrap break-words text-sm leading-6 text-slate-700">{booking.description}</p>
      <BookingAttachments booking={booking} vi={vi} />
      <BookingMeetingAccess booking={booking} showFailureReason />
      {booking.status === 'PENDING' && started && (
        <p className="mt-3 text-sm text-amber-700">{vi ? 'Khung giờ đã bắt đầu. Hệ thống sẽ hết hạn yêu cầu chưa tiếp nhận và hoàn lượt cho ứng viên.' : 'This time slot has started. The system will expire the unaccepted request and return the candidate’s credit.'}</p>
      )}
      {booking.status === 'ACCEPTED' && !ended && (
        <p className="mt-3 text-xs text-slate-500">{vi ? 'Có thể hoàn tất và mời đánh giá sau khi kết thúc khung giờ tư vấn.' : 'Complete the session and invite a review after its scheduled end.'}</p>
      )}
      {booking.credit_refunded && <p className="mt-3 text-xs text-slate-500">{vi ? 'Đã hoàn lượt tư vấn cho ứng viên.' : 'The consultation credit was returned to the candidate.'}</p>}
      <div className="mt-4 flex flex-wrap gap-2">
        {booking.status === 'PENDING' && (
          <>
            <button type="button" className={button} disabled={mutation.isPending || started} onClick={() => requestDecision('accept')}>{vi ? 'Tiếp nhận và xác nhận lịch' : 'Accept and confirm time'}</button>
            <button type="button" className={secondary} disabled={mutation.isPending || started} onClick={() => requestDecision('decline')}>{vi ? 'Từ chối' : 'Decline'}</button>
          </>
        )}
        {booking.status === 'ACCEPTED' && <button type="button" className={button} disabled={mutation.isPending || !ended} onClick={() => mutation.mutate('complete')}>{vi ? 'Hoàn tất tư vấn' : 'Complete consultation'}</button>}
        {showLinks && booking.thread_id && (
          <>
            {['PENDING', 'ACCEPTED', 'COMPLETED'].includes(booking.status) && <Link className={secondary} to={`/consultant/consultations/${booking.thread_id}`}>{vi ? 'Chuẩn bị và tư vấn' : 'Preparation and advice'}</Link>}
          </>
        )}
      </div>
      {mutation.error && <p className="mt-3 text-sm text-danger" role="alert">{mutation.error.message}</p>}
      {booking.rating != null && (
        <div className="mt-4 border-t border-border pt-3 text-sm">
          <p className="flex items-center gap-1 font-medium text-ink"><Star size={15} className="text-amber-500" aria-hidden="true" />{booking.rating}/5 · {vi ? 'Ứng viên đánh giá' : 'Candidate review'}</p>
          <p className="mt-1 whitespace-pre-wrap text-slate-600">{booking.rating_comment}</p>
        </div>
      )}
      {(booking.status === 'COMPLETED' || booking.rating != null) && (
        <ConsultantRatingAppeal bookingId={booking.id} hasRating={booking.rating != null} />
      )}
    </article>
  );
}

const ROW_TONE: Record<BookingStatus, { dot: string; text: string }> = {
  PENDING: { dot: 'bg-amber-500', text: 'text-amber-700' },
  ACCEPTED: { dot: 'bg-brand', text: 'text-brand' },
  COMPLETED: { dot: 'bg-brand', text: 'text-brand' },
  DECLINED: { dot: 'bg-danger', text: 'text-danger' },
  CANCELLED: { dot: 'bg-slate-400', text: 'text-slate-500' },
};

/** Một yêu cầu tư vấn dạng dòng phân cách (không card): cột ngày giờ, nội dung, trạng thái và thao tác. */
export function ConsultantBookingRow({ booking, showLinks = true }: {
  booking: ConsultationBooking;
  showLinks?: boolean;
}) {
  const { isVietnamese: vi } = useTranslation();
  const now = useBookingClock();
  const { mutation, requestDecision } = useConsultantBookingAction(booking);
  const locale = vi ? 'vi-VN' : 'en-GB';
  const starts = new Date(booking.starts_at);
  const ends = new Date(booking.ends_at);
  const ended = now >= ends.getTime();
  const started = now >= starts.getTime();
  const hhmm = (d: Date) => d.toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
  const tone = ROW_TONE[booking.status];
  const isPending = booking.status === 'PENDING';
  return (
    <article
      id={`booking-${booking.id}`}
      className="grid scroll-mt-6 gap-x-10 gap-y-5 py-8 md:grid-cols-[9.5rem_minmax(0,1fr)] xl:grid-cols-[10rem_minmax(0,1fr)_16rem]"
    >
      <div>
        <p className="text-[13px] capitalize text-slate-500">{starts.toLocaleDateString(locale, { weekday: 'long' })}</p>
        <time dateTime={booking.starts_at} className="mt-0.5 block text-[clamp(1.5rem,2vw,1.75rem)] font-light leading-tight tracking-[-0.02em] text-ink tabular-nums">
          {starts.toLocaleDateString(locale, { day: '2-digit', month: '2-digit', year: 'numeric' })}
        </time>
        <p className="mt-1 text-[15px] tabular-nums text-ink">{hhmm(starts)} – {hhmm(ends)}</p>
        <p className="mt-0.5 flex items-center gap-1.5 text-[13px] text-slate-500">
          <Clock size={12} aria-hidden="true" />
          {booking.duration_minutes} {vi ? 'phút' : 'min'}
        </p>
      </div>

      <div className="min-w-0">
        <p className="text-[13px] text-brand">{booking.target_role}</p>
        <h3 className="mt-1 text-lg font-medium text-ink">{booking.subject}</h3>
        <p className="mt-1 text-[13px] text-slate-500">
          {vi ? 'Ứng viên' : 'Candidate'} <span className="text-ink">{booking.candidate_name}</span>
        </p>
        <div className="mt-3 border-t border-dashed border-slate-300 [&_dl]:mt-3 [&_dl]:text-[13px]">
          <BookingAttachments booking={booking} vi={vi} />
        </div>
        {booking.description && (
          <details className="mt-3 text-[13px] text-slate-600" open={isPending}>
            <summary className="cursor-pointer text-slate-500 hover:text-ink">{vi ? 'Mô tả vấn đề của ứng viên' : 'Candidate’s description'}</summary>
            <p className="mt-2 whitespace-pre-wrap break-words leading-6 text-slate-700">{booking.description}</p>
          </details>
        )}
        {booking.rating != null && (
          <div className="mt-5 border-t border-dashed border-slate-300 pt-4">
            <p className="flex items-center gap-3 text-sm text-ink">
              {vi ? 'Ứng viên đánh giá' : 'Candidate review'}
              <span className="flex gap-0.5 text-amber-500" aria-label={`${booking.rating}/5`}>
                {[1, 2, 3, 4, 5].map((value) => (
                  <Star key={value} size={14} fill={value <= Number(booking.rating) ? 'currentColor' : 'none'} className={value <= Number(booking.rating) ? '' : 'text-slate-300'} aria-hidden="true" />
                ))}
              </span>
              <span className="tabular-nums text-slate-500">{booking.rating}/5</span>
            </p>
            {booking.rating_comment && <p className="mt-2 whitespace-pre-wrap text-[13px] leading-6 text-slate-600">{booking.rating_comment}</p>}
          </div>
        )}
        {(booking.status === 'COMPLETED' || booking.rating != null) && (
          <ConsultantRatingAppeal bookingId={booking.id} hasRating={booking.rating != null} />
        )}
      </div>

      <div className="space-y-4 md:col-start-2 xl:col-start-auto">
        <p className={`flex items-center gap-2 text-[13px] font-medium ${tone.text}`}>
          <span className={`h-1.5 w-1.5 rounded-full ${tone.dot}`} aria-hidden="true" />
          {statuses[booking.status][vi ? 0 : 1]}
        </p>

        {(isPending || booking.status === 'ACCEPTED' || (showLinks && booking.thread_id)) && (
          <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
            {isPending && (
              <>
                <button type="button" className={smallPrimary} disabled={mutation.isPending || started} onClick={() => requestDecision('accept')}>
                  {vi ? 'Tiếp nhận và xác nhận lịch' : 'Accept and confirm time'}
                </button>
                <button type="button" className={`${textLink} text-[13px] text-slate-600 hover:text-danger`} disabled={mutation.isPending || started} onClick={() => requestDecision('decline')}>
                  {vi ? 'Từ chối' : 'Decline'}
                </button>
              </>
            )}
            {booking.status === 'ACCEPTED' && (
              <button type="button" className={smallPrimary} disabled={mutation.isPending || !ended} onClick={() => mutation.mutate('complete')}>
                {vi ? 'Hoàn tất tư vấn' : 'Complete consultation'}
              </button>
            )}
            {showLinks && booking.thread_id && ['PENDING', 'ACCEPTED', 'COMPLETED'].includes(booking.status) && (
              <Link className={`${textLink} text-[13px] text-ink`} to={`/consultant/consultations/${booking.thread_id}`}>
                {vi ? 'Chuẩn bị và tư vấn' : 'Preparation and advice'}
              </Link>
            )}
          </div>
        )}

        <BookingMeetingAccess booking={booking} showFailureReason compact />

        {isPending && started && (
          <p className="text-xs leading-5 text-amber-700">{vi ? 'Khung giờ đã bắt đầu. Hệ thống sẽ hết hạn yêu cầu chưa tiếp nhận và hoàn lượt cho ứng viên.' : 'This time slot has started. The system will expire the unaccepted request and return the candidate’s credit.'}</p>
        )}
        {booking.status === 'ACCEPTED' && !ended && (
          <p className="text-xs leading-5 text-slate-500">{vi ? 'Có thể hoàn tất và mời đánh giá sau khi kết thúc khung giờ tư vấn.' : 'Complete the session and invite a review after its scheduled end.'}</p>
        )}
        {booking.credit_refunded && <p className="text-xs leading-5 text-slate-500">{vi ? 'Đã hoàn lượt tư vấn cho ứng viên.' : 'The consultation credit was returned to the candidate.'}</p>}
        {mutation.error && <p className="text-sm text-danger" role="alert">{mutation.error.message}</p>}
      </div>
    </article>
  );
}

export default function ConsultantBookingManager() {
  const { isVietnamese: vi } = useTranslation();
  const [tab, setTab] = useState<'PENDING' | 'ACCEPTED' | 'HISTORY'>('PENDING');
  const bookings = useQuery({ queryKey: ['consultation-bookings'], queryFn: listBookings,
    refetchInterval: (query) => bookingPollInterval(query.state.data) });
  const rows = bookings.data ?? [];
  const inTab = (value: typeof tab) => rows.filter(row => value === 'HISTORY' ? HISTORY_STATUSES.includes(row.status) : row.status === value);
  const visible = inTab(tab).sort((a, b) => tab === 'HISTORY'
    ? new Date(b.starts_at).getTime() - new Date(a.starts_at).getTime()
    : new Date(a.starts_at).getTime() - new Date(b.starts_at).getTime());
  const tabLabel = (value: typeof tab) => value === 'HISTORY' ? (vi ? 'Lịch sử' : 'History') : statuses[value][vi ? 0 : 1];
  const steps = vi
    ? ['Đọc yêu cầu và CV', 'Tiếp nhận, hệ thống tạo Google Meet', 'Tư vấn đúng khung giờ', 'Hoàn tất và mời đánh giá']
    : ['Read the request and CV', 'Accept, the system creates Google Meet', 'Meet in the booked slot', 'Complete and invite a review'];
  const tabHint = {
    PENDING: vi ? 'Sắp xếp theo giờ tư vấn gần nhất. Yêu cầu hết hạn khi khung giờ bắt đầu mà chưa được tiếp nhận.' : 'Sorted by the nearest session. Requests expire if not accepted before the slot starts.',
    ACCEPTED: vi ? 'Lịch đã xác nhận. Google Meet mở khi đến giờ và đóng khi hết khung giờ.' : 'Confirmed sessions. Google Meet opens at the start time and closes at the end.',
    HISTORY: vi ? 'Buổi đã hoàn tất, bị từ chối hoặc đã hủy, mới nhất trước.' : 'Completed, declined or cancelled sessions, newest first.',
  }[tab];
  return (
    <div className="w-full max-w-[min(100%,84rem)] space-y-[clamp(2.5rem,5vw,3.5rem)] pb-16 pt-2">
      <div>
        <PageIntro
          section={vi ? 'Cố vấn viên' : 'Consultant'}
          page={vi ? 'Yêu cầu tư vấn' : 'Consultation requests'}
          title={vi ? 'Yêu cầu tư vấn.' : 'Consultation requests.'}
          accent={vi ? 'Đúng hạn.' : 'On time.'}
          intro={vi ? 'Tiếp nhận yêu cầu để hệ thống tạo Google Meet và gửi lời mời Google Calendar. Tư vấn trong khung giờ đã xác nhận.' : 'Accept requests to create Google Meet and send Google Calendar invitations. Meet during the confirmed time slot.'}
          actions={<Link className={`${textLink} text-ink`} to="/consultant/consultations?view=messages">{vi ? 'Lịch sử trao đổi' : 'Message history'}</Link>}
        />
        <ol className="mt-6 grid grid-cols-2 gap-x-6 gap-y-2 border-y border-border border-t-ink py-3 text-sm text-ink lg:grid-cols-4">
          {steps.map((step, index) => (
            <li key={step} className="flex items-baseline gap-2.5">
              <span className="font-medium tabular-nums text-brand">0{index + 1}</span>
              {step}
            </li>
          ))}
        </ol>
      </div>

      <section aria-labelledby="consultant-requests-title">
        <div className="flex flex-wrap items-baseline justify-between gap-3">
          <h2 id="consultant-requests-title" className="text-[clamp(1.375rem,2vw,1.625rem)] font-normal tracking-[-0.02em] text-ink">
            {vi ? 'Danh sách yêu cầu' : 'Requests'}
          </h2>
          {bookings.data && (
            <p role="status" className="text-[13px] text-slate-500">
              {vi ? `${rows.length} yêu cầu` : `${rows.length} requests`}
              {inTab('PENDING').length > 0 && <span className="text-amber-700"> · {vi ? `${inTab('PENDING').length} chờ tiếp nhận` : `${inTab('PENDING').length} awaiting review`}</span>}
            </p>
          )}
        </div>
        <div className="mt-2">
          <UnderlineTabs
            size="lg"
            label={vi ? 'Lọc yêu cầu tư vấn' : 'Filter consultation requests'}
            value={tab}
            onChange={setTab}
            tabs={(['PENDING', 'ACCEPTED', 'HISTORY'] as const).map(value => ({
              value,
              label: tabLabel(value),
              count: bookings.data ? inTab(value).length : undefined,
            }))}
          />
        </div>
        <p className="pt-3 text-[13px] text-slate-500">{tabHint}</p>
        {bookings.isLoading ? <p className="py-8 text-sm text-slate-500">{vi ? 'Đang tải yêu cầu tư vấn…' : 'Loading consultation requests…'}</p>
          : bookings.isError ? <p className="py-8 text-sm text-danger" role="alert">{bookings.error.message}</p>
          : visible.length === 0 ? (
            <div className="mt-4 border-y border-border py-10">
              <CalendarDays size={22} className="text-slate-400" aria-hidden="true" />
              <p className="mt-3 text-[17px] text-ink">{vi ? 'Chưa có yêu cầu tư vấn trong mục này.' : 'No consultation requests in this category.'}</p>
            </div>
          )
          : <div className="mt-2 divide-y divide-border border-b border-border">{visible.map(booking => <ConsultantBookingRow key={booking.id} booking={booking} />)}</div>}
      </section>
    </div>
  );
}
