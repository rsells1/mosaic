export default function SectionHead({ number, title, hint = '', aside = null }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div>
        <p className="font-mono t-caption tracking-[0.2em] text-ink-muted">{number}</p>
        <h2 className="mt-1 t-h3 text-ink">{title}</h2>
        {hint ? <p className="mt-1 max-w-[60ch] t-body-sm text-ink-muted">{hint}</p> : null}
      </div>
      {aside}
    </div>
  );
}
