const SHELL =
  'flex aspect-[9/16] w-9 shrink-0 flex-col gap-[3px] rounded-chip border border-line bg-canvas p-[3px]';

function Bar({ className = '' }) {
  return <div className={`rounded-[2px] ${className}`} />;
}

export default function FormatDiagram({ id }) {
  if (id === 'unboxing') {
    return (
      <div className={SHELL} aria-hidden="true">
        <Bar className="h-2/5 bg-brand-soft" />
        <Bar className="h-1 w-3/4 bg-[#121218]/20" />
        <Bar className="h-1 w-1/2 bg-[#121218]/20" />
        <Bar className="mt-auto h-2 bg-[#FF6B4A]/70" />
      </div>
    );
  }

  if (id === 'testimonial_style') {
    return (
      <div className={SHELL} aria-hidden="true">
        <div className="grid h-2/5 place-items-center rounded-[3px] bg-[#121218]/10">
          <div className="h-3 w-3 rounded-full bg-[#121218]/60" />
        </div>
        <Bar className="h-1 w-full bg-[#121218]/20" />
        <Bar className="h-1 w-2/3 bg-[#121218]/20" />
        <Bar className="mt-auto h-2 bg-[#2F5BFF]/70" />
      </div>
    );
  }

  if (id === 'three_reasons') {
    return (
      <div className={SHELL} aria-hidden="true">
        <Bar className="h-1.5 w-full bg-[#2F5BFF]/80" />
        <Bar className="h-1.5 w-full bg-[#2F5BFF]/55" />
        <Bar className="h-1.5 w-full bg-[#2F5BFF]/30" />
        <Bar className="mt-auto h-2 bg-[#121218]/15" />
      </div>
    );
  }

  if (id === 'green_screen') {
    return (
      <div className={SHELL} aria-hidden="true">
        <div className="relative h-3/5 rounded-[3px] bg-brand-soft">
          <div className="absolute bottom-1 left-1 h-3 w-3 rounded-full bg-[#121218]/50" />
        </div>
        <Bar className="mt-auto h-1 w-full bg-[#121218]/20" />
        <Bar className="h-2 w-2/3 bg-[#FF6B4A]/70" />
      </div>
    );
  }

  return (
    <div className={SHELL} aria-hidden="true">
      <Bar className="h-2 w-full bg-[#FF6B4A]/70" />
      <Bar className="h-1 w-2/3 bg-[#121218]/20" />
      <Bar className="mt-auto h-2.5 w-full bg-[#2F5BFF]/70" />
      <Bar className="h-1 w-1/2 bg-[#121218]/15" />
    </div>
  );
}