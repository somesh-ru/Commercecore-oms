import React, { useEffect, useState } from 'react';
import { ShieldAlert, Eye, Info } from 'lucide-react';
import { apiFetch, formatCurrency } from '../../api/client';
import { useToast } from '../../context/ToastContext';
import { ResponsiveTable } from '../../components/ResponsiveTable';
import { Modal } from '../../components/Modal';

const LEVEL_BADGE = {
  High: 'bg-rose-50 text-rose-700 border-rose-200',
  Medium: 'bg-amber-50 text-amber-800 border-amber-200',
  Low: 'bg-emerald-50 text-emerald-700 border-emerald-200',
};

export function AdminFraudPage() {
  const { toast } = useToast();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState(null);

  useEffect(() => {
    apiFetch('/intelligence/fraud')
      .then(setData)
      .catch((err) => toast.error(err.message))
      .finally(() => setLoading(false));
  }, []);

  const alerts = data?.alerts || [];
  const highCount = alerts.filter((a) => a.riskLevel === 'High').length;
  const medCount = alerts.filter((a) => a.riskLevel === 'Medium').length;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-zinc-950 tracking-tight flex items-center gap-2">
          <ShieldAlert className="w-5 h-5" />
          Fraud &amp; Risk Review
        </h1>
        <p className="text-sm text-zinc-500 mt-0.5">
          Anomaly detection scoring with explainable reasons for manual admin review.
        </p>
      </div>

      {/* Responsible AI advisory banner */}
      <div className="rounded-2xl bg-zinc-50 border border-zinc-200 px-4 py-3 text-xs text-zinc-600 flex items-start gap-2.5">
        <Info className="w-4 h-4 text-zinc-500 shrink-0 mt-0.5" />
        <p>
          <strong>Decision-Support Only:</strong>{' '}
          {data?.advisoryNotice ||
            'AI risk scores never automatically accuse or reject customers. Review flagged patterns manually before taking action.'}
        </p>
      </div>

      {data && (
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-zinc-100 border border-zinc-200 text-[11px] font-medium text-zinc-600">
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
          Engine: {data.engine === 'python-fastapi-ml' ? 'Python FastAPI (Isolation Forest + SHAP)' : 'Live Anomaly Scoring Engine'}
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white rounded-2xl border border-zinc-200/80 p-5">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">Orders Analyzed</p>
          <p className="text-2xl font-bold text-zinc-950 mt-1">{alerts.length}</p>
        </div>
        <div className="bg-white rounded-2xl border border-zinc-200/80 p-5">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-rose-600">High Risk (Review)</p>
          <p className="text-2xl font-bold text-zinc-950 mt-1">{highCount}</p>
        </div>
        <div className="bg-white rounded-2xl border border-zinc-200/80 p-5">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-amber-700">Medium Risk (Monitor)</p>
          <p className="text-2xl font-bold text-zinc-950 mt-1">{medCount}</p>
        </div>
      </div>

      <div className="bg-white rounded-2xl border border-zinc-200/80 overflow-hidden">
        {loading ? (
          <div className="p-12 text-center text-sm text-zinc-500">Scoring order patterns...</div>
        ) : (
          <ResponsiveTable
            ariaLabel="Order risk review table"
            rows={alerts}
            keyExtractor={(r) => r.orderNumber}
            columns={[
              { key: 'orderNumber', label: 'Order #', render: (r) => <span className="font-mono text-xs font-bold">{r.orderNumber}</span> },
              { key: 'customer', label: 'Customer', render: (r) => r.customer },
              { key: 'method', label: 'Payment', render: (r) => r.paymentMethod },
              { key: 'total', label: 'Amount', align: 'right', render: (r) => <span className="font-semibold">{formatCurrency(r.totalAmount)}</span> },
              {
                key: 'score',
                label: 'Risk Score',
                align: 'center',
                render: (r) => (
                  <div className="inline-flex items-center gap-2">
                    <div className="w-16 h-1.5 rounded-full bg-zinc-100 overflow-hidden">
                      <div
                        className={`h-full rounded-full ${r.riskLevel === 'High' ? 'bg-rose-500' : r.riskLevel === 'Medium' ? 'bg-amber-500' : 'bg-emerald-500'}`}
                        style={{ width: `${r.riskScore}%` }}
                      />
                    </div>
                    <span className="text-xs font-bold tabular-nums">{r.riskScore}</span>
                  </div>
                ),
              },
              {
                key: 'level',
                label: 'Level',
                align: 'center',
                render: (r) => (
                  <span className={`inline-flex px-2.5 py-0.5 rounded-full text-xs font-semibold border ${LEVEL_BADGE[r.riskLevel] || LEVEL_BADGE.Low}`}>
                    {r.riskLevel}
                  </span>
                ),
              },
              {
                key: 'action',
                label: 'Explain',
                align: 'right',
                render: (r) => (
                  <button
                    type="button"
                    onClick={() => setSelected(r)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-zinc-200 hover:bg-zinc-100 text-xs font-semibold text-zinc-800 cursor-pointer"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    Details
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
        title={`Risk Explanation — ${selected?.orderNumber || ''}`}
        subtitle={selected ? `Score: ${selected.riskScore}/100 (${selected.riskLevel})` : ''}
        size="sm"
      >
        {selected && (
          <div className="space-y-4 text-sm">
            <div className="rounded-xl bg-zinc-50 border border-zinc-200 p-3.5">
              <p className="text-xs font-semibold uppercase tracking-wider text-zinc-500 mb-2">Detected Factors</p>
              <ul className="space-y-1.5 list-disc list-inside text-zinc-700 text-xs leading-relaxed">
                {selected.reasons.map((reason, idx) => (
                  <li key={idx}>{reason}</li>
                ))}
              </ul>
            </div>
            <div className="rounded-xl bg-white border border-zinc-200 p-3.5">
              <p className="text-xs font-semibold uppercase tracking-wider text-zinc-500 mb-1">Admin Recommendation</p>
              <p className="text-xs text-zinc-800 font-medium">{selected.recommendation}</p>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
