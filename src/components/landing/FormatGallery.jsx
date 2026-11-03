import FormatDiagram from '@/components/format/FormatDiagram';
import { FORMATS } from '@/lib/formats';

export default function FormatGallery() {
  return (
    <section className="border-t border-line">
      <div className="mx-auto max-w-[1200px] px-4 py-16 md:px-6 md:py-24">
        <h2 className="t-h2 max-w-[26ch] text-ink">Five formats that keep people watching.</h2>
        <p className="mt-3 max-w-[52ch] t-body text-ink-muted">
          Every video is vertical, captioned and built around one product.
        </p>
        <div className="mt-10 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {FORMATS.map((format, index) => (
            <article
              key={format.id}
              className={`rounded-card border border-line bg-raised p-6 ${
                index === 0 ? 'sm:col-span-2 lg:col-span-2' : ''
              }`}
            >
              <div className="flex items-start gap-4">
                <FormatDiagram id={format.id} />
                <div>
                  <h3 className="t-h3 text-ink">{format.name}</h3>
                  <p className="mt-1 max-w-[34ch] t-body-sm text-ink-muted">{format.desc}</p>
                </div>
              </div>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}