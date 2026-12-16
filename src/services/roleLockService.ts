import { User } from 'firebase/auth';
import { AuthUser, StudentUser, WardenUser } from '../types';
import {
  getUserProfileFromDb,
  getWardenUserHintsFromDb,
  saveUserProfileToDb,
  getEmailRoleLock,
  ensureEmailRoleLock,
} from './complaintsService';
import { getStaffMemberByEmail } from './wardenManagementService';
import { verifyHostelCode } from './wardenAuthService';

export interface PendingWardenSetup {
  uid: string;
  email: string;
  displayName: string;
}

export interface PendingWardenVerification {
  uid: string;
  email: string;
  displayName: string;
  designation?: string;
  existingBlockId?: string;
  existingBlockName?: string;
  existingHostelCode?: string;
  phone?: string;
}

export type RoleResolutionResult =
  | {
      status: 'ok';
      profile: AuthUser;
    }
  | {
      status: 'redirect';
      profile: AuthUser;
      actualRole: 'student' | 'warden';
      redirectNotice: string;
    }
  | {
      status: 'needs_block_setup';
      pendingWarden: PendingWardenSetup;
    }
  | {
      status: 'needs_warden_verification';
      pendingVerification: PendingWardenVerification;
    }
  | {
      status: 'error';
      code:
        | 'inactive_staff'
        | 'unauthorized_warden_signup'
        | 'role_conflict'
        | 'unverified_email'
        | 'role_selection_required';
      error: string;
    };

let interactiveAuthInProgress = false;

export function setInteractiveAuthInProgress(active: boolean): void {
  interactiveAuthInProgress = active;
}

export function isInteractiveAuthInProgress(): boolean {
  return interactiveAuthInProgress;
}

export function normalizeEmailKey(email: string): string {
  return email.trim().toLowerCase();
}

/**
 * Authoritative single source of truth for resolving an authenticated Firebase user's
 * permanent role, warden level ('chief' | 'staff'), and blockId strictly from /email_roles/{email}
 * and /staff/{staffId}. Never reads warden level or blockId from /users.
 */
