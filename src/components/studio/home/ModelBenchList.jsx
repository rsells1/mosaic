function Group({ title, models }) {
  if (!models.length) return null;
  return (
    <div className="rounded-card border border-line bg-raised p-5">
      <p className="t-caption text-ink-muted">{title}</p>
      <div className="mt-2">
        {models.map((model) => (
          <div key={model.key} className="flex items-baseline justify-between gap-4 border-t border-line py-3 first:border-t-0">
            <span className="t-label text-ink">{model.label}</span>
            <span className="t-body-sm text-ink-muted">{model.vendor}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

export default function ModelBenchList({ images, videos }) {
  if (!images.length && !videos.length) return null;
  return (
    <section>
      <h2 className="t-h3 text-ink">On the bench</h2>
      <p className="mt-1 t-body-sm text-ink-muted">Every ad is routed to the model that shoots it best.</p>
      <div className="mt-4 grid gap-3 md:grid-cols-2">
        <Group title="Image models" models={images} />
        <Group title="Video models" models={videos} />
      </div>
    </section>
  );
}