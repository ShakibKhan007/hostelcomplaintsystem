import {
  collection,
  doc,
  getDoc,
  setDoc,
  updateDoc,
  deleteDoc,
  onSnapshot,
  query,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db } from '../firebase';
import { JoinRequest, StaffMember, StudentUser, WardenUser } from '../types';
import { normalizeHostelCode, verifyHostelCode } from './wardenAuthService';
import { getEmailRoleLock, ensureEmailRoleLock } from './complaintsService';

/**
 * Generate a cryptographically secure random alphanumeric code for hostel joining (CSPRNG)
 */
export function generateRandomJoinCode(prefix = 'BLK'): string {
  const cleanPrefix = prefix.replace(/[^A-Za-z0-9]/g, '').toUpperCase().slice(0, 5) || 'BLK';
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let randomChars = '';

  if (typeof window !== 'undefined' && window.crypto && window.crypto.getRandomValues) {
    const array = new Uint8Array(4);
    window.crypto.getRandomValues(array);
    for (let i = 0; i < 4; i++) {
      randomChars += chars[array[i] % chars.length];
    }
    const numArr = new Uint16Array(1);
    window.crypto.getRandomValues(numArr);
    const randomDigits = 100 + (numArr[0] % 900);
    return `${cleanPrefix}-${randomChars}${randomDigits}`;
  }

  for (let i = 0; i < 4; i++) {
    randomChars += chars[Math.floor(Math.random() * chars.length)];
  }
  const randomDigits = Math.floor(100 + Math.random() * 900);
  return `${cleanPrefix}-${randomChars}${randomDigits}`;
}

/**
 * Rotate or change the student join code for a hostel block (Chief Warden only).
 * Preserves the stable warden.blockId across rotations.
 */
export async function rotateHostelJoinCode(
  warden: WardenUser,
  newRawCode: string
): Promise<{ success: boolean; code?: string; error?: string }> {
  try {
    if (warden.level !== 'chief') {
      return { success: false, error: 'Only the Chief Warden can rotate the hostel join code.' };
    }

    const newCode = normalizeHostelCode(newRawCode);
    if (!newCode || newCode.length < 3) {
      return { success: false, error: 'Join code must be at least 3 alphanumeric characters.' };
    }

    const oldCode = warden.hostelCode ? normalizeHostelCode(warden.hostelCode) : null;
    if (oldCode && oldCode === newCode) {
      return {
        success: false,
        error: 'The new code is identical to your current code. Please provide a new one.',
      };
    }

    const targetRef = doc(db, 'hostels', newCode);
    const targetSnap = await getDoc(targetRef);
    if (targetSnap.exists()) {
      const data = targetSnap.data();
      if (data.blockId && data.blockId !== warden.blockId && data.active !== false) {
        return {
          success: false,
          error: `Code ${newCode} is already registered to another hostel. Please choose another.`,
        };
      }
    }

    const hostelName = warden.hostelName || warden.block || `Hostel ${newCode}`;

    // 1. Register new active join code pointing to the SAME immutable blockId
    await setDoc(targetRef, {
      code: newCode,
      blockId: warden.blockId,
      name: hostelName,
      wardenId: warden.id,
      wardenName: warden.name,
      wardenEmail: warden.email || '',
      active: true,
      updatedAt: new Date().toISOString(),
      createdAt: new Date().toISOString(),
    });

    // 2. Deactivate the old join code without changing its blockId
    if (oldCode) {
      try {
        const oldRef = doc(db, 'hostels', oldCode);
        await updateDoc(oldRef, {
          active: false,
          rotatedTo: newCode,
          invalidatedAt: new Date().toISOString(),
        });
      } catch (err) {
        console.warn('Could not invalidate old hostel doc:', err);
      }
    }

    // 3. Update the chief warden's display hostelCode in /users (never modifying blockId)
    try {
      const wardenRef = doc(db, 'users', warden.id);
      await updateDoc(wardenRef, {
        hostelCode: newCode,
        hostelName,
        updatedAt: new Date().toISOString(),
      });
    } catch (err) {
      console.warn('Could not update warden user doc:', err);
    }

    return { success: true, code: newCode };
  } catch (err: any) {
    console.warn('Error rotating hostel code:', err);
    return { success: false, error: err?.message || 'Failed to rotate hostel code.' };
  }
}

/**
 * Submit or re-submit a student join request for a hostel block.
 * Enforces document id == studentId + "_" + hostelCode and authoritative blockId from /hostels/{hostelCode}.
 */
