import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';
import { useToastStore } from '../store/toastStore.js';

const ICONS = {
  success: CheckCircle2,
  error: AlertCircle,
  info: Info
};

export function Toaster() {
  const toasts = useToastStore((state) => state.toasts);
  const dismiss = useToastStore((state) => state.dismiss);

  return (
    <div className="toast-stack" aria-live="polite" aria-atomic="false">
      {toasts.map((item) => {
        const Icon = ICONS[item.type] || Info;
        return (
          <div key={item.id} className={`toast toast-${item.type}`} role="status">
            <Icon size={18} aria-hidden="true" />
            <p>{item.message}</p>
            {item.action?.label ? (
              <button
                type="button"
                className="toast-action"
                onClick={() => {
                  dismiss(item.id);
                  item.action.onClick?.();
                }}
              >
                {item.action.label}
              </button>
            ) : null}
            <button type="button" className="toast-close" onClick={() => dismiss(item.id)} aria-label="Cerrar aviso">
              <X size={15} />
            </button>
          </div>
        );
      })}
    </div>
  );
}
