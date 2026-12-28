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

const ORDER_PREVIEW = 4;

/** Cuối trang tư vấn: mua thêm lượt và bảng đơn đã mua (số lượt còn lại hiện ở đầu trang). */
export default function ConsultationOrders() {
  const { isVietnamese: vi } = useTranslation();
  const client = useQueryClient();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState('');
  const [showAll, setShowAll] = useState(false);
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
  const allOrders = orders.data ?? [];
  const visibleOrders = showAll ? allOrders : allOrders.slice(0, ORDER_PREVIEW);
  const heading = 'text-lg font-semibold tracking-[-0.01em] text-ink';

  return (
    <div className="space-y-14">
      <section id="buy-credits" aria-labelledby="consultation-packs-title" className="scroll-mt-6 border-t border-border pt-9">
        <div className="flex flex-wrap items-baseline justify-between gap-3">
          <h2 id="consultation-packs-title" className={heading}>{vi ? 'Mua thêm lượt' : 'Buy more credits'}</h2>
          <p className="text-[13px] text-slate-600">
            {vi ? 'Mỗi buổi Google Meet dùng 1 lượt, tối đa 60 phút' : 'Each Google Meet session uses 1 credit, up to 60 minutes'}
          </p>
        </div>
        {services.isPending && <p className="mt-4 text-sm text-slate-500">{vi ? 'Đang tải gói…' : 'Loading packs…'}</p>}
        {services.isSuccess && !packages.length && (
          <p className="mt-4 text-sm text-slate-500">
            {vi ? 'Chưa có lượt tư vấn đang mở bán.' : 'No session packs are currently on sale.'}
          </p>
        )}
        <ul className="mt-3 divide-y divide-border border-b border-border">
          {packages.map((service) => {
            const opening = purchase.isPending && purchase.variables?.id === service.id;
            return (
              <li key={service.id} className="grid grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-x-6 py-4">
                <div className="min-w-0">
                  <p className="truncate text-[15px] font-semibold text-ink" title={service.description || undefined}>
                    {service.display_name}
                  </p>
                  <p className="mt-0.5 text-xs text-slate-600">
                    {(service.sessions_count ?? 1) > 1
                      ? vi ? `${service.sessions_count} lượt · 30–60 phút mỗi lượt` : `${service.sessions_count} credits · 30–60 min each`
                      : vi ? '30–60 phút mỗi lượt' : '30–60 min per credit'}
                  </p>
                </div>
                <p className="text-[15px] font-semibold tabular-nums text-ink">{consultationMoney(service.price)}</p>
                <button
                  onClick={() => purchase.mutate(service)}
                  disabled={purchase.isPending || !!busy}
                  className="min-w-[4.5rem] rounded-full border border-slate-300 px-5 py-2 text-[13px] font-medium text-ink transition-colors hover:border-ink disabled:opacity-40"
                >
                  {opening ? (vi ? 'Đang mở…' : 'Opening…') : vi ? 'Mua' : 'Buy'}
                </button>
              </li>
            );
          })}
        </ul>
        <p className="mt-4 text-xs text-slate-600">{vi ? 'Thanh toán qua SePay.' : 'Paid via SePay.'}</p>
        {(services.error || error || purchase.error) && (
          <p role="alert" className="mt-3 text-sm text-danger">
            {error || purchase.error?.message || services.error?.message}
          </p>
        )}
      </section>

      <section aria-labelledby="consultation-orders-title" className="border-t border-border pt-9">
        <div className="flex flex-wrap items-baseline justify-between gap-3">
          <h2 id="consultation-orders-title" className={heading}>{vi ? 'Đơn đã mua' : 'Orders'}</h2>
          {orders.isSuccess && (
            <p className="text-[13px] text-slate-600">
              {allOrders.length} {vi ? 'đơn' : allOrders.length === 1 ? 'order' : 'orders'}
            </p>
          )}
        </div>
        {orders.isPending && <p className="mt-4 text-sm text-slate-500">{vi ? 'Đang tải đơn…' : 'Loading orders…'}</p>}
        {orders.error && <p role="alert" className="mt-4 text-sm text-danger">{orders.error.message}</p>}
        {orders.isSuccess && !allOrders.length && (
          <p className="mt-4 text-sm text-slate-500">
            {vi ? 'Bạn chưa mua lượt tư vấn.' : 'You have not purchased a session pack yet.'}
          </p>
        )}
        {allOrders.length > 0 && (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[40rem] text-left text-sm">
              <thead>
                <tr className="border-b border-border text-xs text-slate-600">
                  <th scope="col" className="py-2 pr-4 font-normal">{vi ? 'Gói' : 'Pack'}</th>
                  <th scope="col" className="py-2 pr-4 font-normal">{vi ? 'Số tiền' : 'Amount'}</th>
                  <th scope="col" className="py-2 pr-4 font-normal">{vi ? 'Ngày mua' : 'Purchased'}</th>
                  <th scope="col" className="py-2 pr-4 font-normal">{vi ? 'Trạng thái' : 'Status'}</th>
                  <th scope="col" className="py-2 text-right font-normal">{vi ? 'Lượt còn lại' : 'Credits left'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {visibleOrders.map((order) => (
                  <tr key={order.id} className="align-top">
                    <td className="py-3 pr-4">
                      <p className="font-medium text-ink">{order.service_name}</p>
                      {order.thread_id && (
                        <Link className="mt-0.5 inline-block text-xs text-brand hover:text-brand-800" to={'/candidate/consultations/' + order.thread_id}>
                          {vi ? 'Xem yêu cầu trước đây' : 'View previous request'}
                        </Link>
                      )}
                    </td>
                    <td className="py-3 pr-4 tabular-nums text-ink">{consultationMoney(order.amount)}</td>
                    <td className="py-3 pr-4 tabular-nums text-ink">{new Date(order.created_at).toLocaleDateString(locale, { day: '2-digit', month: '2-digit', year: 'numeric' })}</td>
                    <td className="py-3 pr-4">
                      <span className={statusTone[order.status] ?? 'text-slate-600'}>{labels[order.status] ?? order.status}</span>
                      {order.status === 'PENDING_PAYMENT' && (
                        <span className="ml-3 inline-flex gap-3 text-[13px]">
                          <button
                            disabled={!!busy || purchase.isPending}
                            onClick={() => void act(order.id, () => payConsultationOrder(order.payment_order_id))}
                            className="font-medium text-brand hover:text-brand-800 disabled:opacity-40"
                          >
                            {vi ? 'Thanh toán' : 'Pay'}
                          </button>
                          <button
                            disabled={!!busy || purchase.isPending}
                            onClick={() => void act(order.id, () => cancelConsultationOrder(order.id))}
                            className="text-slate-600 underline underline-offset-4 disabled:opacity-40"
                          >
                            {vi ? 'Hủy' : 'Cancel'}
                          </button>
                        </span>
                      )}
                    </td>
                    <td className="py-3 text-right font-semibold tabular-nums text-ink">
                      {order.is_session_pack && order.status === 'PAID'
                        ? `${order.sessions_remaining ?? 0}/${order.sessions_total ?? 1}`
                        : '–'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {allOrders.length > ORDER_PREVIEW && (
          <button
            type="button"
            onClick={() => setShowAll((value) => !value)}
            className="mt-4 text-[13px] font-medium text-brand hover:text-brand-800"
          >
            {showAll
              ? vi ? 'Thu gọn' : 'Show less'
              : vi ? `Xem tất cả ${allOrders.length} đơn` : `View all ${allOrders.length} orders`}
          </button>
        )}
      </section>
    </div>
  );
}