export async function submitStudentJoinRequest(
  student: StudentUser,
  hostelCode: string,
  hostelName?: string
): Promise<{ success: boolean; blockId?: string; error?: string }> {
  try {
    const cleanCode = normalizeHostelCode(hostelCode);
    const hostel = await verifyHostelCode(cleanCode);
    if (!hostel || !hostel.blockId) {
      return { success: false, error: 'Invalid or expired hostel join code.' };
    }

    if (student.approvalStatus === 'blocked') {
      return { success: false, error: 'Blocked accounts cannot submit join requests.' };
    }

    if (student.approvalStatus === 'approved' || student.approvalStatus === 'pending') {
      return {
        success: false,
        error: 'You already have a pending or approved block membership.',
      };
    }

    const requestId = `${student.id}_${cleanCode}`;
    const requestRef = doc(db, 'join_requests', requestId);
    const resolvedHostelName = hostelName || hostel.name || student.hostelName || `Hostel ${cleanCode}`;

    const requestData: JoinRequest = {
      id: requestId,
      studentId: student.id,
      studentName: student.name,
      studentEmail: student.email || '',
      studentPhone: student.phone || '',
      room: student.room || 'Unassigned',
      rollNo: student.rollNo || '',
      course: student.course || '',
      blockId: hostel.blockId,
      hostelCode: cleanCode,
      hostelName: resolvedHostelName,
      block: student.block || resolvedHostelName,
      status: 'pending',
      createdAt: new Date().toISOString(),
    };

    await setDoc(requestRef, requestData);

    const studentRef = doc(db, 'users', student.id);
    await updateDoc(studentRef, {
      blockId: hostel.blockId,
      hostelCode: cleanCode,
      hostelName: resolvedHostelName,
      approvalStatus: 'pending',
      joinRequestedAt: new Date().toISOString(),
      rejectedReason: '',
    });

    return { success: true, blockId: hostel.blockId };
  } catch (err: any) {
    console.warn('Error submitting student join request:', err);
    return { success: false, error: err?.message || 'Failed to submit join request.' };
  }
}

/**
 * Real-time listener for join requests belonging strictly to a blockId (Chief & active Staff of own block).
 */
export function subscribeJoinRequests(
  blockId: string,
  onUpdate: (requests: JoinRequest[]) => void
): () => void {
  if (!blockId) {
    onUpdate([]);
    return () => {};
  }

  const q = query(collection(db, 'join_requests'), where('blockId', '==', blockId));

  return onSnapshot(
    q,
    (snap) => {
      const items: JoinRequest[] = [];
      snap.forEach((docSnap) => {
        const data = docSnap.data();
        items.push({
          id: docSnap.id,
          studentId: data.studentId || '',
          studentName: data.studentName || 'Student',
          studentEmail: data.studentEmail || '',
          studentPhone: data.studentPhone || '',
          room: data.room || 'Unassigned',
          rollNo: data.rollNo || '',
          course: data.course || '',
          blockId: data.blockId || blockId,
          hostelCode: data.hostelCode || '',
          hostelName: data.hostelName || '',
          block: data.block || '',
          status: data.status || 'pending',
          rejectionReason: data.rejectionReason,
          blockedReason: data.blockedReason,
          blockedAt: data.blockedAt,
          blockedBy: data.blockedBy,
          createdAt: data.createdAt || new Date().toISOString(),
          reviewedAt: data.reviewedAt,
          reviewedBy: data.reviewedBy,
        });
      });
      items.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
      onUpdate(items);
    },
    (err) => {
      console.warn('Error subscribing to join requests:', err);
      onUpdate([]);
    }
  );
}

/**
 * Accept a student join request (Chief Warden only, own blockId).
 * Atomically approves both the join request and the student /users record with blockId.
 */
export async function acceptStudentJoinRequest(
  request: JoinRequest,
  warden: WardenUser
): Promise<{ success: boolean; error?: string }> {
  try {
    if (warden.level !== 'chief') {
      return { success: false, error: 'Only the Chief Warden can approve join requests.' };
    }

    const batch = writeBatch(db);
    const requestRef = doc(db, 'join_requests', request.id);
    const studentRef = doc(db, 'users', request.studentId);
    const now = new Date().toISOString();

    batch.update(requestRef, {
      status: 'approved',
      reviewedAt: now,
      reviewedBy: warden.name,
    });

    batch.update(studentRef, {
      approvalStatus: 'approved',
      blockId: request.blockId,
      hostelCode: request.hostelCode,
      hostelName: request.hostelName || warden.hostelName || warden.block || request.blockId,
      room: request.room,
      block: warden.block || request.block || request.hostelName || request.blockId,
      profileCompleted: true,
      approvedAt: now,
      approvedBy: warden.name,
    });

    await batch.commit();
    return { success: true };
  } catch (err: any) {
    console.warn('Error accepting student join request:', err);
    return { success: false, error: err?.message || 'Failed to accept student request.' };
  }
}

