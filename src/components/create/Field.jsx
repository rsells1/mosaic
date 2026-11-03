export default function Field({ label, hint, children }) {
  return (
    <label className="block">
      <span className="t-label text-ink">{label}</span>
      <div className="mt-2">{children}</div>
      {hint ? <span className="mt-1.5 block t-caption text-ink-muted">{hint}</span> : null}
    </label>
  );
}