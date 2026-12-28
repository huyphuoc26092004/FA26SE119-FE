import { useState, type ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { apiClient } from '../../services/apiClient';
import { getMonitoring } from '../../services/adminService';
import { num, obj, rows, str, type ApiRow } from '../../services/candidateMappers';
import { useAuthStore } from '../../stores/authStore';
import { getManagerFeedback } from '../../services/managerService';
import { OperationalPagination } from '../../components/admin/OperationalTable';
import { Note } from '../../components/admin/AdminKit';
import { OpsHeadline, opsSectionTitle } from '../../components/admin/OpsKit';

type Metric = { label: string; value: number; link: string; to: string };

/** Nhóm số liệu: tiêu đề + chú thích phải, các cột kẻ xanh phía trên. */
function MetricGroup({ title, meta, items, loading }: { title: string; meta: ReactNode; items: Metric[]; loading: boolean }) {
  return (
    <section>
      <div className="flex flex-wrap items-baseline justify-between gap-4 pb-[clamp(1rem,2vw,1.5rem)]">
        <h2 className={opsSectionTitle}>{title}</h2>
        <span className="text-[14px] text-slate-600">{meta}</span>
      </div>
      <div className="grid gap-x-[clamp(1.5rem,3vw,3rem)] gap-y-8 sm:grid-cols-2 lg:grid-cols-3">
        {items.map((item) => (
          <article key={item.label} className="min-w-0 border-t-2 border-brand pt-[clamp(1rem,2vw,1.5rem)]">
            <h3 className="text-[15px] text-slate-600">{item.label}</h3>
            <p className="mt-3 truncate text-[clamp(2.25rem,3.6vw,3.25rem)] font-semibold leading-none tracking-[-0.03em] tabular-nums text-ink">
              {loading ? '–' : item.value.toLocaleString('vi-VN')}
            </p>
            <Link to={item.to} className="mt-5 inline-block text-[15px] font-semibold text-brand transition-colors hover:text-brand-800">
              {item.link}
            </Link>
          </article>
        ))}
      </div>
    </section>
  );
}

export default function OperationsReportsPage({ mode = 'dashboard' }: { mode?: 'dashboard' | 'analytics' | 'feedback' }) {
  const manager = useAuthStore((state) => state.role === 'MANAGER');
  const base = manager ? '/manager' : '/admin';
  const feedback = mode === 'feedback';
  const [offset, setOffset] = useState(0);
  const data = useQuery({
    queryKey: ['operations-report', mode, manager, offset],
    queryFn: async () => feedback ? (manager ? getManagerFeedback(offset) : getMonitoring('feedback')) : (await apiClient.get<ApiRow>('/admin/dashboard')).data,
    refetchInterval: 60_000,
  });

  if (feedback) {
    return (
      <main className="space-y-7">
        <h1 className="text-3xl font-medium">Ý kiến phản hồi</h1>
        <p className="text-sm text-slate-600">Phản hồi từ matching, trợ lý AI và đánh giá tư vấn.</p>
        {data.isPending && <p>Đang tải dữ liệu…</p>}
        {data.error && <p role="alert" className="text-danger">{data.error.message}</p>}
        {data.isSuccess && (
          <div className="space-y-4">
            {!rows(data.data).length && <p>Chưa có phản hồi.</p>}
            {rows(data.data).map((item) => (
              <article key={`${str(item.source)}-${str(item.id)}`} className="space-y-2 border-b border-border py-4">
                <p className="font-medium">{str(item.source)} · {item.rating == null ? 'Chưa chấm điểm' : `${num(item.rating)}/5`}</p>
                <p className="whitespace-pre-wrap">{str(item.feedback_text) || 'Không có mô tả.'}</p>
                <p className="text-xs text-slate-500">{new Date(str(item.created_at)).toLocaleString('vi-VN')}</p>
              </article>
            ))}
            {manager && <OperationalPagination offset={offset} count={rows(data.data).length} busy={data.isFetching} onChange={setOffset} />}
          </div>
        )}
      </main>
    );
  }

  const overview = obj(data.data);
  const usage = obj(overview.aiUsage);
  const revenue = rows(overview.revenue);
  const loading = data.isPending;

  const activity: Metric[] = [
    { label: 'Người dùng', value: num(overview.users), link: 'Xem người dùng', to: `${base}/users` },
    { label: 'Gói đang hoạt động', value: num(overview.activeSubscriptions), link: 'Xem gói dịch vụ', to: `${base}/subscriptions` },
    { label: 'Phiếu hỗ trợ đang mở', value: num(overview.openSupportTickets), link: 'Mở phiếu hỗ trợ', to: `${base}/support` },
  ];
  const aiAndPayments: Metric[] = [
    { label: 'Lượt gọi AI trong tháng', value: num(usage.requests), link: 'Xem lượt gọi AI', to: `${base}/logs?tab=ai-usage` },
    { label: 'Token AI trong tháng', value: num(usage.total_tokens), link: 'Xem cấu hình AI', to: `${base}/ai` },
    ...(revenue.length
      ? revenue.map((item) => ({
          label: `Tổng thanh toán hoàn tất (${str(item.currency) || 'VND'})`,
          value: num(item.amount),
          link: 'Xem lịch sử thanh toán',
          to: `${base}/payments`,
        }))
      : [{ label: 'Tổng thanh toán hoàn tất (VND)', value: 0, link: 'Xem lịch sử thanh toán', to: `${base}/payments` }]),
  ];

  return (
    <div className="space-y-[clamp(2.5rem,4.5vw,3.75rem)]">
      <OpsHeadline
        eyebrow="Vận hành"
        line1={mode === 'analytics' ? 'Phân tích & thống kê.' : 'Bảng điều khiển.'}
        line2="Số liệu toàn hệ thống."
      />
      {data.error && <Note tone="danger">Không tải được số liệu: {data.error.message}</Note>}
      <MetricGroup title="Hoạt động" meta="Tổng hợp từ dữ liệu hệ thống" items={activity} loading={loading} />
      <MetricGroup title="AI và thanh toán" meta="Số liệu AI tính từ đầu tháng này" items={aiAndPayments} loading={loading} />
    </div>
  );
}
