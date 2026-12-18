import { useEffect, useState } from 'react';
import { AlertCircle } from 'lucide-react';
import { Button } from '../../../components/Button.jsx';
import { Field } from '../../../components/Field.jsx';
import { Input } from '../../../components/Input.jsx';
import { Modal } from '../../../components/Modal.jsx';
import { Textarea } from '../../../components/Textarea.jsx';
import { catalogApi } from '../../../services/catalogService.js';

export function AreaFormModal({ open, area, onClose, onSaved }) {
  const isEdit = Boolean(area);
  const [form, setForm] = useState({ name: '', description: '', isPurchasing: false, active: true });
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setForm({
      name: area?.name || '',
      description: area?.description || '',
      isPurchasing: Boolean(area?.isPurchasing),
      active: area?.active ?? true
    });
    setErrors({});
    setFormError('');
    setSaving(false);
  }, [open, area]);

  const setField = (field, value) => {
    setForm((previous) => ({ ...previous, [field]: value }));
    setErrors((previous) => ({ ...previous, [field]: undefined }));
    setFormError('');
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    const next = {};
    if (form.name.trim().length < 2) next.name = 'Escribe un nombre de al menos 2 caracteres.';
    setErrors(next);
    if (Object.keys(next).length > 0) return;

    setSaving(true);
    setFormError('');
    const payload = {
      name: form.name.trim(),
      description: form.description.trim(),
      isPurchasing: form.isPurchasing,
      active: form.active
    };

    try {
      if (isEdit) await catalogApi.updateArea(area.id, payload);
      else await catalogApi.createArea(payload);
      onSaved?.();
    } catch (error) {
      setFormError(error?.message || 'No se pudo guardar el área.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={saving ? () => {} : onClose}
      title={isEdit ? 'Editar área de uso' : 'Nueva área de uso'}
      description="Las áreas operativas envían solicitudes. El área de destino recibe los pedidos."
      size="sm"
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={saving}>
            Cancelar
          </Button>
          <Button type="submit" form="area-form" loading={saving}>
            {saving ? 'Guardando…' : isEdit ? 'Guardar cambios' : 'Crear área'}
          </Button>
        </>
      }
    >
      <form id="area-form" className="form-stack" onSubmit={handleSubmit} noValidate>
        {formError ? (
          <div className="alert alert-error" role="alert">
            <AlertCircle size={18} aria-hidden="true" />
            <p>{formError}</p>
          </div>
        ) : null}

        <Field label="Nombre del área" htmlFor="area-name" required error={errors.name}>
          <Input
            id="area-name"
            type="text"
            maxLength={80}
            placeholder="Ej. Restaurante, Cocina, Camarerías"
            value={form.name}
            onChange={(event) => setField('name', event.target.value)}
            invalid={Boolean(errors.name)}
            disabled={saving}
            autoFocus
          />
        </Field>

        <Field label="Descripción" htmlFor="area-description" hint="Opcional. Ayuda a identificarla en Administración.">
          <Textarea
            id="area-description"
            rows={2}
            maxLength={200}
            placeholder="Uso o ubicación del área"
            value={form.description}
            onChange={(event) => setField('description', event.target.value)}
            disabled={saving}
          />
        </Field>

        <label className="switch-row" htmlFor="area-purchasing">
          <span>
            <strong>Destino de pedidos</strong>
            <small>Los encargados de esta área aparecen en “¿A quién hacerle el pedido?”.</small>
          </span>
          <input
            id="area-purchasing"
            type="checkbox"
            className="switch-input"
            checked={form.isPurchasing}
            onChange={(event) => setField('isPurchasing', event.target.checked)}
            disabled={saving}
          />
          <span className="switch" aria-hidden="true" />
        </label>

        <label className="switch-row" htmlFor="area-active">
          <span>
            <strong>Área activa</strong>
            <small>Si se desactiva, no se podrá elegir en nuevas solicitudes.</small>
          </span>
          <input
            id="area-active"
            type="checkbox"
            className="switch-input"
            checked={form.active}
            onChange={(event) => setField('active', event.target.checked)}
            disabled={saving}
          />
          <span className="switch" aria-hidden="true" />
        </label>
      </form>
    </Modal>
  );
}
