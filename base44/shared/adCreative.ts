// Image ad creative. An image ad is not a photo with a caption: it is a designed
// frame, built from the brand kit's own palette and type, laid out so it still
// reads in a feed that is already moving. Everything here turns a brand kit plus
// a product brief into (a) four ad layouts, (b) the copy each layout carries and
// (c) the direction the image model renders.

const clean = (value, max = 160) => String(value || '').replace(/\s+/g, ' ').trim().slice(0, max);

// Words a line should never end on: a phrase cut there reads like a sentence
// that stopped halfway.
const STOP = new Set([
  'a', 'an', 'and', 'as', 'at', 'because', 'by', 'for', 'from', 'in', 'is', 'it',
  'of', 'on', 'or', 'our', 'than', 'that', 'the', 'to', 'when', 'with', 'your',
]);

// Reduces a sentence to the short, whole phrase an ad can carry: the first
// clause when it stands on its own ("Save 35% on your first order" → "Save
// 35%"), otherwise as many whole words as fit without ending mid-thought.
export function shorten(value, maxWords = 6, maxChars = 44) {
  const text = clean(value, 240);
  if (!text) return '';

  const clauses = text
    .split(/\s*(?:[,;:–—]|\bwhen\b|\bon\b|\bwith\b|\bfor\b|\bbecause\b)\s*/i)
    .map((part) => part.trim())
    .filter(Boolean);
  const first = clean(clauses[0], 60).replace(/[.,]$/, '');
  if (first && first.split(' ').length >= 2 && first.length <= maxChars) return first;

  const kept = [];
  for (const word of text.split(' ').filter(Boolean)) {
    if (kept.length >= maxWords) break;
    if ([...kept, word].join(' ').length > maxChars) break;
    kept.push(word);
  }
  while (kept.length > 1 && STOP.has(kept[kept.length - 1].toLowerCase().replace(/[.,]$/, ''))) kept.pop();
  return kept.join(' ').replace(/[.,]$/, '');
}

// A headline has to read as a finished thought, so it keeps its whole phrase
// ("Save 35% on your first order") instead of stopping at the first clause.
export function sentence(value, maxWords = 8, maxChars = 48) {
  const kept = [];
  for (const word of clean(value, 240).split(' ').filter(Boolean)) {
    if (kept.length >= maxWords) break;
    if ([...kept, word].join(' ').length > maxChars) break;
    kept.push(word);
  }
  while (kept.length > 1 && STOP.has(kept[kept.length - 1].toLowerCase().replace(/[.,]$/, ''))) kept.pop();
  return kept.join(' ').replace(/[,;:–—]$/, '').trim();
}

// --- Brand kit → design tokens -------------------------------------------

