import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { Button } from '../../../components/Button.jsx';
import { Field } from '../../../components/Field.jsx';
import { Input } from '../../../components/Input.jsx';
import { formatDate } from '../../../utils/format.js';

const EMPTY_FORM = { title: '', quantity: '', notes: '' };

export function DailyShoppingEditModal({ open, item, saving = false, onClose, onSave }) {
  const [form, setForm] = useState(EMPTY_FORM);
  const [error, setError] = useState('');

  useEffect(() => {
    if (open && item) {
      setForm({
        title: item.title || '',
        quantity: item.quantity || '',
        notes: item.notes || ''
      });
      setError('');
    }
  }, [open, item]);

  useEffect(() => {
    if (!open) return undefined;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (event) => {
      if (event.key === 'Escape' && !saving) onClose?.();
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      document.removeEventListener('keydown', onKey);
    };
  }, [open, saving, onClose]);

  const setField = (field, value) => {
    setForm((previous) => ({ ...previous, [field]: value }));
    setError('');
  };

  const handleSubmit = (event) => {
    event.preventDefault();
    const title = form.title.trim();
    if (!title) {
      setError('Escribe qué se necesita comprar.');
      return;
    }
    onSave({
      title,
      quantity: form.quantity.trim(),
      notes: form.notes.trim()
    });
  };

  if (!open) return null;

  return createPortal(
    <div
      className="sheet-backdrop"
      onMouseDown={(event) => {
        if (!saving && event.target === event.currentTarget) onClose?.();
      }}
    >
      <section
        className="sheet-panel"
        role="dialog"
        aria-modal="true"
        aria-labelledby="daily-edit-title-head"
      >
        <div className="sheet-handle-wrap" aria-hidden="true">
          <span className="sheet-handle" />
        </div>

        <header className="sheet-header">
          <div>
            <h2 id="daily-edit-title-head" className="sheet-title">
              Editar compra del día
            </h2>
            {item?.shoppingDate ? (
              <p className="sheet-subtitle">Lista del {formatDate(item.shoppingDate)}</p>
            ) : null}
          </div>
          <button
            type="button"
            className="icon-btn icon-btn-ghost"
            onClick={() => (!saving ? onClose?.() : null)}
            aria-label="Cerrar"
          >
            <X size={20} />
          </button>
        </header>

        <form id="daily-edit-form" className="sheet-body" onSubmit={handleSubmit} noValidate>
          <Field label="¿Qué se necesita comprar?" htmlFor="daily-edit-title" required error={error}>
            <Input
              id="daily-edit-title"
              type="text"
              maxLength={160}
              value={form.title}
              onChange={(event) => setField('title', event.target.value)}
              invalid={Boolean(error)}
              disabled={saving}
              autoFocus
            />
          </Field>
          <Field label="Cantidad" htmlFor="daily-edit-quantity">
            <Input
              id="daily-edit-quantity"
              type="text"
              maxLength={40}
              placeholder="Ej. 2 bolsas"
              value={form.quantity}
              onChange={(event) => setField('quantity', event.target.value)}
              disabled={saving}
            />
          </Field>
          <Field label="Nota (opcional)" htmlFor="daily-edit-notes">
            <Input
              id="daily-edit-notes"
              type="text"
              maxLength={300}
              placeholder="Proveedor, urgencia…"
              value={form.notes}
              onChange={(event) => setField('notes', event.target.value)}
              disabled={saving}
            />
          </Field>
        </form>

        <footer className="sheet-footer">
          <Button variant="secondary" onClick={() => (!saving ? onClose?.() : null)} disabled={saving}>
            Cancelar
          </Button>
          <Button type="submit" form="daily-edit-form" loading={saving}>
            Guardar cambios
          </Button>
        </footer>
      </section>
    </div>,
    document.body
  );
}
