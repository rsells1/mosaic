import { secrets } from 'base44:runtime';

// A second source for a brand kit: Brandfetch's Brand API, which publishes the
// logos, colours and fonts brands register with it. It is used when a site
// turns our scan away (a bot firewall, a stall) and to fill what a scan could
// not find (no logo in the page, no fonts in the CSS). It needs a
// BRANDFETCH_API_KEY in the app's secrets; without one it is skipped.
//
// Results come back in the same shape scanSite() returns, marked
// source: 'brandfetch', so the kit can say where each asset came from.

const API = 'https://api.brandfetch.io/v2/brands/';
const TIMEOUT = 10000;

function key() {
  try {
    return secrets.get('BRANDFETCH_API_KEY') || '';
  } catch {
    return '';
  }
}

export const brandDataReady = () => Boolean(key());

const hex = (value) => {
  const text = String(value || '').trim().toLowerCase();
  return /^#[0-9a-f]{6}$/.test(text) ? text : /^[0-9a-f]{6}$/.test(text) ? `#${text}` : '';
};

// The best file of a logo: SVG first, then the largest raster.
function bestFormat(formats) {
  const list = (Array.isArray(formats) ? formats : []).filter((item) => /^https:\/\//.test(String(item?.src || '')));
  const svg = list.find((item) => item.format === 'svg');
  if (svg) return svg;
  return list.sort((a, b) => (Number(b.width) || 0) - (Number(a.width) || 0))[0] || null;
}

const COLOUR_ROLE = { brand: 'primary', accent: 'accent', light: 'background', dark: 'text' };
const FONT_ROLE = { title: 'Headlines', body: 'Body and captions' };
const NETWORKS = /(instagram|tiktok|facebook|twitter|x|youtube|pinterest|linkedin|threads)/i;

export async function brandData(domain) {
  const apiKey = key();
  const host = String(domain || '').toLowerCase().replace(/^www\./, '');
  if (!apiKey || !host) return null;

  let data;
  try {
    const res = await fetch(`${API}${encodeURIComponent(host)}`, {
      headers: { Authorization: `Bearer ${apiKey}`, Accept: 'application/json' },
      signal: AbortSignal.timeout(TIMEOUT),
    });
    if (!res.ok) return null;
    data = await res.json();
  } catch {
    return null;
  }
  if (!data || typeof data !== 'object') return null;

  const logos = [];
  const icons = [];
  for (const logo of Array.isArray(data.logos) ? data.logos : []) {
    const file = bestFormat(logo?.formats);
    if (!file) continue;
    // Brandfetch files a logo under the theme it is made for: a "dark" logo is
    // the light-coloured version that sits on dark backgrounds.
    const onDark = logo.theme === 'dark';
    if (logo.type === 'icon') {
      icons.push({ url: file.src, kind: 'app', name: 'Brand icon', size: file.width ? `${file.width}x${file.height || file.width}` : '', format: file.format || '', source: 'brandfetch' });
      continue;
    }
    logos.push({
      url: file.src,
      kind: logo.type === 'symbol' ? 'mark' : 'primary',
      on_dark: onDark,
      format: file.format || '',
      text: `${logo.type || 'logo'}${onDark ? ', for dark backgrounds' : ''}`,
      origin: 'brandfetch',
    });
  }
  // The everyday logo first, its reversed version after.
  logos.sort((a, b) => Number(a.on_dark) - Number(b.on_dark) || (a.kind === 'primary' ? -1 : 1));

  const palette = [];
  for (const colour of Array.isArray(data.colors) ? data.colors : []) {
    const value = hex(colour?.hex);
    if (!value || palette.some((item) => item.hex === value)) continue;
    palette.push({ hex: value, role: COLOUR_ROLE[colour.type] || 'accent', source: 'brandfetch' });
  }

  const fonts = (Array.isArray(data.fonts) ? data.fonts : [])
    .filter((font) => font?.name)
    .slice(0, 4)
    .map((font) => ({
      family: String(font.name).slice(0, 60),
      role: FONT_ROLE[font.type] || 'Body and captions',
      weights: Array.isArray(font.weights) ? font.weights.map(String) : [],
      provider: font.origin === 'google' ? 'google' : font.origin || 'brandfetch',
      file_url: '',
      source: 'brandfetch',
    }));

  const images = (Array.isArray(data.images) ? data.images : [])
    .map((image) => ({ image, file: bestFormat(image?.formats) }))
    .filter(({ file }) => file)
    .slice(0, 6)
    .map(({ image, file }) => ({ url: file.src, kind: image.image?.type || image.type || 'banner', name: 'Brand image', source: 'brandfetch' }));

  const socials = (Array.isArray(data.links) ? data.links : [])
    .filter((link) => NETWORKS.test(String(link?.name || '')) && /^https:\/\//.test(String(link?.url || '')))
    .map((link) => ({ network: String(link.name).toLowerCase(), url: link.url }));

  return {
    host,
    name: String(data.name || '').slice(0, 120),
    description: String(data.description || data.longDescription || '').slice(0, 1200),
    logos,
    icons,
    palette: palette.slice(0, 6),
    fonts,
    images,
    socials,
  };
}
