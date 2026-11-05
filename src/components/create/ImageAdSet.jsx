import ImageAdSlot from '@/components/create/ImageAdSlot';

export default function ImageAdSet({ ads }) {
  if (!ads || ads.length === 0) return null;

  return (
    <section>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <p className="t-label text-ink">Image ads from this project</p>
        <p className="t-caption text-ink-muted">Same creator, same product, your brand type</p>
      </div>
      <div className="mt-3 grid grid-cols-2 gap-3 md:grid-cols-4 md:gap-4">
        {ads.map((ad) => (
          <ImageAdSlot key={ad.id} adId={ad.id} />
        ))}
      </div>
    </section>
  );
}