import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';
import { ANGLE_KINDS, renderAngle } from '../../shared/imagery.ts';

const BUDGET_MS = 60000;
const MAX_BATCH = 3;

export default async function (req) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch(() => null);
    if (user?.role !== 'admin') {
      return Response.json({ error: 'Only an admin can build creator angles.' }, { status: 403 });
    }

    const data = await req.json().catch(() => ({}));
    const size = Math.min(MAX_BATCH, Math.max(1, Number(data.batch_size) || 2));

    const client = base44.asServiceRole;
    const db = client.entities;

    const all = await db.Creator.filter({ active: true }, { limit: 200 });
    const creators = Array.isArray(all) ? all : all.items || [];
    const countAngles = (creator) =>
      Array.isArray(creator.angle_images) ? creator.angle_images.filter(Boolean).length : 0;

    const missing = creators.filter(
      (creator) => Boolean(creator.avatar_image) && countAngles(creator) < ANGLE_KINDS.length
    );

    // An explicit creator skips the queue so several passes can run side by side.
    const only = String(data.creator_id || '');
    const targets = only ? missing.filter((creator) => creator.id === only) : missing.slice(0, size);

    const deadline = Date.now() + BUDGET_MS;
    let built = 0;

    for (const creator of targets) {
      const waitMs = Math.min(45000, deadline - Date.now());
      if (waitMs < 15000) break;

      try {
        const shots = await Promise.all(
          ANGLE_KINDS.map((kind) => renderAngle({ client, creator, kind, waitMs }))
        );
        // Anything still queued is left for the next pass rather than half-saved.
        if (shots.some((shot) => shot.pending)) continue;

        await db.Creator.update(creator.id, {
          angle_images: shots.map((shot) => shot.url).filter(Boolean),
        });
        built += 1;
      } catch (error) {
        // One bad angle is not worth stopping the whole batch.
      }
    }

    const withAngles = creators.filter((creator) => countAngles(creator) >= ANGLE_KINDS.length).length;

    return Response.json({
      built,
      withAngles: withAngles + built,
      total: creators.length,
      remaining: Math.max(0, missing.length - built),
    });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}