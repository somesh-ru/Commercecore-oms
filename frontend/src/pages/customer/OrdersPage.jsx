import React, { useEffect, useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { PackageCheck, Truck, XCircle, ArrowRight } from 'lucide-react';
import { apiFetch, formatCurrency, formatDate } from '../../api/client';
import { useToast } from '../../context/ToastContext';
import { StatusBadge } from '../../components/StatusBadge';
import { ConfirmDialog } from '../../components/ConfirmDialog';

export function OrdersPage() {
  const { toast } = useToast();
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [cancelTarget, setCancelTarget] = useState(null);
  const [cancelling, setCancelling] = useState(false);

  const loadOrders = useCallback(async () => {
    setLoading(true);
    try {
      const data = await apiFetch('/orders/my');
      setOrders(data.orders || []);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadOrders();
  }, [loadOrders]);

  const confirmCancel = async () => {
    if (!cancelTarget) return;
    setCancelling(true);
    try {
      const res = await apiFetch(`/orders/${cancelTarget._id}/cancel`, {
        method: 'POST',
        body: JSON.stringify({ reason: 'Cancelled by customer from My Orders page.' }),
      });
      toast.success(res.message);
      setCancelTarget(null);
      loadOrders();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setCancelling(false);
    }
  };

  if (loading) {
    return (
      <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center text-sm text-slate-500">
        Loading your order history...
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-[#0f1f3d] tracking-tight">My Orders</h1>
        <p className="text-sm text-slate-500">Review order history, payment receipts, and live fulfillment progress.</p>
      </div>

      {orders.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 py-16 px-4 text-center">
          <PackageCheck className="w-12 h-12 text-slate-300 mx-auto mb-3" />
          <h2 className="text-lg font-bold text-[#0f1f3d]">No orders placed yet</h2>
          <p className="text-sm text-slate-500 mt-1">Once you complete checkout, your orders will appear here.</p>
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 mt-4 px-5 py-2.5 rounded-lg bg-[#1e3a8a] text-white text-sm font-semibold"
          >
            Start Shopping <ArrowRight className="w-4 h-4" />
          </Link>
        </div>
      ) : (
        <div className="space-y-4">
          {orders.map((order) => (
            <div key={order._id} className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-xs">
              <div className="px-5 py-3.5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-5 text-xs">
                  <div>
                    <span className="text-slate-400 uppercase font-semibold block">Order #</span>
                    <span className="font-mono font-bold text-[#0f1f3d]">{order.orderNumber}</span>
                  </div>
                  <div>
                    <span className="text-slate-400 uppercase font-semibold block">Placed</span>
                    <span className="font-medium text-slate-700">{formatDate(order.createdAt)}</span>
                  </div>
                  <div>
                    <span className="text-slate-400 uppercase font-semibold block">Total</span>
                    <span className="font-bold text-[#0f1f3d]">{formatCurrency(order.totalAmount)}</span>
                  </div>
                  <div>
                    <span className="text-slate-400 uppercase font-semibold block">Payment</span>
                    <StatusBadge status={order.paymentStatus} />
                  </div>
                </div>
                <StatusBadge status={order.status} />
              </div>

              <div className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1.5">
                  {order.items.map((it, idx) => (
                    <p key={idx} className="text-sm text-slate-700">
                      <span className="font-semibold text-[#0f1f3d]">{it.quantity}&times;</span> {it.name}{' '}
                      <span className="text-xs text-slate-400 font-mono">({it.sku})</span>
                    </p>
                  ))}
                  {order.trackingNumber && (
                    <p className="text-xs text-blue-700 font-medium pt-1">
                      Tracking ID: <span className="font-mono font-semibold">{order.trackingNumber}</span>
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <Link
                    to={`/track/${order.orderNumber}`}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#0f1f3d] hover:bg-[#1e3a8a] text-white text-xs font-semibold transition"
                  >
                    <Truck className="w-3.5 h-3.5" />
                    Track Order
                  </Link>
                  {['Pending', 'Confirmed'].includes(order.status) && (
                    <button
                      type="button"
                      onClick={() => setCancelTarget(order)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-rose-200 text-rose-600 hover:bg-rose-50 text-xs font-semibold transition cursor-pointer"
                    >
                      <XCircle className="w-3.5 h-3.5" />
                      Cancel
                    </button>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      <ConfirmDialog
        open={Boolean(cancelTarget)}
        title="Cancel this order?"
        message={`Are you sure you want to cancel order ${cancelTarget?.orderNumber}? Reserved inventory will be automatically restored and any completed payment marked as refunded.`}
        confirmLabel="Yes, cancel order"
        cancelLabel="Keep order"
        destructive
        loading={cancelling}
        onConfirm={confirmCancel}
        onClose={() => setCancelTarget(null)}
      />
    </div>
  );
}
