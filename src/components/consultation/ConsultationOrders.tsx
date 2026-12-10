import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from '../../i18n';
import {
  cancelConsultationOrder,
  consultationMoney,
  createConsultationOrder,
  listConsultationOrders,
  listConsultationServices,
  payConsultationOrder,
  type ConsultationServiceItem,
} from '../../services/consultationCatalogService';

/** Cột phải trang tư vấn: lượt còn lại, mua thêm lượt và đơn đã mua. */
export default function ConsultationOrders() {
  const { isVietnamese: vi } = useTranslation();
  const client = useQueryClient();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState('');
  const orders = useQuery({
    queryKey: ['consultation-orders'],
    queryFn: listConsultationOrders,
    refetchInterval: 15_000,
  });
  const services = useQuery({
    queryKey: ['consultation-services'],
    queryFn: () => listConsultationServices(),
  });
  const packages = (services.data ?? []).filter(
    (service) => service.delivery_mode === 'LIVE' && service.is_session_pack,
  );
  const remaining = (orders.data ?? [])
    .filter((order) => order.is_session_pack && order.status === 'PAID')
    .reduce((sum, order) => sum + (order.sessions_remaining ?? 0), 0);
  const labels: Record<string, string> = vi
    ? {
        PENDING_PAYMENT: 'Chờ thanh toán',
        PAID: 'Đã thanh toán',
        COMPLETED: 'Hoàn tất',
        CANCELLED: 'Đã hủy',
      }
    : {
        PENDING_PAYMENT: 'Awaiting payment',
        PAID: 'Paid',
        COMPLETED: 'Completed',
        CANCELLED: 'Cancelled',
      };
  const statusTone: Record<string, string> = {
    PENDING_PAYMENT: 'text-danger',
    PAID: 'text-brand',
    COMPLETED: 'text-brand',
    CANCELLED: 'text-slate-500',
  };
  const purchase = useMutation({
    mutationFn: async (service: ConsultationServiceItem) => {
      const order = await createConsultationOrder(service.id);
      await client.invalidateQueries({ queryKey: ['consultation-orders'] });
      await payConsultationOrder(order.payment_order_id);
    },
  });
  async function act(id: string, action: () => Promise<unknown>) {
    setBusy(id);
    setError('');
    try {
      await action();
      await client.invalidateQueries({ queryKey: ['consultation-orders'] });
    } catch (e) {
      setError(
        e instanceof Error ? e.message : vi ? 'Không thể xử lý đơn.' : 'Unable to process the order.',
      );
    } finally {
      setBusy('');
    }
  }
  const locale = vi ? 'vi-VN' : 'en-GB';

  return (
    <aside className="space-y-9" aria-labelledby="consultation-packs-title">
      <section className="border-t border-slate-400 pt-3">
        <h2 id="consultation-packs-title" className="text-xs font-medium uppercase tracking-[0.08em] text-brand">
          {vi ? 'Lượt tư vấn' : 'Session credits'}
        </h2>
        <p className="mt-1 flex items-baseline gap-2">
          <span className="text-[clamp(3.5rem,5vw,4.5rem)] font-light leading-none tracking-[-0.04em] text-brand tabular-nums">
            {orders.isPending ? '–' : remaining}
          </span>
          <span className="text-[15px] text-slate-600">{vi ? 'lượt còn lại' : 'credits left'}</span>
        </p>
        <p className="mt-3 text-[13px] leading-6 text-slate-600">
          {vi
            ? 'Mỗi buổi Google Meet dùng 1 lượt, kéo dài tối đa 60 phút.'
            : 'Each Google Meet session uses one credit and lasts up to 60 minutes.'}
        </p>
      </section>

      <section>
        <h3 className="text-[15px] font-medium text-ink">{vi ? 'Mua thêm lượt' : 'Buy more credits'}</h3>
        {services.isPending && <p className="mt-3 text-sm text-slate-500">{vi ? 'Đang tải gói…' : 'Loading packs…'}</p>}
        {services.isSuccess && !packages.length && (
          <p className="mt-3 text-sm text-slate-500">
            {vi ? 'Chưa có lượt tư vấn đang mở bán.' : 'No session packs are currently on sale.'}
          </p>
        )}
        <ul className="mt-2 divide-y divide-border border-b border-border">
          {packages.map((service) => {
            const opening = purchase.isPending && purchase.variables?.id === service.id;
            return (
              <li key={service.id} className="grid grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-x-3 py-3">
                <div className="min-w-0">
                  <p className="truncate text-[15px] font-medium text-ink" title={service.description || undefined}>
                    {service.display_name}
                  </p>
                  <p className="text-xs text-slate-500">
                    {service.sessions_count ?? 1} {vi ? 'lượt · 30–60 phút mỗi lượt' : 'credits · 30–60 min each'}
                  </p>
                </div>
                <p className="text-[15px] tabular-nums text-ink">{consultationMoney(service.price)}</p>
                <button
                  onClick={() => purchase.mutate(service)}
                  disabled={purchase.isPending || !!busy}
                  className="rounded-full border border-slate-300 bg-white px-4 py-2 text-[13px] font-medium text-ink transition-colors hover:border-ink disabled:opacity-40"
                >
                  {opening ? (vi ? 'Đang mở…' : 'Opening…') : vi ? 'Mua' : 'Buy'}
                </button>
              </li>
            );
          })}
        </ul>
        <p className="mt-3 text-xs text-slate-500">{vi ? 'Thanh toán qua SePay.' : 'Paid via SePay.'}</p>
        {(services.error || orders.error || error || purchase.error) && (
          <p role="alert" className="mt-3 text-sm text-danger">
            {error || purchase.error?.message || services.error?.message || orders.error?.message}
          </p>
        )}
      </section>

      <section>
        <h3 className="text-[15px] font-medium text-ink">
          {vi ? 'Đơn đã mua' : 'Orders'}
          <span className="font-normal text-slate-500"> · {orders.data?.length ?? 0}</span>
        </h3>
        {orders.isPending && <p className="mt-3 text-sm text-slate-500">{vi ? 'Đang tải đơn…' : 'Loading orders…'}</p>}
        {orders.data?.length === 0 && (
          <p className="mt-3 text-sm text-slate-500">
            {vi ? 'Bạn chưa mua lượt tư vấn.' : 'You have not purchased a session pack yet.'}
          </p>
        )}
        <ul className="mt-2 divide-y divide-border border-b border-border">
          {orders.data?.map((order) => (
            <li key={order.id} className="flex items-start justify-between gap-3 py-3">
              <div className="min-w-0">
                <p className="text-sm text-ink">
                  {order.service_name} · <span className="tabular-nums">{consultationMoney(order.amount)}</span>
                </p>
                <p className="mt-0.5 text-xs text-slate-500">
                  {new Date(order.created_at).toLocaleDateString(locale)} ·{' '}
                  <span className={statusTone[order.status] ?? 'text-slate-500'}>{labels[order.status] ?? order.status}</span>
                </p>
                {order.thread_id && (
                  <Link
                    className="mt-1 inline-block text-xs text-brand underline underline-offset-4"
                    to={'/candidate/consultations/' + order.thread_id}
                  >
                    {vi ? 'Xem yêu cầu trước đây' : 'View previous request'}
                  </Link>
                )}
              </div>
              <div className="flex shrink-0 gap-3 text-[13px]">
                {order.status === 'PENDING_PAYMENT' && (
                  <>
                    <button
                      disabled={!!busy || purchase.isPending}
                      onClick={() => void act(order.id, () => payConsultationOrder(order.payment_order_id))}
                      className="text-brand underline underline-offset-4 disabled:opacity-40"
                    >
                      {vi ? 'Thanh toán' : 'Pay'}
                    </button>
                    <button
                      disabled={!!busy || purchase.isPending}
                      onClick={() => void act(order.id, () => cancelConsultationOrder(order.id))}
                      className="text-slate-500 underline underline-offset-4 disabled:opacity-40"
                    >
                      {vi ? 'Hủy' : 'Cancel'}
                    </button>
                  </>
                )}
                {order.is_session_pack && order.status === 'PAID' && (
                  <span className="tabular-nums text-brand">
                    {order.sessions_remaining ?? 0}/{order.sessions_total ?? 1} {vi ? 'lượt' : 'left'}
                  </span>
                )}
              </div>
            </li>
          ))}
        </ul>
      </section>
    </aside>
  );
}
