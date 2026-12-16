import { Complaint, StudentUser, WardenUser } from '../types';
import { doc, getDoc, setDoc, serverTimestamp, getDocs, collection } from 'firebase/firestore';
import { db } from '../firebase';

export interface DemoAccountItem {
  id: string;
  name: string;
  role: 'student' | 'warden';
  roleLabel: string;
  badge: string;
  description: string;
  user: StudentUser | WardenUser;
}

export const DEMO_ACCOUNTS: DemoAccountItem[] = [
  {
    id: 'demo_warden_vance',
    name: 'Arun Ku. Mohanty',
    role: 'warden',
    roleLabel: 'Chief Hostel Warden',
    badge: 'Admin',
    description: 'Full administrative access, code rotation, and live TV kiosk',
    user: {
      id: 'demo_warden_vance',
      name: 'Arun Ku. Mohanty',
      email: 'demo.warden@hostel.edu',
      role: 'warden',
      designation: 'Chief Hostel Warden',
      block: 'Block A (Boys Hostel)',
      blockId: 'BLOCK-A',
      level: 'chief',
      hostelCode: 'BLOCK-A',
      hostelName: 'Block A (Boys Hostel)',
      phone: '+91 98765 43210',
      profileCompleted: true,
    },
  },
  {
    id: 'demo_staff_suresh',
    name: 'Suresh Caretaker',
    role: 'warden',
    roleLabel: 'Maintenance Supervisor',
    badge: 'Sub-Staff',
    description: 'Assistant warden & maintenance technician dispatch',
    user: {
      id: 'demo_staff_suresh',
      name: 'Suresh Caretaker',
      email: 'demo.caretaker@hostel.edu',
      role: 'warden',
      designation: 'Hostel Maintenance Supervisor',
      block: 'Block A (Boys Hostel)',
      blockId: 'BLOCK-A',
      level: 'staff',
      hostelCode: 'BLOCK-A',
      hostelName: 'Block A (Boys Hostel)',
      phone: '+91 98765 12345',
      profileCompleted: true,
      isSubStaff: true,
      staffId: 'staff_demo_01',
      duties: 'Electrical, Plumbing & Emergency Maintenance Dispatch',
    },
  },
  {
    id: 'demo_student_arun',
    name: 'Arun Kumar',
    role: 'student',
    roleLabel: 'Resident (Approved)',
    badge: 'Resident',
    description: 'Room A-204 resident with active maintenance tickets',
    user: {
      id: 'demo_student_arun',
      name: 'Arun Kumar',
      email: 'demo.student@hostel.edu',
      role: 'student',
      room: 'A-204',
      rollNo: 'CS2026-042',
      course: 'B.Tech Computer Science',
      block: 'Block A (Boys Hostel)',
      blockId: 'BLOCK-A',
      hostelCode: 'BLOCK-A',
      hostelName: 'Block A (Boys Hostel)',
      phone: '+91 91234 56789',
      profileCompleted: true,
      approvalStatus: 'approved',
    },
  },
  {
    id: 'demo_student_priya',
    name: 'Priya Sharma',
    role: 'student',
    roleLabel: 'Resident (Under Preview)',
    badge: 'Pending',
    description: 'Room B-105 resident awaiting Chief Warden approval',
    user: {
      id: 'demo_student_priya',
      name: 'Priya Sharma',
      email: 'demo.priya@hostel.edu',
      role: 'student',
      room: 'B-105',
      rollNo: 'EE2026-088',
      course: 'B.Tech Electrical',
      block: 'Block A (Boys Hostel)',
      blockId: 'BLOCK-A',
      hostelCode: 'BLOCK-A',
      hostelName: 'Block A (Boys Hostel)',
      phone: '+91 92345 67890',
      profileCompleted: true,
      approvalStatus: 'pending',
      joinRequestedAt: new Date().toISOString(),
    },
  },
];

