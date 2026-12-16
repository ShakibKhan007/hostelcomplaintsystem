import { describe, it, beforeAll, afterAll, beforeEach } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import {
  initializeTestEnvironment,
  assertSucceeds,
  assertFails,
  RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import {
  doc,
  getDoc,
  setDoc,
  updateDoc,
  deleteDoc,
  writeBatch,
  serverTimestamp,
  setLogLevel,
} from 'firebase/firestore';

let testEnv: RulesTestEnvironment;

const PROJECT_ID = 'hostel-security-rules-test';

const CHIEF_A_UID = 'chief-a-uid';
const CHIEF_A_EMAIL = 'chiefa@hostel.edu';
const CHIEF_B_UID = 'chief-b-uid';
const CHIEF_B_EMAIL = 'chiefb@hostel.edu';

const STAFF_A_UID = 'staff-a-uid';
const STAFF_A_EMAIL = 'staffa@hostel.edu';
const STAFF_A_ID = 'staff_staffa_hostel_edu';

const INACTIVE_STAFF_UID = 'staff-inactive-uid';
const INACTIVE_STAFF_EMAIL = 'inactive@hostel.edu';
const INACTIVE_STAFF_ID = 'staff_inactive_hostel_edu';

const STUDENT_A_APPROVED_UID = 'student-a-approved';
const STUDENT_A_APPROVED_EMAIL = 'stu.a.ok@hostel.edu';

const STUDENT_A_PENDING_UID = 'student-a-pending';
const STUDENT_A_PENDING_EMAIL = 'stu.a.pending@hostel.edu';

const STUDENT_A_REJECTED_UID = 'student-a-rejected';
const STUDENT_A_REJECTED_EMAIL = 'stu.a.rej@hostel.edu';

const STUDENT_A_BLOCKED_UID = 'student-a-blocked';
const STUDENT_A_BLOCKED_EMAIL = 'stu.a.blk@hostel.edu';

const STUDENT_A_FRESH_UID = 'student-a-fresh';
const STUDENT_A_FRESH_EMAIL = 'stu.a.fresh@hostel.edu';

const STUDENT_B_PENDING_UID = 'student-b-pending';
const STUDENT_B_PENDING_EMAIL = 'stu.b.pending@hostel.edu';

function chiefACtx() {
  return testEnv.authenticatedContext(CHIEF_A_UID, {
    email: CHIEF_A_EMAIL,
    email_verified: true,
  });
}

function chiefBCtx() {
  return testEnv.authenticatedContext(CHIEF_B_UID, {
    email: CHIEF_B_EMAIL,
    email_verified: true,
  });
}

function staffACtx() {
  return testEnv.authenticatedContext(STAFF_A_UID, {
    email: STAFF_A_EMAIL,
    email_verified: true,
  });
}

function inactiveStaffCtx() {
  return testEnv.authenticatedContext(INACTIVE_STAFF_UID, {
    email: INACTIVE_STAFF_EMAIL,
    email_verified: true,
  });
}

function studentCtx(uid: string, email: string) {
  return testEnv.authenticatedContext(uid, {
    email,
    email_verified: true,
  });
}

async function seedBaseData() {
  await testEnv.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();

    // Blocks registry
    await setDoc(doc(db, 'blocks', 'BLOCK-A'), {
      blockId: 'BLOCK-A',
      name: 'Block A (Boys Hostel)',
      createdByUid: CHIEF_A_UID,
      createdByEmail: CHIEF_A_EMAIL,
      setupCode: 'LEGACY_MIGRATED',
      createdAt: '2026-01-01T00:00:00.000Z',
    });
    await setDoc(doc(db, 'blocks', 'BLOCK-B'), {
      blockId: 'BLOCK-B',
      name: 'Block B (Girls Hostel)',
      createdByUid: CHIEF_B_UID,
      createdByEmail: CHIEF_B_EMAIL,
      setupCode: 'LEGACY_MIGRATED',
      createdAt: '2026-01-01T00:00:00.000Z',
    });

    // Secret setup codes
    await setDoc(doc(db, 'block_setup_codes', 'VALID-SETUP-2026'), {
      active: true,
      label: 'Standard Institutional Block Creation Code',
    });
    await setDoc(doc(db, 'block_setup_codes', 'INACTIVE-SETUP'), {
      active: false,
      label: 'Revoked Code',
    });

    // Hostels
    await setDoc(doc(db, 'hostels', 'JOIN-A-101'), {
      code: 'JOIN-A-101',
      blockId: 'BLOCK-A',
      name: 'Block A (Boys Hostel)',
      active: true,
    });
    await setDoc(doc(db, 'hostels', 'JOIN-B-202'), {
      code: 'JOIN-B-202',
      blockId: 'BLOCK-B',
      name: 'Block B (Girls Hostel)',
      active: true,
    });

    // Authoritative /email_roles
    await setDoc(doc(db, 'email_roles', CHIEF_A_EMAIL), {
      role: 'warden',
      level: 'chief',
      blockId: 'BLOCK-A',
      lockedAt: '2026-01-01T00:00:00.000Z',
    });
    await setDoc(doc(db, 'email_roles', CHIEF_B_EMAIL), {
      role: 'warden',
      level: 'chief',
      blockId: 'BLOCK-B',
      lockedAt: '2026-01-01T00:00:00.000Z',
    });
    await setDoc(doc(db, 'email_roles', STAFF_A_EMAIL), {
      role: 'warden',
      level: 'staff',
      blockId: 'BLOCK-A',
      staffId: STAFF_A_ID,
      lockedAt: '2026-01-01T00:00:00.000Z',
    });
    await setDoc(doc(db, 'email_roles', INACTIVE_STAFF_EMAIL), {
      role: 'warden',
      level: 'staff',
      blockId: 'BLOCK-A',
      staffId: INACTIVE_STAFF_ID,
      lockedAt: '2026-01-01T00:00:00.000Z',
    });

    // Staff directory
    await setDoc(doc(db, 'staff', STAFF_A_ID), {
      id: STAFF_A_ID,
      name: 'Active Caretaker A',
      email: STAFF_A_EMAIL,
      designation: 'Residential Caretaker',
      block: 'Block A',
      blockId: 'BLOCK-A',
      hostelCode: 'JOIN-A-101',
      status: 'active',
      createdAt: '2026-01-01T00:00:00.000Z',
    });
    await setDoc(doc(db, 'staff', INACTIVE_STAFF_ID), {
      id: INACTIVE_STAFF_ID,
      name: 'Deactivated Caretaker A',
      email: INACTIVE_STAFF_EMAIL,
      designation: 'Residential Caretaker',
      block: 'Block A',
      blockId: 'BLOCK-A',
      hostelCode: 'JOIN-A-101',
      status: 'inactive',
      createdAt: '2026-01-01T00:00:00.000Z',
    });

    // Users
    await setDoc(doc(db, 'users', STUDENT_A_APPROVED_UID), {
      uid: STUDENT_A_APPROVED_UID,
      studentId: STUDENT_A_APPROVED_UID,
      name: 'Approved Student A',
      email: STUDENT_A_APPROVED_EMAIL,
      role: 'student',
      room: 'A-101',
      blockId: 'BLOCK-A',
      hostelCode: 'JOIN-A-101',
      approvalStatus: 'approved',
      profileCompleted: true,
    });

    await setDoc(doc(db, 'users', STUDENT_A_PENDING_UID), {
      uid: STUDENT_A_PENDING_UID,
      studentId: STUDENT_A_PENDING_UID,
      name: 'Pending Student A',
      email: STUDENT_A_PENDING_EMAIL,
      role: 'student',
      room: 'A-102',
      blockId: 'BLOCK-A',
      hostelCode: 'JOIN-A-101',
      approvalStatus: 'pending',
      profileCompleted: true,
    });

    await setDoc(doc(db, 'users', STUDENT_A_REJECTED_UID), {
      uid: STUDENT_A_REJECTED_UID,
      studentId: STUDENT_A_REJECTED_UID,
      name: 'Rejected Student A',
      email: STUDENT_A_REJECTED_EMAIL,
      role: 'student',
      room: 'A-103',
      blockId: 'BLOCK-A',
      hostelCode: 'JOIN-A-101',
      approvalStatus: 'rejected',
      profileCompleted: true,
    });

    await setDoc(doc(db, 'users', STUDENT_A_BLOCKED_UID), {
      uid: STUDENT_A_BLOCKED_UID,
      studentId: STUDENT_A_BLOCKED_UID,
      name: 'Blocked Student A',
      email: STUDENT_A_BLOCKED_EMAIL,
      role: 'student',
      room: 'A-104',
      blockId: 'BLOCK-A',
      hostelCode: 'JOIN-A-101',
      approvalStatus: 'blocked',
      profileCompleted: true,
    });

    await setDoc(doc(db, 'users', STUDENT_A_FRESH_UID), {
      uid: STUDENT_A_FRESH_UID,
      studentId: STUDENT_A_FRESH_UID,
      name: 'Fresh Student A',
      email: STUDENT_A_FRESH_EMAIL,
      role: 'student',
      room: 'Unassigned',
      profileCompleted: false,
    });

    await setDoc(doc(db, 'users', STUDENT_B_PENDING_UID), {
      uid: STUDENT_B_PENDING_UID,
      studentId: STUDENT_B_PENDING_UID,
      name: 'Pending Student B',
      email: STUDENT_B_PENDING_EMAIL,
      role: 'student',
      room: 'B-201',
      blockId: 'BLOCK-B',
      hostelCode: 'JOIN-B-202',
      approvalStatus: 'pending',
      profileCompleted: true,
    });

    // Join requests
    await setDoc(doc(db, 'join_requests', `${STUDENT_A_PENDING_UID}_JOIN-A-101`), {
      id: `${STUDENT_A_PENDING_UID}_JOIN-A-101`,
      studentId: STUDENT_A_PENDING_UID,
      studentName: 'Pending Student A',
      room: 'A-102',
      blockId: 'BLOCK-A',
      hostelCode: 'JOIN-A-101',
      status: 'pending',
      createdAt: '2026-01-01T00:00:00.000Z',
    });

    await setDoc(doc(db, 'join_requests', `${STUDENT_B_PENDING_UID}_JOIN-B-202`), {
      id: `${STUDENT_B_PENDING_UID}_JOIN-B-202`,
      studentId: STUDENT_B_PENDING_UID,
      studentName: 'Pending Student B',
      room: 'B-201',
      blockId: 'BLOCK-B',
      hostelCode: 'JOIN-B-202',
      status: 'pending',
      createdAt: '2026-01-01T00:00:00.000Z',
    });

    // Complaints
    await setDoc(doc(db, 'complaints', 'CMP-A1'), {
      id: 'CMP-A1',
      student: 'Approved Student A',
      studentId: STUDENT_A_APPROVED_UID,
      room: 'A-101',
      title: 'Leaking pipe',
      desc: 'Pipe leaks under sink',
      category: 'Plumbing',
      priority: 'Medium',
      status: 'New',
      date: '01 Jan 2026',
      blockId: 'BLOCK-A',
      hostelCode: 'JOIN-A-101',
      createdAt: new Date('2026-01-01T00:00:00.000Z'),
    });

    await setDoc(doc(db, 'complaints', 'CMP-B1'), {
      id: 'CMP-B1',
      student: 'Student B',
      studentId: 'other-student-b',
      room: 'B-201',
      title: 'Broken fan',
      desc: 'Ceiling fan stopped',
      category: 'Electrical',
      priority: 'High',
      status: 'New',
      date: '01 Jan 2026',
      blockId: 'BLOCK-B',
      hostelCode: 'JOIN-B-202',
      createdAt: new Date('2026-01-01T00:00:00.000Z'),
    });

    // System config
    await setDoc(doc(db, 'system_config', 'settings'), {
      secret: 'top-secret',
    });
  });
}

