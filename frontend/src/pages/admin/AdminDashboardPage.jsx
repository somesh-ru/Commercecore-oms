import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  IndianRupee,
  ShoppingBag,
  Package,
  Users,
  Clock,
  AlertTriangle,
  ArrowUpRight,
  TrendingUp,
} from 'lucide-react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from 'recharts';
import { apiFetch, formatCurrency, formatCompactCurrency, formatDate } from '../../api/client';
import { useToast } from '../../context/ToastContext';
import { StatusBadge } from '../../components/StatusBadge';
import { ResponsiveTable } from '../../components/ResponsiveTable';
import { ProductImage } from '../../components/ProductImage';
import { AnimatedNumber } from '../../components/MotionPrimitives';

function KpiCard({ title, value, formatter, subtitle, icon: Icon, accent = 'mono', to }) {
  const accentStyles = {
    mono: 'bg-zinc-950 text-white',
    navy: 'bg-zinc-950 text-white',
    emerald: 'bg-emerald-50 text-emerald-700',
    amber: 'bg-amber-50 text-amber-700',
    rose: 'bg-rose-50 text-rose-700',
    blue: 'bg-zinc-100 text-zinc-800',
  };

  const inner = (
    <div className="bg-white rounded-2xl border border-zinc-200/80 p-5 shadow-[0_1px_2px_rgba(9,9,11,0.03)] hover:border-zinc-300 hover:shadow-sm transition-all duration-200 h-full flex flex-col justify-between">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">{title}</p>
          <p className="text-2xl font-bold text-zinc-950 mt-1.5 tracking-tight tabular-nums">
            {formatter ? <AnimatedNumber value={value} formatter={formatter} /> : <AnimatedNumber value={value} />}
          </p>
        </div>
        <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${accentStyles[accent] || accentStyles.mono}`}>
          <Icon className="w-5 h-5" />
        </div>
      </div>
      {subtitle && <p className="text-xs text-zinc-500 mt-3">{subtitle}</p>}
    </div>
  );

  return to ? <Link to={to}>{inner}</Link> : inner;
}

export function AdminDashboardPage() {
  const { toast } = useToast();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiFetch('/analytics/dashboard')
      .then(setData)
      .catch((err) => toast.error(err.message))
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="h-8 w-64 bg-slate-200 rounded" />
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="h-28 bg-white rounded-xl border border-slate-200" />
          ))}
        </div>
        <div className="h-72 bg-white rounded-xl border border-slate-200" />
      </div>
    );
  }

  if (!data) {
    return (
      <div className="bg-white rounded-xl border border-slate-200 p-8 text-center text-sm text-slate-500">
        Unable to load dashboard analytics.
      </div>
    );
  }

  const { kpis, monthlySales, categorySales, bestSellingProducts, lowStockProducts, recentOrders } = data;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-[#09090b] tracking-tight">Dashboard Overview</h1>
          <p className="text-sm text-slate-500">Real-time sales, order processing, and inventory intelligence.</p>
        </div>
        <div className="flex items-center gap-2">
          <Link
            to="/admin/orders"
            className="px-3.5 py-2 rounded-lg bg-[#18181b] hover:bg-[#27272a] text-white text-xs font-semibold transition"
          >
            Process Orders ({kpis.pendingOrders} Pending)
          </Link>
          <Link
            to="/admin/reports"
            className="px-3.5 py-2 rounded-lg bg-white border border-slate-200 hover:bg-slate-50 text-[#09090b] text-xs font-semibold transition"
          >
            View Reports
          </Link>
        </div>
      </div>

      {/* KPI Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
        <KpiCard
          title="Total Revenue"
          value={kpis.totalRevenue}
          formatter={formatCurrency}
          subtitle={`Avg. order value: ${formatCurrency(kpis.avgOrderValue)}`}
          icon={IndianRupee}
          accent="mono"
          to="/admin/reports"
        />
        <KpiCard
          title="Total Orders"
          value={kpis.totalOrders}
          subtitle={`${kpis.pendingOrders} awaiting processing`}
          icon={ShoppingBag}
          accent="blue"
          to="/admin/orders"
        />
        <KpiCard
          title="Pending Orders"
          value={kpis.pendingOrders}
          subtitle="Requires review & fulfillment"
          icon={Clock}
          accent="amber"
          to="/admin/orders"
        />
        <KpiCard
          title="Total Products"
          value={kpis.totalProducts}
          subtitle={`${kpis.outOfStockCount} currently out of stock`}
          icon={Package}
          accent="emerald"
          to="/admin/products"
        />
        <KpiCard
          title="Total Customers"
          value={kpis.totalCustomers}
          subtitle="Registered active accounts"
          icon={Users}
          accent="blue"
          to="/admin/customers"
        />
        <KpiCard
          title="Low-Stock Alerts"
          value={kpis.lowStockCount + kpis.outOfStockCount}
          subtitle={`${kpis.lowStockCount} low stock • ${kpis.outOfStockCount} out of stock`}
          icon={AlertTriangle}
          accent="rose"
          to="/admin/inventory"
        />
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-5">
        <section className="xl:col-span-2 bg-white rounded-xl border border-slate-200 p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-base font-bold text-[#09090b] flex items-center gap-2">
                <TrendingUp className="w-4 h-4 text-[#18181b]" />
                Monthly Sales Revenue
              </h2>
              <p className="text-xs text-slate-500">Completed &amp; active order revenue over the last 7 months</p>
            </div>
          </div>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={monthlySales} margin={{ top: 10, right: 16, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="navySalesFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#18181b" stopOpacity={0.14} />
                    <stop offset="95%" stopColor="#18181b" stopOpacity={0.01} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis dataKey="month" tick={{ fill: '#64748b', fontSize: 12 }} axisLine={false} tickLine={false} />
                <YAxis
                  tick={{ fill: '#64748b', fontSize: 12 }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(v) => formatCompactCurrency(v)}
                />
                <Tooltip
                  contentStyle={{ borderRadius: 10, borderColor: '#cbd5e1', fontSize: 12 }}
                  formatter={(value) => [formatCurrency(value), 'Revenue']}
                />
                <Area
                  type="monotone"
                  dataKey="revenue"
                  stroke="#18181b"
                  strokeWidth={2}
                  fill="url(#navySalesFill)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="bg-white rounded-xl border border-slate-200 p-5">
          <h2 className="text-base font-bold text-[#09090b] mb-1">Revenue by Category</h2>
          <p className="text-xs text-slate-500 mb-4">Cumulative item sales share</p>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={categorySales} layout="vertical" margin={{ top: 4, right: 18, left: 10, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" horizontal={false} />
                <XAxis type="number" tick={{ fill: '#64748b', fontSize: 11 }} tickFormatter={(v) => formatCompactCurrency(v)} />
                <YAxis
                  type="category"
                  dataKey="name"
                  width={100}
                  tick={{ fill: '#334155', fontSize: 11 }}
                />
                <Tooltip
                  contentStyle={{ borderRadius: 10, borderColor: '#cbd5e1', fontSize: 12 }}
                  formatter={(value) => [formatCurrency(value), 'Sales']}
                />
                <Bar dataKey="revenue" fill="#18181b" radius={[0, 6, 6, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>
      </div>

      {/* Best Sellers & Low Stock */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
        <section className="bg-white rounded-xl border border-slate-200 overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
            <h2 className="text-base font-bold text-[#09090b]">Best-Selling Products</h2>
            <Link to="/admin/products" className="text-xs font-semibold text-[#18181b] hover:underline flex items-center gap-0.5">
              All products <ArrowUpRight className="w-3.5 h-3.5" />
            </Link>
          </div>
          <div className="divide-y divide-slate-100">
            {bestSellingProducts.map((p) => (
              <div key={p._id} className="px-5 py-3 flex items-center gap-3.5 hover:bg-slate-50/70">
                <ProductImage src={p.imageUrl} alt={p.name} className="w-11 h-11 rounded-lg object-cover shrink-0" />
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-semibold text-[#09090b] truncate">{p.name}</p>
                  <p className="text-xs text-slate-500">
                    {p.category} &bull; <span className="font-mono">{p.sku}</span>
                  </p>
                </div>
                <div className="text-right shrink-0">
                  <p className="text-sm font-bold text-[#09090b]">{p.soldCount} sold</p>
                  <p className="text-xs text-slate-500">{formatCurrency(p.revenue)}</p>
                </div>
              </div>
            ))}
          </div>
        </section>

        <section className="bg-white rounded-xl border border-slate-200 overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
            <h2 className="text-base font-bold text-[#09090b] flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-600" />
              Low-Stock Alerts
            </h2>
            <Link to="/admin/inventory" className="text-xs font-semibold text-[#18181b] hover:underline flex items-center gap-0.5">
              Manage stock <ArrowUpRight className="w-3.5 h-3.5" />
            </Link>
          </div>
          {lowStockProducts.length === 0 ? (
            <p className="p-8 text-center text-sm text-slate-500">All products are adequately stocked.</p>
          ) : (
            <div className="divide-y divide-slate-100">
              {lowStockProducts.map((p) => (
                <div key={p._id} className="px-5 py-3 flex items-center justify-between gap-3 hover:bg-slate-50/70">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[#09090b] truncate">{p.name}</p>
                    <p className="text-xs text-slate-500 font-mono">
                      SKU: {p.sku} &bull; Reorder threshold: {p.lowStockThreshold}
                    </p>
                  </div>
                  <div className="flex items-center gap-2.5 shrink-0">
                    <span className={`text-sm font-extrabold ${p.stock === 0 ? 'text-rose-600' : 'text-amber-700'}`}>
                      {p.stock} left
                    </span>
                    <StatusBadge status={p.stockStatus} />
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Recent Orders */}
      <section className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
          <h2 className="text-base font-bold text-[#09090b]">Recent Orders</h2>
          <Link to="/admin/orders" className="text-xs font-semibold text-[#18181b] hover:underline flex items-center gap-0.5">
            View all orders <ArrowUpRight className="w-3.5 h-3.5" />
          </Link>
        </div>
        <ResponsiveTable
          ariaLabel="Recent customer orders"
          rows={recentOrders}
          columns={[
            {
              key: 'orderNumber',
              label: 'Order #',
              render: (r) => <span className="font-mono text-xs font-bold text-[#09090b]">{r.orderNumber}</span>,
            },
            {
              key: 'customer',
              label: 'Customer',
              render: (r) => (
                <div>
                  <p className="font-medium text-[#09090b]">{r.user?.name || r.shippingAddress?.fullName}</p>
                  <p className="text-xs text-slate-400">{r.user?.email}</p>
                </div>
              ),
            },
            {
              key: 'date',
              label: 'Date',
              render: (r) => <span className="text-xs text-slate-600">{formatDate(r.createdAt)}</span>,
            },
            {
              key: 'items',
              label: 'Items',
              align: 'center',
              render: (r) => r.items.reduce((s, it) => s + it.quantity, 0),
            },
            {
              key: 'totalAmount',
              label: 'Total',
              align: 'right',
              render: (r) => <span className="font-bold text-[#09090b]">{formatCurrency(r.totalAmount)}</span>,
            },
            {
              key: 'status',
              label: 'Status',
              align: 'center',
              render: (r) => <StatusBadge status={r.status} />,
            },
          ]}
        />
      </section>
    </div>
  );
}