export async function resolveAuthenticatedProfile(
  firebaseUser: User,
  options?: {
    intendedRole?: 'student' | 'warden';
    inviteCode?: string | null;
    invitedHostelName?: string | null;
    fallbackName?: string;
  }
): Promise<RoleResolutionResult> {
  const userEmail = normalizeEmailKey(firebaseUser.email || '');
  const intendedRole = options?.intendedRole;
  const inviteCode = options?.inviteCode || undefined;
  const invitedHostelName = options?.invitedHostelName || undefined;

  // 1. Read /users/{uid} and authoritative /email_roles/{email}
  const existingProfile = await getUserProfileFromDb(firebaseUser.uid);
  const emailLock = userEmail ? await getEmailRoleLock(userEmail) : null;

  // 1b. Offline fallback: if Firestore is temporarily unreachable, fall back to cached localStorage profile for the same UID
  if (!existingProfile && !emailLock) {
    try {
      const cachedRaw = localStorage.getItem('hostel_user');
      if (cachedRaw) {
        const cached = JSON.parse(cachedRaw) as AuthUser;
        if (cached && cached.id === firebaseUser.uid) {
          return { status: 'ok', profile: cached };
        }
      }
    } catch {}
  }

  // 2. Authoritative Warden resolution: MUST come from /email_roles/{email}
  if (emailLock?.role === 'warden') {
    if (!firebaseUser.emailVerified) {
      return {
        status: 'error',
        code: 'unverified_email',
        error: 'Warden accounts require a verified institutional email address (Google Sign-In).',
      };
    }

    const level = emailLock.level;
    const blockId = emailLock.blockId;

    if ((level !== 'chief' && level !== 'staff') || !blockId) {
      return {
        status: 'error',
        code: 'unauthorized_warden_signup',
        error:
          'This warden record is missing a valid level or block assignment in /email_roles. Please contact your administrator.',
      };
    }

    // If staff (caretaker), verify /staff/{staffId} is active and belongs to the same blockId
    let staffRecord = null;
    if (level === 'staff') {
      if (!emailLock.staffId) {
        return {
          status: 'error',
          code: 'inactive_staff',
          error: 'Sub-staff account is missing a valid staff directory link.',
        };
      }
      staffRecord = await getStaffMemberByEmail(userEmail);
      if (!staffRecord || staffRecord.status !== 'active' || staffRecord.blockId !== blockId) {
        return {
          status: 'error',
          code: 'inactive_staff',
          error:
            'This sub-staff account is inactive or revoked by the Chief Warden. Please contact your hostel administration.',
        };
      }
    }

    const activeHostelCode =
      (existingProfile?.role === 'warden' ? existingProfile.hostelCode : undefined) ||
      staffRecord?.hostelCode ||
      emailLock.hostelCode ||
      blockId;

    const wardenProfile: WardenUser = {
      id: firebaseUser.uid,
      email: firebaseUser.email || userEmail,
      name:
        staffRecord?.name ||
        (existingProfile?.role === 'warden' ? existingProfile.name : '') ||
        firebaseUser.displayName ||
        options?.fallbackName ||
        (level === 'chief' ? 'Chief Hostel Warden' : 'Hostel Staff'),
      role: 'warden',
      level,
      blockId,
      designation:
        staffRecord?.designation ||
        (existingProfile?.role === 'warden' ? existingProfile.designation : undefined) ||
        (level === 'chief' ? 'Chief Hostel Warden' : 'Assistant Warden'),
      block:
        staffRecord?.block ||
        (existingProfile?.role === 'warden' ? existingProfile.block : undefined) ||
        blockId,
      hostelCode: activeHostelCode,
      hostelName:
        staffRecord?.block ||
        (existingProfile?.role === 'warden' ? existingProfile.hostelName : undefined) ||
        blockId,
      phone:
        staffRecord?.phone ||
        (existingProfile?.role === 'warden' ? existingProfile.phone : undefined),
      profileCompleted: true,
      isSubStaff: level === 'staff',
      staffId: emailLock.staffId,
      duties: staffRecord?.duties,
    };

    if (!existingProfile) {
      await saveUserProfileToDb(wardenProfile, firebaseUser.email || undefined);
    }

    if (intendedRole === 'student') {
      return {
        status: 'redirect',
        profile: wardenProfile,
        actualRole: 'warden',
        redirectNotice:
          'This email is permanently registered as Hostel Warden / Staff. Redirected you to the Warden Dashboard.',
      };
    }

    return { status: 'ok', profile: wardenProfile };
  }

  // 3. Existing /users/{uid} warden profile missing /email_roles/{email} -> prompt for Master Code
  if (existingProfile?.role === 'warden' && !emailLock) {
    if (!firebaseUser.emailVerified || !userEmail) {
      return {
        status: 'error',
        code: 'unverified_email',
        error: 'Warden verification requires a verified institutional Google email address.',
      };
    }

    const hints = await getWardenUserHintsFromDb(firebaseUser.uid);

    return {
      status: 'needs_warden_verification',
      pendingVerification: {
        uid: firebaseUser.uid,
        email: firebaseUser.email || userEmail,
        displayName:
          hints?.name ||
          existingProfile.name ||
          firebaseUser.displayName ||
          options?.fallbackName ||
          'Hostel Warden',
        designation: hints?.designation || existingProfile.designation,
        existingBlockId: hints?.blockId,
        existingBlockName:
          hints?.block ||
          hints?.hostelName ||
          existingProfile.block ||
          existingProfile.hostelName,
        existingHostelCode: hints?.hostelCode || existingProfile.hostelCode,
        phone: hints?.phone || existingProfile.phone,
      },
    };
  }

  // 4. Existing Student profile (or existing student email_roles lock)
  if ((existingProfile && existingProfile.role === 'student') || emailLock?.role === 'student') {
    let resolvedStudent: StudentUser =
      existingProfile && existingProfile.role === 'student'
        ? existingProfile
        : {
            id: firebaseUser.uid,
            email: firebaseUser.email || userEmail,
            name:
              firebaseUser.displayName ||
              options?.fallbackName ||
              firebaseUser.email?.split('@')[0] ||
              'Resident',
            role: 'student',
            room: 'Unassigned',
            blockId: emailLock?.blockId,
            hostelCode: emailLock?.hostelCode,
            profileCompleted: false,
          };

    if (!existingProfile) {
      await saveUserProfileToDb(resolvedStudent, firebaseUser.email || undefined);
    } else if (userEmail && !emailLock) {
      await ensureEmailRoleLock(userEmail, 'student', {
        uid: firebaseUser.uid,
        blockId: resolvedStudent.blockId,
        hostelCode: resolvedStudent.hostelCode,
      });
    }

    // Only apply invite code from URL if student has not yet been approved/pending in a block
    const canApplyInvite =
      !resolvedStudent.approvalStatus || resolvedStudent.approvalStatus === 'rejected';
    if (inviteCode && canApplyInvite && resolvedStudent.hostelCode !== inviteCode) {
      const hostel = await verifyHostelCode(inviteCode);
      if (hostel) {
        resolvedStudent = {
          ...resolvedStudent,
          hostelCode: hostel.code,
          hostelName: invitedHostelName || hostel.name,
        };
      }
    }

    if (intendedRole === 'warden') {
      return {
        status: 'redirect',
        profile: resolvedStudent,
        actualRole: 'student',
        redirectNotice:
          'This email is permanently registered as a Student Resident. Redirected you to the Student Portal.',
      };
    }

    return { status: 'ok', profile: resolvedStudent };
  }

  // 5. Brand-new user on Warden / Sub-Staff tab -> open "Create Your Own Hostel Block" onboarding page
  if (intendedRole === 'warden') {
    if (!firebaseUser.emailVerified || !userEmail) {
      return {
        status: 'error',
        code: 'unverified_email',
        error: 'Creating a hostel block requires a verified Google email address.',
      };
    }

    return {
      status: 'needs_block_setup',
      pendingWarden: {
        uid: firebaseUser.uid,
        email: firebaseUser.email || userEmail,
        displayName:
          firebaseUser.displayName ||
          options?.fallbackName ||
          userEmail.split('@')[0] ||
          'Hostel Warden',
      },
    };
  }

  // 6. Never auto-register an account without explicit Student portal selection
  if (intendedRole !== 'student') {
    return {
      status: 'error',
      code: 'role_selection_required',
      error: 'Please select Student Resident or Warden / Sub-Staff to continue.',
    };
  }

  // 7. New Student self-registration (only when intendedRole === 'student')
  let invitedHostelBlockId: string | undefined;
  let resolvedHostelName = invitedHostelName;
  if (inviteCode) {
    const hostel = await verifyHostelCode(inviteCode);
    if (hostel) {
      invitedHostelBlockId = hostel.blockId;
      resolvedHostelName = resolvedHostelName || hostel.name;
    }
  }

  const newStudentProfile: StudentUser = {
    id: firebaseUser.uid,
    email: firebaseUser.email || userEmail,
    name:
      firebaseUser.displayName ||
      options?.fallbackName ||
      firebaseUser.email?.split('@')[0] ||
      'Resident',
    role: 'student',
    room: 'Unassigned',
    blockId: invitedHostelBlockId,
    hostelCode: inviteCode,
    hostelName: resolvedHostelName,
    profileCompleted: false,
  };

  if (userEmail) {
    const lockResult = await ensureEmailRoleLock(userEmail, 'student', {
      uid: firebaseUser.uid,
      blockId: invitedHostelBlockId,
      hostelCode: inviteCode,
    });
    if (!lockResult.success) {
      return {
        status: 'error',
        code: 'role_conflict',
        error: lockResult.error || 'Could not establish role lock for this email.',
      };
    }
  }

  await saveUserProfileToDb(newStudentProfile, firebaseUser.email || undefined);
  return { status: 'ok', profile: newStudentProfile };
}
