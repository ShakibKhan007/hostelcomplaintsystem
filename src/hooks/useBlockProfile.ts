import { useEffect, useMemo, useState } from 'react';
import { doc, onSnapshot } from 'firebase/firestore';
import { db } from '../firebase';
import type { AuthUser } from '../types';
import { verifyHostelCode } from '../services/wardenAuthService';

// Profile names are snapshots. Follow the stable block ID even after code rotation.
export function useBlockProfile(user: AuthUser | null): AuthUser | null {
  const member = user?.role === 'warden' || user?.approvalStatus === 'approved' || user?.approvalStatus === 'pending';
  const uid = member ? user?.id : undefined;
  const blockId = user?.blockId;
  const legacyCode = !blockId ? user?.hostelCode : undefined;
  const [label, setLabel] = useState<{ uid: string; blockId?: string; legacyCode?: string; name: string } | null>(null);

  useEffect(() => {
    setLabel(null);
    if (!uid) return;
    let stopped = false;
    let unsubscribe: (() => void) | undefined;
    const listen = (id: string) => {
      if (stopped || !id || id.includes('/')) return;
      unsubscribe = onSnapshot(doc(db, 'block_names', id), snapshot => {
        const name = snapshot.data()?.name;
        if (!stopped) setLabel(typeof name === 'string' && name ? { uid, blockId, legacyCode, name } : null);
      }, () => {
        if (!stopped) setLabel(null);
      });
    };
    if (blockId) listen(blockId);
    else if (legacyCode) void verifyHostelCode(legacyCode).then(hostel => listen(hostel?.blockId || legacyCode));
    return () => {
      stopped = true;
      unsubscribe?.();
    };
  }, [uid, blockId, legacyCode]);

  return useMemo(() => {
    if (!user || !label || label.uid !== uid || label.blockId !== blockId || label.legacyCode !== legacyCode) return user;
    return { ...user, block: label.name, hostelName: label.name };
  }, [user, label, uid, blockId, legacyCode]);
}
