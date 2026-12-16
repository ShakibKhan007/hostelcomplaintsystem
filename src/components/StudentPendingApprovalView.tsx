import React, { useState, useEffect } from 'react';
import { StudentUser } from '../types';
import {
  RefreshCw,
  LogOut,
} from 'lucide-react';
import { getUserProfileFromDb } from '../services/complaintsService';
import { doc, onSnapshot } from 'firebase/firestore';
import { db } from '../firebase';

interface StudentPendingApprovalViewProps {
  currentUser: StudentUser;
  onEditProfile?: () => void;
  onLogout?: () => void;
  onRefreshProfile?: (updated: StudentUser) => void;
}

export const StudentPendingApprovalView: React.FC<StudentPendingApprovalViewProps> = ({
  currentUser,
  onEditProfile,
  onLogout,
  onRefreshProfile,
}) => {
  const isBlocked = currentUser.approvalStatus === 'blocked';
  const isRejected = currentUser.approvalStatus === 'rejected';
  const [isChecking, setIsChecking] = useState(false);
  const [checkMsg, setCheckMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!currentUser?.id) return;
    const unsub = onSnapshot(
      doc(db, 'users', currentUser.id),
      (snap) => {
        if (snap.exists()) {
          const freshData = snap.data();
          if (
            freshData.approvalStatus &&
            freshData.approvalStatus !== currentUser.approvalStatus
          ) {
            const updated = { ...currentUser, ...freshData } as StudentUser;
            if (onRefreshProfile) {
              onRefreshProfile(updated);
            }
          }
        }
      },
      (err) => {
        console.warn('Real-time approval status check warning:', err);
      }
    );
    return () => unsub();
  }, [currentUser?.id, currentUser?.approvalStatus, onRefreshProfile]);

  const handleManualCheck = async () => {
    setIsChecking(true);
    setCheckMsg(null);
    try {
      const fresh = await getUserProfileFromDb(currentUser.id);
      if (fresh && fresh.role === 'student') {
        const student = fresh as StudentUser;
        if (student.approvalStatus === 'approved') {
          setCheckMsg('Approved! Opening portal...');
          if (onRefreshProfile) onRefreshProfile(student);
        } else if (student.approvalStatus === 'blocked') {
          setCheckMsg('Your account is restricted by administration.');
          if (onRefreshProfile) onRefreshProfile(student);
        } else if (student.approvalStatus === 'rejected') {
          setCheckMsg('Request declined. You may update your details and re-apply.');
          if (onRefreshProfile) onRefreshProfile(student);
        } else {
          setCheckMsg('Still awaiting warden approval.');
        }
      }
    } catch {
      setCheckMsg('Unable to check status right now.');
    } finally {
      setIsChecking(false);
      setTimeout(() => setCheckMsg(null), 4000);
    }
  };

  return (
    <div className="max-w-xl mx-auto py-8 px-4">
      <div className="neu-card p-6 space-y-5">
        <div className="flex items-center justify-between pb-4 border-b border-slate-200 dark:border-slate-800">
          <div>
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              {isBlocked
                ? 'Status: Restricted'
                : isRejected
                ? 'Status: Declined'
                : 'Status: Awaiting Warden Approval'}
            </span>
            <h1 className="text-lg font-semibold text-slate-900 dark:text-white mt-0.5">
              {isBlocked
                ? 'Account Restricted'
                : isRejected
                ? 'Join Request Declined'
                : 'Join Request Pending'}
            </h1>
          </div>

          <button
            onClick={handleManualCheck}
            disabled={isChecking}
            className="neu-btn px-3 py-1.5 text-xs font-medium flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isChecking ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>

        <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
          {isBlocked ? (
            <>
              Your access to <strong>{currentUser.hostelName || currentUser.block || 'Hostel'}</strong> has been restricted.{' '}
              {currentUser.blockedReason && <span>Reason: {currentUser.blockedReason}.</span>} Please contact the hostel warden office.
            </>
          ) : isRejected ? (
            <>
              Your request to join <strong>{currentUser.hostelName || currentUser.block || 'Hostel'}</strong> was declined.{' '}
              {currentUser.rejectedReason && <span>Reason: {currentUser.rejectedReason}.</span>} You can update your room number or join code below and re-submit.
            </>
          ) : (
            <>
              Your request to join <strong>{currentUser.hostelName || currentUser.block || 'Hostel'}</strong> (Room <strong>{currentUser.room}</strong>) is awaiting verification by the warden. This page will unlock automatically once approved.
            </>
          )}
        </p>

        {checkMsg && (
          <div className="p-3 neu-inset text-xs text-slate-700 dark:text-slate-300">
            {checkMsg}
          </div>
        )}

        <div className="p-4 neu-inset grid grid-cols-2 gap-3 text-xs">
          <div>
            <span className="text-slate-400 block">Name</span>
            <span className="font-medium text-slate-900 dark:text-white">{currentUser.name}</span>
          </div>
          <div>
            <span className="text-slate-400 block">Room</span>
            <span className="font-mono font-medium text-slate-900 dark:text-white">{currentUser.room || 'Unassigned'}</span>
          </div>
          <div>
            <span className="text-slate-400 block">Hostel Block</span>
            <span className="font-medium text-slate-900 dark:text-white">{currentUser.hostelName || currentUser.block || 'Hostel'}</span>
          </div>
          <div>
            <span className="text-slate-400 block">Join Code</span>
            <span className="font-mono font-medium text-slate-900 dark:text-white">{currentUser.hostelCode || 'BLOCK-A'}</span>
          </div>
        </div>

        <div className="flex items-center justify-between gap-3 pt-2 border-t border-slate-200 dark:border-slate-800">
          {!isBlocked && onEditProfile ? (
            <button
              onClick={onEditProfile}
              className="px-4 py-2 neu-btn-primary text-xs cursor-pointer"
            >
              {isRejected ? 'Edit & Re-submit' : 'Edit Details'}
            </button>
          ) : (
            <div />
          )}

          {onLogout && (
            <button
              onClick={onLogout}
              className="px-3.5 py-2 neu-btn text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-rose-600 flex items-center gap-1.5 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Sign Out</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
