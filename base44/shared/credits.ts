export const CREDITS_PER_VIDEO = 10;
export const CREDITS_PER_IMAGE = 4;
export const FREE_CREDITS = 30;

// Accounts with unlimited credits: never blocked by a balance and never
// written to the ledger.
export const UNLIMITED_EMAILS = ['sellsronald@gmail.com'];

export function isUnlimited(user) {
  const email = String(user?.email || '').trim().toLowerCase();
  return email !== '' && UNLIMITED_EMAILS.includes(email);
}

export async function rows(client, name, limit = 400) {
  const res = await client.entities[name].filter({}, { limit });
  return Array.isArray(res) ? res : res?.items || [];
}

export async function getBalance(client) {
  const ledger = await rows(client, 'CreditLedger', 400);
  return ledger.reduce((sum, row) => sum + (Number(row.delta) || 0), 0);
}

export async function ensureGrant(client) {
  const ledger = await rows(client, 'CreditLedger', 5);
  if (ledger.length > 0) return getBalance(client);
  await client.entities.CreditLedger.create({
    delta: FREE_CREDITS,
    reason: 'grant',
    note: '30 free credits to start',
  });
  return FREE_CREDITS;
}