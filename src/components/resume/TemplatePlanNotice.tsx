import { Link } from 'react-router-dom';
import type { CvTemplate } from '../../services/candidateService';

export function TemplatePlanNotice({ template, vi }: { template: CvTemplate; vi: boolean }) {
  const plans = template.allowedTierCodes.join(', ');
  return (
    <div role="status" className="rounded-lg border border-border bg-surface px-4 py-3 text-sm text-ink">
      <p>{vi
        ? `Gói hiện tại chưa cho phép dùng mẫu “${template.name}”. Gói được dùng: ${plans}.`
        : `Your current plan does not include “${template.name}”. Eligible plans: ${plans}.`}</p>
      <Link to="/candidate/subscription" className="mt-1 inline-block text-brand underline">
        {vi ? 'Xem gói đăng ký' : 'View subscription plans'}
      </Link>
    </div>
  );
}

export function TemplatePlanBadge({ vi }: { vi: boolean }) {
  return <span className="text-xs text-slate-600" title={vi ? 'Yêu cầu gói trả phí' : 'Paid plan required'}>
    <span aria-hidden="true">👑</span> {vi ? 'Gói trả phí' : 'Paid plan'}
  </span>;
}

/** Shown on a template the candidate's current plan cannot use (paid or not). */
export function TemplateLockBadge({ template, vi }: { template: CvTemplate; vi: boolean }) {
  if (template.canUse) return null;
  if (template.requiresPaidPlan) return <TemplatePlanBadge vi={vi} />;
  return <span className="text-xs text-slate-600" title={vi ? 'Mẫu không thuộc gói hiện tại' : 'Not included in your plan'}>
    <span aria-hidden="true">🔒</span> {vi ? 'Không thuộc gói của bạn' : 'Not in your plan'}
  </span>;
}
