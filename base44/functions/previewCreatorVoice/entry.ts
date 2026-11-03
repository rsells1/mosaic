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