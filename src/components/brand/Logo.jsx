export function Mark({ size = 28, className = '' }) {
  const height = Math.round((size * 78) / 100);
  return (
    <svg
      viewBox="0 0 100 78"
      width={size}
      height={height}
      className={`logo-mark shrink-0 ${className}`}
      aria-hidden="true"
      focusable="false"
    >
      <rect width="44" height="78" rx="9" fill="#2F5BFF" />
      <polygon fill="#F5F4F0" points="17,30 31,39 17,48" />
      <rect className="logo-tile-ink" x="52" width="48" height="36" rx="9" fill="#121218" />
      <rect x="52" y="42" width="48" height="36" rx="9" fill="#FF6B4A" />
    </svg>
  );
}

export default function Logo({ size = 28, className = '', wordClassName = '' }) {
  return (
    <span className={`inline-flex items-center gap-2.5 ${className}`}>
      <Mark size={size} />
      <span
        className={`text-[20px] font-medium leading-none tracking-[-0.035em] text-ink ${wordClassName}`}
        style={{ letterSpacing: '-0.035em' }}
      >
        mosaic
      </span>
    </span>
  );
}