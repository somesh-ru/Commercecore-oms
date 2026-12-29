import React, { useEffect, useState, useCallback } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import {
  Search,
  Clock,
  CheckCircle2,
  Package,
  Truck,
  Home,
  XCircle,
  MapPin,
  CreditCard,
  ArrowLeft,
} from 'lucide-react';
import { apiFetch, formatCurrency, formatDate } from '../../api/client';
import { useToast } from '../../context/ToastContext';
import { StatusBadge } from '../../components/StatusBadge';
import { ProductImage } from '../../components/ProductImage';

const STEPS = [
  { key: 'Pending', label: 'Pending', icon: Clock },
  { key: 'Confirmed', label: 'Confirmed', icon: CheckCircle2 },
  { key: 'Processing', label: 'Processing', icon: Package },
  { key: 'Shipped', label: 'Shipped', icon: Truck },
  { key: 'Delivered', label: 'Delivered', icon: Home },
];

export function OrderTrackingPage() {
  const { orderNumber: paramOrder } = useParams();
  const navigate = useNavigate();
  const { toast } = useToast();

  const [query, setQuery] = useState(paramOrder || '');
  const [order, setOrder] = useState(null);
  const [loading, setLoading] = useState(Boolean(paramOrder));
  const [error, setError] = useState('');

  const fetchOrder = useCallback(async (num) => {
    const clean = num.trim().toUpperCase();
    if (!clean) return;
    setLoading(true);
    setError('');
    try {
      const data = await apiFetch(`/orders/track/${encodeURIComponent(clean)}`);
      setOrder(data.order);
    } catch (err) {
      setOrder(null);
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (paramOrder) {
      setQuery(paramOrder);
      fetchOrder(paramOrder);
    }
  }, [paramOrder, fetchOrder]);

  const handleSearch = (e) => {
    e.preventDefault();
    if (!query.trim()) {
      toast.warning('Enter an order number to track.');
      return;
    }
    navigate(`/track/${query.trim().toUpperCase()}`);
  };

  const currentStepIdx = order ? STEPS.findIndex((s) => s.key === order.status) : -1;

  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link to="/orders" className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500 hover:text-[#09090b] mb-1">
            <ArrowLeft className="w-3.5 h-3.5" /> Back to My Orders
          </Link>
          <h1 className="text-2xl font-extrabold text-[#09090b] tracking-tight">Order Tracking</h1>
          <p className="text-sm text-slate-500">Enter your order number to view live fulfillment milestones.</p>
        </div>
      </div>

      {/* Search bar */}
      <form onSubmit={handleSearch} className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="e.g. ORD-2026-1007"
            aria-label="Order number"
            className="cc-input pl-9 font-mono uppercase"
          />
        </div>
        <button
          type="submit"
          className="px-6 py-2.5 rounded-lg bg-[#18181b] hover:bg-[#27272a] text-white text-sm font-semibold transition cursor-pointer shrink-0"
        >
          Track Order
        </button>
      </form>

      {loading && (
        <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center text-sm text-slate-500">
          Retrieving order status...
        </div>
      )}

      {error && !loading && (
        <div role="alert" className="bg-rose-50 border border-rose-200 rounded-2xl p-6 text-center text-sm text-rose-700 font-medium">
          {error}
        </div>
      )}

      {order && !loading && (
        <div className="space-y-5">
          {/* Header & Stepper */}
          <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs">
            <div className="flex flex-wrap items-start justify-between gap-4 pb-6 border-b border-slate-100">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">Order Reference</p>
                <h2 className="text-2xl font-extrabold font-mono text-[#09090b]">{order.orderNumber}</h2>
                <p className="text-xs text-slate-500 mt-1">Placed on {formatDate(order.createdAt, true)}</p>
              </div>
              <div className="text-right space-y-1.5">
                <StatusBadge status={order.status} />
                {order.trackingNumber && (
                  <p className="text-xs text-slate-600">
                    Carrier Tracking: <span className="font-mono font-semibold text-[#09090b]">{order.trackingNumber}</span>
                  </p>
                )}
              </div>
            </div>

            {order.status === 'Cancelled' ? (
              <div className="mt-6 rounded-xl bg-rose-50 border border-rose-200 p-4 flex items-center gap-3 text-rose-800">
                <XCircle className="w-6 h-6 shrink-0" />
                <div>
                  <p className="font-bold text-sm">Order Cancelled</p>
                  <p className="text-xs mt-0.5">
                    Stock was automatically restored to warehouse inventory and payment status is marked {order.paymentStatus}.
                  </p>
                </div>
              </div>
            ) : (
              <div className="mt-6 grid grid-cols-2 sm:grid-cols-5 gap-3">
                {STEPS.map((step, idx) => {
                  const Icon = step.icon;
                  const completed = idx <= currentStepIdx;
                  const active = idx === currentStepIdx;
                  return (
                    <div
                      key={step.key}
                      className={`rounded-xl border p-3 flex flex-col items-center text-center transition ${
                        active
                          ? 'border-[#18181b] bg-blue-50/70 ring-1 ring-[#18181b]'
                          : completed
                            ? 'border-emerald-200 bg-emerald-50/60'
                            : 'border-slate-200 bg-slate-50/50 opacity-60'
                      }`}
                    >
                      <div
                        className={`w-9 h-9 rounded-full flex items-center justify-center mb-2 ${
                          active
                            ? 'bg-[#18181b] text-white'
                            : completed
                              ? 'bg-emerald-600 text-white'
                              : 'bg-slate-200 text-slate-500'
                        }`}
                      >
                        <Icon className="w-4 h-4" />
                      </div>
                      <span className="text-xs font-bold text-[#09090b]">{step.label}</span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {/* Shipping */}
            <div className="bg-white rounded-2xl border border-slate-200 p-5">
              <h3 className="text-sm font-bold text-[#09090b] flex items-center gap-2 mb-3">
                <MapPin className="w-4 h-4 text-[#18181b]" /> Shipping Destination
              </h3>
              <div className="text-sm text-slate-600 space-y-0.5">
                <p className="font-semibold text-[#09090b]">{order.shippingAddress?.fullName}</p>
                <p>{order.shippingAddress?.street}</p>
                <p>
                  {order.shippingAddress?.city}, {order.shippingAddress?.state} - {order.shippingAddress?.postalCode}
                </p>
                <p>{order.shippingAddress?.country}</p>
                <p className="pt-1 text-xs text-slate-500">{order.shippingAddress?.phone}</p>
              </div>
            </div>

            {/* Payment */}
            <div className="bg-white rounded-2xl border border-slate-200 p-5">
              <h3 className="text-sm font-bold text-[#09090b] flex items-center gap-2 mb-3">
                <CreditCard className="w-4 h-4 text-[#18181b]" /> Payment Details
              </h3>
              <div className="text-sm space-y-1.5">
                <div className="flex justify-between">
                  <span className="text-slate-500">Status</span>
                  <StatusBadge status={order.paymentStatus} />
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Method</span>
                  <span className="font-semibold text-[#09090b]">
                    {order.payment?.method || 'Card'}
                    {order.payment?.cardLast4 ? ` •••• ${order.payment.cardLast4}` : ''}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Transaction ID</span>
                  <span className="font-mono text-xs text-slate-700">{order.payment?.transactionId || '—'}</span>
                </div>
                <div className="flex justify-between pt-2 border-t border-slate-100 font-bold text-[#09090b]">
                  <span>Total Amount</span>
                  <span>{formatCurrency(order.totalAmount)}</span>
                </div>
              </div>
            </div>
          </div>

          {/* Items */}
          <div className="bg-white rounded-2xl border border-slate-200 p-5">
            <h3 className="text-sm font-bold text-[#09090b] mb-3">Order Items</h3>
            <div className="divide-y divide-slate-100">
              {order.items.map((it, idx) => (
                <div key={idx} className="py-3 flex items-center gap-3.5">
                  <ProductImage src={it.imageUrl} alt={it.name} className="w-14 h-14 rounded-lg object-cover shrink-0" />
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-semibold text-[#09090b] truncate">{it.name}</p>
                    <p className="text-xs text-slate-500 font-mono">SKU: {it.sku} &bull; Qty: {it.quantity}</p>
                  </div>
                  <p className="text-sm font-bold text-[#09090b]">{formatCurrency(it.subtotal)}</p>
                </div>
              ))}
            </div>
          </div>

          {/* Timeline */}
          <div className="bg-white rounded-2xl border border-slate-200 p-5">
            <h3 className="text-sm font-bold text-[#09090b] mb-4">Fulfillment Activity Timeline</h3>
            <ol className="relative border-l border-slate-200 ml-2.5 space-y-5">
              {[...(order.statusHistory || [])].reverse().map((entry, idx) => (
                <li key={idx} className="ml-5">
                  <span className="absolute -left-1.5 w-3 h-3 rounded-full bg-[#18181b] ring-4 ring-white" />
                  <div className="flex flex-wrap items-center gap-2">
                    <StatusBadge status={entry.status} />
                    <span className="text-xs text-slate-400">{formatDate(entry.timestamp, true)}</span>
                  </div>
                  <p className="text-sm text-slate-700 mt-1">{entry.note}</p>
                </li>
              ))}
            </ol>
          </div>
        </div>
      )}
    </div>
  );
}
