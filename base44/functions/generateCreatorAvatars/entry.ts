import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';
import { generatePortrait } from '../../shared/render.ts';

const BUDGET_MS = 35000;
const MAX_BATCH = 10;

function portraitPrompt(creator) {
  return [
    'Vertical 9:16 selfie-style portrait photograph of an AI content creator, shot on a phone front camera at home.',
    `Subject: ${creator.look || creator.tagline || 'a friendly content creator'}.`,
    creator.tagline ? `They make videos about: ${creator.tagline}.` : '',
    creator.vibe ? `On-camera energy: ${creator.vibe}.` : '',
    'Natural window light, plain home or studio background, realistic skin texture, relaxed friendly expression, looking at the camera, chest-up framing.',
    'Exactly one person in the frame, alone, hands not in shot. No phone, no phone case, no selfie stick, no mirror, no reflection, no second person, no duplicated face.',
    'No text, no logos, no watermarks, nothing with lettering in frame. Photorealistic, candid, not a studio headshot.',
  ]
    .filter(Boolean)
    .join(' ');
}

export default async function (req) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (user?.role !== 'admin') {
      return Response.json({ error: 'Only an admin can generate creator avatars.' }, { status: 403 });
    }

    const data = await req.json().catch(() => ({}));
    const size = Math.min(MAX_BATCH, Math.max(1, Number(data.batch_size) || 6));

    const client = base44.asServiceRole;
    const db = client.entities;

    const all = await db.Creator.filter({ active: true }, { limit: 200 });
    const creators = Array.isArray(all) ? all : all.items || [];
    const pending = creators.filter((creator) => !creator.avatar_image);

    const deadline = Date.now() + BUDGET_MS;
    const generated = [];
    const skipped = [];

    for (const creator of pending.slice(0, size)) {
      const waitMs = deadline - Date.now();
      if (waitMs < 8000) break;

      try {
        const made = await generatePortrait(
          client,
          portraitPrompt(creator),
          `${creator.id}-avatar`,
          Math.min(waitMs, 22000)
        );
        if (made.pending) {
          skipped.push(creator.id);
          continue;
        }
        await db.Creator.update(creator.id, { avatar_image: made.url });
        generated.push({ id: creator.id, name: creator.name, url: made.url });
      } catch (error) {
        skipped.push(creator.id);
      }
    }

    return Response.json({
      generated: generated.length,
      skipped: skipped.length,
      done: creators.length - pending.length + generated.length,
      total: creators.length,
      remaining: pending.length - generated.length,
      creators: generated,
    });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}