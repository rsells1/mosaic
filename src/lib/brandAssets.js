// Turns a Brand record into the flat list of assets the brand kit wheel shows.
// Each asset carries `ref` ({ field, index }) so the page can edit the record behind it.

const PAPER = '#F5F4F0';
const INK = '#121218';

const NOTES = {
  product: 'Mosaic uses these photos for close-ups, demos and the end card.',
  logo: 'Mosaic adds this to end cards and watermarks automatically.',
  icon: 'Used for small placements like profile pictures and stickers.',
  color: 'Captions, backgrounds and end cards pick from these colors.',
  font: 'Used for on-screen captions and end-card text.',
  image: 'Mosaic can cut this in as a background or a b-roll still.',
  clip: 'Mosaic cuts this footage in as b-roll between creator takes.',
};

const ICON_KINDS = { app: 'App icon', favicon: 'Favicon', mask: 'Mask icon', ui: 'Site icon' };

export const hostOf = (url) => {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch (error) {
    return '';
  }
};

function luminance(hex) {
  const value = String(hex || '').replace('#', '');
  if (value.length !== 6) return 1;
  const [r, g, b] = [0, 2, 4].map((at) => parseInt(value.slice(at, at + 2), 16) / 255);
  return 0.299 * r + 0.587 * g + 0.114 * b;
}

export const inkOn = (hex) => (luminance(hex) > 0.55 ? INK : PAPER);

const rgbText = (hex) =>
  [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16)).join(' · ');

const titleCase = (value) => {
  const text = String(value || '');
  return text ? text[0].toUpperCase() + text.slice(1) : '';
};

const rows = (...pairs) => pairs.filter(([, v]) => v).map(([k, v]) => ({ k, v: String(v) }));

const formatLabel = (format) => (format ? String(format).toUpperCase() : '');

// Every photo a brand kit product carries: its photo list plus the single
// `image` older kits stored, each once and in order.
export const productPhotos = (product) =>
  [...new Set([...(Array.isArray(product?.images) ? product.images : []), product?.image].filter(Boolean))];

// The Product record a brand kit product becomes when it is picked for an ad.
export function kitProductRecord(brand, item) {
  return {
    title: item.name || 'Product',
    source_url: item.url || brand.website_url || '',
    images: productPhotos(item),
    description: item.description || brand.tagline || item.name || '',
    brief: {
      benefits: brand.key_claims || [],
      audience: brand.audience || '',
      objections: [],
      tone: brand.tone || '',
      price: item.price || '',
    },
    brief_status: 'ready',
    brand_id: brand.id,
  };
}

