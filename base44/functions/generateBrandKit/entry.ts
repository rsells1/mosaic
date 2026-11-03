import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';

const BRAND_SCHEMA = {
  type: 'object',
  properties: {
    name: { type: 'string' },
    tagline: { type: 'string' },
    tone: { type: 'string' },
    audience: { type: 'string' },
    key_claims: { type: 'array', items: { type: 'string' } },
    words_to_avoid: { type: 'array', items: { type: 'string' } },
    fonts: { type: 'array', items: { type: 'string' } },
    palette: {
      type: 'array',
      items: {
        type: 'object',
        properties: { hex: { type: 'string' }, role: { type: 'string' } },
        required: ['hex', 'role'],
      },
    },
    logo_url: { type: 'string' },
    products: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          name: { type: 'string' },
          price: { type: 'string' },
          url: { type: 'string' },
          image: { type: 'string' },
        },
        required: ['name'],
      },
    },
  },
  required: ['name', 'tone', 'products'],
};

function cleanUrl(value) {
  try {
    const url = new URL(String(value || '').trim());
    if (!['http:', 'https:'].includes(url.protocol)) return null;
    if (!url.hostname.includes('.')) return null;
    return url;
  } catch (error) {
    return null;
  }
}

function pageText(html) {
  return String(html || '')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&#\d+;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function absolute(value, base) {
  try {
    return new URL(value, base).toString();
  } catch (error) {
    return '';
  }
}

function imagesOf(html, base) {
  const found = new Set();
  const og = html.match(/<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']+)["']/i);
  if (og) found.add(absolute(og[1], base));

  for (const match of html.matchAll(/<img[^>]+src=["']([^"']+)["']/gi)) {
    const src = absolute(match[1], base);
    if (src.startsWith('http')) found.add(src);
    if (found.size >= 14) break;
  }

  return Array.from(found).filter((src) => !src.startsWith('data:')).slice(0, 14);
}

function linksOf(html, base) {
  const found = new Set();
  for (const match of html.matchAll(/href=["']([^"']+)["']/gi)) {
    const href = absolute(match[1], base);
    if (!href.startsWith('http')) continue;
    if (!/\/(products?|shop|collections?|store|p)\//i.test(href)) continue;
    found.add(href.split('#')[0]);
    if (found.size >= 8) break;
  }
  return Array.from(found);
}

async function loadPage(url) {
  const res = await fetch(url, {
    headers: { 'User-Agent': 'MosaicBot/1.0 (+brand kit scan)' },
    signal: AbortSignal.timeout(15000),
  });
  if (!res.ok) throw new Error(`That page would not load (${res.status}).`);
  return res.text();
}

export default async function (req) {
  try {
    const data = await req.json().catch(() => ({}));
    const site = cleanUrl(data.url);
    if (!site) return Response.json({ error: 'Paste a full website address.' }, { status: 400 });

    const base44 = createClientFromRequest(req);
    const db = base44.asServiceRole.entities;

    const homeHtml = await loadPage(site.toString());
    const homeText = pageText(homeHtml).slice(0, 5000);
    const homeImages = imagesOf(homeHtml, site.toString());

    const productLinks = linksOf(homeHtml, site.toString()).slice(0, 3);
    const productPages = [];

    for (const link of productLinks) {
      try {
        const html = await loadPage(link);
        productPages.push({
          url: link,
          text: pageText(html).slice(0, 1800),
          images: imagesOf(html, link).slice(0, 4),
        });
      } catch (error) {
        // A single product page failing does not stop the scan.
      }
    }

    const prompt = `You read a brand's website and return its brand kit as JSON.

WEBSITE: ${site.toString()}

HOMEPAGE TEXT
${homeText}

IMAGE URLS FOUND ON THE HOMEPAGE
${homeImages.join('\n') || 'none'}

PRODUCT PAGES
${productPages
  .map((page) => `URL: ${page.url}\nTEXT: ${page.text}\nIMAGES: ${page.images.join(' | ') || 'none'}`)
  .join('\n\n') || 'none'}

RULES
- name: the brand's real name, never a generic word.
- logo_url: pick one URL from the image lists above that looks like a logo. Use an empty string if nothing fits.
- palette: up to five colours the site actually uses, as hex, each with a role (primary, accent, background, text, neutral). Only real hex values.
- fonts: font family names the site appears to use. Use an empty list if you cannot tell.
- tone: two or three words plus one sentence on how the brand speaks.
- tagline: the brand's own line, or an empty string.
- audience: one sentence on who this is for.
- key_claims: up to five claims the site makes that an ad may repeat.
- words_to_avoid: up to five words this brand should never use in ads (competitor names, claims it does not make, hype it avoids).
- products: up to six products with name, price (with currency, or empty), url (absolute) and image (one of the image URLs above, or empty).
- Never invent a product, price, claim or colour that is not in the material.`;

    const result = await base44.asServiceRole.integrations.Core.InvokeLLM({
      prompt,
      response_json_schema: BRAND_SCHEMA,
      add_context_from_internet: false,
    });

    const parsed = typeof result === 'string' ? JSON.parse(result) : result;
    if (!parsed?.name) {
      return Response.json({ error: 'We could not read a brand from that site.' }, { status: 502 });
    }

    const cleanHex = (value) => {
      const hex = String(value || '').trim();
      return /^#[0-9a-f]{6}$/i.test(hex) ? hex.toLowerCase() : '';
    };

    const brand = await base44.entities.Brand.create({
      name: String(parsed.name).slice(0, 120),
      website_url: site.toString(),
      logo_url: String(parsed.logo_url || '').slice(0, 500),
      palette: (Array.isArray(parsed.palette) ? parsed.palette : [])
        .map((color) => ({ hex: cleanHex(color?.hex), role: String(color?.role || '').slice(0, 24) }))
        .filter((color) => color.hex)
        .slice(0, 5),
      fonts: (Array.isArray(parsed.fonts) ? parsed.fonts : []).map(String).slice(0, 4),
      tone: String(parsed.tone || '').slice(0, 400),
      tagline: String(parsed.tagline || '').slice(0, 200),
      audience: String(parsed.audience || '').slice(0, 300),
      key_claims: (Array.isArray(parsed.key_claims) ? parsed.key_claims : []).map(String).slice(0, 6),
      words_to_avoid: (Array.isArray(parsed.words_to_avoid) ? parsed.words_to_avoid : [])
        .map(String)
        .slice(0, 6),
      products: (Array.isArray(parsed.products) ? parsed.products : [])
        .map((product) => ({
          name: String(product?.name || '').slice(0, 160),
          price: String(product?.price || '').slice(0, 40),
          url: cleanUrl(product?.url) ? String(product.url) : '',
          image: String(product?.image || '').slice(0, 500),
        }))
        .filter((product) => product.name)
        .slice(0, 6),
      scan_status: 'ready',
    });

    return Response.json({ brand });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}