/**
 * Reject a student join request (Chief Warden only, own blockId).
 */
export async function rejectStudentJoinRequest(
  request: JoinRequest,
  reason: string,
  warden: WardenUser
): Promise<{ success: boolean; error?: string }> {
  try {
    if (warden.level !== 'chief') {
      return { success: false, error: 'Only the Chief Warden can reject join requests.' };
    }

    const now = new Date().toISOString();
    const finalReason = reason || 'Information does not match hostel admission records.';
    const batch = writeBatch(db);

    batch.update(doc(db, 'join_requests', request.id), {
      status: 'rejected',
      rejectionReason: finalReason,
      reviewedAt: now,
      reviewedBy: warden.name,
    });

    batch.update(doc(db, 'users', request.studentId), {
      approvalStatus: 'rejected',
      rejectedReason: finalReason,
      rejectedAt: now,
    });

    await batch.commit();
    return { success: true };
  } catch (err: any) {
    console.warn('Error rejecting student join request:', err);
    return { success: false, error: err?.message || 'Failed to reject student request.' };
  }
}

/**
 * Block a student from a join request (Chief Warden only, own blockId).
 */
export async function blockStudentFromJoinRequest(
  request: JoinRequest,
  reason: string,
  warden: WardenUser
): Promise<{ success: boolean; error?: string }> {
  try {
    if (warden.level !== 'chief') {
      return { success: false, error: 'Only the Chief Warden can block accounts.' };
    }

    const now = new Date().toISOString();
    const finalReason = reason || 'Blocked by hostel administration.';
    const batch = writeBatch(db);

    batch.update(doc(db, 'join_requests', request.id), {
      status: 'blocked',
      blockedReason: finalReason,
      blockedAt: now,
      blockedBy: warden.name,
      reviewedAt: now,
      reviewedBy: warden.name,
    });

    batch.update(doc(db, 'users', request.studentId), {
      approvalStatus: 'blocked',
      blockedReason: finalReason,
      blockedAt: now,
      blockedBy: warden.name,
    });

    await batch.commit();
    return { success: true };
  } catch (err: any) {
    console.warn('Error blocking student from join request:', err);
    return { success: false, error: err?.message || 'Failed to block student.' };
  }
}

/**
 * Block an existing resident student member (Chief Warden only, own blockId).
 */
export async function blockStudentMember(
  student: StudentUser,
  reason: string,
  warden: WardenUser
): Promise<{ success: boolean; error?: string }> {
  try {
    if (warden.level !== 'chief') {
      return { success: false, error: 'Only the Chief Warden can block residents.' };
    }

    const studentRef = doc(db, 'users', student.id);
    await updateDoc(studentRef, {
      approvalStatus: 'blocked',
      blockedReason: reason || 'Blocked by hostel administration.',
      blockedAt: new Date().toISOString(),
      blockedBy: warden.name,
    });

    return { success: true };
  } catch (err: any) {
    console.warn('Error blocking student member:', err);
    return { success: false, error: err?.message || 'Failed to block member.' };
  }
}

/**
 * Unblock a student member (Chief Warden only, transitions blocked -> approved).
 */
export async function unblockStudentMember(
  studentId: string,
  warden: WardenUser
): Promise<{ success: boolean; error?: string }> {
  try {
    if (warden.level !== 'chief') {
      return { success: false, error: 'Only the Chief Warden can unblock members.' };
    }

    const studentRef = doc(db, 'users', studentId);
    await updateDoc(studentRef, {
      approvalStatus: 'approved',
      blockedReason: '',
      unblockedAt: new Date().toISOString(),
      unblockedBy: warden.name,
    });

    return { success: true };
  } catch (err: any) {
    console.warn('Error unblocking student:', err);
    return { success: false, error: err?.message || 'Failed to unblock member.' };
  }
}

/**
 * Real-time listener for blocked students belonging strictly to this blockId.
 */
