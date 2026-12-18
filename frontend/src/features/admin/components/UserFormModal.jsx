import { useEffect, useMemo, useState } from 'react';
import { AlertCircle } from 'lucide-react';
import { Button } from '../../../components/Button.jsx';
import { Field } from '../../../components/Field.jsx';
import { Input } from '../../../components/Input.jsx';
import { Modal } from '../../../components/Modal.jsx';
import { Select } from '../../../components/Select.jsx';
import { isAdminRole, ROLE_OPTIONS, ROLES } from '../../../utils/constants.js';
import { usersApi } from '../services/adminService.js';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function UserFormModal({ open, user, areas, currentUser, onClose, onSaved }) {
  const isEdit = Boolean(user);
  const isSelf = isEdit && currentUser?.id === user?.id;

  const [form, setForm] = useState({
    name: '',
    email: '',
    password: '',
    role: 'solicitante',
    areaId: '',
    active: true
  });
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setForm({
      name: user?.name || '',
      email: user?.email || '',
      password: '',
      role: user?.role || ROLES.SOLICITANTE,
      areaId: user?.areaId ? String(user.areaId) : '',
      active: user?.active ?? true
    });
    setErrors({});
    setFormError('');
    setSaving(false);
  }, [open, user]);

  const areaOptions = useMemo(() => {
    return areas.filter((area) => {
      const isCurrent = String(area.id) === form.areaId;
      if (!area.active && !isCurrent) return false;
      if (form.role === ROLES.COMPRAS && !area.isPurchasing) return false;
      return true;
    });
  }, [areas, form.role, form.areaId]);

  const setField = (field, value) => {
    setForm((previous) => ({ ...previous, [field]: value }));
    setErrors((previous) => ({ ...previous, [field]: undefined }));
    setFormError('');
  };

  const handleRoleChange = (role) => {
    setForm((previous) => {
      const stillValid = areas.some((area) => {
        if (String(area.id) !== previous.areaId) return false;
        if (!area.active) return true;
        if (role === ROLES.COMPRAS && !area.isPurchasing) return false;
        return true;
      });
      return { ...previous, role, areaId: stillValid ? previous.areaId : '' };
    });
    setErrors((previous) => ({ ...previous, role: undefined, areaId: undefined }));
    setFormError('');
  };

  const validate = () => {
    const next = {};
    if (form.name.trim().length < 2) next.name = 'Escribe el nombre completo.';
    if (!EMAIL_REGEX.test(form.email.trim())) next.email = 'Ingresa un correo válido.';
    if (!isEdit && form.password.length < 8) next.password = 'Usa al menos 8 caracteres.';
    if (isEdit && form.password && form.password.length < 8) next.password = 'Usa al menos 8 caracteres.';
    if (!isAdminRole(form.role) && !form.areaId) next.areaId = 'Asigna un área de uso.';
    if (form.role === ROLES.COMPRAS) {
      const selected = areas.find((area) => String(area.id) === form.areaId);
      if (selected && !selected.isPurchasing) next.areaId = 'Compras debe pertenecer a un área marcada como destino de pedidos.';
    }
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setFormError('');
    if (!validate()) return;

    const payload = {
      name: form.name.trim(),
      email: form.email.trim(),
      role: form.role,
      areaId: form.areaId ? Number(form.areaId) : null,
      active: form.active
    };
    if (form.password) payload.password = form.password;

    setSaving(true);
    try {
      if (isEdit) await usersApi.update(user.id, payload);
      else await usersApi.create(payload);
      onSaved?.();
    } catch (error) {
      const detail = error?.details?.[0];
      if (detail?.field) setErrors((previous) => ({ ...previous, [detail.field]: detail.message }));
      setFormError(error?.message || 'No se pudo guardar el usuario.');
    } finally {
      setSaving(false);
    }
  };

  const areaHint =
    form.role === ROLES.COMPRAS
      ? 'Solo se muestran áreas marcadas como destino de pedidos.'
      : isAdminRole(form.role)
        ? 'Opcional para administradores y autorizadores.'
        : 'El usuario verá las solicitudes de esta área.';

  return (
    <Modal
      open={open}
      onClose={saving ? () => {} : onClose}
      title={isEdit ? 'Editar usuario' : 'Nuevo usuario'}
      description="Asigna área de uso, rol y acceso al sistema."
      size="md"
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={saving}>
            Cancelar
          </Button>
          <Button type="submit" form="user-form" loading={saving}>
            {saving ? 'Guardando…' : isEdit ? 'Guardar cambios' : 'Crear usuario'}
          </Button>
        </>
      }
    >
      <form id="user-form" className="form-stack" onSubmit={handleSubmit} noValidate>
        {formError ? (
          <div className="alert alert-error" role="alert">
            <AlertCircle size={18} aria-hidden="true" />
            <p>{formError}</p>
          </div>
        ) : null}

        <div className="form-grid">
          <Field label="Nombre completo" htmlFor="user-name" required error={errors.name}>
            <Input
              id="user-name"
              type="text"
              maxLength={80}
              placeholder="Nombre y apellido"
              value={form.name}
              onChange={(event) => setField('name', event.target.value)}
              invalid={Boolean(errors.name)}
              disabled={saving}
              autoFocus
            />
          </Field>
          <Field label="Correo electrónico" htmlFor="user-email" required error={errors.email}>
            <Input
              id="user-email"
              type="email"
              autoComplete="off"
              placeholder="persona@empresa.com"
              value={form.email}
              onChange={(event) => setField('email', event.target.value)}
              invalid={Boolean(errors.email)}
              disabled={saving}
            />
          </Field>
        </div>

        <div className="form-grid">
          <Field
            label="Rol"
            htmlFor="user-role"
            required
            error={errors.role}
            hint={isSelf ? 'No puedes cambiar tu propio rol.' : 'Define qué pantallas y acciones tendrá.'}
          >
            <Select
              id="user-role"
              value={form.role}
              onChange={(event) => handleRoleChange(event.target.value)}
              disabled={saving || isSelf}
              invalid={Boolean(errors.role)}
            >
              {ROLE_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </Select>
          </Field>

          <Field
            label="Área de uso"
            htmlFor="user-area"
            required={!isAdminRole(form.role)}
            error={errors.areaId}
            hint={areaHint}
          >
            <Select
              id="user-area"
              value={form.areaId}
              onChange={(event) => setField('areaId', event.target.value)}
              placeholder={isAdminRole(form.role) ? 'Sin área (opcional)' : 'Selecciona un área'}
              disabled={saving}
              invalid={Boolean(errors.areaId)}
            >
              {areaOptions.map((area) => (
                <option key={area.id} value={String(area.id)}>
                  {area.name}
                  {area.isPurchasing ? ' · destino de pedidos' : ''}
                  {!area.active ? ' (inactiva)' : ''}
                </option>
              ))}
            </Select>
          </Field>
        </div>

        <Field
          label={isEdit ? 'Nueva contraseña' : 'Contraseña'}
          htmlFor="user-password"
          required={!isEdit}
          error={errors.password}
          hint={isEdit ? 'Déjala vacía para conservar la contraseña actual.' : 'Mínimo 8 caracteres. Compártela por un canal seguro.'}
        >
          <Input
            id="user-password"
            type="password"
            autoComplete="new-password"
            maxLength={72}
            placeholder={isEdit ? 'Sin cambios' : 'Mínimo 8 caracteres'}
            value={form.password}
            onChange={(event) => setField('password', event.target.value)}
            invalid={Boolean(errors.password)}
            disabled={saving}
          />
        </Field>

        <label className="switch-row" htmlFor="user-active">
          <span>
            <strong>Usuario activo</strong>
            <small>{isSelf ? 'No puedes desactivar tu propio usuario.' : 'Si se desactiva, no podrá iniciar sesión.'}</small>
          </span>
          <input
            id="user-active"
            type="checkbox"
            className="switch-input"
            checked={form.active}
            onChange={(event) => setField('active', event.target.checked)}
            disabled={saving || isSelf}
          />
          <span className="switch" aria-hidden="true" />
        </label>
      </form>
    </Modal>
  );
}
