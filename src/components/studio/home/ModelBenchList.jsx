import { motion } from 'framer-motion';

function Group({ title, models }) {
  if (!models.length) return null;
  return (
    <div>
      <p className="pb-2 text-[11px] font-medium uppercase tracking-[0.08em] text-ink-muted">{title}</p>
      {models.map((model) => (
        <div key={model.key} className="flex items-baseline justify-between gap-4 border-t border-line py-4">
          <span className="text-[16px] font-medium text-ink">{model.label}</span>
          <span className="t-body-sm text-ink-muted">{model.vendor}</span>
        </div>
      ))}
    </div>
  );
}

export default function ModelBenchList({ images, videos }) {
  if (!images.length && !videos.length) return null;
  return (
    <motion.section initial={{ opacity: 0 }} whileInView={{ opacity: 1 }} viewport={{ once: true }} transition={{ duration: 0.5 }}
      className="grid gap-8 lg:grid-cols-12">
      <div className="lg:col-span-4">
        <p className="text-[11px] font-medium uppercase tracking-[0.08em] text-ink-muted">On the bench</p>
        <p className="mt-3 max-w-[28ch] t-body-sm text-ink-muted">Every ad is routed to the model that shoots it best.</p>
      </div>
      <div className="grid gap-10 md:grid-cols-2 lg:col-span-8">
        <Group title="Image" models={images} />
        <Group title="Video" models={videos} />
      </div>
    </motion.section>
  );
}