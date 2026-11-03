export default function PlayTriangle({ size = 22, className = '' }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
      className={className}
    >
      <path d="M8 5.2v13.6L19 12 8 5.2Z" />
    </svg>
  );
}