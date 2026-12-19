import React from 'react';
import { AlertTriangle, CheckCircle2, Info, X, XCircle } from 'lucide-react';
import { useSceneStore } from '../core/sceneStore';

export const ToastHost: React.FC = () => {
  const toasts = useSceneStore((s) => s.toasts);
  const dismissToast = useSceneStore((s) => s.dismissToast);

  if (toasts.length === 0) return null;

  return (
    <div className="fixed bottom-16 left-1/2 -translate-x-1/2 z-[60] flex flex-col gap-2 w-full max-w-lg px-4 pointer-events-none">
      {toasts.map((t) => {
        const styles =
          t.variant === 'warning'
            ? 'bg-amber-950/95 border-amber-500/60 text-amber-100'
            : t.variant === 'error'
            ? 'bg-red-950/95 border-red-500/60 text-red-100'
            : t.variant === 'success'
            ? 'bg-emerald-950/95 border-emerald-500/60 text-emerald-100'
            : 'bg-[#181c24]/95 border-white/15 text-zinc-100';

        const icon =
          t.variant === 'warning' ? (
            <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
          ) : t.variant === 'error' ? (
            <XCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
          ) : t.variant === 'success' ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
          ) : (
            <Info className="w-4 h-4 text-blue-400 shrink-0 mt-0.5" />
          );

        return (
          <div
            key={t.id}
            role="status"
            className={`animate-toast-in pointer-events-auto flex items-start gap-2.5 px-3.5 py-2.5 rounded-xl border shadow-2xl backdrop-blur-md text-xs leading-snug ${styles}`}
          >
            {icon}
            <span className="flex-1">{t.message}</span>
            <button
              type="button"
              onClick={() => dismissToast(t.id)}
              className="p-0.5 rounded hover:bg-white/10 opacity-70 hover:opacity-100"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
};

