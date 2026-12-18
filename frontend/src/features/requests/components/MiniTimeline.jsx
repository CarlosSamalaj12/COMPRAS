import { REQUEST_STATUS } from '../../../utils/constants.js';
import { formatElapsedSince, getWorkflowStepIndex, WORKFLOW_STEPS } from '../../../utils/workflow.js';

export function MiniTimeline({ status, createdAt, updatedAt }) {
  const activeIndex = getWorkflowStepIndex(status);
  if (activeIndex < 0) return null;

  const isPartial = status === REQUEST_STATUS.ENTREGA_PARCIAL;
  const elapsed = formatElapsedSince(updatedAt || createdAt);
  const stageLabel = isPartial ? 'Entrega parcial' : WORKFLOW_STEPS[activeIndex]?.label || status;
  const progressPct = (activeIndex / (WORKFLOW_STEPS.length - 1)) * 100;

  return (
    <div className="mini-timeline" aria-label={`Progreso de la compra: ${stageLabel}`}>
      <div className="mini-timeline-top">
        <span className={`mini-timeline-stage ${isPartial ? 'is-partial' : ''}`}>{stageLabel}</span>
        {elapsed ? <span className="mini-timeline-age">{elapsed}</span> : null}
      </div>

      <div className="mini-timeline-track">
        <div className="mini-timeline-line" aria-hidden="true">
          <div className="mini-timeline-line-fill" style={{ width: `${progressPct}%` }} />
        </div>
        <ol className="mini-timeline-steps">
          {WORKFLOW_STEPS.map((step, idx) => {
            const done = idx < activeIndex || (idx === activeIndex && activeIndex === WORKFLOW_STEPS.length - 1);
            const current = idx === activeIndex && activeIndex < WORKFLOW_STEPS.length - 1;
            return (
              <li
                key={step.key}
                className={`mini-timeline-step ${done ? 'is-done' : ''} ${current ? 'is-current' : ''} ${current && isPartial ? 'is-partial' : ''}`.trim()}
              >
                <span className="mini-timeline-dot" aria-hidden="true" />
                <span className="mini-timeline-label">{step.label}</span>
              </li>
            );
          })}
        </ol>
      </div>
    </div>
  );
}
