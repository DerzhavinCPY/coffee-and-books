export function createConfirmationAdapter() {
  return {
    async confirm() {
      return { status: 'not_configured' };
    },
  };
}

export async function confirmBooking(bookingId, phone, storage, adapter = createConfirmationAdapter()) {
  let confirmation;
  try { confirmation = await adapter.confirm({ bookingId, phone }); }
  catch { confirmation = { status: 'failed' }; }
  if (!confirmation || !CONFIRMATION_STATES.includes(confirmation.status)) {
    confirmation = { status: 'failed' };
  }
  let recorded = true;
  try {
    await storage.insert('notificationAttempts', {
      bookingId, status: confirmation.status, createdAt: new Date().toISOString(),
    });
  } catch { recorded = false; }
  return { confirmation, recorded };
}
import { CONFIRMATION_STATES } from '../../../platform/contracts/index.mjs';