export function subscribeBlockedStudents(
  blockId: string,
  onUpdate: (students: StudentUser[]) => void
): () => void {
  if (!blockId) {
    onUpdate([]);
    return () => {};
  }

  const q = query(
    collection(db, 'users'),
    where('role', '==', 'student'),
    where('blockId', '==', blockId),
    where('approvalStatus', '==', 'blocked')
  );

  return onSnapshot(
    q,
    (snap) => {
      const blocked: StudentUser[] = [];
      snap.forEach((docSnap) => {
        const data = docSnap.data();
        blocked.push({
          id: docSnap.id,
          name: data.name || 'Student Member',
          room: data.room || 'Unassigned',
          rollNo: data.rollNo || '',
          course: data.course || '',
          block: data.block || '',
          blockId: data.blockId || blockId,
          hostelCode: data.hostelCode || '',
          hostelName: data.hostelName || '',
          phone: data.phone || '',
          email: data.email || '',
          role: 'student',
          profileCompleted: Boolean(data.profileCompleted),
          approvalStatus: 'blocked',
          joinRequestedAt: data.joinRequestedAt || data.createdAt,
          rejectedReason: data.rejectedReason,
          blockedReason: data.blockedReason || 'Blocked by administration.',
          blockedAt: data.blockedAt,
          blockedBy: data.blockedBy,
        });
      });
      blocked.sort(
        (a, b) => new Date(b.blockedAt || 0).getTime() - new Date(a.blockedAt || 0).getTime()
      );
      onUpdate(blocked);
    },
    (err) => {
      console.warn('Error subscribing to blocked students:', err);
      onUpdate([]);
    }
  );
}

/**
 * Real-time listener for all students belonging strictly to this blockId.
 */
export function subscribeBlockStudents(
  blockId: string,
  onUpdate: (students: StudentUser[]) => void
): () => void {
  if (!blockId) {
    onUpdate([]);
    return () => {};
  }

  const q = query(
    collection(db, 'users'),
    where('role', '==', 'student'),
    where('blockId', '==', blockId)
  );

  return onSnapshot(
    q,
    (snap) => {
      const students: StudentUser[] = [];
      snap.forEach((docSnap) => {
        const data = docSnap.data();
        students.push({
          id: docSnap.id,
          name: data.name || 'Student Resident',
          room: data.room || 'Unassigned',
          rollNo: data.rollNo || '',
          course: data.course || '',
          block: data.block || '',
          blockId: data.blockId || blockId,
          hostelCode: data.hostelCode || '',
          hostelName: data.hostelName || '',
          phone: data.phone || '',
          email: data.email || '',
          role: 'student',
          profileCompleted: Boolean(data.profileCompleted),
          approvalStatus: data.approvalStatus || 'pending',
          joinRequestedAt: data.joinRequestedAt || data.createdAt,
          rejectedReason: data.rejectedReason,
          blockedReason: data.blockedReason,
          blockedAt: data.blockedAt,
          blockedBy: data.blockedBy,
        });
      });
      students.sort((a, b) => a.name.localeCompare(b.name));
      onUpdate(students);
    },
    (err) => {
      console.warn('Error subscribing to block students:', err);
      onUpdate([]);
    }
  );
}

/**
 * Remove a student from a hostel block (Chief Warden only - deletes /users/{studentId} in own block).
 */
export async function removeStudentFromBlock(
  studentId: string,
  warden: WardenUser
): Promise<{ success: boolean; error?: string }> {
  try {
    if (warden.level !== 'chief') {
      return { success: false, error: 'Only the Chief Warden can remove students.' };
    }

    await deleteDoc(doc(db, 'users', studentId));
    return { success: true };
  } catch (err: any) {
    console.warn('Error removing student from block:', err);
    return { success: false, error: err?.message || 'Failed to remove student from block.' };
  }
}

/**
 * Real-time listener for administrative sub-staff strictly scoped to blockId (Chief Warden only).
 */
export function subscribeStaffMembers(
  blockId: string,
  onUpdate: (staff: StaffMember[]) => void
): () => void {
  if (!blockId) {
    onUpdate([]);
    return () => {};
  }

  const q = query(collection(db, 'staff'), where('blockId', '==', blockId));

  return onSnapshot(
    q,
    (snap) => {
      const staffList: StaffMember[] = [];
      snap.forEach((docSnap) => {
        const data = docSnap.data();
        staffList.push({
          id: docSnap.id,
          name: data.name || 'Staff Member',
          email: data.email || '',
          phone: data.phone || '',
          designation: data.designation || 'Hostel Staff',
          duties: data.duties || '',
          block: data.block || '',
          blockId: data.blockId || blockId,
          hostelCode: data.hostelCode || '',
          addedByWardenId: data.addedByWardenId || '',
          addedByWardenName: data.addedByWardenName || '',
          createdAt: data.createdAt || new Date().toISOString(),
          status: data.status || 'active',
        });
      });
      staffList.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
      onUpdate(staffList);
    },
    (err) => {
      console.warn('Error subscribing to staff members:', err);
      onUpdate([]);
    }
  );
}

