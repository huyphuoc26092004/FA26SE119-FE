import { useRef, useState, useMemo, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Coffee, Pencil, Plus, X, Clock, ChevronLeft, ChevronRight, RotateCcw, CheckCircle2, AlertCircle } from 'lucide-react';
import { fieldLabel, smallPrimary, textLink, underlineInput } from './ConsultantKit';
import { listWorkShifts, saveWorkShift, cancelWorkShift, type WorkShift } from '../../services/workShiftService';

const weekdays = ['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY', 'SUNDAY'];
const labels = ['Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7', 'Chủ nhật'];
const shortDays = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];

const field = `mt-1 block ${underlineInput}`;
const primary = smallPrimary;

const vnDate = (value: string) => new Date(value).toLocaleDateString('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' });
const vnTime = (value: string) => new Date(value).toLocaleTimeString('en-GB', { timeZone: 'Asia/Ho_Chi_Minh', hour: '2-digit', minute: '2-digit' });

type TimePreset = 'ALL' | 'today' | 'this-week' | 'upcoming' | 'started' | 'cancelled';

function getShiftDuration(startsAt: string, endsAt: string, lunchStart?: string | null, lunchEnd?: string | null) {
  const start = new Date(startsAt).getTime();
  const end = new Date(endsAt).getTime();
  let totalMinutes = Math.max(0, Math.round((end - start) / 60000));
  if (lunchStart && lunchEnd) {
    const lStart = new Date(lunchStart).getTime();
    const lEnd = new Date(lunchEnd).getTime();
    if (lEnd > lStart) {
      totalMinutes -= Math.round((lEnd - lStart) / 60000);
    }
  }
  const hours = Math.floor(totalMinutes / 60);
  const mins = totalMinutes % 60;
  return mins > 0 ? `${hours}h${mins}p` : `${hours} giờ`;
}

function getShiftWorkMinutes(startsAt: string, endsAt: string, lunchStart?: string | null, lunchEnd?: string | null) {
  const start = new Date(startsAt).getTime();
  const end = new Date(endsAt).getTime();
  let totalMinutes = Math.max(0, Math.round((end - start) / 60000));
  if (lunchStart && lunchEnd) {
    const lStart = new Date(lunchStart).getTime();
    const lEnd = new Date(lunchEnd).getTime();
    if (lEnd > lStart) totalMinutes -= Math.round((lEnd - lStart) / 60000);
  }
  return totalMinutes;
}

function parseShiftDate(iso: string) {
  const d = new Date(iso);
  const weekday = d.toLocaleDateString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', weekday: 'long' });
  const dateStr = d.toLocaleDateString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', day: '2-digit', month: '2-digit', year: 'numeric' });
  const dayNum = d.toLocaleDateString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', day: '2-digit' });
  const monthNum = d.toLocaleDateString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', month: '2-digit' });
  const dayIndex = (d.getDay() + 6) % 7;
  const isWeekend = d.getDay() === 0 || d.getDay() === 6;
  return { weekday, dateStr, dayNum, monthNum, shortDay: shortDays[dayIndex], isWeekend };
}

