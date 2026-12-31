import { dialogs } from '../app/notifications';
import type { Job } from '../types/domain';

const THREE_DAYS_MS = 3 * 24 * 60 * 60 * 1000;

export function upcomingJobDeadline(job: Pick<Job, 'validThrough'> | undefined, now = Date.now()) {
  const deadline = Date.parse(job?.validThrough ?? '');
  return deadline > now && deadline - now <= THREE_DAYS_MS ? deadline : null;
}

export async function confirmJobDeadline(job: Pick<Job, 'validThrough'> | undefined, isVietnamese: boolean) {
  const deadline = upcomingJobDeadline(job);
  if (deadline === null) return true;
  const formatted = new Intl.DateTimeFormat(isVietnamese ? 'vi-VN' : 'en-GB', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(deadline);
  return dialogs.confirm(isVietnamese
    ? `JD này còn tối đa 3 ngày trước khi hết hạn (hạn nộp: ${formatted}). Bạn có muốn tiếp tục không?`
    : `This job closes within 3 days (deadline: ${formatted}). Do you want to continue?`);
}