describe('Hostel Grievance Portal Firestore Security Rules (P1, P2, P3)', () => {
  beforeAll(async () => {
    setLogLevel('error');
    const rules = fs.readFileSync(path.resolve(process.cwd(), 'firestore.rules'), 'utf8');
    testEnv = await initializeTestEnvironment({
      projectId: PROJECT_ID,
      firestore: {
        rules,
        host: '127.0.0.1',
        port: 8080,
      },
    });
  });

  afterAll(async () => {
    await testEnv.cleanup();
  });

  beforeEach(async () => {
    await testEnv.clearFirestore();
    await seedBaseData();
  });

  it('1. Chief of A can create and deactivate staff in A, but is denied in B', async () => {
    const dbA = chiefACtx().firestore();

    await assertSucceeds(
      setDoc(doc(dbA, 'staff', 'staff_new_a'), {
        id: 'staff_new_a',
        name: 'New Caretaker A',
        email: 'newa@hostel.edu',
        blockId: 'BLOCK-A',
        hostelCode: 'JOIN-A-101',
        status: 'active',
      })
    );

    await assertSucceeds(
      updateDoc(doc(dbA, 'staff', STAFF_A_ID), { status: 'inactive' })
    );

    await assertFails(
      setDoc(doc(dbA, 'staff', 'staff_new_b'), {
        id: 'staff_new_b',
        name: 'Intruder B',
        email: 'newb@hostel.edu',
        blockId: 'BLOCK-B',
        hostelCode: 'JOIN-B-202',
        status: 'active',
      })
    );
  });

  it('2. Chief of A cannot create email_roles with level "chief" (and can only create "staff" for own block)', async () => {
    const dbA = chiefACtx().firestore();

    await assertFails(
      setDoc(doc(dbA, 'email_roles', 'roguechief@hostel.edu'), {
        role: 'warden',
        level: 'chief',
        blockId: 'BLOCK-A',
        staffId: 'staff_rogue',
        lockedAt: '2026-01-01T00:00:00.000Z',
      })
    );

    await assertFails(
      setDoc(doc(dbA, 'email_roles', 'crossblockstaff@hostel.edu'), {
        role: 'warden',
        level: 'staff',
        blockId: 'BLOCK-B',
        staffId: 'staff_cross',
        lockedAt: '2026-01-01T00:00:00.000Z',
      })
    );

    await assertSucceeds(
      setDoc(doc(dbA, 'email_roles', 'validstaff@hostel.edu'), {
        role: 'warden',
        level: 'staff',
        blockId: 'BLOCK-A',
        staffId: 'staff_validstaff_hostel_edu',
        lockedAt: '2026-01-01T00:00:00.000Z',
      })
    );
  });

  it('3. Active staff of A can read A complaints & join requests, but is denied on B', async () => {
    const dbStaff = staffACtx().firestore();

    await assertSucceeds(getDoc(doc(dbStaff, 'complaints', 'CMP-A1')));
    await assertSucceeds(
      getDoc(doc(dbStaff, 'join_requests', `${STUDENT_A_PENDING_UID}_JOIN-A-101`))
    );

    await assertFails(getDoc(doc(dbStaff, 'complaints', 'CMP-B1')));
    await assertFails(
      getDoc(doc(dbStaff, 'join_requests', `${STUDENT_B_PENDING_UID}_JOIN-B-202`))
    );
  });

  it('4. Active staff of A can update complaint triage fields only, and cannot touch /staff, /hostels, or approve students', async () => {
    const dbStaff = staffACtx().firestore();

    await assertSucceeds(
      updateDoc(doc(dbStaff, 'complaints', 'CMP-A1'), {
        status: 'In Progress',
        priority: 'High',
        assignedTo: 'Plumber Raju',
        wardenNotes: 'Dispatched',
      })
    );

    await assertFails(
      updateDoc(doc(dbStaff, 'complaints', 'CMP-A1'), {
        title: 'Tampered Title',
      })
    );

    await assertFails(
      updateDoc(doc(dbStaff, 'complaints', 'CMP-A1'), {
        studentId: 'someone-else',
      })
    );

    await assertFails(deleteDoc(doc(dbStaff, 'complaints', 'CMP-A1')));

    await assertFails(
      setDoc(doc(dbStaff, 'staff', 'staff_escalate'), {
        id: 'staff_escalate',
        name: 'Rogue',
        email: 'rogue@hostel.edu',
        blockId: 'BLOCK-A',
        status: 'active',
      })
    );

    await assertFails(
      updateDoc(doc(dbStaff, 'hostels', 'JOIN-A-101'), {
        name: 'Hijacked Hostel',
      })
    );

    await assertFails(
      updateDoc(doc(dbStaff, 'users', STUDENT_A_PENDING_UID), {
        approvalStatus: 'approved',
      })
    );
  });

  it('5. Deactivated staff immediately loses all read and write access', async () => {
    const dbInactive = inactiveStaffCtx().firestore();

    await assertFails(getDoc(doc(dbInactive, 'complaints', 'CMP-A1')));
    await assertFails(
      getDoc(doc(dbInactive, 'join_requests', `${STUDENT_A_PENDING_UID}_JOIN-A-101`))
    );
    await assertFails(
      updateDoc(doc(dbInactive, 'complaints', 'CMP-A1'), { status: 'In Progress' })
    );
  });

  it('6. Approved student can create valid complaint, denied for wrong studentId, wrong blockId, non-New status, or extra fields', async () => {
    const dbStu = studentCtx(STUDENT_A_APPROVED_UID, STUDENT_A_APPROVED_EMAIL).firestore();

    await assertSucceeds(
      setDoc(doc(dbStu, 'complaints', 'CMP-NEW-1'), {
        id: 'CMP-NEW-1',
        student: 'Approved Student A',
        studentId: STUDENT_A_APPROVED_UID,
        room: 'A-101',
        title: 'Door latch broken',
        desc: 'Main latch does not lock',
        category: 'Civil',
        priority: 'High',
        status: 'New',
        date: '02 Jan 2026',
        blockId: 'BLOCK-A',
        hostelCode: 'JOIN-A-101',
        createdAt: serverTimestamp(),
      })
    );

    // Wrong studentId
    await assertFails(
      setDoc(doc(dbStu, 'complaints', 'CMP-BAD-1'), {
        id: 'CMP-BAD-1',
        student: 'Impersonator',
        studentId: STUDENT_A_PENDING_UID,
        room: 'A-101',
        title: 'Fake',
        desc: 'Fake',
        category: 'Civil',
        priority: 'Low',
        status: 'New',
        date: '02 Jan 2026',
        blockId: 'BLOCK-A',
        createdAt: serverTimestamp(),
      })
    );

    // Wrong blockId
    await assertFails(
      setDoc(doc(dbStu, 'complaints', 'CMP-BAD-2'), {
        id: 'CMP-BAD-2',
        student: 'Approved Student A',
        studentId: STUDENT_A_APPROVED_UID,
        room: 'A-101',
        title: 'Cross block',
        desc: 'Cross block',
        category: 'Civil',
        priority: 'Low',
        status: 'New',
        date: '02 Jan 2026',
        blockId: 'BLOCK-B',
        createdAt: serverTimestamp(),
      })
    );

    // Status != New
    await assertFails(
      setDoc(doc(dbStu, 'complaints', 'CMP-BAD-3'), {
        id: 'CMP-BAD-3',
        student: 'Approved Student A',
        studentId: STUDENT_A_APPROVED_UID,
        room: 'A-101',
        title: 'Auto resolved',
        desc: 'Auto resolved',
        category: 'Civil',
        priority: 'Low',
        status: 'Resolved',
        date: '02 Jan 2026',
        blockId: 'BLOCK-A',
        createdAt: serverTimestamp(),
      })
    );

    // Extra unknown field
    await assertFails(
      setDoc(doc(dbStu, 'complaints', 'CMP-BAD-4'), {
        id: 'CMP-BAD-4',
        student: 'Approved Student A',
        studentId: STUDENT_A_APPROVED_UID,
        room: 'A-101',
        title: 'Unknown field',
        desc: 'Unknown field',
        category: 'Civil',
        priority: 'Low',
        status: 'New',
        date: '02 Jan 2026',
        blockId: 'BLOCK-A',
        adminOverride: true,
        createdAt: serverTimestamp(),
      })
    );
  });

  it('7. Pending, rejected, or blocked student cannot create complaint', async () => {
    const cases = [
      [STUDENT_A_PENDING_UID, STUDENT_A_PENDING_EMAIL],
      [STUDENT_A_REJECTED_UID, STUDENT_A_REJECTED_EMAIL],
      [STUDENT_A_BLOCKED_UID, STUDENT_A_BLOCKED_EMAIL],
    ] as const;

    for (const [uid, email] of cases) {
      const dbStu = studentCtx(uid, email).firestore();
      await assertFails(
        setDoc(doc(dbStu, 'complaints', `CMP-${uid}`), {
          id: `CMP-${uid}`,
          student: 'Test Student',
          studentId: uid,
          room: 'A-102',
          title: 'Test',
          desc: 'Test desc',
          category: 'Plumbing',
          priority: 'Low',
          status: 'New',
          date: '02 Jan 2026',
          blockId: 'BLOCK-A',
          createdAt: serverTimestamp(),
        })
      );
    }
  });

  it('8. Student cannot update or delete own complaint', async () => {
    const dbStu = studentCtx(STUDENT_A_APPROVED_UID, STUDENT_A_APPROVED_EMAIL).firestore();

    await assertFails(
      updateDoc(doc(dbStu, 'complaints', 'CMP-A1'), { status: 'Resolved' })
    );
    await assertFails(deleteDoc(doc(dbStu, 'complaints', 'CMP-A1')));
  });

  it('9. Student approvalStatus transitions: missing->pending & rejected->pending allowed; blocked/approved/changing-while-pending/self-approving denied', async () => {
    // missing -> pending (allowed)
    const dbFresh = studentCtx(STUDENT_A_FRESH_UID, STUDENT_A_FRESH_EMAIL).firestore();
    await assertSucceeds(
      updateDoc(doc(dbFresh, 'users', STUDENT_A_FRESH_UID), {
        approvalStatus: 'pending',
        blockId: 'BLOCK-A',
        hostelCode: 'JOIN-A-101',
        room: 'A-109',
        profileCompleted: true,
      })
    );

    // rejected -> pending (allowed)
    const dbRejected = studentCtx(STUDENT_A_REJECTED_UID, STUDENT_A_REJECTED_EMAIL).firestore();
    await assertSucceeds(
      updateDoc(doc(dbRejected, 'users', STUDENT_A_REJECTED_UID), {
        approvalStatus: 'pending',
        blockId: 'BLOCK-B',
        hostelCode: 'JOIN-B-202',
      })
    );

    // blocked -> pending (denied)
    const dbBlocked = studentCtx(STUDENT_A_BLOCKED_UID, STUDENT_A_BLOCKED_EMAIL).firestore();
    await assertFails(
      updateDoc(doc(dbBlocked, 'users', STUDENT_A_BLOCKED_UID), {
        approvalStatus: 'pending',
      })
    );

    // approved -> pending (denied)
    const dbApproved = studentCtx(STUDENT_A_APPROVED_UID, STUDENT_A_APPROVED_EMAIL).firestore();
    await assertFails(
      updateDoc(doc(dbApproved, 'users', STUDENT_A_APPROVED_UID), {
        approvalStatus: 'pending',
      })
    );

    // pending -> pending while changing blockId/hostelCode (denied)
    const dbPending = studentCtx(STUDENT_A_PENDING_UID, STUDENT_A_PENDING_EMAIL).firestore();
    await assertFails(
      updateDoc(doc(dbPending, 'users', STUDENT_A_PENDING_UID), {
        approvalStatus: 'pending',
        blockId: 'BLOCK-B',
        hostelCode: 'JOIN-B-202',
      })
    );

    // self-approving any -> approved (denied)
    await assertFails(
      updateDoc(doc(dbPending, 'users', STUDENT_A_PENDING_UID), {
        approvalStatus: 'approved',
      })
    );
  });

  it('10. Student can create join_requests only with id uid_hostelCode, status pending, matching blockId, and when not blocked', async () => {
    const dbFresh = studentCtx(STUDENT_A_FRESH_UID, STUDENT_A_FRESH_EMAIL).firestore();

    // Valid
    await assertSucceeds(
      setDoc(doc(dbFresh, 'join_requests', `${STUDENT_A_FRESH_UID}_JOIN-A-101`), {
        id: `${STUDENT_A_FRESH_UID}_JOIN-A-101`,
        studentId: STUDENT_A_FRESH_UID,
        studentName: 'Fresh Student A',
        hostelCode: 'JOIN-A-101',
        blockId: 'BLOCK-A',
        status: 'pending',
      })
    );

    // Wrong doc ID
    await assertFails(
      setDoc(doc(dbFresh, 'join_requests', 'arbitrary_id'), {
        id: 'arbitrary_id',
        studentId: STUDENT_A_FRESH_UID,
        hostelCode: 'JOIN-A-101',
        blockId: 'BLOCK-A',
        status: 'pending',
      })
    );

    // Wrong blockId
    await assertFails(
      setDoc(doc(dbFresh, 'join_requests', `${STUDENT_A_FRESH_UID}_JOIN-B-202`), {
        id: `${STUDENT_A_FRESH_UID}_JOIN-B-202`,
        studentId: STUDENT_A_FRESH_UID,
        hostelCode: 'JOIN-B-202',
        blockId: 'BLOCK-A',
        status: 'pending',
      })
    );

    // Wrong status
    await assertFails(
      setDoc(doc(dbFresh, 'join_requests', `${STUDENT_A_FRESH_UID}_JOIN-B-202`), {
        id: `${STUDENT_A_FRESH_UID}_JOIN-B-202`,
        studentId: STUDENT_A_FRESH_UID,
        hostelCode: 'JOIN-B-202',
        blockId: 'BLOCK-B',
        status: 'approved',
      })
    );

    // Blocked student creating join request -> denied
    const dbBlocked = studentCtx(STUDENT_A_BLOCKED_UID, STUDENT_A_BLOCKED_EMAIL).firestore();
    await assertFails(
      setDoc(doc(dbBlocked, 'join_requests', `${STUDENT_A_BLOCKED_UID}_JOIN-B-202`), {
        id: `${STUDENT_A_BLOCKED_UID}_JOIN-B-202`,
        studentId: STUDENT_A_BLOCKED_UID,
        hostelCode: 'JOIN-B-202',
        blockId: 'BLOCK-B',
        status: 'pending',
      })
    );
  });

  it('11. Chief of A can approve/reject/block/unblock student of A, denied on B, and staff of A denied', async () => {
    const dbChiefA = chiefACtx().firestore();
    const dbStaffA = staffACtx().firestore();

    // Chief A approves pending student of A -> allowed
    await assertSucceeds(
      updateDoc(doc(dbChiefA, 'users', STUDENT_A_PENDING_UID), {
        approvalStatus: 'approved',
        blockId: 'BLOCK-A',
        hostelCode: 'JOIN-A-101',
      })
    );

    // Chief A blocks approved student of A -> allowed
    await assertSucceeds(
      updateDoc(doc(dbChiefA, 'users', STUDENT_A_APPROVED_UID), {
        approvalStatus: 'blocked',
        blockedReason: 'Rule violation',
      })
    );

    // Chief A unblocks blocked student of A (blocked -> approved) -> allowed
    await assertSucceeds(
      updateDoc(doc(dbChiefA, 'users', STUDENT_A_BLOCKED_UID), {
        approvalStatus: 'approved',
        blockedReason: '',
      })
    );

    // Chief A rejects/blocks rejected student of A (rejected -> blocked) -> allowed
    await assertSucceeds(
      updateDoc(doc(dbChiefA, 'users', STUDENT_A_REJECTED_UID), {
        approvalStatus: 'blocked',
        blockedReason: 'Repeated invalid requests',
      })
    );

    // Chief A trying to approve student of B -> denied
    await assertFails(
      updateDoc(doc(dbChiefA, 'users', STUDENT_B_PENDING_UID), {
        approvalStatus: 'approved',
        blockId: 'BLOCK-A',
        hostelCode: 'JOIN-B-202',
      })
    );

    // Chief B can approve student of B -> allowed
    const dbChiefB = chiefBCtx().firestore();
    await assertSucceeds(
      updateDoc(doc(dbChiefB, 'users', STUDENT_B_PENDING_UID), {
        approvalStatus: 'approved',
        blockId: 'BLOCK-B',
        hostelCode: 'JOIN-B-202',
      })
    );

    // Active staff A cannot block or approve student in A -> denied
    await assertFails(
      updateDoc(doc(dbStaffA, 'users', STUDENT_A_APPROVED_UID), {
        approvalStatus: 'blocked',
      })
    );
  });

  it('12. Unauthenticated user or demo user without auth is denied on all collections', async () => {
    const unauthDb = testEnv.unauthenticatedContext().firestore();

    await assertFails(getDoc(doc(unauthDb, 'complaints', 'CMP-A1')));
    await assertFails(getDoc(doc(unauthDb, 'users', STUDENT_A_APPROVED_UID)));
    await assertFails(getDoc(doc(unauthDb, 'staff', STAFF_A_ID)));
    await assertFails(getDoc(doc(unauthDb, 'email_roles', CHIEF_A_EMAIL)));
    await assertFails(getDoc(doc(unauthDb, 'hostels', 'JOIN-A-101')));
    await assertFails(getDoc(doc(unauthDb, 'system_config', 'settings')));
    await assertFails(
      setDoc(doc(unauthDb, 'complaints', 'demo_cmp'), {
        id: 'demo_cmp',
        studentId: 'demo_student',
        blockId: 'BLOCK-A',
        status: 'New',
      })
    );
    await assertFails(
      setDoc(doc(unauthDb, 'email_roles', 'demo_warden@demo.com'), {
        role: 'warden',
        level: 'chief',
        blockId: 'BLOCK-A',
        lockedAt: '2026-01-01T00:00:00.000Z',
      })
    );
  });

  it('13. Brand-new verified Google user with active setup code can atomically create their own block & Chief Warden account', async () => {
    const newUid = 'new-warden-uid';
    const newEmail = 'newwarden@hostel.edu';
    const dbNew = testEnv
      .authenticatedContext(newUid, {
        email: newEmail,
        email_verified: true,
      })
      .firestore();

    const batch = writeBatch(dbNew);
    batch.set(doc(dbNew, 'blocks', 'BLK-NORTH01'), {
      blockId: 'BLK-NORTH01',
      name: 'North Wing Block',
      createdByUid: newUid,
      createdByEmail: newEmail,
      setupCode: 'VALID-SETUP-2026',
      createdAt: '2026-02-01T00:00:00.000Z',
    });
    batch.set(doc(dbNew, 'email_roles', newEmail), {
      role: 'warden',
      level: 'chief',
      blockId: 'BLK-NORTH01',
      hostelCode: 'NORTH-901',
      setupCode: 'VALID-SETUP-2026',
      lockedAt: '2026-02-01T00:00:00.000Z',
    });
    batch.set(doc(dbNew, 'hostels', 'NORTH-901'), {
      code: 'NORTH-901',
      blockId: 'BLK-NORTH01',
      name: 'North Wing Block',
      active: true,
      wardenId: newUid,
      wardenName: 'Dr. Mehta',
      wardenEmail: newEmail,
      createdAt: '2026-02-01T00:00:00.000Z',
      updatedAt: '2026-02-01T00:00:00.000Z',
    });
    batch.set(doc(dbNew, 'users', newUid), {
      uid: newUid,
      role: 'warden',
      name: 'Dr. Mehta',
      email: newEmail,
      block: 'North Wing Block',
      blockId: 'BLK-NORTH01',
      hostelCode: 'NORTH-901',
      hostelName: 'North Wing Block',
      designation: 'Chief Hostel Warden',
      profileCompleted: true,
      updatedAt: '2026-02-01T00:00:00.000Z',
    });

    await assertSucceeds(batch.commit());

    // Newly minted Chief can read own block & add staff in own block
    await assertSucceeds(getDoc(doc(dbNew, 'blocks', 'BLK-NORTH01')));
    await assertSucceeds(
      setDoc(doc(dbNew, 'staff', 'staff_north_1'), {
        id: 'staff_north_1',
        name: 'North Caretaker',
        email: 'northstaff@hostel.edu',
        blockId: 'BLK-NORTH01',
        hostelCode: 'NORTH-901',
        status: 'active',
      })
    );

    // Still strictly blocked from touching Block A
    await assertFails(getDoc(doc(dbNew, 'complaints', 'CMP-A1')));
    await assertFails(getDoc(doc(dbNew, 'blocks', 'BLOCK-A')));
  });

  it('14. /block_setup_codes is never client-readable, and missing, wrong, or inactive setup codes fail onboarding', async () => {
    const newUid = 'new-warden-badcode';
    const newEmail = 'badcode@hostel.edu';
    const dbNew = testEnv
      .authenticatedContext(newUid, {
        email: newEmail,
        email_verified: true,
      })
      .firestore();

    // Cannot read setup code doc directly
    await assertFails(getDoc(doc(dbNew, 'block_setup_codes', 'VALID-SETUP-2026')));

    const tryOnboardWithCode = async (setupCode: string, blockId: string, joinCode: string) => {
      const batch = writeBatch(dbNew);
      batch.set(doc(dbNew, 'blocks', blockId), {
        blockId,
        name: 'Rogue Block',
        createdByUid: newUid,
        createdByEmail: newEmail,
        setupCode,
        createdAt: '2026-02-01T00:00:00.000Z',
      });
      batch.set(doc(dbNew, 'email_roles', newEmail), {
        role: 'warden',
        level: 'chief',
        blockId,
        hostelCode: joinCode,
        setupCode,
        lockedAt: '2026-02-01T00:00:00.000Z',
      });
      batch.set(doc(dbNew, 'hostels', joinCode), {
        code: joinCode,
        blockId,
        name: 'Rogue Block',
        active: true,
      });
      batch.set(doc(dbNew, 'users', newUid), {
        uid: newUid,
        role: 'warden',
        name: 'Rogue User',
        email: newEmail,
        blockId,
        hostelCode: joinCode,
      });
      return batch.commit();
    };

    // Wrong code -> fail
    await assertFails(tryOnboardWithCode('WRONG-CODE-999', 'BLK-BAD1', 'BAD-JOIN-1'));

    // Inactive/revoked code -> fail
    await assertFails(tryOnboardWithCode('INACTIVE-SETUP', 'BLK-BAD2', 'BAD-JOIN-2'));

    // Cannot write email_roles directly without creating /blocks doc
    await assertFails(
      setDoc(doc(dbNew, 'email_roles', newEmail), {
        role: 'warden',
        level: 'chief',
        blockId: 'BLK-NOBLOCK',
        hostelCode: 'NO-BLOCK-1',
        setupCode: 'VALID-SETUP-2026',
        lockedAt: '2026-02-01T00:00:00.000Z',
      })
    );
  });

  it('15. Valid setup code still blocks hijacking existing blockId, overwriting existing join code, or upgrading an existing student', async () => {
    const newUid = 'attacker-new-uid';
    const newEmail = 'attacker@hostel.edu';
    const dbAttacker = testEnv
      .authenticatedContext(newUid, {
        email: newEmail,
        email_verified: true,
      })
      .firestore();

    // Attacker tries to claim existing BLOCK-A with valid setup code -> fail
    const hijackBlockBatch = writeBatch(dbAttacker);
    hijackBlockBatch.set(doc(dbAttacker, 'blocks', 'BLOCK-A'), {
      blockId: 'BLOCK-A',
      name: 'Hijacked Block A',
      createdByUid: newUid,
      createdByEmail: newEmail,
      setupCode: 'VALID-SETUP-2026',
      createdAt: '2026-02-01T00:00:00.000Z',
    });
    hijackBlockBatch.set(doc(dbAttacker, 'email_roles', newEmail), {
      role: 'warden',
      level: 'chief',
      blockId: 'BLOCK-A',
      hostelCode: 'HIJACK-A',
      setupCode: 'VALID-SETUP-2026',
      lockedAt: '2026-02-01T00:00:00.000Z',
    });
    hijackBlockBatch.set(doc(dbAttacker, 'hostels', 'HIJACK-A'), {
      code: 'HIJACK-A',
      blockId: 'BLOCK-A',
      name: 'Hijacked Block A',
      active: true,
    });
    hijackBlockBatch.set(doc(dbAttacker, 'users', newUid), {
      uid: newUid,
      role: 'warden',
      name: 'Hijacker',
      email: newEmail,
      blockId: 'BLOCK-A',
      hostelCode: 'HIJACK-A',
    });
    await assertFails(hijackBlockBatch.commit());

    // Attacker tries to overwrite existing join code JOIN-A-101 for a new block -> fail
    const hijackJoinBatch = writeBatch(dbAttacker);
    hijackJoinBatch.set(doc(dbAttacker, 'blocks', 'BLK-ROGUE-JOIN'), {
      blockId: 'BLK-ROGUE-JOIN',
      name: 'Rogue Join Block',
      createdByUid: newUid,
      createdByEmail: newEmail,
      setupCode: 'VALID-SETUP-2026',
      createdAt: '2026-02-01T00:00:00.000Z',
    });
    hijackJoinBatch.set(doc(dbAttacker, 'email_roles', newEmail), {
      role: 'warden',
      level: 'chief',
      blockId: 'BLK-ROGUE-JOIN',
      hostelCode: 'JOIN-A-101',
      setupCode: 'VALID-SETUP-2026',
      lockedAt: '2026-02-01T00:00:00.000Z',
    });
    hijackJoinBatch.set(doc(dbAttacker, 'hostels', 'JOIN-A-101'), {
      code: 'JOIN-A-101',
      blockId: 'BLK-ROGUE-JOIN',
      name: 'Overwritten Hostel A',
      active: true,
    });
    hijackJoinBatch.set(doc(dbAttacker, 'users', newUid), {
      uid: newUid,
      role: 'warden',
      name: 'Hijacker',
      email: newEmail,
      blockId: 'BLK-ROGUE-JOIN',
      hostelCode: 'JOIN-A-101',
    });
    await assertFails(hijackJoinBatch.commit());

    // Existing approved student tries to use valid setup code to become Chief of a new block -> fail
    const dbStudent = studentCtx(STUDENT_A_APPROVED_UID, STUDENT_A_APPROVED_EMAIL).firestore();
    const studentUpgradeBatch = writeBatch(dbStudent);
    studentUpgradeBatch.set(doc(dbStudent, 'blocks', 'BLK-STUDENT-ESC'), {
      blockId: 'BLK-STUDENT-ESC',
      name: 'Student Fake Block',
      createdByUid: STUDENT_A_APPROVED_UID,
      createdByEmail: STUDENT_A_APPROVED_EMAIL,
      setupCode: 'VALID-SETUP-2026',
      createdAt: '2026-02-01T00:00:00.000Z',
    });
    studentUpgradeBatch.set(doc(dbStudent, 'email_roles', STUDENT_A_APPROVED_EMAIL), {
      role: 'warden',
      level: 'chief',
      blockId: 'BLK-STUDENT-ESC',
      hostelCode: 'STU-FAKE-1',
      setupCode: 'VALID-SETUP-2026',
      lockedAt: '2026-02-01T00:00:00.000Z',
    });
    await assertFails(studentUpgradeBatch.commit());
  });

  it('16. Brand-new verified Google user succeeds with built-in Master Code without any /block_setup_codes doc', async () => {
    const newUid = 'master-code-warden-uid';
    const newEmail = 'masterwarden@hostel.edu';
    const dbNew = testEnv
      .authenticatedContext(newUid, {
        email: newEmail,
        email_verified: true,
      })
      .firestore();

    const batch = writeBatch(dbNew);
    batch.set(doc(dbNew, 'blocks', 'BLK-MASTER01'), {
      blockId: 'BLK-MASTER01',
      name: 'East Wing Block',
      createdByUid: newUid,
      createdByEmail: newEmail,
      setupCode: 'WARDEN-SECURE-2026',
      createdAt: '2026-02-01T00:00:00.000Z',
    });
    batch.set(doc(dbNew, 'email_roles', newEmail), {
      role: 'warden',
      level: 'chief',
      blockId: 'BLK-MASTER01',
      hostelCode: 'EAST-401',
      setupCode: 'WARDEN-SECURE-2026',
      lockedAt: '2026-02-01T00:00:00.000Z',
    });
    batch.set(doc(dbNew, 'hostels', 'EAST-401'), {
      code: 'EAST-401',
      blockId: 'BLK-MASTER01',
      name: 'East Wing Block',
      active: true,
      wardenId: newUid,
      wardenName: 'Master Warden',
      wardenEmail: newEmail,
      createdAt: '2026-02-01T00:00:00.000Z',
      updatedAt: '2026-02-01T00:00:00.000Z',
    });
    batch.set(doc(dbNew, 'users', newUid), {
      uid: newUid,
      role: 'warden',
      name: 'Master Warden',
      email: newEmail,
      block: 'East Wing Block',
      blockId: 'BLK-MASTER01',
      hostelCode: 'EAST-401',
      hostelName: 'East Wing Block',
      designation: 'Chief Hostel Warden',
      profileCompleted: true,
      updatedAt: '2026-02-01T00:00:00.000Z',
    });

    await assertSucceeds(batch.commit());
    await assertSucceeds(getDoc(doc(dbNew, 'blocks', 'BLK-MASTER01')));
    await assertFails(getDoc(doc(dbNew, 'complaints', 'CMP-A1')));
  });

  it('17. Existing /users warden missing /email_roles links strictly with Master Code; wrong code, cross-block hijack, and student escalation fail', async () => {
    const legacyWithBlockUid = 'legacy-warden-with-block';
    const legacyWithBlockEmail = 'legacy.block@hostel.edu';
    const legacyNoBlockUid = 'legacy-warden-no-block';
    const legacyNoBlockEmail = 'legacy.noblock@hostel.edu';

    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      const adminDb = ctx.firestore();
      await setDoc(doc(adminDb, 'users', legacyWithBlockUid), {
        uid: legacyWithBlockUid,
        role: 'warden',
        name: 'Legacy Warden A',
        email: legacyWithBlockEmail,
        block: 'Block A (Boys Hostel)',
        blockId: 'BLOCK-A',
        hostelCode: 'JOIN-A-101',
        profileCompleted: true,
      });
      await setDoc(doc(adminDb, 'users', legacyNoBlockUid), {
        uid: legacyNoBlockUid,
        role: 'warden',
        name: 'Legacy Warden Unassigned',
        email: legacyNoBlockEmail,
        profileCompleted: false,
      });
    });

    const dbLegacyWithBlock = testEnv
      .authenticatedContext(legacyWithBlockUid, {
        email: legacyWithBlockEmail,
        email_verified: true,
      })
      .firestore();

    // Wrong Master Code -> fail
    const wrongCodeBatch = writeBatch(dbLegacyWithBlock);
    wrongCodeBatch.set(doc(dbLegacyWithBlock, 'email_roles', legacyWithBlockEmail), {
      role: 'warden',
      level: 'chief',
      blockId: 'BLOCK-A',
      hostelCode: 'JOIN-A-101',
      setupCode: 'WRONG-MASTER-CODE',
      lockedAt: '2026-02-01T00:00:00.000Z',
    });
    await assertFails(wrongCodeBatch.commit());

    // Cross-block hijack (BLOCK-A warden trying to claim BLOCK-B) -> fail
    const hijackOtherBlockBatch = writeBatch(dbLegacyWithBlock);
    hijackOtherBlockBatch.set(doc(dbLegacyWithBlock, 'email_roles', legacyWithBlockEmail), {
      role: 'warden',
      level: 'chief',
      blockId: 'BLOCK-B',
      hostelCode: 'JOIN-B-202',
      setupCode: 'WARDEN-SECURE-2026',
      lockedAt: '2026-02-01T00:00:00.000Z',
    });
    await assertFails(hijackOtherBlockBatch.commit());

    // Valid Case 2a: links strictly to own BLOCK-A with built-in Master Code -> succeed
    const validLinkBatch = writeBatch(dbLegacyWithBlock);
    validLinkBatch.set(doc(dbLegacyWithBlock, 'email_roles', legacyWithBlockEmail), {
      role: 'warden',
      level: 'chief',
      blockId: 'BLOCK-A',
      hostelCode: 'JOIN-A-101',
      setupCode: 'WARDEN-SECURE-2026',
      lockedAt: '2026-02-01T00:00:00.000Z',
    });
    validLinkBatch.update(doc(dbLegacyWithBlock, 'users', legacyWithBlockUid), {
      name: 'Legacy Warden A',
      block: 'Block A (Boys Hostel)',
      hostelCode: 'JOIN-A-101',
      hostelName: 'Block A (Boys Hostel)',
      designation: 'Chief Hostel Warden',
      profileCompleted: true,
      updatedAt: '2026-02-01T00:00:00.000Z',
    });
    await assertSucceeds(validLinkBatch.commit());

    // Valid Case 2b: legacy warden without blockId claims a brand-new block with built-in Master Code -> succeed
    const dbLegacyNoBlock = testEnv
      .authenticatedContext(legacyNoBlockUid, {
        email: legacyNoBlockEmail,
        email_verified: true,
      })
      .firestore();

    const validNoBlockBatch = writeBatch(dbLegacyNoBlock);
    validNoBlockBatch.set(doc(dbLegacyNoBlock, 'blocks', 'BLK-LEGACY99'), {
      blockId: 'BLK-LEGACY99',
      name: 'West Wing Block',
      createdByUid: legacyNoBlockUid,
      createdByEmail: legacyNoBlockEmail,
      setupCode: 'WARDEN-SECURE-2026',
      createdAt: '2026-02-01T00:00:00.000Z',
    });
    validNoBlockBatch.set(doc(dbLegacyNoBlock, 'email_roles', legacyNoBlockEmail), {
      role: 'warden',
      level: 'chief',
      blockId: 'BLK-LEGACY99',
      hostelCode: 'WEST-999',
      setupCode: 'WARDEN-SECURE-2026',
      lockedAt: '2026-02-01T00:00:00.000Z',
    });
    validNoBlockBatch.set(doc(dbLegacyNoBlock, 'hostels', 'WEST-999'), {
      code: 'WEST-999',
      blockId: 'BLK-LEGACY99',
      name: 'West Wing Block',
      active: true,
      wardenId: legacyNoBlockUid,
      wardenName: 'Legacy Warden Unassigned',
      wardenEmail: legacyNoBlockEmail,
      createdAt: '2026-02-01T00:00:00.000Z',
      updatedAt: '2026-02-01T00:00:00.000Z',
    });
    validNoBlockBatch.update(doc(dbLegacyNoBlock, 'users', legacyNoBlockUid), {
      name: 'Legacy Warden Unassigned',
      block: 'West Wing Block',
      blockId: 'BLK-LEGACY99',
      hostelCode: 'WEST-999',
      hostelName: 'West Wing Block',
      designation: 'Chief Hostel Warden',
      profileCompleted: true,
      updatedAt: '2026-02-01T00:00:00.000Z',
    });
    await assertSucceeds(validNoBlockBatch.commit());

    // Valid 2-step Case 2b with lowercase Master Code: Step 1 (blocks + email_roles), Step 2 (hostels + users blockId init)
    const legacyTwoStepUid = 'legacy-warden-twostep';
    const legacyTwoStepEmail = 'legacy.twostep@hostel.edu';
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), 'users', legacyTwoStepUid), {
        uid: legacyTwoStepUid,
        role: 'warden',
        name: 'Hostel Warden',
        email: legacyTwoStepEmail,
        block: 'Block A (Boys Hostel)',
        profileCompleted: false,
      });
    });

    const dbTwoStep = testEnv
      .authenticatedContext(legacyTwoStepUid, {
        email: legacyTwoStepEmail,
        email_verified: true,
      })
      .firestore();

    const step1Batch = writeBatch(dbTwoStep);
    step1Batch.set(doc(dbTwoStep, 'blocks', 'BLK-TWOSTEP1'), {
      blockId: 'BLK-TWOSTEP1',
      name: 'Block A (Boys Hostel)',
      createdByUid: legacyTwoStepUid,
      createdByEmail: legacyTwoStepEmail,
      setupCode: 'warden-secure-2026',
      createdAt: '2026-02-01T00:00:00.000Z',
    });
    step1Batch.set(doc(dbTwoStep, 'email_roles', legacyTwoStepEmail), {
      role: 'warden',
      level: 'chief',
      blockId: 'BLK-TWOSTEP1',
      hostelCode: 'BLOCK-GM66762',
      setupCode: 'warden-secure-2026',
      lockedAt: '2026-02-01T00:00:00.000Z',
    });
    await assertSucceeds(step1Batch.commit());

    const step2Batch = writeBatch(dbTwoStep);
    step2Batch.set(doc(dbTwoStep, 'hostels', 'BLOCK-GM66762'), {
      code: 'BLOCK-GM66762',
      blockId: 'BLK-TWOSTEP1',
      name: 'Block A (Boys Hostel)',
      active: true,
      wardenId: legacyTwoStepUid,
      wardenName: 'Hostel Warden',
      wardenEmail: legacyTwoStepEmail,
      createdAt: '2026-02-01T00:00:00.000Z',
      updatedAt: '2026-02-01T00:00:00.000Z',
    });
    step2Batch.update(doc(dbTwoStep, 'users', legacyTwoStepUid), {
      name: 'Hostel Warden',
      block: 'Block A (Boys Hostel)',
      blockId: 'BLK-TWOSTEP1',
      hostelCode: 'BLOCK-GM66762',
      hostelName: 'Block A (Boys Hostel)',
      designation: 'Chief Hostel Warden',
      profileCompleted: true,
      updatedAt: '2026-02-01T00:00:00.000Z',
    });
    await assertSucceeds(step2Batch.commit());

    // Once blockId is initialized, Chief still cannot mutate blockId to another block -> fail
    await assertFails(
      updateDoc(doc(dbTwoStep, 'users', legacyTwoStepUid), {
        blockId: 'BLOCK-A',
      })
    );

    // Student with built-in Master Code still cannot link/escalate to warden -> fail
    const dbStudent = studentCtx(STUDENT_A_APPROVED_UID, STUDENT_A_APPROVED_EMAIL).firestore();
    await assertFails(
      setDoc(doc(dbStudent, 'email_roles', STUDENT_A_APPROVED_EMAIL), {
        role: 'warden',
        level: 'chief',
        blockId: 'BLOCK-A',
        hostelCode: 'JOIN-A-101',
        setupCode: 'WARDEN-SECURE-2026',
        lockedAt: '2026-02-01T00:00:00.000Z',
      })
    );
  });

  it('18. Legacy approved student missing blockId on /users can create complaints for their hostelCode blockId only', async () => {
    const legacyStuUid = 'legacy-student-approved';
    const legacyStuEmail = 'legacy.student@hostel.edu';

    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      const adminDb = ctx.firestore();
      await setDoc(doc(adminDb, 'users', legacyStuUid), {
        uid: legacyStuUid,
        studentId: legacyStuUid,
        name: 'Legacy Approved Student',
        email: legacyStuEmail,
        role: 'student',
        room: 'A-205',
        hostelCode: 'JOIN-A-101',
        approvalStatus: 'approved',
        profileCompleted: true,
      });
    });

    const dbLegacyStu = studentCtx(legacyStuUid, legacyStuEmail).firestore();

    // Matches /hostels/JOIN-A-101.blockId ('BLOCK-A') -> succeed
    await assertSucceeds(
      setDoc(doc(dbLegacyStu, 'complaints', 'CMP-LEG-OK'), {
        id: 'CMP-LEG-OK',
        student: 'Legacy Approved Student',
        studentId: legacyStuUid,
        room: 'A-205',
        title: 'Window latch stuck',
        desc: 'Cannot close window properly',
        category: 'Maintenance',
        priority: 'Medium',
        status: 'New',
        date: '02 Feb 2026',
        blockId: 'BLOCK-A',
        hostelCode: 'JOIN-A-101',
        createdAt: serverTimestamp(),
      })
    );

    // Trying to submit to BLOCK-B -> fail
    await assertFails(
      setDoc(doc(dbLegacyStu, 'complaints', 'CMP-LEG-BAD'), {
        id: 'CMP-LEG-BAD',
        student: 'Legacy Approved Student',
        studentId: legacyStuUid,
        room: 'A-205',
        title: 'Cross block spoof',
        desc: 'Should be rejected',
        category: 'Maintenance',
        priority: 'Low',
        status: 'New',
        date: '02 Feb 2026',
        blockId: 'BLOCK-B',
        hostelCode: 'JOIN-A-101',
        createdAt: serverTimestamp(),
      })
    );
  });
});
