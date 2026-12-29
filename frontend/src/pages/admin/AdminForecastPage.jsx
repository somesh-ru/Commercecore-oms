import React, { useEffect, useState, useCallback } from 'react';
import { TrendingUp, AlertTriangle, PackageCheck } from 'lucide-react';
import {
  ResponsiveContainer,
  ComposedChart,
  Line,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import { apiFetch, formatCurrency, formatCompactCurrency } from '../../api/client';
import { useToast } from '../../context/ToastContext';
import { ResponsiveTable } from '../../components/ResponsiveTable';

const RISK_STYLE = {
  Critical: 'bg-rose-50 text-rose-700 border-rose-200',
  High: 'bg-amber-50 text-amber-800 border-amber-200',
  Medium: 'bg-sky-50 text-sky-700 border-sky-200',
  Low: 'bg-emerald-50 text-emerald-700 border-emerald-200',
};

export function AdminForecastPage() {
  const { toast } = useToast();
  const [days, setDays] = useState(30);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch(`/intelligence/forecast?days=${days}`);
      setData(res);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setLoading(false);
    }
  }, [days]);

  useEffect(() => {
    load();
  }, [load]);

  const urgent = (data?.forecasts || []).filter((f) => ['Critical', 'High'].includes(f.stockoutRisk));
  const totalReorderUnits = (data?.forecasts || []).reduce((s, f) => s + Number(f.recommendedReorderQty || 0), 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-zinc-950 tracking-tight flex items-center gap-2">
            <TrendingUp className="w-5 h-5" />
            Demand Forecasting
          </h1>
          <p className="text-sm text-zinc-500 mt-0.5">
            Predict SKU demand, detect stockouts early, and calculate recommended reorder quantities.
          </p>
        </div>

        <div className="inline-flex items-center rounded-xl border border-zinc-200 bg-white p-1 gap-1">
          {[7, 15, 30].map((d) => (
            <button
              key={d}
              type="button"
              onClick={() => setDays(d)}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                days === d ? 'bg-zinc-950 text-white' : 'text-zinc-600 hover:bg-zinc-100'
              }`}
            >
              {d} Days
            </button>
          ))}
        </div>
      </div>

      {data && (
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-zinc-100 border border-zinc-200 text-[11px] font-medium text-zinc-600">
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
          Engine: {data.engine === 'python-fastapi-ml' ? 'Python FastAPI (Pandas + XGBoost)' : 'Live Statistical Velocity Engine'}
        </div>
      )}

      {loading ? (
        <div className="bg-white rounded-2xl border border-zinc-200 p-12 text-center text-sm text-zinc-500">
          Computing {days}-day demand projections...
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="bg-white rounded-2xl border border-zinc-200/80 p-5">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">Horizon</p>
              <p className="text-2xl font-bold text-zinc-950 mt-1">{days} Days</p>
              <p className="text-xs text-zinc-500 mt-2">Across {data?.forecasts?.length || 0} active SKUs</p>
            </div>
            <div className="bg-white rounded-2xl border border-zinc-200/80 p-5">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500 flex items-center gap-1.5">
                <AlertTriangle className="w-3.5 h-3.5 text-amber-600" /> Stockout Risk SKUs
              </p>
              <p className="text-2xl font-bold text-zinc-950 mt-1">{urgent.length}</p>
              <p className="text-xs text-zinc-500 mt-2">Critical or High risk within 7 days</p>
            </div>
            <div className="bg-white rounded-2xl border border-zinc-200/80 p-5">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500 flex items-center gap-1.5">
                <PackageCheck className="w-3.5 h-3.5 text-emerald-600" /> Suggested Reorder Qty
              </p>
              <p className="text-2xl font-bold text-zinc-950 mt-1">{totalReorderUnits} units</p>
              <p className="text-xs text-zinc-500 mt-2">Buffer includes reorder threshold</p>
            </div>
          </div>

          <section className="bg-white rounded-2xl border border-zinc-200/80 p-5">
            <h2 className="text-base font-bold text-zinc-950 mb-1">Actual vs. Predicted Revenue (INR)</h2>
            <p className="text-xs text-zinc-500 mb-4">Historical monthly sales compared with projected revenue curve</p>
            <div className="h-72">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={data?.series || []}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e4e4e7" vertical={false} />
                  <XAxis dataKey="label" tick={{ fill: '#71717a', fontSize: 11 }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fill: '#71717a', fontSize: 11 }} axisLine={false} tickLine={false} tickFormatter={formatCompactCurrency} />
                  <Tooltip formatter={(v, name) => [formatCurrency(v), name === 'actual' ? 'Actual Revenue' : 'Predicted Revenue']} />
                  <Legend />
                  <Bar dataKey="actual" name="Actual Revenue" fill="#18181b" radius={[6, 6, 0, 0]} />
                  <Line type="monotone" dataKey="predicted" name="Predicted Revenue" stroke="#71717a" strokeWidth={2.5} strokeDasharray="5 4" dot={{ r: 4 }} />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          </section>

          <section className="bg-white rounded-2xl border border-zinc-200/80 overflow-hidden">
            <div className="px-5 py-4 border-b border-zinc-200/80">
              <h2 className="text-base font-bold text-zinc-950">SKU Restock Recommendations ({days}-Day Horizon)</h2>
            </div>
            <ResponsiveTable
              ariaLabel="SKU demand forecast"
              rows={data?.forecasts || []}
              keyExtractor={(r) => r.sku}
              columns={[
                {
                  key: 'name',
                  label: 'Product',
                  render: (r) => (
                    <div>
                      <p className="font-semibold text-zinc-950">{r.name}</p>
                      <p className="text-xs text-zinc-400 font-mono">{r.sku}</p>
                    </div>
                  ),
                },
                { key: 'stock', label: 'Stock', align: 'center', render: (r) => <span className="font-bold">{r.currentStock}</span> },
                { key: 'vel', label: 'Daily Rate', align: 'center', render: (r) => `${r.dailyVelocity}/day` },
                { key: 'pred', label: `${days}d Demand`, align: 'center', render: (r) => <span className="font-semibold">{r.predictedDemand}</span> },
                {
                  key: 'stockout',
                  label: 'Est. Stockout',
                  align: 'center',
                  render: (r) => (r.currentStock === 0 ? 'Now' : r.daysUntilStockout >= 365 ? '365+ days' : `${r.daysUntilStockout} days`),
                },
                {
                  key: 'reorder',
                  label: 'Reorder Qty',
                  align: 'center',
                  render: (r) => (
                    <span className={r.recommendedReorderQty > 0 ? 'font-bold text-zinc-950' : 'text-zinc-400'}>
                      {r.recommendedReorderQty > 0 ? `+${r.recommendedReorderQty}` : '—'}
                    </span>
                  ),
                },
                {
                  key: 'risk',
                  label: 'Risk',
                  align: 'center',
                  render: (r) => (
                    <span className={`inline-flex px-2.5 py-0.5 rounded-full text-xs font-semibold border ${RISK_STYLE[r.stockoutRisk] || RISK_STYLE.Low}`}>
                      {r.stockoutRisk}
                    </span>
                  ),
                },
              ]}
            />
          </section>
        </>
      )}
    </div>
  );
}
