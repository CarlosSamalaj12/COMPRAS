import { useEffect, useState } from 'react';
import { AlertCircle } from 'lucide-react';
import { Button } from '../../../components/Button.jsx';
import { Field } from '../../../components/Field.jsx';
import { Input } from '../../../components/Input.jsx';
import { Modal } from '../../../components/Modal.jsx';
import { Textarea } from '../../../components/Textarea.jsx';
import { suppliersApi } from '../../../services/suppliersService.js';

const CATEGORY_SUGGESTIONS = [
  'Alimentos y bebidas',
  'Verduras y frutas',
  'Carnes y lácteos',
  'Limpieza y suministros',
  'Mantenimiento / Ferretería',
  'Papelería y oficina',
  'Descartables y empaques'
];

export function SupplierFormModal({ open, supplier, onClose, onSaved }) {
  const isEdit = Boolean(supplier);
  const [form, setForm] = useState({
    name: '',
    phone: '',
    category: '',
    notes: '',
    active: true
  });
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setForm({
      name: supplier?.name || '',
      phone: supplier?.phone || '',
      category: supplier?.category || '',
      notes: supplier?.notes || '',
      active: supplier?.active ?? true
    });
    setErrors({});
    setFormError('');
    setSaving(false);
  }, [open, supplier]);

  const setField = (field, value) => {
    setForm((prev) => ({ ...prev, [field]: value }));
    setErrors((prev) => ({ ...prev, [field]: undefined }));
    setFormError('');
  };

  const validate = () => {
    const next = {};
    if (form.name.trim().length < 2) next.name = 'Escribe el nombre del proveedor.';
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setFormError('');
    if (!validate()) return;

    const payload = {
      name: form.name.trim(),
      phone: form.phone.trim(),
      category: form.category.trim(),
      notes: form.notes.trim(),
      active: form.active
    };

    setSaving(true);
    try {
      const saved = isEdit
        ? await suppliersApi.update(supplier.id, payload)
        : await suppliersApi.create(payload);
      onSaved?.(saved);
    } catch (error) {
      const detail = error?.details?.[0];
      if (detail?.field) setErrors((prev) => ({ ...prev, [detail.field]: detail.message }));
      setFormError(error?.message || 'No se pudo guardar el proveedor.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={saving ? () => {} : onClose}
      title={isEdit ? 'Editar proveedor' : 'Nuevo proveedor'}
      description="Guarda proveedores frecuentes para seleccionarlos rápido y cotizar por WhatsApp."
      size="md"
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={saving}>
            Cancelar
          </Button>
          <Button type="submit" form="supplier-form" loading={saving}>
            {saving ? 'Guardando…' : isEdit ? 'Guardar cambios' : 'Guardar proveedor'}
          </Button>
        </>
      }
    >
      <form id="supplier-form" className="form-stack" onSubmit={handleSubmit} noValidate>
        {formError ? (
          <div className="alert alert-error" role="alert">
            <AlertCircle size={18} aria-hidden="true" />
            <p>{formError}</p>
          </div>
        ) : null}

        <div className="form-grid">
          <Field label="Nombre del proveedor" htmlFor="sup-name" required error={errors.name}>
            <Input
              id="sup-name"
              type="text"
              maxLength={120}
              placeholder="Ej. Distribuidora Central"
              value={form.name}
              onChange={(event) => setField('name', event.target.value)}
              invalid={Boolean(errors.name)}
              disabled={saving}
              autoFocus
            />
          </Field>

          <Field
            label="WhatsApp / Teléfono"
            htmlFor="sup-phone"
            hint="Ej. 5555-1234 o +502 5555-1234"
          >
            <Input
              id="sup-phone"
              type="tel"
              maxLength={40}
              placeholder="Ej. 5555-1234"
              value={form.phone}
              onChange={(event) => setField('phone', event.target.value)}
              disabled={saving}
            />
          </Field>
        </div>

        <Field label="Categoría" htmlFor="sup-category" hint="Opcional · ayuda a encontrarlo rápido.">
          <Input
            id="sup-category"
            type="text"
            list="supplier-category-list"
            maxLength={80}
            placeholder="Ej. Alimentos y bebidas, Limpieza…"
            value={form.category}
            onChange={(event) => setField('category', event.target.value)}
            disabled={saving}
          />
          <datalist id="supplier-category-list">
            {CATEGORY_SUGGESTIONS.map((cat) => (
              <option key={cat} value={cat} />
            ))}
          </datalist>
        </Field>

        <Field label="Notas o condiciones" htmlFor="sup-notes">
          <Textarea
            id="sup-notes"
            rows={2}
            maxLength={300}
            placeholder="Horario de entrega, contacto principal, crédito, dirección…"
            value={form.notes}
            onChange={(event) => setField('notes', event.target.value)}
            disabled={saving}
          />
        </Field>

        {isEdit ? (
          <label className="switch-row" htmlFor="sup-active">
            <span>
              <strong>Proveedor activo</strong>
              <small>Si se desactiva, dejará de aparecer en los selectores rápidos.</small>
            </span>
            <input
              id="sup-active"
              type="checkbox"
              className="switch-input"
              checked={form.active}
              onChange={(event) => setField('active', event.target.checked)}
              disabled={saving}
            />
            <span className="switch" aria-hidden="true" />
          </label>
        ) : null}
      </form>
    </Modal>
  );
}
