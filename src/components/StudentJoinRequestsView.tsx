import React, { useState, useEffect } from 'react';
import { WardenUser, JoinRequest } from '../types';
import {
  subscribeJoinRequests,
  acceptStudentJoinRequest,
  rejectStudentJoinRequest,
  blockStudentFromJoinRequest,
} from '../services/wardenManagementService';
import {
  ShieldAlert,
  UserCheck,
  UserX,
  Clock,
  Search,
  CheckCircle2,
  AlertCircle,
  Mail,
  Phone,
  DoorOpen,
  GraduationCap,
  Loader2,
  CheckCheck,
  Filter,
  Users,
  Ban,
  Lock,
  ArrowRight,
  ShieldCheck,
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

interface StudentJoinRequestsViewProps {
  warden: WardenUser;
  onOpenRotateCodeModal: () => void;
  onGoToBlockedMembers?: () => void;
}

export const StudentJoinRequestsView: React.FC<StudentJoinRequestsViewProps> = ({
  warden,
  onOpenRotateCodeModal,
  onGoToBlockedMembers,
}) => {
  const [requests, setRequests] = useState<JoinRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'pending' | 'approved' | 'rejected' | 'blocked' | 'all'>('pending');
  const [processingId, setProcessingId] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  // Separate states for Reject vs Block
  const [rejectingRequest, setRejectingRequest] = useState<JoinRequest | null>(null);
  const [rejectReason, setRejectReason] = useState('Room number or details do not match hostel admission records.');

  const [blockingRequest, setBlockingRequest] = useState<JoinRequest | null>(null);
  const [blockReason, setBlockReason] = useState('Unauthorized outsider / duplicate or spam account.');

  const isChief = warden.level === 'chief';
  const blockId = warden.blockId || '';
  const hostelCode = warden.hostelCode || blockId || 'BLOCK-A';

  useEffect(() => {
    if (!blockId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    const unsubscribe = subscribeJoinRequests(blockId, (items) => {
      setRequests(items);
      setLoading(false);
    });
    return () => unsubscribe();
  }, [blockId]);

  const handleAccept = async (req: JoinRequest) => {
    setProcessingId(req.id);
    setActionSuccess(null);
    setActionError(null);
    try {
      const res = await acceptStudentJoinRequest(req, warden);
      if (res.success) {
        setActionSuccess(`Approved ${req.studentName} for Room ${req.room}.`);
        setTimeout(() => setActionSuccess(null), 4000);
      } else {
        setActionError(res.error || 'Failed to approve student request.');
      }
    } finally {
      setProcessingId(null);
    }
  };

  const handleRejectConfirm = async () => {
    if (!rejectingRequest) return;
    setProcessingId(rejectingRequest.id);
    setActionSuccess(null);
    setActionError(null);
    try {
      const res = await rejectStudentJoinRequest(rejectingRequest, rejectReason, warden);
      if (res.success) {
        setActionSuccess(`Rejected request from ${rejectingRequest.studentName} (Student is NOT blocked and can re-apply).`);
        setRejectingRequest(null);
        setTimeout(() => setActionSuccess(null), 4500);
      } else {
        setActionError(res.error || 'Failed to reject student request.');
      }
    } finally {
      setProcessingId(null);
    }
  };

  const handleBlockConfirm = async () => {
    if (!blockingRequest) return;
    setProcessingId(blockingRequest.id);
    setActionSuccess(null);
    setActionError(null);
    try {
      const res = await blockStudentFromJoinRequest(blockingRequest, blockReason, warden);
      if (res.success) {
        setActionSuccess(`Blocked ${blockingRequest.studentName}. You can unblock them anytime from Blocked Members.`);
        setBlockingRequest(null);
        setTimeout(() => setActionSuccess(null), 4500);
      } else {
        setActionError(res.error || 'Failed to block student.');
      }
    } finally {
      setProcessingId(null);
    }
  };

  const handleBatchAcceptPending = async () => {
    const pendingList = requests.filter((r) => r.status === 'pending');
    if (pendingList.length === 0) return;

    if (!window.confirm(`Are you sure you want to approve all ${pendingList.length} pending student requests?`)) {
      return;
    }

    setLoading(true);
    for (const req of pendingList) {
      await acceptStudentJoinRequest(req, warden);
    }
    setLoading(false);
    setActionSuccess(`Approved all ${pendingList.length} pending student join requests.`);
    setTimeout(() => setActionSuccess(null), 4000);
  };

  const filteredRequests = requests.filter((r) => {
    const matchesStatus = statusFilter === 'all' || r.status === statusFilter;
    const query = searchQuery.toLowerCase().trim();
    const matchesQuery =
      !query ||
      r.studentName.toLowerCase().includes(query) ||
      r.room.toLowerCase().includes(query) ||
      r.studentEmail.toLowerCase().includes(query) ||
      (r.rollNo && r.rollNo.toLowerCase().includes(query)) ||
      (r.course && r.course.toLowerCase().includes(query));
    return matchesStatus && matchesQuery;
  });

  const pendingCount = requests.filter((r) => r.status === 'pending').length;
  const approvedCount = requests.filter((r) => r.status === 'approved').length;
  const rejectedCount = requests.filter((r) => r.status === 'rejected').length;
  const blockedCount = requests.filter((r) => r.status === 'blocked').length;

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 neu-card p-6 rounded-3xl">
        <div className="flex items-center gap-3.5">
          <div className="neu-icon-well w-12 h-12 rounded-2xl flex items-center justify-center text-blue-600 dark:text-blue-400 shrink-0">
            <ShieldAlert className="w-6 h-6" />
          </div>
          <div>
            <h1 className="font-syne text-xl sm:text-2xl font-bold text-slate-800 dark:text-white">
              Student Join Requests & Verification
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Review and approve students joining with code{' '}
              <span className="font-mono font-bold text-blue-600 dark:text-blue-400">{hostelCode}</span>.
              Accept to grant access, reject to ask student to re-apply, or block unwanted accounts.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto">
          {onGoToBlockedMembers && (
            <button
              onClick={onGoToBlockedMembers}
              className="px-3.5 py-2 neu-btn rounded-xl font-bold text-xs text-rose-600 dark:text-rose-400 flex items-center gap-1.5 cursor-pointer active:neu-pressed"
            >
              <Ban className="w-3.5 h-3.5" />
              <span>Blocked List {blockedCount > 0 ? `(${blockedCount})` : ''}</span>
            </button>
          )}

          {isChief && pendingCount > 1 && (
            <button
              onClick={handleBatchAcceptPending}
              disabled={loading}
              className="px-3.5 py-2 neu-btn rounded-xl font-bold text-xs text-emerald-600 dark:text-emerald-400 flex items-center gap-1.5 cursor-pointer active:neu-pressed"
            >
              <CheckCheck className="w-4 h-4" />
              <span>Approve All ({pendingCount})</span>
            </button>
          )}
          {isChief && (
            <button
              onClick={onOpenRotateCodeModal}
              className="px-3.5 py-2 neu-btn rounded-xl font-bold text-xs text-amber-600 dark:text-amber-400 flex items-center gap-1.5 cursor-pointer active:neu-pressed"
            >
              <span>Change Join Code</span>
            </button>
          )}
        </div>
      </div>

      {/* Success / Error Notifications */}
      {actionSuccess && (
        <div className="p-3 rounded-lg bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900/50 text-emerald-700 dark:text-emerald-300 text-xs flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span className="font-medium">{actionSuccess}</span>
        </div>
      )}
      {actionError && (
        <div className="p-3 rounded-lg bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900/50 text-rose-700 dark:text-rose-300 text-xs flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span className="font-medium">{actionError}</span>
        </div>
      )}

      {/* Stats Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <button
          onClick={() => setStatusFilter('pending')}
          className={`neu-card p-4 rounded-2xl text-left cursor-pointer transition-all ${
            statusFilter === 'pending' ? 'border-2 border-amber-500' : ''
          }`}
        >
          <div className="text-[11px] font-mono text-slate-400 uppercase">Pending Review</div>
          <div className="text-xl sm:text-2xl font-extrabold text-amber-600 dark:text-amber-400 mt-0.5">
            {pendingCount}
          </div>
          <div className="text-[10px] text-slate-500 mt-1">Awaiting warden acceptance</div>
        </button>

        <button
          onClick={() => setStatusFilter('approved')}
          className={`neu-card p-4 rounded-2xl text-left cursor-pointer transition-all ${
            statusFilter === 'approved' ? 'border-2 border-emerald-500' : ''
          }`}
        >
          <div className="text-[11px] font-mono text-slate-400 uppercase">Approved</div>
          <div className="text-xl sm:text-2xl font-extrabold text-emerald-600 dark:text-emerald-400 mt-0.5">
            {approvedCount}
          </div>
          <div className="text-[10px] text-slate-500 mt-1">Granted access to block</div>
        </button>

        <button
          onClick={() => setStatusFilter('rejected')}
          className={`neu-card p-4 rounded-2xl text-left cursor-pointer transition-all ${
            statusFilter === 'rejected' ? 'border-2 border-amber-600' : ''
          }`}
        >
          <div className="text-[11px] font-mono text-slate-400 uppercase">Rejected (Not Blocked)</div>
          <div className="text-xl sm:text-2xl font-extrabold text-amber-700 dark:text-amber-300 mt-0.5">
            {rejectedCount}
          </div>
          <div className="text-[10px] text-slate-500 mt-1">Can re-apply with corrected info</div>
        </button>

        <button
          onClick={() => setStatusFilter('blocked')}
          className={`neu-card p-4 rounded-2xl text-left cursor-pointer transition-all ${
            statusFilter === 'blocked' ? 'border-2 border-rose-500' : ''
          }`}
        >
          <div className="text-[11px] font-mono text-slate-400 uppercase">Blocked Accounts</div>
          <div className="text-xl sm:text-2xl font-extrabold text-rose-600 dark:text-rose-400 mt-0.5">
            {blockedCount}
          </div>
          <div className="text-[10px] text-slate-500 mt-1">Unblockable from menu</div>
        </button>
      </div>

      {/* Search & Filter Bar */}
      <div className="neu-card p-4 rounded-2xl flex flex-col sm:flex-row items-center justify-between gap-3">
        <div className="relative w-full sm:w-80">
          <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by student, room, roll no..."
            className="w-full pl-10 pr-3.5 py-2 neu-inset rounded-xl bg-transparent text-xs text-slate-800 dark:text-white focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap items-center gap-1.5 w-full sm:w-auto neu-inset p-1 rounded-xl">
          {(['pending', 'approved', 'rejected', 'blocked', 'all'] as const).map((tab) => (
            <button
              key={tab}
              onClick={() => setStatusFilter(tab)}
              className={`px-3 py-1 text-xs font-semibold rounded-lg capitalize cursor-pointer transition-all ${
                statusFilter === tab
                  ? 'neu-raised-sm text-blue-600 dark:text-blue-400 font-bold'
                  : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
              }`}
            >
              {tab === 'all' ? 'All' : tab === 'rejected' ? 'Rejected' : tab === 'blocked' ? 'Blocked' : tab}
            </button>
          ))}
        </div>
      </div>

      {/* Requests List */}
      {loading ? (
        <div className="neu-card p-12 rounded-3xl text-center">
          <Loader2 className="w-8 h-8 animate-spin mx-auto text-blue-500 mb-2" />
          <p className="text-xs text-slate-500">Loading student requests...</p>
        </div>
      ) : filteredRequests.length === 0 ? (
        <div className="neu-card p-12 rounded-3xl text-center space-y-2">
          <div className="w-12 h-12 neu-icon-well rounded-2xl flex items-center justify-center mx-auto text-slate-400">
            <Users className="w-6 h-6" />
          </div>
          <h3 className="font-syne text-base font-bold text-slate-800 dark:text-white">
            No {statusFilter !== 'all' ? statusFilter : ''} requests found
          </h3>
          <p className="text-xs text-slate-500 max-w-sm mx-auto">
            {statusFilter === 'pending'
              ? 'Great! All student join requests for this block have been reviewed.'
              : 'No join records match your current filter or search criteria.'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredRequests.map((req) => {
            const isProcessing = processingId === req.id;
            return (
              <div
                key={req.id}
                className="neu-card p-5 rounded-2xl space-y-3.5 relative border border-white/60 dark:border-white/5"
              >
                {/* Header */}
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-start gap-3">
                    <div className="w-10 h-10 neu-icon-well rounded-xl flex items-center justify-center font-bold text-sm text-blue-600 dark:text-blue-400 shrink-0">
                      {req.studentName.slice(0, 2).toUpperCase()}
                    </div>
                    <div>
                      <h4 className="font-bold text-sm text-slate-800 dark:text-white leading-tight">
                        {req.studentName}
                      </h4>
                      <div className="flex items-center gap-2 mt-1 text-[11px] text-slate-500">
                        <span className="flex items-center gap-1 font-semibold text-slate-700 dark:text-slate-300">
                          <DoorOpen className="w-3.5 h-3.5 text-blue-500" />
                          Room {req.room}
                        </span>
                        {req.rollNo && (
                          <span className="flex items-center gap-1 font-mono">
                            <GraduationCap className="w-3.5 h-3.5 text-slate-400" />
                            {req.rollNo}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <span
                    className={`text-[10px] font-bold uppercase tracking-wider px-2.5 py-1 rounded-full ${
                      req.status === 'pending'
                        ? 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20'
                        : req.status === 'approved'
                        ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20'
                        : req.status === 'rejected'
                        ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30'
                        : 'bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20'
                    }`}
                  >
                    {req.status === 'rejected' ? 'Rejected (Not Blocked)' : req.status}
                  </span>
                </div>

                {/* Details */}
                <div className="neu-inset-sm p-2.5 rounded-xl space-y-1 text-[11px] text-slate-600 dark:text-slate-300">
                  {req.studentEmail && (
                    <div className="flex items-center gap-2 truncate">
                      <Mail className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <span className="truncate">{req.studentEmail}</span>
                    </div>
                  )}
                  {req.studentPhone && (
                    <div className="flex items-center gap-2">
                      <Phone className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <span>{req.studentPhone}</span>
                    </div>
                  )}
                  {req.course && (
                    <div className="flex items-center gap-2">
                      <GraduationCap className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <span>{req.course}</span>
                    </div>
                  )}
                  <div className="flex items-center gap-2 text-slate-400 pt-0.5">
                    <Clock className="w-3.5 h-3.5 shrink-0" />
                    <span>Requested: {new Date(req.createdAt).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}</span>
                  </div>
                  {req.rejectionReason && (
                    <div className="text-amber-700 dark:text-amber-400 text-[10px] pt-1 font-medium">
                      Decline reason: {req.rejectionReason}
                    </div>
                  )}
                  {req.blockedReason && (
                    <div className="text-rose-600 dark:text-rose-400 text-[10px] pt-1 font-medium">
                      Blocked reason: {req.blockedReason}
                    </div>
                  )}
                </div>

                {/* Action buttons (Chief Warden only) */}
                {req.status === 'pending' && (
                  isChief ? (
                    <div className="flex items-center gap-2 pt-1">
                      <button
                        onClick={() => handleAccept(req)}
                        disabled={isProcessing}
                        className="flex-1 py-2 px-3 neu-btn-primary rounded-xl font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer shadow-sm hover:scale-[1.01] transition-transform"
                      >
                        {isProcessing ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <UserCheck className="w-3.5 h-3.5" />
                        )}
                        <span>Accept & Grant</span>
                      </button>

                      <button
                        onClick={() => {
                          setRejectingRequest(req);
                          setRejectReason('Room number or details do not match hostel admission records.');
                        }}
                        disabled={isProcessing}
                        className="py-2 px-2.5 neu-btn rounded-xl font-bold text-xs text-amber-700 dark:text-amber-400 flex items-center justify-center gap-1 cursor-pointer hover:bg-amber-500/10 transition-colors"
                        title="Decline request without blocking user (they can re-apply)"
                      >
                        <UserX className="w-3.5 h-3.5" />
                        <span>Reject</span>
                      </button>

                      <button
                        onClick={() => {
                          setBlockingRequest(req);
                          setBlockReason('Unauthorized outsider or invalid account.');
                        }}
                        disabled={isProcessing}
                        className="py-2 px-2.5 neu-btn rounded-xl font-bold text-xs text-rose-600 dark:text-rose-400 flex items-center justify-center gap-1 cursor-pointer hover:bg-rose-500/10 transition-colors"
                        title="Block member from hostel block"
                      >
                        <Ban className="w-3.5 h-3.5" />
                        <span>Block</span>
                      </button>
                    </div>
                  ) : (
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 font-semibold flex items-center gap-1.5 pt-1">
                      <ShieldCheck className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                      <span>View only — Chief Warden reviews & approves join requests</span>
                    </div>
                  )
                )}

                {req.status === 'rejected' && (
                  <div className="flex items-center justify-between gap-2 pt-1">
                    <div className="text-[11px] text-amber-600 dark:text-amber-400 font-semibold flex items-center gap-1">
                      <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                      <span>Rejected (Student not blocked; can re-apply)</span>
                    </div>
                    {isChief && (
                      <button
                        onClick={() => {
                          setBlockingRequest(req);
                          setBlockReason('Persistent invalid requests or unauthorized person.');
                        }}
                        className="text-[10px] font-bold text-rose-600 dark:text-rose-400 hover:underline flex items-center gap-0.5 cursor-pointer"
                      >
                        <Ban className="w-3 h-3" />
                        <span>Block instead</span>
                      </button>
                    )}
                  </div>
                )}

                {req.status === 'approved' && (
                  <div className="text-[11px] text-emerald-600 dark:text-emerald-400 font-semibold flex items-center gap-1.5 pt-1">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Verified resident of {warden.block || 'Hostel'}</span>
                  </div>
                )}

                {req.status === 'blocked' && (
                  <div className="flex items-center justify-between text-[11px] text-rose-600 dark:text-rose-400 font-semibold pt-1">
                    <div className="flex items-center gap-1.5">
                      <Lock className="w-3.5 h-3.5" />
                      <span>Account Blocked</span>
                    </div>
                    {onGoToBlockedMembers && (
                      <button
                        onClick={onGoToBlockedMembers}
                        className="text-[10px] font-bold underline flex items-center gap-1 cursor-pointer"
                      >
                        <span>Manage in Blocked Members</span>
                        <ArrowRight className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Reject Modal (Explicit: DOES NOT BLOCK) */}
      {rejectingRequest && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0F0B08]/75 overscroll-contain">
          <div className="neu-card rounded-3xl max-w-md w-full p-6 shadow-2xl space-y-4">
            <div className="flex items-center gap-3">
              <div className="neu-icon-well w-10 h-10 rounded-xl flex items-center justify-center text-amber-600 dark:text-amber-400">
                <UserX className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-syne font-bold text-base text-slate-800 dark:text-white">
                  Reject Join Request
                </h3>
                <p className="text-xs text-slate-500">
                  Decline {rejectingRequest.studentName} (Room {rejectingRequest.room})
                </p>
              </div>
            </div>

            <div className="p-3 neu-inset-sm rounded-xl bg-amber-500/10 border border-amber-500/20 text-xs text-amber-800 dark:text-amber-300">
              <strong className="font-bold">Note:</strong> Rejecting will <em>NOT</em> block this student. They can correct their room number or details and submit a new join request.
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Reason for Rejection:
              </label>
              <textarea
                rows={3}
                value={rejectReason}
                onChange={(e) => setRejectReason(e.target.value)}
                placeholder="e.g. Room number does not match roster / Invalid roll number"
                className="w-full p-3 neu-inset rounded-xl bg-transparent text-xs text-slate-800 dark:text-white focus:outline-none"
              />
              <div className="flex flex-wrap gap-1.5 mt-2">
                {[
                  'Room number mismatch',
                  'Not in official resident roster',
                  'Invalid roll number / registration',
                  'Duplicate join request',
                ].map((chip) => (
                  <button
                    key={chip}
                    type="button"
                    onClick={() => setRejectReason(chip)}
                    className="text-[10px] px-2 py-0.5 rounded-md neu-inset text-slate-600 dark:text-slate-300 hover:text-slate-900 cursor-pointer"
                  >
                    {chip}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setRejectingRequest(null)}
                className="px-4 py-2 neu-btn rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleRejectConfirm}
                className="px-4 py-2 neu-btn rounded-xl text-xs font-bold text-amber-700 dark:text-amber-400 hover:bg-amber-500/10 cursor-pointer"
              >
                Confirm Rejection (Allow Re-apply)
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Block Modal (Explicit: BLOCKS USER, MANAGED IN BLOCKED LIST) */}
      {blockingRequest && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0F0B08]/75 overscroll-contain">
          <div className="neu-card rounded-3xl max-w-md w-full p-6 shadow-2xl space-y-4">
            <div className="flex items-center gap-3">
              <div className="neu-icon-well w-10 h-10 rounded-xl flex items-center justify-center text-rose-600 dark:text-rose-400">
                <Ban className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-syne font-bold text-base text-slate-800 dark:text-white">
                  Block Member
                </h3>
                <p className="text-xs text-slate-500">
                  Block {blockingRequest.studentName} from this hostel block
                </p>
              </div>
            </div>

            <div className="p-3 neu-inset-sm rounded-xl bg-rose-500/10 border border-rose-500/20 text-xs text-rose-800 dark:text-rose-300">
              <strong className="font-bold">Important:</strong> Blocking prohibits this user from submitting join requests or complaints. They will be added to the <strong>Blocked Members</strong> list in your menu, where you can unblock them at any time.
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Reason for Blocking:
              </label>
              <textarea
                rows={3}
                value={blockReason}
                onChange={(e) => setBlockReason(e.target.value)}
                placeholder="e.g. Unauthorized outsider / Repeated harassment / Spammer"
                className="w-full p-3 neu-inset rounded-xl bg-transparent text-xs text-slate-800 dark:text-white focus:outline-none"
              />
              <div className="flex flex-wrap gap-1.5 mt-2">
                {[
                  'Unauthorized outsider',
                  'Spam / Fake account',
                  'Disciplinary violation',
                  'Banned resident',
                ].map((chip) => (
                  <button
                    key={chip}
                    type="button"
                    onClick={() => setBlockReason(chip)}
                    className="text-[10px] px-2 py-0.5 rounded-md neu-inset text-slate-600 dark:text-slate-300 hover:text-slate-900 cursor-pointer"
                  >
                    {chip}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setBlockingRequest(null)}
                className="px-4 py-2 neu-btn rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleBlockConfirm}
                className="px-4 py-2 neu-btn rounded-xl text-xs font-bold text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 cursor-pointer"
              >
                Confirm Block
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
