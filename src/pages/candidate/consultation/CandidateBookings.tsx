import { useState } from 'react';
import { useMutation, useQueryClient, type UseQueryResult } from '@tanstack/react-query';
import { Star } from 'lucide-react';
import BookingMeetingAccess from '../../../components/consultation/BookingMeetingAccess';
import PublishedConsultationAdvice from '../../../components/consultation/PublishedConsultationAdvice';
import { useBookingClock } from '../../../components/consultation/useBookingClock';
import { useTranslation } from '../../../i18n';
import {
  bookingAction,
  rateBooking,
  type BookingStatus,
  type ConsultationBooking,
} from '../../../services/bookingService';

const statusTone: Record<BookingStatus, string> = {
  PENDING: 'text-amber-700',
  ACCEPTED: 'text-brand',
  COMPLETED: 'text-brand',
  DECLINED: 'text-danger',
  CANCELLED: 'text-slate-500',
};

export default function CandidateBookings({
  query,
}: {
  query: UseQueryResult<ConsultationBooking[], Error>;
}) {
  const { isVietnamese: vi } = useTranslation();
  const total = query.data?.length ?? 0;
  const reviewsDue = (query.data ?? []).filter(
    (booking) => booking.status === 'COMPLETED' && !booking.rating,
  );
  return (
    <section aria-labelledby="my-bookings-title">
      <div className="flex flex-wrap items-baseline justify-between gap-3 border-t border-border pt-9">
        <h2 id="my-bookings-title" className="text-lg font-semibold tracking-[-0.01em] text-ink">
          {vi ? 'Lịch tư vấn của bạn' : 'Your sessions'}
        </h2>
        {query.isSuccess && total > 0 && (
          <p role="status" className="text-[13px] text-slate-600">
            {vi ? `${total} buổi` : `${total} session${total > 1 ? 's' : ''}`}
            {reviewsDue.length > 0 && (
              <span>
                {' · '}
                {vi ? `${reviewsDue.length} chờ đánh giá` : `${reviewsDue.length} awaiting review`}
              </span>
            )}
          </p>
        )}
      </div>
      {query.isPending && (
        <p className="py-6 text-sm text-slate-500">{vi ? 'Đang tải lịch tư vấn…' : 'Loading your sessions…'}</p>
      )}
      {query.error && (
        <p role="alert" className="py-6 text-sm text-danger">
          {query.error.message}
        </p>
      )}
      {query.data?.length === 0 && (
        <p className="py-6 text-sm text-slate-500">
          {vi
            ? 'Bạn chưa có lịch tư vấn. Gửi yêu cầu ở phần Đặt lịch phía trên để bắt đầu.'
            : 'No sessions yet. Send a request in the booking form above to get started.'}
        </p>
      )}
      <div className="mt-2 divide-y divide-border">
        {query.data?.map((booking) => (
          <BookingRow key={booking.id} booking={booking} vi={vi} />
        ))}
      </div>
    </section>
  );
}

