// Direction and length for a video project. Shared by the script writer and the
// render starter so both read the same values from the same places.

const ENERGIES = ['calm', 'hype'];
const SETTINGS = ['bathroom', 'kitchen', 'street'];

export const MIN_AD_SECONDS = 10;
export const MAX_AD_SECONDS = 60;

export function readCasting(raw) {
  const energy = ENERGIES.includes(raw?.energy) ? raw.energy : '';
  const setting = SETTINGS.includes(raw?.setting) ? raw.setting : '';
  const line = String(raw?.line || '').replace(/\s+/g, ' ').trim().slice(0, 120);
  const direction = String(raw?.direction || '').replace(/\s+/g, ' ').trim().slice(0, 320);
  return { line, energy, setting, direction };
}

// Ads run 10 to 60 seconds, in five second steps.
export function readSeconds(raw) {
  const value = Math.round(Number(raw) || MIN_AD_SECONDS);
  const clamped = Math.min(MAX_AD_SECONDS, Math.max(MIN_AD_SECONDS, value));
  return Math.round(clamped / 5) * 5;
}