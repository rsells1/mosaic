/** A small row of mutually exclusive choices, used for Energy and Setting. */
export default function Segmented({ label, options, value, onChange }) {
  return (
    <div className="flex flex-wrap items-center gap-3">
      <span className="w-16 shrink-0 t-caption text-ink-muted">{label}</span>
      <div role="group" aria-label={label} className="flex flex-wrap gap-0.5 rounded-btn border border-line bg-canvas p-[3px]">
        {options.map((option) => {
          const on = option.key === value;
          return (
            <button
              key={option.key}
              type="button"
              aria-pressed={on}
              onClick={() => onChange(option.key)}
              className={`inline-flex min-h-9 items-center gap-1.5 rounded-[8px] px-3 text-[13px] font-medium text-ink transition-colors ${
                on ? 'bg-line' : 'hover:bg-tint'
              }`}
            >
              {option.swatch ? (
                <span className="h-2.5 w-2.5 rounded-[3px] border border-line" style={{ background: option.swatch }} />
              ) : null}
              {option.name}
            </button>
          );
        })}
      </div>
    </div>
  );
}