const STEPS = [
  { title: 'Drop the brief', text: 'PDF, deck, doc or a few lines. Opus reads it into audience, messages, offer and guardrails.' },
  { title: 'Opus directs', text: 'A big idea, distinct concepts, then every ad written: copy, frame, motion, spoken line.' },
  { title: 'Routed to the best model', text: 'Each shot goes to the fal model that does it best, with automatic fallbacks.' },
  { title: 'Hundreds of ads', text: 'Images and videos in every format, rendered in parallel. Export straight to your ad manager.' },
];

export default function StudioSteps() {
  return (
    <section>
      <h2 className="t-h3 text-ink">How it works</h2>
      <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {STEPS.map((step, index) => (
          <div key={step.title} className="rounded-card border border-line bg-raised p-5">
            <span className="t-caption text-ink-muted">Step {index + 1}</span>
            <p className="mt-2 t-label text-ink">{step.title}</p>
            <p className="mt-1 t-body-sm text-ink-muted">{step.text}</p>
          </div>
        ))}
      </div>
    </section>
  );
}