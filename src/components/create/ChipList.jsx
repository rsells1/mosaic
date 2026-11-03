import { useState } from 'react';
import { Plus } from 'lucide-react';
import Chip from '@/components/Chip';

export default function ChipList({ label, items = [], onChange, placeholder = 'Add one' }) {
  const [value, setValue] = useState('');

  const add = () => {
    const next = value.trim();
    if (!next) return;
    onChange([...items, next]);
    setValue('');
  };

  return (
    <div>
      <p className="t-label text-ink">{label}</p>
      <div className="mt-2 flex flex-wrap gap-2">
        {items.map((item, index) => (
          <Chip key={`${item}-${index}`} onRemove={() => onChange(items.filter((_, i) => i !== index))}>
            {item}
          </Chip>
        ))}
        {items.length === 0 ? <p className="t-body-sm text-ink-muted">Nothing yet.</p> : null}
      </div>
      <div className="mt-3 flex gap-2">
        <input
          className="field max-w-[280px]"
          value={value}
          placeholder={placeholder}
          onChange={(event) => setValue(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              event.preventDefault();
              add();
            }
          }}
        />
        <button
          type="button"
          onClick={add}
          className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-btn border border-line bg-raised text-ink-muted transition-colors hover:text-ink"
          aria-label={`Add to ${label}`}
        >
          <Plus size={20} strokeWidth={1.75} />
        </button>
      </div>
    </div>
  );
}