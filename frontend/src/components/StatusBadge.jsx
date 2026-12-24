import React from 'react';

const STYLES = {
  Pending: 'bg-amber-50 text-amber-800 border-amber-200',
  Confirmed: 'bg-sky-50 text-sky-800 border-sky-200',
  Processing: 'bg-indigo-50 text-indigo-800 border-indigo-200',
  Shipped: 'bg-blue-50 text-blue-800 border-blue-200',
  Delivered: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  Cancelled: 'bg-rose-50 text-rose-700 border-rose-200',
  Completed: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  Failed: 'bg-rose-50 text-rose-700 border-rose-200',
  Refunded: 'bg-slate-100 text-slate-700 border-slate-300',
  'In Stock': 'bg-emerald-50 text-emerald-800 border-emerald-200',
  'Low Stock': 'bg-amber-50 text-amber-800 border-amber-200',
  'Out of Stock': 'bg-rose-50 text-rose-700 border-rose-200',
  Active: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  Inactive: 'bg-slate-100 text-slate-600 border-slate-300',
};

const DOTS = {
  Pending: 'bg-amber-500',
  Confirmed: 'bg-sky-500',
  Processing: 'bg-indigo-500',
  Shipped: 'bg-blue-500',
  Delivered: 'bg-emerald-500',
  Cancelled: 'bg-rose-500',
  Completed: 'bg-emerald-500',
  Failed: 'bg-rose-500',
  Refunded: 'bg-slate-500',
  'In Stock': 'bg-emerald-500',
  'Low Stock': 'bg-amber-500',
  'Out of Stock': 'bg-rose-500',
  Active: 'bg-emerald-500',
  Inactive: 'bg-slate-400',
};

export function StatusBadge({ status, className = '' }) {
  const style = STYLES[status] || 'bg-slate-100 text-slate-700 border-slate-200';
  const dot = DOTS[status] || 'bg-slate-400';

  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold border whitespace-nowrap ${style} ${className}`}
    >
      <span className={`w-1.5 h-1.5 rounded-full ${dot}`} aria-hidden="true" />
      {status}
    </span>
  );
}
