export const CREDITS_PER_VIDEO = 10;
export const CREDITS_PER_IMAGE = 4;
export const FREE_CREDITS = 30;

// Accounts with unlimited credits: never blocked by a balance and never
// written to the ledger.
export const UNLIMITED_EMAILS = ['sellsronald@gmail.com'];

// Credits are switched off for now: every signed-in user builds without a
// balance. Set this back to false to turn credits on again.
export const CREDITS_DISABLED = true;

export function isUnlimited(user) {
  if (CREDITS_DISABLED) return true;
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

// Gives a reserved video back to the account. Only refunds what was actually
// set aside (unlimited accounts reserve nothing) and never twice for one job.
export async function refundReserve(db, jobId, note = 'Refund for a failed render') {
  const reserved = await db.CreditLedger.filter({ job_id: jobId, reason: 'reserve' }, { limit: 1 });
  const reserveRows = Array.isArray(reserved) ? reserved : reserved?.items || [];
  if (reserveRows.length === 0) return false;

  const refunded = await db.CreditLedger.filter({ job_id: jobId, reason: 'refund' }, { limit: 1 });
  const refundRows = Array.isArray(refunded) ? refunded : refunded?.items || [];
  if (refundRows.length > 0) return false;

  await db.CreditLedger.create({
    delta: CREDITS_PER_VIDEO,
    reason: 'refund',
    job_id: jobId,
    note,
  });
  return true;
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