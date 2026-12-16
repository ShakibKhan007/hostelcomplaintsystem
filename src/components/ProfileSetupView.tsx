import React, { useState, useEffect } from 'react';
import { AuthUser, StudentUser, WardenUser } from '../types';
import { saveUserProfileToDb } from '../services/complaintsService';
import { auth } from '../firebase';
import {
  CheckCircle2,
  AlertCircle,
  Loader2,
  Lock,
  RefreshCw,
} from 'lucide-react';
import {
  verifyHostelCode,
  HostelBlock,
} from '../services/hostelService';
import { submitStudentJoinRequest } from '../services/wardenManagementService';
import { RotateCodeModal } from './RotateCodeModal';

interface ProfileSetupViewProps {
  currentUser: AuthUser;
  onProfileComplete: (updatedUser: AuthUser) => void;
  isEditingExisting?: boolean;
}

const HOSTEL_BLOCKS = [
  'Block A (Boys Hostel)',
  'Block B (Boys Hostel)',
  'Block C (Girls Hostel)',
  'Block D (Girls Hostel)',
  'PG & Research Scholars Wing',
  'International Students Hostel',
  'General Hostel Wing'
];

const COMMON_COURSES = [
  'Diploma in Mechatronics',
  'Diploma in Tool and Die Making',
  'Diploma in Automation and Robotics',
  'Other Diploma / Program'
];

const WARDEN_DESIGNATIONS = [
  'Chief Hostel Warden',
  'Assistant Warden',
  'Hostel Supervisor',
  'Residential Caretaker',
  'Hostel Superintendent',
];

