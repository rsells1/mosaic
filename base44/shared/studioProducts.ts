// The products a campaign sells, and the one product each ad sells.
//
// A campaign can sell one product or a small set. Every ad is assigned exactly
// one of them by the server when it is written (never by a model), and from
// then on everything that ad touches — the prompts, the reference photos, the
// director's brief and every review — is about that product alone. Nothing
// may show another product: not another one from the set, not another from the
// brand's catalogue (brand imagery is a style reference only), not a variant,
// and not one a model made up.

export const MAX_PRODUCTS = 8;

const listOf = (res) => (Array.isArray(res) ? res : res?.items || []);
const clip = (value, chars) => String(value || '').replace(/\s+/g, ' ').trim().slice(0, chars);
const http = (value) => /^https?:\/\//.test(String(value || ''));

// The ids a campaign sells, in the order the user picked them.
export function campaignProductIds(campaign) {
  const ids = [...(Array.isArray(campaign?.product_ids) ? campaign.product_ids : []), campaign?.product_id]
    .map((id) => String(id || '').trim())
    .filter(Boolean);
  return [...new Set(ids)].slice(0, MAX_PRODUCTS);
}

// The product records, in the same order as the ids; missing ones are dropped.
export async function loadProducts(db, ids) {
  const wanted = [...new Set((ids || []).map(String).filter(Boolean))].slice(0, MAX_PRODUCTS);
  if (!wanted.length) return [];
  let rows = [];
  try {
    rows = listOf(await db.Product.filter({ id: { $in: wanted } }, { limit: wanted.length }));
  } catch {
    rows = [];
  }
  if (rows.length < wanted.length) {
    const have = new Set(rows.map((row) => row.id));
    const missing = await Promise.all(
      wanted.filter((id) => !have.has(id)).map((id) => db.Product.get(id).catch(() => null))
    );
    rows = [...rows, ...missing.filter(Boolean)];
  }
  const byId = new Map(rows.map((row) => [row.id, row]));
  return wanted.map((id) => byId.get(id)).filter(Boolean);
}

export const productPhotos = (product) =>
  [...new Set((Array.isArray(product?.images) ? product.images : []).filter(http))];

export const productName = (product) => clip(product?.title, 120) || 'the product';

// The product one ad sells: the one assigned to it, or the campaign's only one.
// An ad assigned a product that is not in the set gets none rather than another.
export function productFor(creative, ctx) {
  const products = Array.isArray(ctx?.products) ? ctx.products : ctx?.product ? [ctx.product] : [];
  const id = String(creative?.product_id || '');
  if (id) return products.find((product) => product.id === id) || null;
  return products.length === 1 ? products[0] : ctx?.product || null;
}

// The tick's shared context, seen from one ad: `product` is that ad's product
// and `others` the rest of the set. Everything else — counters, notes, slots —
// is the shared object itself, so writes still land on it.
export function withProduct(ctx, creative) {
  const product = productFor(creative, ctx);
  const others = (Array.isArray(ctx?.products) ? ctx.products : []).filter((item) => item.id !== product?.id);
  return new Proxy(ctx, {
    get(target, key, receiver) {
      if (key === 'product') return product;
      if (key === 'otherProducts') return others;
      return Reflect.get(target, key, receiver);
    },
  });
}

// --- The words that hold a model to the product -------------------------------

// For image and video models: say what the one product is and that nothing
// else is in the picture. Other products are never named here — naming a thing
// to an image model tends to draw it.
export function pictureLock(product) {
  const name = productName(product);
  return `${name} is the only product in the picture: no other product, package, bottle, box, flavour, colourway, size or variant of it, and no other brand's goods — props and set dressing stay unbranded and generic. Do not add extra copies of it unless the direction asks for them.`;
}

// For the director and its reviewers: the product, and the ones it must not be.
export function reviewLock(product, others = []) {
  const name = productName(product);
  const rest = (others || []).map(productName).filter((other) => other !== name);
  return [
    `This ad sells exactly one product: ${name}. It must be the only product that appears anywhere in the ad.`,
    rest.length
      ? `The campaign also sells ${rest.join(', ')}, but not in this ad: none of them may appear, be named or be hinted at here.`
      : '',
    'Any other product, an invented variant (another colour, flavour, size or pack), a product from the brand\'s other lines or from another brand is a defect, however good the frame is. So is the right product drawn wrong.',
  ]
    .filter(Boolean)
    .join(' ');
}

// One line per product for the planner: id, name and what it is.
export function productSheet(products) {
  return (products || [])
    .map((product) => {
      const brief = product.brief || {};
      return [
        `- ${product.id} = ${productName(product)}`,
        product.description ? ` — ${clip(product.description, 220)}` : '',
        brief.price ? ` · price ${clip(brief.price, 40)}` : '',
        Array.isArray(brief.benefits) && brief.benefits.length ? ` · benefits: ${brief.benefits.slice(0, 4).map((b) => clip(b, 80)).join(' | ')}` : '',
        productPhotos(product).length ? ' · has real photos' : ' · no photo',
      ].join('');
    })
    .join('\n');
}
