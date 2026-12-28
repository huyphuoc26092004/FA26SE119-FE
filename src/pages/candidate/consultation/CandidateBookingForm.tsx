import { getConsultantSlots } from '../../../services/workShiftService';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQueries, useQuery, useQueryClient } from '@tanstack/react-query';
import { Star } from 'lucide-react';
import { useTranslation } from '../../../i18n';
import { useBookingClock } from '../../../components/consultation/useBookingClock';
import { CONSULTATION_TARGET_ROLES } from '../../../constants/consultationRoles';
import {
  createBooking,
  listConsultants,
  type ConsultationBooking,
  type ConsultantSummary,
} from '../../../services/bookingService';
import { listConsultationOrders } from '../../../services/consultationCatalogService';
import { getJobs, getResumes } from '../../../services/candidateService';
import { getJobActivity, JOB_ACTIVITY_QUERY_KEY } from '../../../services/jobActivityService';
import { JobPicker, jobPickerCopy } from '../cv-job-fit/JobPicker';
import { selectableJobs } from '../cv-job-fit/jobSelection';

/** Tư vấn viên làm full-time theo ca; mỗi khung giờ có tối đa 3 tư vấn viên nhận lịch. */
export const CONSULTANTS_PER_SLOT = 3;

const lineField =
  'h-11 w-full border-0 border-b border-slate-400 bg-transparent px-0.5 text-[15px] text-ink outline-none transition-colors hover:border-slate-600 focus:border-brand disabled:cursor-not-allowed disabled:text-slate-500';
const fieldLabel = 'mb-1 block text-[13px] text-slate-600';
const sectionTitle = 'text-lg font-semibold tracking-[-0.01em] text-ink';
const submitClass =
  'shrink-0 rounded-full bg-brand px-6 py-3 text-sm font-semibold text-white transition-colors hover:bg-brand-800 disabled:cursor-not-allowed disabled:opacity-40';

function dateValue(value: Date) {
  return `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, '0')}-${String(value.getDate()).padStart(2, '0')}`;
}

/** Tiêu đề buổi tư vấn được tạo từ vị trí và mô tả (form chỉ còn một ô Mô tả vấn đề). */
export function bookingSubject(role: string, description: string) {
  const text = description.trim().replace(/\s+/g, ' ');
  const summary = text.length > 120 ? `${text.slice(0, 117).trim()}…` : text;
  return (role.trim() ? `${role.trim()} · ${summary}` : summary).slice(0, 255);
}

interface OpenSlot {
  startsAt: string;
  endsAt: string;
  consultantIds: string[];
}