/**
 * Add a new administrative sub-staff member (Chief Warden only, own blockId).
 * Creates /email_roles/{email} (level: 'staff', blockId, staffId) and /staff/{staffId}.
 * Sub-staff sign in with Google using this registered email.
 */
export async function addStaffMember(
  params: Omit<StaffMember, 'id' | 'createdAt'>
): Promise<{ success: boolean; staff?: StaffMember; error?: string }> {
  try {
    const cleanEmail = params.email.trim().toLowerCase();
    const cleanName = params.name.trim();

    if (!cleanName || !cleanEmail) {
      return { success: false, error: 'Staff name and official email address are required.' };
    }
    if (!params.blockId) {
      return { success: false, error: 'Missing authoritative blockId for staff assignment.' };
    }

    const emailLock = await getEmailRoleLock(cleanEmail);
    if (emailLock && emailLock.role === 'student') {
      return {
        success: false,
        error: `Cannot add sub-staff: The email address (${cleanEmail}) is permanently locked as a Student Resident account.`,
      };
    }

    const staffId = `staff_${cleanEmail.replace(/[^a-z0-9]/g, '_')}`;
    const staffRef = doc(db, 'staff', staffId);

    const newStaff: StaffMember = {
      ...params,
      id: staffId,
      name: cleanName,
      email: cleanEmail,
      createdAt: new Date().toISOString(),
    };

    // 1. Lock email permanently to 'warden' (level: 'staff', own blockId) in /email_roles
    const lockRes = await ensureEmailRoleLock(cleanEmail, 'warden', {
      level: 'staff',
      blockId: params.blockId,
      staffId,
      hostelCode: params.hostelCode,
    });
    if (!lockRes.success) {
      return {
        success: false,
        error:
          lockRes.error ||
          'Cannot provision staff email (email may already be registered to another role or block).',
      };
    }

    // 2. Create /staff/{staffId} record
    await setDoc(staffRef, newStaff);

    return { success: true, staff: newStaff };
  } catch (err: any) {
    console.warn('Error adding staff member:', err);
    return { success: false, error: err?.message || 'Failed to add staff member.' };
  }
}

/**
 * Update staff active/inactive status (Chief Warden only).
 */
export async function updateStaffMemberStatus(
  staffId: string,
  status: 'active' | 'inactive'
): Promise<{ success: boolean; error?: string }> {
  try {
    const staffRef = doc(db, 'staff', staffId);
    await updateDoc(staffRef, { status });
    return { success: true };
  } catch (err: any) {
    console.warn('Error updating staff status:', err);
    return { success: false, error: err?.message || 'Failed to update staff status.' };
  }
}

/**
 * Delete / revoke staff access (Chief Warden only).
 */
export async function deleteStaffMember(
  staffId: string
): Promise<{ success: boolean; error?: string }> {
  try {
    const staffRef = doc(db, 'staff', staffId);
    await deleteDoc(staffRef);
    return { success: true };
  } catch (err: any) {
    console.warn('Error deleting staff member:', err);
    return { success: false, error: err?.message || 'Failed to delete staff member.' };
  }
}

/**
 * Direct document lookup for a sub-staff member's own /staff/{staffId} record by verified email.
 */
export async function getStaffMemberByEmail(rawEmail: string): Promise<StaffMember | null> {
  if (!rawEmail) return null;
  const cleanEmail = rawEmail.trim().toLowerCase();
  if (!cleanEmail) return null;

  const directId = `staff_${cleanEmail.replace(/[^a-z0-9]/g, '_')}`;

  try {
    const directDoc = await getDoc(doc(db, 'staff', directId));
    if (directDoc.exists()) {
      const d = directDoc.data();
      return {
        id: directDoc.id,
        name: d.name || 'Staff Member',
        email: d.email || cleanEmail,
        phone: d.phone || '',
        designation: d.designation || 'Hostel Staff',
        duties: d.duties || '',
        block: d.block || '',
        blockId: d.blockId || d.hostelCode || '',
        hostelCode: d.hostelCode || '',
        addedByWardenId: d.addedByWardenId || '',
        addedByWardenName: d.addedByWardenName || '',
        createdAt: d.createdAt || new Date().toISOString(),
        status: d.status || 'active',
      };
    }
  } catch (err) {
    console.warn('Direct staff doc check status:', err);
  }

  return null;
}

/**
 * Check Firestore directly whether a join code document already exists.
 */
