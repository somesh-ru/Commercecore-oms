import React, { useEffect, useState, useCallback } from 'react';
import { Search, Eye } from 'lucide-react';
import { apiFetch, formatCurrency, formatDate } from '../../api/client';
import { useToast } from '../../context/ToastContext';
import { ResponsiveTable } from '../../components/ResponsiveTable';
import { StatusBadge } from '../../components/StatusBadge';
import { Modal } from '../../components/Modal';

export function AdminCustomersPage() {
  const { toast } = useToast();
  const [customers, setCustomers] = useState([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState(null);
  const [detailOrders, setDetailOrders] = useState([]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const qs = search.trim() ? `?search=${encodeURIComponent(search.trim())}` : '';
      const data = await apiFetch(`/customers${qs}`);
      setCustomers(data.customers || []);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setLoading(false);
    }
  }, [search]);

  useEffect(() => {
    const t = setTimeout(load, 150);
    return () => clearTimeout(t);
  }, [load]);

  const openCustomer = async (cust) => {
    setSelected(cust);
    setDetailOrders([]);
    try {
      const data = await apiFetch(`/customers/${cust._id}`);
      setDetailOrders(data.orders || []);
    } catch (err) {
      toast.error(err.message);
    }
  };

  const toggleStatus = async (cust) => {
    try {
      const res = await apiFetch(`/customers/${cust._id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ isActive: !cust.isActive }),
      });
      toast.success(res.message);
      load();
    } catch (err) {
      toast.error(err.message);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-[#0f1f3d] tracking-tight">Customer Directory</h1>
        <p className="text-sm text-slate-500">View customer profiles, purchase history, lifetime spend, and account status.</p>
      </div>

      <div className="bg-white rounded-xl border border-slate-200 p-4">
        <div className="relative max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search customers by name, email, or phone..."
            className="cc-input pl-9"
          />
        </div>
      </div>

      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        {loading ? (
          <div className="p-12 text-center text-sm text-slate-500">Loading customers...</div>
        ) : (
          <ResponsiveTable
            ariaLabel="Registered customers"
            rows={customers}
            columns={[
              {
                key: 'name',
                label: 'Customer',
                render: (c) => (
                  <div>
                    <p className="font-semibold text-[#0f1f3d]">{c.name}</p>
                    <p className="text-xs text-slate-400">{c.email}</p>
                  </div>
                ),
              },
              { key: 'phone', label: 'Phone', render: (c) => <span className="text-xs">{c.phone || '—'}</span> },
              {
                key: 'orders',
                label: 'Orders',
                align: 'center',
                render: (c) => <span className="font-bold text-[#0f1f3d]">{c.orderCount}</span>,
              },
              {
                key: 'spent',
                label: 'Total Spent',
                align: 'right',
                render: (c) => <span className="font-bold text-[#0f1f3d]">{formatCurrency(c.totalSpent)}</span>,
              },
              {
                key: 'lastOrder',
                label: 'Last Order',
                render: (c) => <span className="text-xs text-slate-500">{formatDate(c.lastOrderDate)}</span>,
              },
              {
                key: 'status',
                label: 'Status',
                align: 'center',
                render: (c) => <StatusBadge status={c.isActive ? 'Active' : 'Inactive'} />,
              },
              {
                key: 'actions',
                label: 'Actions',
                align: 'right',
                render: (c) => (
                  <div className="inline-flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => openCustomer(c)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-[#0f1f3d] hover:bg-slate-50 cursor-pointer"
                    >
                      <Eye className="w-3.5 h-3.5" /> Details
                    </button>
                    <button
                      type="button"
                      onClick={() => toggleStatus(c)}
                      className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                        c.isActive
                          ? 'text-rose-600 hover:bg-rose-50'
                          : 'text-emerald-700 hover:bg-emerald-50'
                      }`}
                    >
                      {c.isActive ? 'Deactivate' : 'Activate'}
                    </button>
                  </div>
                ),
              },
            ]}
          />
        )}
      </div>

      <Modal
        open={Boolean(selected)}
        onClose={() => setSelected(null)}
        title={selected?.name || 'Customer Details'}
        subtitle={selected?.email}
        size="lg"
      >
        {selected && (
          <div className="space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-sm">
              <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5">
                <p className="text-xs text-slate-400 font-semibold uppercase">Orders Placed</p>
                <p className="text-xl font-extrabold text-[#0f1f3d] mt-1">{selected.orderCount}</p>
              </div>
              <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5">
                <p className="text-xs text-slate-400 font-semibold uppercase">Lifetime Spend</p>
                <p className="text-xl font-extrabold text-[#0f1f3d] mt-1">{formatCurrency(selected.totalSpent)}</p>
              </div>
              <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5">
                <p className="text-xs text-slate-400 font-semibold uppercase">Location</p>
                <p className="text-sm font-semibold text-[#0f1f3d] mt-1">
                  {selected.address?.city ? `${selected.address.city}, ${selected.address.state}` : 'Not provided'}
                </p>
              </div>
            </div>

            <div>
              <h3 className="text-sm font-bold text-[#0f1f3d] mb-2">Order History</h3>
              <ResponsiveTable
                ariaLabel="Customer order history"
                rows={detailOrders}
                columns={[
                  { key: 'num', label: 'Order #', render: (o) => <span className="font-mono text-xs font-bold">{o.orderNumber}</span> },
                  { key: 'date', label: 'Date', render: (o) => <span className="text-xs">{formatDate(o.createdAt)}</span> },
                  { key: 'total', label: 'Total', align: 'right', render: (o) => formatCurrency(o.totalAmount) },
                  { key: 'status', label: 'Status', align: 'center', render: (o) => <StatusBadge status={o.status} /> },
                ]}
              />
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
