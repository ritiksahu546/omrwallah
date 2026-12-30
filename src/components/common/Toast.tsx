import React, { useEffect } from 'react';
import { CheckCircle2, AlertCircle, Info, X } from 'lucide-react';

export interface ToastMessage {
  id: string;
  type: 'success' | 'error' | 'info';
  message: string;
  actionLabel?: string;
  onAction?: () => void;
}

/** Kahin se bhi toast: window.dispatchEvent(new CustomEvent('omr:toast', { detail })) */
export function dispatchToast(detail: Omit<ToastMessage, 'id'>) {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('omr:toast', { detail }));
  }
}

interface ToastProps {
  toast: ToastMessage | null;
  onClose: () => void;
}

export const Toast: React.FC<ToastProps> = ({ toast, onClose }) => {
  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => {
      onClose();
    }, toast.actionLabel ? 6000 : 3500);
    return () => clearTimeout(timer);
  }, [toast, onClose]);

  if (!toast) return null;

  return (
    <div className="ow-menu-in fixed bottom-[96px] left-1/2 z-[70] w-[calc(100%-32px)] max-w-[420px] -translate-x-1/2 md:bottom-6 md:left-auto md:right-6 md:w-auto md:translate-x-0" role="status" aria-live="polite">
      <div
        className={`flex items-center gap-3 px-4 py-3 rounded-xl shadow-xl border text-sm font-semibold ${
          toast.type === 'success'
            ? 'bg-[#16233c] text-white border-[#22365c]'
            : toast.type === 'error'
            ? 'bg-rose-900 text-white border-rose-700'
            : 'bg-[#16233c] text-white border-[#22365c]'
        }`}
      >
        {toast.type === 'success' && <CheckCircle2 className="w-5 h-5 text-[#4ade80] flex-shrink-0" />}
        {toast.type === 'error' && <AlertCircle className="w-5 h-5 text-rose-400 flex-shrink-0" />}
        {toast.type === 'info' && <Info className="w-5 h-5 text-[#a9c2f7] flex-shrink-0" />}
        
        <span className="min-w-0 flex-1">{toast.message}</span>
        {toast.actionLabel && toast.onAction && (
          <button
            type="button"
            onClick={() => { toast.onAction?.(); onClose(); }}
            className="shrink-0 rounded-lg bg-white/15 px-3 py-1.5 text-[13px] font-bold text-white hover:bg-white/25 cursor-pointer"
          >
            {toast.actionLabel}
          </button>
        )}

        <button
          type="button"
          onClick={onClose}
          className="ml-2 p-1 hover:bg-white/20 rounded-lg transition-colors cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
};
