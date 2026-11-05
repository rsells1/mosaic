// Ad copy. The brand kit's brief is written as marketing bullets, so taking a
// line straight out of it gives four ads that all shout the same discount. A
// real set gives each layout its own job — a hook, a proof line, three reasons,
// an offer — in the brand's voice, and only ever from facts the brand gave us.

import { adCopy, sentence, shorten } from './adCreative.ts';

const HEADLINE = 40;
const SUBLINE = 40;
const BADGE = 14;
const PILL = 18;

const LAYOUTS = ['hook', 'review', 'benefits', 'offer'];

// A line that runs long is shortened at a clause, never sliced mid-phrase: the
// price at the end of an offer must not be the first thing to go.
const clamp = (value, chars) => {
  const text = String(value || '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!text) return '';
  if (text.length <= chars) return text;

  const clause = shorten(text, 8, chars);
  if (clause && clause.split(' ').length >= 2 && clause.length >= 12) return clause;

  return sentence(text, 24, chars);
};

const SCHEMA = {
  type: 'object',
  properties: {
    ads: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          layout: { type: 'string', enum: LAYOUTS },
          headline: { type: 'string' },
          subline: { type: 'string' },
          badge: { type: 'string' },
          pills: { type: 'array', items: { type: 'string' } },
        },
        required: ['layout', 'headline'],
      },
    },
  },
  required: ['ads'],
};

const JOB = {
  hook: 'HOOK — headline is one scroll-stopping line about the outcome for the viewer, said straight to them. No price, no discount, no brand slogan.',
  review:
    'REVIEW — headline is a short claim about the product; subline is one first-person sentence a happy customer would actually say about it. No price, no discount.',
  benefits:
    'THREE REASONS — headline is a short claim; pills are exactly three very short reasons the product is worth it, two or three words each. No price.',
  offer:
    'OFFER — headline leads with the real price or discount from the brief; subline carries the second real offer detail if the brief has one.',
};

export function copyPrompt({ product, brand, hooks = [] }) {
  const brief = product?.brief || {};
  const list = (value) => (Array.isArray(value) ? value.map((item) => String(item || '').trim()).filter(Boolean) : []);

  const facts = [
    product?.title ? `Product: ${product.title}` : '',
    product?.description ? `What it is: ${product.description}` : '',
    brief.price ? `Real price: ${brief.price}` : '',
    list(brief.benefits).length ? `Claims we can make: ${list(brief.benefits).join(' | ')}` : '',
    brief.audience || brand?.audience ? `Audience: ${brief.audience || brand?.audience}` : '',
    list(brief.objections).length ? `What they doubt: ${list(brief.objections).join(' | ')}` : '',
    brief.tone || brand?.tone ? `Voice: ${brief.tone || brand?.tone}` : '',
    brand?.name ? `Brand: ${brand.name}` : '',
    brand?.tagline ? `Brand line: ${brand.tagline}` : '',
    list(brand?.key_claims).length ? `Approved claims: ${list(brand.key_claims).join(' | ')}` : '',
    hooks.filter(Boolean).length ? `Lines already used in this project's videos: ${hooks.filter(Boolean).join(' | ')}` : '',
  ]
    .filter(Boolean)
    .join('\n');

  return [
    'You write paid social image ads for a direct-to-consumer brand. Write four different ads for the same product, for a vertical 9:16 feed placement where people scroll fast.',
    facts,
    '',
    'Each of the four ads does a different job:',
    ...LAYOUTS.map((layout) => `- ${JOB[layout]}`),
    '',
    'Rules:',
    '- Everything must be true to the facts above. Never invent a price, percentage, guarantee, statistic, award, certification or review.',
    '- Keep the brief\'s figures and symbols exactly as written: write "35%", not "35 percent", and "$39+", not "39".',
    `- Hard character limits: headline ${HEADLINE}, subline ${SUBLINE}, badge ${BADGE}, each pill ${PILL}. Count the characters and reword until every line fits — never run over, and never leave a phrase dangling.`,
    '- Each line must read as a finished thought, never a sentence cut short, and no line may repeat another ad\'s line.',
    '- No emoji, no hashtags, no exclamation marks, no "click here", no more than one shouted word.',
    list(brand?.words_to_avoid).length ? `- Never use these words: ${list(brand.words_to_avoid).join(', ')}.` : '',
    '- The badge is a two or three word call to action or the price, the same across the set unless the offer ad needs its own.',
    '',
    'Return the four ads in the "ads" array, one per layout, in this order: hook, review, benefits, offer.',
  ]
    .filter((line) => line !== '')
    .join('\n');
}

// One call for the whole set, so the four ads are written against each other
// and never repeat. A model that fails leaves the kit's own copy in place.
export async function writeAdSetCopy({ client, product, brand, hooks = [] }) {
  const fallback = {};
  for (const layout of LAYOUTS) {
    fallback[layout] = adCopy({ layout, product, brand, hooks });
  }

  const written = {};

  try {
    const out = await client.integrations.Core.InvokeLLM({
      prompt: copyPrompt({ product, brand, hooks }),
      response_json_schema: SCHEMA,
    });

    const ads = Array.isArray(out?.ads) ? out.ads : [];
    for (const ad of ads) {
      const layout = String(ad?.layout || '');
      if (!fallback[layout]) continue;

      const pills = Array.isArray(ad.pills)
        ? ad.pills.map((item) => shorten(item, 3, PILL)).filter(Boolean).slice(0, 3)
        : [];

      written[layout] = {
        // Display type never closes with a full stop.
        headline: clamp(ad.headline, HEADLINE).replace(/\.$/, '') || fallback[layout].headline,
        subline: layout === 'benefits' ? '' : clamp(ad.subline, SUBLINE) || fallback[layout].subline,
        badge: clamp(ad.badge, BADGE) || fallback[layout].badge,
        pills: layout === 'benefits' && pills.length === 3 ? pills : fallback[layout].pills,
      };
    }
  } catch (error) {
    // Keep the kit copy: a set with plain copy still beats no set.
  }

  const merged = {};
  for (const layout of LAYOUTS) {
    merged[layout] = { ...fallback[layout], ...(written[layout] || {}) };
  }
  return merged;
}