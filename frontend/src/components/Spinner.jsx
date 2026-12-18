import { Loader2 } from 'lucide-react';

export function Spinner({ size = 20, label = 'Cargando' }) {
  return <Loader2 size={size} className="spin" role="status" aria-label={label} />;
}
