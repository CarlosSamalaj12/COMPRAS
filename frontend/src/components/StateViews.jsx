import { AlertTriangle, Inbox, RefreshCw } from 'lucide-react';
import { Button } from './Button.jsx';
import { Spinner } from './Spinner.jsx';

export function LoadingBlock({ label = 'Cargando…' }) {
  return (
    <div className="state-block" role="status" aria-live="polite">
      <Spinner size={24} />
      <p>{label}</p>
    </div>
  );
}

export function EmptyState({ icon: Icon = Inbox, title, message, action = null }) {
  return (
    <div className="state-block state-empty">
      <div className="state-icon">
        <Icon size={26} />
      </div>
      <h3>{title}</h3>
      {message ? <p>{message}</p> : null}
      {action}
    </div>
  );
}

export function ErrorState({ error, onRetry, title = 'No se pudo cargar la información' }) {
  const message = typeof error === 'string' ? error : error?.message || 'Ocurrió un error inesperado.';
  return (
    <div className="state-block state-error" role="alert">
      <div className="state-icon state-icon-error">
        <AlertTriangle size={24} />
      </div>
      <h3>{title}</h3>
      <p>{message}</p>
      {onRetry ? (
        <Button variant="secondary" size="sm" onClick={onRetry}>
          <RefreshCw size={15} aria-hidden="true" /> Reintentar
        </Button>
      ) : null}
    </div>
  );
}
