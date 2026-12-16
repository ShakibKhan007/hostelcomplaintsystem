import {
  collection,
  doc,
  getDoc,
  setDoc,
  updateDoc,
  deleteDoc,
  getDocs,
  onSnapshot,
  serverTimestamp,
  query,
  where,
} from 'firebase/firestore';
import { db, auth, handleFirestoreError, OperationType } from '../firebase';
import { Complaint, AuthUser, StudentUser } from '../types';
import { MAX_COMPLAINT_PHOTO_URL_LENGTH } from './storageService';

const COMPLAINTS_COLLECTION = 'complaints';
const USERS_COLLECTION = 'users';
const EMAIL_ROLES_COLLECTION = 'email_roles';

export interface EmailRoleLock {
  email: string;
  role: 'student' | 'warden';
  level?: 'chief' | 'staff';
  blockId?: string;
  staffId?: string;
  uid?: string;
  hostelCode?: string;
  setupCode?: string;
  lockedAt: string;
}

export interface WardenUserHints {
  name?: string;
  email?: string;
  phone?: string;
  block?: string;
  blockId?: string;
  hostelCode?: string;
  hostelName?: string;
  designation?: string;
}

/**
 * Subscribe to real-time complaints from Firestore.
 * Wardens listen strictly to their own blockId; students strictly listen to their own complaints.
 */
export function subscribeComplaints(
  currentUser: AuthUser | null,
  onUpdate: (complaints: Complaint[]) => void,
  onError?: (err: Error) => void
): () => void {
  if (!currentUser) {
    onUpdate([]);
    return () => {};
  }

  if (currentUser.role === 'warden' && !currentUser.blockId) {
    onUpdate([]);
    return () => {};
  }

  const colRef = collection(db, COMPLAINTS_COLLECTION);
  const q =
    currentUser.role === 'warden'
      ? query(colRef, where('blockId', '==', currentUser.blockId))
      : query(colRef, where('studentId', '==', currentUser.id));

  const unsubscribe = onSnapshot(
    q,
    (snapshot) => {
      if (snapshot.empty) {
        onUpdate([]);
        return;
      }

      const list: Complaint[] = [];
      snapshot.forEach((docSnap) => {
        const data = docSnap.data();
        list.push({
          id: docSnap.id,
          student: data.student || 'Unknown Resident',
          studentId: data.studentId,
          room: data.room || 'N/A',
          title: data.title || '',
          desc: data.desc || '',
          category: data.category || 'Other',
          priority: data.priority || 'Medium',
          status: data.status || 'New',
          date: data.date || '',
          photoUrl:
            typeof data.photoUrl === 'string' && data.photoUrl.trim().length > 0
              ? data.photoUrl.trim()
              : undefined,
          assignedTo: data.assignedTo || undefined,
          wardenNotes: data.wardenNotes || undefined,
          createdAt: data.createdAt || null,
          blockId: data.blockId || undefined,
          hostelCode: data.hostelCode || undefined,
          hostelName: data.hostelName || undefined,
          block: data.block || undefined,
        });
      });

      // Defense-in-depth scope check
      let scopedList = list;
      if (currentUser.role === 'student') {
        scopedList = list.filter((c) => c.studentId === currentUser.id);
      } else if (currentUser.role === 'warden') {
        scopedList = list.filter((c) => c.blockId === currentUser.blockId);
      }

      // Sort descending by creation date or ID
      scopedList.sort((a, b) => {
        const timeA = a.createdAt?.seconds ? a.createdAt.seconds * 1000 : 0;
        const timeB = b.createdAt?.seconds ? b.createdAt.seconds * 1000 : 0;
        if (timeA && timeB && timeA !== timeB) {
          return timeB - timeA;
        }
        return b.id.localeCompare(a.id);
      });
      onUpdate(scopedList);
    },
    (error) => {
      // If client is temporarily disconnected or offline, log an informational notice rather than crashing
      const errStr = error?.message || String(error);
      if (errStr.includes('unavailable') || errStr.includes('offline') || errStr.includes('Could not reach Cloud Firestore backend')) {
        console.info('Firestore operating in offline cache mode:', errStr);
        return;
      }
      try {
        handleFirestoreError(error, OperationType.GET, COMPLAINTS_COLLECTION);
      } catch (err: any) {
        console.warn('Firestore complaints subscription warning:', err.message);
        if (onError) onError(err);
      }
    }
  );

  return unsubscribe;
}

