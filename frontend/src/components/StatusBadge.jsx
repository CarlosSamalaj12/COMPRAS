import { STATUS_META } from '../utils/constants.js';

export function StatusBadge({ status, short = false, withDot = true }) {
  const meta = STATUS_META[status] || { tone: 'neutral', short: status };
  return (
    <span className={`status-badge tone-${meta.tone}`}>
      {withDot ? <span className="status-dot" aria-hidden="true" /> : null}
      <span>{short ? meta.short || status : status}</span>
    </span>
  );
}
