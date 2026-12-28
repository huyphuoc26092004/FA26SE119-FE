import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useEffect } from 'react';
import { bookingPollInterval } from '../../utils/bookingMeeting';
import { useParams } from 'react-router-dom';
import { useTranslation } from '../../i18n';
import { useAuthStore } from '../../stores/authStore';
import { getMyConsultations } from '../../services/candidateConsultationService';
import { listBookings } from '../../services/bookingService';
import { listConsultationOrders } from '../../services/consultationCatalogService';
import ConsultationOrders from '../../components/consultation/ConsultationOrders';
import PaymentReturnNotice from '../../components/consultation/PaymentReturnNotice';
import CandidateBookingForm from './consultation/CandidateBookingForm';
import CandidateBookings from './consultation/CandidateBookings';
import CandidateBookingConversation from './consultation/CandidateBookingConversation';

export default function ConsultationsPage() {
  const { isVietnamese: vi } = useTranslation();
  const { consultationId } = useParams();
  const candidateId = useAuthStore((s) => s.user?.id) ?? '';
  const [selectedThread, setSelectedThread] = useState('');
  const bookings = useQuery({
    queryKey: ['consultation-bookings', candidateId],
    queryFn: listBookings,
    refetchInterval: (query) => bookingPollInterval(query.state.data),
  });
  const history = useQuery({
    queryKey: ['my-consultations', candidateId],
    queryFn: () => getMyConsultations(candidateId),
    enabled: !!candidateId,
    refetchInterval: 30_000,
  });
  const orders = useQuery({ queryKey: ['consultation-orders'], queryFn: listConsultationOrders });
  const creditsLeft = (orders.data ?? [])
    .filter((order) => order.is_session_pack && order.status === 'PAID')
    .reduce((sum, order) => sum + (order.sessions_remaining ?? 0), 0);
  const historicalThreads = (history.data ?? []).filter(
    (thread) => thread.requestType !== 'SESSION_BOOKING'
      && !(bookings.data ?? []).some((booking) => booking.thread_id === thread.id),
  );
  const threadId = selectedThread || consultationId || '';
  const selectedBooking = bookings.data?.find((booking) => booking.thread_id === threadId || booking.id === threadId);
  const historicalThread = historicalThreads.find((thread) => thread.id === threadId);
  useEffect(() => {
    if (!selectedBooking) return;
    const id = selectedBooking.status === 'COMPLETED' && !selectedBooking.rating
      ? `booking-rating-${selectedBooking.id}` : `booking-${selectedBooking.id}`;
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, [selectedBooking?.id, selectedBooking?.status, selectedBooking?.rating]);
  const openMessages = (id: string) => {
    setSelectedThread(id);
    requestAnimationFrame(() => {
      document
        .getElementById('booking-conversation')
        ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  };
  const steps = vi
    ? ['Mua lượt tư vấn', 'Chọn tư vấn viên và giờ', 'Tư vấn viên tiếp nhận', 'Tư vấn và đánh giá']
    : ['Buy session credits', 'Choose a consultant and time', 'Consultant accepts', 'Attend and review'];

  return (
    <div className="w-full space-y-12 pb-16 pt-2">
      <PaymentReturnNotice />
      <header>
        <nav className="flex flex-wrap items-baseline gap-1.5 text-[13px] text-slate-600">
          <span>{vi ? 'Phát triển' : 'Growth'}</span>
          <span>/</span>
          <span className="text-ink">{vi ? 'Tư vấn nghề nghiệp' : 'Career consultation'}</span>
        </nav>
        <div className="mt-5 flex flex-wrap items-end justify-between gap-x-10 gap-y-4">
          <h1 className="text-[clamp(2.25rem,4vw,3.25rem)] font-semibold leading-[1.08] tracking-[-0.035em] text-ink">
            {vi ? 'Đúng chuyên môn.' : 'The right consultant.'}
            <span className="block text-slate-500">{vi ? 'Đúng khung giờ.' : 'A time that works.'}</span>
          </h1>
          <p className="flex items-baseline gap-2 pb-1.5" role="status">
            <span className="text-[1.75rem] font-semibold leading-none tabular-nums text-brand">
              {orders.isPending ? '–' : creditsLeft}
            </span>
            <span className="text-sm text-slate-600">{vi ? 'lượt còn lại' : 'credits left'}</span>
            <a href="#buy-credits" className="ml-3 text-sm font-medium text-brand hover:text-brand-800">
              {vi ? 'Mua thêm' : 'Buy more'}
            </a>
          </p>
        </div>
        <p className="mt-4 max-w-[52rem] text-[15px] leading-7 text-slate-600">
          {vi
            ? 'Chọn tư vấn viên và lịch tư vấn 30–60 phút. Sau khi tư vấn viên tiếp nhận, hệ thống tạo Google Meet và gửi lời mời Google Calendar cho hai bên.'
            : 'Choose a consultant and a 30–60 minute slot. Once the consultant accepts, the system creates Google Meet and sends Google Calendar invitations to both participants.'}
        </p>
        <ol className="mt-7 grid grid-cols-2 gap-x-4 gap-y-4 sm:grid-cols-4">
          {steps.map((step, index) => (
            <li key={step} className="border-t-2 border-brand pt-3 text-[13px] text-ink">
              <span className="tabular-nums">0{index + 1}</span> {step}
            </li>
          ))}
        </ol>
      </header>

      <CandidateBookingForm bookings={bookings.data ?? []} />

      <CandidateBookings query={bookings} />

      {historicalThreads.length > 0 && (
        <details className="border-y border-border py-4">
          <summary className="cursor-pointer text-[15px] font-medium text-ink">
            {vi ? 'Lịch sử trao đổi trước đây' : 'Previous conversations'}
            <span className="font-normal text-slate-500"> · {historicalThreads.length}</span>
          </summary>
          <ul className="mt-3 divide-y divide-border">
            {historicalThreads.map((thread) => (
              <li key={thread.id} className="flex items-center justify-between gap-4 py-3 text-sm">
                <span>
                  {thread.topicLabel} · {thread.consultantName || (vi ? 'Tư vấn viên' : 'Consultant')}
                </span>
                <button
                  className="text-brand underline underline-offset-4"
                  onClick={() => openMessages(thread.id)}
                >
                  {vi ? 'Xem trao đổi' : 'View messages'}
                </button>
              </li>
            ))}
          </ul>
        </details>
      )}
      {historicalThread && !selectedBooking && bookings.isSuccess && (
        <CandidateBookingConversation
          key={threadId}
          threadId={threadId}
        />
      )}

      <ConsultationOrders />
    </div>
  );
}
