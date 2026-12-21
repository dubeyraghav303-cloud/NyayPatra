import React from 'react';
import { CheckCircle2, Info, AlertCircle, X } from 'lucide-react';

export interface ToastItem {
  id: number;
  message: string;
  tone?: 'info' | 'success' | 'warning';
}

interface ToastBannerProps {
  toasts: ToastItem[];
  onDismiss: (id: number) => void;
}

export const ToastBanner: React.FC<ToastBannerProps> = ({ toasts, onDismiss }) => {
  if (toasts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      aria-atomic="false"
      className="no-print fixed bottom-5 right-5 z-50 flex max-w-sm flex-col gap-2"
    >
      {toasts.map((toast) => {
        const Icon =
          toast.tone === 'success'
            ? CheckCircle2
            : toast.tone === 'warning'
              ? AlertCircle
              : Info;
        const iconColor =
          toast.tone === 'success'
            ? 'text-[#166534]'
            : toast.tone === 'warning'
              ? 'text-[#991B1B]'
              : 'text-[#222220]';
        const containerClass =
          toast.tone === 'warning'
            ? 'border-[#FECACA] bg-[#FEF2F2]/92 text-[#991B1B] backdrop-blur-md'
            : 'vd-glass text-[#141413]';

        return (
          <div
            key={toast.id}
            className={`vd-page-reveal flex items-start gap-2.5 rounded-md border px-3.5 py-2.5 text-xs font-medium shadow-[0_8px_24px_rgba(15,23,42,0.08)] ${containerClass}`}
          >
            <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${iconColor}`} />
            <span className="flex-1 leading-snug">{toast.message}</span>
            <button
              type="button"
              onClick={() => onDismiss(toast.id)}
              aria-label="Dismiss notification"
              className="rounded p-0.5 text-[#6E6E68] hover:bg-[#F2F2EE] hover:text-[#141413]"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
};
