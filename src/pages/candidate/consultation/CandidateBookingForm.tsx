import { getConsultantSlots } from '../../../services/workShiftService';
import { useState, type ReactNode } from 'react';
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

const boxField =
  'h-12 w-full rounded-lg border border-slate-300 bg-white px-4 text-[15px] text-ink outline-none transition-colors hover:border-slate-400 focus:border-brand disabled:cursor-not-allowed disabled:bg-slate-50';
const fieldLabel = 'mb-2 block text-[13px] font-medium text-ink';
/** JobPicker dùng ô gạch chân; ở trang này đổi sang ô viền để khớp các ô chọn khác. */
const boxedPicker =
  '[&_button[aria-haspopup]]:h-12 [&_button[aria-haspopup]]:rounded-lg [&_button[aria-haspopup]]:border [&_button[aria-haspopup]]:border-slate-300 [&_button[aria-haspopup]]:bg-white [&_button[aria-haspopup]]:px-4';
const submitClass =
  'rounded-full bg-ink px-7 py-3.5 text-[15px] font-medium text-white transition-colors hover:bg-brand-800 disabled:cursor-not-allowed disabled:opacity-40';

function dateValue(value: Date) {
  return `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, '0')}-${String(value.getDate()).padStart(2, '0')}`;
}

/** Tiêu đề buổi tư vấn được tạo từ vị trí và mô tả (form chỉ còn một ô Mô tả vấn đề). */
export function bookingSubject(role: string, description: string) {
  const text = description.trim().replace(/\s+/g, ' ');
  const summary = text.length > 120 ? `${text.slice(0, 117).trim()}…` : text;
  return (role.trim() ? `${role.trim()} · ${summary}` : summary).slice(0, 255);
}

function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return (parts.length > 1 ? parts[0][0] + parts[parts.length - 1][0] : parts[0]?.slice(0, 2) ?? '?').toUpperCase();
}

interface OpenSlot {
  startsAt: string;
  endsAt: string;
  consultantIds: string[];
}

