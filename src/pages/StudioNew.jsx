import { useCallback, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Brain, Clapperboard, Coins, Loader2, Rocket, Zap } from 'lucide-react';
import { errorMessage, fetchBrands, invoke, listOf } from '@/lib/api';
import { base44 } from '@/api/base44Client';
import { brandKitGaps, estimateCredits, fetchCatalog, modelLabel } from '@/lib/studio';
import { useAccount } from '@/hooks/useAccount';
import StudioStage from '@/components/studio/StudioStage';
import SectionHead from '@/components/studio/SectionHead';
import BriefDrop from '@/components/studio/BriefDrop';
import ProductPicker from '@/components/studio/ProductPicker';
import BrandKitPicker from '@/components/studio/BrandKitPicker';
import TemplatePicker from '@/components/studio/TemplatePicker';
import VolumeControl from '@/components/studio/VolumeControl';
import FormatPicker from '@/components/studio/FormatPicker';
import DirectionGrid from '@/components/studio/DirectionGrid';
import CastPicker from '@/components/studio/CastPicker';
import ModelBench from '@/components/studio/ModelBench';
import ErrorLine from '@/components/create/ErrorLine';

function Section({ children }) {
  return <section className="border-t border-white/[0.06] px-5 py-8 md:px-8 md:py-10">{children}</section>;
}

function CallSheet({ form, catalog, credits, balance, unlimited, busy, error, blocked, onSubmit }) {
  const total = form.images + form.videos;
  const short = !unlimited && typeof balance === 'number' && credits > balance;
  return (
    <div className="studio-panel rounded-panel p-5 md:p-6">
      <p className="font-mono t-caption tracking-[0.2em] text-ink-muted">CALL SHEET</p>
      <p className="mt-3 t-h2 text-ink">
        {total} <span className="text-ink-muted">ads</span>
      </p>
      <div className="mt-3 flex h-1.5 overflow-hidden rounded-full bg-white/[0.06]">
        <div className="bg-brand" style={{ width: `${(form.images / Math.max(1, total)) * 100}%` }} />
        <div className="bg-coral" style={{ width: `${(form.videos / Math.max(1, total)) * 100}%` }} />
      </div>
      <dl className="mt-4 space-y-2.5 t-body-sm">
        <div className="flex justify-between gap-3">
          <dt className="text-ink-muted">Images</dt>
          <dd className="font-mono text-ink">{form.images}</dd>
        </div>
        <div className="flex justify-between gap-3">
          <dt className="text-ink-muted">Videos</dt>
          <dd className="font-mono text-ink">{form.videos}</dd>
        </div>
        <div className="flex justify-between gap-3">
          <dt className="text-ink-muted">Formats</dt>
          <dd className="text-right font-mono text-ink">{form.aspects.join(' · ')}</dd>
        </div>
        <div className="flex justify-between gap-3">
          <dt className="text-ink-muted">Placements</dt>
          <dd className="text-right text-ink">{form.platforms.join(', ')}</dd>
        </div>
        <div className="flex justify-between gap-3">
          <dt className="text-ink-muted">Quality</dt>
          <dd className="capitalize text-ink">{form.quality}</dd>
        </div>
        <div className="flex justify-between gap-3">
          <dt className="text-ink-muted">Routing</dt>
          <dd className="text-right text-ink">
            {form.imageModel === 'auto' && form.videoModel === 'auto'
              ? 'Opus, per ad'
              : [
                  form.imageModel !== 'auto' ? modelLabel(catalog, form.imageModel) : 'Auto stills',
                  form.videos && form.videoModel !== 'auto' ? modelLabel(catalog, form.videoModel) : form.videos ? 'Auto video' : '',
                ]
                  .filter(Boolean)
                  .join(' + ')}
          </dd>
        </div>
      </dl>
      <div className="mt-5 flex items-center justify-between rounded-card bg-white/[0.04] px-4 py-3">
        <span className="inline-flex items-center gap-2 t-body-sm text-ink-muted">
          <Coins size={15} /> Estimate
        </span>
        <span className="font-mono t-label text-ink">≈ {credits.toLocaleString()} credits</span>
      </div>
      {short ? (
        <p className="mt-2 t-caption text-coral">
          You have {balance} credits. Opus will still write every ad; the ones you can't cover wait as planned.{' '}
          <Link to="/pricing" className="underline">
            Top up
          </Link>
        </p>
      ) : (
        <p className="mt-2 t-caption text-ink-muted">Reserved per ad at render. Anything that fails is refunded.</p>
      )}

      <label className="mt-5 flex cursor-pointer items-start gap-3">
        <input
          type="checkbox"
          checked={form.autopilot}
          onChange={(event) => form.set({ autopilot: event.target.checked })}
          className="mt-1 h-4 w-4 accent-[#2f5bff]"
        />
        <span>
          <span className="inline-flex items-center gap-1.5 t-label text-ink">
            <Zap size={14} /> Autopilot
          </span>
          <span className="block t-caption text-ink-muted">
            Render each batch the moment Opus writes it. Off: review the board first.
          </span>
        </span>
      </label>

      {catalog?.agent?.on ? (
        <div className="mt-4 flex items-start gap-3">
          <Clapperboard size={16} className="mt-0.5 shrink-0 text-link" />
          <span className="t-caption text-ink-muted">
            <span className="block t-label text-ink">Built by the Claude director</span>
            Every ad is made by Claude working with fal in its own studio: it boards the ad, draws each frame from your
            product photo, looks at everything it makes, redraws and retakes what is off, films, voices, cuts and
            captions in your brand kit — then a second pass grades it against your brief. The ads of one concept are
            built together: the lead ad first, the other sizes and copy derived from its frames, voice and footage, so
            the set costs far less than building each alone. Draft runs on Haiku, Pro on Sonnet, Cinematic on Opus.
          </span>
        </div>
      ) : form.videos ? (
        <label className="mt-4 flex cursor-pointer items-start gap-3">
          <input
            type="checkbox"
            checked={form.videoReview}
            onChange={(event) => form.set({ videoReview: event.target.checked })}
            className="mt-1 h-4 w-4 accent-[#2f5bff]"
          />
          <span>
            <span className="inline-flex items-center gap-1.5 t-label text-ink">
              <Clapperboard size={14} /> Director's review
            </span>
            <span className="block t-caption text-ink-muted">
              Every video is storyboarded shot by shot. With this on, Opus checks every drawn frame before anything is
              filmed, writes each shot's motion for that exact frame, and watches the dailies — redraws and retakes are
              included in the price. Off is faster, with no checks.
            </span>
          </span>
        </label>
      ) : null}

      <div className="mt-5">
        <ErrorLine text={error} />
        {blocked && !error ? <p className="t-caption text-coral">{blocked}</p> : null}
      </div>

      <button
        type="button"
        disabled={busy || total < 1 || Boolean(blocked)}
        onClick={onSubmit}
        className="studio-cta mt-4 inline-flex h-12 w-full items-center justify-center gap-2 rounded-btn t-label text-white disabled:opacity-40"
      >
        {busy ? <Loader2 size={18} className="animate-spin" /> : <Rocket size={18} />}
        {busy ? 'Opus is directing…' : 'Direct this campaign'}
      </button>
      <p className="mt-3 flex items-center justify-center gap-1.5 t-caption text-ink-muted">
        <Brain size={12} /> Orchestrated by Claude Opus 5.5 · rendered on fal
      </p>
    </div>
  );
}

