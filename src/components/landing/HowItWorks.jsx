const STEPS = [
  {
    n: '01',
    title: 'Paste a link',
    body: 'Drop in a product page. Mosaic reads it and pulls out the benefits, the audience and the price.',
  },
  {
    n: '02',
    title: 'Pick a style and AI creator',
    body: 'Choose one of five formats and a synthetic creator. You get three scripts, each with two hooks.',
  },
  {
    n: '03',
    title: 'Download your videos',
    body: 'Three captioned 9:16 videos, ready to post. Try another hook on any one of them.',
  },
];

export default function HowItWorks() {
  return (
    <section className="border-t border-line">
      <div className="mx-auto max-w-[1200px] px-4 py-16 md:px-6 md:py-24">
        <h2 className="t-h2 max-w-[24ch] text-ink">Three steps, then you post.</h2>
        <div className="mt-10 grid gap-8 md:mt-14 md:grid-cols-3 md:gap-12">
          {STEPS.map((step) => (
            <div key={step.n}>
              <p className="t-caption text-ink-muted">{step.n}</p>
              <h3 className="mt-3 t-h3 text-ink">{step.title}</h3>
              <p className="mt-2 max-w-[38ch] t-body-sm text-ink-muted">{step.body}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}