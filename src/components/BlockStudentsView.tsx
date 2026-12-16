import React, { useState, useEffect } from 'react';
import { WardenUser, StudentUser, Complaint } from '../types';
import {
  subscribeBlockStudents,
  removeStudentFromBlock,
  blockStudentMember,
} from '../services/wardenManagementService';
import {
  Users,
  Search,
  DoorOpen,
  Mail,
  Phone,
  GraduationCap,
  Download,
  Trash2,
  AlertCircle,
  CheckCircle2,
  Calendar,
  Loader2,
  ClipboardList,
  Ban,
  Lock,
} from 'lucide-react';

interface BlockStudentsViewProps {
  warden: WardenUser;
  complaints: Complaint[];
  onOpenJoinRequests: () => void;
  onGoToBlockedMembers?: () => void;
}

export const BlockStudentsView: React.FC<BlockStudentsViewProps> = ({
  warden,
  complaints,
  onOpenJoinRequests,
  onGoToBlockedMembers,
}) => {
  const [students, setStudents] = useState<StudentUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [roomFilter, setRoomFilter] = useState('');
  const [removingStudent, setRemovingStudent] = useState<StudentUser | null>(null);
  const [blockingStudent, setBlockingStudent] = useState<StudentUser | null>(null);
  const [blockReason, setBlockReason] = useState('Disciplinary violation / removed resident.');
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
    const unsubscribe = subscribeBlockStudents(blockId, (list) => {
      setStudents(list);
      setLoading(false);
    });
    return () => unsubscribe();
  }, [blockId]);

  const handleRemoveConfirm = async () => {
    if (!removingStudent) return;
    try {
      const res = await removeStudentFromBlock(removingStudent.id, warden);
      if (res.success) {
        setActionNotice(`Removed ${removingStudent.name} from ${blockName} roster.`);
        setRemovingStudent(null);
      } else {
        setActionNotice(res.error || 'Failed to remove student.');
      }
      setTimeout(() => setActionNotice(null), 4000);
    } catch {
      setActionNotice('Failed to remove student.');
    }
  };

  const handleBlockConfirm = async () => {
    if (!blockingStudent) return;
    try {
      const res = await blockStudentMember(blockingStudent, blockReason, warden);
      if (res.success) {
        setActionNotice(`Blocked ${blockingStudent.name}. You can unblock them anytime from Blocked Members.`);
        setBlockingStudent(null);
      } else {
        setActionNotice(res.error || 'Failed to block student.');
      }
      setTimeout(() => setActionNotice(null), 4000);
    } catch {
      setActionNotice('Failed to block student.');
    }
  };

  const handleExportCSV = () => {
    if (students.length === 0) return;
    const headers = ['Name', 'Room', 'Roll No', 'Course', 'Email', 'Phone', 'Hostel Code', 'Status'];
    const rows = students.map((s) => [
      `"${s.name}"`,
      `"${s.room || ''}"`,
      `"${s.rollNo || ''}"`,
      `"${s.course || ''}"`,
      `"${s.email || ''}"`,
      `"${s.phone || ''}"`,
      `"${s.hostelCode || ''}"`,
      `"${s.approvalStatus || 'approved'}"`,
    ]);
    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map((e) => e.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `${hostelCode}_students_roster_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // Only display verified, approved students in the official block roster
  const verifiedStudents = students.filter(
    (s) => s.approvalStatus === 'approved' || (!s.approvalStatus && s.room !== 'Unassigned')
  );

  const pendingStudentsCount = students.filter((s) => s.approvalStatus === 'pending').length;

  const filteredStudents = verifiedStudents.filter((s) => {
    const q = searchQuery.toLowerCase().trim();
    const matchesSearch =
      !q ||
      s.name.toLowerCase().includes(q) ||
      s.room.toLowerCase().includes(q) ||
      (s.email && s.email.toLowerCase().includes(q)) ||
      (s.rollNo && s.rollNo.toLowerCase().includes(q)) ||
      (s.course && s.course.toLowerCase().includes(q));

    const matchesRoom = !roomFilter || s.room.toLowerCase().includes(roomFilter.toLowerCase());
    return matchesSearch && matchesRoom;
  });

  const totalResidents = verifiedStudents.length;
  const occupiedRooms = new Set(verifiedStudents.map((s) => s.room).filter((r) => r && r !== 'Unassigned')).size;

  // Calculate complaint stats per student
  const getStudentComplaintStats = (studentId: string, studentName: string) => {
    const userComplaints = complaints.filter(
      (c) => c.studentId === studentId || c.student.toLowerCase() === studentName.toLowerCase()
    );
    const openCount = userComplaints.filter((c) => c.status !== 'Resolved').length;
    const resolvedCount = userComplaints.filter((c) => c.status === 'Resolved').length;
    return { total: userComplaints.length, open: openCount, resolved: resolvedCount };
  };

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 neu-card p-6 rounded-3xl">
        <div className="flex items-center gap-3.5">
          <div className="neu-icon-well w-12 h-12 rounded-2xl flex items-center justify-center text-blue-600 dark:text-blue-400 shrink-0">
            <Users className="w-6 h-6" />
          </div>
          <div>
            <h1 className="font-syne text-xl sm:text-2xl font-bold text-slate-800 dark:text-white">
              Block Students Roster
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Verified resident students assigned to <strong className="text-slate-700 dark:text-slate-200">{blockName}</strong> ({hostelCode})
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto">
          <button
            onClick={handleExportCSV}
            disabled={students.length === 0}
            className="px-3.5 py-2 neu-btn rounded-xl font-bold text-xs text-slate-700 dark:text-slate-200 flex items-center gap-1.5 cursor-pointer active:neu-pressed disabled:opacity-50"
          >
            <Download className="w-4 h-4" />
            <span>Export Roster CSV</span>
          </button>
          <button
            onClick={onOpenJoinRequests}
            className="px-3.5 py-2 neu-btn-primary rounded-xl font-bold text-xs flex items-center gap-1.5 cursor-pointer shadow-md"
          >
            <span>Review Join Requests</span>
          </button>
        </div>
      </div>

      {actionNotice && (
        <div className="p-3 rounded-lg bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900/50 text-emerald-700 dark:text-emerald-300 text-xs flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span className="font-medium">{actionNotice}</span>
        </div>
      )}

      {/* Metrics Row */}
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 sm:gap-4">
        <div className="neu-card p-4 rounded-2xl">
          <div className="text-[11px] font-mono text-slate-400 uppercase">Total Residents</div>
          <div className="text-2xl sm:text-3xl font-extrabold text-blue-600 dark:text-blue-400 mt-0.5">
            {totalResidents}
          </div>
          <div className="text-[10px] text-slate-500 mt-1">Verified block members</div>
        </div>

        <div className="neu-card p-4 rounded-2xl">
          <div className="text-[11px] font-mono text-slate-400 uppercase">Occupied Rooms</div>
          <div className="text-2xl sm:text-3xl font-extrabold text-emerald-600 dark:text-emerald-400 mt-0.5">
            {occupiedRooms}
          </div>
          <div className="text-[10px] text-slate-500 mt-1">Active residential rooms</div>
        </div>

        <div className="neu-card p-4 rounded-2xl col-span-2 sm:col-span-1">
          <div className="text-[11px] font-mono text-slate-400 uppercase">Active Join Code</div>
          <div className="text-xl sm:text-2xl font-mono font-extrabold text-amber-600 dark:text-amber-400 mt-0.5 tracking-wider">
            {hostelCode}
          </div>
          <div className="text-[10px] text-slate-500 mt-1">Join code for this block</div>
        </div>
      </div>

      {/* Search & Filter Bar */}
      <div className="neu-card p-4 rounded-2xl flex flex-col sm:flex-row items-center justify-between gap-3">
        <div className="relative w-full sm:w-80">
          <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by student name, room, roll no..."
            className="w-full pl-10 pr-3.5 py-2 neu-inset rounded-xl bg-transparent text-xs text-slate-800 dark:text-white focus:outline-none"
          />
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto">
          <div className="relative flex-1 sm:w-44">
            <DoorOpen className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={roomFilter}
              onChange={(e) => setRoomFilter(e.target.value)}
              placeholder="Filter Room..."
              className="w-full pl-9 pr-3 py-2 neu-inset rounded-xl bg-transparent text-xs text-slate-800 dark:text-white focus:outline-none"
            />
          </div>
          {(searchQuery || roomFilter) && (
            <button
              onClick={() => {
                setSearchQuery('');
                setRoomFilter('');
              }}
              className="px-3 py-2 neu-btn rounded-xl text-xs font-semibold text-slate-500 hover:text-slate-800 cursor-pointer"
            >
              Reset
            </button>
          )}
        </div>
      </div>

      {/* Roster Cards / Table */}
      {loading ? (
        <div className="neu-card p-12 rounded-3xl text-center">
          <Loader2 className="w-8 h-8 animate-spin mx-auto text-blue-500 mb-2" />
          <p className="text-xs text-slate-500">Loading block student directory...</p>
        </div>
      ) : filteredStudents.length === 0 ? (
        <div className="neu-card p-12 rounded-3xl text-center space-y-3">
          <div className="w-12 h-12 neu-icon-well rounded-2xl flex items-center justify-center mx-auto text-slate-400">
            <Users className="w-6 h-6" />
          </div>
          <h3 className="font-syne text-base font-bold text-slate-800 dark:text-white">
            No students found in this block
          </h3>
          <p className="text-xs text-slate-500 max-w-md mx-auto">
            {searchQuery || roomFilter
              ? 'No resident matches your search filter.'
              : `Share your Join Code (${hostelCode}) with students. Once they submit their join requests, accept them to build your roster.`}
          </p>
          <button
            onClick={onOpenJoinRequests}
            className="neu-btn-primary px-4 py-2 rounded-xl text-xs font-bold"
          >
            Check Pending Requests
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredStudents.map((student) => {
            const stats = getStudentComplaintStats(student.id, student.name);
            return (
              <div
                key={student.id}
                className="neu-card p-5 rounded-2xl space-y-3 relative border border-white/60 dark:border-white/5 flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-start gap-3 min-w-0">
                      <div className="w-10 h-10 neu-icon-well rounded-xl flex items-center justify-center font-bold text-sm text-blue-600 dark:text-blue-400 shrink-0">
                        {student.name.slice(0, 2).toUpperCase()}
                      </div>
                      <div className="min-w-0">
                        <h4 className="font-bold text-sm text-slate-800 dark:text-white truncate">
                          {student.name}
                        </h4>
                        <div className="inline-flex items-center gap-1.5 mt-0.5 px-2 py-0.5 rounded-lg bg-blue-500/10 text-blue-600 dark:text-blue-400 text-xs font-bold">
                          <DoorOpen className="w-3 h-3" />
                          <span>Room {student.room || 'Unassigned'}</span>
                        </div>
                      </div>
                    </div>

                    {isChief && (
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          onClick={() => {
                            setBlockingStudent(student);
                            setBlockReason('Disciplinary violation / restricted resident.');
                          }}
                          title="Block student from block (can unblock anytime)"
                          className="p-1.5 rounded-lg text-slate-400 hover:text-amber-600 hover:bg-amber-500/10 transition-colors cursor-pointer"
                        >
                          <Ban className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => setRemovingStudent(student)}
                          title="Remove student from roster"
                          className="p-1.5 rounded-lg text-slate-400 hover:text-rose-500 hover:bg-rose-500/10 transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Student details */}
                  <div className="mt-3 neu-inset-sm p-3 rounded-xl space-y-1.5 text-[11px] text-slate-600 dark:text-slate-300">
                    {student.rollNo && (
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-slate-400 text-[10px]">ROLL NO:</span>
                        <span className="font-mono font-bold text-slate-800 dark:text-white">{student.rollNo}</span>
                      </div>
                    )}
                    {student.course && (
                      <div className="flex items-center gap-2 truncate">
                        <GraduationCap className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        <span className="truncate">{student.course}</span>
                      </div>
                    )}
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
                  </div>
                </div>

                {/* Complaint History Summary */}
                <div className="pt-2 border-t border-slate-200/50 dark:border-white/5 flex items-center justify-between text-[11px]">
                  <span className="text-slate-400 font-mono text-[10px]">GRIEVANCES:</span>
                  <div className="flex items-center gap-2">
                    {stats.open > 0 ? (
                      <span className="px-2 py-0.5 rounded-full bg-amber-500/10 text-amber-600 dark:text-amber-400 font-bold text-[10px]">
                        {stats.open} Open
                      </span>
                    ) : (
                      <span className="text-slate-400 text-[10px]">0 Open</span>
                    )}
                    <span className="text-emerald-600 dark:text-emerald-400 font-bold text-[10px]">
                      {stats.resolved} Resolved
                    </span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Remove Confirmation Dialog */}
      {removingStudent && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0F0B08]/75 overscroll-contain">
          <div className="neu-card rounded-3xl max-w-md w-full p-6 shadow-2xl space-y-4">
            <div className="flex items-center gap-3 text-rose-600 dark:text-rose-400">
              <div className="neu-icon-well w-10 h-10 rounded-xl flex items-center justify-center">
                <Trash2 className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-syne font-bold text-base text-slate-800 dark:text-white">
                  Remove Resident Student
                </h3>
                <p className="text-xs text-slate-500">
                  {removingStudent.name} (Room {removingStudent.room})
                </p>
              </div>
            </div>

            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              Are you sure you want to remove this student from <strong>{blockName}</strong>? They will be unlinked from this block and will need to request to join again if needed.
            </p>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setRemovingStudent(null)}
                className="px-4 py-2 neu-btn rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleRemoveConfirm}
                className="px-4 py-2 neu-btn rounded-xl text-xs font-bold text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 cursor-pointer"
              >
                Remove from Roster
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Block Confirmation Dialog */}
      {blockingStudent && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0F0B08]/75 overscroll-contain">
          <div className="neu-card rounded-3xl max-w-md w-full p-6 shadow-2xl space-y-4">
            <div className="flex items-center gap-3 text-rose-600 dark:text-rose-400">
              <div className="neu-icon-well w-10 h-10 rounded-xl flex items-center justify-center">
                <Ban className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-syne font-bold text-base text-slate-800 dark:text-white">
                  Block Resident Student
                </h3>
                <p className="text-xs text-slate-500">
                  {blockingStudent.name} (Room {blockingStudent.room})
                </p>
              </div>
            </div>

            <div className="p-3 neu-inset-sm rounded-xl bg-rose-500/10 border border-rose-500/20 text-xs text-rose-800 dark:text-rose-300">
              <strong className="font-bold">Notice:</strong> Blocking will prevent this student from submitting any complaints or access. You can unblock them at any time from the <strong>Blocked Members</strong> menu.
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Reason for Block:
              </label>
              <textarea
                rows={3}
                value={blockReason}
                onChange={(e) => setBlockReason(e.target.value)}
                placeholder="e.g. Serious hostel discipline violation / Suspended"
                className="w-full p-3 neu-inset rounded-xl bg-transparent text-xs text-slate-800 dark:text-white focus:outline-none"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setBlockingStudent(null)}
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
