export const FORMATS = [
  {
    id: 'problem_solution',
    name: 'Problem / solution',
    desc: 'Open on a relatable problem, then show the product as the fix.',
  },
  {
    id: 'unboxing',
    name: 'Unboxing',
    desc: 'First look, first impressions, product in hand.',
  },
  {
    id: 'testimonial_style',
    name: 'Testimonial-style',
    desc: 'A creator gives a scripted opinion straight to camera.',
  },
  {
    id: 'three_reasons',
    name: 'Three reasons',
    desc: 'Three quick reasons in a row, then the call to action.',
  },
  {
    id: 'green_screen',
    name: 'Green screen',
    desc: 'A product shot behind a creator pointing out its details.',
  },
];

export const formatName = (id) => FORMATS.find((f) => f.id === id)?.name || 'Format';

export const PACKS = [
  { id: 'starter', name: 'Starter', credits: 100, price: 29, videos: 10 },
  { id: 'growth', name: 'Growth', credits: 300, price: 79, videos: 30, popular: true },
  { id: 'studio', name: 'Studio', credits: 1000, price: 229, videos: 100 },
];

export const CREDITS_PER_VIDEO = 10;
export const CREDITS_PER_IMAGE = 4;

export const STATUS_LABELS = {
  draft: 'Draft',
  generating: 'Generating',
  complete: 'Ready',
  failed: 'Failed',
};

export const REASON_LABELS = {
  purchase: 'Purchase',
  reserve: 'Reserved',
  charge: 'Charged',
  refund: 'Refunded',
  grant: 'Free credits',
};