import { doc, getDoc, setDoc } from 'firebase/firestore';
import { db } from '../firebase';
import { HostelBlock } from '../types';

export type { HostelBlock };

export interface WardenCredentials {
  email: string;
  name: string;
  designation: string;
  block: string;
  blockId?: string;
  hostelCode?: string;
  phone?: string;
  updatedAt?: string;
}

// Built-in Registered Hostels (used only as offline display metadata fallback before sign-in)
export const DEFAULT_HOSTEL_BLOCKS: Record<string, HostelBlock> = {
  'BLOCK-A': {
    code: 'BLOCK-A',
    blockId: 'BLOCK-A',
    name: 'Boys Hostel - Block A',
    active: true,
    wardenId: 'chief_block_a',
    wardenName: 'Arun Ku. Mohanty',
    wardenEmail: 'warden@hostel.edu',
  },
  'BLOCK-B': {
    code: 'BLOCK-B',
    blockId: 'BLOCK-B',
    name: 'Girls Hostel - Block B',
    active: true,
    wardenId: 'warden-02',
    wardenName: 'Assistant Warden (Block B)',
    wardenEmail: 'warden.b@hostel.edu',
  },
  'BLOCK-C': {
    code: 'BLOCK-C',
    blockId: 'BLOCK-C',
    name: 'Senior Hostel - Block C',
    active: true,
    wardenId: 'warden-03',
    wardenName: 'Hostel Supervisor (Block C)',
    wardenEmail: 'warden.c@hostel.edu',
  },
  'BLOCK-D': {
    code: 'BLOCK-D',
    blockId: 'BLOCK-D',
    name: 'Diploma Hostel - Block D',
    active: true,
    wardenId: 'warden-04',
    wardenName: 'Warden (Block D)',
    wardenEmail: 'warden.d@hostel.edu',
  },
};

/**
 * Normalize a hostel code to clean uppercase alphanumeric with dashes
 */
export function normalizeHostelCode(raw: string): string {
  return raw.trim().toUpperCase().replace(/[^A-Z0-9-]/g, '');
}

/**
 * Save or register a hostel block in Firestore (Chief Warden only for own blockId)
 */
export async function registerHostelBlock(hostel: HostelBlock): Promise<void> {
  try {
    const code = normalizeHostelCode(hostel.code);
    const docRef = doc(db, 'hostels', code);
    await setDoc(
      docRef,
      {
        ...hostel,
        code,
        blockId: hostel.blockId || code,
        active: hostel.active ?? true,
        updatedAt: new Date().toISOString(),
      },
      { merge: true }
    );
  } catch (err) {
    console.warn('Could not register hostel block in Firestore:', err);
  }
}

/**
 * Look up a hostel by its unique Join Code.
 * Returns the hostel including its immutable blockId.
 */
export async function verifyHostelCode(rawCode: string): Promise<HostelBlock | null> {
  if (!rawCode) return null;
  const code = normalizeHostelCode(rawCode);
  if (!code) return null;

  try {
    const docRef = doc(db, 'hostels', code);
    const snap = await getDoc(docRef);
    if (snap.exists()) {
      const data = snap.data();
      if (data.active === false) {
        return null;
      }
      return {
        code: data.code || code,
        blockId: data.blockId || code,
        name: data.name || `Hostel ${code}`,
        active: data.active ?? true,
        wardenId: data.wardenId || 'warden-01',
        wardenName: data.wardenName || 'Hostel Warden',
        wardenEmail: data.wardenEmail || 'warden@hostel.edu',
        createdAt: data.createdAt,
      };
    }
  } catch (err) {
    console.warn('Cloud lookup error for hostel code:', err);
  }

  if (DEFAULT_HOSTEL_BLOCKS[code]) {
    return DEFAULT_HOSTEL_BLOCKS[code];
  }

  return null;
}
