// What makes a brand kit usable for ad creative. Every ad is built from one, so
// a kit has to carry the three things a social ad is judged on-brand by: the
// real logo, the colours, and the typefaces.

export const kitLogos = (brand) => {
  const logos = (Array.isArray(brand?.logos) ? brand.logos : []).filter((logo) => logo?.url);
  if (!logos.length && brand?.logo_url) logos.push({ url: brand.logo_url, kind: 'logo' });
  return logos;
};

export const kitColours = (brand) =>
  (Array.isArray(brand?.palette) ? brand.palette : []).filter((colour) => /^#?[0-9a-f]{3,8}$/i.test(String(colour?.hex || '').trim()));

export const kitFonts = (brand) => {
  const details = (Array.isArray(brand?.font_details) ? brand.font_details : []).filter((font) => font?.family);
  if (details.length) return details;
  return (Array.isArray(brand?.fonts) ? brand.fonts : []).filter(Boolean).map((family) => ({ family: String(family) }));
};

// The parts a kit still needs, in words the client can act on. Empty when ready.
export function kitGaps(brand) {
  if (!brand) return ['a brand kit'];
  const gaps = [];
  if (!kitLogos(brand).length) gaps.push('a logo');
  if (!kitColours(brand).length) gaps.push('brand colours');
  if (!kitFonts(brand).length) gaps.push('brand fonts');
  return gaps;
}