/**
 * Save / Create a new complaint in Firestore
 * Enforces serverTimestamp() and derives studentId from authenticated user
 */
export async function createComplaintInDb(complaint: Complaint): Promise<void> {
  const currentUid = auth.currentUser?.uid || complaint.studentId || 'resident-user';

  // Ensure that if user is a student, their approval status is 'approved'
  const userProfile = await getUserProfileFromDb(currentUid);
  if (userProfile && userProfile.role === 'student') {
    if ((userProfile as StudentUser).approvalStatus !== 'approved') {
      throw new Error('Your hostel join request is still awaiting warden approval. You cannot submit complaints until accepted.');
    }
  }

  const path = `${COMPLAINTS_COLLECTION}/${complaint.id}`;
  try {
    let resolvedBlockId =
      userProfile?.role === 'student' && userProfile.blockId?.trim()
        ? userProfile.blockId.trim()
        : '';

    const authoritativeHostelCode =
      (userProfile?.role === 'student' && userProfile.hostelCode?.trim()) ||
      complaint.hostelCode?.trim() ||
      '';

    if (!resolvedBlockId && authoritativeHostelCode) {
      try {
        const hostelSnap = await getDoc(doc(db, 'hostels', authoritativeHostelCode));
        if (hostelSnap.exists()) {
          const hostelData = hostelSnap.data();
          if (typeof hostelData.blockId === 'string' && hostelData.blockId.trim()) {
            resolvedBlockId = hostelData.blockId.trim();
          }
        }
      } catch (lookupErr) {
        console.warn('Could not resolve hostel blockId during complaint creation:', lookupErr);
      }
      if (!resolvedBlockId) {
        resolvedBlockId = authoritativeHostelCode;
      }
    }

    if (!resolvedBlockId && complaint.blockId?.trim()) {
      resolvedBlockId = complaint.blockId.trim();
    }

    if (!resolvedBlockId) {
      throw new Error('Cannot file complaint without an assigned hostel block.');
    }

    const docRef = doc(db, COMPLAINTS_COLLECTION, complaint.id);
    const dataToSave: Record<string, any> = {
      id: complaint.id,
      student: complaint.student.trim().slice(0, 128),
      studentId: currentUid,
      room: complaint.room.trim().slice(0, 64),
      title: complaint.title.trim().slice(0, 200),
      desc: complaint.desc.trim().slice(0, 2000),
      category: String(complaint.category).trim().slice(0, 64),
      priority: complaint.priority,
      status: 'New',
      blockId: resolvedBlockId.slice(0, 64),
      date: (
        complaint.date ||
        new Date().toLocaleDateString('en-IN', {
          day: '2-digit',
          month: 'short',
          year: 'numeric',
        })
      ).slice(0, 64),
      createdAt: serverTimestamp(),
    };

    if (authoritativeHostelCode) {
      dataToSave.hostelCode = authoritativeHostelCode.slice(0, 64);
    }
    if (complaint.hostelName?.trim()) {
      dataToSave.hostelName = complaint.hostelName.trim().slice(0, 128);
    }
    if (complaint.block?.trim()) {
      dataToSave.block = complaint.block.trim().slice(0, 128);
    }
    if (complaint.photoUrl?.trim()) {
      const completePhotoUrl = complaint.photoUrl.trim();
      if (completePhotoUrl.startsWith('blob:')) {
        throw new Error(
          'Invalid complaint photo URL: temporary local blob preview URLs cannot be saved.'
        );
      }
      if (completePhotoUrl.length > MAX_COMPLAINT_PHOTO_URL_LENGTH) {
        throw new Error(
          `Complaint photo URL exceeds maximum allowed length (${MAX_COMPLAINT_PHOTO_URL_LENGTH} characters).`
        );
      }
      dataToSave.photoUrl = completePhotoUrl;
    }

    await setDoc(docRef, dataToSave);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

/**
 * Update an existing complaint in Firestore
 */
export async function updateComplaintInDb(complaint: Complaint): Promise<void> {
  const path = `${COMPLAINTS_COLLECTION}/${complaint.id}`;
  try {
    const docRef = doc(db, COMPLAINTS_COLLECTION, complaint.id);
    const updateData: Record<string, any> = {
      priority: complaint.priority,
      status: complaint.status,
    };

    if (complaint.assignedTo !== undefined) {
      updateData.assignedTo = complaint.assignedTo;
    }
    if (complaint.wardenNotes !== undefined) {
      updateData.wardenNotes = complaint.wardenNotes;
    }
    if (complaint.title !== undefined) {
      updateData.title = complaint.title;
    }
    if (complaint.desc !== undefined) {
      updateData.desc = complaint.desc;
    }
    if (complaint.room !== undefined) {
      updateData.room = complaint.room;
    }
    if (complaint.student !== undefined) {
      updateData.student = complaint.student;
    }

    await updateDoc(docRef, updateData);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

/**
 * Delete a complaint in Firestore (Warden only)
 */
export async function deleteComplaintInDb(complaintId: string): Promise<void> {
  const path = `${COMPLAINTS_COLLECTION}/${complaintId}`;
  try {
    const docRef = doc(db, COMPLAINTS_COLLECTION, complaintId);
    await deleteDoc(docRef);
    await deleteDoc(doc(db, 'complaint_photos', complaintId)).catch(() => {});
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

/**
 * Save user profile to Firestore
 */
export async function saveUserProfileToDb(user: AuthUser, email?: string): Promise<void> {
  const uid = auth.currentUser?.uid || user.id;
  if (!uid) {
    throw new Error('Cannot save user profile without authenticated UID.');
  }

  const path = `${USERS_COLLECTION}/${uid}`;
  try {
    const docRef = doc(db, USERS_COLLECTION, uid);
    const profileData: Record<string, any> = {
      uid,
      name: user.name,
      role: user.role,
      profileCompleted: user.profileCompleted ?? true,
      updatedAt: new Date().toISOString(),
    };
    if (email || user.email) profileData.email = email || user.email;
    if (user.phone) profileData.phone = user.phone;
    if (user.block) profileData.block = user.block;
    if (user.hostelCode) profileData.hostelCode = user.hostelCode;
    if (user.hostelName) profileData.hostelName = user.hostelName;

    if (user.blockId) profileData.blockId = user.blockId;

    if (user.role === 'student') {
      const stu = user as StudentUser;
      profileData.room = stu.room || 'Unassigned';
      profileData.studentId = uid;
      if (stu.rollNo) profileData.rollNo = stu.rollNo;
      if (stu.course) profileData.course = stu.course;
      if (stu.approvalStatus) profileData.approvalStatus = stu.approvalStatus;
      if (stu.joinRequestedAt) profileData.joinRequestedAt = stu.joinRequestedAt;
      if (stu.rejectedReason) profileData.rejectedReason = stu.rejectedReason;
      if (stu.blockedReason) profileData.blockedReason = stu.blockedReason;
      if (stu.blockedAt) profileData.blockedAt = stu.blockedAt;
      if (stu.blockedBy) profileData.blockedBy = stu.blockedBy;
    } else if (user.role === 'warden') {
      const war = user as any;
      if (war.designation) profileData.designation = war.designation;
      if (war.duties) profileData.duties = war.duties;
    }

    await setDoc(docRef, profileData, { merge: true });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

/**
 * Fetch a user profile by ID from Firestore.
 * Zero-trust invariant: never trusts warden level or blockId from /users.
 */
export async function getUserProfileFromDb(userId: string): Promise<AuthUser | null> {
  const path = `${USERS_COLLECTION}/${userId}`;
  try {
    const docRef = doc(db, USERS_COLLECTION, userId);
    const snap = await getDoc(docRef);
    if (!snap.exists()) return null;
    const data = snap.data();
    if (data.role === 'warden') {
      return {
        id: data.uid || userId,
        name: data.name || 'Hostel Warden',
        email: data.email,
        phone: data.phone,
        block: data.block,
        blockId: '',
        level: 'staff',
        hostelCode: data.hostelCode,
        hostelName: data.hostelName || data.block,
        designation: data.designation || 'Hostel Warden',
        role: 'warden',
        profileCompleted: data.profileCompleted ?? false,
        duties: data.duties,
      };
    } else {
      return {
        id: data.studentId || data.uid || userId,
        name: data.name || 'Student Resident',
        email: data.email,
        phone: data.phone,
        block: data.block,
        blockId: data.blockId,
        hostelCode: data.hostelCode,
        hostelName: data.hostelName || data.block,
        room: data.room || 'Unassigned',
        rollNo: data.rollNo || '',
        course: data.course || '',
        role: 'student',
        profileCompleted: data.profileCompleted ?? false,
        approvalStatus: data.approvalStatus,
        joinRequestedAt: data.joinRequestedAt,
        rejectedReason: data.rejectedReason,
        blockedReason: data.blockedReason,
        blockedAt: data.blockedAt,
        blockedBy: data.blockedBy,
      };
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
    return null;
  }
}

/**
 * Read display/assignment hints for an existing warden /users/{uid} record missing /email_roles.
 * Used only during first-time Master Code verification/linking; authorization is enforced by rules.
 */
export async function getWardenUserHintsFromDb(userId: string): Promise<WardenUserHints | null> {
  if (!userId) return null;
  try {
    const snap = await getDoc(doc(db, USERS_COLLECTION, userId));
    if (!snap.exists()) return null;
    const data = snap.data();
    if (data.role !== 'warden') return null;

    const rawBlockId = typeof data.blockId === 'string' ? data.blockId.trim() : '';
    return {
      name: typeof data.name === 'string' ? data.name.trim() : undefined,
      email: typeof data.email === 'string' ? data.email.trim() : undefined,
      phone: typeof data.phone === 'string' ? data.phone.trim() : undefined,
      block: typeof data.block === 'string' ? data.block.trim() : undefined,
      blockId: rawBlockId || undefined,
      hostelCode: typeof data.hostelCode === 'string' ? data.hostelCode.trim() : undefined,
      hostelName: typeof data.hostelName === 'string' ? data.hostelName.trim() : undefined,
      designation: typeof data.designation === 'string' ? data.designation.trim() : undefined,
    };
  } catch (error) {
    console.warn('Could not read warden profile hints:', error);
    return null;
  }
}

/**
 * Fetch the authoritative role lock from /email_roles/{email}
 */
export async function getEmailRoleLock(rawEmail: string): Promise<EmailRoleLock | null> {
  const cleanEmail = rawEmail.trim().toLowerCase();
  if (!cleanEmail) return null;

  try {
    const lockRef = doc(db, EMAIL_ROLES_COLLECTION, cleanEmail);
    const snap = await getDoc(lockRef);
    if (!snap.exists()) return null;
    const data = snap.data();
    return {
      email: cleanEmail,
      role: data.role,
      level: data.level,
      blockId: data.blockId,
      staffId: data.staffId,
      uid: data.uid,
      hostelCode: data.hostelCode,
      setupCode: data.setupCode,
      lockedAt: data.lockedAt || new Date().toISOString(),
    };
  } catch (err) {
    console.warn('Could not read email role lock:', err);
    return null;
  }
}

/**
 * Ensure an immutable permanent role lock exists in /email_roles/{email}.
 * Refuses if already locked to the opposite role.
 */
export async function ensureEmailRoleLock(
  rawEmail: string,
  role: 'student' | 'warden',
  metadata?: {
    uid?: string;
    level?: 'chief' | 'staff';
    blockId?: string;
    staffId?: string;
    hostelCode?: string;
    setupCode?: string;
  }
): Promise<{
  success: boolean;
  lock?: EmailRoleLock;
  existingRole?: 'student' | 'warden';
  error?: string;
}> {
  const cleanEmail = rawEmail.trim().toLowerCase();
  if (!cleanEmail) {
    return { success: false, error: 'Email address is required for role verification.' };
  }

  try {
    const existing = await getEmailRoleLock(cleanEmail);
    if (existing) {
      if (existing.role !== role) {
        return {
          success: false,
          existingRole: existing.role,
          error: `This email (${cleanEmail}) is permanently locked as a ${existing.role} account.`,
        };
      }
      return { success: true, lock: existing };
    }

    const now = new Date().toISOString();
    const payload: Record<string, any> = {
      role,
      lockedAt: now,
    };

    if (metadata?.uid) payload.uid = metadata.uid;
    if (metadata?.level) payload.level = metadata.level;
    if (metadata?.blockId) payload.blockId = metadata.blockId;
    if (metadata?.staffId) payload.staffId = metadata.staffId;
    if (metadata?.hostelCode) payload.hostelCode = metadata.hostelCode;
    if (metadata?.setupCode) payload.setupCode = metadata.setupCode;

    await setDoc(doc(db, EMAIL_ROLES_COLLECTION, cleanEmail), payload);

    return {
      success: true,
      lock: {
        email: cleanEmail,
        role,
        level: metadata?.level,
        blockId: metadata?.blockId,
        staffId: metadata?.staffId,
        uid: metadata?.uid,
        hostelCode: metadata?.hostelCode,
        setupCode: metadata?.setupCode,
        lockedAt: now,
      },
    };
  } catch (err: any) {
    console.warn('Error ensuring email role lock:', err);
    return {
      success: false,
      error: err?.message || 'Could not establish role lock for this email.',
    };
  }
}

/**
 * Fetch all registered users from Firestore (Warden only)
 */
export async function fetchUsersFromDb(): Promise<AuthUser[]> {
  const path = USERS_COLLECTION;
  try {
    const snapshot = await getDocs(collection(db, USERS_COLLECTION));
    const users: AuthUser[] = [];
    snapshot.forEach((d) => {
      const data = d.data();
      if (data.role === 'student') {
        users.push({
          id: data.studentId || data.uid || d.id,
          name: data.name || 'Student',
          room: data.room || 'A-101',
          role: 'student',
        });
      } else if (data.role === 'warden') {
        users.push({
          id: data.uid || d.id,
          name: data.name || 'Chief Warden',
          role: 'warden',
          blockId: '',
          level: 'staff',
        });
      }
    });
    return users;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
    return [];
  }
}

/**
 * Fetch a user profile by email address from Firestore
 */
export async function getUserProfileByEmail(email: string): Promise<AuthUser | null> {
  if (!email) return null;
  const cleanEmail = email.trim().toLowerCase();
  try {
    const q = query(
      collection(db, USERS_COLLECTION),
      where('email', '==', cleanEmail)
    );
    const snap = await getDocs(q);
    if (!snap.empty) {
      const docSnap = snap.docs[0];
      const data = docSnap.data();
      const userId = docSnap.id;
      if (data.role === 'warden') {
        return {
          id: data.uid || userId,
          name: data.name || 'Hostel Warden',
          email: data.email,
          phone: data.phone,
          block: data.block,
          blockId: '',
          level: 'staff',
          hostelCode: data.hostelCode,
          hostelName: data.hostelName || data.block,
          designation: data.designation || 'Hostel Warden',
          role: 'warden',
          profileCompleted: data.profileCompleted ?? false,
          duties: data.duties,
        };
      } else {
        return {
          id: data.studentId || data.uid || userId,
          name: data.name || 'Student Resident',
          email: data.email,
          phone: data.phone,
          block: data.block,
          blockId: data.blockId,
          hostelCode: data.hostelCode,
          hostelName: data.hostelName || data.block,
          room: data.room || 'Unassigned',
          rollNo: data.rollNo || '',
          course: data.course || '',
          role: 'student',
          profileCompleted: data.profileCompleted ?? false,
          approvalStatus: data.approvalStatus,
          joinRequestedAt: data.joinRequestedAt,
          rejectedReason: data.rejectedReason,
          blockedReason: data.blockedReason,
          blockedAt: data.blockedAt,
          blockedBy: data.blockedBy,
        };
      }
    }
  } catch (err) {
    console.warn('Error fetching user profile by email:', err);
  }
  return null;
}