export function brandAssets(brand) {
  if (!brand) return [];
  const site = hostOf(brand.website_url) || 'your site';
  const from = (item) => (item.source === 'upload' ? 'Uploads' : site);
  const primary = brand.palette?.[0]?.hex;

  const products = (brand.products || []).map((product, index) => {
    const catalog = product.source === 'catalog' && brand.platform ? titleCase(brand.platform) : '';
    const source = product.source === 'upload' ? 'Uploads' : catalog || site;
    const photos = productPhotos(product).length;
    return {
      id: `product-${index}-${product.name}`,
      ref: { field: 'products', index },
      type: 'product',
      typeLabel: 'Product',
      name: product.name || 'Product',
      imageUrl: productPhotos(product)[0] || '',
      downloadUrl: productPhotos(product)[0] || '',
      linkUrl: product.url || '',
      bg: PAPER,
      ink: INK,
      sub: `Product · from ${source}`,
      meta: rows(['Price', product.price], ['Photos', photos], ['Source', source]),
      tags: product.tags || [],
      description: product.description || '',
      note: NOTES.product,
    };
  });

  // Kits scanned before logos became a list only hold logo_url.
  const logoList = brand.logos?.length
    ? brand.logos
    : brand.logo_url
      ? [{ url: brand.logo_url, name: 'Logo', kind: 'primary', source: 'site' }]
      : [];
  const logos = logoList.map((logo, index) => ({
    id: `logo-${index}-${logo.url}`,
    ref: { field: 'logos', index },
    type: 'logo',
    typeLabel: 'Logo',
    name: logo.name || 'Logo',
    imageUrl: logo.url,
    downloadUrl: logo.url,
    bg: logo.on_dark ? INK : PAPER,
    ink: logo.on_dark ? PAPER : INK,
    sub: `Logo · from ${from(logo)}`,
    meta: rows(
      ['Format', formatLabel(logo.format)],
      ['Use on', logo.on_dark ? 'Dark grounds' : 'Light grounds'],
      ['Source', from(logo)]
    ),
    tags: [],
    note: NOTES.logo,
  }));

  const icons = (brand.icons || []).map((icon, index) => ({
    id: `icon-${index}-${icon.url.slice(0, 80)}`,
    ref: { field: 'icons', index },
    type: 'icon',
    typeLabel: 'Icon',
    name: icon.name || ICON_KINDS[icon.kind] || 'Icon',
    imageUrl: icon.url,
    downloadUrl: icon.url,
    bg: PAPER,
    ink: INK,
    sub: `Icon · from ${from(icon)}`,
    meta: rows(
      ['Type', ICON_KINDS[icon.kind]],
      ['Format', formatLabel(icon.format)],
      ['Size', icon.size],
      ['Source', from(icon)]
    ),
    tags: [],
    note: NOTES.icon,
  }));

  const colors = (brand.palette || []).map((color, index) => ({
    id: `color-${index}-${color.hex}`,
    ref: { field: 'palette', index },
    type: 'color',
    typeLabel: 'Color',
    name: color.name || color.hex,
    hex: color.hex,
    bg: color.hex,
    ink: inkOn(color.hex),
    sub: `Color · from ${from(color)}`,
    meta: rows(
      ['Hex', color.hex],
      ['RGB', rgbText(color.hex)],
      ['Role', titleCase(color.role)],
      ['Source', from(color)]
    ),
    tags: color.role ? [titleCase(color.role)] : [],
    note: NOTES.color,
  }));

  const details = brand.font_details?.length
    ? brand.font_details
    : (brand.fonts || []).map((family) => ({ family }));
  const fonts = details.map((font, index) => {
    const bg = index % 2 === 0 ? PAPER : primary || INK;
    return {
      id: `font-${index}-${font.family}`,
      ref: { field: 'font_details', index },
      type: 'font',
      typeLabel: 'Font',
      name: font.family,
      family: `'${font.family}', 'Inter Tight', sans-serif`,
      bg,
      ink: inkOn(bg),
      downloadUrl: font.file_url || '',
      sub: `Font · from ${from(font)}`,
      meta: rows(
        ['Role', font.role],
        ['Weights', font.weights?.join(' · ')],
        ['Hosted by', titleCase(font.provider)],
        ['Source', from(font)]
      ),
      tags: font.role ? [font.role] : [],
      note: NOTES.font,
    };
  });

  const images = (brand.images || []).map((image, index) => ({
    id: `image-${index}-${image.url}`,
    ref: { field: 'images', index },
    type: 'image',
    typeLabel: 'Image',
    name: image.name || 'Brand image',
    imageUrl: image.url,
    downloadUrl: image.url,
    bg: PAPER,
    ink: INK,
    sub: `Image · from ${from(image)}`,
    meta: rows(['Type', titleCase(image.kind)], ['Source', from(image)]),
    tags: [],
    note: NOTES.image,
  }));

  const clips = (brand.videos || []).map((video, index) => ({
    id: `clip-${index}-${video.url}`,
    ref: { field: 'videos', index },
    type: 'clip',
    typeLabel: 'Footage',
    name: video.name || 'Footage',
    videoUrl: video.url,
    poster: video.poster || '',
    downloadUrl: video.url,
    bg: INK,
    ink: PAPER,
    sub: `Footage · from ${from(video)}`,
    meta: rows(['Source', from(video)]),
    tags: ['B-roll'],
    note: NOTES.clip,
  }));

  // Dealt out one type at a time so "All" looks varied around the wheel.
  const groups = [products, logos, colors, fonts, images, icons, clips];
  const longest = Math.max(0, ...groups.map((group) => group.length));
  const assets = [];
  for (let at = 0; at < longest; at += 1) {
    groups.forEach((group) => {
      if (group[at]) assets.push(group[at]);
    });
  }
  return assets;
}

export function brandSources(brand, assets) {
  const count = (types, test = () => true) =>
    assets.filter((asset) => types.includes(asset.type) && test(asset)).length;
  const fromSite = (asset) => !asset.sub.endsWith('Uploads');
  const fromUpload = (asset) => asset.sub.endsWith('Uploads');
  const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

  const sources = [];
  const siteCount = count(['logo', 'icon', 'color', 'font', 'image', 'clip'], fromSite);
  if (brand?.website_url && siteCount > 0) {
    sources.push({
      id: 'site',
      name: hostOf(brand.website_url),
      desc: 'Logos, icons, colors and fonts from your site',
      count: plural(siteCount, 'asset'),
      syncs: true,
    });
  }
  const productCount = count(['product'], fromSite);
  if (productCount > 0) {
    sources.push({
      id: 'catalog',
      name: brand.platform ? `${titleCase(brand.platform)} catalog` : 'Product pages',
      desc: 'Product photos and prices',
      count: plural(productCount, 'product'),
      syncs: true,
    });
  }
  const uploadCount = assets.filter(fromUpload).length;
  if (uploadCount > 0) {
    sources.push({
      id: 'uploads',
      name: 'Uploads',
      desc: 'Files you added yourself',
      count: plural(uploadCount, 'file'),
      syncs: false,
    });
  }
  return sources;
}
