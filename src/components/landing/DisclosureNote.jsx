import { Info } from 'lucide-react';

export default function DisclosureNote() {
  return (
    <section className="border-t border-line">
      <div className="mx-auto max-w-[1200px] px-4 py-12 md:px-6 md:py-16">
        <div className="flex max-w-[68ch] items-start gap-3 rounded-card bg-brand-soft p-6">
          <Info size={20} strokeWidth={1.75} className="mt-[2px] shrink-0 text-ink" />
          <p className="t-body-sm text-ink">
            Everything on Mosaic is AI-generated. Every creator is a synthetic persona — never a real
            person — and each video carries an AI disclosure. Nothing here is a customer testimonial.
          </p>
        </div>
      </div>
    </section>
  );
}