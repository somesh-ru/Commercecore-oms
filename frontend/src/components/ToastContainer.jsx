import React from 'react';
import { CheckCircle2, AlertCircle, AlertTriangle, Info, X } from 'lucide-react';
import { useToast } from '../context/ToastContext';

const ICONS = {
  success: <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" aria-hidden="true" />,
  error: <AlertCircle className="w-5 h-5 text-rose-600 shrink-0" aria-hidden="true" />,
  warning: <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0" aria-hidden="true" />,
  info: <Info className="w-5 h-5 text-sky-600 shrink-0" aria-hidden="true" />,
};

const BORDERS = {
  success: 'border-emerald-200 bg-white',
  error: 'border-rose-200 bg-white',
  warning: 'border-amber-200 bg-white',
  info: 'border-sky-200 bg-white',
};

export function ToastContainer() {
  const { toasts, announcement, dismiss, pauseDismiss, scheduleDismiss } = useToast();

  return (
    <>
      <div className="visually-hidden" aria-live="polite" aria-atomic="true">
        {announcement}
      </div>
      <div
        role="region"
        aria-label="Notifications"
        className="fixed bottom-4 right-4 z-[100] flex flex-col gap-2.5 w-[min(92vw,380px)] pointer-events-none"
      >
        {toasts.map((item) => (
          <div
            key={item.id}
            onMouseEnter={() => pauseDismiss(item.id)}
            onMouseLeave={() => scheduleDismiss(item.id, 3000)}
            onFocus={() => pauseDismiss(item.id)}
            onBlur={() => scheduleDismiss(item.id, 3000)}
            className={`pointer-events-auto flex items-start gap-3 rounded-xl border shadow-lg px-4 py-3 text-sm ${BORDERS[item.type] || BORDERS.info}`}
          >
            {ICONS[item.type] || ICONS.info}
            <div className="flex-1 min-w-0">
              {item.title && <p className="font-semibold text-[#0f1f3d] leading-snug">{item.title}</p>}
              <p className="text-slate-600 leading-snug break-words">{item.message}</p>
            </div>
            <button
              type="button"
              onClick={() => dismiss(item.id)}
              aria-label="Dismiss notification"
              className="p-1 rounded-md text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        ))}
      </div>
    </>
  );
}
