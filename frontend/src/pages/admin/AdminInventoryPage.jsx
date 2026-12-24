import React, { useEffect, useState, useCallback } from 'react';
import { Boxes, AlertTriangle, ArrowUpDown, History, PackageCheck } from 'lucide-react';
import { apiFetch, formatCurrency, formatDate } from '../../api/client';
import { useToast } from '../../context/ToastContext';
import { ResponsiveTable } from '../../components/ResponsiveTable';
import { StatusBadge } from '../../components/StatusBadge';
import { Modal } from '../../components/Modal';

export function AdminInventoryPage() {
  const { toast } = useToast();
  const [summary, setSummary] = useState(null);
  const [products, setProducts] = useState([]);
  const [transactions, setTransactions] = useState([]);
  const [tab, setTab] = useState('levels');
  const [txnFilter, setTxnFilter] = useState('all');
  const [loading, setLoading] = useState(true);

  const [adjustTarget, setAdjustTarget] = useState(null);
  const [adjustType, setAdjustType] = useState('restock');
  const [adjustQty, setAdjustQty] = useState('10');
  const [adjustReason, setAdjustReason] = useState('');
  const [adjusting, setAdjusting] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [invRes, txnRes] = await Promise.all([
        apiFetch('/inventory/summary'),
        apiFetch(`/inventory/transactions?type=${txnFilter}`),
      ]);
      setSummary(invRes.summary);
      setProducts(invRes.products || []);
      setTransactions(txnRes.transactions || []);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setLoading(false);
    }
  }, [txnFilter]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const openAdjust = (prod, defaultType = 'restock') => {
    setAdjustTarget(prod);
    setAdjustType(defaultType);
    setAdjustQty(defaultType === 'restock' ? '15' : '1');
    setAdjustReason(defaultType === 'restock' ? 'Supplier purchase order received' : '');
  };

  const handleAdjustSubmit = async (e) => {
    e.preventDefault();
    if (!adjustTarget) return;
    const raw = parseInt(adjustQty, 10);
    if (Number.isNaN(raw) || raw === 0) {
      toast.error('Enter a non-zero whole number.');
      return;
    }
    const finalChange = adjustType === 'damaged_return' ? -Math.abs(raw) : raw;

    setAdjusting(true);
    try {
      const res = await apiFetch('/inventory/adjust', {
        method: 'POST',
        body: JSON.stringify({
          productId: adjustTarget._id,
          type: adjustType,
          quantityChange: finalChange,
          reason: adjustReason.trim() || 'Manual stock update',
        }),
      });
      toast.success(res.message);
      setAdjustTarget(null);
      loadData();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setAdjusting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-[#0f1f3d] tracking-tight">Inventory Management</h1>
        <p className="text-sm text-slate-500">Monitor stock levels, clear low-stock alerts, adjust quantities, and audit every movement.</p>
      </div>

      {summary && (
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          <div className="bg-white rounded-xl border border-slate-200 p-4">
            <p className="text-xs font-semibold uppercase text-slate-500">Total Units in Stock</p>
            <p className="text-2xl font-extrabold text-[#0f1f3d] mt-1">{summary.totalUnits}</p>
            <p className="text-xs text-slate-400 mt-1">Across {summary.totalProducts} SKUs</p>
          </div>
          <div className="bg-white rounded-xl border border-slate-200 p-4">
            <p className="text-xs font-semibold uppercase text-slate-500">Retail Stock Value</p>
            <p className="text-2xl font-extrabold text-[#0f1f3d] mt-1">{formatCurrency(summary.retailValue)}</p>
            <p className="text-xs text-slate-400 mt-1">Cost basis: {formatCurrency(summary.totalInventoryValue)}</p>
          </div>
          <div className="bg-amber-50 rounded-xl border border-amber-200 p-4">
            <p className="text-xs font-semibold uppercase text-amber-800 flex items-center gap-1.5">
              <AlertTriangle className="w-3.5 h-3.5" /> Low Stock
            </p>
            <p className="text-2xl font-extrabold text-amber-900 mt-1">{summary.lowStockCount}</p>
            <p className="text-xs text-amber-700 mt-1">At or below reorder threshold</p>
          </div>
          <div className="bg-rose-50 rounded-xl border border-rose-200 p-4">
            <p className="text-xs font-semibold uppercase text-rose-800">Out of Stock</p>
            <p className="text-2xl font-extrabold text-rose-900 mt-1">{summary.outOfStockCount}</p>
            <p className="text-xs text-rose-700 mt-1">Unavailable to customers</p>
          </div>
        </div>
      )}

      {/* Tabs */}
      <div className="flex items-center gap-2 border-b border-slate-200">
        <button
          type="button"
          onClick={() => setTab('levels')}
          className={`flex items-center gap-2 px-4 py-2.5 text-sm font-semibold border-b-2 transition cursor-pointer ${
            tab === 'levels'
              ? 'border-[#1e3a8a] text-[#1e3a8a]'
              : 'border-transparent text-slate-500 hover:text-[#0f1f3d]'
          }`}
        >
          <Boxes className="w-4 h-4" /> Stock Levels
        </button>
        <button
          type="button"
          onClick={() => setTab('history')}
          className={`flex items-center gap-2 px-4 py-2.5 text-sm font-semibold border-b-2 transition cursor-pointer ${
            tab === 'history'
              ? 'border-[#1e3a8a] text-[#1e3a8a]'
              : 'border-transparent text-slate-500 hover:text-[#0f1f3d]'
          }`}
        >
          <History className="w-4 h-4" /> Transaction History
        </button>
      </div>

      {tab === 'levels' ? (
        <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
          {loading ? (
            <div className="p-12 text-center text-sm text-slate-500">Loading inventory levels...</div>
          ) : (
            <ResponsiveTable
              ariaLabel="Warehouse stock levels"
              rows={products}
              columns={[
                {
                  key: 'product',
                  label: 'Product',
                  render: (p) => (
                    <div>
                      <p className="font-semibold text-[#0f1f3d]">{p.name}</p>
                      <p className="text-xs text-slate-400 font-mono">{p.sku}</p>
                    </div>
                  ),
                },
                { key: 'category', label: 'Category', render: (p) => p.category?.name || '—' },
                {
                  key: 'stock',
                  label: 'Available',
                  align: 'center',
                  render: (p) => (
                    <span className={`text-base font-extrabold ${p.stock === 0 ? 'text-rose-600' : p.stock <= p.lowStockThreshold ? 'text-amber-700' : 'text-[#0f1f3d]'}`}>
                      {p.stock}
                    </span>
                  ),
                },
                {
                  key: 'threshold',
                  label: 'Reorder At',
                  align: 'center',
                  render: (p) => <span className="text-xs text-slate-500">{p.lowStockThreshold}</span>,
                },
                {
                  key: 'status',
                  label: 'Status',
                  align: 'center',
                  render: (p) => <StatusBadge status={p.stockStatus} />,
                },
                {
                  key: 'value',
                  label: 'Retail Value',
                  align: 'right',
                  render: (p) => formatCurrency(p.stock * p.price),
                },
                {
                  key: 'actions',
                  label: 'Update',
                  align: 'right',
                  render: (p) => (
                    <button
                      type="button"
                      onClick={() => openAdjust(p, 'restock')}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0f1f3d] hover:bg-[#1e3a8a] text-white text-xs font-semibold cursor-pointer"
                    >
                      <ArrowUpDown className="w-3.5 h-3.5" />
                      Adjust Stock
                    </button>
                  ),
                },
              ]}
            />
          )}
        </div>
      ) : (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            {[
              { id: 'all', label: 'All Movements' },
              { id: 'restock', label: 'Restocks' },
              { id: 'order_deduction', label: 'Order Deductions' },
              { id: 'order_cancellation_restore', label: 'Cancellation Restores' },
              { id: 'manual_adjustment', label: 'Manual Adjustments' },
              { id: 'damaged_return', label: 'Damaged / Write-offs' },
            ].map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setTxnFilter(f.id)}
                className={`px-3 py-1.5 rounded-full text-xs font-semibold border cursor-pointer ${
                  txnFilter === f.id
                    ? 'bg-[#0f1f3d] text-white border-[#0f1f3d]'
                    : 'bg-white text-slate-600 border-slate-200'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
            <ResponsiveTable
              ariaLabel="Inventory transaction ledger"
              rows={transactions}
              columns={[
                {
                  key: 'date',
                  label: 'Timestamp',
                  render: (t) => <span className="text-xs text-slate-600">{formatDate(t.createdAt, true)}</span>,
                },
                {
                  key: 'product',
                  label: 'Product',
                  render: (t) => (
                    <div>
                      <p className="font-semibold text-[#0f1f3d] text-xs sm:text-sm">{t.productName}</p>
                      <p className="text-[11px] font-mono text-slate-400">{t.sku}</p>
                    </div>
                  ),
                },
                {
                  key: 'type',
                  label: 'Type',
                  render: (t) => (
                    <span className="text-xs font-semibold px-2 py-0.5 rounded bg-slate-100 text-slate-700 capitalize">
                      {t.type.replace(/_/g, ' ')}
                    </span>
                  ),
                },
                {
                  key: 'change',
                  label: 'Change',
                  align: 'center',
                  render: (t) => (
                    <span className={`font-extrabold ${t.quantityChange >= 0 ? 'text-emerald-700' : 'text-rose-600'}`}>
                      {t.quantityChange >= 0 ? `+${t.quantityChange}` : t.quantityChange}
                    </span>
                  ),
                },
                {
                  key: 'balance',
                  label: 'Prev → New',
                  align: 'center',
                  render: (t) => <span className="font-mono text-xs">{t.previousStock} &rarr; {t.newStock}</span>,
                },
                {
                  key: 'reason',
                  label: 'Reason / Reference',
                  render: (t) => (
                    <span className="text-xs text-slate-600">
                      {t.referenceOrderNumber ? <strong className="font-mono mr-1">[{t.referenceOrderNumber}]</strong> : null}
                      {t.reason}
                    </span>
                  ),
                },
              ]}
            />
          </div>
        </div>
      )}

      <Modal
        open={Boolean(adjustTarget)}
        onClose={() => setAdjustTarget(null)}
        title={`Adjust Stock — ${adjustTarget?.sku || ''}`}
        subtitle={adjustTarget?.name}
        size="sm"
      >
        <form onSubmit={handleAdjustSubmit} className="space-y-4">
          <div className="rounded-lg bg-slate-50 border border-slate-200 p-3 flex items-center justify-between text-sm">
            <span className="text-slate-600 flex items-center gap-1.5">
              <PackageCheck className="w-4 h-4 text-[#1e3a8a]" /> Current Available Stock
            </span>
            <span className="font-extrabold text-[#0f1f3d]">{adjustTarget?.stock} units</span>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Adjustment Type</label>
            <select
              value={adjustType}
              onChange={(e) => setAdjustType(e.target.value)}
              className="cc-input"
            >
              <option value="restock">Restock (Add units)</option>
              <option value="manual_adjustment">Manual Adjustment (+/- units)</option>
              <option value="damaged_return">Damaged / Write-off (Subtract units)</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Quantity {adjustType === 'manual_adjustment' ? '(use - to subtract)' : ''}
            </label>
            <input
              type="number"
              required
              step="1"
              value={adjustQty}
              onChange={(e) => setAdjustQty(e.target.value)}
              className="cc-input"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Reason *</label>
            <input
              required
              value={adjustReason}
              onChange={(e) => setAdjustReason(e.target.value)}
              placeholder="e.g. PO #842 received, cycle count correction"
              className="cc-input"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
            <button
              type="button"
              onClick={() => setAdjustTarget(null)}
              className="px-4 py-2 rounded-lg border border-slate-300 text-sm font-medium cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={adjusting}
              className="px-4 py-2 rounded-lg bg-[#1e3a8a] text-white text-sm font-semibold cursor-pointer disabled:opacity-60"
            >
              {adjusting ? 'Updating...' : 'Apply Adjustment'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
