import type { Timestamp } from 'firebase/firestore';

export type ComplaintPriority = 'High' | 'Medium' | 'Low';
export type ComplaintStatus = 'New' | 'Pending' | 'In Progress' | 'Resolved';

export type ComplaintCategory =
  | 'Plumbing'
  | 'Electrical'
  | 'Cleaning'
  | 'Food'
  | 'Furniture'
  | 'Maintenance'
  | 'Water Supply'
  | 'Wi-Fi / Internet'
  | 'Other';

export interface Complaint {
  id: string;
  student: string;
  studentId?: string;
  room: string;
  title: string;
  desc: string;
  category: ComplaintCategory;
  priority: ComplaintPriority;
  status: ComplaintStatus;
  date: string;
  photoUrl?: string;
  assignedTo?: string;
  wardenNotes?: string;
  createdAt?: Timestamp | null;
  blockId?: string;
  hostelCode?: string;
  hostelName?: string;
  block?: string;
}

export interface HostelBlock {
  code: string;
  blockId: string;
  name: string;
  active?: boolean;
  wardenId: string;
  wardenName: string;
  wardenEmail: string;
  createdAt?: string;
}

/**
 * Robust date formatter for complaints that formats Firestore Timestamp or fallback string
 */
export function formatComplaintDate(complaint: { createdAt?: Timestamp | any; date?: string }): string {
  if (complaint.createdAt) {
    if (typeof complaint.createdAt.toDate === 'function') {
      return complaint.createdAt.toDate().toLocaleDateString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      });
    }
    if (typeof complaint.createdAt.seconds === 'number') {
      return new Date(complaint.createdAt.seconds * 1000).toLocaleDateString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      });
    }
    if (typeof complaint.createdAt === 'string') {
      const parsed = new Date(complaint.createdAt);
      if (!isNaN(parsed.getTime())) {
        return parsed.toLocaleDateString('en-IN', {
          day: '2-digit',
          month: 'short',
          year: 'numeric',
        });
      }
    }
  }
  return complaint.date || 'Today';
}

export interface StudentUser {
  id: string;
  name: string;
  room: string;
  rollNo?: string;
  course?: string;
  block?: string;
  blockId?: string;
  hostelCode?: string;
  hostelName?: string;
  phone?: string;
  email?: string;
  password?: string;
  role: 'student';
  profileCompleted?: boolean;
  approvalStatus?: 'pending' | 'approved' | 'rejected' | 'blocked';
  joinRequestedAt?: string;
  rejectedReason?: string;
  blockedReason?: string;
  blockedAt?: string;
  blockedBy?: string;
}

export type WardenLevel = 'chief' | 'staff';

export interface WardenUser {
  id: string;
  name: string;
  designation?: string;
  block?: string;
  blockId: string;
  level: WardenLevel;
  hostelCode?: string;
  hostelName?: string;
  phone?: string;
  email?: string;
  role: 'warden';
  profileCompleted?: boolean;
  isSubStaff?: boolean;
  staffId?: string;
  duties?: string;
}

export interface JoinRequest {
  id: string;
  studentId: string;
  studentName: string;
  studentEmail: string;
  studentPhone?: string;
  room: string;
  rollNo?: string;
  course?: string;
  blockId: string;
  hostelCode: string;
  hostelName?: string;
  block?: string;
  status: 'pending' | 'approved' | 'rejected' | 'blocked';
  rejectionReason?: string;
  blockedReason?: string;
  blockedAt?: string;
  blockedBy?: string;
  createdAt: string;
  reviewedAt?: string;
  reviewedBy?: string;
}

export interface StaffMember {
  id: string;
  name: string;
  email: string;
  phone: string;
  designation: string;
  duties?: string;
  block: string;
  blockId: string;
  hostelCode: string;
  addedByWardenId: string;
  addedByWardenName: string;
  createdAt: string;
  status: 'active' | 'inactive';
}

export type AuthUser = StudentUser | WardenUser;

export type PageView =
  | 'dashboard'
  | 'complaints'
  | 'register'
  | 'submit'
  | 'tv'
  | 'studentPortal'
  | 'profileSetup'
  | 'joinRequests'
  | 'studentsRoster'
  | 'staffAdmin'
  | 'blockedMembers'
  | 'pendingReview';

export type DeviceMode = 'auto' | 'mobile' | 'tablet' | 'desktop';

