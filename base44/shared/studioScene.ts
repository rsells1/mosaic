// Where an ad takes place, and why.
//
// Every frame of an ad is one photograph of one real place: the place its
// concept's story happens in, lit and styled the way the brand's own imagery
// is. A frame that is two scenes stacked (a kitchen on top, a coloured studio
// below), a collage, a "before | after" split, a product pasted onto a
// backdrop it does not sit in, or a backdrop with nothing to do with the hook
// is a broken ad, however good each half looks. Contrast between moments is
// told in time (shots of a video) or with flat brand-colour design panels
// set by the layout — never by a generated picture of two places.
//
// The strategy writes the brand world once per campaign (the brand's settings,
// light, palette use, props and mood, read from its own imagery) and a scene
// per concept (the one place, and why that place serves the hook). Everything
// downstream — frame prompts, the director's brief and every review — repeats
// them.

const clip = (value, chars) => String(value || '').replace(/\s+/g, ' ').trim().slice(0, chars);
// A phrase, without its closing full stop: the sentences around it add their own.
const phrase = (value, chars) => clip(value, chars).replace(/[\s.]+$/, '');

// The concept an ad belongs to.
export function conceptOf(creative, campaign) {
  const concepts = Array.isArray(campaign?.concepts) ? campaign.concepts : [];
  const index = Number(creative?.concept_index);
  return concepts.find((concept) => concept?.index === index) || concepts[index] || null;
}

export const brandWorldOf = (campaign) => phrase(campaign?.strategy?.brand_world, 700);

// The one place the ad happens, as the plan wrote it.
export function sceneOf(creative, campaign) {
  const concept = conceptOf(creative, campaign);
  return {
    scene: phrase(concept?.scene || concept?.visual_world, 400),
    logic: phrase(concept?.scene_logic, 240),
    hook: clip(concept?.hook, 160),
  };
}

// For planners: the rule every concept and ad is written to.
export const SCENE_RULE =
  'ONE PLACE RULE: every frame is a single photograph of ONE real, believable place — one location, one light source and direction, one continuous space from foreground to background — and that place is where this concept\'s story happens, so a viewer understands at a glance why we are there. Never write a split frame, half-and-half, top/bottom or left/right halves, diptych, collage, picture-in-picture, "before | after" side by side, or a product floating on a backdrop. Contrast between moments is told across the shots of a video, or by the layout on a flat solid brand-colour panel — never by a generated picture of two places. Props and surfaces belong to the scene and to the brand world.';

// For image models: the frame is one place, the product sits in it, type sits on it.
export function scenePicture(creative, campaign, { overlay = false } = {}) {
  const { scene } = sceneOf(creative, campaign);
  const world = brandWorldOf(campaign);
  return [
    scene ? `The whole frame is one continuous, real place: ${scene}.` : 'The whole frame is one continuous, real place.',
    world ? `It looks like the brand's own photography: ${world}.` : '',
    'Shot as one photograph in a single exposure: one location, one light direction, consistent perspective and depth from front to back. Never split the image into halves, bands, panels or a collage, and never join two different backgrounds.',
    'The product physically sits in that place — resting on a real surface or held in a hand, at true scale, with a contact shadow and reflections from the scene\'s own light — never floating, pasted on or spotlit against a different backdrop.',
    overlay
      ? 'Set the type over a calm, uncluttered part of the same scene (a wall, sky, tabletop or soft background), not on a separate block of a different picture.'
      : '',
  ]
    .filter(Boolean)
    .join(' ');
}

// For the director and its reviewers: what the background must do.
export function sceneBrief(creative, campaign) {
  const { scene, logic, hook } = sceneOf(creative, campaign);
  const world = brandWorldOf(campaign);
  return [
    scene ? `THE PLACE: ${scene}.` : '',
    logic ? `WHY THERE: ${logic}.` : hook ? `It must serve the hook: "${hook}".` : '',
    world ? `BRAND WORLD: ${world}.` : '',
  ]
    .filter(Boolean)
    .join(' ');
}

// The background checks every reviewer applies.
export const SCENE_CHECK =
  'BACKGROUND: the frame is one coherent, believable place that makes sense for this ad\'s story and hook, and looks like the brand\'s world (setting, light, palette). Reject: a frame split into two scenes or halves (e.g. a room on top and a coloured studio below), a collage or mismatched backgrounds, a random or empty area with no purpose, a setting unrelated to the narrative or off-brand in colour and mood, and a product that floats, is pasted on, has the wrong scale or perspective, or has no contact shadow.';