export default function WorkShiftPanel({
  consultantId = '',
  readOnly = false,
  flat = false,
}: {
  consultantId?: string;
  readOnly?: boolean;
  flat?: boolean;
}) {
  const client = useQueryClient();
  const formRef = useRef<HTMLFormElement>(null);
  const today = vnDate(new Date().toISOString());
  const tomorrow = vnDate(new Date(Date.now() + 86_400_000).toISOString());
  const [month, setMonth] = useState(() => today.slice(0, 7));

  // Filter States
  const [timePreset, setTimePreset] = useState<TimePreset>('ALL');
  const [weekdayFilter, setWeekdayFilter] = useState<string>('ALL');
  const [customFrom, setCustomFrom] = useState('');
  const [customTo, setCustomTo] = useState('');

  // Form & Interaction States
  const [showAddForm, setShowAddForm] = useState(false);
  const [editing, setEditing] = useState<WorkShift | null>(null);
  const [cancelShift, setCancelShift] = useState<WorkShift | null>(null);
  const [message, setMessage] = useState('');
  const [validation, setValidation] = useState('');

  const [year, monthNumber] = month.split('-').map(Number);
  const from = month + '-01T00:00:00+07:00';
  const to = new Date(Date.UTC(year, monthNumber, 1) - 7 * 3_600_000).toISOString();
  const defaultDate = month + '-01' > tomorrow ? month + '-01' : tomorrow;
  const [defaultYear, defaultMonth] = defaultDate.split('-').map(Number);
  const defaultUntil = new Date(Date.UTC(defaultYear, defaultMonth, 0)).toISOString().slice(0, 10);

  const query = useQuery({
    queryKey: ['work-shifts', consultantId, month],
    queryFn: () => listWorkShifts(consultantId || '00000000-0000-0000-0000-000000000000', from, to),
    enabled: readOnly || !!consultantId,
    refetchInterval: 30_000,
  });

  const mutation = useMutation({
    mutationFn: async (action: () => Promise<unknown>) => action(),
    onSuccess: () => {
      setEditing(null);
      setCancelShift(null);
      setShowAddForm(false);
      setMessage('Đã cập nhật lịch làm việc.');
      void client.invalidateQueries({ queryKey: ['work-shifts'] });
      void client.invalidateQueries({ queryKey: ['consultant-availability'] });
    },
  });

  function changeMonth(delta: number) {
    const [y, m] = month.split('-').map(Number);
    const nextDate = new Date(Date.UTC(y, m - 1 + delta, 1));
    const nextMonth = nextDate.toISOString().slice(0, 7);
    setMonth(nextMonth);
    setEditing(null);
    setValidation('');
    setMessage('');
  }

  function goToCurrentMonth() {
    setMonth(today.slice(0, 7));
    setEditing(null);
    setValidation('');
    setMessage('');
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage('');
    const values = new FormData(event.currentTarget);
    const input = {
      consultantId,
      fromDate: String(values.get('from')),
      toDate: String(values.get('to')),
      startsAt: String(values.get('start')),
      endsAt: String(values.get('end')),
      lunchStartsAt: String(values.get('lunchStart')) || null,
      lunchEndsAt: String(values.get('lunchEnd')) || null,
      weekdays: values.getAll('weekdays').map(String),
    };
    if (!editing && input.weekdays.length === 0) {
      setValidation('Chọn ít nhất một ngày làm việc trong tuần.');
      return;
    }
    if (input.toDate < input.fromDate || Date.parse(input.toDate) - Date.parse(input.fromDate) > 92 * 86_400_000) {
      setValidation('Chọn khoảng ngày hợp lệ, tối đa 93 ngày.');
      return;
    }
    if (editing && input.fromDate !== input.toDate) {
      setValidation('Khi chỉnh sửa, ngày bắt đầu và kết thúc phải là cùng một ngày.');
      return;
    }
    if (input.endsAt <= input.startsAt) {
      setValidation('Giờ kết thúc phải sau giờ bắt đầu ca.');
      return;
    }
    if (
      !!input.lunchStartsAt !== !!input.lunchEndsAt ||
      (input.lunchStartsAt &&
        input.lunchEndsAt &&
        (input.lunchStartsAt < input.startsAt || input.lunchEndsAt > input.endsAt || input.lunchEndsAt <= input.lunchStartsAt))
    ) {
      setValidation('Điền đủ giờ nghỉ trưa và chọn khoảng nghỉ nằm trong ca.');
      return;
    }
    setValidation('');
    mutation.mutate(() => saveWorkShift(input, editing?.id));
  }

  function handleStartEdit(shift: WorkShift) {
    setEditing(shift);
    setShowAddForm(true);
    setValidation('');
    setMessage('');
    mutation.reset();
    formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }

  // Counts
  const rawShifts = useMemo(() => query.data ?? [], [query.data]);
  const activeCount = rawShifts.filter((shift) => !shift.cancelled_at).length;
  const nowTs = Date.now();
  const upcomingCount = rawShifts.filter((s) => !s.cancelled_at && Date.parse(s.starts_at) > nowTs).length;
  const startedCount = rawShifts.filter((s) => !s.cancelled_at && Date.parse(s.starts_at) <= nowTs).length;
  const cancelledCount = rawShifts.filter((s) => !!s.cancelled_at).length;

  const totalWorkingHours = useMemo(() => {
    const mins = rawShifts
      .filter((s) => !s.cancelled_at)
      .reduce((sum, s) => sum + getShiftWorkMinutes(s.starts_at, s.ends_at, s.lunch_starts_at, s.lunch_ends_at), 0);
    return Math.round((mins / 60) * 10) / 10;
  }, [rawShifts]);

  // Filtered shifts
  const filteredShifts = useMemo(() => {
    let list = rawShifts;

    if (timePreset === 'today') {
      list = list.filter((s) => vnDate(s.starts_at) === today);
    } else if (timePreset === 'this-week') {
      const nowD = new Date();
      const currentDay = (nowD.getDay() + 6) % 7;
      const weekStart = new Date(nowD);
      weekStart.setDate(nowD.getDate() - currentDay);
      weekStart.setHours(0, 0, 0, 0);
      const weekEnd = new Date(weekStart);
      weekEnd.setDate(weekStart.getDate() + 6);
      weekEnd.setHours(23, 59, 59, 999);

      list = list.filter((s) => {
        const t = new Date(s.starts_at).getTime();
        return t >= weekStart.getTime() && t <= weekEnd.getTime();
      });
    } else if (timePreset === 'upcoming') {
      list = list.filter((s) => Date.parse(s.starts_at) > nowTs && !s.cancelled_at);
    } else if (timePreset === 'started') {
      list = list.filter((s) => Date.parse(s.starts_at) <= nowTs && !s.cancelled_at);
    } else if (timePreset === 'cancelled') {
      list = list.filter((s) => !!s.cancelled_at);
    }

    if (weekdayFilter !== 'ALL') {
      const dayIndex = weekdays.indexOf(weekdayFilter);
      list = list.filter((s) => {
        const d = new Date(s.starts_at);
        const day = (d.getDay() + 6) % 7;
        return day === dayIndex;
      });
    }

    if (customFrom) {
      list = list.filter((s) => vnDate(s.starts_at) >= customFrom);
    }
    if (customTo) {
      list = list.filter((s) => vnDate(s.starts_at) <= customTo);
    }

    return list;
  }, [rawShifts, timePreset, weekdayFilter, customFrom, customTo, today, nowTs]);

  const hasActiveFilters = timePreset !== 'ALL' || weekdayFilter !== 'ALL' || !!customFrom || !!customTo;

  const resetFilters = () => {
    setTimePreset('ALL');
    setWeekdayFilter('ALL');
    setCustomFrom('');
    setCustomTo('');
  };

  // ── Dữ liệu chỉ phục vụ hiển thị (lịch tháng, ca tiếp theo) ──
  const shiftsByDay = new Map<string, WorkShift[]>();
  for (const shift of rawShifts) {
    const key = vnDate(shift.starts_at);
    shiftsByDay.set(key, [...(shiftsByDay.get(key) ?? []), shift]);
  }
  const firstWeekday = (new Date(Date.UTC(year, monthNumber - 1, 1)).getUTCDay() + 6) % 7;
  const daysInMonth = new Date(Date.UTC(year, monthNumber, 0)).getUTCDate();
  const calendarCells: (string | null)[] = [
    ...Array.from({ length: firstWeekday }, () => null),
    ...Array.from({ length: daysInMonth }, (_, i) => `${month}-${String(i + 1).padStart(2, '0')}`),
  ];
  const pickedDay = customFrom && customFrom === customTo ? customFrom : '';
  const pickDay = (day: string) => {
    if (pickedDay === day) {
      setCustomFrom('');
      setCustomTo('');
    } else {
      setCustomFrom(day);
      setCustomTo(day);
    }
  };
  const nextShift = rawShifts
    .filter((s) => !s.cancelled_at && Date.parse(s.ends_at) > nowTs)
    .sort((a, b) => Date.parse(a.starts_at) - Date.parse(b.starts_at))[0];
  const monthTitle = `Tháng ${monthNumber}, ${year}`;
  const closeForm = () => {
    setShowAddForm(false);
    setEditing(null);
    setValidation('');
  };

  const stats = [
    { label: 'Ca trong tháng', value: String(activeCount), detail: cancelledCount > 0 ? `${cancelledCount} ca đã hủy` : 'Không có ca bị hủy' },
    { label: 'Sắp tới', value: String(upcomingCount), detail: 'Chưa đến giờ bắt đầu' },
    { label: 'Đã bắt đầu', value: String(startedCount), detail: 'Đang diễn ra hoặc đã qua' },
    { label: 'Giờ làm', value: `${totalWorkingHours}h`, detail: 'Đã trừ giờ nghỉ trưa' },
  ];

  return (
    <section className={`min-w-0 ${flat ? 'space-y-10' : 'space-y-[clamp(2.5rem,5vw,3.5rem)]'}`}>
      {/* ── Chọn tháng ── */}
      <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-4">
        <div>
          <p className="text-[13px] text-slate-600">
            {readOnly ? 'Ca làm việc được phân công' : flat ? 'Lịch ca trong tháng' : 'Phân công ca làm việc'}
          </p>
          <div className="mt-1 flex items-center gap-1">
            <button
              type="button"
              onClick={() => changeMonth(-1)}
              className="-ml-2 grid h-9 w-9 place-items-center rounded-full text-slate-600 transition-colors hover:bg-slate-100 hover:text-ink cursor-pointer"
              title="Tháng trước"
              aria-label="Tháng trước"
            >
              <ChevronLeft size={18} />
            </button>
            <h2 className="min-w-[10ch] text-center text-[clamp(1.375rem,2.2vw,1.75rem)] font-normal tracking-[-0.01em] text-ink tabular-nums">
              {monthTitle}
            </h2>
            <button
              type="button"
              onClick={() => changeMonth(1)}
              className="grid h-9 w-9 place-items-center rounded-full text-slate-600 transition-colors hover:bg-slate-100 hover:text-ink cursor-pointer"
              title="Tháng sau"
              aria-label="Tháng sau"
            >
              <ChevronRight size={18} />
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
          <label className="flex items-baseline gap-2 text-[13px] text-slate-600">
            Chọn tháng
            <input
              type="month"
              required
              value={month}
              onChange={(e) => {
                if (e.target.value) {
                  setMonth(e.target.value);
                  setEditing(null);
                  setValidation('');
                  setMessage('');
                }
              }}
              className="cursor-pointer border-0 border-b border-slate-300 bg-transparent px-0 py-1 text-sm text-ink outline-none focus:border-brand"
              aria-label="Tháng xem lịch"
            />
          </label>
          {month !== today.slice(0, 7) && (
            <button type="button" onClick={goToCurrentMonth} className={`${textLink} text-brand hover:text-ink`}>
              Về tháng này
            </button>
          )}
          {!readOnly && !showAddForm && (
            <button
              type="button"
              onClick={() => {
                setEditing(null);
                setShowAddForm(true);
              }}
              className={primary}
            >
              <Plus size={15} />
              Thêm ca
            </button>
          )}
        </div>
      </div>

      {/* ── Số liệu trong tháng ── */}
      <dl className="grid grid-cols-2 border-y border-t-ink border-b-border lg:grid-cols-4">
        {stats.map((stat, index) => (
          <div
            key={stat.label}
            className={`py-5 sm:py-6 ${index % 2 === 1 ? 'border-l border-border pl-[clamp(1rem,3vw,2.5rem)]' : ''} ${
              index >= 2 ? 'border-t border-border lg:border-t-0' : ''
            } ${index === 2 ? 'lg:border-l lg:pl-[clamp(1rem,3vw,2.5rem)]' : ''}`}
          >
            <dt className="text-[13px] text-slate-600">{stat.label}</dt>
            <dd className="mt-2 text-[clamp(2rem,3.4vw,2.75rem)] font-normal leading-none tracking-[-0.02em] text-ink tabular-nums">
              {stat.value}
            </dd>
            <dd className="mt-2.5 text-[13px] text-slate-600">{stat.detail}</dd>
          </div>
        ))}
      </dl>

      {/* Datalist giờ 24h */}
      <datalist id="work-shift-time-options">
        {Array.from({ length: 48 }, (_, index) => {
          const value = String(Math.floor(index / 2)).padStart(2, '0') + (index % 2 ? ':30' : ':00');
          return <option key={value} value={value} />;
        })}
      </datalist>

      {/* ── Form phân công ca làm việc (Manager) ── */}
      {!readOnly && showAddForm && (
        <form ref={formRef} key={(editing?.id || 'new') + month} onSubmit={submit} className="space-y-6">
          <div className="flex items-baseline justify-between gap-4 border-b border-ink pb-3">
            <h3 className="flex items-center gap-2 text-[clamp(1.25rem,2vw,1.5rem)] font-normal text-ink">
              {editing ? 'Chỉnh sửa ca làm việc' : 'Thêm ca làm việc mới'}
            </h3>
            <button type="button" onClick={closeForm} className="text-slate-500 hover:text-ink cursor-pointer" title="Đóng form">
              <X size={18} />
            </button>
          </div>

          <fieldset disabled={mutation.isPending} className="space-y-6 disabled:opacity-60">
            <div className="grid gap-x-8 gap-y-5 sm:grid-cols-2 xl:grid-cols-4">
              <label className={fieldLabel}>
                {editing ? 'Ngày làm việc' : 'Có hiệu lực từ ngày'}
                <input name="from" type="date" min={today} required defaultValue={editing ? vnDate(editing.starts_at) : defaultDate} className={field} />
              </label>
              <label className={fieldLabel}>
                {editing ? 'Đến ngày' : 'Có hiệu lực đến ngày'}
                <input name="to" type="date" min={today} required defaultValue={editing ? vnDate(editing.starts_at) : defaultUntil} className={field} />
              </label>
              <label className={fieldLabel}>
                Bắt đầu ca
                <input
                  name="start"
                  type="text"
                  list="work-shift-time-options"
                  pattern="([01][0-9]|2[0-3]):[0-5][0-9]"
                  maxLength={5}
                  placeholder="HH:mm"
                  title="Nhập giờ 24 giờ, ví dụ 07:00, 13:00 hoặc 17:30"
                  required
                  defaultValue={editing ? vnTime(editing.starts_at) : '07:00'}
                  className={field}
                />
              </label>
              <label className={fieldLabel}>
                Kết thúc ca
                <input
                  name="end"
                  type="text"
                  list="work-shift-time-options"
                  pattern="([01][0-9]|2[0-3]):[0-5][0-9]"
                  maxLength={5}
                  placeholder="HH:mm"
                  title="Nhập giờ 24 giờ, ví dụ 07:00, 13:00 hoặc 17:30"
                  required
                  defaultValue={editing ? vnTime(editing.ends_at) : '17:00'}
                  className={field}
                />
              </label>
              <label className={fieldLabel}>
                Bắt đầu nghỉ trưa <span className="text-slate-400">(tùy chọn)</span>
                <input
                  name="lunchStart"
                  type="text"
                  list="work-shift-time-options"
                  pattern="([01][0-9]|2[0-3]):[0-5][0-9]"
                  maxLength={5}
                  placeholder="HH:mm"
                  defaultValue={editing?.lunch_starts_at ? vnTime(editing.lunch_starts_at) : ''}
                  className={field}
                />
              </label>
              <label className={fieldLabel}>
                Kết thúc nghỉ trưa
                <input
                  name="lunchEnd"
                  type="text"
                  list="work-shift-time-options"
                  pattern="([01][0-9]|2[0-3]):[0-5][0-9]"
                  maxLength={5}
                  placeholder="HH:mm"
                  defaultValue={editing?.lunch_ends_at ? vnTime(editing.lunch_ends_at) : ''}
                  className={field}
                />
              </label>
            </div>
            <p className="text-xs text-slate-500">Bỏ trống cả hai ô nghỉ trưa nếu không có nghỉ. Slot trùng khoảng nghỉ sẽ không mở đặt lịch.</p>

            {!editing && (
              <div>
                <span className="block text-[13px] text-slate-600">Ngày làm việc trong tuần</span>
                <div className="mt-3 flex flex-wrap gap-x-5 gap-y-2">
                  {weekdays.map((day, index) => (
                    <label key={day} className="flex cursor-pointer items-center gap-2 text-sm text-ink">
                      <input type="checkbox" name="weekdays" value={day} defaultChecked={index < 5} className="accent-brand" />
                      {labels[index]}
                    </label>
                  ))}
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-5">
              <button type="submit" className={primary}>
                {mutation.isPending ? 'Đang lưu…' : editing ? 'Lưu thay đổi' : 'Phân công ca'}
              </button>
              <button type="button" className={`${textLink} text-slate-600 hover:text-ink`} onClick={closeForm}>
                Đóng
              </button>
            </div>
          </fieldset>
        </form>
      )}

      {(validation || mutation.error) && (
        <p role="alert" className="flex items-center gap-2 border-l-2 border-danger py-1 pl-3 text-sm text-danger">
          <AlertCircle size={15} className="shrink-0" />
          {validation || mutation.error?.message}
        </p>
      )}

      {message && (
        <p role="status" className="flex items-center gap-2 border-l-2 border-brand py-1 pl-3 text-sm text-brand">
          <CheckCircle2 size={15} className="shrink-0" />
          {message}
        </p>
      )}

      <div className="grid gap-x-14 gap-y-12 lg:grid-cols-[minmax(0,1fr)_19rem]">
        {/* ── 01 Danh sách ca ── */}
        <div className="min-w-0">
          <div className="flex flex-wrap items-baseline justify-between gap-3 border-b border-slate-400 pb-3">
            <h3 className="text-[clamp(1.375rem,2vw,1.625rem)] font-normal tracking-[-0.02em] text-ink">Lịch ca</h3>
            <p role="status" className="text-[13px] text-slate-500">
              Hiển thị {filteredShifts.length} / {rawShifts.length} ca
            </p>
          </div>

          <div role="tablist" aria-label="Lọc nhanh" className="-mx-1 flex gap-x-6 overflow-x-auto border-b border-border px-1 [scrollbar-width:none]">
            {(
              [
                { value: 'ALL', label: 'Tất cả', count: undefined },
                { value: 'upcoming', label: 'Sắp tới', count: upcomingCount },
                { value: 'today', label: 'Hôm nay', count: undefined },
                { value: 'this-week', label: 'Tuần này', count: undefined },
                { value: 'started', label: 'Đã bắt đầu', count: startedCount },
                { value: 'cancelled', label: 'Đã hủy', count: cancelledCount },
              ] as const
            ).map((preset) => {
              const active = timePreset === preset.value;
              return (
                <button
                  key={preset.value}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setTimePreset(preset.value)}
                  className={`-mb-px flex shrink-0 items-baseline gap-1.5 whitespace-nowrap border-b-2 py-3 text-[15px] transition-colors cursor-pointer ${
                    active ? 'border-brand text-brand' : 'border-transparent text-slate-600 hover:text-ink'
                  }`}
                >
                  {preset.label}
                  {preset.count !== undefined && <span className="text-xs tabular-nums text-slate-400">{preset.count}</span>}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-end gap-x-8 gap-y-3 border-b border-border py-4 text-[13px] text-slate-600">
            <label className="flex items-baseline gap-2">
              Thứ
              <select
                value={weekdayFilter}
                onChange={(e) => setWeekdayFilter(e.target.value)}
                className="cursor-pointer border-0 border-b border-slate-300 bg-transparent px-0 py-1 text-sm text-ink outline-none focus:border-brand"
              >
                <option value="ALL">Tất cả các thứ</option>
                {weekdays.map((day, i) => (
                  <option key={day} value={day}>
                    {labels[i]}
                  </option>
                ))}
              </select>
            </label>
            <div className="flex items-baseline gap-2">
              Từ
              <input
                type="date"
                value={customFrom}
                onChange={(e) => setCustomFrom(e.target.value)}
                className="border-0 border-b border-slate-300 bg-transparent px-0 py-1 text-sm text-ink outline-none focus:border-brand"
                aria-label="Từ ngày"
              />
              <span>đến</span>
              <input
                type="date"
                value={customTo}
                onChange={(e) => setCustomTo(e.target.value)}
                className="border-0 border-b border-slate-300 bg-transparent px-0 py-1 text-sm text-ink outline-none focus:border-brand"
                aria-label="Đến ngày"
              />
            </div>
            {hasActiveFilters && (
              <button type="button" onClick={resetFilters} className={`${textLink} ml-auto text-slate-600 hover:text-danger`}>
                <RotateCcw size={12} />
                Xoá lọc
              </button>
            )}
          </div>

          {/* Xác nhận hủy ca (Manager) */}
          {cancelShift && (
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-border border-l-2 border-l-danger py-4 pl-4">
              <div className="text-sm">
                <p className="font-medium text-ink">Xác nhận hủy ca làm việc?</p>
                <p className="mt-1 text-slate-600">
                  {parseShiftDate(cancelShift.starts_at).weekday}, {parseShiftDate(cancelShift.starts_at).dateStr} ({vnTime(cancelShift.starts_at)} –{' '}
                  {vnTime(cancelShift.ends_at)}). Các slot của ca này sẽ ngừng nhận đặt lịch.
                </p>
              </div>
              <div className="flex items-center gap-5">
                <button
                  type="button"
                  disabled={mutation.isPending}
                  onClick={() => mutation.mutate(() => cancelWorkShift(cancelShift.id))}
                  className="inline-flex min-h-9 items-center rounded-full bg-danger px-4 text-[13px] font-medium text-white hover:bg-red-800 disabled:opacity-50 cursor-pointer"
                >
                  Hủy ca này
                </button>
                <button type="button" disabled={mutation.isPending} onClick={() => setCancelShift(null)} className={`${textLink} text-slate-600 hover:text-ink`}>
                  Giữ ca
                </button>
              </div>
            </div>
          )}

          {query.isPending && <p className="py-8 text-sm text-slate-500">Đang tải lịch làm việc…</p>}

          {query.error && (
            <div role="alert" className="py-8 text-sm text-danger">
              <p>{query.error.message}</p>
              <button type="button" className={`${textLink} mt-3 text-danger`} onClick={() => void query.refetch()}>
                Tải lại lịch
              </button>
            </div>
          )}

          {!query.isPending && !query.error && rawShifts.length === 0 && (
            <div className="border-b border-border py-10">
              <p className="text-[17px] text-ink">Chưa có ca làm việc nào trong tháng này.</p>
              <p className="mt-1.5 text-sm text-slate-600">
                {readOnly ? 'Vui lòng liên hệ Quản lý để được phân công ca làm việc.' : 'Sử dụng nút "Thêm ca" phía trên để tạo ca.'}
              </p>
            </div>
          )}

          {!query.isPending && !query.error && rawShifts.length > 0 && filteredShifts.length === 0 && (
            <div className="border-b border-border py-10">
              <p className="text-[17px] text-ink">Không có ca làm việc nào phù hợp với bộ lọc.</p>
              <button type="button" onClick={resetFilters} className={`${textLink} mt-3 text-brand hover:text-ink`}>
                <RotateCcw size={12} />
                Xoá điều kiện lọc
              </button>
            </div>
          )}

          {!query.isPending && filteredShifts.length > 0 && (
            <ul className="divide-y divide-border border-b border-border">
              {filteredShifts.map((shift) => {
                const dateInfo = parseShiftDate(shift.starts_at);
                const started = Date.parse(shift.starts_at) <= Date.now();
                const duration = getShiftDuration(shift.starts_at, shift.ends_at, shift.lunch_starts_at, shift.lunch_ends_at);
                const isToday = vnDate(shift.starts_at) === today;
                const tone = shift.cancelled_at
                  ? { dot: 'bg-slate-400', text: 'text-slate-500' }
                  : started
                    ? { dot: 'bg-sky-600', text: 'text-sky-700' }
                    : { dot: 'bg-brand', text: 'text-brand' };

                return (
                  <li
                    key={shift.id}
                    className={`grid grid-cols-[4.75rem_minmax(0,1fr)] items-center gap-x-5 gap-y-2 py-4 sm:grid-cols-[8.5rem_minmax(0,1fr)_auto] sm:gap-x-8 ${
                      shift.cancelled_at ? 'opacity-60' : ''
                    }`}
                  >
                    <div>
                      <p className={`text-[13px] capitalize ${dateInfo.isWeekend ? 'text-amber-700' : 'text-slate-500'}`}>
                        {dateInfo.weekday}
                        {isToday && <span className="ml-1.5 normal-case text-brand">· Hôm nay</span>}
                      </p>
                      <time
                        dateTime={shift.starts_at}
                        className="mt-0.5 block text-[clamp(1.375rem,1.8vw,1.625rem)] font-light leading-tight tracking-[-0.02em] text-ink tabular-nums"
                      >
                        {dateInfo.dayNum}/{dateInfo.monthNum}
                      </time>
                    </div>

                    <div className="min-w-0">
                      <p className={`text-lg text-ink tabular-nums ${shift.cancelled_at ? 'line-through decoration-slate-400' : ''}`}>
                        {vnTime(shift.starts_at)} – {vnTime(shift.ends_at)}
                      </p>
                      <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-slate-600">
                        <span>Thời lượng {duration}</span>
                        <span aria-hidden="true" className="hidden text-slate-300 sm:inline">|</span>
                        <span className="inline-flex items-center gap-1.5">
                          <Coffee size={13} className="text-slate-400" aria-hidden="true" />
                          {shift.lunch_starts_at ? `Nghỉ trưa ${vnTime(shift.lunch_starts_at)} – ${vnTime(shift.lunch_ends_at!)}` : 'Không nghỉ trưa'}
                        </span>
                      </p>
                    </div>

                    <div className="col-start-2 flex flex-wrap items-center gap-x-5 gap-y-2 sm:col-start-auto sm:justify-end">
                      <p className={`flex items-center gap-2 text-[13px] font-medium ${tone.text}`}>
                        <span className={`h-1.5 w-1.5 rounded-full ${tone.dot}`} aria-hidden="true" />
                        {shift.cancelled_at ? 'Đã hủy' : started ? 'Đã bắt đầu' : 'Đã phân công'}
                      </p>
                      {!readOnly && !shift.cancelled_at && !started && (
                        <span className="flex items-center gap-4">
                          <button type="button" onClick={() => handleStartEdit(shift)} className={`${textLink} text-ink`} title="Chỉnh sửa ca">
                            <Pencil size={12} />
                            Sửa
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setCancelShift(shift);
                              setMessage('');
                            }}
                            className={`${textLink} text-danger hover:text-red-800`}
                            title="Hủy ca"
                          >
                            Hủy
                          </button>
                        </span>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {/* ── Cột phải: ca tiếp theo + lịch tháng ── */}
        <aside className="order-first space-y-10 lg:order-none lg:sticky lg:top-6 lg:self-start">
          <section>
            <p className="border-b border-slate-400 pb-3 text-[15px] font-medium text-ink">Ca tiếp theo</p>
            {nextShift ? (
              <div className="py-4">
                <p className="text-[13px] capitalize text-slate-500">{parseShiftDate(nextShift.starts_at).weekday}</p>
                <p className="mt-0.5 text-[clamp(1.75rem,2.4vw,2.125rem)] font-light leading-tight tracking-[-0.02em] text-ink tabular-nums">
                  {parseShiftDate(nextShift.starts_at).dateStr}
                </p>
                <p className="mt-1.5 text-[15px] text-brand tabular-nums">
                  {vnTime(nextShift.starts_at)} – {vnTime(nextShift.ends_at)}
                  <span className="text-slate-500"> · {getShiftDuration(nextShift.starts_at, nextShift.ends_at, nextShift.lunch_starts_at, nextShift.lunch_ends_at)}</span>
                </p>
              </div>
            ) : (
              <p className="py-4 text-sm text-slate-500">Không còn ca nào trong tháng đang xem.</p>
            )}
          </section>

          <section>
            <div className="flex items-baseline justify-between border-b border-slate-400 pb-3">
              <p className="text-[15px] font-medium text-ink">Lịch tháng</p>
              {pickedDay && (
                <button type="button" onClick={() => pickDay(pickedDay)} className="text-[12px] text-slate-500 underline underline-offset-4 hover:text-ink">
                  Bỏ chọn ngày
                </button>
              )}
            </div>
            <div className="mt-3 grid grid-cols-7 text-center text-[11px] text-slate-500">
              {shortDays.map((d) => (
                <span key={d} className="py-1">
                  {d}
                </span>
              ))}
            </div>
            <div className="grid grid-cols-7 text-center text-[13px]">
              {calendarCells.map((day, index) => {
                if (!day) return <span key={`empty-${index}`} />;
                const dayShifts = shiftsByDay.get(day) ?? [];
                const has = dayShifts.some((s) => !s.cancelled_at);
                const cancelledOnly = !has && dayShifts.length > 0;
                const selected = pickedDay === day;
                const isToday = day === today;
                return (
                  <button
                    key={day}
                    type="button"
                    disabled={dayShifts.length === 0}
                    onClick={() => pickDay(day)}
                    aria-pressed={selected}
                    title={dayShifts.length ? `${dayShifts.length} ca` : undefined}
                    className="group flex flex-col items-center gap-0.5 py-1.5 disabled:cursor-default cursor-pointer"
                  >
                    <span
                      className={`grid h-8 w-8 place-items-center rounded-full tabular-nums transition-colors ${
                        selected
                          ? 'bg-brand text-white'
                          : isToday
                            ? 'bg-ink text-white'
                            : has
                              ? 'text-ink group-hover:bg-slate-100'
                              : 'text-slate-400'
                      }`}
                    >
                      {Number(day.slice(8))}
                    </span>
                    <span
                      className={`h-1 w-1 rounded-full ${has ? 'bg-brand' : cancelledOnly ? 'bg-slate-300' : 'bg-transparent'}`}
                      aria-hidden="true"
                    />
                  </button>
                );
              })}
            </div>
            <p className="mt-3 text-xs leading-5 text-slate-500">Chấm xanh là ngày có ca. Chọn một ngày để xem riêng các ca của ngày đó.</p>
          </section>

          <section className="border-t border-border pt-4 text-[13px] leading-6 text-slate-600">
            <p className="flex items-center gap-2 text-ink">
              <Clock size={14} aria-hidden="true" />
              Giờ Việt Nam (UTC+7), định dạng 24 giờ
            </p>
            <p className="mt-1">Nghỉ 15 phút giữa các slot tư vấn.</p>
          </section>
        </aside>
      </div>
    </section>
  );
}
