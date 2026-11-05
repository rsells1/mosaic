// Image ad creative. An image ad is not a photo with a caption: it is a designed
// frame, built from the brand kit's own palette and type, laid out so it still
// reads in a feed that is already moving. Everything here turns a brand kit plus
// a product brief into (a) four ad layouts, (b) the copy each layout carries and
// (c) the direction the image model renders.

const clean = (value, max = 160) => String(value || '').replace(/\s+/g, ' ').trim().slice(0, max);

// Keeps the front of a line and cuts whole words, so nothing ever ends up
// clipped or hyphenated inside the picture.
export function shorten(value, maxWords = 6, maxChars = 44) {
  const list = clean(value, 240).split(' ').filter(Boolean);
  const kept = [];
  for (const word of list) {
    if (kept.length >= maxWords) break;
    const next = [...kept, word].join(' ');
    if (next.length > maxChars) break;
    kept.push(word);
  }
  return kept.join(' ').replace(/[,;:.\-–—]$/, '').trim();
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
  const heading = pickFont(/head|display|title|primary/) || details[0] || null;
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
    .map((item) => shorten(item, 5, 34))
    .filter(Boolean);
  const claims = tokens.claims.map((item) => shorten(item, 5, 34)).filter(Boolean);
  const title = shorten(product?.title, 4, 30) || 'this';
  const price = clean(brief.price, 14);
  const tagline = shorten(tokens.tagline, 7, 44);
  const hook = hooks.map((item) => shorten(item, 6, 42)).filter(Boolean);
  const badge = price || 'Shop now';

  if (layout === 'review') {
    return {
      headline: hook[0] || benefits[0] || tagline || `Why ${title}?`,
      subline: benefits[0] || claims[0] || tagline,
      badge: '',
      pills: [],
    };
  }

  if (layout === 'benefits') {
    const pills = [...benefits, ...claims, tagline]
      .filter(Boolean)
      .slice(0, 3)
      .map((item) => shorten(item, 4, 26));
    return {
      headline: benefits[0] || tagline || hook[0] || `${title}, simplified`,
      subline: '',
      badge,
      pills,
    };
  }

  if (layout === 'offer') {
    return {
      headline: tagline || hook[0] || benefits[0] || `Meet ${title}`,
      subline: benefits[1] || benefits[0] || claims[0] || '',
      badge,
      pills: [],
    };
  }

  const headline = hook[0] || benefits[0] || tagline || `Meet ${title}`;
  const subline =
    [benefits[0], claims[0], tagline].find(
      (item) => item && item.toLowerCase() !== headline.toLowerCase()
    ) || '';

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
    'Photography: chest-up, shot on a phone at arm\'s length, real skin texture, natural light from one side, a real lived-in home in the background, slightly imperfect and candid.';

  const mood = `Brand feel: ${tokens.tone || 'warm and confident'}.${tokens.audience ? ` This is made for ${tokens.audience}.` : ''}${benefit ? ` It has to make this clear at a glance: ${benefit}.` : ''}`;

  const safe = 'Keep all type clear of the top 12% and the bottom 18% of the frame — apps draw their own controls there. Keep all type off the face and off the product\'s own lettering.';

  const design =
    'This is a designed ad frame, not a snapshot: flat graphic shapes in the brand colours, one bold headline, real margins, elements aligned to a simple grid. It has to read in one glance, muted, while someone scrolls.';

  const layouts = {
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
    copy = `Every word inside the picture is one of these and is spelled exactly, letter for letter, in this order: ${said
      .map((item) => `"${item}"`)
      .join('; ')}. Add no other word, number, caption, hashtag or handle.`;
  }

  const avoid = tokens.avoid.length
    ? `Never set these words anywhere: ${tokens.avoid.join(', ')}.`
    : '';

  return [
    'A finished vertical 9:16 paid social ad for Meta Reels and Stories, TikTok and YouTube Shorts.',
    design,
    person,
    productLine,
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