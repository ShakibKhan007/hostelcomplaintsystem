import { doc, runTransaction, type Firestore } from 'firebase/firestore';
import type { WardenUser } from '../types';

export const BLOCK_NAME_LIMIT = 128;

export function validateBlockName(value: string): string | null {
  if (!value.trim()) return 'Enter a block name.';
  if (value.trim().length > BLOCK_NAME_LIMIT) return 'Use 128 characters or fewer.';
  if (/[\u0000-\u001f\u007f\u2028\u2029]/u.test(value)) return 'Use a single line of text.';
  return null;
}

// Keep the member-facing name separate from the private block registration.
// Never rewrite resident profiles, membership records or complaint history.
export async function renameBlock(db: Firestore, warden: WardenUser, input: string): Promise<void> {
  if (warden.role !== 'warden' || warden.level !== 'chief' || !warden.blockId) {
    throw new Error('Only the Chief Warden can rename this block.');
  }
  const error = validateBlockName(input);
  if (error) throw new Error(error);

  const name = input.trim();
  const { blockId } = warden;
  const profileRef = doc(db, 'users', warden.id);
  const blockRef = doc(db, 'blocks', blockId);
  const nameRef = doc(db, 'block_names', blockId);
  await runTransaction(db, async transaction => {
    // Read the current code inside the transaction in case another tab rotated it.
    const profile = (await transaction.get(profileRef)).data();
    const code = profile?.hostelCode || warden.hostelCode;
    if (profile?.role !== 'warden' || (profile.blockId && profile.blockId !== blockId) || !code) {
      throw new Error('Check your block assignment and sign in again.');
    }
    const inviteRef = doc(db, 'hostels', code);
    const invite = (await transaction.get(inviteRef)).data();
    if (invite?.blockId !== blockId || invite.active !== true) {
      throw new Error('The active join code does not match this block. Refresh and try again.');
    }
    const block = await transaction.get(blockRef);
    // Older linked wardens may predate the private registry.
    if (block.exists()) transaction.update(blockRef, { name });
    transaction.set(nameRef, { name });
    transaction.update(inviteRef, { name });
    transaction.update(profileRef, { block: name, hostelName: name });
  });
}
