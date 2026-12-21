import type { TimelineStep } from "~/lib/portal/schemas";

/** The booking's journey from received to completed. The current step is named for screen readers. */
export function Timeline({ steps, closed }: { steps: TimelineStep[]; closed: boolean }) {
  if (!steps.length) return null;
  return (
    <div className="grid gap-3">
      <ol className="portal-timeline" aria-label="Where your booking is">
        {steps.map((step) => (
          <li
            key={step.status}
            data-reached={step.reached || undefined}
            data-current={step.current || undefined}
            aria-current={step.current ? "step" : undefined}
          >
            <span className="portal-dot" aria-hidden="true" />
            <span className="portal-step">
              {step.label}
              {step.current ? <span className="sr-only"> (where it is now)</span> : null}
              {!step.current && step.reached ? <span className="sr-only"> (done)</span> : null}
            </span>
          </li>
        ))}
      </ol>
      {closed ? <p className="text-sm text-fg-2">This request was closed.</p> : null}
    </div>
  );
}
