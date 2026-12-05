import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';
import { DIRECTOR_USD, catalog } from '../../shared/studioModels.ts';
import { agentReady } from '../../shared/studioAgent.ts';
import { DIRECTOR_MODEL, MAX_ADS, PLATFORM_ASPECTS } from '../../shared/studioDirector.ts';

// The model bench as the studio shows it: labels, strengths and prices, never
// the request builders.
export default async function (req) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch(() => null);
    if (!user) return Response.json({ error: 'Sign in to open the studio.' }, { status: 401 });
    return Response.json({
      ...catalog(),
      director: DIRECTOR_MODEL,
      // Whether the Opus director builds each ad as an agent, and what its time costs.
      agent: { on: agentReady(), usd: DIRECTOR_USD },
      max_ads: MAX_ADS,
      platform_aspects: PLATFORM_ASPECTS,
    });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}
