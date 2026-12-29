import React, { useEffect, useState, useCallback } from 'react';
import { Search, Eye } from 'lucide-react';
import { apiFetch, formatCurrency, formatDate } from '../../api/client';
import { useToast } from '../../context/ToastContext';
import { ResponsiveTable } from '../../components/ResponsiveTable';
import { StatusBadge } from '../../components/StatusBadge';
import { Modal } from '../../components/Modal';

const ORDER_STATUSES = ['Pending', 'Confirmed', 'Processing', 'Shipped', 'Delivered', 'Cancelled'];

export function AdminOrdersPage() {
  const { toast } = useToast();
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');

  const [selected, setSelected] = useState(null);
  const [nextStatus, setNextStatus] = useState('');
  const [trackingNumber, setTrackingNumber] = useState('');
  const [note, setNote] = useState('');
  const [updating, setUpdating] = useState(false);

  const loadOrders = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (statusFilter !== 'all') qs.set('status', statusFilter);
      if (search.trim()) qs.set('search', search.trim());
      const data = await apiFetch(`/orders?${qs.toString()}`);
      setOrders(data.orders || []);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setLoading(false);
    }
  }, [statusFilter, search]);

  useEffect(() => {
    const t = setTimeout(loadOrders, 150);
    return () => clearTimeout(t);
  }, [loadOrders]);

  const openOrder = (order) => {
    setSelected(order);
    setNextStatus(order.status);
    setTrackingNumber(order.trackingNumber || '');
    setNote('');
  };

  const handleUpdate = async (e) => {
    e.preventDefault();
    if (!selected) return;
    setUpdating(true);
    try {
      const res = await apiFetch(`/orders/${selected._id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({
          status: nextStatus,
          trackingNumber,
          note,
        }),
      });
      toast.success(res.message);
      setSelected(res.order);
      setNote('');
      loadOrders();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setUpdating(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-[#09090b] tracking-tight">Order Management</h1>
        <p className="text-sm text-slate-500">Review incoming orders, update fulfillment stages, and assign tracking IDs.</p>
      </div>

      {/* Status filter pills */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        {['all', ...ORDER_STATUSES].map((st) => (
          <button
            key={st}
            type="button"
            onClick={() => setStatusFilter(st)}
            className={`px-3.5 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap border transition cursor-pointer ${
              statusFilter === st
                ? 'bg-[#09090b] text-white border-[#09090b]'
                : 'bg-white text-slate-700 border-slate-200 hover:border-slate-300'
            }`}
          >
            {st === 'all' ? 'All Orders' : st}
          </button>
        ))}
      </div>

      <div className="bg-white rounded-xl border border-slate-200 p-4">
        <div className="relative max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search order number, tracking #, or recipient..."
            className="cc-input pl-9"
          />
        </div>
      </div>

      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        {loading ? (
          <div className="p-12 text-center text-sm text-slate-500">Loading orders...</div>
        ) : (
          <ResponsiveTable
            ariaLabel="All customer orders"
            rows={orders}
            columns={[
              {
                key: 'orderNumber',
                label: 'Order #',
                render: (o) => <span className="font-mono text-xs font-bold text-[#09090b]">{o.orderNumber}</span>,
              },
              {
                key: 'customer',
                label: 'Customer',
                render: (o) => (
                  <div>
                    <p className="font-semibold text-[#09090b]">{o.user?.name || o.shippingAddress?.fullName}</p>
                    <p className="text-xs text-slate-400">{o.user?.email}</p>
                  </div>
                ),
              },
              { key: 'date', label: 'Date', render: (o) => <span className="text-xs">{formatDate(o.createdAt)}</span> },
              {
                key: 'items',
                label: 'Items',
                align: 'center',
                render: (o) => o.items.reduce((s, it) => s + it.quantity, 0),
              },
              {
                key: 'total',
                label: 'Total',
                align: 'right',
                render: (o) => <span className="font-bold text-[#09090b]">{formatCurrency(o.totalAmount)}</span>,
              },
              {
                key: 'payment',
                label: 'Payment',
                align: 'center',
                render: (o) => <StatusBadge status={o.paymentStatus} />,
              },
              {
                key: 'status',
                label: 'Status',
                align: 'center',
                render: (o) => <StatusBadge status={o.status} />,
              },
              {
                key: 'actions',
                label: 'Manage',
                align: 'right',
                render: (o) => (
                  <button
                    type="button"
                    onClick={() => openOrder(o)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#09090b] hover:bg-[#18181b] text-white text-xs font-semibold cursor-pointer"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    Process
                  </button>
                ),
              },
            ]}
          />
        )}
      </div>

      <Modal
        open={Boolean(selected)}
        onClose={() => setSelected(null)}
        title={`Order ${selected?.orderNumber || ''}`}
        subtitle={selected ? `Placed ${formatDate(selected.createdAt, true)}` : ''}
        size="lg"
      >
        {selected && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
              <div className="rounded-xl bg-slate-50 border border-slate-200 p-4">
                <p className="text-xs font-semibold uppercase text-slate-400 mb-1.5">Customer &amp; Shipping</p>
                <p className="font-bold text-[#09090b]">{selected.shippingAddress?.fullName}</p>
                <p className="text-xs text-slate-600">{selected.user?.email} &bull; {selected.shippingAddress?.phone}</p>
                <p className="text-xs text-slate-600 mt-1">
                  {selected.shippingAddress?.street}, {selected.shippingAddress?.city},{' '}
                  {selected.shippingAddress?.state} {selected.shippingAddress?.postalCode}
                </p>
              </div>
              <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 space-y-1.5">
                <p className="text-xs font-semibold uppercase text-slate-400">Payment Summary</p>
                <div className="flex items-center justify-between text-xs">
                  <span>Method: <strong>{selected.payment?.method || 'Card'}</strong></span>
                  <StatusBadge status={selected.paymentStatus} />
                </div>
                <p className="text-xs text-slate-500 font-mono">TXN: {selected.payment?.transactionId || '—'}</p>
                <p className="text-base font-extrabold text-[#09090b] pt-1">
                  Total: {formatCurrency(selected.totalAmount)}
                </p>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 divide-y divide-slate-100">
              {selected.items.map((it, idx) => (
                <div key={idx} className="px-4 py-2.5 flex items-center justify-between text-sm">
                  <div>
                    <p className="font-semibold text-[#09090b]">{it.name}</p>
                    <p className="text-xs text-slate-400 font-mono">SKU: {it.sku} &bull; Qty: {it.quantity} &times; {formatCurrency(it.price)}</p>
                  </div>
                  <p className="font-bold text-[#09090b]">{formatCurrency(it.subtotal)}</p>
                </div>
              ))}
            </div>

            {/* Update Status Form */}
            <form onSubmit={handleUpdate} className="rounded-xl bg-blue-50/50 border border-blue-200 p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-[#09090b]">Update Fulfillment Status</h3>
                <StatusBadge status={selected.status} />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Order Status</label>
                  <select
                    value={nextStatus}
                    disabled={selected.status === 'Cancelled'}
                    onChange={(e) => setNextStatus(e.target.value)}
                    className="cc-input"
                  >
                    {ORDER_STATUSES.map((st) => (
                      <option key={st} value={st}>{st}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Tracking Number</label>
                  <input
                    value={trackingNumber}
                    disabled={selected.status === 'Cancelled'}
                    onChange={(e) => setTrackingNumber(e.target.value)}
                    placeholder="Auto-generated when Shipped"
                    className="cc-input font-mono"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Status Note (optional)</label>
                <input
                  value={note}
                  disabled={selected.status === 'Cancelled'}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Packed at Bengaluru warehouse..."
                  className="cc-input"
                />
              </div>
              {nextStatus === 'Cancelled' && selected.status !== 'Cancelled' && (
                <p className="text-xs font-semibold text-rose-700">
                  Cancelling this order will automatically restore all item quantities back to warehouse inventory.
                </p>
              )}
              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={updating || selected.status === 'Cancelled'}
                  className="px-4 py-2 rounded-lg bg-[#18181b] hover:bg-[#27272a] text-white text-sm font-semibold cursor-pointer disabled:opacity-50"
                >
                  {updating ? 'Updating...' : 'Save Order Status'}
                </button>
              </div>
            </form>
          </div>
        )}
      </Modal>
    </div>
  );
}