function Step({ n, title, children, muted }: { n: number; title: string; children: ReactNode; muted?: boolean }) {
  return (
    <section className={`transition-opacity ${muted ? 'opacity-60' : ''}`}>
      <h3 className="flex items-baseline gap-2.5 text-base font-medium text-ink">
        <span className="text-xs tabular-nums text-slate-500">{String(n).padStart(2, '0')}</span>
        {title}
      </h3>
      <div className="mt-3">{children}</div>
    </section>
  );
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
  const shortDay = dayStart.toLocaleDateString(locale, { day: 'numeric', month: 'numeric' });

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

  return (
    <section className="min-w-0" aria-labelledby="booking-title">
      <div className="flex flex-wrap items-baseline justify-between gap-3 border-b border-slate-400 pb-3">
        <h2 id="booking-title" className="text-[clamp(1.375rem,2vw,1.625rem)] font-normal tracking-[-0.02em] text-ink">
          {vi ? 'Đặt lịch với tư vấn viên' : 'Request a session'}
        </h2>
        <p className="text-[13px] text-slate-500">{vi ? 'Mỗi buổi trừ 1 lượt' : 'Each session uses 1 credit'}</p>
      </div>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          if (ready) {
            setSuccess(false);
            create.mutate();
          }
        }}
        className="[&>*]:py-7 [&>*:first-child]:pt-8 [&>*+*]:border-t [&>*+*]:border-border"
      >
        <Step n={1} title={vi ? 'Chọn ngày và khung giờ' : 'Pick a date and time'}>
          <div className="grid gap-5 sm:grid-cols-[12.5rem_minmax(0,1fr)] sm:items-start">
            <label className="block">
              <span className={fieldLabel}>{vi ? 'Ngày tư vấn' : 'Date'}</span>
              <input
                type="date"
                min={dateValue(new Date(now))}
                max={dateValue(new Date(now + 90 * 86_400_000))}
                value={day}
                required
                onChange={(event) => {
                  setDay(event.target.value);
                  setTime('');
                  setConsultantId('');
                  setSuccess(false);
                }}
                className={boxField}
              />
              <span className="mt-2 block text-xs text-slate-500">
                {vi ? 'Múi giờ ' : 'Time zone '}
                {Intl.DateTimeFormat().resolvedOptions().timeZone}
              </span>
            </label>
            <div>
              <p className={fieldLabel}>{vi ? 'Khung giờ (60 phút)' : 'Time slot (60 minutes)'}</p>
              {!validDay ? (
                <p className="text-sm text-danger">{vi ? 'Chọn ngày tư vấn hợp lệ.' : 'Choose a valid consultation date.'}</p>
              ) : slotsError ? (
                <p role="alert" className="text-sm text-danger">{slotsError.message}</p>
              ) : slotsLoading ? (
                <p role="status" className="py-3 text-sm text-slate-500">{vi ? 'Đang kiểm tra lịch trống…' : 'Checking available times…'}</p>
              ) : !openSlots.length ? (
                <p className="py-3 text-sm text-slate-600">{vi ? 'Ngày này không còn khung giờ trống. Vui lòng chọn ngày khác.' : 'No time slots are available on this date. Choose another date.'}</p>
              ) : (
                <div role="radiogroup" aria-label={vi ? 'Khung giờ tư vấn' : 'Consultation time slot'} className="grid grid-cols-2 gap-2 md:grid-cols-3">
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
                        className={`rounded-lg border px-3 py-2 text-left transition-colors ${active ? 'border-ink bg-ink text-white' : 'border-slate-300 bg-white text-ink hover:border-ink'}`}
                      >
                        <span className="block text-[15px] font-medium tabular-nums">{timeLabel(slot.startsAt, slot.endsAt)}</span>
                        <span className={`block text-xs ${active ? 'text-white/75' : 'text-slate-500'}`}>
                          {vi ? `${seats}/${CONSULTANTS_PER_SLOT} tư vấn viên trống` : `${seats}/${CONSULTANTS_PER_SLOT} consultants free`}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </Step>

        <div className="grid gap-x-8 gap-y-7 md:grid-cols-2">
          <Step n={2} title={vi ? 'Vị trí cần tư vấn' : 'Role to discuss'} muted={!selectedSlot}>
            <select
              value={targetRole}
              required
              aria-label={vi ? 'Vị trí ứng tuyển cần tư vấn' : 'Target application role'}
              onChange={(event) => {
                setTargetRole(event.target.value);
                setConsultantId('');
                setSuccess(false);
              }}
              className={boxField}
            >
              <option value="">{vi ? 'Chọn vị trí ứng tuyển' : 'Choose a target role'}</option>
              {CONSULTATION_TARGET_ROLES.map((role) => (
                <option key={role} value={role}>
                  {role}
                </option>
              ))}
            </select>
          </Step>

          <Step n={3} title={vi ? 'Tư vấn viên' : 'Consultant'} muted={!selectedSlot || !targetRole}>
            {!selectedSlot ? (
              <p className="py-3 text-sm text-slate-500">{vi ? 'Chọn khung giờ để xem tư vấn viên còn trống.' : 'Pick a time slot to see free consultants.'}</p>
            ) : targetRole.trim().length < 2 ? (
              <p className="py-3 text-sm text-slate-500">{vi ? 'Chọn vị trí để lọc tư vấn viên phù hợp.' : 'Choose a role to filter matching consultants.'}</p>
            ) : roleConsultants.isPending ? (
              <p className="py-3 text-sm text-slate-500">{vi ? 'Đang tìm tư vấn viên…' : 'Finding consultants…'}</p>
            ) : roleConsultants.error ? (
              <p role="alert" className="py-3 text-sm text-danger">{roleConsultants.error.message}</p>
            ) : !freeConsultants.length ? (
              <p className="py-3 text-sm leading-6 text-slate-600">
                {vi
                  ? 'Không có tư vấn viên phù hợp vị trí này trong khung giờ đã chọn. Thử khung giờ khác.'
                  : 'No consultant for this role is free at that time. Try another slot.'}
              </p>
            ) : (
              <ul role="radiogroup" aria-label={vi ? 'Tư vấn viên' : 'Consultants'} className="divide-y divide-border">
                {freeConsultants.map((consultant) => {
                  const active = consultant.id === consultantId;
                  return (
                    <li key={consultant.id}>
                      <button
                        type="button"
                        role="radio"
                        aria-checked={active}
                        title={consultant.bio || undefined}
                        onClick={() => {
                          setConsultantId(consultant.id);
                          setSuccess(false);
                        }}
                        className="group grid w-full grid-cols-[2.5rem_minmax(0,1fr)_auto] items-start gap-x-3 py-2 text-left"
                      >
                        <span className={`flex h-10 w-10 items-center justify-center rounded-full text-[13px] font-medium transition-colors ${active ? 'bg-brand text-white' : 'bg-brand-50 text-brand'}`}>
                          {initials(consultant.full_name)}
                        </span>
                        <span className="min-w-0">
                          <span className="block text-[15px] font-medium text-ink">{consultant.full_name}</span>
                          <span className="block text-xs leading-5 text-slate-500">
                            {consultant.target_roles.slice(0, 2).join(' · ')}
                            {selectedSlot && ` · ${vi ? 'Trống lúc' : 'Free at'} ${timeLabel(selectedSlot.startsAt, selectedSlot.endsAt)}, ${shortDay}`}
                          </span>
                          <span className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-slate-500">
                            <span className="inline-flex items-center gap-1">
                              <Star size={11} className="text-amber-500" fill="currentColor" aria-hidden="true" />
                              {consultant.rating_count ? `${Number(consultant.average_rating).toFixed(1)}/5 · ${consultant.rating_count} ${vi ? 'đánh giá' : 'reviews'}` : vi ? 'Chưa có đánh giá' : 'No reviews yet'}
                            </span>
                            <span>· {consultant.completed_count} {vi ? 'buổi hoàn tất' : 'completed'}</span>
                          </span>
                        </span>
                        <span className={`pt-2.5 text-xs ${active ? 'font-medium text-brand' : 'text-slate-500 underline underline-offset-4 group-hover:text-ink'}`}>
                          {active ? (vi ? 'Đã chọn' : 'Selected') : vi ? 'Chọn' : 'Choose'}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </Step>
        </div>

        <Step n={4} title={vi ? 'Mô tả vấn đề cần tư vấn' : 'Describe what you need help with'}>
          <textarea
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            maxLength={10000}
            required
            rows={3}
            aria-label={vi ? 'Mô tả vấn đề cần tư vấn' : 'Describe what you need help with'}
            placeholder={
              vi
                ? 'VD: Mình chuẩn bị phỏng vấn Backend Java, chưa tự tin phần thiết kế hệ thống và muốn được góp ý CV…'
                : 'E.g. I have a Java backend interview, I am unsure about system design and want CV feedback…'
            }
            className="block min-h-[5.5rem] w-full rounded-lg border border-slate-300 bg-white px-4 py-3 text-[15px] leading-6 text-ink outline-none transition-colors placeholder:text-slate-400 hover:border-slate-400 focus:border-brand"
          />
        </Step>

        <Step n={5} title={vi ? 'Tài liệu gửi tư vấn viên' : 'Documents for your consultant'}>
          <div className="grid gap-x-6 gap-y-5 md:grid-cols-2">
            <div className="min-w-0">
              <label className="block">
                <span className={fieldLabel}>
                  {vi ? 'CV dùng cho buổi tư vấn' : 'CV for this session'} <span className="text-danger">*</span>
                </span>
                <select
                  required
                  aria-label={vi ? 'CV dùng cho buổi tư vấn' : 'CV for this session'}
                  value={resumeId}
                  onChange={(event) => {
                    setResumeId(event.target.value);
                    setSuccess(false);
                  }}
                  disabled={resumes.isPending || resumes.isError || !readyResumes.length}
                  className={boxField}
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
              <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-brand">
                {selectedResume && (
                  <Link to={`/candidate/resumes/${selectedResume.id}`} target="_blank" rel="noopener noreferrer" className="underline underline-offset-4">
                    {vi ? 'Xem CV đã chọn' : 'Preview selected CV'}
                  </Link>
                )}
                <Link to="/candidate/resumes/upload" target="_blank" rel="noopener noreferrer" className="underline underline-offset-4">
                  {vi ? 'Tải CV lên' : 'Upload a CV'}
                </Link>
                <button type="button" onClick={() => void resumes.refetch()} className="underline underline-offset-4">
                  {vi ? 'Cập nhật danh sách CV' : 'Refresh CV list'}
                </button>
              </div>
            </div>
            <div className="min-w-0">
              <p className={fieldLabel}>
                {vi ? 'Công việc muốn được tư vấn' : 'Job to discuss'}{' '}
                <span className="font-normal text-slate-500">{vi ? '(không bắt buộc)' : '(optional)'}</span>
              </p>
              <div className={boxedPicker}>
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
              </div>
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
              {jobId && (
                <button type="button" onClick={() => setJobId('')} className="mt-2 text-xs text-brand underline underline-offset-4">
                  {vi ? 'Bỏ chọn công việc' : 'Remove job'}
                </button>
              )}
            </div>
          </div>
          <p className="mt-4 text-xs leading-5 text-slate-500">
            {vi
              ? 'Tư vấn viên đọc CV trước buổi tư vấn. Gửi kèm tin tuyển dụng để xem độ phù hợp ATS.'
              : 'Your consultant reads the CV before the session. Add a job posting to discuss its ATS match.'}
          </p>
        </Step>

        <div className="space-y-4 !border-slate-400">
          {selectedSlot && (
            <p role="status" className="text-sm text-ink">
              <span className="text-slate-500">{vi ? 'Lịch đã chọn: ' : 'Selected: '}</span>
              {dayStart.toLocaleDateString(locale)} · {timeLabel(selectedSlot.startsAt, selectedSlot.endsAt)}
              {chosenConsultant ? ` · ${chosenConsultant.full_name}` : ''}
            </p>
          )}
          {orders.error ? (
            <p role="alert" className="text-sm text-danger">{orders.error.message}</p>
          ) : !orders.isPending && !creditOrder ? (
            <p className="max-w-[34rem] text-sm leading-6 text-amber-800">
              {vi ? 'Bạn đã hết lượt tư vấn. Mua thêm lượt ở cột bên phải để đặt lịch.' : 'You have no session credits left. Buy more in the side column to book.'}
            </p>
          ) : (
            creditOrder && (
              <p className="max-w-[34rem] text-[13px] leading-6 text-slate-600">
                {vi
                  ? `Bạn còn ${creditsLeft} lượt. Hệ thống trừ 1 lượt khi gửi yêu cầu và hoàn lại nếu tư vấn viên từ chối hoặc bạn hủy trước giờ bắt đầu.`
                  : `You have ${creditsLeft} credits. One is used when you send the request and returned if the consultant declines or you cancel before the start.`}
              </p>
            )
          )}
          <button type="submit" disabled={!ready || create.isPending} className={submitClass}>
            {create.isPending ? (vi ? 'Đang gửi…' : 'Sending…') : vi ? 'Gửi yêu cầu · Trừ 1 lượt' : 'Request session · Use 1 credit'}
          </button>
          {create.error && <p role="alert" className="text-sm text-danger">{create.error.message}</p>}
          {success && (
            <p role="status" className="text-sm text-brand">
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
