import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { Info, RotateCcw, X } from 'lucide-react';
import { Button } from '../../../components/Button.jsx';
import {
  CLOSED_ARCHIVED_PRESET,
  DEFAULT_ARCHIVED_STATUSES,
  REQUEST_STATUS,
  STATUS_LIST
} from '../../../utils/constants.js';
import { pluralize } from '../../../utils/format.js';

function setsEqual(listA, listB) {
  if (listA.length !== listB.length) return false;
  const setA = new Set(listA);
  return listB.every((item) => setA.has(item));
}

export function ArchiveRulesSheet({
  open,
  onClose,
  archivedStatuses = DEFAULT_ARCHIVED_STATUSES,
  teamArchivedStatuses = DEFAULT_ARCHIVED_STATUSES,
  counts = null,
  canManageTeam = false,
  hasLocalOverride = false,
  saving = false,
  onSave,
  onResetToTeam
}) {
  const [draft, setDraft] = useState(() => [...archivedStatuses]);

  useEffect(() => {
    if (open) {
      setDraft([...archivedStatuses]);
    }
  }, [open, archivedStatuses]);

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

  const draftSet = useMemo(() => new Set(draft), [draft]);

  const orderedStatuses = useMemo(() => {
    // Ponemos primero los estados típicamente finales (Entregado, Cancelado, No Autorizado) para acceso rápido.
    const priority = new Set(CLOSED_ARCHIVED_PRESET);
    return [
      ...STATUS_LIST.filter((item) => priority.has(item.value)),
      ...STATUS_LIST.filter((item) => !priority.has(item.value))
    ];
  }, []);

  const summary = useMemo(() => {
    if (!counts) return null;
    let archived = 0;
    let active = 0;
    for (const item of STATUS_LIST) {
      const value = counts[item.value] || 0;
      if (draftSet.has(item.value)) archived += value;
      else active += value;
    }
    return { archived, active };
  }, [counts, draftSet]);

  const toggleStatus = (statusValue) => {
    setDraft((current) =>
      current.includes(statusValue)
        ? current.filter((item) => item !== statusValue)
        : [...current, statusValue]
    );
  };

  const isDefaultPreset = setsEqual(draft, DEFAULT_ARCHIVED_STATUSES);
  const isClosedPreset = setsEqual(draft, CLOSED_ARCHIVED_PRESET);
  const isNonePreset = draft.length === 0;
  const unchanged = setsEqual(draft, archivedStatuses);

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
        aria-labelledby="archive-rules-title"
      >
        <div className="sheet-handle-wrap" aria-hidden="true">
          <span className="sheet-handle" />
        </div>

        <header className="sheet-header">
          <div>
            <h2 id="archive-rules-title" className="sheet-title">
              Reglas de auto-archivo
            </h2>
            <p className="sheet-subtitle">
              Elige qué estados se mueven automáticamente a <strong>Archivadas</strong> para mantener limpia tu bandeja.
            </p>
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

        <div className="sheet-body">
          <div className="sheet-presets" role="group" aria-label="Ajustes rápidos">
            <button
              type="button"
              className={`sheet-preset-chip ${isDefaultPreset ? 'is-active' : ''}`}
              onClick={() => setDraft([...DEFAULT_ARCHIVED_STATUSES])}
              disabled={saving}
            >
              Por defecto (Entregado + Cancelado)
            </button>
            <button
              type="button"
              className={`sheet-preset-chip ${isClosedPreset ? 'is-active' : ''}`}
              onClick={() => setDraft([...CLOSED_ARCHIVED_PRESET])}
              disabled={saving}
            >
              Incluir No Autorizado
            </button>
            <button
              type="button"
              className={`sheet-preset-chip ${isNonePreset ? 'is-active' : ''}`}
              onClick={() => setDraft([])}
              disabled={saving}
            >
              Ninguno
            </button>
          </div>

          <ul className="archive-rule-list" aria-label="Estados que se archivan automáticamente">
            {orderedStatuses.map((item) => {
              const checked = draftSet.has(item.value);
              const count = counts ? counts[item.value] || 0 : null;
              return (
                <li key={item.value} className="archive-rule-row">
                  <label className="archive-rule-label">
                    <span className="archive-rule-left">
                      <span className={`archive-rule-dot tone-bg-${item.tone}`} aria-hidden="true" />
                      <span className="archive-rule-name">{item.value}</span>
                      {count !== null ? <span className="archive-rule-count">{count}</span> : null}
                    </span>

                    <button
                      type="button"
                      role="switch"
                      aria-checked={checked}
                      aria-label={`Archivar automáticamente ${item.value}`}
                      className={`toggle-switch ${checked ? 'is-on' : ''}`}
                      onClick={() => toggleStatus(item.value)}
                      disabled={saving}
                    >
                      <span className="toggle-switch-thumb" />
                    </button>
                  </label>
                </li>
              );
            })}
          </ul>

          {draftSet.has(REQUEST_STATUS.NO_PROCESADO) ? (
            <div className="alert alert-warning">
              <Info size={16} aria-hidden="true" />
              <span>
                Tienes activado <strong>“No Procesado”</strong>: todas las solicitudes nuevas se enviarán directo a{' '}
                <strong>Archivadas</strong> en lugar de verse en Activas.
              </span>
            </div>
          ) : null}

          <div className="sheet-summary-callout">
            <Info size={17} aria-hidden="true" />
            <div>
              {summary ? (
                <p>
                  <strong>{pluralize(summary.archived, 'solicitud', 'solicitudes')}</strong> se verán en{' '}
                  <strong>Archivadas</strong> · <strong>{summary.active}</strong> en <strong>Activas</strong>.
                </p>
              ) : (
                <p>
                  <strong>{pluralize(draft.length, 'estado')}</strong> configurado para archivado automático.
                </p>
              )}
              <small>
                {canManageTeam
                  ? 'Al guardar, estas reglas se aplican para todo el equipo en tiempo real.'
                  : hasLocalOverride
                    ? 'Estás usando una vista personalizada en este dispositivo.'
                    : 'Puedes personalizar tu vista en este dispositivo sin afectar al resto del equipo.'}
              </small>
            </div>
          </div>
        </div>

        <footer className="sheet-footer">
          {!canManageTeam && hasLocalOverride ? (
            <Button
              variant="secondary"
              onClick={() => {
                onResetToTeam?.();
              }}
              disabled={saving}
            >
              <RotateCcw size={15} aria-hidden="true" /> Usar del equipo
            </Button>
          ) : (
            <Button
              variant="secondary"
              onClick={() => setDraft([...(canManageTeam ? DEFAULT_ARCHIVED_STATUSES : teamArchivedStatuses)])}
              disabled={saving || setsEqual(draft, canManageTeam ? DEFAULT_ARCHIVED_STATUSES : teamArchivedStatuses)}
            >
              Restablecer
            </Button>
          )}

          <Button
            onClick={() => onSave?.(draft)}
            loading={saving}
            disabled={unchanged && (canManageTeam || !hasLocalOverride)}
          >
            Guardar reglas
          </Button>
        </footer>
      </section>
    </div>,
    document.body
  );
}
