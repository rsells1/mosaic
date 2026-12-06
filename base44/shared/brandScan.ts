import { AsyncLocalStorage } from 'node:async_hooks';

// Reads a brand's real assets out of its website: logos, icons, colours and
// fonts from the HTML and stylesheets, products from the store catalog. The LLM
// only writes about the brand; it never picks a file or a colour.

// The scan says plainly that it is a bot, in the form crawlers use, so a site
// can allow or refuse it by name (robots.txt "MosaicBrandKit", or a firewall
// rule). It never poses as a person's browser.
export const BOT_NAME = 'MosaicBrandKit';
const USER_AGENT = `Mozilla/5.0 (compatible; ${BOT_NAME}/1.1; brand kit scan for the site's owner)`;
const HEADERS = { 'User-Agent': USER_AGENT, 'Accept-Language': 'en-US,en;q=0.8' };
const PAGE_TIMEOUT = 12000;
const MAX_HTML = 1500000;
const MAX_CSS = 800000;
const MAX_STYLESHEETS = 5;
const MAX_PRODUCT_PAGES = 4;
const MAX_CHOSEN_PAGES = 4;
const MAX_LISTING_PAGES = 3;
const MAX_FILE_BYTES = 3 * 1024 * 1024;
const MAX_RETRY_WAIT = 5000;

