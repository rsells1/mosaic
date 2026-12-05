import { useEffect, useRef } from 'react';
import { invoke } from '@/lib/api';
import { ACTIVE, BATCH } from '@/lib/studio';

const PARALLEL_WRITERS = 3;
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// Keeps a campaign moving while the page is open: runs a few director batches
// side by side until every slot is written, and drives renders on a loop until
// nothing is left in flight.
export function useCampaignDriver({ campaign, creatives, refresh, onError }) {
  const writing = useRef(new Set());
  const failures = useRef(new Map());
  const ticking = useRef(false);
  const alive = useRef(true);
  const latest = useRef({ creatives, refresh, onError });
  latest.current = { creatives, refresh, onError };

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  // --- Writing ------------------------------------------------------------
  useEffect(() => {
    if (!campaign?.id || campaign.status !== 'planning') return;
    const slots = Array.isArray(campaign.slots) ? campaign.slots : [];
    const have = new Set(creatives.filter((row) => Number(row.slot) >= 0).map((row) => Number(row.slot)));

    const starts = [];
    for (let start = 0; start < slots.length; start += BATCH) {
      const range = slots.slice(start, start + BATCH);
      const missing = range.some((slot) => !have.has(Number(slot.slot)));
      if (!missing || writing.current.has(start)) continue;
      if ((failures.current.get(start) || 0) >= 3) continue;
      starts.push(start);
    }
    // Everything is written but the campaign has not been closed yet.
    if (slots.length && starts.length === 0 && writing.current.size === 0 && have.size >= slots.length) {
      starts.push(0);
    }

    const room = PARALLEL_WRITERS - writing.current.size;
    starts.slice(0, Math.max(0, room)).forEach((start) => {
      writing.current.add(start);
      invoke('expandAdCampaign', { campaign_id: campaign.id, start, size: BATCH })
        .then((out) => {
          if (out?.error) throw new Error(out.error);
        })
        .catch((error) => {
          failures.current.set(start, (failures.current.get(start) || 0) + 1);
          if ((failures.current.get(start) || 0) >= 3) latest.current.onError?.(error);
        })
        .finally(() => {
          writing.current.delete(start);
          if (alive.current) latest.current.refresh();
        });
    });
  }, [campaign?.id, campaign?.status, campaign?.slots, creatives]);

  // --- Rendering ----------------------------------------------------------
  const anyActive = creatives.some((row) => ACTIVE.includes(row.status));

  useEffect(() => {
    if (!campaign?.id || !anyActive || ticking.current) return;
    ticking.current = true;

    (async () => {
      while (alive.current) {
        let busy = false;
        try {
          const out = await invoke('tickAdCampaign', { campaign_id: campaign.id });
          busy = Boolean(out?.busy);
        } catch (error) {
          busy = true;
        }
        const fresh = await latest.current.refresh();
        const rows = Array.isArray(fresh) ? fresh : latest.current.creatives;
        if (!rows.some((row) => ACTIVE.includes(row.status))) break;
        await sleep(busy ? 6000 : 2500);
      }
      ticking.current = false;
    })();
  }, [campaign?.id, anyActive]);
}
