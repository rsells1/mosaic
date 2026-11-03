import { Image } from '@/components/ui/image';
import PlayTriangle from '@/components/PlayTriangle';
import { cn } from '@/lib/utils';

export default function VideoTile({
  src,
  alt = '',
  caption,
  onClick,
  showPlay = false,
  className,
  children,
  rounded = 'rounded-card',
  playClassName = '',
}) {
  const Comp = onClick ? 'button' : 'div';
  return (
    <Comp
      {...(onClick ? { type: 'button', onClick } : {})}
      className={cn(
        'group relative block w-full overflow-hidden border border-line bg-tint',
        rounded,
        onClick && 'transition-shadow duration-200 hover:shadow-hover',
        className
      )}
    >
      {src ? (
        <Image
          src={src}
          alt={alt}
          className="absolute inset-0 h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
        />
      ) : null}
      {onClick || showPlay ? (
        <span
          className={cn(
            'absolute inset-0 grid place-items-center text-white',
            playClassName
          )}
          style={{ filter: 'drop-shadow(0 2px 10px rgba(0,0,0,0.35))' }}
        >
          <PlayTriangle size={26} className="transition-transform duration-200 group-hover:scale-110" />
        </span>
      ) : null}
      {caption ? (
        <span className="absolute bottom-2 left-2 rounded-chip bg-[#121218]/72 px-2 py-[3px] t-caption text-white backdrop-blur-sm">
          {caption}
        </span>
      ) : null}
      {children}
    </Comp>
  );
}