const PRIVATE_HOST =
  /^(localhost|.*\.local|.*\.internal|.*\.localhost|0\.0\.0\.0|127\.|10\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.|\[)/i;

export function safeUrl(value, base = undefined) {
  try {
    const url = new URL(String(value || '').trim().replace(/&amp;/g, '&'), base);
    if (!['http:', 'https:'].includes(url.protocol)) return null;
    if (!url.hostname.includes('.') || PRIVATE_HOST.test(url.hostname)) return null;
    return url;
  } catch (error) {
    return null;
  }
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// --- What a bot wall looks like ------------------------------------------------
// Sites behind a bot firewall answer a scan with a challenge or a stand-in page,
// sometimes with a 200. Reading one as the brand's homepage would fill the kit
// with the firewall's favicon and colours, so each is recognised and named.

const WALLS = [
  { name: 'Cloudflare', test: (h, body, status) => h.get('cf-mitigated') || (/cloudflare/i.test(h.get('server') || '') && status >= 403 && /challenge-platform|cf-chl|Just a moment|Attention Required|you have been blocked/i.test(body)) },
  { name: 'Vercel', test: (h) => /challenge/i.test(h.get('x-vercel-mitigated') || '') },
  { name: 'DataDome', test: (h, body, status) => h.get('x-datadome') || (status >= 403 && /captcha-delivery\.com|geo\.captcha-delivery/i.test(body)) },
  { name: 'PerimeterX', test: (h, body, status) => status >= 403 && /px-captcha|perimeterx|_pxCaptcha/i.test(body) },
  { name: 'Imperva', test: (h, body) => /_Incapsula_Resource|Incapsula incident ID/i.test(body) || /incap_ses|visid_incap/i.test(h.get('set-cookie') || '') && body.length < 6000 },
  { name: 'Akamai', test: (h, body, status) => (status === 403 && /Access Denied[\s\S]{0,400}Reference #|errors\.edgesuite\.net/i.test(body)) },
  { name: 'Sucuri', test: (h, body) => h.get('x-sucuri-block') || /Sucuri WebSite Firewall - Access Denied/i.test(body) },
  { name: 'AWS WAF', test: (h, body, status) => status === 405 && /awswaf|aws-waf-token/i.test(body) || /challenge\.js[\s\S]{0,200}awswaf/i.test(body) },
];

// A page that stands in for the site: tiny, no navigation, and saying the site
// is down or checking the visitor.
const STAND_IN =
  /(system maintenance|we['’]re working on it|temporarily unavailable|checking your browser|verify you are (a )?human|are you a robot|enable javascript and cookies to continue|access to this page has been denied|request unsuccessful|pardon our interruption)/i;

export function wallOf(status, headers, body) {
  const text = String(body || '').slice(0, 20000);
  for (const wall of WALLS) {
    try {
      if (wall.test(headers, text, status)) return wall.name;
    } catch (error) {
      // A test that cannot read a header is not a match.
    }
  }
  const links = (text.match(/<a\s[^>]*href=/gi) || []).length;
  if (text.length < 12000 && links < 5 && STAND_IN.test(text)) return 'a stand-in page';
  return '';
}

// --- Fetching -----------------------------------------------------------------------

// One polite request: a busy site (429/503) is asked again after the wait it
// names (a few seconds at most), and a dropped connection is tried once more.
export async function fetchPage(url, options = {}) {
  // Scanning an archived copy: the site's own pages come from the archive.
  const archive = archiveContext.getStore();
  if (archive && archive.covers(url)) return archive.read(url, options);
  return livePage(url, options);
}

async function livePage(url, { limit = MAX_HTML, accept = 'text/html,application/xhtml+xml,*/*;q=0.8', timeout = PAGE_TIMEOUT, headers = {} } = {}) {
  let lastError = null;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const began = Date.now();
    try {
      const res = await fetch(url, {
        headers: { ...HEADERS, Accept: accept, ...headers },
        redirect: 'follow',
        signal: AbortSignal.timeout(timeout),
      });
      if ((res.status === 429 || res.status === 503) && attempt < 2) {
        const said = Number(res.headers.get('retry-after'));
        const wait = Number.isFinite(said) && said > 0 ? said * 1000 : 1200 * (attempt + 1);
        if (wait <= MAX_RETRY_WAIT) {
          await res.body?.cancel().catch(() => {});
          await sleep(wait);
          continue;
        }
      }
      const text = (await res.text().catch(() => '')).slice(0, limit);
      const wall = /html|^$/i.test(res.headers.get('content-type') || '') ? wallOf(res.status, res.headers, text) : '';
      return { ok: res.ok && !wall, status: res.status, text: wall ? '' : text, url: res.url || url, wall };
    } catch (error) {
      lastError = error;
      // A connection that was held open and then dropped is a stall too, whatever
      // the runtime calls the error.
      const timedOut = error?.name === 'TimeoutError' || error?.name === 'AbortError' || Date.now() - began > timeout / 2;
      // A site that holds a bot's connection open is not asked twice.
      if (timedOut) return { ok: false, status: 0, text: '', url, wall: '', timedOut: true };
      if (attempt < 1) {
        await sleep(600);
        continue;
      }
      break;
    }
  }
  return { ok: false, status: 0, text: '', url, wall: '', error: String(lastError?.message || 'fetch failed') };
}

async function fetchText(url, limit = MAX_HTML, accept = undefined) {
  return fetchPage(url, { limit, accept });
}

async function fetchJson(url) {
  try {
    const page = await fetchPage(url, { accept: 'application/json' });
    return page.ok ? JSON.parse(page.text) : null;
  } catch (error) {
    return null;
  }
}

/* ---------- html helpers ---------- */

const decode = (value) =>
  String(value || '')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;/g, "'")
    .replace(/&#x27;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>');

function attrsOf(tag) {
  const attrs = {};
  for (const match of tag.matchAll(/([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/g)) {
    attrs[match[1].toLowerCase()] = decode(match[2] ?? match[3] ?? match[4] ?? '');
  }
  return attrs;
}

function tagsOf(html, name) {
  const tags = [];
  for (const match of html.matchAll(new RegExp(`<${name}\\b[^>]*>`, 'gi'))) {
    tags.push({ attrs: attrsOf(match[0]), index: match.index });
  }
  return tags;
}

// A link carries its own label: "Best sellers" in the menu is how a shop names
// the page worth reading.
function anchorsOf(html) {
  const anchors = [];
  for (const match of html.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/gi)) {
    anchors.push({
      attrs: attrsOf(`<a ${match[1]}>`),
      html: match[2],
      text: pageText(match[2]).slice(0, 60),
    });
  }
  return anchors;
}

function metaOf(html) {
  const meta = {};
  for (const { attrs } of tagsOf(html, 'meta')) {
    const key = (attrs.property || attrs.name || attrs.itemprop || '').toLowerCase();
    if (key && attrs.content && !meta[key]) meta[key] = attrs.content;
  }
  return meta;
}

export function pageText(html) {
  return decode(
    String(html || '')
      .replace(/<script[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style[\s\S]*?<\/style>/gi, ' ')
      .replace(/<noscript[\s\S]*?<\/noscript>/gi, ' ')
      .replace(/<svg[\s\S]*?<\/svg>/gi, ' ')
      .replace(/<[^>]+>/g, ' ')
      .replace(/&nbsp;/g, ' ')
      .replace(/&#\d+;/g, ' ')
  )
    .replace(/\s+/g, ' ')
    .trim();
}

// The largest candidate in a srcset, else the first lazy-load source found.
function imageSource(attrs) {
  const srcset = attrs.srcset || attrs['data-srcset'];
  if (srcset) {
    const best = srcset
      .split(/,\s+/)
      .map((part) => {
        const [src, size] = part.trim().split(/\s+/);
        return { src, size: parseFloat(size) || 1 };
      })
      .sort((a, b) => b.size - a.size)[0];
    if (best?.src && !best.src.startsWith('data:')) return best.src;
  }
  const direct = [attrs.src, attrs['data-src'], attrs['data-lazy-src'], attrs['data-original']];
  return direct.find((src) => src && !src.startsWith('data:')) || '';
}

const formatOf = (url) => {
  const match = String(url).split(/[?#]/)[0].match(/\.(svg|png|jpe?g|webp|gif|ico|avif)$/i);
  return match ? match[1].toLowerCase().replace('jpeg', 'jpg') : '';
};

const hostOf = (url) => {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch (error) {
    return '';
  }
};

function regionsOf(html) {
  const regions = [];
  for (const match of html.matchAll(/<(header|nav)\b[\s\S]*?<\/\1>/gi)) {
    regions.push([match.index, match.index + match[0].length]);
    if (regions.length >= 4) break;
  }
  return regions;
}

const inRegion = (regions, index) => regions.some(([from, to]) => index >= from && index <= to);

// The attributes of the link wrapped around this position, if there is one.
const parentLink = (html, index) => {
  const before = html.slice(Math.max(0, index - 800), index);
  const opens = [...before.matchAll(/<a\s[^>]*>/gi)];
  const open = opens[opens.length - 1];
  if (!open || before.indexOf('</a>', open.index) !== -1) return null;
  return attrsOf(open[0]);
};

const isHomeLink = (link, site) => {
  const href = link?.href || '';
  return (
    href === '/' ||
    /^\/(home|index)/i.test(href) ||
    safeUrl(href, site)?.href.replace(/\/$/, '') === new URL(site).origin
  );
};

const linkText = (link) =>
  link ? `${link.class || ''} ${link.id || ''} ${link.title || ''} ${link['aria-label'] || ''} ${link['data-testid'] || ''}` : '';

/* ---------- json-ld ---------- */

function jsonLdOf(html) {
  const nodes = [];
  const walk = (value) => {
    if (Array.isArray(value)) return value.forEach(walk);
    if (!value || typeof value !== 'object') return;
    nodes.push(value);
    if (value['@graph']) walk(value['@graph']);
  };
  for (const match of html.matchAll(
    /<script[^>]+application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi
  )) {
    try {
      walk(JSON.parse(match[1].trim()));
    } catch (error) {
      // Plenty of sites ship broken JSON-LD. Skip it.
    }
  }
  return nodes;
}

const ldType = (node, type) => [].concat(node['@type'] || []).includes(type);
const ldImage = (value) => {
  const first = Array.isArray(value) ? value[0] : value;
  return typeof first === 'string' ? first : first?.url || first?.contentUrl || '';
};

/* ---------- logos and icons ---------- */

const NOT_A_BRAND_ICON =
  /(chevron|arrow|caret|close|menu|hamburger|search|magnif|cart|basket|bag|account|user|globe|world|language|country|locale|plus|minus|expand|collapse|play|pause|spinner|external)/i;
const NOT_OUR_LOGO =
  /(visa|mastercard|amex|paypal|klarna|afterpay|apple-?pay|google-?pay|shop-?pay|trustpilot|press|partner|client|sponsor|as-seen|featured|payment|badge|award|flag|avatar|review)/i;
const REVERSED = /(white|reverse|reversed|negative|inverse|light|knockout)/i;
const MARK = /(mark|symbol|monogram|emblem|glyph)/i;
const WORDMARK = /(wordmark|logotype)/i;

function logoKind(text) {
  if (WORDMARK.test(text)) return 'wordmark';
  if (MARK.test(text)) return 'mark';
  return 'primary';
}

export function cleanSvg(svg) {
  return String(svg)
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<foreignObject[\s\S]*?<\/foreignObject>/gi, '')
    .replace(/\son\w+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/\s(href|xlink:href)\s*=\s*("javascript:[^"]*"|'javascript:[^']*')/gi, '');
}

function svgIsLight(svg) {
  const fills = [...String(svg).matchAll(/fill(?:=|:\s*)["']?(#[0-9a-f]{3,6}|white|black)/gi)].map(
    (match) => match[1].toLowerCase()
  );
  return fills.length > 0 && fills.every((fill) => ['#fff', '#ffffff', 'white'].includes(fill));
}

// Logos are rarely small squares. Search, globe and cart glyphs almost always are.
function isSmallGlyph(attrs) {
  const view = String(attrs.viewbox || '').trim().split(/[\s,]+/).map(Number);
  const width = parseFloat(attrs.width) || view[2];
  const height = parseFloat(attrs.height) || view[3];
  if (!width || !height) return false;
  return Math.abs(width - height) <= 2 && Math.max(width, height) <= 32;
}

function inlineSvgs(html) {
  return [...html.matchAll(/<svg\b[\s\S]*?<\/svg>/gi)].map((match) => ({
    svg: match[0],
    index: match.index,
    attrs: attrsOf(match[0].slice(0, match[0].indexOf('>') + 1)),
  }));
}

function findLogos(html, site, ld, brandHint) {
  const regions = regionsOf(html);
  const hint = hostOf(site).split('.')[0].toLowerCase();
  const found = [];

  for (const node of ld) {
    if (!ldType(node, 'Organization') && !ldType(node, 'Brand')) continue;
    const url = safeUrl(ldImage(node.logo), site);
    if (url) found.push({ url: url.href, score: 7, text: url.href, origin: 'structured data' });
  }

  for (const { attrs, index } of tagsOf(html, 'img')) {
    const src = imageSource(attrs);
    const url = src && safeUrl(src, site);
    if (!url) continue;
    const link = parentLink(html, index);
    const text = `${url.pathname} ${attrs.alt || ''} ${attrs.class || ''} ${attrs.id || ''} ${linkText(link)}`;
    if (NOT_OUR_LOGO.test(text) || NOT_A_BRAND_ICON.test(text)) continue;
    let score = 0;
    if (/logo/i.test(text)) score += 5;
    if (inRegion(regions, index)) score += 3;
    if (isHomeLink(link, site)) score += 3;
    if (attrs.alt && (attrs.alt.toLowerCase().includes(hint) || attrs.alt === brandHint)) score += 1;
    if (score >= 5) {
      found.push({ url: url.href, score, text, origin: 'site header', home: isHomeLink(link, site) });
    }
  }

  for (const { svg, index, attrs } of inlineSvgs(html)) {
    if (svg.length > 40000 || /<use\b/i.test(svg) || isSmallGlyph(attrs)) continue;
    const link = parentLink(html, index);
    const text = `${attrs.class || ''} ${attrs.id || ''} ${attrs['aria-label'] || ''} ${
      svg.match(/<title[^>]*>([^<]*)/i)?.[1] || ''
    } ${svg.match(/<g[^>]+id=["']([^"']*logo[^"']*)/i)?.[1] || ''} ${linkText(link)}`;
    if (NOT_OUR_LOGO.test(text) || NOT_A_BRAND_ICON.test(text)) continue;
    let score = 0;
    if (/logo/i.test(text)) score += 5;
    if (isHomeLink(link, site)) score += 4;
    if (inRegion(regions, index) && !/icon/i.test(text)) score += 1;
    if (score >= 5) {
      found.push({ svg: cleanSvg(svg), score, text, origin: 'site header', home: isHomeLink(link, site) });
    }
  }

  // Menus often hold customer logos that score almost as well as the real one, so
  // anything well below the best match has to name the brand to stay.
  const seen = new Set();
  const best = Math.max(0, ...found.map((item) => item.score));
  const hasHomeLogo = found.some((item) => item.home);
  return found
    .sort((a, b) => b.score - a.score)
    .filter((item) => {
      const key = item.url || item.svg.slice(0, 400);
      if (seen.has(key)) return false;
      seen.add(key);
      if (item.origin === 'structured data') return true;
      // A logo that links home is the real one. Other logos in the header are not.
      if (hasHomeLogo) return item.home;
      if (item.score >= best - 1) return true;
      return item.score >= best - 3 && item.text.toLowerCase().includes(hint);
    })
    .slice(0, 3)
    .map((item) => ({
      ...item,
      kind: logoKind(item.text),
      on_dark: item.svg ? svgIsLight(item.svg) || REVERSED.test(item.text) : REVERSED.test(item.text),
      format: item.svg ? 'svg' : formatOf(item.url),
    }));
}

async function findIcons(html, site, meta) {
  const icons = [];
  const add = (href, kind, name, size = '') => {
    const url = safeUrl(href, site);
    if (url && !icons.some((icon) => icon.url === url.href)) {
      icons.push({ url: url.href, kind, name, size, format: formatOf(url.href) });
    }
  };

  for (const { attrs } of tagsOf(html, 'link')) {
    const rel = (attrs.rel || '').toLowerCase();
    if (rel.includes('apple-touch-icon')) add(attrs.href, 'app', 'App icon', attrs.sizes || '180x180');
    else if (rel.includes('mask-icon')) add(attrs.href, 'mask', 'Mask icon');
    else if (rel === 'icon' || rel === 'shortcut icon') add(attrs.href, 'favicon', 'Favicon', attrs.sizes);
  }
  if (meta['msapplication-tileimage']) add(meta['msapplication-tileimage'], 'app', 'Tile icon');

  const manifestHref = tagsOf(html, 'link').find(({ attrs }) =>
    (attrs.rel || '').toLowerCase().includes('manifest')
  )?.attrs.href;
  const manifestUrl = manifestHref && safeUrl(manifestHref, site);
  if (manifestUrl) {
    const manifest = await fetchJson(manifestUrl.href);
    for (const icon of (manifest?.icons || []).slice(-2)) {
      const url = safeUrl(icon.src, manifestUrl.href);
      if (url) add(url.href, 'app', 'App icon', icon.sizes || '');
    }
  }

  if (!icons.some((icon) => icon.kind === 'favicon')) {
    add(new URL('/favicon.ico', site).href, 'favicon', 'Favicon');
  }

  // Sites list one icon at many sizes. Keep the largest of each kind.
  const sizeOf = (icon) => parseInt(icon.size, 10) || (icon.format === 'svg' ? 1024 : 0);
  const largest = ['app', 'favicon', 'mask']
    .map((kind) => icons.filter((icon) => icon.kind === kind).sort((a, b) => sizeOf(b) - sizeOf(a))[0])
    .filter(Boolean);

  // Small icons the site uses in its own UI: feature icons, trust marks and so on.
  const ui = [];
  for (const { attrs } of tagsOf(html, 'img')) {
    const src = imageSource(attrs);
    const url = src && safeUrl(src, site);
    if (!url) continue;
    const text = `${url.pathname} ${attrs.class || ''} ${attrs.alt || ''}`;
    if (!/icon/i.test(text) || NOT_OUR_LOGO.test(text) || NOT_A_BRAND_ICON.test(text)) continue;
    if (ui.some((icon) => icon.url === url.href)) continue;
    ui.push({
      url: url.href,
      kind: 'ui',
      name: attrs.alt || 'Site icon',
      size: attrs.width ? `${attrs.width}px` : '',
      format: formatOf(url.href),
    });
  }
  for (const { svg, attrs } of inlineSvgs(html)) {
    if (svg.length > 3000 || /<use\b/i.test(svg) || !/\bviewBox=/i.test(svg)) continue;
    const label = `${attrs.class || ''} ${attrs.id || ''}`;
    if (!/icon/i.test(label) || NOT_A_BRAND_ICON.test(label)) continue;
    const clean = cleanSvg(svg);
    const url = `data:image/svg+xml,${encodeURIComponent(
      clean.includes('xmlns=') ? clean : clean.replace('<svg', '<svg xmlns="http://www.w3.org/2000/svg"')
    )}`;
    if (ui.some((icon) => icon.url === url)) continue;
    ui.push({ url, kind: 'ui', name: attrs['aria-label'] || 'Site icon', size: '', format: 'svg' });
  }

  return [...largest, ...ui.slice(0, 8)];
}

/* ---------- colours ---------- */

// Browser, store and social widget colours that say nothing about the brand.
const VENDOR_COLOURS = new Set([
  '#007aff', '#3860be', '#0600ff', '#0000ee', '#0000ff', '#ff0000', '#00ff00', '#d30000', '#00ac5a',
  '#5a31f4', '#ffc439', '#4285f4', '#1877f2', '#1da1f2', '#e60023', '#25d366', '#ff4500', '#0a66c2',
  '#c13584', '#e1306c', '#0070ba', '#003087', '#d82c0d', '#008060', '#2c6ecb', '#1a73e8',
]);

const VENDOR_CSS =
  /(fontawesome|font-awesome|swiper|slick|bootstrap|jquery|klaviyo|cookie|recaptcha|intercom|hotjar|gorgias|attentive|yotpo|judge\.?me)/i;

function toHex(raw) {
  const value = raw.trim().toLowerCase();
  const hex = value.match(/^#([0-9a-f]{3,8})$/);
  if (hex) {
    const body = hex[1];
    if (body.length === 3 || body.length === 4) {
      if (body.length === 4 && body[3] !== 'f') return '';
      return `#${body[0]}${body[0]}${body[1]}${body[1]}${body[2]}${body[2]}`;
    }
    if (body.length === 6) return `#${body}`;
    if (body.length === 8) return body.endsWith('ff') ? `#${body.slice(0, 6)}` : '';
    return '';
  }
  const rgb = value.match(/^rgba?\(\s*(\d+)[\s,]+(\d+)[\s,]+(\d+)(?:[\s,/]+([\d.]+%?))?\s*\)$/);
  if (rgb) {
    if (rgb[4] && parseFloat(rgb[4]) < 1) return '';
    return `#${[rgb[1], rgb[2], rgb[3]]
      .map((part) => Math.min(255, Number(part)).toString(16).padStart(2, '0'))
      .join('')}`;
  }
  return '';
}

const rgbOf = (hex) => [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16));

function colourStats(hex) {
  const [r, g, b] = rgbOf(hex);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  return {
    light: (0.299 * r + 0.587 * g + 0.114 * b) / 255,
    saturation: max === 0 ? 0 : (max - min) / max,
  };
}

const colourDistance = (a, b) => {
  const [ar, ag, ab] = rgbOf(a);
  const [br, bg, bb] = rgbOf(b);
  return Math.sqrt((ar - br) ** 2 + (ag - bg) ** 2 + (ab - bb) ** 2);
};

export function pickPalette(css, meta) {
  const counts = new Map();
  const bump = (hex, amount) => {
    if (hex && !VENDOR_COLOURS.has(hex)) counts.set(hex, (counts.get(hex) || 0) + amount);
  };

  const source = css.replace(/--tw-[\w-]+\s*:[^;}]*[;}]/g, '');
  for (const match of source.matchAll(/#[0-9a-f]{3,8}\b|rgba?\([^)]{5,40}\)/gi)) {
    bump(toHex(match[0]), 1);
  }
  for (const match of source.matchAll(
    /--[\w-]*(brand|primary|accent|secondary|highlight|theme)[\w-]*\s*:\s*(#[0-9a-f]{3,8}\b|rgba?\([^)]+\))/gi
  )) {
    bump(toHex(match[2]), /primary|brand/i.test(match[1]) ? 40 : 20);
  }
  bump(toHex(meta['theme-color'] || ''), 60);
  bump(toHex(meta['msapplication-tilecolor'] || ''), 20);

  const ranked = [...counts.entries()].sort((a, b) => b[1] - a[1]).map(([hex]) => hex);
  const vivid = ranked.filter((hex) => {
    const { saturation, light } = colourStats(hex);
    return saturation > 0.22 && light > 0.08 && light < 0.95;
  });
  const lights = ranked.filter((hex) => colourStats(hex).light >= 0.9);
  const darks = ranked.filter((hex) => colourStats(hex).light <= 0.22);
  const neutrals = ranked.filter((hex) => {
    const { saturation, light } = colourStats(hex);
    return saturation <= 0.22 && light > 0.22 && light < 0.9;
  });

  const palette = [];
  const push = (hex, role) => {
    if (hex && !palette.some((color) => colourDistance(color.hex, hex) < 30)) {
      palette.push({ hex, role, source: 'site' });
    }
  };
  push(vivid[0], 'primary');
  vivid.slice(1, 12).forEach((hex) => {
    if (palette.length < 3) push(hex, 'accent');
  });
  push(lights[0], 'background');
  push(darks[0], 'text');
  push(neutrals[0], 'neutral');
  return palette.slice(0, 6);
}

/* ---------- fonts ---------- */

const NOT_A_BRAND_FONT =
  /(glyph|icon|videojs|arabic|hebrew|thai|cjk|clamp\(|calc\()|^[^a-z]|^(normal|bold|italic|inherit|initial|unset|var|none|sans-serif|serif|monospace|cursive|fantasy|system-ui|ui-[a-z-]+|-apple-system|blinkmacsystemfont|segoe ui.*|roboto|helvetica.*|arial.*|times.*|georgia|courier.*|verdana|tahoma|menlo|consolas|sf ?mono.*|sfmono.*|liberation .*|dejavu .*|font ?awesome.*|fa |icomoon|swiper-icons|slick|material.?icons.*|apple color emoji|noto color emoji|segoe ui emoji)/i;

const firstFamily = (stack) =>
  String(stack).split(',')[0].trim().replace(/^["']|["']$/g, '').replace(/!important/, '').trim();

export function pickFonts(sheets, html) {
  const fonts = new Map();
  const note = (family, patch, score = 1) => {
    const name = firstFamily(family);
    // Polyfills smuggle settings through font-family ("object-fit: cover"): not a font.
    if (!name || name.length > 60 || /[:;{}()=]/.test(name) || NOT_A_BRAND_FONT.test(name)) return;
    const key = name.toLowerCase();
    const current = fonts.get(key) || {
      family: name,
      score: 0,
      role: '',
      weights: new Set(),
      provider: '',
      file_url: '',
    };
    current.score += score;
    if (patch.role && !current.role) current.role = patch.role;
    if (patch.provider && !current.provider) current.provider = patch.provider;
    if (patch.file_url && !current.file_url) current.file_url = patch.file_url;
    (patch.weights || []).forEach((weight) => current.weights.add(String(weight)));
    fonts.set(key, current);
  };

  for (const { attrs } of tagsOf(html, 'link')) {
    const href = attrs.href || '';
    if (/fonts\.googleapis\.com/i.test(href)) {
      const url = safeUrl(href);
      for (const family of url?.searchParams.getAll('family') || []) {
        for (const entry of family.split('|')) {
          const [name, spec] = entry.split(':');
          const weights = (spec || '').match(/\b[1-9]00\b/g) || [];
          note(name.replace(/\+/g, ' '), { provider: 'google', weights }, 3);
        }
      }
    }
  }

  for (const { css, base } of sheets) {
    const variables = new Map();
    for (const match of css.matchAll(/(--[\w-]+)\s*:\s*([^;}]+)/g)) {
      variables.set(match[1], match[2]);
    }

    for (const match of css.matchAll(/@font-face\s*\{([^}]*)\}/gi)) {
      const body = match[1];
      const family = body.match(/font-family\s*:\s*([^;]+)/i)?.[1];
      const weight = body.match(/font-weight\s*:\s*(\d{3})/i)?.[1];
      const file = [...body.matchAll(/url\(\s*["']?([^"')]+\.(?:woff2|woff))[^)]*\)/gi)][0]?.[1];
      const url = file && safeUrl(file, base);
      if (family) {
        note(
          family,
          {
            provider: 'self-hosted',
            weights: weight ? [weight] : [],
            file_url: url ? url.href : '',
          },
          2
        );
      }
    }

    for (const match of css.matchAll(/([^{}@]+)\{[^{}]*?font-family\s*:\s*([^;}]+)/gi)) {
      const selector = match[1];
      let stack = match[2];
      const variable = stack.match(/var\(\s*(--[\w-]+)/);
      if (variable) stack = variables.get(variable[1]) || '';
      if (!stack) continue;
      const role = /\b(h[1-3]|heading|headline|display|title)\b/i.test(selector)
        ? 'Headlines'
        : /(^|[\s,])(body|html|p)\b/i.test(selector)
          ? 'Body and captions'
          : '';
      note(stack, { role }, role ? 4 : 1);
    }

    for (const [name, value] of variables) {
      if (/(weight|size|height|spacing|style|transform|scale)/i.test(name)) continue;
      if (/font/i.test(name) && /(heading|display|title)/i.test(name)) {
        note(value, { role: 'Headlines' }, 6);
      } else if (/font/i.test(name) && /(body|base|text)/i.test(name)) {
        note(value, { role: 'Body and captions' }, 6);
      }
    }
  }

  return [...fonts.values()]
    .sort((a, b) => b.score - a.score)
    .slice(0, 4)
    .map((font, index) => ({
      family: font.family,
      role: font.role || (index === 0 ? 'Headlines' : 'Body and captions'),
      weights: [...font.weights].sort(),
      provider: font.provider || 'site',
      file_url: font.file_url,
      source: 'site',
    }));
}

/* ---------- products ---------- */

function platformOf(html) {
  if (/cdn\.shopify\.com|Shopify\.theme|shopify-section/i.test(html)) return 'shopify';
  if (/wp-content\/plugins\/woocommerce|class="[^"]*\bwoocommerce\b/i.test(html)) return 'woocommerce';
  if (/static\d*\.squarespace\.com/i.test(html)) return 'squarespace';
  if (/wixstatic\.com/i.test(html)) return 'wix';
  if (/cdn\d*\.bigcommerce\.com/i.test(html)) return 'bigcommerce';
  return '';
}

const clip = (value, length) => pageText(value).slice(0, length);

const shopifyCurrency = (html) =>
  html.match(/Shopify\.currency\s*=\s*\{"active":"([A-Z]{3})"/)?.[1] ||
  html.match(/"currencyCode":"([A-Z]{3})"/)?.[1] ||
  '';

function shopifyRecord(product, origin, currency) {
  return {
    name: String(product.title || '').slice(0, 160),
    price: product.variants?.[0]?.price
      ? `${currency ? `${currency} ` : ''}${product.variants[0].price}`
      : '',
    url: `${origin}/products/${product.handle}`,
    images: (product.images || []).map((image) => image.src).filter(Boolean).slice(0, 6),
    description: clip(product.body_html, 300),
    // Shopify tags are mostly internal notes ("final_sale", "Hazmat"), so only the
    // product type is safe to show.
    tags: product.product_type ? [String(product.product_type).slice(0, 30)] : [],
    source: 'catalog',
  };
}

async function shopifyProducts(origin, html) {
  const data = await fetchJson(`${origin}/products.json?limit=12`);
  const currency = shopifyCurrency(html);
  return (data?.products || []).map((product) => shopifyRecord(product, origin, currency));
}

// A collection is what a storefront calls "Best sellers", "New arrivals" or
// "Shop all", and its public JSON lists exactly what that page shows.
async function shopifyCollectionProducts(origin, pathname, currency) {
  const handle = pathname.match(/\/collections\/([^/?#]+)/i)?.[1];
  if (!handle) return [];
  const data = await fetchJson(`${origin}/collections/${handle}/products.json?limit=12`);
  return (data?.products || []).map((product) => ({
    ...shopifyRecord(product, origin, currency),
    source: 'listing',
  }));
}

async function wooProducts(origin) {
  const data = await fetchJson(`${origin}/wp-json/wc/store/v1/products?per_page=12`);
  if (!Array.isArray(data)) return [];
  return data.map((product) => {
    const prices = product.prices || {};
    const units = 10 ** Number(prices.currency_minor_unit ?? 2);
    return {
      name: String(product.name || '').slice(0, 160),
      price: prices.price
        ? `${prices.currency_symbol || ''}${(Number(prices.price) / units).toFixed(2)}`
        : '',
      url: product.permalink || '',
      images: (product.images || []).map((image) => image.src).filter(Boolean).slice(0, 6),
      description: clip(product.short_description, 300),
      tags: [],
      source: 'catalog',
    };
  });
}

// listed: the page came from a product sitemap, so it is a product page
// whatever its address looks like.
function productFromPage(html, pageUrl, listed = false) {
  const meta = metaOf(html);
  // A product with sizes or colours is often a ProductGroup with its variants inside.
  const ld = jsonLdOf(html).find((node) => ldType(node, 'Product') || ldType(node, 'ProductGroup'));
  const offer = [].concat(ld?.offers || [], ...[].concat(ld?.hasVariant || []).map((variant) => variant?.offers || []))[0];
  const name = ld?.name || meta['og:title'] || '';
  if (!name) return null;
  const productPath = /\/(products?|item|p|ip|dp)\/[^/]+|product\.do/i.test(
    new URL(pageUrl).pathname
  );
  if (!ld && !productPath && !listed && meta['og:type'] !== 'product' && !meta['product:price:amount']) return null;

  const images = []
    .concat(ld?.image || [])
    .map((value) => safeUrl(ldImage(value), pageUrl)?.href)
    .filter(Boolean);
  const og = safeUrl(meta['og:image'], pageUrl)?.href;
  if (og && !images.includes(og)) images.push(og);

  const amount = offer?.price || meta['product:price:amount'] || '';
  const currency = offer?.priceCurrency || meta['product:price:currency'] || '';
  return {
    // Page titles usually end with the site name: "Oat Drink | Oatly".
    name: decode(String(name)).split(/\s+[|–—]\s+/)[0].replace(/\s+-\s+Products?$/i, '').trim().slice(0, 160),
    price: amount ? `${currency ? `${currency} ` : ''}${amount}` : '',
    url: pageUrl,
    images: images.slice(0, 6),
    description: decode(String(ld?.description || meta['og:description'] || '')).slice(0, 300),
    tags: [],
    source: 'page',
  };
}

function productLinks(html, site) {
  const links = new Set();
  for (const { attrs } of tagsOf(html, 'a')) {
    const url = attrs.href && safeUrl(attrs.href, site);
    if (!url || hostOf(url.href) !== hostOf(site)) continue;
    if (!/\/(products?|shop|store|item|p)\/[^/]+/i.test(url.pathname)) continue;
    links.add(url.origin + url.pathname);
    if (links.size >= 12) break;
  }
  return [...links];
}

/* ---------- shop listings ---------- */

const PRODUCT_PATH =
  /\/(products?|item|p|ip|dp|pdp|pd|sku)\/[^/?#]+|product\.do/i;
const SHOP_SECTION_PATH = /^\/(cp|shop|browse|collections?|categor|store|catalog)\//i;
const LISTING_HINT =
  /(best[\s-]?sell|bestsell|new[\s-]?arrival|new[\s-]?in|trending|popular|featured|shop[\s-]?all|all[\s-]?products|collection|category|gift|clearance|sale)/i;
const SHOP_PATH =
  /(collections?|categor(y|ies)|shop|store|products?|new-arrivals?|new-in|bestsellers?|best-sellers?|trending|featured|sale|clearance|gifts?)/i;
const NOT_LISTING =
  /(cart|basket|checkout|check-out|account|login|signin|register|wishlist|search|blog|news|about|contact|faq|shipping|returns|polic|store-?locator|locations?|privacy|terms|subscription|membership|gift-?card|registry)/i;

// Category pages are often addressed by a query ("category.do?cid=12"), so the
// id has to survive; tracking noise does not.
const cleanQuery = (search) => {
  const params = new URLSearchParams(search);
  for (const key of [...params.keys()]) {
    if (/^(utm_|gclid|fbclid|msclkid|ref|aff|sid|_ga)/i.test(key)) params.delete(key);
  }
  const query = params.toString();
  return query.length <= 80 ? query : '';
};

// Some stores address every product through one path and put the identity in
// the query ("product.do?pid=123"), so that part has to stay.
const productUrl = (url) => {
  const query = cleanQuery(url.search);
  return `${url.origin}${url.pathname}${query ? `?${query}` : ''}`;
};

// The shop pages worth reading, best sellers and new arrivals first.
function listingLinks(html, site) {
  const found = new Map();
  for (const anchor of anchorsOf(html)) {
    const url = anchor.attrs.href && safeUrl(anchor.attrs.href, site);
    if (!url || hostOf(url.href) !== hostOf(site)) continue;
    const pathname = url.pathname.replace(/\/+$/, '') || '/';
    if (pathname === '/' || PRODUCT_PATH.test(pathname)) continue;
    const label = `${anchor.text} ${anchor.attrs['aria-label'] || anchor.attrs.title || ''}`.trim();
    const hay = `${pathname} ${label}`;
    if (NOT_LISTING.test(hay)) continue;
    if (!SHOP_SECTION_PATH.test(pathname) && !SHOP_PATH.test(hay)) continue;
    const query = cleanQuery(url.search);
    const key = `${url.origin}${pathname}${query ? `?${query}` : ''}`;
    const score = (LISTING_HINT.test(hay) ? 5 : 1) + (label ? 1 : 0);
    if (found.get(key)?.score >= score) continue;
    found.set(key, { url: key, score, text: label.slice(0, 40) });
  }
  return [...found.values()]
    .sort((a, b) => b.score - a.score)
    .slice(0, MAX_LISTING_PAGES);
}

const GENERIC_ALT = /^(product|image|photo|picture|thumbnail|img|item)\b[\s\d]*$/i;

// Words a card link says instead of naming a product.
const NOT_A_NAME =
  /^(options?|sizes?|colou?rs?|select|quick|add|shop|view|see|learn|more|rollback|clearance|sale|new|best|popular|reduced|out|in|free|pickup|delivery)\b/i;

const usableLabel = (text) => {
  const value = String(text || '').trim();
  if (value.length < 8 || value.split(/\s+/).length < 2) return '';
  return NOT_A_NAME.test(value) ? '' : value;
};

const priceIn = (text) =>
  (String(text).match(/[$£€¥]\s?\d[\d.,]*|\b(?:USD|EUR|GBP|CAD|AUD)\s?\d[\d.,]*/i) || [])[0] || '';

const GENERIC_SEGMENT =
  /^(products?|product\.do|items?|p|dp|ip|pdp|pd|sku|shop|store|browse|category|categories|collections?|details?|index|home)$/i;

// The readable part of a product address, not the numeric id at the end of it.
const nameFromPath = (pathname) => {
  const parts = pathname
    .split('/')
    .filter(Boolean)
    .map((part) => decodeURIComponent(part).replace(/\.(html?|php|aspx|do)$/i, ''))
    .filter((part) => part && !GENERIC_SEGMENT.test(part));
  const slug = parts.sort(
    (a, b) => (b.match(/[a-z]/gi) || []).length - (a.match(/[a-z]/gi) || []).length
  )[0] || '';
  return slug
    .split(/[-_+]/)
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ')
    .slice(0, 120);
};

// Big retailers build a card out of divs, so no anchor wraps the photo. Every
// product link on the page is still given the product image nearest to it.
function cardsByProximity(html, pageUrl) {
  const photos = [];
  for (const match of html.matchAll(/<img\b[^>]*>/gi)) {
    const attrs = attrsOf(match[0]);
    const src = imageSource(attrs);
    if (!src || /^data:|\.(svg|gif)(\?|$)/i.test(src)) continue;
    const width = parseInt(attrs.width, 10);
    const height = parseInt(attrs.height, 10);
    if ((width && width < 80) || (height && height < 80)) continue;
    const url = safeUrl(src, pageUrl);
    if (url) photos.push({ index: match.index, url: url.href, alt: String(attrs.alt || '').trim() });
  }
  if (!photos.length) return [];

  const found = [];
  const seen = new Set();
  for (const match of html.matchAll(/href=["']([^"']+)["']/gi)) {
    const url = safeUrl(match[1], pageUrl);
    if (!url || hostOf(url.href) !== hostOf(pageUrl) || !PRODUCT_PATH.test(url.pathname)) continue;
    const key = productUrl(url);
    if (seen.has(key)) continue;
    seen.add(key);

    let nearest = null;
    for (const photo of photos) {
      const distance = Math.abs(photo.index - match.index);
      if (!nearest || distance < nearest.distance) nearest = { ...photo, distance };
    }
    if (!nearest || nearest.distance > 3000) continue;

    const name =
      nearest.alt && !GENERIC_ALT.test(nearest.alt) ? nearest.alt : nameFromPath(url.pathname);
    found.push({
      name: name.slice(0, 160),
      price: priceIn(pageText(html.slice(match.index, match.index + 600))),
      url: key,
      images: [nearest.url],
      description: '',
      tags: [],
      source: 'listing',
    });
    if (found.length >= 24) break;
  }
  return found;
}

const firstPhoto = (html, pageUrl) => {
  const img = tagsOf(html, 'img')[0];
  const src = img && imageSource(img.attrs);
  return src && safeUrl(src, pageUrl)?.href;
};

// A shop grid is a page of product cards: each card a link to its product with
// the product photo inside it.
function productsFromListing(html, pageUrl) {
  const found = [];

  for (const node of jsonLdOf(html)) {
    if (!ldType(node, 'ItemList')) continue;
    for (const entry of [].concat(node.itemListElement || [])) {
      const item = entry?.item || {};
      if (!item?.name) continue;
      const offer = [].concat(item.offers || [])[0] || {};
      found.push({
        name: decode(String(item.name)).split(/\s+[|–—]\s+/)[0].trim().slice(0, 160),
        price: offer.price
          ? `${offer.priceCurrency ? `${offer.priceCurrency} ` : ''}${offer.price}`
          : '',
        url: safeUrl(item.url, pageUrl)?.href || '',
        images: []
          .concat(item.image || [])
          .map((value) => safeUrl(ldImage(value), pageUrl)?.href)
          .filter(Boolean)
          .slice(0, 6),
        description: '',
        tags: [],
        source: 'listing',
      });
    }
  }

  for (const anchor of anchorsOf(html)) {
    const url = anchor.attrs.href && safeUrl(anchor.attrs.href, pageUrl);
    if (!url || hostOf(url.href) !== hostOf(pageUrl) || !PRODUCT_PATH.test(url.pathname)) continue;
    const image = firstPhoto(anchor.html, pageUrl);
    const alt = String(tagsOf(anchor.html, 'img')[0]?.attrs.alt || '').trim();
    const text = anchor.text
      .replace(/[$£€¥]\s?\d[\d.,]*/g, '')
      .replace(/\s+/g, ' ')
      .trim();
    const name = (alt && !GENERIC_ALT.test(alt) ? alt : usableLabel(text)) || nameFromPath(url.pathname);
    // A card with no photo on the grid still names a real product: its own page
    // is opened later for the picture.
    if (!image && !name) continue;
    found.push({
      name: name.slice(0, 160),
      price: priceIn(pageText(anchor.html)),
      url: productUrl(url),
      images: image ? [image] : [],
      description: '',
      tags: [],
      source: 'listing',
    });
  }

  return [...found, ...cardsByProximity(html, pageUrl)];
}

// One row per product, carrying every photo the shop showed for it.
function mergeProducts(list) {
  const byName = new Map();
  for (const product of list) {
    const key = String(product?.name || product?.url || '').trim().toLowerCase();
    if (!key) continue;
    const current = byName.get(key);
    if (!current) {
      byName.set(key, { ...product, images: [...(product.images || [])] });
      continue;
    }
    current.images = [...new Set([...current.images, ...(product.images || [])])].slice(0, 6);
    current.price = current.price || product.price || '';
    current.description = current.description || product.description || '';
    current.url = current.url || product.url || '';
    current.tags = [...new Set([...(current.tags || []), ...(product.tags || [])])];
  }
  return [...byName.values()];
}

/* ---------- brand images and footage ---------- */

const NOT_A_PHOTO =
  /(logo|icon|sprite|pixel|tracking|spacer|placeholder|blank|loader|payment|badge|flag|avatar|\.svg|\.gif)/i;

function findImages(html, site, meta, skip) {
  const images = [];
  const add = (href, kind, name) => {
    const url = href && safeUrl(href, site);
    if (url && !skip.has(url.href) && !images.some((image) => image.url === url.href)) {
      images.push({ url: url.href, kind, name, source: 'site' });
    }
  };
  add(meta['og:image'], 'social', 'Social image');
  add(meta['twitter:image'], 'social', 'Social image');

  for (const { attrs } of tagsOf(html, 'img')) {
    const src = imageSource(attrs);
    if (!src || NOT_A_PHOTO.test(`${src} ${attrs.class || ''} ${attrs.alt || ''}`)) continue;
    const width = parseInt(attrs.width, 10);
    if (width && width < 300) continue;
    if (images.length >= 12) break;
    add(src, 'lifestyle', (attrs.alt || 'Brand image').slice(0, 80));
  }
  return images;
}

function findVideos(html, site, meta) {
  const videos = [];
  const add = (href, poster = '') => {
    const url = href && safeUrl(href, site);
    if (!url || !/\.(mp4|webm|mov)(\?|$)/i.test(url.href)) return;
    if (videos.some((video) => video.url === url.href)) return;
    videos.push({
      url: url.href,
      poster: safeUrl(poster, site)?.href || '',
      name: `Site footage ${videos.length + 1}`,
      source: 'site',
    });
  };
  add(meta['og:video'] || meta['og:video:url'] || meta['og:video:secure_url']);
  for (const { attrs } of tagsOf(html, 'video')) {
    add(attrs.src || attrs['data-src'], attrs.poster);
  }
  for (const { attrs } of tagsOf(html, 'source')) {
    if ((attrs.type || '').includes('video') || /\.(mp4|webm)/i.test(attrs.src || '')) {
      add(attrs.src || attrs['data-src']);
    }
  }
  return videos.slice(0, 6);
}

const NETWORKS = [
  ['Instagram', /instagram\.com\/[^/?#]+/i],
  ['TikTok', /tiktok\.com\/@[^/?#]+/i],
  ['Facebook', /facebook\.com\/[^/?#]+/i],
  ['YouTube', /youtube\.com\/(@|c\/|channel\/|user\/)[^/?#]+/i],
  ['Pinterest', /pinterest\.[a-z.]+\/[^/?#]+/i],
  ['X', /(twitter|x)\.com\/[^/?#]+/i],
  ['LinkedIn', /linkedin\.com\/company\/[^/?#]+/i],
];

function findSocials(html, ld) {
  const links = [];
  const candidates = [
    ...tagsOf(html, 'a').map(({ attrs }) => attrs.href || ''),
    ...ld.flatMap((node) => [].concat(node.sameAs || [])),
  ];
  for (const href of candidates) {
    const hit = NETWORKS.find(([, pattern]) => pattern.test(String(href)));
    if (hit && !links.some((link) => link.network === hit[0])) {
      links.push({ network: hit[0], url: String(href).split('?')[0] });
    }
  }
  return links;
}

/* ---------- sitemaps ---------- */
// The list of pages a site publishes for crawlers. Stores that paint their
// grids with JavaScript still list every product page here, often with its
// photo, so this is where products come from when the pages show none.

const MAX_SITEMAP_BYTES = 4 * 1024 * 1024;
const PRODUCT_SITEMAP = /(product|pdp|item|catalog|shop)/i;
const NOT_PRODUCT_SITEMAP = /(blog|article|news|help|faq|store-?locator|stores|landing|page-|pages|collection|category|categories|video|image-sitemap)/i;

async function readSitemap(url, enough = 60) {
  // An archived scan leaves sitemaps alone: the live site already turned us away.
  if (archiveContext.getStore()) return '';
  try {
    const res = await fetch(url, {
      headers: { ...HEADERS, Accept: 'application/xml,text/xml,*/*;q=0.8' },
      signal: AbortSignal.timeout(PAGE_TIMEOUT),
    });
    if (!res.ok || !res.body) return '';
    const zipped = /\.gz($|\?)/i.test(url) || /gzip/i.test(res.headers.get('content-type') || '');
    const stream = zipped ? res.body.pipeThrough(new DecompressionStream('gzip')) : res.body;
    const reader = stream.pipeThrough(new TextDecoderStream()).getReader();
    // Big stores list tens of thousands of pages; the first few dozen will do.
    let text = '';
    let listed = 0;
    while (text.length < MAX_SITEMAP_BYTES && listed < enough) {
      const { done, value } = await reader.read();
      if (done) break;
      text += value;
      listed += (value.match(/<\/url>/gi) || []).length;
    }
    reader.cancel().catch(() => {});
    return text;
  } catch (error) {
    return '';
  }
}

const xmlValue = (block, tag) =>
  decode((block.match(new RegExp(`<${tag}[^>]*>\\s*(?:<!\\[CDATA\\[)?([\\s\\S]*?)(?:\\]\\]>)?\\s*</${tag}>`, 'i'))?.[1] || '').trim());

export async function sitemapProducts(origin, sitemaps, rules, wanted = 8) {
  const allowed = (href) => {
    const url = safeUrl(href);
    return url && url.origin === origin && allowedBy(rules, url.pathname) ? url : null;
  };
  let queue = (sitemaps.length ? sitemaps : [`${origin}/sitemap.xml`]).filter(allowed).slice(0, 12);
  // Product sitemaps first; a locale index picks the US/English one when there is a choice.
  const rank = (href) =>
    (PRODUCT_SITEMAP.test(href) ? 0 : 2) + (NOT_PRODUCT_SITEMAP.test(href) ? 3 : 0) + (/(en-us|en_us)/i.test(href) ? -1 : /(\/us\/|-us[-./])/i.test(href) ? -0.5 : 0);
  const entries = [];
  const seen = new Set();
  let reads = 0;

  while (queue.length && reads < 5 && entries.length < wanted * 3) {
    queue.sort((a, b) => rank(a) - rank(b));
    const next = queue.shift();
    if (seen.has(next) || rank(next) >= 3) continue;
    seen.add(next);
    reads += 1;
    const xml = await readSitemap(next, wanted * 4);
    if (!xml) continue;
    if (/<sitemapindex/i.test(xml)) {
      const children = [...xml.matchAll(/<sitemap>([\s\S]*?)<\/sitemap>/gi)].map((m) => xmlValue(m[1], 'loc')).filter(allowed);
      queue = [...queue, ...children.sort((a, b) => rank(a) - rank(b)).slice(0, 20)];
      continue;
    }
    const fromProductMap = PRODUCT_SITEMAP.test(next) && !NOT_PRODUCT_SITEMAP.test(next);
    for (const match of xml.matchAll(/<url>([\s\S]*?)<\/url>/gi)) {
      const loc = allowed(xmlValue(match[1], 'loc'));
      if (!loc) continue;
      if (!fromProductMap && !PRODUCT_PATH.test(loc.pathname)) continue;
      const image = safeUrl(xmlValue(match[1], 'image:loc'));
      entries.push({ url: loc.href, image: image ? image.href : '', title: xmlValue(match[1], 'image:title'), path: loc.pathname });
      if (entries.length >= wanted * 3) break;
    }
  }

  const listed = entries.filter((entry) => entry.image).slice(0, wanted);
  const products = listed.map((entry) => ({
    name: entry.title || nameFromPath(entry.path),
    price: '',
    url: entry.url,
    images: [entry.image],
    description: '',
    tags: [],
    source: 'sitemap',
  }));

  // No photos in the sitemap: a few product pages are opened for theirs.
  if (products.length < 3) {
    const open = entries.filter((entry) => !entry.image).slice(0, Math.min(6, wanted));
    const pages = await Promise.all(open.map((entry) => fetchText(entry.url).catch(() => null)));
    pages.forEach((page, index) => {
      if (!page?.ok) return;
      const product = productFromPage(page.text, page.url || open[index].url, true);
      if (product?.images?.length) products.push({ ...product, source: 'sitemap' });
    });
  }
  return { products, pagesRead: reads };
}

/* ---------- archived copies ---------- */
// When a site's firewall turns bots away, the same pages are usually public in
// a web archive: the Internet Archive's Wayback Machine, or Common Crawl's
// monthly crawl. Both are free, both honour sites that ask to be left out, and
// both say when the copy was made, so the kit can say how old it is. The scan
// runs as usual, with the site's own addresses read from the archive.

const archiveContext = new AsyncLocalStorage();
const WAYBACK = 'https://web.archive.org/web/';
const COMMON_CRAWL_INDEXES = 'https://index.commoncrawl.org/collinfo.json';
const COMMON_CRAWL_DATA = 'https://data.commoncrawl.org/';
// Older than this and a brand has likely moved on from what the copy shows.
const MAX_ARCHIVE_AGE_DAYS = 548;
// Common Crawl answers one look-up at a time and slowly: the homepage, its
// robots.txt and its stylesheets are enough for a logo, colours and fonts.
const MAX_COMMON_CRAWL_READS = 8;

const bareHost = (host) => String(host || '').toLowerCase().replace(/^www\./, '');
const sameSite = (url, host) => {
  const parsed = safeUrl(url);
  return Boolean(parsed) && bareHost(parsed.hostname) === bareHost(host);
};

// "20260914083012" → a Date.
const stampDate = (stamp) => {
  const m = String(stamp || '').match(/^(\d{4})(\d{2})(\d{2})(\d{2})?(\d{2})?(\d{2})?/);
  return m ? new Date(Date.UTC(+m[1], +m[2] - 1, +m[3], +(m[4] || 0), +(m[5] || 0), +(m[6] || 0))) : null;
};
const freshEnough = (date) => date && Date.now() - date.getTime() < MAX_ARCHIVE_AGE_DAYS * 86400000;

// The original address inside an archive address.
const unwrapWayback = (url) => String(url || '').replace(/^https?:\/\/web\.archive\.org\/web\/\d+[a-z_]*\//i, '');
export const waybackFile = (url, stamp) => `${WAYBACK}${stamp}im_/${url}`;

function waybackReader(host, stamp) {
  return {
    kind: 'wayback',
    source: 'the Internet Archive',
    stamp,
    date: stampDate(stamp),
    covers: (url) => sameSite(url, host),
    async read(url, options = {}) {
      // "id_" asks for the page exactly as it was captured, without the archive's toolbar.
      const page = await livePage(`${WAYBACK}${stamp}id_/${url}`, options);
      return { ...page, url: unwrapWayback(page.url) || url };
    },
  };
}

async function waybackSnapshot(site) {
  const index = await livePage(`https://archive.org/wayback/available?url=${encodeURIComponent(site.href)}`, { accept: 'application/json' });
  if (!index.ok) return null;
  let closest = null;
  try {
    closest = JSON.parse(index.text)?.archived_snapshots?.closest;
  } catch (error) {
    return null;
  }
  if (!closest?.available || String(closest.status || '200') !== '200') return null;
  const reader = waybackReader(site.hostname, closest.timestamp);
  return freshEnough(reader.date) ? reader : null;
}

// One Common Crawl record: its place in the crawl's archive files.
async function commonCrawlRecord(indexes, url) {
  for (const api of indexes) {
    const query = `${api}?url=${encodeURIComponent(url)}&output=json&filter=status:200&limit=5`;
    const found = await livePage(query, { accept: 'application/json', limit: 200000 });
    if (!found.ok) continue;
    const records = found.text
      .split('\n')
      .map((line) => {
        try {
          return JSON.parse(line);
        } catch (error) {
          return null;
        }
      })
      .filter((record) => record?.filename && record.offset && record.length);
    if (records.length) return records.sort((a, b) => String(b.timestamp).localeCompare(String(a.timestamp)))[0];
  }
  return null;
}

// A record is one gzip member of a WARC file: the crawler's own headers, then
// the site's HTTP headers, then the page.
async function commonCrawlBody(record, limit) {
  const start = Number(record.offset);
  const end = start + Number(record.length) - 1;
  try {
    const res = await fetch(`${COMMON_CRAWL_DATA}${record.filename}`, {
      headers: { ...HEADERS, Range: `bytes=${start}-${end}` },
      signal: AbortSignal.timeout(PAGE_TIMEOUT * 2),
    });
    if (![200, 206].includes(res.status) || !res.body) return null;
    const text = await new Response(res.body.pipeThrough(new DecompressionStream('gzip'))).text();
    const afterWarc = text.indexOf('\r\n\r\n');
    const afterHttp = text.indexOf('\r\n\r\n', afterWarc + 4);
    if (afterWarc < 0 || afterHttp < 0) return null;
    return { head: text.slice(afterWarc + 4, afterHttp), body: text.slice(afterHttp + 4, afterHttp + 4 + limit) };
  } catch (error) {
    return null;
  }
}

function commonCrawlReader(host, indexes, stamp, known = {}) {
  let reads = 0;
  const records = new Map(Object.entries(known));
  return {
    kind: 'commoncrawl',
    source: 'Common Crawl',
    stamp,
    date: stampDate(stamp),
    covers: (url) => sameSite(url, host),
    async read(url, { limit = MAX_HTML } = {}) {
      const missing = { ok: false, status: 404, text: '', url, wall: '' };
      let record = records.get(url);
      if (!record) {
        if (reads >= MAX_COMMON_CRAWL_READS) return missing;
        reads += 1;
        record = await commonCrawlRecord(indexes, url);
      }
      const file = record ? await commonCrawlBody(record, limit) : null;
      if (!file) return missing;
      const type = file.head.match(/^content-type:\s*(.+)$/im)?.[1] || record.mime || '';
      const headers = new Headers({ 'content-type': type });
      const wall = /html|^$/i.test(type) ? wallOf(200, headers, file.body) : '';
      return { ok: !wall, status: 200, text: wall ? '' : file.body, url: record.url || url, wall };
    },
  };
}

async function commonCrawlSnapshot(site) {
  const list = await livePage(COMMON_CRAWL_INDEXES, { accept: 'application/json' });
  if (!list.ok) return null;
  let indexes = [];
  try {
    indexes = JSON.parse(list.text)
      .map((entry) => entry?.['cdx-api'])
      .filter((api) => /^https:\/\/index\.commoncrawl\.org\//.test(String(api || '')))
      .slice(0, 3);
  } catch (error) {
    return null;
  }
  if (!indexes.length) return null;
  for (const href of [site.href, `${site.origin}/`]) {
    const record = await commonCrawlRecord(indexes, href);
    if (!record) continue;
    const reader = commonCrawlReader(site.hostname, indexes, record.timestamp, { [site.href]: record });
    return freshEnough(reader.date) ? reader : null;
  }
  return null;
}

// The site read from an archived copy, or null when no archive has a usable
// one. The result is scanSite()'s, with `archived` saying where and when from.
export async function scanArchived(site, options = {}) {
  for (const find of [waybackSnapshot, commonCrawlSnapshot]) {
    const reader = await find(site).catch(() => null);
    if (!reader) continue;
    const scan = await archiveContext.run(reader, () => scanSite(site, options)).catch(() => null);
    if (!scan || (!scan.logos.length && !scan.palette.length)) continue;
    // Files on the site's own host come through the archive too; the stored
    // copy is ours, so the kit never links back to the archive.
    const through = (url) => (reader.kind === 'wayback' && url && sameSite(url, site.hostname) ? waybackFile(url, reader.stamp) : url);
    scan.logos = scan.logos.map((logo) => ({ ...logo, url: through(logo.url) }));
    scan.icons = scan.icons.map((icon) => ({ ...icon, url: icon.url.startsWith('data:') ? icon.url : through(icon.url) }));
    scan.images = scan.images.map((image) => ({ ...image, url: through(image.url) }));
    scan.products = scan.products.map((product) => ({ ...product, images: (product.images || []).map(through) }));
    scan.fonts = scan.fonts.map((font) => ({ ...font, file_url: through(font.file_url) }));
    scan.archived = { source: reader.source, date: reader.date ? reader.date.toISOString().slice(0, 10) : '' };
    return scan;
  }
  return null;
}

/* ---------- robots ---------- */

async function robotsRules(origin) {
  try {
    const page = await fetchText(`${origin}/robots.txt`, 200000, 'text/plain');
    // A site that will not even answer for robots.txt will not answer for its pages.
    if (page.timedOut) return Object.assign([], { stalled: true });
    if (!page.ok) return [];
    const rules = [];
    const sitemaps = [];
    const sorted = () => Object.assign(rules.sort((a, b) => b.path.length - a.path.length), { sitemaps });
    let applies = false;
    let lastWasAgent = false;
    for (const raw of page.text.split('\n')) {
      const line = raw.split('#')[0].trim();
      const [field, ...rest] = line.split(':');
      const key = field.trim().toLowerCase();
      const value = rest.join(':').trim();
      if (key === 'sitemap' && /^https?:\/\//i.test(value)) {
        sitemaps.push(value);
        continue;
      }
      if (key === 'user-agent') {
        const match = value === '*' || /mosaic/i.test(value);
        applies = lastWasAgent ? applies || match : match;
        lastWasAgent = true;
      } else if (key) {
        lastWasAgent = false;
        if (applies && (key === 'disallow' || key === 'allow') && value) {
          rules.push({ allow: key === 'allow', path: value });
        }
      }
    }
    return sorted();
  } catch (error) {
    return [];
  }
}

// Longest matching rule wins, as robots.txt specifies.
const ruleMatches = (path, pathname) => {
  const pattern = path
    .replace(/[.+?^{}()|[\]\\]/g, '\\$&')
    .replace(/\*/g, '.*')
    .replace(/\\?\$$/, '$');
  return new RegExp(`^${pattern}`).test(pathname);
};

const allowedBy = (rules, pathname) => {
  const rule = rules.find((item) => ruleMatches(item.path, pathname));
  return !rule || rule.allow;
};

/* ---------- the scan ---------- */

// The homepage, at the address given or, when that host does not answer, the
// same site with or without "www.".
async function readHome(site) {
  const first = await fetchText(site.href);
  if (first.ok || first.wall || first.timedOut || first.status) return first;
  const host = site.hostname.startsWith('www.') ? site.hostname.slice(4) : `www.${site.hostname}`;
  const other = new URL(site.href);
  other.hostname = host;
  const second = await fetchText(other.href);
  return second.ok ? second : first;
}

// Why the homepage could not be read, in words the client can act on. The
// error carries `blocked` so the caller can fill the kit another way.
function scanRefused(site, home) {
  const host = site.hostname.replace(/^www\./, '');
  let message;
  let blocked = '';
  if (home.wall) {
    blocked = home.wall;
    message =
      home.wall === 'a stand-in page'
        ? `${host} answered our scan with a stand-in page instead of the site, which is how some sites turn bots away.`
        : `${host} is behind ${home.wall} bot protection, which stopped our scan.`;
  } else if (home.timedOut) {
    blocked = 'a stalled connection';
    message = `${host} kept our scan waiting without answering, which is how some sites turn bots away.`;
  } else if ([401, 403, 429].includes(home.status)) {
    blocked = `a ${home.status} refusal`;
    message = `${host} refused our scan (${home.status}).`;
  } else if (home.status) {
    message = `That page would not load (${home.status}). Try the homepage address.`;
  } else {
    message = `${host} could not be reached. Check the address.`;
  }
  const error = new Error(message);
  error.status = 422;
  error.blocked = blocked;
  return error;
}

export async function scanSite(site, options = {}) {
  const origin = site.origin;
  const rules = await robotsRules(origin);
  if (rules.stalled) throw scanRefused(site, { timedOut: true });
  if (!allowedBy(rules, site.pathname || '/')) {
    const error = new Error(`That site's robots.txt asks bots not to read this page.`);
    error.status = 422;
    error.blocked = 'robots.txt';
    throw error;
  }

  const home = await readHome(site);
  if (!home.ok) throw scanRefused(site, home);

  const html = home.text;
  const base = home.url;
  const meta = metaOf(html);
  const ld = jsonLdOf(html);
  const platform = platformOf(html);

  const inlineCss = [...html.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/gi)]
    .map((match) => match[1])
    .join('\n');
  const inlineStyles = tagsOf(html, '[a-z0-9]+')
    .map(({ attrs }) => attrs.style || '')
    .filter(Boolean)
    .join(';');

  const sheetUrls = tagsOf(html, 'link')
    .filter(({ attrs }) => /stylesheet/i.test(attrs.rel || '') && attrs.href)
    .map(({ attrs }) => safeUrl(attrs.href, base)?.href)
    .filter((url) => url && !VENDOR_CSS.test(url) && !/fonts\.googleapis\.com/i.test(url))
    .slice(0, MAX_STYLESHEETS);

  const sheets = [{ css: `${inlineCss}\n${inlineStyles}`, base }];
  const loaded = await Promise.all(
    sheetUrls.map((url) => fetchText(url, MAX_CSS, 'text/css').catch(() => null))
  );
  loaded.forEach((sheet) => {
    if (sheet?.ok) sheets.push({ css: sheet.text, base: sheet.url });
  });
  const allCss = sheets.map((sheet) => sheet.css).join('\n');

  let catalog = [];
  if (platform === 'shopify') catalog = await shopifyProducts(origin, html);
  if (!catalog.length && platform === 'woocommerce') catalog = await wooProducts(origin);

  let pagesRead = 1 + sheets.length - 1;
  const productTexts = [];

  // Pages the user pointed the scan at: the exact products they want in the
  // kit, read first so they win over whatever the homepage happens to link to.
  const chosenPages = (Array.isArray(options.productPages) ? options.productPages : [])
    .map((value) => safeUrl(value))
    .filter((url) => url && allowedBy(rules, url.pathname))
    .slice(0, MAX_CHOSEN_PAGES);

  const chosenReads = await Promise.all(
    chosenPages.map(async (page) => {
      // A Shopify collection answers its own product list, which is richer than
      // anything painted on the page.
      if (platform === 'shopify') {
        const fromCollection = await shopifyCollectionProducts(
          origin,
          page.pathname,
          shopifyCurrency(html)
        );
        if (fromCollection.length) return { products: fromCollection, url: page.href, text: '' };
      }
      const file = await fetchText(page.href).catch(() => null);
      if (!file?.ok) return null;
      const url = file.url || page.href;
      return {
        html: file.text,
        url,
        text: pageText(file.text).slice(0, 1200),
        products: [
          ...productsFromListing(file.text, url),
          ...[productFromPage(file.text, url)].filter(Boolean),
        ],
      };
    })
  );

  const chosenProducts = [];
  for (const read of chosenReads.filter(Boolean)) {
    pagesRead += 1;
    if (read.text) productTexts.push(`PRODUCT PAGE (chosen by the user): ${read.text}`);

    let items = read.products || [];
    // A grid painted by JavaScript names its products without their photos, so
    // the product pages it links to are opened for the real record.
    if (items.length === 0 && read.html) {
      const links = productLinks(read.html, read.url).slice(0, 3);
      const pages = await Promise.all(links.map((link) => fetchText(link).catch(() => null)));
      items = pages
        .map((page, index) =>
          page?.ok ? productFromPage(page.text, page.url || links[index]) : null
        )
        .filter(Boolean);
    }
    chosenProducts.push(...items);
  }

  // Shop pages first: "best sellers", "new arrivals" and "shop all" is where a
  // storefront puts the product photos it sells with.
  const listingProducts = [];
  const shopLinks = listingLinks(html, base).filter((link) =>
    allowedBy(rules, new URL(link.url).pathname)
  );
  const listings = await Promise.all(
    shopLinks.map(async (link) => {
      const pathname = new URL(link.url).pathname;
      if (platform === 'shopify') {
        const fromCollection = await shopifyCollectionProducts(
          origin,
          pathname,
          shopifyCurrency(html)
        );
        if (fromCollection.length) {
          return { products: fromCollection, text: '', read: false, label: link.text };
        }
      }
      const page = await fetchText(link.url).catch(() => null);
      if (!page?.ok) return null;
      return {
        products: productsFromListing(page.text, page.url || link.url),
        text: pageText(page.text).slice(0, 1200),
        read: true,
        label: link.text,
      };
    })
  );
  for (const listing of listings.filter(Boolean)) {
    if (listing.read) pagesRead += 1;
    if (listing.text) productTexts.push(`SHOP PAGE (${listing.label || 'store'}): ${listing.text}`);
    const tag = listing.label ? listing.label.slice(0, 30) : '';
    listingProducts.push(
      ...listing.products.map((product) => ({ ...product, tags: tag ? [tag] : product.tags }))
    );
  }

  let products = mergeProducts([
    ...mergeProducts(chosenProducts).map((product) => ({ ...product, source: 'page' })),
    ...listingProducts,
  ]);

  // On many stores the homepage is itself a product grid, so its cards count too.
  if (products.length < 3) {
    products = mergeProducts([...products, ...productsFromListing(html, base)]);
  }

  const ldProducts = ld.filter((node) => ldType(node, 'Product'));
  if (!products.length && ldProducts.length) {
    const fromHome = productFromPage(html, base);
    if (fromHome) products.push(fromHome);
  }

  if (products.length < 3) {
    const links = productLinks(html, base)
      .filter((link) => allowedBy(rules, new URL(link).pathname))
      .slice(0, MAX_PRODUCT_PAGES);
    const pages = await Promise.all(links.map((link) => fetchText(link).catch(() => null)));
    pages.forEach((page, index) => {
      if (!page?.ok) return;
      pagesRead += 1;
      productTexts.push(pageText(page.text).slice(0, 1500));
      const product = productFromPage(page.text, links[index]);
      if (product) products.push(product);
    });
    products = mergeProducts(products);
  }

  // The store catalog fills in whatever the shop pages did not show.
  products = mergeProducts([...products, ...catalog]);

  // Still short of photographed products: the site's sitemap lists them.
  if (products.filter((product) => (product.images || []).length).length < 3) {
    const fromSitemap = await sitemapProducts(origin, rules.sitemaps || [], rules).catch(() => null);
    if (fromSitemap) {
      pagesRead += fromSitemap.pagesRead;
      products = mergeProducts([...products, ...fromSitemap.products]);
    }
  }

  // Stores that paint their grids with JavaScript ship the cards without a
  // photo, so a few product pages are opened for the picture on them.
  const noPhoto = products.filter((product) => !(product.images || []).length && product.url);
  if (noPhoto.length) {
    const opened = await Promise.all(
      noPhoto.slice(0, 6).map(async (product) => {
        const page = await fetchText(product.url).catch(() => null);
        if (!page?.ok) return null;
        if (!/<img\b/i.test(page.text)) return null;
        pagesRead += 1;
        const detail = productFromPage(page.text, page.url || product.url);
        return detail && { key: product.url, detail };
      })
    );
    const details = new Map(opened.filter(Boolean).map((item) => [item.key, item.detail]));
    products = products.map((product) => {
      const detail = details.get(product.url);
      if (!detail) return product;
      return {
        ...product,
        name: detail.name || product.name,
        price: product.price || detail.price,
        images: detail.images.length ? detail.images : product.images,
        description: detail.description || product.description,
      };
    });
  }

  // A kit is for making ads, so once there are photographed products the bare
  // names left over from navigation links stop being useful.
  const withPhotos = products.filter((product) => (product.images || []).length);
  if (withPhotos.length >= 3) products = withPhotos;

  const orgName =
    ld.find((node) => ldType(node, 'Organization'))?.name ||
    meta['og:site_name'] ||
    ld.find((node) => ldType(node, 'WebSite'))?.name ||
    '';

  const logos = findLogos(html, base, ld, orgName);
  const icons = await findIcons(html, base, meta);
  if (!logos.length) {
    // No logo in the page: the app icon is the closest thing the site publishes.
    const appIcon = icons.find((icon) => icon.kind === 'app') || icons.find((icon) => icon.kind === 'favicon');
    if (appIcon) {
      logos.push({
        url: appIcon.url,
        kind: 'mark',
        on_dark: false,
        format: appIcon.format,
        text: 'app icon',
        origin: 'app icon',
      });
    }
  }
  const productImages = new Set(products.flatMap((product) => product.images));
  logos.forEach((logo) => logo.url && productImages.add(logo.url));

  return {
    url: base,
    host: hostOf(base),
    platform,
    pagesRead,
    orgName: decode(String(orgName)).slice(0, 120),
    title: decode(html.match(/<title[^>]*>([^<]*)/i)?.[1] || '').trim(),
    description: meta['og:description'] || meta.description || '',
    text: pageText(html).slice(0, 5000),
    productTexts,
    logos,
    icons,
    palette: pickPalette(allCss, meta),
    fonts: pickFonts(sheets, html),
    products: products.filter((product) => product.name).slice(0, 12),
    images: findImages(html, base, meta, productImages),
    videos: findVideos(html, base, meta),
    socials: findSocials(html, ld),
  };
}

/* ---------- copying files into storage ---------- */

function extensionFor(type, url) {
  if (type.includes('svg')) return 'svg';
  if (type.includes('png')) return 'png';
  if (type.includes('webp')) return 'webp';
  if (type.includes('icon') || type.includes('ico')) return 'ico';
  if (type.includes('gif')) return 'gif';
  if (type.includes('jpeg') || type.includes('jpg')) return 'jpg';
  return formatOf(url) || 'png';
}

// Keeps a copy of a logo or icon so the kit survives the site changing. Returns
// the stored url, the source url if the copy fails, or '' if the file is not an
// image at all (a dead link, or a page served in place of the file).
export async function storeAsset(client, asset, name) {
  try {
    if (asset.svg) {
      const file = new File([asset.svg], `${name}-${Date.now()}.svg`, { type: 'image/svg+xml' });
      const stored = await client.integrations.Core.UploadPublicFile({ file });
      return stored?.file_url || '';
    }

    const res = await fetch(asset.url, {
      headers: { ...HEADERS, Accept: 'image/avif,image/webp,image/svg+xml,image/*,*/*;q=0.8' },
      signal: AbortSignal.timeout(PAGE_TIMEOUT),
    });
    if (!res.ok) return '';
    const type = (res.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
    if (!type.startsWith('image/') && !/\.(ico|svg|png|jpe?g|webp)$/i.test(asset.url.split('?')[0])) {
      return '';
    }

    const blob = await res.blob();
    if (blob.size === 0) return '';
    if (blob.size > MAX_FILE_BYTES) return asset.url;

    const isSvg = type.includes('svg') || formatOf(asset.url) === 'svg';
    const body = isSvg ? cleanSvg(await blob.text()) : blob;
    const fileType = isSvg ? 'image/svg+xml' : type || 'image/png';
    const file = new File([body], `${name}-${Date.now()}.${extensionFor(fileType, asset.url)}`, {
      type: fileType,
    });
    const stored = await client.integrations.Core.UploadPublicFile({ file });
    return stored?.file_url || asset.url;
  } catch (error) {
    return asset.url || '';
  }
}