function BookingRow({
  booking,
  vi,
}: {
  booking: ConsultationBooking;
  vi: boolean;
}) {
  const client = useQueryClient();
  const now = useBookingClock();
  const [stars, setStars] = useState(0);
  const [comment, setComment] = useState('');
  const status: Record<BookingStatus, string> = vi
    ? {
        PENDING: 'Chờ tư vấn viên tiếp nhận',
        ACCEPTED: 'Đã xác nhận',
        DECLINED: 'Tư vấn viên từ chối',
        CANCELLED: 'Đã hủy',
        COMPLETED: 'Đã hoàn tất',
      }
    : {
        PENDING: 'Awaiting consultant',
        ACCEPTED: 'Confirmed',
        DECLINED: 'Declined',
        CANCELLED: 'Cancelled',
        COMPLETED: 'Completed',
      };
  const refresh = () => {
    void client.invalidateQueries({ queryKey: ['consultation-bookings'] });
    void client.invalidateQueries({ queryKey: ['consultation-orders'] });
    void client.invalidateQueries({ queryKey: ['consultant-availability'] });
    void client.invalidateQueries({ queryKey: ['matching-consultants'] });
    void client.invalidateQueries({ queryKey: ['my-consultations'] });
    void client.invalidateQueries({ queryKey: ['my-consultation', booking.thread_id] });
  };
  const cancel = useMutation({
    mutationFn: () => bookingAction(booking.id, 'cancel'),
    onSuccess: refresh,
  });
  const review = useMutation({
    mutationFn: () => rateBooking(booking.id, stars, comment.trim()),
    onSuccess: refresh,
  });
  const locale = vi ? 'vi-VN' : 'en-GB';
  const starts = new Date(booking.starts_at);
  const ends = new Date(booking.ends_at);
  const canCancel =
    ['PENDING', 'ACCEPTED'].includes(booking.status) && starts.getTime() > now;
  const canRate = booking.status === 'COMPLETED' && ends.getTime() <= now && !booking.rating;
  const hhmm = (d: Date) => d.toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
  const weekday = starts.toLocaleDateString(locale, { weekday: 'long' });
  const cvLabel = booking.resume_title
    || (booking.resume_id ? (vi ? 'CV đã chia sẻ' : 'Shared CV') : (vi ? 'Lịch cũ chưa đính kèm CV' : 'No CV attached'));
  const jobLabel = booking.job_title
    ? [booking.job_title, booking.company_name].filter(Boolean).join(' · ')
    : booking.job_id ? (vi ? 'Công việc đã chia sẻ' : 'Shared job') : (vi ? 'Không kèm công việc' : 'No job attached');

  const [panel, setPanel] = useState<'' | 'description' | 'advice'>('');
  const hasDescription = !!booking.description && booking.description.trim() !== booking.subject;
  const hasAdvice = ['ACCEPTED', 'COMPLETED'].includes(booking.status);
  const toggle = (next: 'description' | 'advice') => setPanel((current) => (current === next ? '' : next));
  const linkClass = (active: boolean) =>
    `text-[13px] font-medium transition-colors ${active ? 'text-ink underline underline-offset-4' : 'text-brand hover:text-brand-800'}`;
  const extraLinks = (
    <>
      {hasDescription && (
        <button type="button" aria-expanded={panel === 'description'} onClick={() => toggle('description')} className={linkClass(panel === 'description')}>
          {vi ? 'Mô tả vấn đề' : 'Description'}
        </button>
      )}
      {hasAdvice && (
        <button type="button" aria-expanded={panel === 'advice'} onClick={() => toggle('advice')} className={linkClass(panel === 'advice')}>
          {vi ? 'Báo cáo tư vấn nghề nghiệp' : 'Career consultation report'}
        </button>
      )}
    </>
  );

  return (
    <article
      id={`booking-${booking.id}`}
      className="grid scroll-mt-6 gap-x-10 gap-y-3 py-7 md:grid-cols-[11rem_minmax(0,1fr)]"
    >
      <div>
        <time dateTime={booking.starts_at} className="block text-sm font-semibold text-ink">
          <span className="capitalize">{weekday}</span>, {starts.toLocaleDateString(locale, { day: '2-digit', month: '2-digit', year: 'numeric' })}
        </time>
        <p className="mt-0.5 text-[13px] tabular-nums text-slate-600">
          {hhmm(starts)} – {hhmm(ends)}
        </p>
      </div>

      <div className="min-w-0">
        <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
          <h3 className="text-base font-semibold text-ink">{booking.subject}</h3>
          <p className={`text-[13px] font-medium ${statusTone[booking.status]}`}>{status[booking.status]}</p>
        </div>
        <p className="mt-1.5 text-[13px] text-slate-600">
          {booking.target_role} · {booking.consultant_name} · {booking.duration_minutes} {vi ? 'phút' : 'min'}
        </p>
        <p className="mt-1 text-[13px] leading-6 text-slate-600">
          CV <span className="text-ink">{cvLabel}</span>
          <span aria-hidden="true"> · </span>
          {vi ? 'Công việc' : 'Job'} <span className="text-ink">{jobLabel}</span>
        </p>
        <div className="mt-1">
          <BookingMeetingAccess booking={booking} compact extraLinks={extraLinks} />
        </div>
        {booking.credit_refunded && (
          <p className="mt-1 text-[13px] text-brand">
            {vi ? 'Đã hoàn 1 lượt tư vấn cho bạn.' : 'One credit has been returned to your pack.'}
          </p>
        )}
        {booking.status === 'ACCEPTED' && ends.getTime() <= now && (
          <p className="mt-1 text-xs leading-5 text-slate-500">
            {vi
              ? 'Buổi tư vấn đã hết giờ. Hệ thống đang cập nhật trạng thái để bạn đánh giá.'
              : 'Your session has ended. The system is updating its status so you can review it.'}
          </p>
        )}
        {canCancel && (
          <button
            disabled={cancel.isPending}
            onClick={() => cancel.mutate()}
            className="mt-3 text-[13px] text-slate-600 underline underline-offset-4 hover:text-danger disabled:opacity-40"
          >
            {cancel.isPending ? (vi ? 'Đang hủy…' : 'Cancelling…') : vi ? 'Hủy và hoàn lượt' : 'Cancel and return credit'}
          </button>
        )}
        {cancel.error && (
          <p role="alert" className="mt-2 text-sm text-danger">
            {cancel.error.message}
          </p>
        )}

        {panel === 'description' && hasDescription && (
          <p className="mt-4 whitespace-pre-wrap border-l-2 border-slate-300 pl-4 text-[13px] leading-6 text-slate-700">{booking.description}</p>
        )}
        {panel === 'advice' && hasAdvice && (
          <div className="mt-4 border-l-2 border-slate-300 pl-4">
            <PublishedConsultationAdvice consultationId={booking.thread_id} candidateRole={booking.target_role} bare />
          </div>
        )}

        {booking.rating && (
          <div className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-1">
            <p className="text-sm font-semibold text-ink">{vi ? 'Bạn đã đánh giá' : 'Your rating'}</p>
            <span className="flex gap-1 text-brand" aria-label={`${booking.rating}/5`}>
              {[1, 2, 3, 4, 5].map((value) => (
                <Star key={value} size={16} strokeWidth={1.5} fill={value <= (booking.rating ?? 0) ? 'currentColor' : 'none'} />
              ))}
            </span>
            {booking.rating_comment && (
              <p className="w-full whitespace-pre-wrap text-[13px] leading-6 text-slate-600">{booking.rating_comment}</p>
            )}
          </div>
        )}

        {canRate && (
          <form
            id={`booking-rating-${booking.id}`}
            className="mt-6 scroll-mt-6"
            onSubmit={(event) => {
              event.preventDefault();
              if (stars && comment.trim()) review.mutate();
            }}
          >
            <fieldset className="flex flex-wrap items-center gap-x-4 gap-y-2">
              <legend className="float-left mr-4 text-sm font-semibold text-ink">
                {vi ? 'Buổi tư vấn thế nào?' : 'How was your session?'}
              </legend>
              <div className="flex gap-1.5">
                {[1, 2, 3, 4, 5].map((value) => (
                  <button
                    key={value}
                    type="button"
                    aria-label={`${value}/5`}
                    aria-pressed={stars === value}
                    onClick={() => setStars(value)}
                    className="rounded p-0.5 text-brand transition-transform hover:scale-110"
                  >
                    <Star size={18} strokeWidth={1.5} fill={value <= stars ? 'currentColor' : 'none'} />
                  </button>
                ))}
              </div>
            </fieldset>
            <div className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-end">
              <textarea
                rows={1}
                maxLength={2000}
                required
                value={comment}
                onChange={(event) => setComment(event.target.value)}
                aria-label={vi ? 'Nhận xét về buổi tư vấn' : 'Comments about your session'}
                placeholder={vi ? 'Điều hữu ích và điểm tư vấn viên có thể cải thiện…' : 'What helped and what your consultant could improve…'}
                className="min-h-[2.75rem] w-full flex-1 resize-y border-0 border-b border-slate-400 bg-transparent px-0.5 py-2.5 text-sm leading-6 outline-none transition-colors placeholder:text-slate-500 focus:border-brand"
              />
              <button
                type="submit"
                disabled={!stars || !comment.trim() || review.isPending}
                className="shrink-0 rounded-full border border-brand px-5 py-2.5 text-sm font-medium text-brand transition-colors hover:bg-brand hover:text-white disabled:cursor-not-allowed disabled:border-slate-300 disabled:text-slate-400 disabled:hover:bg-transparent"
              >
                {review.isPending ? (vi ? 'Đang gửi…' : 'Sending…') : vi ? 'Gửi đánh giá' : 'Send review'}
              </button>
            </div>
            {review.error && (
              <p role="alert" className="mt-2 text-sm text-danger">
                {review.error.message}
              </p>
            )}
          </form>
        )}
      </div>
    </article>
  );
}
