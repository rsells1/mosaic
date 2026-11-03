export const NICHES = [
  'beauty',
  'skincare',
  'haircare',
  'fitness',
  'supplements',
  'wellness',
  'tech',
  'gaming',
  'home',
  'diy',
  'parenting',
  'pets',
  'food',
  'fashion',
  'outdoors',
  'travel',
  'finance',
  'gardening',
  'lifestyle',
];

export const FORMAT_NAMES = {
  problem_solution: 'Problem / solution',
  unboxing: 'Unboxing',
  testimonial_style: 'Testimonial',
  three_reasons: 'Three reasons',
  green_screen: 'Green screen',
};

export const FILTER_GROUPS = [
  {
    key: 'niche',
    label: 'Niche',
    options: NICHES.map((value) => ({ value, label: value })),
  },
  {
    key: 'gender',
    label: 'Gender',
    options: [
      { value: 'woman', label: 'woman' },
      { value: 'man', label: 'man' },
      { value: 'nonbinary', label: 'nonbinary' },
    ],
  },
  {
    key: 'age',
    label: 'Age',
    options: ['20s', '30s', '40s', '50s', '60s'].map((value) => ({ value, label: value })),
  },
  {
    key: 'vibe',
    label: 'Vibe',
    options: ['calm', 'energetic', 'funny', 'expert', 'bestie'].map((value) => ({
      value,
      label: value,
    })),
  },
  {
    key: 'format',
    label: 'Format',
    options: Object.entries(FORMAT_NAMES).map(([value, label]) => ({ value, label })),
  },
];

export function matchesFilters(creator, filters, query) {
  const text = String(query || '').trim().toLowerCase();
  if (text) {
    const haystack = [
      creator.name,
      creator.tagline,
      ...(creator.niche_tags || []),
      creator.vibe,
      creator.age_range,
    ]
      .join(' ')
      .toLowerCase();
    if (!haystack.includes(text)) return false;
  }

  const picks = (key) => filters[key] || [];
  if (picks('niche').length && !picks('niche').some((tag) => (creator.niche_tags || []).includes(tag))) {
    return false;
  }
  if (picks('gender').length && !picks('gender').includes(creator.gender)) return false;
  if (picks('age').length && !picks('age').includes(creator.age_range)) return false;
  if (picks('vibe').length && !picks('vibe').includes(creator.vibe)) return false;
  if (
    picks('format').length &&
    !picks('format').some((format) => (creator.recommended_formats || []).includes(format))
  ) {
    return false;
  }

  return true;
}