export const ProfileSetupView: React.FC<ProfileSetupViewProps> = ({
  currentUser,
  onProfileComplete,
  isEditingExisting = false,
}) => {
  const activeRole: 'student' | 'warden' = currentUser.role;

  const [name, setName] = useState(currentUser.name || '');
  const [email] = useState(currentUser.email || auth.currentUser?.email || '');
  const [phone, setPhone] = useState(currentUser.phone || '');
  const [block, setBlock] = useState(currentUser.block || HOSTEL_BLOCKS[0]);
  const [hostelCode, setHostelCode] = useState(currentUser.hostelCode || '');
  const [verifiedHostel, setVerifiedHostel] = useState<HostelBlock | null>(null);
  const [isVerifyingCode, setIsVerifyingCode] = useState(false);
  const [codeError, setCodeError] = useState<string | null>(null);

  const studentUser = currentUser as StudentUser;
  const currentApprovalStatus = activeRole === 'student' ? studentUser.approvalStatus : undefined;
  const isStudentBlocked = activeRole === 'student' && currentApprovalStatus === 'blocked';
  const isJoinCodeLocked =
    activeRole === 'student' &&
    (currentApprovalStatus === 'pending' ||
      currentApprovalStatus === 'approved' ||
      currentApprovalStatus === 'blocked');

  const studentRoom = studentUser.room;
  const [room, setRoom] = useState(studentRoom === 'Unassigned' ? '' : studentRoom || '');
  const [rollNo, setRollNo] = useState(studentUser.rollNo || '');
  const [course, setCourse] = useState(studentUser.course || COMMON_COURSES[0]);

  const wardenUser = currentUser as WardenUser;
  const isChiefWarden = activeRole === 'warden' && wardenUser.level === 'chief';
  const [designation, setDesignation] = useState(wardenUser.designation || WARDEN_DESIGNATIONS[0]);
  const [wardenHostelCode, setWardenHostelCode] = useState(
    currentUser.role === 'warden' ? currentUser.hostelCode || 'BLOCK-A' : ''
  );
  const [isRotateModalOpen, setIsRotateModalOpen] = useState(false);

  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (activeRole === 'student' && hostelCode.trim()) {
      let isCurrent = true;
      setIsVerifyingCode(true);
      setCodeError(null);

      const timeout = setTimeout(async () => {
        const found = await verifyHostelCode(hostelCode.trim().toUpperCase());
        if (!isCurrent) return;
        setIsVerifyingCode(false);

        if (found) {
          setVerifiedHostel(found);
          setBlock(found.name);
          setCodeError(null);
        } else {
          setVerifiedHostel(null);
          setCodeError('Invalid code. Please check with your warden.');
        }
      }, 400);

      return () => {
        isCurrent = false;
        clearTimeout(timeout);
      };
    }
  }, [hostelCode, activeRole]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (isStudentBlocked) {
      setError('This account is blocked by hostel administration.');
      return;
    }

    if (!name.trim()) {
      setError('Please provide your full name.');
      return;
    }

    if (activeRole === 'student') {
      if (!room.trim()) {
        setError('Please provide your room number.');
        return;
      }
      if (!isJoinCodeLocked && (!hostelCode.trim() || !verifiedHostel || !verifiedHostel.blockId)) {
        setError('Please enter a valid Hostel Join Code.');
        return;
      }
    }

    setIsSaving(true);

    try {
      let updatedUser: AuthUser;

      if (activeRole === 'student') {
        const canSubmitJoinRequest = !currentApprovalStatus || currentApprovalStatus === 'rejected';
        const lockedHostelCode = (studentUser.hostelCode || '').trim().toUpperCase();
        const targetHostelCode = isJoinCodeLocked
          ? lockedHostelCode
          : hostelCode.trim().toUpperCase();

        const targetApprovalStatus = canSubmitJoinRequest ? 'pending' : currentApprovalStatus;
        const resolvedHostelName =
          (!isJoinCodeLocked && verifiedHostel?.name) ||
          studentUser.hostelName ||
          block;

        let resolvedBlockId =
          (!isJoinCodeLocked && verifiedHostel?.blockId) ||
          studentUser.blockId;

        const baseStudentProfile: StudentUser = {
          ...studentUser,
          role: 'student',
          name: name.trim(),
          room: room.trim(),
          block: resolvedHostelName,
          blockId: resolvedBlockId,
          hostelCode: targetHostelCode,
          hostelName: resolvedHostelName,
          rollNo: rollNo.trim() || undefined,
          course: course.trim() || undefined,
          phone: phone.trim() || undefined,
          email: email || undefined,
          profileCompleted: true,
          approvalStatus: currentApprovalStatus,
          joinRequestedAt: studentUser.joinRequestedAt || new Date().toISOString(),
        };

        if (canSubmitJoinRequest) {
          const reqRes = await submitStudentJoinRequest(
            baseStudentProfile,
            targetHostelCode,
            resolvedHostelName
          );
          if (!reqRes.success) {
            throw new Error(reqRes.error || 'Failed to submit hostel join request.');
          }
          resolvedBlockId = reqRes.blockId || resolvedBlockId;
        }

        const studentProfile: StudentUser = {
          ...baseStudentProfile,
          blockId: resolvedBlockId,
          approvalStatus: targetApprovalStatus,
        };

        await saveUserProfileToDb(studentProfile, email || undefined);
        updatedUser = studentProfile;
      } else {
        const wardenProfile: WardenUser = {
          ...wardenUser,
          role: 'warden',
          name: name.trim(),
          block: isChiefWarden ? block : wardenUser.block || block,
          blockId: wardenUser.blockId,
          level: wardenUser.level,
          hostelCode: wardenUser.hostelCode || wardenHostelCode,
          hostelName: wardenUser.hostelName || (isChiefWarden ? block : wardenUser.block || block),
          designation: designation,
          phone: phone.trim() || undefined,
          email: email || undefined,
          profileCompleted: true,
        };

        await saveUserProfileToDb(wardenProfile, email || undefined);
        updatedUser = wardenProfile;
      }

      onProfileComplete(updatedUser);
    } catch (err: any) {
      console.error('Error updating user profile:', err);
      setError(err.message || 'Failed to save profile.');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="max-w-xl mx-auto">
      <div className="neu-card p-6 space-y-6">
        <div className="pb-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <div>
            <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
              {isEditingExisting ? 'Profile Settings' : 'Complete Your Profile'}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {activeRole === 'warden' ? 'Warden & Staff Account' : 'Student Resident Account'}
            </p>
          </div>
          <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
            {email}
          </span>
        </div>

        {isStudentBlocked && (
          <div className="p-3 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/60 text-rose-600 dark:text-rose-400 text-xs flex items-start gap-2">
            <Lock className="w-4 h-4 shrink-0 mt-0.5" />
            <span>
              Your account is restricted by hostel administration. Contact the warden office in person.
            </span>
          </div>
        )}

        {error && (
          <div className="p-3 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/60 text-rose-600 dark:text-rose-400 text-xs flex items-start gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Full Name *
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Your full name"
                className="w-full px-3 py-2 text-xs neu-inset text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-slate-400"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Phone Number
              </label>
              <input
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+91 98765 43210"
                className="w-full px-3 py-2 text-xs neu-inset text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-slate-400"
              />
            </div>
          </div>

          {activeRole === 'student' ? (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Hostel Join Code *
                  </label>
                  <div className="relative">
                    <input
                      type="text"
                      required
                      disabled={isJoinCodeLocked}
                      value={hostelCode}
                      onChange={(e) => setHostelCode(e.target.value.toUpperCase())}
                      placeholder="e.g. BLOCK-A"
                      className={`w-full px-3 pr-16 py-2 text-xs neu-inset uppercase font-mono focus:outline-none ${
                        isJoinCodeLocked
                          ? 'text-slate-400 cursor-not-allowed'
                          : 'text-slate-900 dark:text-white'
                      }`}
                    />
                    <div className="absolute right-2.5 top-1/2 -translate-y-1/2 text-xs">
                      {isJoinCodeLocked ? (
                        <span className="text-slate-400 flex items-center gap-1">
                          <Lock className="w-3 h-3" /> Locked
                        </span>
                      ) : isVerifyingCode ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin text-slate-400" />
                      ) : verifiedHostel ? (
                        <span className="text-emerald-600 dark:text-emerald-400 flex items-center gap-1 font-medium">
                          <CheckCircle2 className="w-3.5 h-3.5" /> Valid
                        </span>
                      ) : null}
                    </div>
                  </div>
                  {codeError && !isJoinCodeLocked && (
                    <p className="text-[11px] text-rose-500 mt-1">{codeError}</p>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Hostel Block
                  </label>
                  <input
                    type="text"
                    disabled
                    value={(!isJoinCodeLocked && verifiedHostel?.name) || block}
                    className="w-full px-3 py-2 text-xs neu-inset text-slate-500 dark:text-slate-400 cursor-not-allowed"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Room Number *
                  </label>
                  <input
                    type="text"
                    required
                    value={room}
                    onChange={(e) => setRoom(e.target.value)}
                    placeholder="e.g. B-204"
                    className="w-full px-3 py-2 text-xs neu-inset text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-slate-400"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Roll Number
                  </label>
                  <input
                    type="text"
                    value={rollNo}
                    onChange={(e) => setRollNo(e.target.value)}
                    placeholder="e.g. 2024-CS-084"
                    className="w-full px-3 py-2 text-xs neu-inset text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-slate-400"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Course / Branch
                </label>
                <input
                  type="text"
                  list="common-courses-list"
                  value={course}
                  onChange={(e) => setCourse(e.target.value)}
                  placeholder="Select or type course"
                  className="w-full px-3 py-2 text-xs neu-inset text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-slate-400"
                />
                <datalist id="common-courses-list">
                  {COMMON_COURSES.map((c) => (
                    <option key={c} value={c} />
                  ))}
                </datalist>
              </div>
            </>
          ) : (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Hostel Block
                  </label>
                  {isChiefWarden ? (
                    <select
                      value={block}
                      onChange={(e) => setBlock(e.target.value)}
                      className="w-full px-3 py-2 text-xs neu-btn text-slate-900 dark:text-white focus:outline-none cursor-pointer"
                    >
                      {HOSTEL_BLOCKS.map((b) => (
                        <option key={b} value={b}>
                          {b}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <input
                      type="text"
                      disabled
                      value={block}
                      className="w-full px-3 py-2 text-xs neu-inset text-slate-500 cursor-not-allowed"
                    />
                  )}
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Designation
                  </label>
                  <select
                    value={designation}
                    onChange={(e) => setDesignation(e.target.value)}
                    className="w-full px-3 py-2 text-xs neu-btn text-slate-900 dark:text-white focus:outline-none cursor-pointer"
                  >
                    {WARDEN_DESIGNATIONS.map((desig) => (
                      <option key={desig} value={desig}>
                        {desig}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="p-4 neu-inset flex items-center justify-between">
                <div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">Active Block Join Code</div>
                  <div className="font-mono text-base font-bold text-slate-900 dark:text-white mt-0.5">
                    {wardenHostelCode}
                  </div>
                </div>
                {isChiefWarden && (
                  <button
                    type="button"
                    onClick={() => setIsRotateModalOpen(true)}
                    className="px-3 py-1.5 neu-btn text-xs font-medium flex items-center gap-1.5 cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>Rotate Code</span>
                  </button>
                )}
              </div>
            </>
          )}

          <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex justify-end">
            <button
              type="submit"
              disabled={isSaving || isStudentBlocked}
              className="py-2 px-5 neu-btn-primary text-xs flex items-center gap-2 cursor-pointer disabled:opacity-50"
            >
              {isSaving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>{isSaving ? 'Saving...' : 'Save Profile'}</span>
            </button>
          </div>
        </form>
      </div>

      {isChiefWarden && (
        <RotateCodeModal
          isOpen={isRotateModalOpen}
          onClose={() => setIsRotateModalOpen(false)}
          warden={wardenUser}
          onCodeUpdated={(newCode) => {
            setWardenHostelCode(newCode);
          }}
        />
      )}
    </div>
  );
};
