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

const statusTone: Record<BookingStatus, { dot: string; text: string }> = {
  PENDING: { dot: 'bg-amber-500', text: 'text-amber-700' },
  ACCEPTED: { dot: 'bg-brand', text: 'text-brand' },
  COMPLETED: { dot: 'bg-brand', text: 'text-brand' },
  DECLINED: { dot: 'bg-danger', text: 'text-danger' },
  CANCELLED: { dot: 'bg-slate-400', text: 'text-slate-500' },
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
      <div className="flex flex-wrap items-baseline justify-between gap-3 border-b border-slate-400 pb-3">
        <h2 id="my-bookings-title" className="text-[clamp(1.375rem,2vw,1.625rem)] font-normal tracking-[-0.02em] text-ink">
          {vi ? 'Lịch tư vấn của bạn' : 'Your sessions'}
        </h2>
        {query.isSuccess && total > 0 && (
          <p role="status" className="text-[13px] text-slate-500">
            {vi ? `${total} buổi` : `${total} session${total > 1 ? 's' : ''}`}
            {reviewsDue.length > 0 && (
              <span className="text-amber-700">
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
        <p className="border-b border-border py-6 text-sm text-slate-500">
          {vi
            ? 'Bạn chưa có lịch tư vấn. Gửi yêu cầu ở phần Đặt lịch phía trên để bắt đầu.'
            : 'No sessions yet. Send a request in the booking form above to get started.'}
        </p>
      )}
      <div className="divide-y divide-border border-b border-border">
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
  const tone = statusTone[booking.status];
  const cvLabel = booking.resume_title
    || (booking.resume_id ? (vi ? 'CV đã chia sẻ' : 'Shared CV') : (vi ? 'Lịch cũ chưa đính kèm CV' : 'No CV attached'));
  const jobLabel = booking.job_title
    ? [booking.job_title, booking.company_name].filter(Boolean).join(' · ')
    : booking.job_id ? (vi ? 'Công việc đã chia sẻ' : 'Shared job') : (vi ? 'Không kèm công việc' : 'No job attached');

  return (
    <article
      id={`booking-${booking.id}`}
      className="grid scroll-mt-6 gap-x-10 gap-y-5 py-8 md:grid-cols-[9.5rem_minmax(0,1fr)] xl:grid-cols-[10rem_minmax(0,1fr)_14rem]"
    >
      <div>
        <p className="text-[13px] capitalize text-slate-500">{weekday}</p>
        <time dateTime={booking.starts_at} className="mt-0.5 block text-[clamp(1.5rem,2vw,1.75rem)] font-light leading-tight tracking-[-0.02em] text-ink tabular-nums">
          {starts.toLocaleDateString(locale, { day: '2-digit', month: '2-digit', year: 'numeric' })}
        </time>
        <p className="mt-1 text-[13px] tabular-nums text-slate-600">
          {hhmm(starts)} – {hhmm(ends)}
        </p>
      </div>

      <div className="min-w-0">
        <h3 className="text-lg font-medium text-ink">{booking.subject}</h3>
        <p className="mt-1 text-[13px] text-slate-500">
          {booking.target_role} · {booking.consultant_name} · {booking.duration_minutes} {vi ? 'phút' : 'min'}
        </p>
        <dl className="mt-3 flex flex-wrap gap-x-3 gap-y-1 text-[13px] text-slate-600">
          <div className="flex gap-1">
            <dt className="text-slate-500">CV</dt>
            <dd className="text-ink">{cvLabel}</dd>
          </div>
          <span aria-hidden="true" className="text-slate-300">|</span>
          <div className="flex gap-1">
            <dt className="text-slate-500">{vi ? 'Công việc' : 'Job'}</dt>
            <dd className="text-ink">{jobLabel}</dd>
          </div>
        </dl>
        {booking.description && booking.description.trim() !== booking.subject && (
          <details className="mt-2 text-[13px] text-slate-600">
            <summary className="cursor-pointer text-slate-500 hover:text-ink">{vi ? 'Mô tả vấn đề' : 'Description'}</summary>
            <p className="mt-2 whitespace-pre-wrap leading-6">{booking.description}</p>
          </details>
        )}

        {booking.rating && (
          <div className="mt-5 border-t border-dashed border-slate-300 pt-4">
            <p className="flex items-center gap-3 text-sm text-ink">
              {vi ? 'Bạn đã đánh giá' : 'Your rating'}
              <span className="flex gap-0.5 text-amber-500" aria-label={`${booking.rating}/5`}>
                {[1, 2, 3, 4, 5].map((value) => (
                  <Star key={value} size={15} fill={value <= (booking.rating ?? 0) ? 'currentColor' : 'none'} className={value <= (booking.rating ?? 0) ? '' : 'text-slate-300'} />
                ))}
              </span>
            </p>
            {booking.rating_comment && (
              <p className="mt-2 whitespace-pre-wrap text-[13px] leading-6 text-slate-600">
                {booking.rating_comment}
              </p>
            )}
          </div>
        )}

        {canRate && (
          <form
            id={`booking-rating-${booking.id}`}
            className="mt-5 scroll-mt-6 border-t border-dashed border-slate-300 pt-4"
            onSubmit={(event) => {
              event.preventDefault();
              if (stars && comment.trim()) review.mutate();
            }}
          >
            <fieldset className="flex flex-wrap items-center gap-x-4 gap-y-2">
              <legend className="float-left mr-4 text-sm font-medium text-ink">
                {vi ? 'Buổi tư vấn thế nào?' : 'How was your session?'}
              </legend>
              <div className="flex gap-1">
                {[1, 2, 3, 4, 5].map((value) => (
                  <button
                    key={value}
                    type="button"
                    aria-label={`${value}/5`}
                    aria-pressed={stars === value}
                    onClick={() => setStars(value)}
                    className={`rounded p-1 transition-colors ${value <= stars ? 'text-amber-500' : 'text-slate-400 hover:text-amber-500'}`}
                  >
                    <Star size={20} strokeWidth={1.5} fill={value <= stars ? 'currentColor' : 'none'} />
                  </button>
                ))}
              </div>
            </fieldset>
            <div className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-start">
              <textarea
                rows={2}
                maxLength={2000}
                required
                value={comment}
                onChange={(event) => setComment(event.target.value)}
                aria-label={vi ? 'Nhận xét về buổi tư vấn' : 'Comments about your session'}
                placeholder={
                  vi
                    ? 'Điều hữu ích và điểm tư vấn viên có thể cải thiện…'
                    : 'What helped and what your consultant could improve…'
                }
                className="min-h-[3.5rem] w-full flex-1 rounded-lg border border-slate-300 bg-white px-3.5 py-3 text-sm leading-6 outline-none transition-colors placeholder:text-slate-400 focus:border-brand"
              />
              <button
                type="submit"
                disabled={!stars || !comment.trim() || review.isPending}
                className="shrink-0 rounded-full bg-brand px-5 py-3 text-sm font-medium text-white transition-colors hover:bg-brand-800 disabled:cursor-not-allowed disabled:opacity-40"
              >
                {review.isPending
                  ? vi
                    ? 'Đang gửi…'
                    : 'Sending…'
                  : vi
                    ? 'Gửi đánh giá'
                    : 'Send review'}
              </button>
            </div>
            {review.error && (
              <p role="alert" className="mt-2 text-sm text-danger">
                {review.error.message}
              </p>
            )}
          </form>
        )}

        {['ACCEPTED', 'COMPLETED'].includes(booking.status) && (
          <PublishedConsultationAdvice consultationId={booking.thread_id} candidateRole={booking.target_role} />
        )}
      </div>

      <div className="space-y-3 md:col-start-2 xl:col-start-auto">
        <p className={`flex items-center gap-2 text-[13px] font-medium ${tone.text}`}>
          <span className={`h-1.5 w-1.5 rounded-full ${tone.dot}`} aria-hidden="true" />
          {status[booking.status]}
        </p>
        <BookingMeetingAccess booking={booking} compact />
        {canRate && (
          <a href={`#booking-rating-${booking.id}`} className="block text-[13px] font-medium text-brand underline underline-offset-4">
            {vi ? 'Đánh giá buổi tư vấn' : 'Review this session'}
          </a>
        )}
        {booking.credit_refunded && (
          <p className="text-[13px] text-brand">
            {vi ? 'Đã hoàn 1 lượt tư vấn cho bạn.' : 'One credit has been returned to your pack.'}
          </p>
        )}
        {booking.status === 'ACCEPTED' && ends.getTime() <= now && (
          <p className="text-xs leading-5 text-slate-500">
            {vi
              ? 'Buổi tư vấn đã hết giờ. Hệ thống đang cập nhật trạng thái để bạn đánh giá.'
              : 'Your session has ended. The system is updating its status so you can review it.'}
          </p>
        )}
        {canCancel && (
          <button
            disabled={cancel.isPending}
            onClick={() => cancel.mutate()}
            className="text-[13px] text-slate-500 underline underline-offset-4 hover:text-danger disabled:opacity-40"
          >
            {cancel.isPending
              ? vi
                ? 'Đang hủy…'
                : 'Cancelling…'
              : vi
                ? 'Hủy và hoàn lượt'
                : 'Cancel and return credit'}
          </button>
        )}
        {cancel.error && (
          <p role="alert" className="text-sm text-danger">
            {cancel.error.message}
          </p>
        )}
      </div>
    </article>
  );
}
