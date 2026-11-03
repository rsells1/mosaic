import SceneStrip from '@/components/create/SceneStrip';

export default function ScriptCard({ script, index, onChange, disabled, accent }) {
  const hooks = [script.hook, script.alt_hook].filter(Boolean);

  return (
    <article
      className={`rounded-card border p-5 transition-colors ${
        script.selected && !disabled ? 'border-line bg-raised' : 'border-line bg-canvas'
      }`}
    >
      <div className="flex items-start justify-between gap-3">
        <p className="t-label text-ink">Script {index + 1}</p>
        <label className="flex items-center gap-2 t-caption text-ink-muted">
          <input
            type="checkbox"
            checked={Boolean(script.selected)}
            disabled={disabled}
            onChange={(event) => onChange({ selected: event.target.checked }, true)}
            className="h-4 w-4 accent-[var(--brand)]"
          />
          Render this
        </label>
      </div>

      <SceneStrip scenes={script.scenes} />
      <p className="mt-2 t-caption text-ink-muted">Timeline · coral marks the hook</p>

      <p className="mt-4 t-caption text-ink-muted">Hook</p>
      <div className="mt-2 flex flex-wrap gap-2">
        {hooks.map((hook, hookIndex) => {
          const active = hook === script.hook;
          return (
            <button
              key={`${hook}-${hookIndex}`}
              type="button"
              disabled={disabled}
              onClick={() =>
                !active && onChange({ hook: script.alt_hook, alt_hook: script.hook }, true)
              }
              style={
                active && accent
                  ? { borderColor: accent, backgroundColor: `${accent}1f` }
                  : undefined
              }
              className={`max-w-full rounded-chip border px-3 py-1.5 text-left t-body-sm transition-colors ${
                active
                  ? 'border-[#2F5BFF] bg-brand-soft text-ink'
                  : 'border-line bg-raised text-ink-muted hover:text-ink'
              }`}
            >
              {hook}
            </button>
          );
        })}
      </div>

      <p className="mt-4 t-caption text-ink-muted">Body</p>
      <textarea
        rows={4}
        className="field mt-1 resize-y"
        value={script.body || ''}
        disabled={disabled}
        onChange={(event) => onChange({ body: event.target.value })}
        onBlur={() => onChange({}, true)}
      />

      <p className="mt-3 t-caption text-ink-muted">Call to action</p>
      <input
        className="field mt-1"
        value={script.cta || ''}
        disabled={disabled}
        onChange={(event) => onChange({ cta: event.target.value })}
        onBlur={() => onChange({}, true)}
      />
    </article>
  );
}