export default function CandidateBookingForm({ bookings }: { bookings: ConsultationBooking[] }) {
  const { isVietnamese: vi } = useTranslation();
  const client = useQueryClient();
  const now = useBookingClock();
  const [day, setDay] = useState(() => dateValue(new Date(Date.now() + 86_400_000)));
  const [time, setTime] = useState('');
  const [targetRole, setTargetRole] = useState('');
  const [consultantId, setConsultantId] = useState('');
  const [description, setDescription] = useState('');
  const [resumeId, setResumeId] = useState('');
  const [jobId, setJobId] = useState('');
  const [success, setSuccess] = useState(false);
  const locale = vi ? 'vi-VN' : 'en-GB';

  const orders = useQuery({ queryKey: ['consultation-orders'], queryFn: listConsultationOrders });
  const resumes = useQuery({ queryKey: ['resumes'], queryFn: getResumes });
  const jobs = useQuery({ queryKey: ['consultation-job-catalog'], queryFn: () => getJobs(), staleTime: 60_000 });
  const activity = useQuery({ queryKey: JOB_ACTIVITY_QUERY_KEY, queryFn: getJobActivity, staleTime: 60_000 });
  const readyResumes = (resumes.data ?? []).filter((resume) => resume.status === 'Ready');
  const selectedResume = readyResumes.find((resume) => resume.id === resumeId);
  const availableJobs = selectableJobs(jobs.data ?? [], activity.data);
  const selectedJob = availableJobs.find((job) => job.id === jobId);

  // Tự động trừ lượt: dùng gói đã thanh toán, còn lượt, mua sớm nhất. Người dùng không cần chọn gói.
  const credits = (orders.data ?? [])
    .filter((order) => order.is_session_pack && order.status === 'PAID' && (order.sessions_remaining ?? 0) > 0)
    .sort((a, b) => String(a.created_at ?? '').localeCompare(String(b.created_at ?? '')));
  const creditOrder = credits[0];
  const creditsLeft = credits.reduce((sum, order) => sum + (order.sessions_remaining ?? 0), 0);

  // 01 Khung giờ: gộp slot của mọi tư vấn viên trong ngày.
  const dayStart = new Date(`${day}T00:00:00`);
  const dayEnd = new Date(dayStart);
  dayEnd.setDate(dayEnd.getDate() + 1);
  const validDay = /^\d{4}-\d{2}-\d{2}$/.test(day) && dateValue(dayStart) === day;
  const everyone = useQuery({ queryKey: ['matching-consultants', ''], queryFn: () => listConsultants(''), staleTime: 60_000 });
  const allConsultants: ConsultantSummary[] = everyone.data ?? [];
  const slotQueries = useQueries({
    queries: allConsultants.map((consultant) => ({
      queryKey: ['consultant-availability', consultant.id, day],
      queryFn: () => getConsultantSlots(consultant.id, dayStart.toISOString(), dayEnd.toISOString()),
      enabled: validDay,
      refetchInterval: 30_000,
    })),
  });
  const candidateBusy = (start: string, end: string) =>
    bookings.some(
      (b) => ['PENDING', 'ACCEPTED'].includes(b.status) && Date.parse(b.starts_at) < Date.parse(end) && Date.parse(b.ends_at) > Date.parse(start),
    );
  const slotMap = new Map<string, OpenSlot>();
  slotQueries.forEach((query, index) => {
    const consultant = allConsultants[index];
    for (const slot of query.data ?? []) {
      if (!consultant || Date.parse(slot.starts_at) <= now || candidateBusy(slot.starts_at, slot.ends_at)) continue;
      const key = new Date(slot.starts_at).toISOString();
      const entry = slotMap.get(key) ?? { startsAt: slot.starts_at, endsAt: slot.ends_at, consultantIds: [] };
      if (!entry.consultantIds.includes(consultant.id)) entry.consultantIds.push(consultant.id);
      slotMap.set(key, entry);
    }
  });
  const openSlots = [...slotMap.values()].sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt));
  const selectedSlot = openSlots.find((slot) => slot.startsAt === time);
  const slotsLoading = everyone.isPending || slotQueries.some((q) => q.isPending && q.fetchStatus !== 'idle');
  const slotsError = everyone.error ?? slotQueries.find((q) => q.error)?.error ?? null;

  // 02 Vị trí / vấn đề → 03 danh sách tư vấn viên trống đúng khung giờ, phù hợp chuyên môn.
  const roleConsultants = useQuery({
    queryKey: ['matching-consultants', targetRole.trim()],
    queryFn: () => listConsultants(targetRole.trim()),
    enabled: targetRole.trim().length >= 2,
    staleTime: 30_000,
  });
  const freeConsultants = (roleConsultants.data ?? [])
    .filter((consultant) => selectedSlot?.consultantIds.includes(consultant.id))
    .slice(0, CONSULTANTS_PER_SLOT);
  const chosenConsultant = freeConsultants.find((consultant) => consultant.id === consultantId);

  const timeLabel = (start: string, end: string) => {
    const options = { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' } as const;
    const endDate = new Date(end);
    const endLabel = dateValue(endDate) !== day ? '24:00' : endDate.toLocaleTimeString(locale, options);
    return `${new Date(start).toLocaleTimeString(locale, options)} – ${endLabel}`;
  };

  const create = useMutation({
    mutationFn: async () => {
      if (!creditOrder || !chosenConsultant || !selectedResume || (jobId && !selectedJob))
        throw new Error(
          vi
            ? 'Chọn khung giờ, tư vấn viên và CV sẵn sàng; bạn cần còn lượt tư vấn. Kiểm tra lại công việc nếu đã chọn.'
            : 'Choose a time, a consultant and a ready CV; you need a session credit. Check the job if selected.',
        );
      if (!selectedSlot || Date.parse(selectedSlot.startsAt) <= Date.now())
        throw new Error(vi ? 'Chọn một khung giờ còn trống trong tương lai.' : 'Choose an available future time slot.');
      return createBooking({
        consultantId: chosenConsultant.id,
        resumeId: selectedResume.id,
        ...(selectedJob ? { jobId: selectedJob.id } : {}),
        targetRole: targetRole.trim(),
        subject: bookingSubject(targetRole, description),
        description: description.trim(),
        startsAt: selectedSlot.startsAt,
        durationMinutes: 60,
        creditOrderId: creditOrder.id,
      });
    },
    onSuccess: () => {
      setSuccess(true);
      setDescription('');
      setTime('');
      setConsultantId('');
      void client.invalidateQueries({ queryKey: ['consultation-bookings'] });
      void client.invalidateQueries({ queryKey: ['consultation-orders'] });
      void client.invalidateQueries({ queryKey: ['consultant-availability'] });
      void client.invalidateQueries({ queryKey: ['my-consultations'] });
    },
    onError: () => {
      void client.invalidateQueries({ queryKey: ['consultant-availability'] });
      void client.invalidateQueries({ queryKey: ['consultation-orders'] });
      void client.invalidateQueries({ queryKey: ['resumes'] });
      void client.invalidateQueries({ queryKey: ['consultation-job-catalog'] });
      void client.invalidateQueries({ queryKey: JOB_ACTIVITY_QUERY_KEY });
    },
  });
  const ready =
    !!selectedSlot &&
    !!chosenConsultant &&
    !!creditOrder &&
    !!selectedResume &&
    !resumes.isError &&
    (!jobId || !!selectedJob) &&
    description.trim().length > 0;

  const stripStart = new Date(now + 86_400_000);
  const stripDays = Array.from({ length: 7 }, (_, index) => {
    const date = new Date(stripStart.getFullYear(), stripStart.getMonth(), stripStart.getDate() + index);
    return {
      value: dateValue(date),
      weekday: vi ? (date.getDay() === 0 ? 'CN' : `T${date.getDay() + 1}`) : date.toLocaleDateString('en-GB', { weekday: 'short' }),
      label: `${String(date.getDate()).padStart(2, '0')}/${String(date.getMonth() + 1).padStart(2, '0')}`,
    };
  });
  const pickDay = (value: string) => {
    setDay(value);
    setTime('');
    setConsultantId('');
    setSuccess(false);
  };
  const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const consultantPlaceholder = !selectedSlot
    ? vi ? 'Chọn khung giờ trước' : 'Pick a time slot first'
    : targetRole.trim().length < 2
      ? vi ? 'Chọn vị trí trước' : 'Choose a role first'
      : roleConsultants.isPending
        ? vi ? 'Đang tìm tư vấn viên…' : 'Finding consultants…'
        : !freeConsultants.length
          ? vi ? 'Không có tư vấn viên trống' : 'No consultant available'
          : vi ? 'Chọn tư vấn viên' : 'Choose a consultant';
  const summary = selectedSlot
    ? [dayStart.toLocaleDateString(locale, { day: '2-digit', month: '2-digit', year: 'numeric' }), timeLabel(selectedSlot.startsAt, selectedSlot.endsAt), targetRole]
        .filter(Boolean)
        .join(' · ')
    : vi ? 'Chưa chọn khung giờ' : 'No time slot selected';

  return (
    <section className="min-w-0" aria-label={vi ? 'Đặt lịch với tư vấn viên' : 'Request a session'}>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          if (ready) {
            setSuccess(false);
            create.mutate();
          }
        }}
        className="[&>*+*]:mt-10 [&>*+*]:border-t [&>*+*]:border-border [&>*+*]:pt-9"
      >
        <section aria-labelledby="booking-time-title">
          <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
            <h2 id="booking-time-title" className={sectionTitle}>
              {vi ? 'Chọn ngày và khung giờ' : 'Pick a date and time'}
            </h2>
            <label className="flex items-center gap-3 text-[13px] text-slate-600">
              {vi ? 'Ngày khác' : 'Other date'}
              <input
                type="date"
                min={dateValue(new Date(now))}
                max={dateValue(new Date(now + 90 * 86_400_000))}
                value={day}
                required
                onChange={(event) => pickDay(event.target.value)}
                className="h-9 w-[10.5rem] border-0 border-b border-slate-400 bg-transparent px-1 text-[15px] text-ink outline-none focus:border-brand"
              />
            </label>
          </div>
          <div role="tablist" aria-label={vi ? 'Ngày tư vấn' : 'Consultation day'} className="mt-6 grid grid-cols-7 gap-x-2 sm:gap-x-3">
            {stripDays.map((item) => {
              const active = item.value === day;
              return (
                <button
                  key={item.value}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => pickDay(item.value)}
                  className={`border-t-2 pt-2.5 text-left text-[13px] leading-5 transition-colors ${active ? 'border-brand text-brand' : 'border-slate-300 text-slate-600 hover:border-slate-500 hover:text-ink'}`}
                >
                  <span className="block">{item.weekday}</span>
                  <span className={`block font-semibold tabular-nums ${active ? 'text-brand' : 'text-ink'}`}>{item.label}</span>
                </button>
              );
            })}
          </div>
          <p className="mt-7 text-xs text-slate-500">
            {vi ? `Khung giờ 60 phút · Múi giờ ${timeZone}` : `60-minute slots · Time zone ${timeZone}`}
          </p>
          <div className="mt-2.5">
            {!validDay ? (
              <p className="text-sm text-danger">{vi ? 'Chọn ngày tư vấn hợp lệ.' : 'Choose a valid consultation date.'}</p>
            ) : slotsError ? (
              <p role="alert" className="text-sm text-danger">{slotsError.message}</p>
            ) : slotsLoading ? (
              <p role="status" className="py-3 text-sm text-slate-500">{vi ? 'Đang kiểm tra lịch trống…' : 'Checking available times…'}</p>
            ) : !openSlots.length ? (
              <p className="py-3 text-sm text-slate-600">{vi ? 'Ngày này không còn khung giờ trống. Vui lòng chọn ngày khác.' : 'No time slots are available on this date. Choose another date.'}</p>
            ) : (
              <div role="radiogroup" aria-label={vi ? 'Khung giờ tư vấn' : 'Consultation time slot'} className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 2xl:grid-cols-6">
                {openSlots.map((slot) => {
                  const seats = Math.min(slot.consultantIds.length, CONSULTANTS_PER_SLOT);
                  const active = slot.startsAt === time;
                  return (
                    <button
                      key={slot.startsAt}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      onClick={() => {
                        setTime(slot.startsAt);
                        setConsultantId('');
                        setSuccess(false);
                      }}
                      className={`flex items-center justify-between gap-2 rounded-full border px-4 py-2.5 text-left transition-colors ${active ? 'border-brand bg-brand text-white' : 'border-slate-300 text-ink hover:border-ink'}`}
                    >
                      <span className="text-sm font-semibold tabular-nums">{timeLabel(slot.startsAt, slot.endsAt)}</span>
                      <span className={`shrink-0 text-xs ${active ? 'text-white/85' : 'text-slate-600'}`}>
                        {seats}/{CONSULTANTS_PER_SLOT} {vi ? 'trống' : 'free'}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </section>

        <section aria-labelledby="booking-consultant-title">
          <h2 id="booking-consultant-title" className={sectionTitle}>
            {vi ? 'Vị trí và tư vấn viên' : 'Role and consultant'}
          </h2>
          <div className="mt-6 grid gap-x-8 gap-y-6 md:grid-cols-2">
            <label className="block min-w-0">
              <span className={fieldLabel}>{vi ? 'Vị trí cần tư vấn' : 'Role to discuss'}</span>
              <select
                value={targetRole}
                required
                onChange={(event) => {
                  setTargetRole(event.target.value);
                  setConsultantId('');
                  setSuccess(false);
                }}
                className={lineField}
              >
                <option value="">{vi ? 'Chọn vị trí ứng tuyển' : 'Choose a target role'}</option>
                {CONSULTATION_TARGET_ROLES.map((role) => (
                  <option key={role} value={role}>
                    {role}
                  </option>
                ))}
              </select>
            </label>
            <div className="min-w-0">
              <label className="block">
                <span className={fieldLabel}>{vi ? 'Tư vấn viên' : 'Consultant'}</span>
                <select
                  value={chosenConsultant ? consultantId : ''}
                  required
                  disabled={!freeConsultants.length}
                  onChange={(event) => {
                    setConsultantId(event.target.value);
                    setSuccess(false);
                  }}
                  className={lineField}
                >
                  <option value="">{consultantPlaceholder}</option>
                  {freeConsultants.map((consultant) => (
                    <option key={consultant.id} value={consultant.id}>
                      {consultant.full_name}
                      {consultant.rating_count ? ` · ${Number(consultant.average_rating).toFixed(1)}/5` : ''}
                    </option>
                  ))}
                </select>
              </label>
              {roleConsultants.error && selectedSlot && (
                <p role="alert" className="mt-2 text-sm text-danger">{roleConsultants.error.message}</p>
              )}
              {selectedSlot && targetRole.trim().length >= 2 && roleConsultants.isSuccess && !freeConsultants.length && (
                <p className="mt-2 text-xs leading-5 text-slate-600">
                  {vi
                    ? 'Không có tư vấn viên phù hợp vị trí này trong khung giờ đã chọn. Thử khung giờ khác.'
                    : 'No consultant for this role is free at that time. Try another slot.'}
                </p>
              )}
              {chosenConsultant && (
                <p className="mt-2 flex flex-wrap items-center gap-x-2 text-xs leading-5 text-slate-500" title={chosenConsultant.bio || undefined}>
                  <span className="inline-flex items-center gap-1">
                    <Star size={11} className="text-amber-500" fill="currentColor" aria-hidden="true" />
                    {chosenConsultant.rating_count
                      ? `${Number(chosenConsultant.average_rating).toFixed(1)}/5 · ${chosenConsultant.rating_count} ${vi ? 'đánh giá' : 'reviews'}`
                      : vi ? 'Chưa có đánh giá' : 'No reviews yet'}
                  </span>
                  <span>· {chosenConsultant.completed_count} {vi ? 'buổi hoàn tất' : 'completed'}</span>
                  {chosenConsultant.target_roles.length > 0 && <span>· {chosenConsultant.target_roles.slice(0, 2).join(', ')}</span>}
                </p>
              )}
            </div>
          </div>
        </section>

        <section aria-labelledby="booking-content-title">
          <h2 id="booking-content-title" className={sectionTitle}>
            {vi ? 'Nội dung cần tư vấn' : 'What you need help with'}
          </h2>
          <label className="mt-6 block">
            <span className={fieldLabel}>{vi ? 'Mô tả vấn đề' : 'Describe the problem'}</span>
            <textarea
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              maxLength={10000}
              required
              rows={2}
              placeholder={
                vi
                  ? 'VD: Mình chuẩn bị phỏng vấn Backend Java, chưa tự tin phần thiết kế hệ thống và muốn được góp ý CV…'
                  : 'E.g. I have a Java backend interview, I am unsure about system design and want CV feedback…'
              }
              className="block min-h-[3.5rem] w-full resize-y border-0 border-b border-slate-400 bg-transparent px-0.5 py-2 text-[15px] leading-6 text-ink outline-none transition-colors placeholder:text-slate-500 focus:border-brand"
            />
          </label>
          <div className="mt-7 grid gap-x-8 gap-y-6 md:grid-cols-2">
            <div className="min-w-0">
              <label className="block">
                <span className={fieldLabel}>
                  {vi ? 'CV dùng cho buổi tư vấn' : 'CV for this session'} <span className="text-danger">*</span>
                </span>
                <select
                  required
                  value={resumeId}
                  onChange={(event) => {
                    setResumeId(event.target.value);
                    setSuccess(false);
                  }}
                  disabled={resumes.isPending || resumes.isError || !readyResumes.length}
                  className={lineField}
                >
                  <option value="">{vi ? 'Chọn CV đã sẵn sàng' : 'Choose a ready CV'}</option>
                  {readyResumes.map((resume) => (
                    <option key={resume.id} value={resume.id}>
                      {resume.name}
                    </option>
                  ))}
                </select>
              </label>
              {resumes.isPending && <p className="mt-2 text-xs text-slate-500">{vi ? 'Đang tải CV…' : 'Loading CVs…'}</p>}
              {resumes.error && <p role="alert" className="mt-2 text-sm text-danger">{resumes.error.message}</p>}
              {!resumes.isPending && !resumes.isError && !readyResumes.length && (
                <p className="mt-2 text-xs leading-5 text-slate-600">
                  {vi ? 'Bạn cần tải CV lên hoặc hoàn tất CV đang chỉnh sửa để đặt lịch.' : 'Upload a CV or finish an existing draft before booking.'}
                </p>
              )}
              {resumeId && !selectedResume && !resumes.isPending && (
                <p role="alert" className="mt-2 text-sm text-danger">
                  {vi ? 'CV đã chọn không còn sẵn sàng. Vui lòng chọn lại.' : 'The selected CV is no longer ready. Choose another CV.'}
                </p>
              )}
              <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-[13px] font-medium text-brand">
                {selectedResume && (
                  <Link to={`/candidate/resumes/${selectedResume.id}`} target="_blank" rel="noopener noreferrer" className="hover:text-brand-800">
                    {vi ? 'Xem CV đã chọn' : 'Preview selected CV'}
                  </Link>
                )}
                <Link to="/candidate/resumes/upload" target="_blank" rel="noopener noreferrer" className="hover:text-brand-800">
                  {vi ? 'Tải CV lên' : 'Upload a CV'}
                </Link>
                <button type="button" onClick={() => void resumes.refetch()} className="hover:text-brand-800">
                  {vi ? 'Cập nhật danh sách CV' : 'Refresh CV list'}
                </button>
              </div>
            </div>
            <div className="min-w-0">
              <p className={fieldLabel}>
                {vi ? 'Công việc muốn được tư vấn (không bắt buộc)' : 'Job to discuss (optional)'}
              </p>
              <JobPicker
                jobs={jobs.data ?? []}
                activity={activity.data}
                selectedId={jobId}
                onSelect={(id) => {
                  setJobId(id);
                  setSuccess(false);
                }}
                c={jobPickerCopy[vi ? 'vi' : 'en']}
                label={vi ? 'Công việc muốn được tư vấn' : 'Job to discuss'}
              />
              {jobs.error && (
                <p role="alert" className="mt-2 text-sm text-danger">
                  {vi ? 'Chưa tải được kho việc làm. Bạn vẫn có thể đặt lịch không kèm job.' : 'The job catalog could not be loaded. You can still book without a job.'}
                </p>
              )}
              {jobId && !selectedJob && (
                <p role="alert" className="mt-2 text-sm text-danger">
                  {vi ? 'Công việc đã chọn không còn khả dụng. Chọn lại hoặc bỏ chọn.' : 'This job is no longer available. Choose another job or remove it.'}
                </p>
              )}
              <p className="mt-3 text-xs leading-5 text-slate-600">
                {vi
                  ? 'Tư vấn viên đọc CV trước buổi tư vấn. Gửi kèm tin tuyển dụng để xem độ phù hợp ATS.'
                  : 'Your consultant reads the CV before the session. Add a job posting to discuss its ATS match.'}
              </p>
              {jobId && (
                <button type="button" onClick={() => setJobId('')} className="mt-2 text-[13px] font-medium text-brand hover:text-brand-800">
                  {vi ? 'Bỏ chọn công việc' : 'Remove job'}
                </button>
              )}
            </div>
          </div>
        </section>

        <div className="!border-ink">
          <div className="flex flex-wrap items-center justify-between gap-x-8 gap-y-4">
            <div className="min-w-0">
              <p role="status" className="text-[15px] font-semibold tabular-nums text-ink">
                {summary}
                {chosenConsultant ? <span className="font-normal text-slate-600"> · {chosenConsultant.full_name}</span> : null}
              </p>
              <p className="mt-1 text-xs leading-5 text-slate-600">
                {orders.error ? (
                  <span role="alert" className="text-danger">{orders.error.message}</span>
                ) : !orders.isPending && !creditOrder ? (
                  <span className="text-amber-800">
                    {vi ? 'Bạn đã hết lượt tư vấn. Mua thêm lượt ở mục bên dưới để đặt lịch.' : 'You have no session credits left. Buy more below to book.'}
                  </span>
                ) : vi ? (
                  `Còn ${creditsLeft} lượt. Hoàn lại lượt nếu tư vấn viên từ chối hoặc bạn hủy trước giờ bắt đầu.`
                ) : (
                  `${creditsLeft} credits left. The credit is returned if the consultant declines or you cancel before the start.`
                )}
              </p>
            </div>
            <button type="submit" disabled={!ready || create.isPending} className={submitClass}>
              {create.isPending ? (vi ? 'Đang gửi…' : 'Sending…') : vi ? 'Gửi yêu cầu · Trừ 1 lượt' : 'Request session · Use 1 credit'}
            </button>
          </div>
          {create.error && <p role="alert" className="mt-3 text-sm text-danger">{create.error.message}</p>}
          {success && (
            <p role="status" className="mt-3 text-sm text-brand">
              {vi
                ? 'Đã gửi yêu cầu. Theo dõi xác nhận của tư vấn viên ở mục Lịch tư vấn bên dưới.'
                : 'Request sent. Follow your consultant’s confirmation in your sessions below.'}
            </p>
          )}
        </div>
      </form>
    </section>
  );
}
