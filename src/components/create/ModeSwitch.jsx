import { Link } from 'react-router-dom';

const MODES = [
  { id: 'video', label: 'Video ads', to: '/create' },
  { id: 'image', label: 'Image ads', to: '/create/image' },
  { id: 'studio', label: 'Ad Studio · batch', to: '/studio/new' },
];

export default function ModeSwitch({ mode }) {
  return (
    <div className="inline-flex rounded-btn border border-line bg-canvas p-1">
      {MODES.map((item) => {
        const active = item.id === mode;
        return (
          <Link
            key={item.id}
            to={item.to}
            aria-current={active ? 'page' : undefined}
            className={`rounded-[7px] px-3 py-1.5 t-label transition-colors ${
              active ? 'bg-raised text-ink shadow-hover' : 'text-ink-muted hover:text-ink'
            }`}
          >
            {item.label}
          </Link>
        );
      })}
    </div>
  );
}