export default function StudioNew() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { data: account } = useAccount();
  const { data: catalog } = useQuery({ queryKey: ['studio-catalog'], queryFn: fetchCatalog, staleTime: 600000 });

  const [state, setState] = useState({
    name: '',
    briefText: '',
    briefFiles: [],
    brief: null,
    productIds: [],
    brandId: '',
    images: 24,
    videos: 12,
    aspects: ['9:16', '4:5', '1:1'],
    platforms: ['Meta', 'Instagram', 'TikTok'],
    objective: 'conversions',
    directions: [],
    creatorIds: [],
    castMode: 'director',
    quality: 'pro',
    imageModel: 'auto',
    videoModel: 'auto',
    autopilot: true,
    videoReview: true,
    templateMode: 'auto',
    templateIds: [],
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const set = (patch) => setState((prev) => ({ ...prev, ...patch }));
  const setBrand = useCallback((brandId) => setState((prev) => ({ ...prev, brandId, templateIds: prev.brandId === brandId ? prev.templateIds : [] })), []);

  // The same lists the pickers show: the product's own kit is picked for it, and
  // a batch cannot start without a complete kit.
  const { data: products = [] } = useQuery({
    queryKey: ['studio-products'],
    queryFn: async () =>
      listOf(await base44.entities.Product.filter({ brief_status: 'ready' }, { sort: '-created_date', limit: 24 })),
  });
  const { data: brands = [] } = useQuery({ queryKey: ['brands'], queryFn: fetchBrands });
  const kit = brands.find((brand) => brand.id === state.brandId);
  const kitGaps = kit ? brandKitGaps(kit) : [];
  const blocked = !kit ? 'Pick a brand kit to build from.' : kitGaps.length ? `${kit.name || 'The kit'} needs ${kitGaps.join(', ')}.` : '';
  const form = { ...state, set };

  const credits = useMemo(
    () =>
      estimateCredits({
        images: state.images,
        videos: state.videos,
        quality: state.quality,
        imageModel: state.imageModel,
        videoModel: state.videoModel,
        catalog,
      }),
    [state.images, state.videos, state.quality, state.imageModel, state.videoModel, catalog]
  );

  const applyBrief = (brief) => {
    const patch = { brief };
    if (brief.campaign_name && !state.name) patch.name = brief.campaign_name;
    if (brief.platforms?.length) patch.platforms = brief.platforms;
    if (brief.image_count || brief.video_count) {
      patch.images = brief.image_count;
      patch.videos = brief.video_count;
    }
    const objective = String(brief.objective || '').toLowerCase().replace(/\s+/g, '_');
    if (['conversions', 'awareness', 'traffic', 'leads', 'app_installs', 'retargeting'].includes(objective)) {
      patch.objective = objective;
    }
    set(patch);
  };

  const submit = async () => {
    setBusy(true);
    setError('');
    try {
      const out = await invoke('planAdCampaign', {
        name: state.name,
        brief_text: state.briefText,
        brief_files: state.briefFiles.map((file) => file.url),
        brief: state.brief || {},
        product_id: state.productIds[0] || '',
        product_ids: state.productIds,
        brand_id: state.brandId,
        image_count: state.images,
        video_count: state.videos,
        aspect_ratios: state.aspects,
        platforms: state.platforms,
        objective: state.objective,
        directions: state.directions,
        creator_ids: state.creatorIds,
        cast_mode: state.castMode,
        quality: state.quality,
        image_model: state.imageModel,
        video_model: state.videoModel,
        autopilot: state.autopilot,
        video_review: state.videoReview,
        template_mode: state.templateMode,
        template_ids: state.templateIds,
      });
      if (!out?.campaign?.id) throw new Error(out?.error || 'The director did not start. Try again.');
      queryClient.invalidateQueries({ queryKey: ['studio-campaigns'] });
      navigate(`/studio/${out.campaign.id}`);
    } catch (err) {
      setError(errorMessage(err, 'The director did not start. Try again.'));
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <Link to="/studio" className="inline-flex items-center gap-1.5 t-label text-ink-muted hover:text-ink">
        <ArrowLeft size={16} /> Ad Studio
      </Link>

      <StudioStage>
        <div className="px-5 pb-8 pt-10 md:px-8 md:pt-14">
          <span className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.04] px-3 py-1 t-caption text-ink-muted">
            <span className="studio-pulse h-1.5 w-1.5 rounded-full bg-coral" /> New campaign
          </span>
          <h1 className="t-display mt-5 max-w-[16ch] text-ink">
            Direct a whole <span className="studio-glow-text">campaign.</span>
          </h1>
          <p className="mt-4 max-w-[58ch] t-body text-ink-muted">
            Drop a brief. Opus writes the strategy and every ad, routes each shot to the best model on fal, and
            renders image and video creative by the hundred.
          </p>
          <input
            value={state.name}
            onChange={(event) => set({ name: event.target.value })}
            placeholder="Name this campaign (optional)"
            className="mt-6 w-full max-w-[520px] border-b border-white/15 bg-transparent pb-2 t-h3 text-ink outline-none placeholder:text-ink-muted/60 focus:border-white/50"
          />
        </div>

        <div className="grid lg:grid-cols-[minmax(0,1fr)_340px]">
          <div className="min-w-0">
            <Section>
              <SectionHead number="01" title="The brief" hint="Upload the brief you'd send an agency, or just say what you need." />
              <div className="mt-6">
                <BriefDrop
                  text={state.briefText}
                  onText={(briefText) => set({ briefText })}
                  files={state.briefFiles}
                  onFiles={(briefFiles) => set({ briefFiles })}
                  brief={state.brief}
                  onBrief={applyBrief}
                />
              </div>
            </Section>

            <Section>
              <SectionHead
                number="02"
                title="What we're selling"
                hint="Pick one product or several. Each ad sells exactly one of them, true to its real photos, and no other product ever appears."
              />
              <div className="mt-6">
                <ProductPicker
                  productIds={state.productIds}
                  onProducts={(productIds) => set({ productIds })}
                  onBrand={(brandId) => setState((prev) => (prev.brandId ? prev : { ...prev, brandId }))}
                  suggestedUrl={state.brief?.product_url || ''}
                />
              </div>
            </Section>

            <Section>
              <SectionHead
                number="03"
                title="Brand kit"
                hint="Required. Every ad uses your logo, fonts and colours — and is graded on-brand before it ships."
              />
              <div className="mt-6">
                <BrandKitPicker
                  brandId={state.brandId}
                  onBrand={setBrand}
                  productBrandId={products.find((product) => product.id === state.productIds[0])?.brand_id || ''}
                />
              </div>
              {kit ? (
                <div className="mt-6">
                  <TemplatePicker
                    kit={kit}
                    mode={state.templateMode}
                    ids={state.templateIds}
                    onChange={({ mode, ids }) => set({ templateMode: mode, templateIds: ids })}
                  />
                </div>
              ) : null}
            </Section>

            <Section>
              <SectionHead number="04" title="Volume" hint="How many ads this batch. Up to 200 at once." />
              <div className="mt-6">
                <VolumeControl
                  images={state.images}
                  videos={state.videos}
                  onImages={(images) => set({ images })}
                  onVideos={(videos) => set({ videos })}
                />
              </div>
            </Section>

            <Section>
              <SectionHead number="05" title="Formats & placements" />
              <div className="mt-6">
                <FormatPicker
                  catalog={catalog}
                  aspects={state.aspects}
                  onAspects={(aspects) => set({ aspects })}
                  platforms={state.platforms}
                  onPlatforms={(platforms) => set({ platforms })}
                  objective={state.objective}
                  onObjective={(objective) => set({ objective })}
                />
              </div>
            </Section>

            <Section>
              <SectionHead
                number="06"
                title="Creative direction"
                hint="Pick the styles to explore, or let Opus choose. Add creators to cast real faces."
              />
              <div className="mt-6">
                <DirectionGrid
                  directions={catalog?.directions || []}
                  value={state.directions}
                  onChange={(directions) => set({ directions })}
                />
              </div>
              <div className="mt-8">
                <p className="t-label text-ink">Cast</p>
                <p className="mt-1 t-caption text-ink-muted">
                  {state.creatorIds.length
                    ? `${state.creatorIds.length} creator${state.creatorIds.length === 1 ? '' : 's'} cast. Their faces are locked across every frame.`
                    : 'Optional. Choose AI creators to front the people-led ads.'}
                </p>
                <div className="mt-4">
                  <CastPicker value={state.creatorIds} onChange={(creatorIds) => set({ creatorIds })} />
                </div>
                {state.creatorIds.length ? (
                  <div className="mt-4 flex flex-wrap gap-2">
                    {[
                      ['director', 'Where they fit', 'Opus puts them in the people-led ads'],
                      ['always', 'In every ad', 'Every image and video features one of them'],
                    ].map(([key, label, hint]) => (
                      <button
                        key={key}
                        type="button"
                        aria-pressed={state.castMode === key}
                        onClick={() => set({ castMode: key })}
                        className={`rounded-card border px-4 py-2.5 text-left transition-all ${
                          state.castMode === key ? 'studio-ring border-transparent bg-white/[0.06]' : 'border-white/10 hover:border-white/25'
                        }`}
                      >
                        <span className="block t-label text-ink">{label}</span>
                        <span className="block t-caption text-ink-muted">{hint}</span>
                      </button>
                    ))}
                  </div>
                ) : null}
              </div>
            </Section>

            <Section>
              <SectionHead number="07" title="The model bench" hint="The leading image and video models on fal." />
              <div className="mt-6">
                <ModelBench
                  catalog={catalog}
                  quality={state.quality}
                  onQuality={(quality) => set({ quality })}
                  imageModel={state.imageModel}
                  onImageModel={(imageModel) => set({ imageModel })}
                  videoModel={state.videoModel}
                  onVideoModel={(videoModel) => set({ videoModel })}
                  showVideo={state.videos > 0}
                />
              </div>
            </Section>
          </div>

          <aside className="border-t border-white/[0.06] p-5 md:p-8 lg:border-l lg:border-t-0">
            <div className="lg:sticky lg:top-24">
              <CallSheet
                form={form}
                catalog={catalog}
                credits={credits}
                balance={account?.balance}
                unlimited={account?.unlimited}
                busy={busy}
                error={error}
                blocked={blocked}
                onSubmit={submit}
              />
            </div>
          </aside>
        </div>
      </StudioStage>
    </div>
  );
}