function normalize(value) {
  const raw = String(value || '').trim().replace(/^#/, '');
  if (!/^([0-9a-f]{3}|[0-9a-f]{6})$/i.test(raw)) return '';
  const full = raw.length === 3 ? raw.split('').map((c) => c + c).join('') : raw;
  return `#${full.toLowerCase()}`;
}

function toRgb(value) {
  const hex = normalize(value);
  if (!hex) return null;
  return [1, 3, 5].map((start) => parseInt(hex.slice(start, start + 2), 16) / 255);
}

function channel(value) {
  return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
}

function luminance(value) {
  const rgb = toRgb(value);
  if (!rgb) return 0.5;
  return 0.2126 * channel(rgb[0]) + 0.7152 * channel(rgb[1]) + 0.0722 * channel(rgb[2]);
}

function saturation(value) {
  const rgb = toRgb(value);
  if (!rgb) return 0;
  const max = Math.max(...rgb);
  const min = Math.min(...rgb);
  return max === 0 ? 0 : (max - min) / max;
}

export function contrastRatio(a, b) {
  const la = luminance(a);
  const lb = luminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

function readableOn(background) {
  return contrastRatio(background, '#ffffff') >= contrastRatio(background, '#111111')
    ? '#ffffff'
    : '#111111';
}

// The kit's palette and type, resolved to the three jobs an ad frame needs:
// something to read on, something to read, and something to hold a shape.
export function brandCreative(brand) {
  const palette = (Array.isArray(brand?.palette) ? brand.palette : [])
    .map((entry) => ({ hex: normalize(entry?.hex), role: clean(entry?.role, 24).toLowerCase() }))
    .filter((entry) => entry.hex);

  const byRole = (pattern) => palette.find((entry) => pattern.test(entry.role))?.hex || '';
  const byLight = [...palette].sort((a, b) => luminance(a.hex) - luminance(b.hex));
  const darkest = byLight[0]?.hex || '';
  const lightest = byLight[byLight.length - 1]?.hex || '';

  const ink = byRole(/ink|text|type|foreground/) || (darkest && luminance(darkest) < 0.45 ? darkest : '#111111');
  const paper =
    byRole(/paper|background|bg|surface|canvas|white/) ||
    (lightest && luminance(lightest) > 0.82 ? lightest : '#ffffff');

  const vivid = [...palette].sort((a, b) => saturation(b.hex) - saturation(a.hex))[0]?.hex || '';
  const accentRole = byRole(/accent|primary|brand|highlight|cta|button|link/);
  const accent =
    [accentRole, vivid].find(
      (candidate) => candidate && candidate !== ink && candidate !== paper && contrastRatio(candidate, ink) > 1.5
    ) || (palette.length > 1 ? palette[1].hex : ink);

  const details = Array.isArray(brand?.font_details) ? brand.font_details : [];
  const pickFont = (pattern) => details.find((item) => pattern.test(clean(item?.role, 24)));
  // A kit often files its display face under the body role, spelled out as a
  // weight variant ("BrandSans-Black"), so the heaviest family wins the headline.
  const heading =
    pickFont(/head|display|title|primary/) ||
    details.find((item) => /black|heavy|xbold|extrabold|bold|display/i.test(clean(item?.family, 40))) ||
    details[0] ||
    null;
  const body = pickFont(/body|text|paragraph|secondary|caption/) || details[1] || heading || null;

  const headingFamily = clean(heading?.family || (Array.isArray(brand?.fonts) ? brand.fonts[0] : ''), 40);
  const bodyFamily = clean(body?.family || headingFamily, 40);
  const serif = /serif|playfair|georgia|times|garamond|recoleta|canela|lora|didot|bodoni|freight|slab/i.test(
    headingFamily
  );

  return {
    ink,
    paper,
    accent,
    onAccent: readableOn(accent),
    headingFamily,
    bodyFamily,
    serif,
    tone: clean(brand?.tone, 90),
    audience: clean(brand?.audience, 120),
    tagline: clean(brand?.tagline, 90),
    claims: (Array.isArray(brand?.key_claims) ? brand.key_claims : []).map((item) => clean(item, 60)).filter(Boolean),
    avoid: (Array.isArray(brand?.words_to_avoid) ? brand.words_to_avoid : [])
      .map((item) => clean(item, 24))
      .filter(Boolean),
    hasPalette: palette.length > 0,
  };
}

function typeFace(tokens) {
  if (!tokens.headingFamily) return 'a heavy condensed sans-serif';
  return tokens.serif
    ? `${tokens.headingFamily}, keeping its serif letterforms`
    : `${tokens.headingFamily}, keeping its own letter shapes`;
}

// --- Copy ----------------------------------------------------------------

export const AD_LAYOUTS = ['hook', 'review', 'benefits', 'offer'];

const LAYOUT_NAME = {
  hook: 'Big-type hook',
  review: 'Proof card',
  benefits: 'Three reasons',
  offer: 'Offer burst',
};

export const layoutName = (layout) => LAYOUT_NAME[layout] || LAYOUT_NAME.hook;

// Everything the frame will say, and nothing it does not need: one headline,
// one supporting line, one chip, up to three pills.
export function adCopy({ layout = 'hook', product, brand, hooks = [] }) {
  const brief = product?.brief || {};
  const tokens = brandCreative(brand);

  const benefits = (Array.isArray(brief.benefits) ? brief.benefits : [])
    .map((item) => sentence(item, 8, 46))
    .filter(Boolean);
  const claims = tokens.claims.map((item) => sentence(item, 6, 36)).filter(Boolean);
  const tagline = sentence(tokens.tagline, 7, 40);
  const title = shorten(product?.title, 4, 28) || 'this';
  const price = clean(brief.price, 14);
  const hook = hooks.map((item) => sentence(item, 8, 44)).filter(Boolean);
  const badge = price || 'Shop now';

  // Each line is taken from a different part of the kit, so one ad never says
  // the same thing twice in two different places.
  const used = new Set();
  const take = (candidates) => {
    const fresh = candidates.find((item) => item && !used.has(item.toLowerCase()));
    const pick = fresh || candidates.find(Boolean) || '';
    if (pick) used.add(pick.toLowerCase());
    return pick;
  };

  if (layout === 'review') {
    const headline = take([benefits[1], benefits[0], claims[0], tagline, `Why ${title}?`]);
    const quote = take([benefits[0], claims[0], tagline, hook[0]]);
    return { headline, subline: quote, badge, pills: [] };
  }

  if (layout === 'benefits') {
    const pills = [...benefits.slice(0, 3), ...claims]
      .map((item) => shorten(item, 3, 22))
      .filter(Boolean)
      .slice(0, 3);
    // The pills already say the benefits, so the headline takes the brand's own
    // line instead of repeating the first pill.
    pills.forEach((item) => used.add(item.toLowerCase()));
    const headline = take([tagline, claims[0], title, hook[0]]);
    return { headline, subline: '', badge, pills };
  }

  if (layout === 'offer') {
    const headline = take([tagline, claims[0], benefits[0], hook[0], `Meet ${title}`]);
    const subline = take([benefits[2], benefits[1], benefits[0]]);
    return { headline, subline, badge, pills: [] };
  }

  const headline = take([benefits[0], claims[0], tagline, hook[0], `Meet ${title}`]);
  const subline = take([benefits[1], claims[0], tagline]);
  return { headline, subline, badge, pills: [] };
}

// --- Direction -----------------------------------------------------------

export function imageAdPrompt({
  layout = 'hook',
  creator,
  product,
  brand,
  headline,
  subline,
  badge,
  pills,
  hasProduct,
  styleRefs = [],
}) {
  const tokens = brandCreative(brand);
  const brief = product?.brief || {};
  const words = clean(headline, 90);
  const support = clean(subline, 60);
  const chip = clean(badge, 16);
  const list = (Array.isArray(pills) ? pills : []).map((item) => clean(item, 30)).filter(Boolean).slice(0, 3);
  const benefit = Array.isArray(brief.benefits) ? clean(brief.benefits[0], 90) : '';

  const person =
    'Reference 1 is the creator exactly as photographed from this angle: keep this exact person — same face, same hair, same skin tone, same features, same build. Do not restyle, beautify or age them.';

  const productLine = hasProduct
    ? 'Reference 2 is the product photo. The object they hold is that exact product, unchanged: same shape, same packaging, same printing, same colours, same proportions. Never redraw, rewrite, add or invent any text, label or logo on it. It is a real object in the room, lit by the same light as the face, not a pasted cut-out.'
    : `They present ${product?.title || 'the product'} to the camera, turned enough to read clearly.`;

  const palette = `Brand colours, used for every graphic element and nothing else: deep ink ${tokens.ink} for type, paper ${tokens.paper} for cards and bands, accent ${tokens.accent} for shapes and chips, and ${tokens.onAccent} for any type that sits on the accent.`;

  const type = `Type: the headline is set in ${typeFace(tokens)}, extra bold, tight tracking, sentence case, two lines at most, the biggest thing in the frame. Every smaller line is set in ${tokens.bodyFamily || 'the same face'} at a third of that size, in capitals with wide tracking.`;

  const photo =
    'Photography: chest-up, real skin texture, one soft key light from one side, shallow depth of field, the background uncluttered — a plain warm wall or a single clean surface, nothing busy or distracting behind the creator. Shot with the polish of a premium campaign, still believable as a phone photo.';

  const style = styleRefs.length
    ? `Reference ${styleRefs.join(' and ')} ${styleRefs.length > 1 ? 'are examples' : 'is an example'} of this brand's own campaign imagery: match its art direction, its photographic polish, its colour balance and the way it crops people and product. Copy nothing else from it — not its words, not its prices, not its layout, not any logo.`
    : '';

  const mood = `Brand feel: ${tokens.tone || 'warm and confident'}.${tokens.audience ? ` This is made for ${tokens.audience}.` : ''}${benefit ? ` It has to make this clear at a glance: ${benefit}.` : ''}`;

  const safe =
    'Everything sits inside a clear 6% margin: no band, card, chip or line of type touches the edge of the frame. Keep all type clear of the top 12% and the bottom 18% of the frame — apps draw their own controls there — and keep all type off the face and off the product\'s own lettering.';

  const design =
    'Built like a modern direct-to-consumer ad, not a snapshot: one oversized headline in tight capitals, a flat brand-colour block behind it, the photograph big and full-bleed underneath, one small chip. Left-aligned on a real grid with real margins, never centred and never symmetrical. Type hierarchy is loud: the key figure or word in the headline is set at roughly twice the size of the rest of the line. It has to read in one glance, muted, while someone scrolls.';

  const expression =
    'Genuine, sellable emotion on the face: a mid-laugh grin or wide-eyed surprise, eyebrows up, head slightly tilted toward the product — a face worth stopping on.';

  const layouts = {
    hook: `Layout, a big-type hook: the creator is centred and close to the lens, chest-up, ${expression} The product is held large beside their face, about a third of the frame wide and clearly readable. A solid ${tokens.accent} block fills the top of the frame from just inside the top margin, and the headline "${words.toUpperCase()}" sits on it in ${tokens.onAccent} capitals, left aligned, two or three lines, with any figure or percentage in it set at double the size of the words around it. A ${tokens.paper} rounded chip with ${tokens.ink} type sits at the lower left holding "${chip}". Nothing crosses the face or the product.`,
    review: `Layout, a proof card: the creator sits on the left of the frame, product lifted beside their cheek, ${expression} The headline "${words}" runs across the top in ${tokens.paper} over a soft dark scrim so it stays legible. In the lower half, floating over the photo with a soft shadow and tilted a few degrees, sits a clean ${tokens.paper} rounded card with straight corners: five ${tokens.accent} stars in a row, then the line "${support}" in ${tokens.ink}${chip ? `, and a ${tokens.accent} capitals footer reading "${chip}"` : ''}. The card is a flat UI shape, not a photo of paper.`,
    benefits: `Layout, three reasons: the product is pushed toward the lens so it looks large in the lower right, sharp and clearly readable, the creator's face upper left in bright daylight, ${expression} The headline "${words}" sits across the top in ${tokens.ink} on a ${tokens.paper} block that bleeds to the top edge inside the margin. Three ${tokens.paper} rounded pills stack down the left side on one vertical line, evenly spaced, each with a ${tokens.accent} check mark and one line of ${tokens.ink} type at a bold weight: ${list.map((item) => `"${item}"`).join(', ')}.${chip ? ` A small ${tokens.accent} chip with ${tokens.onAccent} type sits beneath the lowest pill reading "${chip}".` : ''}`,
    offer: `Layout, an offer burst: the product is the hero, held toward the lens as the sharpest, largest object in the frame, the creator's laughing face just behind it, slightly out of focus. A big ${tokens.accent} circular sticker with a thin ${tokens.paper} ring sits at the upper right over the product, and "${chip}" fills it in ${tokens.onAccent} extra-bold capitals — the boldest thing in the frame. The headline "${words}" runs across the top in ${tokens.ink} on a ${tokens.paper} block${support ? `, with "${support}" under it in smaller caps` : ''}.`,
    hook: `Layout, a big-type hook: the creator is centred and chest-up, product held at chest height and turned to the lens, eyes on the camera, confident mid-sentence expression. A flat ${tokens.accent} band runs the full width across the top, starting below the top margin, carrying the headline "${words}" in ${tokens.onAccent}, left aligned, two lines. A ${tokens.paper} rounded chip with ${tokens.ink} type sits at the lower left holding "${chip}". The photo fills the rest of the frame and nothing crosses the face or the product.`,
    review: `Layout, a proof card: the creator sits on the left of the frame, product lifted beside their cheek, a pleased, slightly surprised expression. The headline "${words}" runs across the top in ${tokens.paper} over a soft dark scrim so it stays legible. In the lower half, floating over the photo with a soft shadow, sits a clean ${tokens.paper} rounded card with straight corners: five ${tokens.accent} stars in a row, then the line "${support}" in ${tokens.ink}${chip ? `, and a ${tokens.accent} capitals footer reading "${chip}"` : ''}. The card is a flat UI shape, not a photo of paper.`,
    benefits: `Layout, three reasons: the product is held close and large in the lower right, sharp and clearly readable, the creator's face upper left in bright daylight with both eyes to the lens. The headline "${words}" sits across the top in ${tokens.ink} on a ${tokens.paper} band. Three ${tokens.paper} rounded pills stack down the left side on one vertical line, evenly spaced, each with a ${tokens.accent} check mark and one line of ${tokens.ink} type: ${list.map((item) => `"${item}"`).join(', ')}.${chip ? ` A small ${tokens.accent} chip with ${tokens.onAccent} type sits beneath the lowest pill reading "${chip}".` : ''}`,
    offer: `Layout, an offer burst: the product is the hero, held toward the lens as the sharpest, largest object in the frame, the creator's smiling face just behind it, slightly out of focus. A ${tokens.accent} circular sticker with a thin ${tokens.paper} ring sits at the upper right of the product and holds "${chip}" in ${tokens.onAccent} extra-bold capitals. The headline "${words}" runs across the top in ${tokens.ink} on a ${tokens.paper} band${support ? `, with "${support}" under it in smaller capitals` : ''}.`,
    clean: `Layout, photo-led: no type anywhere. The creator presents the product to the lens at chest height, sharp and centred, one thin ${tokens.accent} bar along the very bottom edge of the frame as the only graphic. Nothing else added.`,
  };

  let copy = '';
  if (!words) {
    copy = 'The frame carries no words, letters or numbers at all.';
  } else {
    const said = [words, support, chip, ...list].filter(Boolean);
    copy = `The whole text layer is exactly these lines and nothing else, spelled letter for letter: ${said
      .map((item) => `"${item}"`)
      .join('; ')}. Do not continue, complete, translate, shorten, extend or embellish any of them, and add no other word, number, price, caption, hashtag, handle or logo of your own.`;
  }

  const avoid = tokens.avoid.length
    ? `Never set these words anywhere: ${tokens.avoid.join(', ')}.`
    : '';

  return [
    'A finished vertical 9:16 paid social ad for Meta Reels and Stories, TikTok and YouTube Shorts.',
    design,
    person,
    productLine,
    style,
    photo,
    mood,
    words ? palette : '',
    words ? type : '',
    words ? layouts[layout] || layouts.hook : layouts.clean,
    words ? safe : '',
    copy,
    avoid,
    'Exactly one person in the frame, alone. No phone, no phone case, no selfie stick, no mirror, no reflection, no second person, no duplicated face, no extra hands. No watermark, no fake brand mark, no collage, no split screen, no stock-photo gloss. The product keeps only the lettering it already has in the photo, nothing redrawn.',
  ]
    .filter(Boolean)
    .join(' ');
}