import React, { useState, useEffect } from 'react';
import { WardenUser, StudentUser } from '../types';
import {
  subscribeBlockedStudents,
  unblockStudentMember,
} from '../services/wardenManagementService';
import {
  ShieldAlert,
  ShieldCheck,
  Search,
  UserCheck,
  DoorOpen,
  Mail,
  Phone,
  GraduationCap,
  Calendar,
  AlertTriangle,
  Loader2,
  Lock,
  ArrowRight,
} from 'lucide-react';

interface BlockedMembersViewProps {
  warden: WardenUser;
  onGoToJoinRequests?: () => void;
  onGoToRoster?: () => void;
}

export const BlockedMembersView: React.FC<BlockedMembersViewProps> = ({
  warden,
  onGoToJoinRequests,
  onGoToRoster,
}) => {
  const [blockedList, setBlockedList] = useState<StudentUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [processingId, setProcessingId] = useState<string | null>(null);
  const [unblockingStudent, setUnblockingStudent] = useState<StudentUser | null>(null);
  const [actionNotice, setActionNotice] = useState<string | null>(null);

  const isChief = warden.level === 'chief';
  const blockId = warden.blockId || '';
  const hostelCode = warden.hostelCode || blockId || 'BLOCK-A';
  const blockName = warden.hostelName || warden.block || 'Hostel Block';

  useEffect(() => {
    if (!blockId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    const unsubscribe = subscribeBlockedStudents(blockId, (list) => {
      setBlockedList(list);
      setLoading(false);
    });
    return () => unsubscribe();
  }, [blockId]);

  const handleUnblockConfirm = async () => {
    if (!unblockingStudent) return;
    setProcessingId(unblockingStudent.id);
    try {
      const res = await unblockStudentMember(unblockingStudent.id, warden);
      if (res.success) {
        setActionNotice(`Successfully unblocked ${unblockingStudent.name} and restored their approved block access.`);
        setUnblockingStudent(null);
        setTimeout(() => setActionNotice(null), 4000);
      } else {
        setActionNotice(`Failed to unblock: ${res.error || 'Unknown error'}`);
      }
    } finally {
      setProcessingId(null);
    }
  };

  const filtered = blockedList.filter((s) => {
    const q = searchQuery.toLowerCase().trim();
    if (!q) return true;
    return (
      s.name.toLowerCase().includes(q) ||
      (s.room && s.room.toLowerCase().includes(q)) ||
      (s.email && s.email.toLowerCase().includes(q)) ||
      (s.rollNo && s.rollNo.toLowerCase().includes(q)) ||
      (s.blockedReason && s.blockedReason.toLowerCase().includes(q))
    );
  });

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 neu-card p-6 rounded-3xl">
        <div className="flex items-center gap-3.5">
          <div className="neu-icon-well w-12 h-12 rounded-2xl flex items-center justify-center text-rose-600 dark:text-rose-400 shrink-0">
            <Lock className="w-6 h-6" />
          </div>
          <div>
            <h1 className="font-syne text-xl sm:text-2xl font-bold text-slate-800 dark:text-white">
              Blocked Members Directory
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Manage accounts prohibited from submitting complaints or joining block{' '}
              <span className="font-mono font-bold text-blue-600 dark:text-blue-400">{hostelCode}</span>.
              You can unblock them at any time.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {onGoToJoinRequests && (
            <button
              onClick={onGoToJoinRequests}
              className="px-3.5 py-2 neu-btn rounded-xl font-bold text-xs text-blue-600 dark:text-blue-400 flex items-center gap-1.5 cursor-pointer active:neu-pressed"
            >
              <span>Join Requests</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Action Notification */}
      {actionNotice && (
        <div className="p-3 rounded-lg bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900/50 text-emerald-700 dark:text-emerald-300 text-xs flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 shrink-0" />
          <span className="font-medium">{actionNotice}</span>
        </div>
      )}

      {/* Search & Info Bar */}
      <div className="neu-card p-4 rounded-2xl flex flex-col sm:flex-row items-center justify-between gap-3">
        <div className="relative w-full sm:w-80">
          <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search blocked member, email, room..."
            className="w-full pl-10 pr-3.5 py-2 neu-inset rounded-xl bg-transparent text-xs text-slate-800 dark:text-white focus:outline-none"
          />
        </div>

        <div className="flex items-center gap-2 text-xs font-mono font-semibold text-slate-500 dark:text-slate-400">
          <span>Total Blocked:</span>
          <span className="px-2.5 py-1 rounded-lg bg-rose-500/15 text-rose-600 dark:text-rose-400 font-bold">
            {blockedList.length}
          </span>
        </div>
      </div>

      {/* Content */}
      {loading ? (
        <div className="neu-card p-12 rounded-3xl text-center">
          <Loader2 className="w-8 h-8 animate-spin mx-auto text-rose-500 mb-2" />
          <p className="text-xs text-slate-500">Loading blocked members...</p>
        </div>
      ) : filtered.length === 0 ? (
        <div className="neu-card p-12 rounded-3xl text-center space-y-3">
          <div className="w-14 h-14 neu-icon-well rounded-2xl flex items-center justify-center mx-auto text-emerald-500">
            <ShieldCheck className="w-7 h-7" />
          </div>
          <h3 className="font-syne text-lg font-bold text-slate-800 dark:text-white">
            {searchQuery ? 'No matching blocked members' : 'No Blocked Members'}
          </h3>
          <p className="text-xs text-slate-500 max-w-md mx-auto">
            {searchQuery
              ? 'Try modifying your search keywords.'
              : `All students and applicants for ${blockName} are in good standing. If you ever block a member, they will appear here so you can unblock them.`}
          </p>
          {!searchQuery && onGoToJoinRequests && (
            <div className="pt-2">
              <button
                onClick={onGoToJoinRequests}
                className="px-4 py-2 neu-btn rounded-xl text-xs font-bold text-blue-600 dark:text-blue-400 inline-flex items-center gap-1.5 cursor-pointer hover:bg-blue-500/10"
              >
                <span>View Join Requests</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filtered.map((student) => {
            const isProcessing = processingId === student.id;
            return (
              <div
                key={student.id}
                className="neu-card p-5 rounded-2xl space-y-3.5 relative border border-rose-500/20"
              >
                {/* Header */}
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-start gap-3">
                    <div className="w-10 h-10 neu-icon-well rounded-xl flex items-center justify-center font-bold text-sm text-rose-600 dark:text-rose-400 shrink-0">
                      {student.name.slice(0, 2).toUpperCase()}
                    </div>
                    <div>
                      <h4 className="font-bold text-sm text-slate-800 dark:text-white leading-tight">
                        {student.name}
                      </h4>
                      <div className="flex items-center gap-2 mt-1 text-[11px] text-slate-500">
                        {student.room && student.room !== 'Unassigned' && (
                          <span className="flex items-center gap-1 font-semibold text-slate-700 dark:text-slate-300">
                            <DoorOpen className="w-3.5 h-3.5 text-blue-500" />
                            Room {student.room}
                          </span>
                        )}
                        {student.rollNo && (
                          <span className="flex items-center gap-1 font-mono">
                            <GraduationCap className="w-3.5 h-3.5 text-slate-400" />
                            {student.rollNo}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <span className="text-[10px] font-bold uppercase tracking-wider px-2.5 py-1 rounded-full bg-rose-500/15 text-rose-600 dark:text-rose-400 border border-rose-500/30 flex items-center gap-1">
                    <Lock className="w-3 h-3" />
                    Blocked
                  </span>
                </div>

                {/* Details */}
                <div className="neu-inset-sm p-3 rounded-xl space-y-1.5 text-[11px] text-slate-600 dark:text-slate-300">
                  {student.email && (
                    <div className="flex items-center gap-2 truncate">
                      <Mail className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <span className="truncate">{student.email}</span>
                    </div>
                  )}
                  {student.phone && (
                    <div className="flex items-center gap-2">
                      <Phone className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <span>{student.phone}</span>
                    </div>
                  )}

                  <div className="pt-1 border-t border-slate-200/50 dark:border-white/5 space-y-1">
                    <div className="text-rose-600 dark:text-rose-400 font-semibold text-[11px] flex items-start gap-1.5">
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                      <span>
                        <strong className="font-bold">Reason:</strong>{' '}
                        {student.blockedReason || 'Blocked by hostel administration.'}
                      </span>
                    </div>

                    {student.blockedAt && (
                      <div className="flex items-center gap-1.5 text-slate-400 text-[10px]">
                        <Calendar className="w-3 h-3 shrink-0" />
                        <span>
                          Blocked on{' '}
                          {new Date(student.blockedAt).toLocaleDateString('en-IN', {
                            day: 'numeric',
                            month: 'short',
                            year: 'numeric',
                          })}{' '}
                          {student.blockedBy ? `by ${student.blockedBy}` : ''}
                        </span>
                      </div>
                    )}
                  </div>
                </div>

                {/* Action button (Chief Warden only) */}
                {isChief ? (
                  <div className="pt-1 flex items-center justify-end">
                    <button
                      onClick={() => setUnblockingStudent(student)}
                      disabled={isProcessing}
                      className="w-full py-2 px-3 neu-btn rounded-xl font-bold text-xs text-emerald-600 dark:text-emerald-400 flex items-center justify-center gap-1.5 cursor-pointer hover:bg-emerald-500/10 active:neu-pressed transition-colors"
                    >
                      {isProcessing ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <UserCheck className="w-3.5 h-3.5" />
                      )}
                      <span>Unblock Member</span>
                    </button>
                  </div>
                ) : (
                  <div className="pt-1 text-[11px] text-slate-500 dark:text-slate-400 font-semibold flex items-center gap-1.5">
                    <Lock className="w-3.5 h-3.5 text-rose-500 shrink-0" />
                    <span>View only — Chief Warden manages account unblocks</span>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Unblock Confirmation Modal */}
      {unblockingStudent && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0F0B08]/75 overscroll-contain">
          <div className="neu-card rounded-3xl max-w-md w-full p-6 shadow-2xl space-y-4">
            <div className="flex items-center gap-3">
              <div className="neu-icon-well w-10 h-10 rounded-xl flex items-center justify-center text-emerald-600 dark:text-emerald-400">
                <UserCheck className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-syne font-bold text-base text-slate-800 dark:text-white">
                  Unblock Member
                </h3>
                <p className="text-xs text-slate-500">
                  Restore access for {unblockingStudent.name}
                </p>
              </div>
            </div>

            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              Unblocking will lift all restrictions from{' '}
              <strong className="text-slate-900 dark:text-white">{unblockingStudent.name}</strong>.
              Their membership status will return to <strong>approved</strong> for hostel block{' '}
              <span className="font-mono font-bold text-blue-600 dark:text-blue-400">{hostelCode}</span>.
            </p>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setUnblockingStudent(null)}
                className="px-4 py-2 neu-btn rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleUnblockConfirm}
                className="px-4 py-2 neu-btn-primary rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <UserCheck className="w-3.5 h-3.5" />
                <span>Confirm Unblock</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
