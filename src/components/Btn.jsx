import { cn } from '@/lib/utils';

const VARIANTS = {
  primary: 'bg-brand text-white hover:bg-brand-hover',
  secondary: 'border border-line bg-raised text-ink hover:shadow-hover',
  quiet: 'text-ink-muted hover:bg-tint hover:text-ink',
  danger: 'border border-line bg-raised text-danger hover:bg-tint',
};

const SIZES = {
  sm: 'h-9 px-3',
  md: 'h-11 px-4',
  lg: 'h-12 px-6',
};

export default function Btn({
  variant = 'primary',
  size = 'md',
  className,
  as: Tag = 'button',
  ...props
}) {
  return (
    <Tag
      className={cn(
        'inline-flex select-none items-center justify-center gap-2 rounded-btn t-label transition-[background-color,color,box-shadow,border-color,transform] duration-150 active:translate-y-[0.5px] disabled:pointer-events-none disabled:opacity-40',
        VARIANTS[variant],
        SIZES[size],
        className
      )}
      {...props}
    />
  );
}