import React, { useEffect, useState, useCallback } from 'react';
import { Download, BarChart3, Boxes } from 'lucide-react';
import { apiFetch, formatCurrency, formatDate, exportToCSV } from '../../api/client';
import { useToast } from '../../context/ToastContext';
import { ResponsiveTable } from '../../components/ResponsiveTable';
import { StatusBadge } from '../../components/StatusBadge';

export function AdminReportsPage() {
  const { toast } = useToast();
  const [tab, setTab] = useState('sales');

  // Sales Report State
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [salesReport, setSalesReport] = useState({ summary: {}, rows: [] });

  // Inventory Report State
  const [stockStatus, setStockStatus] = useState('all');
  const [invReport, setInvReport] = useState({ summary: {}, rows: [] });
  const [loading, setLoading] = useState(true);

  const loadSales = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (startDate) qs.set('startDate', startDate);
      if (endDate) qs.set('endDate', endDate);
      const data = await apiFetch(`/reports/sales?${qs.toString()}`);
      setSalesReport(data);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setLoading(false);
    }
  }, [startDate, endDate]);

  const loadInventory = useCallback(async () => {
    setLoading(true);
    try {
      const data = await apiFetch(`/reports/inventory?status=${stockStatus}`);
      setInvReport(data);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setLoading(false);
    }
  }, [stockStatus]);

  useEffect(() => {
    if (tab === 'sales') loadSales();
    else loadInventory();
  }, [tab, loadSales, loadInventory]);

  const downloadSalesCSV = () => {
    exportToCSV(
      `commercecore-sales-report-${new Date().toISOString().slice(0, 10)}.csv`,
      [
        { label: 'Order Number', value: (r) => r.orderNumber },
        { label: 'Date', value: (r) => formatDate(r.date) },
        { label: 'Customer', value: (r) => r.customerName },
        { label: 'Email', value: (r) => r.customerEmail },
        { label: 'Items', value: (r) => r.itemCount },
        { label: 'Subtotal (INR)', value: (r) => r.subtotal.toFixed(2) },
        { label: 'GST 18% (INR)', value: (r) => r.tax.toFixed(2) },
        { label: 'Shipping (INR)', value: (r) => r.shippingCost.toFixed(2) },
        { label: 'Total (INR)', value: (r) => r.totalAmount.toFixed(2) },
        { label: 'Payment Method', value: (r) => r.paymentMethod },
        { label: 'Payment Status', value: (r) => r.paymentStatus },
        { label: 'Order Status', value: (r) => r.status },
      ],
      salesReport.rows
    );
    toast.success('Sales report CSV exported.');
  };

  const downloadInvCSV = () => {
    exportToCSV(
      `commercecore-inventory-report-${new Date().toISOString().slice(0, 10)}.csv`,
      [
        { label: 'SKU', value: (r) => r.sku },
        { label: 'Product Name', value: (r) => r.name },
        { label: 'Category', value: (r) => r.category },
        { label: 'Unit Price (INR)', value: (r) => r.price.toFixed(2) },
        { label: 'Unit Cost (INR)', value: (r) => r.costPrice.toFixed(2) },
        { label: 'Stock Qty', value: (r) => r.stock },
        { label: 'Low Stock Threshold', value: (r) => r.lowStockThreshold },
        { label: 'Units Sold', value: (r) => r.soldCount },
        { label: 'Status', value: (r) => r.stockStatus },
        { label: 'Cost Value (INR)', value: (r) => r.costValue.toFixed(2) },
        { label: 'Retail Value (INR)', value: (r) => r.retailValue.toFixed(2) },
      ],
      invReport.rows
    );
    toast.success('Inventory report CSV exported.');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-[#09090b] tracking-tight">Sales &amp; Inventory Reports</h1>
          <p className="text-sm text-slate-500">Export real-time financial and warehouse stock availability reports.</p>
        </div>
        <button
          type="button"
          onClick={tab === 'sales' ? downloadSalesCSV : downloadInvCSV}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#09090b] hover:bg-[#18181b] text-white text-sm font-semibold transition cursor-pointer"
        >
          <Download className="w-4 h-4" />
          Export CSV
        </button>
      </div>

      <div className="flex items-center gap-2 border-b border-slate-200">
        <button
          type="button"
          onClick={() => setTab('sales')}
          className={`flex items-center gap-2 px-4 py-2.5 text-sm font-semibold border-b-2 cursor-pointer ${
            tab === 'sales' ? 'border-[#18181b] text-[#18181b]' : 'border-transparent text-slate-500'
          }`}
        >
          <BarChart3 className="w-4 h-4" /> Sales Report
        </button>
        <button
          type="button"
          onClick={() => setTab('inventory')}
          className={`flex items-center gap-2 px-4 py-2.5 text-sm font-semibold border-b-2 cursor-pointer ${
            tab === 'inventory' ? 'border-[#18181b] text-[#18181b]' : 'border-transparent text-slate-500'
          }`}
        >
          <Boxes className="w-4 h-4" /> Stock Availability Report
        </button>
      </div>

      {tab === 'sales' ? (
        <div className="space-y-5">
          <div className="bg-white rounded-xl border border-slate-200 p-4 flex flex-wrap items-end gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Start Date</label>
              <input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} className="cc-input" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">End Date</label>
              <input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} className="cc-input" />
            </div>
            {(startDate || endDate) && (
              <button
                type="button"
                onClick={() => { setStartDate(''); setEndDate(''); }}
                className="px-3 py-2 text-xs font-semibold text-[#18181b] hover:bg-blue-50 rounded-lg cursor-pointer"
              >
                Clear Dates
              </button>
            )}
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white rounded-xl border border-slate-200 p-4">
              <p className="text-xs font-semibold uppercase text-slate-400">Gross Sales</p>
              <p className="text-xl font-extrabold text-[#09090b] mt-1">{formatCurrency(salesReport.summary.grossSales)}</p>
            </div>
            <div className="bg-white rounded-xl border border-slate-200 p-4">
              <p className="text-xs font-semibold uppercase text-slate-400">Active Orders</p>
              <p className="text-xl font-extrabold text-[#09090b] mt-1">{salesReport.summary.completedOrders || 0}</p>
            </div>
            <div className="bg-white rounded-xl border border-slate-200 p-4">
              <p className="text-xs font-semibold uppercase text-slate-400">Avg. Order Value</p>
              <p className="text-xl font-extrabold text-[#09090b] mt-1">{formatCurrency(salesReport.summary.avgOrderValue)}</p>
            </div>
            <div className="bg-white rounded-xl border border-slate-200 p-4">
              <p className="text-xs font-semibold uppercase text-slate-400">Units Sold</p>
              <p className="text-xl font-extrabold text-[#09090b] mt-1">{salesReport.summary.unitsSold || 0}</p>
            </div>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
            {loading ? (
              <div className="p-12 text-center text-sm text-slate-500">Generating sales report...</div>
            ) : (
              <ResponsiveTable
                ariaLabel="Sales report table"
                rows={salesReport.rows}
                columns={[
                  { key: 'orderNumber', label: 'Order #', render: (r) => <span className="font-mono text-xs font-bold">{r.orderNumber}</span> },
                  { key: 'date', label: 'Date', render: (r) => <span className="text-xs">{formatDate(r.date)}</span> },
                  { key: 'customer', label: 'Customer', render: (r) => r.customerName },
                  { key: 'items', label: 'Units', align: 'center', render: (r) => r.itemCount },
                  { key: 'method', label: 'Payment', render: (r) => r.paymentMethod },
                  { key: 'total', label: 'Total', align: 'right', render: (r) => <span className="font-bold">{formatCurrency(r.totalAmount)}</span> },
                  { key: 'status', label: 'Status', align: 'center', render: (r) => <StatusBadge status={r.status} /> },
                ]}
              />
            )}
          </div>
        </div>
      ) : (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center gap-2">
            {[
              { id: 'all', label: 'All SKUs' },
              { id: 'in', label: 'In Stock' },
              { id: 'low', label: 'Low Stock' },
              { id: 'out', label: 'Out of Stock' },
            ].map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setStockStatus(f.id)}
                className={`px-3.5 py-1.5 rounded-full text-xs font-semibold border cursor-pointer ${
                  stockStatus === f.id
                    ? 'bg-[#09090b] text-white border-[#09090b]'
                    : 'bg-white text-slate-600 border-slate-200'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white rounded-xl border border-slate-200 p-4">
              <p className="text-xs font-semibold uppercase text-slate-400">SKUs Listed</p>
              <p className="text-xl font-extrabold text-[#09090b] mt-1">{invReport.summary.totalSkus || 0}</p>
            </div>
            <div className="bg-white rounded-xl border border-slate-200 p-4">
              <p className="text-xs font-semibold uppercase text-slate-400">Total Units</p>
              <p className="text-xl font-extrabold text-[#09090b] mt-1">{invReport.summary.totalUnits || 0}</p>
            </div>
            <div className="bg-white rounded-xl border border-slate-200 p-4">
              <p className="text-xs font-semibold uppercase text-slate-400">Cost Valuation</p>
              <p className="text-xl font-extrabold text-[#09090b] mt-1">{formatCurrency(invReport.summary.totalCostValue)}</p>
            </div>
            <div className="bg-white rounded-xl border border-slate-200 p-4">
              <p className="text-xs font-semibold uppercase text-slate-400">Retail Valuation</p>
              <p className="text-xl font-extrabold text-[#09090b] mt-1">{formatCurrency(invReport.summary.totalRetailValue)}</p>
            </div>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
            {loading ? (
              <div className="p-12 text-center text-sm text-slate-500">Generating inventory report...</div>
            ) : (
              <ResponsiveTable
                ariaLabel="Stock availability report"
                rows={invReport.rows}
                columns={[
                  { key: 'sku', label: 'SKU', render: (r) => <span className="font-mono text-xs font-bold">{r.sku}</span> },
                  { key: 'name', label: 'Product', render: (r) => r.name },
                  { key: 'category', label: 'Category', render: (r) => r.category },
                  { key: 'stock', label: 'Stock', align: 'center', render: (r) => <span className="font-bold">{r.stock}</span> },
                  { key: 'status', label: 'Status', align: 'center', render: (r) => <StatusBadge status={r.stockStatus} /> },
                  { key: 'costValue', label: 'Cost Value', align: 'right', render: (r) => formatCurrency(r.costValue) },
                  { key: 'retailValue', label: 'Retail Value', align: 'right', render: (r) => <span className="font-bold">{formatCurrency(r.retailValue)}</span> },
                ]}
              />
            )}
          </div>
        </div>
      )}
    </div>
  );
}
