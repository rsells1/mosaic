import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';
import { MODELS } from '../../shared/models.ts';
import { falRun, storeFile } from '../../shared/fal.ts';
import { voiceCost } from '../../shared/render.ts';

// About five seconds of speech in the creator's own voice.
function sampleLine(creator) {
  const niche = Array.isArray(creator.niche_tags) ? creator.niche_tags[0] : '';
  return niche
    ? `Okay so, ${niche}. This is the one thing I would actually tell you about it.`
    : 'Okay so, this is the one thing I would actually tell you about it.';
}

// How steady the voice stays for each Energy setting. Lower is more animated.
const ENERGY_STABILITY = { calm: 0.7, natural: 0.45, hype: 0.25 };
const MAX_LINE_CHARS = 120;

export default async function (req) {
  try {
    const data = await req.json().catch(() => ({}));
    const creatorId = String(data.creator_id || '').trim();
    if (!creatorId) return Response.json({ error: 'creator_id is required.' }, { status: 400 });

    const base44 = createClientFromRequest(req);
    const client = base44.asServiceRole;
    const db = client.entities;

    const creator = await db.Creator
      .get(creatorId)
      .catch((error) => (error.status === 404 ? null : Promise.reject(error)));
    if (!creator) return Response.json({ error: 'Creator not found.' }, { status: 404 });

    // A casting audition: the creator says the user's own line. Each one spends fal
    // money, so it needs a signed-in user and a short line, and is not stored.
    const line = String(data.text || '').trim().slice(0, MAX_LINE_CHARS);
    if (line) {
      const user = await base44.auth.me().catch(() => null);
      if (!user) return Response.json({ error: 'Sign in to hear this creator.' }, { status: 401 });

      const spoken = await falRun(
        MODELS.voice.id,
        {
          text: line,
          voice: creator.voice_id || 'Rachel',
          stability: ENERGY_STABILITY[data.energy] ?? ENERGY_STABILITY.natural,
          similarity_boost: 0.8,
          output_format: 'mp3_44100_128',
        },
        22000
      );
      if (spoken.pending) {
        return Response.json({ error: 'That voice is still rendering. Try again.' }, { status: 409 });
      }
      return Response.json({ url: spoken.url, cost_usd: voiceCost(line.length) });
    }

    // Generated once, then cached on the record.
    if (creator.voice_sample_url) {
      return Response.json({ url: creator.voice_sample_url, cached: true });
    }

    const text = sampleLine(creator);
    const out = await falRun(
      MODELS.voice.id,
      {
        text,
        voice: creator.voice_id || 'Rachel',
        stability: 0.45,
        similarity_boost: 0.8,
        output_format: 'mp3_44100_128',
      },
      22000
    );

    if (out.pending) {
      return Response.json({ error: 'That sample is still rendering. Try again.' }, { status: 409 });
    }

    const url = await storeFile(client, out.url, `${creator.id}-sample`);
    await db.Creator.update(creator.id, { voice_sample_url: url });

    return Response.json({ url, cost_usd: voiceCost(text.length) });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}