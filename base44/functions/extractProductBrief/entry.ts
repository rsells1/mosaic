import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';

const BRIEF_SCHEMA = {
  type: 'object',
  properties: {
    title: { type: 'string' },
    description: { type: 'string' },
    price: { type: 'string' },
    audience: { type: 'string' },
    tone: { type: 'string' },
    benefits: { type: 'array', items: { type: 'string' } },
    objections: { type: 'array', items: { type: 'string' } },
  },
  required: ['title', 'description', 'benefits', 'audience', 'objections', 'tone'],
};

const INSTRUCTIONS = `You extract product facts for short vertical video ads. Return JSON only.
- title: the product name, max 60 characters, no taglines
- description: one plain sentence about what the product is
- price: the price exactly as shown, e.g. "$34" (empty string if not shown)
- benefits: 3 to 5 short concrete benefits, each under 8 words, no hype
- audience: one sentence about who the product is for
- objections: 2 to 4 likely reasons a buyer hesitates, each under 10 words
- tone: 2 to 3 words for the brand voice, e.g. "warm, plain-spoken"
Only use facts present in the source. Never invent awards, ingredients, certifications, results or reviews.`;

function stripHtml(html) {
  return String(html || '')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

async function readPage(url) {
  try {
    const res = await fetch(url, {
      signal: AbortSignal.timeout(12000),
      headers: { 'User-Agent': 'Mozilla/5.0 (compatible; MosaicBot/1.0)' },
    });
    if (!res.ok) return { text: '', image: '' };
    const html = await res.text();
    const image =
      (html.match(/<meta[^>]+property=["']og:image["'][^>]*content=["']([^"']+)/i) || [])[1] || '';
    const title = (html.match(/<title[^>]*>([^<]*)<\/title>/i) || [])[1] || '';
    const meta = (html.match(/<meta[^>]+name=["']description["'][^>]*content=["']([^"']+)/i) || [])[1] || '';
    return { text: `${title}\n${meta}\n${stripHtml(html)}`.slice(0, 7000), image };
  } catch (error) {
    return { text: '', image: '' };
  }
}

function parseResult(result) {
  if (!result) return {};
  if (typeof result === 'string') {
    try {
      return JSON.parse(result);
    } catch (error) {
      return {};
    }
  }
  return result;
}

export default async function (req) {
  const data = await req.json().catch(() => ({}));
  const url = String(data.url || '').trim();
  const description = String(data.description || '').trim();
  const uploaded = Array.isArray(data.image_urls) ? data.image_urls.slice(0, 6) : [];

  if (!url && uploaded.length === 0 && !description) {
    return Response.json({ error: 'Add a product link or photos.' }, { status: 400 });
  }

  try {
    const base44 = createClientFromRequest(req);
    const db = base44.asServiceRole.entities;
    const user = await base44.auth.me().catch(() => null);
    if (!user) return Response.json({ error: 'Sign in to add a product.' }, { status: 401 });

    // Created as the signed-in user so the product is theirs: campaigns and
    // projects only accept products their owner created.
    const product = await base44.entities.Product.create({
      source_url: url,
      images: uploaded,
      description,
      brief: { benefits: [], audience: '', objections: [], tone: '', price: '' },
      brief_status: 'pending',
    });

    let raw;
    try {
      if (url) {
        const page = await readPage(url);
        if (page.text.length > 250) {
          raw = await base44.asServiceRole.integrations.Core.InvokeLLM({
            prompt: `${INSTRUCTIONS}\n\nPRODUCT PAGE: ${url}\nPAGE CONTENT:\n${page.text}`,
            response_json_schema: BRIEF_SCHEMA,
          });
        } else {
          raw = await base44.asServiceRole.integrations.Core.InvokeLLM({
            prompt: `${INSTRUCTIONS}\n\nPRODUCT PAGE: ${url}\nSeller notes: ${description || '(none)'}\nThe page could not be read directly. Look up what this URL sells and describe that product.`,
            add_context_from_internet: true,
            model: 'gemini_3_flash',
            response_json_schema: BRIEF_SCHEMA,
          });
        }
        if (page.image && uploaded.length < 6) uploaded.push(page.image);
      } else {
        raw = await base44.asServiceRole.integrations.Core.InvokeLLM({
          prompt: `${INSTRUCTIONS}\n\nSeller notes: ${description || 'Read the attached product photos.'}`,
          file_urls: uploaded,
          response_json_schema: BRIEF_SCHEMA,
        });
      }
    } catch (error) {
      await db.Product.update(product.id, { brief_status: 'failed' }).catch(() => {});
      return Response.json({
        product: { ...product, brief_status: 'failed' },
        error: 'That link did not load.',
      });
    }

    const result = parseResult(raw);
    const brief = {
      benefits: Array.isArray(result.benefits) ? result.benefits.slice(0, 5) : [],
      audience: result.audience || '',
      objections: Array.isArray(result.objections) ? result.objections.slice(0, 4) : [],
      tone: result.tone || '',
      price: result.price || '',
    };

    const updated = await db.Product.update(product.id, {
      title: result.title || description.slice(0, 60) || 'Your product',
      description: result.description || description,
      brief,
      images: [...new Set(uploaded)].slice(0, 6),
      brief_status: 'ready',
    });

    return Response.json({ product: updated });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}