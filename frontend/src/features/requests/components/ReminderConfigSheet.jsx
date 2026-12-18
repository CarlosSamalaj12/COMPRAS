import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { BellRing, Clock, Send, X } from 'lucide-react';
import { Button } from '../../../components/Button.jsx';
import { toast } from '../../../store/toastStore.js';
import { requestsApi } from '../services/requestsService.js';

export function ReminderConfigSheet({ open, config, onClose, onSaved }) {
  const [enabled, setEnabled] = useState(true);
  const [time, setTime] = useState('08:00');
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);

  useEffect(() => {
    if (open && config) {
      setEnabled(config.enabled !== false);
      setTime(config.time || '08:00');
    }
  }, [open, config]);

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

  if (!open) return null;

  const handleSave = async () => {
    if (saving) return;
    setSaving(true);
    try {
      const updated = await requestsApi.updateReminderConfig({ enabled, time });
      toast.success(
        updated.enabled
          ? `Alerta diaria programada a las ${updated.time}.`
          : 'Alerta diaria desactivada.'
      );
      onSaved?.(updated);
      onClose?.();
    } catch (error) {
      toast.error(error?.message || 'No se pudo guardar la alerta diaria.');
    } finally {
      setSaving(false);
    }
  };

  const handleTest = async () => {
    if (testing) return;
    setTesting(true);
    try {
      const res = await requestsApi.testReminder();
      if (res?.sent) {
        toast.success('Recordatorio de prueba enviado a tus dispositivos suscritos.');
      } else {
        toast.info('No hay compras atrasadas ni pendientes para hoy.');
      }
    } catch (error) {
      toast.error(error?.message || 'No se pudo enviar la alerta de prueba.');
    } finally {
      setTesting(false);
    }
  };

  return createPortal(
    <div
      className="sheet-backdrop"
      onMouseDown={(event) => {
        if (!saving && event.target === event.currentTarget) onClose?.();
      }}
    >
      <section className="sheet-panel" role="dialog" aria-modal="true" aria-labelledby="reminder-sheet-title">
        <div className="sheet-handle-wrap" aria-hidden="true">
          <span className="sheet-handle" />
        </div>

        <header className="sheet-header">
          <div>
            <h2 id="reminder-sheet-title" className="sheet-title">
              Alerta diaria de seguimiento
            </h2>
            <p className="sheet-subtitle">
              Recibe un aviso Push automático cuando llegue la fecha de solicitudes programadas o compras del día.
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
          <div className="reminder-row-card">
            <div className="reminder-row-copy">
              <strong>
                <BellRing size={16} aria-hidden="true" /> Notificación Push matutina
              </strong>
              <span>Avisa al equipo de Compras y Admin si hay compras para hoy o atrasadas.</span>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={enabled}
              aria-label="Activar notificación diaria"
              className={`toggle-switch ${enabled ? 'is-on' : ''}`}
              onClick={() => setEnabled((prev) => !prev)}
              disabled={saving}
            >
              <span className="toggle-switch-thumb" />
            </button>
          </div>

          <div className={`reminder-time-card ${!enabled ? 'is-muted' : ''}`}>
            <label htmlFor="reminder-time-input" className="reminder-time-label">
              <Clock size={16} aria-hidden="true" />
              <span>Hora del recordatorio diario</span>
            </label>
            <input
              id="reminder-time-input"
              type="time"
              className="input reminder-time-input"
              value={time}
              onChange={(event) => event.target.value && setTime(event.target.value)}
              disabled={saving || !enabled}
            />
          </div>

          <Button variant="secondary" full onClick={handleTest} loading={testing} disabled={saving}>
            <Send size={15} aria-hidden="true" /> Probar alerta en mi dispositivo
          </Button>
        </div>

        <footer className="sheet-footer">
          <Button variant="secondary" onClick={() => (!saving ? onClose?.() : null)} disabled={saving}>
            Cancelar
          </Button>
          <Button onClick={handleSave} loading={saving}>
            Guardar alerta
          </Button>
        </footer>
      </section>
    </div>,
    document.body
  );
}