export async function checkJoinCodeAvailability(
  rawCode: string
): Promise<{ available: boolean; normalizedCode: string; reason?: string }> {
  const cleanCode = normalizeHostelCode(rawCode);
  if (!cleanCode || cleanCode.length < 3) {
    return {
      available: false,
      normalizedCode: cleanCode,
      reason: 'Join code must be at least 3 alphanumeric characters.',
    };
  }
  try {
    const existing = await getDoc(doc(db, 'hostels', cleanCode));
    if (existing.exists()) {
      return {
        available: false,
        normalizedCode: cleanCode,
        reason: `Join code ${cleanCode} is already registered to another hostel block.`,
      };
    }
    return { available: true, normalizedCode: cleanCode };
  } catch (err: any) {
    return {
      available: false,
      normalizedCode: cleanCode,
      reason: err?.message || 'Unable to verify join code availability.',
    };
  }
}

function generateUniqueBlockId(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let suffix = '';
  if (typeof window !== 'undefined' && window.crypto?.getRandomValues) {
    const arr = new Uint8Array(6);
    window.crypto.getRandomValues(arr);
    for (let i = 0; i < 6; i++) {
      suffix += chars[arr[i] % chars.length];
    }
  } else {
    for (let i = 0; i < 6; i++) {
      suffix += chars[Math.floor(Math.random() * chars.length)];
    }
  }
  return `BLK-${Date.now().toString(36).toUpperCase().slice(-4)}${suffix}`;
}

function isPermissionDeniedError(err: any): boolean {
  const code = String(err?.code || '').toLowerCase();
  const msg = String(err?.message || '').toLowerCase();
  return (
    code.includes('permission-denied') ||
    msg.includes('permission-denied') ||
    msg.includes('permission_denied') ||
    msg.includes('missing or insufficient permissions')
  );
}

/**
 * Atomically create a brand-new hostel block and provision the authenticated Google user
 * as its Chief Warden, gated by the rule-verified Warden Master Code (or active /block_setup_codes).
 */
export async function createChiefWardenBlock(params: {
  uid: string;
  email: string;
  wardenName: string;
  blockName: string;
  joinCodeRaw: string;
  setupCodeRaw: string;
}): Promise<{ success: boolean; warden?: WardenUser; error?: string }> {
  const cleanEmail = params.email.trim().toLowerCase();
  const cleanWardenName = params.wardenName.trim();
  const cleanBlockName = params.blockName.trim();
  const cleanJoinCode = normalizeHostelCode(params.joinCodeRaw);
  const cleanSetupCode = params.setupCodeRaw.trim();

  if (!params.uid || !cleanEmail) {
    return { success: false, error: 'Verified Google account session is required.' };
  }
  if (!cleanWardenName) {
    return { success: false, error: 'Please enter your full name.' };
  }
  if (!cleanBlockName) {
    return { success: false, error: 'Please enter a name for your hostel block.' };
  }
  if (!cleanJoinCode || cleanJoinCode.length < 3) {
    return {
      success: false,
      error: 'Student join code must be at least 3 letters or numbers.',
    };
  }
  if (!cleanSetupCode) {
    return { success: false, error: 'Warden Master Code is required.' };
  }

  try {
    const existingHostel = await getDoc(doc(db, 'hostels', cleanJoinCode));
    if (existingHostel.exists()) {
      return {
        success: false,
        error: `Join code ${cleanJoinCode} is already in use. Please pick or generate another code.`,
      };
    }

    const blockId = generateUniqueBlockId();
    const now = new Date().toISOString();

    // Step 1: Minimal atomic batch for /blocks + /email_roles (verified by Master Code rule)
    const authBatch = writeBatch(db);
    authBatch.set(doc(db, 'blocks', blockId), {
      blockId,
      name: cleanBlockName,
      createdByUid: params.uid,
      createdByEmail: cleanEmail,
      setupCode: cleanSetupCode,
      createdAt: now,
    });
    authBatch.set(doc(db, 'email_roles', cleanEmail), {
      role: 'warden',
      level: 'chief',
      blockId,
      hostelCode: cleanJoinCode,
      setupCode: cleanSetupCode,
      lockedAt: now,
    });
    await authBatch.commit();

    // Step 2: Now authorized directly as Chief of blockId — create /hostels + /users profile
    const setupBatch = writeBatch(db);
    setupBatch.set(doc(db, 'hostels', cleanJoinCode), {
      code: cleanJoinCode,
      blockId,
      name: cleanBlockName,
      active: true,
      wardenId: params.uid,
      wardenName: cleanWardenName,
      wardenEmail: cleanEmail,
      createdAt: now,
      updatedAt: now,
    });
    setupBatch.set(doc(db, 'users', params.uid), {
      uid: params.uid,
      role: 'warden',
      name: cleanWardenName,
      email: cleanEmail,
      block: cleanBlockName,
      blockId,
      hostelCode: cleanJoinCode,
      hostelName: cleanBlockName,
      designation: 'Chief Hostel Warden',
      profileCompleted: true,
      updatedAt: now,
    });
    await setupBatch.commit();

    const warden: WardenUser = {
      id: params.uid,
      email: cleanEmail,
      name: cleanWardenName,
      role: 'warden',
      level: 'chief',
      blockId,
      block: cleanBlockName,
      hostelCode: cleanJoinCode,
      hostelName: cleanBlockName,
      designation: 'Chief Hostel Warden',
      profileCompleted: true,
      isSubStaff: false,
    };

    return { success: true, warden };
  } catch (err: any) {
    console.warn('Create hostel block failed:', err);
    if (isPermissionDeniedError(err)) {
      return {
        success: false,
        error:
          'Invalid Warden Master Code (or this email/join code is already registered). Please verify the Master Code and try again.',
      };
    }
    return {
      success: false,
      error: err?.message || 'Failed to create hostel block. Please try again.',
    };
  }
}