export const DEMO_COMPLAINTS: Complaint[] = [
  {
    id: 'HC-2026-001',
    student: 'Arun Kumar',
    studentId: 'demo_student_arun',
    room: 'A-204',
    title: 'Bathroom tap leaking constantly & flooding floor',
    desc: 'The main washroom cold-water faucet in room A-204 has a worn washer and leaks continuously, causing puddles near the door.',
    category: 'Plumbing',
    priority: 'High',
    status: 'Pending',
    date: 'Today',
    hostelCode: 'BLOCK-A',
    hostelName: 'Block A (Boys Hostel)',
    block: 'Block A (Boys Hostel)',
    wardenNotes: 'Plumber notified. Awaiting morning inspection.',
  },
  {
    id: 'HC-2026-002',
    student: 'Rahul S',
    studentId: 'demo_student_rahul',
    room: 'B-112',
    title: 'Ceiling tube light sparking and flickering',
    desc: 'The starter on the central ceiling LED/tube fixture is making buzzing noises and sparked when switched on.',
    category: 'Electrical',
    priority: 'Medium',
    status: 'In Progress',
    date: 'Today',
    assignedTo: 'Electrician Suresh',
    hostelCode: 'BLOCK-A',
    hostelName: 'Block A (Boys Hostel)',
    block: 'Block A (Boys Hostel)',
    wardenNotes: 'Replacement choke and LED baton issued.',
  },
  {
    id: 'HC-2026-003',
    student: 'Karan Patel',
    studentId: 'demo_student_karan',
    room: 'B-215',
    title: 'Wi-Fi access point dead in 2nd floor corridor',
    desc: 'Ceiling AP near room B-215 has no power light and resident laptops cannot connect to the campus intranet network.',
    category: 'Wi-Fi / Internet',
    priority: 'High',
    status: 'New',
    date: 'Yesterday',
    hostelCode: 'BLOCK-A',
    hostelName: 'Block A (Boys Hostel)',
    block: 'Block A (Boys Hostel)',
  },
  {
    id: 'HC-2026-004',
    student: 'Adil M',
    studentId: 'demo_student_adil',
    room: 'Ground Floor Dining',
    title: 'RO drinking water cooler running dry & warm',
    desc: 'The commercial water chiller in the mess lobby is dispensing room-temperature water during peak lunch hours.',
    category: 'Water Supply',
    priority: 'High',
    status: 'In Progress',
    date: 'Yesterday',
    assignedTo: 'Water Tech Mohan',
    hostelCode: 'BLOCK-A',
    hostelName: 'Block A (Boys Hostel)',
    block: 'Block A (Boys Hostel)',
    wardenNotes: 'Compressor refrigerant recharge scheduled.',
  },
  {
    id: 'HC-2026-005',
    student: 'Pooja Verma',
    studentId: 'demo_student_pooja',
    room: 'D-202',
    title: 'Study desk wooden chair backrest wobbling',
    desc: 'The joint screws on the wooden study chair are stripped and need tightening or carpentry re-fixing.',
    category: 'Furniture',
    priority: 'Low',
    status: 'New',
    date: '2 days ago',
    hostelCode: 'BLOCK-A',
    hostelName: 'Block A (Boys Hostel)',
    block: 'Block A (Boys Hostel)',
  },
  {
    id: 'HC-2026-006',
    student: 'Vishnu R',
    studentId: 'demo_student_vishnu',
    room: 'A-301',
    title: 'Corridor dust accumulation & scheduled sweep missed',
    desc: 'Dust and dry leaves gathered near the wing staircase; routine morning corridor sweep was missed.',
    category: 'Cleaning',
    priority: 'Medium',
    status: 'Resolved',
    date: '3 days ago',
    hostelCode: 'BLOCK-A',
    hostelName: 'Block A (Boys Hostel)',
    block: 'Block A (Boys Hostel)',
    wardenNotes: 'Housekeeping team dispatched and corridor sanitized.',
  },
];

/**
 * Seed demo complaints, demo users, and demo join requests to Cloud Firestore
 */
export async function seedDemoDataToFirestore(): Promise<void> {
  try {
    // 1. Seed demo complaints
    for (const complaint of DEMO_COMPLAINTS) {
      const docRef = doc(db, 'complaints', complaint.id);
      await setDoc(
        docRef,
        {
          id: complaint.id,
          student: complaint.student,
          studentId: complaint.studentId,
          room: complaint.room,
          title: complaint.title,
          desc: complaint.desc,
          category: complaint.category,
          priority: complaint.priority,
          status: complaint.status,
          date: complaint.date,
          assignedTo: complaint.assignedTo || null,
          wardenNotes: complaint.wardenNotes || null,
          hostelCode: complaint.hostelCode || 'BLOCK-A',
          hostelName: complaint.hostelName || 'Block A (Boys Hostel)',
          block: complaint.block || 'Block A (Boys Hostel)',
          createdAt: serverTimestamp(),
        },
        { merge: true }
      );
    }

    // 2. Seed demo user profiles and permanent single-role locks
    for (const demo of DEMO_ACCOUNTS) {
      const userRef = doc(db, 'users', demo.user.id);
      await setDoc(userRef, { ...demo.user, updatedAt: new Date().toISOString() }, { merge: true });

      const demoEmail = demo.user.email?.trim().toLowerCase();
      if (demoEmail) {
        const lockRef = doc(db, 'email_roles', demoEmail);
        const existingLock = await getDoc(lockRef);
        if (!existingLock.exists()) {
          await setDoc(lockRef, {
            role: demo.role,
            uid: demo.user.id,
            hostelCode: demo.user.hostelCode || 'BLOCK-A',
            lockedAt: new Date().toISOString(),
          });
        }
      }
    }

    // 3. Seed pending join request for Priya Sharma so Warden can test the verification queue
    const priyaPending = DEMO_ACCOUNTS.find((a) => a.id === 'demo_student_priya');
    if (priyaPending) {
      const reqRef = doc(db, 'join_requests', 'req_demo_priya');
      await setDoc(
        reqRef,
        {
          id: 'req_demo_priya',
          studentId: 'demo_student_priya',
          studentName: 'Priya Sharma',
          studentEmail: 'demo.priya@hostel.edu',
          studentPhone: '+91 92345 67890',
          room: 'B-105',
          rollNo: 'EE2026-088',
          course: 'B.Tech Electrical',
          hostelCode: 'BLOCK-A',
          hostelName: 'Block A (Boys Hostel)',
          block: 'Block A (Boys Hostel)',
          status: 'pending',
          createdAt: new Date().toISOString(),
        },
        { merge: true }
      );
    }

    // 4. Ensure hostel block is registered
    const blockRef = doc(db, 'hostels', 'BLOCK-A');
    await setDoc(
      blockRef,
      {
        code: 'BLOCK-A',
        name: 'Block A (Boys Hostel)',
        wardenId: 'demo_warden_vance',
        wardenName: 'Arun Ku. Mohanty',
        wardenEmail: 'demo.warden@hostel.edu',
        createdAt: new Date().toISOString(),
      },
      { merge: true }
    );
  } catch (error) {
    console.warn('Notice seeding demo data to Firestore:', error);
  }
}

/**
 * Check if the Firestore database already has complaints; if empty, automatically seeds demo data
 */
export async function autoSeedDemoDataIfEmpty(): Promise<boolean> {
  try {
    const snap = await getDocs(collection(db, 'complaints'));
    if (snap.empty || snap.size === 0) {
      await seedDemoDataToFirestore();
      return true;
    }
  } catch (e) {
    console.info('Auto-seed check note:', e);
  }
  return false;
}
