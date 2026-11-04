import { FILTER_GROUPS } from '@/lib/creators';

export default function CreatorFilters({ groups = FILTER_GROUPS, filters, onToggle, onClear }) {
  const activeCount = Object.values(filters).reduce((sum, list) => sum + list.length, 0);

  return (
    <div className="space-y-4">
      {groups.map((group) => (
        <div key={group.key}>
          <p className="t-caption text-ink-muted">{group.label}</p>
          <div className="no-scrollbar mt-2 flex gap-1.5 overflow-x-auto pb-1">
            {group.options.map((option) => {
              const active = (filters[group.key] || []).includes(option.value);
              return (
                <button
                  key={option.value}
                  type="button"
                  aria-pressed={active}
                  onClick={() => onToggle(group.key, option.value)}
                  className={`shrink-0 rounded-chip border px-2.5 py-1 t-caption transition-colors ${
                    active
                      ? 'border-transparent bg-ink text-canvas'
                      : 'border-line bg-raised text-ink-muted hover:text-ink'
                  }`}
                >
                  {option.label}
                </button>
              );
            })}
          </div>
        </div>
      ))}

      {activeCount > 0 ? (
        <button
          type="button"
          onClick={onClear}
          className="t-caption text-link underline-offset-2 hover:underline"
        >
          Clear {activeCount} filter{activeCount === 1 ? '' : 's'}
        </button>
      ) : null}
    </div>
  );
}