/**
 * Verify an existing /users/{uid} warden profile missing /email_roles/{email} using the
 * rule-verified Warden Master Code and establish their permanent email role lock.
 */
export async function linkExistingWardenWithMasterCode(params: {
  uid: string;
  email: string;
  wardenName: string;
  masterCodeRaw: string;
  existingBlockId?: string;
  blockName?: string;
  joinCodeRaw?: string;
  designation?: string;
  phone?: string;
}): Promise<{ success: boolean; warden?: WardenUser; error?: string }> {
  const cleanEmail = params.email.trim().toLowerCase();
  const cleanWardenName = params.wardenName.trim();
  const cleanMasterCode = params.masterCodeRaw.trim();
  const cleanDesignation = params.designation?.trim() || 'Chief Hostel Warden';
  const cleanPhone = params.phone?.trim();
  let existingBlockId = params.existingBlockId?.trim() || '';

  if (!params.uid || !cleanEmail) {
    return { success: false, error: 'Verified Google account session is required.' };
  }
  if (!cleanWardenName) {
    return { success: false, error: 'Please enter your full name.' };
  }
  if (!cleanMasterCode) {
    return { success: false, error: 'Warden Master Code is required.' };
  }

  try {
    // Re-verify live /users/{uid} so we stay in sync if the profile was removed or updated
    const liveUserSnap = await getDoc(doc(db, 'users', params.uid));
    if (!liveUserSnap.exists()) {
      const cleanBlockName = params.blockName?.trim() || existingBlockId || '';
      const cleanJoinCode = normalizeHostelCode(params.joinCodeRaw || '');
      if (!cleanBlockName || !cleanJoinCode || cleanJoinCode.length < 3) {
        return {
          success: false,
          error: 'Please enter a hostel block name and an available student join code.',
        };
      }
      return createChiefWardenBlock({
        uid: params.uid,
        email: cleanEmail,
        wardenName: cleanWardenName,
        blockName: cleanBlockName,
        joinCodeRaw: cleanJoinCode,
        setupCodeRaw: cleanMasterCode,
      });
    }

    const liveUserData = liveUserSnap.data();
    const liveBlockId =
      typeof liveUserData?.blockId === 'string' ? liveUserData.blockId.trim() : '';
    if (liveBlockId) {
      existingBlockId = liveBlockId;
    }

    const now = new Date().toISOString();

    if (existingBlockId) {
      // Case 2a: Existing /users/{uid} already has blockId -> link strictly to that exact blockId
      const cleanBlockName = params.blockName?.trim() || existingBlockId;
      const cleanJoinCode =
        normalizeHostelCode(params.joinCodeRaw || '') ||
        normalizeHostelCode(existingBlockId) ||
        'BLOCK-A';

      const existingHostel = await getDoc(doc(db, 'hostels', cleanJoinCode));

      // Step 1: Create /email_roles/{email} verified by Master Code rule
      await setDoc(doc(db, 'email_roles', cleanEmail), {
        role: 'warden',
        level: 'chief',
        blockId: existingBlockId,
        hostelCode: cleanJoinCode,
        setupCode: cleanMasterCode,
        lockedAt: now,
      });

      // Step 2: Update display profile & ensure join code doc exists (authorized as Chief)
      const setupBatch = writeBatch(db);
      if (!existingHostel.exists()) {
        setupBatch.set(doc(db, 'hostels', cleanJoinCode), {
          code: cleanJoinCode,
          blockId: existingBlockId,
          name: cleanBlockName,
          active: true,
          wardenId: params.uid,
          wardenName: cleanWardenName,
          wardenEmail: cleanEmail,
          createdAt: now,
          updatedAt: now,
        });
      }

      const userUpdate: Record<string, any> = {
        name: cleanWardenName,
        block: cleanBlockName,
        hostelCode: cleanJoinCode,
        hostelName: cleanBlockName,
        designation: cleanDesignation,
        profileCompleted: true,
        updatedAt: now,
      };
      if (cleanPhone) userUpdate.phone = cleanPhone;

      setupBatch.update(doc(db, 'users', params.uid), userUpdate);
      await setupBatch.commit();

      return {
        success: true,
        warden: {
          id: params.uid,
          email: cleanEmail,
          name: cleanWardenName,
          phone: cleanPhone,
          role: 'warden',
          level: 'chief',
          blockId: existingBlockId,
          block: cleanBlockName,
          hostelCode: cleanJoinCode,
          hostelName: cleanBlockName,
          designation: cleanDesignation,
          profileCompleted: true,
          isSubStaff: false,
        },
      };
    }

    // Case 2b: Legacy warden profile missing blockId -> claim a brand-new unclaimed block
    const cleanBlockName = params.blockName?.trim() || '';
    const cleanJoinCode = normalizeHostelCode(params.joinCodeRaw || '');

    if (!cleanBlockName) {
      return { success: false, error: 'Please enter a name for your hostel block.' };
    }
    if (!cleanJoinCode || cleanJoinCode.length < 3) {
      return {
        success: false,
        error: 'Student join code must be at least 3 letters or numbers.',
      };
    }

    const existingHostel = await getDoc(doc(db, 'hostels', cleanJoinCode));
    if (existingHostel.exists()) {
      return {
        success: false,
        error: `Join code ${cleanJoinCode} is already in use. Please pick or generate another code.`,
      };
    }

    const blockId = generateUniqueBlockId();

    // Step 1: Minimal atomic batch for /blocks + /email_roles (verified by Master Code rule)
    const authBatch = writeBatch(db);
    authBatch.set(doc(db, 'blocks', blockId), {
      blockId,
      name: cleanBlockName,
      createdByUid: params.uid,
      createdByEmail: cleanEmail,
      setupCode: cleanMasterCode,
      createdAt: now,
    });
    authBatch.set(doc(db, 'email_roles', cleanEmail), {
      role: 'warden',
      level: 'chief',
      blockId,
      hostelCode: cleanJoinCode,
      setupCode: cleanMasterCode,
      lockedAt: now,
    });
    await authBatch.commit();

    // Step 2: Authorized directly as Chief of blockId — register join code & initialize blockId on /users
    const setupBatch = writeBatch(db);
    setupBatch.set(doc(db, 'hostels', cleanJoinCode), {
      code: cleanJoinCode,
      blockId,
      name: cleanBlockName,
      active: true,
      wardenId: params.uid,
      wardenName: cleanWardenName,
      wardenEmail: cleanEmail,
      createdAt: now,
      updatedAt: now,
    });

    const userUpdate: Record<string, any> = {
      name: cleanWardenName,
      block: cleanBlockName,
      blockId,
      hostelCode: cleanJoinCode,
      hostelName: cleanBlockName,
      designation: cleanDesignation,
      profileCompleted: true,
      updatedAt: now,
    };
    if (cleanPhone) userUpdate.phone = cleanPhone;

    setupBatch.update(doc(db, 'users', params.uid), userUpdate);
    await setupBatch.commit();

    return {
      success: true,
      warden: {
        id: params.uid,
        email: cleanEmail,
        name: cleanWardenName,
        phone: cleanPhone,
        role: 'warden',
        level: 'chief',
        blockId,
        block: cleanBlockName,
        hostelCode: cleanJoinCode,
        hostelName: cleanBlockName,
        designation: cleanDesignation,
        profileCompleted: true,
        isSubStaff: false,
      },
    };
  } catch (err: any) {
    console.warn('Warden verification & role linking failed:', err);
    if (isPermissionDeniedError(err)) {
      return {
        success: false,
        error:
          'Invalid Warden Master Code (or your account is already locked to another role). Please verify the Master Code and try again.',
      };
    }
    return {
      success: false,
      error: err?.message || 'Failed to verify Warden Master Code. Please try again.',
    };
  }
}
