import { motion } from 'framer-motion';

const STEPS = [
  { title: 'Drop the brief', text: 'PDF, deck, doc or a few lines. Opus reads it into audience, messages, offer and guardrails.' },
  { title: 'Opus directs', text: 'A big idea, distinct concepts, then every ad written: copy, frame, motion, spoken line.' },
  { title: 'Routed to the best model', text: 'Each shot goes to the fal model that does it best, with automatic fallbacks.' },
  { title: 'Hundreds of ads', text: 'Images and videos in every format, rendered in parallel. Export straight to your ad manager.' },
];

export default function StudioSteps() {
  return (
    <motion.section initial={{ opacity: 0 }} whileInView={{ opacity: 1 }} viewport={{ once: true }} transition={{ duration: 0.5 }}>
      <p className="text-[11px] font-medium uppercase tracking-[0.08em] text-ink-muted">How it works</p>
      <div className="mt-6 grid gap-8 sm:grid-cols-2 lg:grid-cols-4 lg:gap-12">
        {STEPS.map((step, index) => (
          <div key={step.title} className="border-t border-ink pt-4">
            <p className="t-caption text-ink-muted">0{index + 1}</p>
            <p className="mt-3 font-serif text-[1.75rem] leading-tight text-ink">{step.title}</p>
            <p className="mt-2 text-[15px] leading-relaxed text-ink-muted">{step.text}</p>
          </div>
        ))}
      </div>
    </motion.section>
  );
}