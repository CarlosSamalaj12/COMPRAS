import { useState } from 'react';
import {
  Building2,
  Layers,
  Pencil,
  Plus,
  Power,
  PowerOff,
  ShieldCheck,
  Trash2,
  UserPlus,
  Users
} from 'lucide-react';
import { Button } from '../components/Button.jsx';
import { ConfirmDialog } from '../components/ConfirmDialog.jsx';
import { PageHeader } from '../components/PageHeader.jsx';
import { EmptyState, ErrorState, LoadingBlock } from '../components/StateViews.jsx';
import { AreaFormModal } from '../features/admin/components/AreaFormModal.jsx';
import { UserFormModal } from '../features/admin/components/UserFormModal.jsx';
import { useAdminCatalog } from '../features/admin/hooks/useAdminCatalog.js';
import { usersApi } from '../features/admin/services/adminService.js';
import { catalogApi } from '../services/catalogService.js';
import { useAuthStore } from '../store/authStore.js';
import { toast } from '../store/toastStore.js';
import { ROLE_META, ROLES } from '../utils/constants.js';
import { initials } from '../utils/format.js';

export function AdminPage() {
  const currentUser = useAuthStore((state) => state.user);
  const { areasResource, usersResource, reloadAreas, reloadUsers } = useAdminCatalog();

  const [tab, setTab] = useState('areas');
  const [areaModal, setAreaModal] = useState({ open: false, area: null });
  const [userModal, setUserModal] = useState({ open: false, user: null });
  const [deleteArea, setDeleteArea] = useState(null);
  const [deleteUser, setDeleteUser] = useState(null);
  const [busyKey, setBusyKey] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const areas = areasResource.data || [];
  const users = usersResource.data || [];

  const toggleArea = async (area) => {
    setBusyKey(`area-${area.id}`);
    try {
      await catalogApi.updateArea(area.id, { active: !area.active });
      toast.success(`Área ${area.active ? 'desactivada' : 'activada'}: ${area.name}`);
      reloadAreas();
    } catch (error) {
      toast.error(error?.message || 'No se pudo actualizar el área.');
    } finally {
      setBusyKey(null);
    }
  };

  const toggleUser = async (user) => {
    setBusyKey(`user-${user.id}`);
    try {
      await usersApi.update(user.id, { active: !user.active });
      toast.success(`Usuario ${user.active ? 'desactivado' : 'activado'}: ${user.name}`);
      reloadUsers();
    } catch (error) {
      toast.error(error?.message || 'No se pudo actualizar el usuario.');
    } finally {
      setBusyKey(null);
    }
  };

  const confirmDeleteArea = async () => {
    if (!deleteArea) return;
    setDeleting(true);
    try {
      await catalogApi.removeArea(deleteArea.id);
      toast.success(`Área eliminada: ${deleteArea.name}`);
      setDeleteArea(null);
      reloadAreas();
      reloadUsers();
    } catch (error) {
      toast.error(error?.message || 'No se pudo eliminar el área.');
    } finally {
      setDeleting(false);
    }
  };

  const confirmDeleteUser = async () => {
    if (!deleteUser) return;
    setDeleting(true);
    try {
      await usersApi.remove(deleteUser.id);
      toast.success(`Usuario eliminado: ${deleteUser.name}`);
      setDeleteUser(null);
      reloadUsers();
    } catch (error) {
      toast.error(error?.message || 'No se pudo eliminar el usuario.');
    } finally {
      setDeleting(false);
    }
  };

  const areaSaved = () => {
    toast.success(areaModal.area ? 'Área actualizada.' : 'Área creada.');
    setAreaModal({ open: false, area: null });
    reloadAreas();
    reloadUsers();
  };

  const userSaved = () => {
    toast.success(userModal.user ? 'Usuario actualizado.' : 'Usuario creado.');
    setUserModal({ open: false, user: null });
    reloadUsers();
  };

  return (
    <>
      <PageHeader
        eyebrow="Configuración"
        title="Administración"
        subtitle="Gestiona las áreas de uso, los usuarios, sus roles y el destino de los pedidos."
      />

      <section className="page-content">
        <div className="tabs" role="tablist" aria-label="Secciones de administración">
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'areas'}
            className={`tab ${tab === 'areas' ? 'is-active' : ''}`}
            onClick={() => setTab('areas')}
          >
            <Layers size={17} aria-hidden="true" /> Áreas
            <span className="tab-count">{areas.length}</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'users'}
            className={`tab ${tab === 'users' ? 'is-active' : ''}`}
            onClick={() => setTab('users')}
          >
            <Users size={17} aria-hidden="true" /> Usuarios
            <span className="tab-count">{users.length}</span>
          </button>
        </div>

        {tab === 'areas' ? (
          <div role="tabpanel" aria-label="Áreas de uso" className="admin-section">
            <div className="section-heading">
              <div>
                <h2>Áreas de uso</h2>
                <p>Las áreas operativas piden. Las marcadas como destino de pedidos reciben las solicitudes.</p>
              </div>
              <Button size="sm" onClick={() => setAreaModal({ open: true, area: null })}>
                <Plus size={17} aria-hidden="true" /> Nueva área
              </Button>
            </div>

            {areasResource.status === 'loading' && !areasResource.data ? <LoadingBlock /> : null}
            {areasResource.status === 'error' && !areasResource.data ? (
              <ErrorState error={areasResource.error} onRetry={reloadAreas} />
            ) : null}
            {areasResource.data && areas.length === 0 ? (
              <EmptyState
                icon={Building2}
                title="No hay áreas registradas"
                message="Crea la primera área de uso para que los usuarios puedan asignarse."
                action={
                  <Button size="sm" onClick={() => setAreaModal({ open: true, area: null })}>
                    <Plus size={16} aria-hidden="true" /> Nueva área
                  </Button>
                }
              />
            ) : null}

            {areas.length > 0 ? (
              <div className="admin-grid">
                {areas.map((area) => {
                  const busy = busyKey === `area-${area.id}`;
                  return (
                    <article key={area.id} className={`card admin-card ${!area.active ? 'is-inactive' : ''}`.trim()}>
                      <div className="admin-card-top">
                        <span className="admin-card-icon">
                          <Building2 size={19} aria-hidden="true" />
                        </span>
                        <div className="admin-card-badges">
                          {area.isPurchasing ? (
                            <span className="badge badge-teal">
                              <ShieldCheck size={13} aria-hidden="true" /> Destino de pedidos
                            </span>
                          ) : null}
                          <span className={`badge ${area.active ? 'badge-green' : 'badge-neutral'}`}>
                            {area.active ? 'Activa' : 'Inactiva'}
                          </span>
                        </div>
                      </div>
                      <h3>{area.name}</h3>
                      <p className="admin-card-desc">{area.description || 'Sin descripción.'}</p>
                      <div className="admin-card-actions">
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => setAreaModal({ open: true, area })}
                          disabled={busy}
                        >
                          <Pencil size={15} aria-hidden="true" /> Editar
                        </Button>
                        <Button variant="ghost" size="sm" onClick={() => toggleArea(area)} loading={busy}>
                          {area.active ? (
                            <>
                              <PowerOff size={15} aria-hidden="true" /> Desactivar
                            </>
                          ) : (
                            <>
                              <Power size={15} aria-hidden="true" /> Activar
                            </>
                          )}
                        </Button>
                        <button
                          type="button"
                          className="icon-btn icon-btn-ghost icon-btn-danger"
                          onClick={() => setDeleteArea(area)}
                          disabled={busy}
                          aria-label={`Eliminar área ${area.name}`}
                          title="Eliminar área"
                        >
                          <Trash2 size={17} />
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>
            ) : null}
          </div>
        ) : (
          <div role="tabpanel" aria-label="Usuarios y encargados" className="admin-section">
            <div className="section-heading">
              <div>
                <h2>Usuarios y encargados</h2>
                <p>Asigna un área, un rol y controla quién puede iniciar sesión.</p>
              </div>
              <Button size="sm" onClick={() => setUserModal({ open: true, user: null })} disabled={areas.length === 0}>
                <UserPlus size={17} aria-hidden="true" /> Nuevo usuario
              </Button>
            </div>

            {usersResource.status === 'loading' && !usersResource.data ? <LoadingBlock /> : null}
            {usersResource.status === 'error' && !usersResource.data ? (
              <ErrorState error={usersResource.error} onRetry={reloadUsers} />
            ) : null}
            {usersResource.data && users.length === 0 ? (
              <EmptyState
                icon={Users}
                title="No hay usuarios"
                message="Crea el primer usuario y asígnale un área y un rol."
                action={
                  <Button size="sm" onClick={() => setUserModal({ open: true, user: null })}>
                    <Plus size={16} aria-hidden="true" /> Nuevo usuario
                  </Button>
                }
              />
            ) : null}

            {users.length > 0 ? (
              <div className="card admin-users-card">
                <ul className="admin-users-list">
                  {users.map((user) => {
                    const busy = busyKey === `user-${user.id}`;
                    const isSelf = user.id === currentUser?.id;
                    const roleMeta = ROLE_META[user.role] || { label: user.role, tone: 'neutral' };
                    return (
                      <li key={user.id} className={`admin-user-row ${!user.active ? 'is-inactive' : ''}`.trim()}>
                        <span className="avatar" aria-hidden="true">
                          {initials(user.name)}
                        </span>
                        <div className="admin-user-info">
                          <p className="admin-user-name">
                            {user.name} {isSelf ? <span className="self-tag">Tú</span> : null}
                          </p>
                          <p className="admin-user-email">{user.email}</p>
                          <div className="admin-user-badges">
                            <span className={`badge badge-${roleMeta.tone}`}>{roleMeta.label}</span>
                            <span className="badge badge-neutral">{user.areaName || 'Sin área'}</span>
                            <span className={`badge ${user.active ? 'badge-green' : 'badge-neutral'}`}>
                              {user.active ? 'Activo' : 'Inactivo'}
                            </span>
                          </div>
                        </div>
                        <div className="admin-user-actions">
                          <button
                            type="button"
                            className="icon-btn icon-btn-outline"
                            onClick={() => setUserModal({ open: true, user })}
                            aria-label={`Editar usuario ${user.name}`}
                            title="Editar"
                            disabled={busy}
                          >
                            <Pencil size={16} />
                          </button>
                          <button
                            type="button"
                            className="icon-btn icon-btn-outline"
                            onClick={() => toggleUser(user)}
                            aria-label={user.active ? `Desactivar usuario ${user.name}` : `Activar usuario ${user.name}`}
                            title={user.active ? 'Desactivar' : 'Activar'}
                            disabled={busy || isSelf}
                          >
                            {user.active ? <PowerOff size={16} /> : <Power size={16} />}
                          </button>
                          <button
                            type="button"
                            className="icon-btn icon-btn-outline icon-btn-danger"
                            onClick={() => setDeleteUser(user)}
                            aria-label={`Eliminar usuario ${user.name}`}
                            title="Eliminar"
                            disabled={busy || isSelf}
                          >
                            <Trash2 size={16} />
                          </button>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ) : null}

            <p className="admin-footnote">
              Los encargados con rol <strong>Compras</strong> deben pertenecer a un área marcada como{' '}
              <strong>destino de pedidos</strong>. Solo ellos aparecen como destinatarios en las nuevas solicitudes.
            </p>
          </div>
        )}
      </section>

      <AreaFormModal
        open={areaModal.open}
        area={areaModal.area}
        onClose={() => setAreaModal({ open: false, area: null })}
        onSaved={areaSaved}
      />

      <UserFormModal
        open={userModal.open}
        user={userModal.user}
        areas={areas}
        currentUser={currentUser}
        onClose={() => setUserModal({ open: false, user: null })}
        onSaved={userSaved}
      />

      <ConfirmDialog
        open={Boolean(deleteArea)}
        onClose={() => (deleting ? null : setDeleteArea(null))}
        onConfirm={confirmDeleteArea}
        title="Eliminar área de uso"
        message={`¿Eliminar el área “${deleteArea?.name || ''}”? Los usuarios asignados quedarán sin área y las solicitudes históricas conservarán el nombre.`}
        confirmLabel="Eliminar área"
        loading={deleting}
      />

      <ConfirmDialog
        open={Boolean(deleteUser)}
        onClose={() => (deleting ? null : setDeleteUser(null))}
        onConfirm={confirmDeleteUser}
        title="Eliminar usuario"
        message={`¿Eliminar a “${deleteUser?.name || ''}”? Sus solicitudes históricas se conservarán con su nombre, pero el usuario ya no podrá iniciar sesión.`}
        confirmLabel="Eliminar usuario"
        loading={deleting}
      />
    </>
  );
}
