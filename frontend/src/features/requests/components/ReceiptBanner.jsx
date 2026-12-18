import { AlertTriangle, BellRing, CheckCircle2 } from 'lucide-react';
import { RECEIPT_STATUS } from '../../../utils/constants.js';
import { formatDateTime } from '../../../utils/format.js';
import { formatElapsedSince, isTerminalStatus } from '../../../utils/workflow.js';

/**
 * Muestra sellos de recepción (Recibido confirmado / Faltante o daño)
 * y alertas de seguimiento enviadas por el área solicitante.
 */
export function ReceiptBanner({ request, detailed = false }) {
  if (!request) return null;
  const receiptState = request.receiptStatus || RECEIPT_STATUS.NONE;
  const terminal = isTerminalStatus(request.status);
  const hasNudge = !terminal && Number(request.nudgeCount || 0) > 0;

  if (receiptState === RECEIPT_STATUS.NONE && !hasNudge) return null;

  return (
    <div className="receipt-banners-stack">
      {receiptState === RECEIPT_STATUS.CONFIRMED ? (
        <div className={`receipt-seal is-confirmed ${detailed ? 'is-detailed' : ''}`}>
          <span className="receipt-seal-icon" aria-hidden="true">
            <CheckCircle2 size={15} />
          </span>
          <div className="receipt-seal-copy">
            <strong>
              Recibido confirmado
              {request.receiptConfirmedByName ? ` · ${request.receiptConfirmedByName}` : ''}
            </strong>
            {request.receiptNote ? <span>{request.receiptNote}</span> : null}
            {detailed && request.receiptConfirmedAt ? (
              <small>{formatDateTime(request.receiptConfirmedAt)}</small>
            ) : null}
          </div>
        </div>
      ) : null}

      {receiptState === RECEIPT_STATUS.ISSUE ? (
        <div className={`receipt-seal is-issue ${detailed ? 'is-detailed' : ''}`}>
          <span className="receipt-seal-icon" aria-hidden="true">
            <AlertTriangle size={15} />
          </span>
          <div className="receipt-seal-copy">
            <strong>
              Faltante / daño reportado
              {request.receiptConfirmedByName ? ` · ${request.receiptConfirmedByName}` : ''}
            </strong>
            {request.receiptNote ? <span>{request.receiptNote}</span> : null}
            {detailed && request.receiptConfirmedAt ? (
              <small>{formatDateTime(request.receiptConfirmedAt)}</small>
            ) : null}
          </div>
        </div>
      ) : null}

      {hasNudge ? (
        <div className={`receipt-seal is-nudged ${detailed ? 'is-detailed' : ''}`}>
          <span className="receipt-seal-icon" aria-hidden="true">
            <BellRing size={15} />
          </span>
          <div className="receipt-seal-copy">
            <strong>
              Seguimiento solicitado{request.nudgeCount > 1 ? ` (×${request.nudgeCount})` : ''}
              {request.lastNudgeAt ? ` · ${formatElapsedSince(request.lastNudgeAt)}` : ''}
            </strong>
            {request.lastNudgeNote ? (
              <span>“{request.lastNudgeNote}”</span>
            ) : (
              <span>
                {request.lastNudgeByName || request.areaName} solicita actualización de este pedido
              </span>
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}
