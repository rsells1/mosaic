import { useRef } from 'react';
import { Box, Image as ImageIcon, Mountain, Sparkles, Type, UserPlus } from 'lucide-react';
import { SHAPES } from '@/lib/layers';

const TILE =
  'group flex flex-col items-center justify-center gap-1.5 rounded-xl border border-white/[0.07] bg-white/[0.03] py-3 text-[11px] text-white/70 transition-all hover:-translate-y-0.5 hover:border-[#7d97ff]/50 hover:bg-white/[0.06] hover:text-white';

export default function AddMenu({ onText, onText3d, onShape, onElement, onUpload, onCreator, onBackgrounds }) {
  const file = useRef(null);
  return (
    <div className="border-b border-white/[0.06] px-3 pb-3 pt-4">
      <div className="t-label mb-2 px-1 text-white/50">Add</div>
      <div className="grid grid-cols-3 gap-1.5">
        <button type="button" className={TILE} onClick={onText}>
          <Type className="h-4 w-4" /> Text
        </button>
        <button type="button" className={TILE} onClick={onText3d}>
          <span className="studio-glow-text text-[15px] font-black leading-4">3D</span> 3D type
        </button>
        <button type="button" className={TILE} onClick={onElement}>
          <Sparkles className="h-4 w-4 text-[#ffb199]" /> AI element
        </button>
        <button type="button" className={TILE} onClick={onCreator}>
          <UserPlus className="h-4 w-4 text-[#9fb4ff]" /> Creator
        </button>
        <button type="button" className={TILE} onClick={() => file.current?.click()}>
          <ImageIcon className="h-4 w-4" /> Image
        </button>
        <button type="button" className={TILE} onClick={onBackgrounds}>
          <Mountain className="h-4 w-4 text-[#8ee6c4]" /> Backgrounds
        </button>
        <div className="col-span-3 rounded-xl border border-white/[0.07] bg-gradient-to-br from-[#2f5bff]/15 to-[#7c3aed]/10 p-1.5">
          <div className="mb-1 flex items-center gap-1 px-1 text-[10px] text-white/55">
            <Box className="h-3 w-3" /> 3D shapes
          </div>
          <div className="grid grid-cols-10 gap-1">
            {SHAPES.map(([key, label]) => (
              <button
                key={key}
                type="button"
                title={label}
                onClick={() => onShape(key, label)}
                className="flex h-7 items-center justify-center rounded-md bg-white/5 text-white/70 transition-colors hover:bg-[#2f5bff]/50 hover:text-white"
              >
                <ShapeGlyph shape={key} />
              </button>
            ))}
          </div>
        </div>
      </div>
      <input
        ref={file}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(event) => {
          const picked = event.target.files?.[0];
          event.target.value = '';
          if (picked) onUpload(picked);
        }}
      />
    </div>
  );
}

function ShapeGlyph({ shape }) {
  const common = { width: 14, height: 14, viewBox: '0 0 16 16', fill: 'none', stroke: 'currentColor', strokeWidth: 1.4 };
  switch (shape) {
    case 'sphere':
      return (
        <svg {...common}>
          <circle cx="8" cy="8" r="6" />
          <ellipse cx="8" cy="8" rx="6" ry="2.2" />
        </svg>
      );
    case 'torus':
    case 'ring':
      return (
        <svg {...common}>
          <ellipse cx="8" cy="8" rx="6.5" ry="4" />
          <ellipse cx="8" cy="8" rx="2.6" ry="1.4" />
        </svg>
      );
    case 'knot':
      return (
        <svg {...common}>
          <path d="M3 10c2-8 8-8 10 0-2 4-8 4-10 0z" />
        </svg>
      );
    case 'blob':
      return (
        <svg {...common}>
          <path d="M4 5c2-3 7-2 8 1s1 6-3 7-7-1-6-4 0-2 1-4z" />
        </svg>
      );
    case 'coin':
      return (
        <svg {...common}>
          <ellipse cx="8" cy="7" rx="6" ry="4" />
          <path d="M2 7v2c0 2.2 2.7 4 6 4s6-1.8 6-4V7" />
        </svg>
      );
    case 'badge':
      return (
        <svg {...common}>
          <path d="M8 1.5l1.6 2.7 3-.6-.6 3 2.5 1.4-2.5 1.4.6 3-3-.6L8 14.5l-1.6-2.7-3 .6.6-3L1.5 8l2.5-1.4-.6-3 3 .6z" />
        </svg>
      );
    case 'cube':
      return (
        <svg {...common}>
          <path d="M8 2l5.5 3v6L8 14l-5.5-3V5zM8 8l5.5-3M8 8v6M8 8L2.5 5" />
        </svg>
      );
    case 'capsule':
      return (
        <svg {...common}>
          <rect x="4.5" y="1.5" width="7" height="13" rx="3.5" />
        </svg>
      );
    case 'cone':
      return (
        <svg {...common}>
          <path d="M8 2l5 10M8 2L3 12" />
          <ellipse cx="8" cy="12" rx="5" ry="1.8" />
        </svg>
      );
    default:
      return (
        <svg {...common}>
          <circle cx="8" cy="8" r="6" />
        </svg>
      );
  }
}
