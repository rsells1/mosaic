import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { base44 } from '@/api/base44Client';
import Stepper from '@/components/Stepper';
import ModeSwitch from '@/components/create/ModeSwitch';
import StepProduct from '@/components/create/StepProduct';
import StepStyle from '@/components/create/StepStyle';
import StepVideos from '@/components/create/StepVideos';

export default function Create() {
  const [step, setStep] = useState(1);
  const [product, setProduct] = useState(null);
  const [format, setFormat] = useState('problem_solution');
  const [creatorId, setCreatorId] = useState(
    () => new URLSearchParams(window.location.search).get('creator') || ''
  );
  // Direction from the casting page: /create?creator=&line=&energy=&setting=
  const [casting, setCasting] = useState(() => {
    const params = new URLSearchParams(window.location.search);
    return {
      line: (params.get('line') || '').slice(0, 120),
      energy: params.get('energy') || '',
      setting: params.get('setting') || '',
    };
  });
  const [project, setProject] = useState(null);
  const [scripts, setScripts] = useState([]);
  const [seconds, setSeconds] = useState(30);
  // A reference clip picked in the UGC library: /create?template=<id>
  const [templateId, setTemplateId] = useState(
    () => new URLSearchParams(window.location.search).get('template') || ''
  );

  // /create?image=<image ad> starts a video project from a picture already made.
  const [imageAdId] = useState(
    () => new URLSearchParams(window.location.search).get('image') || ''
  );

  const { data: prefilled } = useQuery({
    queryKey: ['image-ad-prefill', imageAdId],
    enabled: Boolean(imageAdId),
    queryFn: async () => {
      const ad = await base44.entities.ImageAd.get(imageAdId);
      const loaded = ad.product_id
        ? await base44.entities.Product.get(ad.product_id).catch(() => null)
        : null;
      return { ad, product: loaded };
    },
  });

  useEffect(() => {
    if (!prefilled) return;
    if (prefilled.product) setProduct(prefilled.product);
    if (prefilled.ad?.creator_id) setCreatorId(prefilled.ad.creator_id);
    setStep(2);
  }, [prefilled]);

  // The picture only seeds the project while the product still matches it.
  const startFrameId =
    prefilled?.ad && (!prefilled.ad.product_id || prefilled.ad.product_id === product?.id)
      ? prefilled.ad.id
      : '';

  const updateScript = (id, patch, commit) => {
    const current = scripts.find((script) => script.id === id);
    if (!current) return;
    const next = { ...current, ...patch };
    setScripts((prev) => prev.map((script) => (script.id === id ? next : script)));
    if (commit) {
      base44.entities.Script
        .update(id, {
          hook: next.hook,
          alt_hook: next.alt_hook,
          body: next.body,
          cta: next.cta,
          selected: Boolean(next.selected),
        })
        .catch(() => {});
    }
  };

  const { data: brand } = useQuery({
    queryKey: ['brand', product?.brand_id],
    queryFn: () => base44.entities.Brand.get(product.brand_id),
    enabled: Boolean(product?.brand_id),
  });
  const accent = brand?.palette?.[0]?.hex || '';

  const activeStep = !product ? 1 : step;

  return (
    <div className="mx-auto max-w-[920px]">
      <ModeSwitch mode="video" />
      <div className="mt-5">
        <Stepper step={activeStep} />
      </div>
      <div className="mt-6 rounded-panel border border-line bg-raised p-5 md:p-8 lg:p-10">
        {activeStep === 1 ? (
          <StepProduct
            product={product}
            onProduct={setProduct}
            onNext={() => setStep(2)}
          />
        ) : null}

        {activeStep === 2 ? (
          <StepStyle
            product={product}
            format={format}
            creatorId={creatorId}
            templateId={templateId}
            onTemplate={setTemplateId}
            accent={accent}
            casting={casting}
            onCasting={(patch) => setCasting((prev) => ({ ...prev, ...patch }))}
            seconds={seconds}
            onSeconds={setSeconds}
            imageAdId={startFrameId}
            onSelect={(patch) => {
              if (patch.format) setFormat(patch.format);
              if (patch.creatorId) setCreatorId(patch.creatorId);
            }}
            project={project}
            scripts={scripts}
            onScriptsReady={(nextProject, nextScripts) => {
              setProject(nextProject);
              setScripts(nextScripts || []);
            }}
            onScriptsChange={updateScript}
            onNext={() => setStep(3)}
            onBack={() => setStep(1)}
          />
        ) : null}

        {activeStep === 3 && project ? <StepVideos project={project} /> : null}
      </div>
    </div>
  );
}