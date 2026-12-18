import { ShieldAlert, ShieldCheck, ShieldX, Lock } from 'lucide-react';
import { APPROVAL_STATUS } from '../../../utils/constants.js';
import { formatDateTime } from '../../../utils/format.js';

/**
 * Sello visual de autorización para tarjetas y vista de detalle.
 */
export function ApprovalBanner({ request, detailed = false }) {
  if (!request) return null;
  const state = request.approvalStatus || APPROVAL_STATUS.NONE;
  if (state === APPROVAL_STATUS.NONE) return null;

  if (state === APPROVAL_STATUS.APPROVED) {
    return (
      <div className={`approval-seal is-approved ${detailed ? 'is-detailed' : ''}`}>
        <span className="approval-seal-icon" aria-hidden="true">
          <ShieldCheck size={16} />
        </span>
        <div className="approval-seal-copy">
          <strong>
            Compra autorizada
            {request.approvalDecidedByName ? ` · ${request.approvalDecidedByName}` : ''}
          </strong>
          {detailed && request.approvalDecidedAt ? (
            <small>{formatDateTime(request.approvalDecidedAt)}</small>
          ) : null}
          {request.approvalDecisionNote ? <span>{request.approvalDecisionNote}</span> : null}
        </div>
      </div>
    );
  }

  if (state === APPROVAL_STATUS.PENDING) {
    return (
      <div className={`approval-seal is-pending ${detailed ? 'is-detailed' : ''}`}>
        <span className="approval-seal-icon" aria-hidden="true">
          <ShieldAlert size={16} />
        </span>
        <div className="approval-seal-copy">
          <strong>
            Pendiente de autorización
            {request.approvalTargetName ? ` · ${request.approvalTargetName}` : ''}
          </strong>
          {request.approvalRequestNote ? (
            <span>“{request.approvalRequestNote}”</span>
          ) : (
            <span>
              <Lock size={11} aria-hidden="true" /> Bloqueada para compra hasta recibir aprobación
            </span>
          )}
          {detailed && request.approvalRequestedByName ? (
            <small>
              Solicitó {request.approvalRequestedByName}
              {request.approvalRequestedAt ? ` · ${formatDateTime(request.approvalRequestedAt)}` : ''}
            </small>
          ) : null}
        </div>
      </div>
    );
  }

  if (state === APPROVAL_STATUS.REJECTED) {
    return (
      <div className={`approval-seal is-rejected ${detailed ? 'is-detailed' : ''}`}>
        <span className="approval-seal-icon" aria-hidden="true">
          <ShieldX size={16} />
        </span>
        <div className="approval-seal-copy">
          <strong>
            Compra no autorizada
            {request.approvalDecidedByName ? ` · ${request.approvalDecidedByName}` : ''}
          </strong>
          {request.approvalDecisionNote ? <span>Motivo: {request.approvalDecisionNote}</span> : null}
          {detailed && request.approvalDecidedAt ? (
            <small>{formatDateTime(request.approvalDecidedAt)}</small>
          ) : null}
        </div>
      </div>
    );
  }

  return null;
}
