import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Button } from './Button.jsx';

export function Pagination({ page, totalPages, total, onPrevious, onNext, itemLabel = 'solicitudes' }) {
  if (!totalPages || totalPages <= 1) return null;
  return (
    <nav className="pagination" aria-label="Paginación">
      <Button variant="secondary" size="sm" onClick={onPrevious} disabled={page <= 1}>
        <ChevronLeft size={16} aria-hidden="true" /> Anterior
      </Button>
      <p className="pagination-info">
        Página <strong>{page}</strong> de <strong>{totalPages}</strong>
        <span className="pagination-total"> · {total} {itemLabel}</span>
      </p>
      <Button variant="secondary" size="sm" onClick={onNext} disabled={page >= totalPages}>
        Siguiente <ChevronRight size={16} aria-hidden="true" />
      </Button>
    </nav>
  );
}
