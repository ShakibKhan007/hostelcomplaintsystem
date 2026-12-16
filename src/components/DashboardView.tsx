import React, { useState } from 'react';
import { Complaint, formatComplaintDate, AuthUser } from '../types';
import { PriorityBadge, StatusBadge } from './Badges';
import {
  BookOpen,
  AlertTriangle,
  ClipboardList,
  Trash2,
  Share2,
  Copy,
  Check,
  Building2,
  Ticket,
  Plus,
  Tv,
  Clock,
  TrendingUp,
  Sparkles,
  ChevronRight,
  KeyRound,
  ShieldAlert,
  Users,
  Briefcase,
  RefreshCw,
  Search,
  Download,
  FileSpreadsheet,
  Ban,
  ImageOff,
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { EmptyRegisterModal } from './EmptyRegisterModal';
import { useResolvedPhotoUrl } from '../hooks/useResolvedPhotoUrl';

interface DashboardViewProps {
  complaints: Complaint[];
  onSelectComplaint: (complaint: Complaint) => void;
  onGoToComplaints?: () => void;
  onGoToRegister: () => void;
  onResetComplaints?: () => void;
  onClearAllComplaints?: () => Promise<void> | void;
  isWarden: boolean;
  isChief?: boolean;
  currentUser?: AuthUser | null;
  onOpenRotateCodeModal?: () => void;
  onGoToJoinRequests?: () => void;
  onGoToStudentsRoster?: () => void;
  onGoToStaffAdmin?: () => void;
  onGoToBlockedMembers?: () => void;
  pendingJoinRequestsCount?: number;
  blockedMembersCount?: number;
}

export const DashboardComplaintItem: React.FC<{
  item: Complaint;
  onSelectComplaint: (complaint: Complaint) => void;
  initialPhotoError?: boolean;
}> = ({ item, onSelectComplaint, initialPhotoError = false }) => {
  const hasPhoto = Boolean(item.photoUrl && item.photoUrl.trim().length > 0);
  const {
    src: resolvedPhotoSrc,
    isLoading: isPhotoLoading,
    hasError: photoError,
    markError,
  } = useResolvedPhotoUrl(hasPhoto ? item.photoUrl : null, initialPhotoError);

  return (
    <div
      onClick={() => onSelectComplaint(item)}
      className="p-3.5 sm:p-4 rounded-xl flex items-center justify-between gap-3 neu-btn text-left mb-2.5 transition-transform duration-150 hover:-translate-y-0.5 active:scale-[0.99] cursor-pointer group"
    >
      <div className="flex items-center gap-3.5 min-w-0 flex-1">
        <div className="neu-inset-sm w-9 h-9 rounded-lg flex items-center justify-center shrink-0 text-slate-500 font-mono text-[11px] font-bold group-hover:text-blue-600 transition-colors">
          #{item.id.replace(/[^0-9]/g, '').slice(-3) || '01'}
        </div>

        {hasPhoto && (
          <div
            data-testid={`complaint-thumbnail-${item.id}`}
            className="neu-inset-sm w-11 h-11 sm:w-12 sm:h-12 rounded-lg overflow-hidden shrink-0 flex items-center justify-center bg-slate-100/70 dark:bg-slate-800/70 border border-slate-200/60 dark:border-white/10"
          >
            {isPhotoLoading ? (
              <div className="w-full h-full animate-pulse bg-[#DFD0B8]/60 dark:bg-[#2A211A]/60" />
            ) : !photoError && resolvedPhotoSrc ? (
              <img
                src={resolvedPhotoSrc}
                alt={`Attachment for ${item.title}`}
                loading="lazy"
                decoding="async"
                onError={markError}
                className="w-full h-full object-cover"
              />
            ) : (
              <div
                role="status"
                aria-label="Photo unavailable"
                className="flex flex-col items-center justify-center text-center px-1 text-[9px] leading-tight font-medium text-slate-500 dark:text-slate-400"
              >
                <ImageOff className="w-3.5 h-3.5 mb-0.5 text-slate-400 shrink-0" />
                <span>Photo unavailable</span>
              </div>
            )}
          </div>
        )}

        <div className="min-w-0 flex-1">
          <div className="font-semibold text-sm sm:text-base text-slate-800 dark:text-slate-100 group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors truncate">
            {item.title}
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 truncate flex items-center gap-2">
            <span>Room {item.room}</span>
            <span>·</span>
            <span>{item.student}</span>
            <span>·</span>
            <span className="flex items-center gap-1">
              <Clock className="w-3 h-3 text-slate-400" />
              {formatComplaintDate(item)}
            </span>
          </div>
        </div>
      </div>

      <div className="flex items-center gap-2 shrink-0">
        <PriorityBadge priority={item.priority} size="sm" />
        <StatusBadge status={item.status} size="sm" />
        <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-blue-600 transition-colors hidden sm:block" />
      </div>
    </div>
  );
};

export const DashboardView: React.FC<DashboardViewProps> = ({
  complaints,
  onSelectComplaint,
  onGoToComplaints,
  onGoToRegister,
  onResetComplaints,
  onClearAllComplaints,
  isWarden,
  isChief = false,
  currentUser,
  onOpenRotateCodeModal,
  onGoToJoinRequests,
  onGoToStudentsRoster,
  onGoToStaffAdmin,
  onGoToBlockedMembers,
  pendingJoinRequestsCount = 0,
  blockedMembersCount = 0,
}) => {
  const [showClearModal, setShowClearModal] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'pending' | 'in_progress' | 'resolved' | 'high'>('all');

  const hostelCode = currentUser?.hostelCode || 'BLOCK-A';
  const hostelName = currentUser?.hostelName || currentUser?.block || 'Boys Hostel - Block A';

  const handleExportCsv = () => {
    if (complaints.length === 0) return;
    const headers = ['ID', 'Student', 'Room', 'Category', 'Priority', 'Status', 'Title', 'Date', 'Assigned To'];

    const sanitizeCell = (val: string | undefined | null) => {
      let stringVal = String(val ?? '').replace(/"/g, '""').replace(/\n/g, ' ');
      // Neutralize CSV formula injection triggers: =, +, -, @, \t, \r (V-15)
      if (/^[=+\-@\t\r]/.test(stringVal)) {
        stringVal = `'${stringVal}`;
      }
      return `"${stringVal}"`;
    };

    const rows = complaints.map((c) => [
      sanitizeCell(c.id),
      sanitizeCell(c.student),
      sanitizeCell(c.room),
      sanitizeCell(c.category),
      sanitizeCell(c.priority),
      sanitizeCell(c.status),
      sanitizeCell(c.title),
      sanitizeCell(c.date),
      sanitizeCell(c.assignedTo || 'Unassigned'),
    ]);
    const csvContent = '\ufeff' + [headers.map(sanitizeCell).join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', `Hostel_Complaints_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const filteredRecentComplaints = complaints
    .slice()
    .filter((c) => {
      if (statusFilter === 'pending' && !(c.status === 'Pending' || c.status === 'New')) return false;
      if (statusFilter === 'in_progress' && c.status !== 'In Progress') return false;
      if (statusFilter === 'resolved' && c.status !== 'Resolved') return false;
      if (statusFilter === 'high' && !(c.priority === 'High' && c.status !== 'Resolved')) return false;

      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        return (
          c.title.toLowerCase().includes(q) ||
          c.student.toLowerCase().includes(q) ||
          c.room.toLowerCase().includes(q) ||
          c.category.toLowerCase().includes(q) ||
          c.id.toLowerCase().includes(q)
        );
      }
      return true;
    });

  const handleCopyCode = () => {
    navigator.clipboard.writeText(hostelCode);
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 2000);
  };

  const handleCopyLink = () => {
    const inviteUrl = `${window.location.origin}${window.location.pathname}?joinCode=${encodeURIComponent(hostelCode)}`;
    navigator.clipboard.writeText(inviteUrl);
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2000);
  };

  const total = complaints.length;
  const pending = complaints.filter(
    (c) => c.status === 'Pending' || c.status === 'New'
  ).length;
  const inProgress = complaints.filter((c) => c.status === 'In Progress').length;
  const resolved = complaints.filter((c) => c.status === 'Resolved').length;

  const highPriority = complaints.filter(
    (c) => c.priority === 'High' && c.status !== 'Resolved'
  ).length;
  const mediumPriority = complaints.filter(
    (c) => c.priority === 'Medium' && c.status !== 'Resolved'
  ).length;
  const lowPriority = complaints.filter(
    (c) => c.priority === 'Low' && c.status !== 'Resolved'
  ).length;

  const totalActive = highPriority + mediumPriority + lowPriority || 1;

  // Category counts
  const categoryCounts: Record<string, number> = {};
  complaints.forEach((c) => {
    categoryCounts[c.category] = (categoryCounts[c.category] || 0) + 1;
  });

  const sortedCategories = Object.entries(categoryCounts)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 4);

  const formatTwoDigit = (n: number) => (n < 10 ? `0${n}` : `${n}`);

  // Dynamic time-based greeting
  const getGreeting = () => {
    const hour = new Date().getHours();
    if (hour >= 5 && hour < 12) return 'Good morning';
    if (hour >= 12 && hour < 17) return 'Good afternoon';
    if (hour >= 17 && hour < 22) return 'Good evening';
    return 'Good night';
  };

  return (
    <div className="space-y-6">
      {/* Top Greeting Banner (Matches Reference Image) */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-syne text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-800 dark:text-white">
            {getGreeting()}, {currentUser?.name || 'WARDEN'}
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Hostel maintenance operations, real-time ticket escalation, and facility dispatch.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          {onGoToComplaints && (
            <button
              onClick={onGoToComplaints}
              className="neu-btn px-4 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-2 cursor-pointer"
            >
              <ClipboardList className="w-4 h-4 text-blue-600" />
              <span>All Complaints</span>
            </button>
          )}
          <button
            onClick={onGoToRegister}
            className="neu-btn px-4 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-2 cursor-pointer"
          >
            <BookOpen className="w-4 h-4 text-indigo-600" />
            <span>Digital Register</span>
          </button>
          <button
            onClick={handleExportCsv}
            title="Download CSV Maintenance Audit Spreadsheet"
            className="neu-btn px-3.5 py-2 text-xs font-semibold text-emerald-600 dark:text-emerald-400 flex items-center gap-1.5 cursor-pointer hover:scale-[1.02]"
          >
            <Download className="w-4 h-4" />
            <span className="hidden sm:inline">Export CSV</span>
          </button>
        </div>
      </div>

      {/* 4 Stat Cards Row (Exact Match to Reference Image Style) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5">
        {/* Card 1: Total Registered */}
        <div className="neu-card p-5 flex flex-col justify-between hover:scale-[1.01] transition-transform">
          <div className="flex items-start justify-between">
            <div className="neu-icon-well w-11 h-11 flex items-center justify-center text-emerald-600 dark:text-emerald-400">
              <BookOpen className="w-5 h-5" />
            </div>
            <div className="text-3xl sm:text-4xl font-extrabold font-mono text-slate-800 dark:text-white leading-none">
              {formatTwoDigit(total)}
            </div>
          </div>
          <div className="mt-4">
            <div className="font-semibold text-sm text-slate-700 dark:text-slate-200">
              Total Complaints
            </div>
            <div className="text-xs text-slate-400 dark:text-slate-500 mt-0.5">
              All registered tickets
            </div>
          </div>
        </div>

        {/* Card 2: Open / Pending */}
        <div className="neu-card p-5 flex flex-col justify-between hover:scale-[1.01] transition-transform">
          <div className="flex items-start justify-between">
            <div className="neu-icon-well w-11 h-11 flex items-center justify-center text-blue-600 dark:text-blue-400">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <div className="text-3xl sm:text-4xl font-extrabold font-mono text-blue-600 dark:text-blue-400 leading-none">
              {formatTwoDigit(pending)}
            </div>
          </div>
          <div className="mt-4">
            <div className="font-semibold text-sm text-slate-700 dark:text-slate-200">
              Open Tickets
            </div>
            <div className="text-xs text-slate-400 dark:text-slate-500 mt-0.5">
              Awaiting action & dispatch
            </div>
          </div>
        </div>

        {/* Card 3: In Process */}
        <div className="neu-card p-5 flex flex-col justify-between hover:scale-[1.01] transition-transform">
          <div className="flex items-start justify-between">
            <div className="neu-icon-well w-11 h-11 flex items-center justify-center text-amber-500 dark:text-amber-400">
              <Clock className="w-5 h-5" />
            </div>
            <div className="text-3xl sm:text-4xl font-extrabold font-mono text-amber-600 dark:text-amber-400 leading-none">
              {formatTwoDigit(inProgress)}
            </div>
          </div>
          <div className="mt-4">
            <div className="font-semibold text-sm text-slate-700 dark:text-slate-200">
              In Progress
            </div>
            <div className="text-xs text-slate-400 dark:text-slate-500 mt-0.5">
              Assigned to technicians
            </div>
          </div>
        </div>

        {/* Card 4: Resolution Progress */}
        <div className="neu-card p-5 flex flex-col justify-between hover:scale-[1.01] transition-transform">
          <div className="flex items-start justify-between">
            <div className="neu-icon-well w-11 h-11 flex items-center justify-center text-purple-600 dark:text-purple-400">
              <TrendingUp className="w-5 h-5" />
            </div>
            <div className="text-3xl sm:text-4xl font-extrabold font-mono text-emerald-600 dark:text-emerald-400 leading-none">
              {total > 0 ? `${Math.round((resolved / total) * 100)}%` : '100%'}
            </div>
          </div>
          <div className="mt-4">
            <div className="font-semibold text-sm text-slate-700 dark:text-slate-200">
              Goal Progress
            </div>
            <div className="text-xs text-slate-400 dark:text-slate-500 mt-0.5">
              {resolved} resolved tickets
            </div>
          </div>
        </div>
      </div>

      {/* Quick Actions & Hostel Block Banner */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Quick Actions Container (2 cols) - Matches reference "Quick Actions" */}
        <div className="lg:col-span-2 neu-card p-6">
          <h2 className="font-syne text-lg font-bold text-slate-800 dark:text-white mb-4 flex items-center gap-2">
            <span>Quick Actions</span>
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <button
              onClick={onGoToRegister}
              className="neu-btn p-4 rounded-2xl flex items-center gap-3.5 text-left group cursor-pointer"
            >
              <div className="w-10 h-10 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center neu-icon-well shrink-0 group-hover:scale-105 transition-transform">
                <Plus className="w-5 h-5" />
              </div>
              <div>
                <div className="font-semibold text-sm text-slate-800 dark:text-slate-100 group-hover:text-blue-600 transition-colors">
                  Digital Register
                </div>
                <div className="text-xs text-slate-400 dark:text-slate-500">
                  Inspect & update entries
                </div>
              </div>
            </button>

            <button
              onClick={onGoToComplaints}
              className="neu-btn p-4 rounded-2xl flex items-center gap-3.5 text-left group cursor-pointer"
            >
              <div className="w-10 h-10 rounded-xl bg-blue-500/10 text-blue-600 dark:text-blue-400 flex items-center justify-center neu-icon-well shrink-0 group-hover:scale-105 transition-transform">
                <ClipboardList className="w-5 h-5" />
              </div>
              <div>
                <div className="font-semibold text-sm text-slate-800 dark:text-slate-100 group-hover:text-blue-600 transition-colors">
                  Filter Complaints
                </div>
                <div className="text-xs text-slate-400 dark:text-slate-500">
                  Search & sort by room
                </div>
              </div>
            </button>

            <button
              onClick={handleCopyLink}
              className="neu-btn p-4 rounded-2xl flex items-center gap-3.5 text-left group cursor-pointer"
            >
              <div className="w-10 h-10 rounded-xl bg-purple-500/10 text-purple-600 dark:text-purple-400 flex items-center justify-center neu-icon-well shrink-0 group-hover:scale-105 transition-transform">
                <Share2 className="w-5 h-5" />
              </div>
              <div>
                <div className="font-semibold text-sm text-slate-800 dark:text-slate-100 group-hover:text-blue-600 transition-colors">
                  {copiedLink ? 'Link Copied!' : 'Share Student Link'}
                </div>
                <div className="text-xs text-slate-400 dark:text-slate-500">
                  Direct hostel access URL
                </div>
              </div>
            </button>

            <button
              onClick={handleCopyCode}
              className="neu-btn p-4 rounded-2xl flex items-center gap-3.5 text-left group cursor-pointer"
            >
              <div className="w-10 h-10 rounded-xl bg-amber-500/10 text-amber-600 dark:text-amber-400 flex items-center justify-center neu-icon-well shrink-0 group-hover:scale-105 transition-transform">
                <Ticket className="w-5 h-5" />
              </div>
              <div>
                <div className="font-semibold text-sm text-slate-800 dark:text-slate-100 group-hover:text-blue-600 transition-colors">
                  {copiedCode ? 'Code Copied!' : `Join Code: ${hostelCode}`}
                </div>
                <div className="text-xs text-slate-400 dark:text-slate-500">
                  Click to copy join code
                </div>
              </div>
            </button>
          </div>
        </div>

        {/* Assigned Block Card (1 col) */}
        <div className="neu-card p-6 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-2">
              <span className="neu-inset-sm px-2.5 py-1 rounded-full text-[10px] font-mono font-bold text-blue-600 dark:text-blue-400 uppercase tracking-wider">
                Assigned Block
              </span>
              <Building2 className="w-5 h-5 text-blue-600 dark:text-blue-400" />
            </div>
            <h3 className="font-syne text-lg font-bold text-slate-800 dark:text-white mt-2">
              {hostelName}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              Complaints logged with this code appear directly in this dispatch console.
            </p>
          </div>

          <div className="mt-4 pt-4 border-t border-slate-300/40 dark:border-white/10 space-y-3">
            <div className="neu-inset p-3 rounded-xl flex items-center justify-between">
              <span className="text-xs font-mono text-slate-500">BLOCK CODE:</span>
              <span className="font-mono text-sm font-bold tracking-widest text-slate-800 dark:text-slate-100">
                {hostelCode}
              </span>
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={handleCopyCode}
                className="flex-1 neu-btn py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 flex items-center justify-center gap-2 cursor-pointer"
              >
                {copiedCode ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-500" />
                    <span>Copied!</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5 text-blue-600" />
                    <span>Copy Block Code</span>
                  </>
                )}
              </button>
              {isChief && onOpenRotateCodeModal && (
                <button
                  onClick={onOpenRotateCodeModal}
                  title="Rotate code if leaked"
                  className="neu-btn px-3 py-2 text-xs font-bold text-amber-600 dark:text-amber-400 flex items-center gap-1.5 cursor-pointer hover:scale-[1.02]"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Rotate</span>
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Warden Administration Quick Shortcuts */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        {onGoToJoinRequests && (
          <button
            onClick={onGoToJoinRequests}
            className="neu-card p-4 rounded-2xl flex items-center justify-between text-left group cursor-pointer hover:scale-[1.01] transition-transform relative overflow-hidden"
          >
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 neu-icon-well rounded-xl flex items-center justify-center text-amber-500 shrink-0">
                <ShieldAlert className="w-5 h-5" />
              </div>
              <div>
                <div className="font-bold text-xs text-slate-800 dark:text-white group-hover:text-blue-600 transition-colors">
                  Join Requests
                </div>
                <div className="text-[11px] text-slate-400">
                  {pendingJoinRequestsCount > 0 ? `${pendingJoinRequestsCount} pending approval` : 'Verification queue'}
                </div>
              </div>
            </div>
            {pendingJoinRequestsCount > 0 && (
              <span className="px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-700 dark:text-amber-300 font-bold font-mono text-[10px] animate-pulse">
                {pendingJoinRequestsCount} New
              </span>
            )}
          </button>
        )}

        {onGoToStudentsRoster && (
          <button
            onClick={onGoToStudentsRoster}
            className="neu-card p-4 rounded-2xl flex items-center justify-between text-left group cursor-pointer hover:scale-[1.01] transition-transform"
          >
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 neu-icon-well rounded-xl flex items-center justify-center text-blue-500 shrink-0">
                <Users className="w-5 h-5" />
              </div>
              <div>
                <div className="font-bold text-xs text-slate-800 dark:text-white group-hover:text-blue-600 transition-colors">
                  Students Roster
                </div>
                <div className="text-[11px] text-slate-400">
                  Resident directory
                </div>
              </div>
            </div>
            <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-blue-600" />
          </button>
        )}

        {onGoToBlockedMembers && (
          <button
            onClick={onGoToBlockedMembers}
            className="neu-card p-4 rounded-2xl flex items-center justify-between text-left group cursor-pointer hover:scale-[1.01] transition-transform"
          >
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 neu-icon-well rounded-xl flex items-center justify-center text-rose-500 shrink-0">
                <Ban className="w-5 h-5" />
              </div>
              <div>
                <div className="font-bold text-xs text-slate-800 dark:text-white group-hover:text-blue-600 transition-colors">
                  Blocked Members
                </div>
                <div className="text-[11px] text-slate-400">
                  {blockedMembersCount > 0 ? `${blockedMembersCount} prohibited` : 'Unblock members'}
                </div>
              </div>
            </div>
            {blockedMembersCount > 0 ? (
              <span className="px-2 py-0.5 rounded-full bg-rose-500/20 text-rose-700 dark:text-rose-400 font-bold font-mono text-[10px]">
                {blockedMembersCount}
              </span>
            ) : (
              <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-blue-600" />
            )}
          </button>
        )}

        {isChief && onGoToStaffAdmin && (
          <button
            onClick={onGoToStaffAdmin}
            className="neu-card p-4 rounded-2xl flex items-center justify-between text-left group cursor-pointer hover:scale-[1.01] transition-transform"
          >
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 neu-icon-well rounded-xl flex items-center justify-center text-emerald-500 shrink-0">
                <Briefcase className="w-5 h-5" />
              </div>
              <div>
                <div className="font-bold text-xs text-slate-800 dark:text-white group-hover:text-blue-600 transition-colors">
                  Staff Admin
                </div>
                <div className="text-[11px] text-slate-400">
                  Manage sub-staff
                </div>
              </div>
            </div>
            <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-blue-600" />
          </button>
        )}
      </div>

      {/* Main Grid: Recent Complaints + Priority Pillars */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Main Column: Recent Complaints */}
        <div className="lg:col-span-2 neu-card p-6 flex flex-col justify-between">
          <div>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 mb-4 border-b border-slate-300/40 dark:border-white/10">
              <div>
                <h2 className="font-syne text-lg font-bold text-slate-800 dark:text-white flex items-center gap-2">
                  <span>Recent Complaints</span>
                  <span className="text-xs font-mono px-2 py-0.5 rounded-full neu-inset-sm text-blue-600 dark:text-blue-400 font-bold">
                    {filteredRecentComplaints.length}
                  </span>
                </h2>
                <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Live real-time resident grievance feed
                </div>
              </div>

              <div className="flex items-center gap-2">
                {/* Search Input */}
                <div className="relative">
                  <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search tickets, rooms..."
                    className="pl-8 pr-3 py-1.5 text-xs neu-inset rounded-xl bg-transparent text-slate-800 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-1 focus:ring-blue-500/50 w-36 sm:w-48"
                  />
                  {searchQuery && (
                    <button
                      onClick={() => setSearchQuery('')}
                      className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 text-xs cursor-pointer"
                    >
                      ×
                    </button>
                  )}
                </div>

                <button
                  onClick={onGoToRegister}
                  className="text-xs font-bold text-blue-600 dark:text-blue-400 hover:underline flex items-center gap-1 cursor-pointer shrink-0"
                >
                  <span>View All</span>
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* Quick Status Filter Tabs with smooth spring pill */}
            <div className="flex flex-wrap items-center gap-1.5 mb-3.5 p-1 neu-inset rounded-xl select-none">
              {(
                [
                  { id: 'all', label: 'All', count: complaints.length },
                  { id: 'pending', label: 'Open', count: pending },
                  { id: 'in_progress', label: 'In Progress', count: inProgress },
                  { id: 'resolved', label: 'Resolved', count: resolved },
                  { id: 'high', label: 'High Priority', count: highPriority },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setStatusFilter(tab.id)}
                  className={`relative px-3 py-1 text-xs rounded-lg font-semibold flex items-center gap-1.5 cursor-pointer transition-colors duration-200 ${
                    statusFilter === tab.id
                      ? 'text-blue-600 dark:text-blue-400 font-bold'
                      : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                  }`}
                >
                  {statusFilter === tab.id && (
                    <motion.div
                      layoutId="activeDashTabPill"
                      className="absolute inset-0 neu-card rounded-lg -z-10 shadow-xs"
                      transition={{ type: 'spring', stiffness: 450, damping: 32 }}
                    />
                  )}
                  <span>{tab.label}</span>
                  <span className="text-[10px] font-mono opacity-80">({tab.count})</span>
                </button>
              ))}
            </div>

            {filteredRecentComplaints.length > 0 ? (
              <div className="space-y-2">
                <AnimatePresence mode="popLayout">
                  {filteredRecentComplaints.slice(0, 6).map((item) => (
                    <DashboardComplaintItem
                      key={item.id}
                      item={item}
                      onSelectComplaint={onSelectComplaint}
                    />
                  ))}
                </AnimatePresence>
              </div>
            ) : (
              <div className="neu-inset p-8 text-center rounded-2xl text-slate-400 dark:text-slate-500 text-xs font-mono">
                {searchQuery || statusFilter !== 'all'
                  ? 'No matching complaints found for this filter.'
                  : 'No complaints recorded in register yet'}
              </div>
            )}
          </div>
        </div>

        {/* Right Side Panel: Priorities & Categories (Matches "Content Pillars" style) */}
        <div className="space-y-5">
          {/* Priority Breakdown Box */}
          <div className="neu-card p-6">
            <h3 className="font-syne text-base font-bold text-slate-800 dark:text-white pb-3 border-b border-slate-300/40 dark:border-white/10">
              Priority Breakdown
            </h3>

            <div className="mt-4 space-y-3.5">
              {/* High */}
              <div>
                <div className="flex justify-between text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  <span className="flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-rose-500" />
                    High Priority
                  </span>
                  <span className="font-mono">{formatTwoDigit(highPriority)}</span>
                </div>
                <div className="neu-inset-sm h-2 p-0.5 overflow-hidden rounded-full">
                  <div
                    className="h-full bg-rose-500 rounded-full transition-all"
                    style={{
                      width: `${Math.round((highPriority / totalActive) * 100)}%`,
                    }}
                  />
                </div>
              </div>

              {/* Medium */}
              <div>
                <div className="flex justify-between text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  <span className="flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-amber-500" />
                    Medium Priority
                  </span>
                  <span className="font-mono">{formatTwoDigit(mediumPriority)}</span>
                </div>
                <div className="neu-inset-sm h-2 p-0.5 overflow-hidden rounded-full">
                  <div
                    className="h-full bg-amber-500 rounded-full transition-all"
                    style={{
                      width: `${Math.round((mediumPriority / totalActive) * 100)}%`,
                    }}
                  />
                </div>
              </div>

              {/* Low */}
              <div>
                <div className="flex justify-between text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  <span className="flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-blue-500" />
                    Low Priority
                  </span>
                  <span className="font-mono">{formatTwoDigit(lowPriority)}</span>
                </div>
                <div className="neu-inset-sm h-2 p-0.5 overflow-hidden rounded-full">
                  <div
                    className="h-full bg-blue-500 rounded-full transition-all"
                    style={{
                      width: `${Math.round((lowPriority / totalActive) * 100)}%`,
                    }}
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Category Distribution Box */}
          <div className="neu-card p-6">
            <h3 className="font-syne text-base font-bold text-slate-800 dark:text-white pb-3 border-b border-slate-300/40 dark:border-white/10">
              Category Distribution
            </h3>

            <ul className="mt-3.5 space-y-2.5">
              {sortedCategories.map(([cat, count]) => {
                const pct = total > 0 ? Math.round((count / total) * 100) : 0;
                return (
                  <li
                    key={cat}
                    className="flex justify-between items-center py-1 text-xs text-slate-700 dark:text-slate-300"
                  >
                    <span>{cat}</span>
                    <span className="neu-inset-sm px-2 py-0.5 rounded-full font-mono text-[10px] font-bold text-slate-500">
                      {pct}% ({count})
                    </span>
                  </li>
                );
              })}
            </ul>
          </div>
        </div>
      </div>

      {/* Footer with Reset Button */}
      <footer className="pt-4 border-t border-slate-300/40 dark:border-white/10 flex flex-col sm:flex-row items-center justify-between gap-3">
        <div className="text-xs text-slate-400 dark:text-slate-500">
          © 2026 HostelCare Management System · Soft Neumorphic Design
        </div>

        {isWarden && isChief && (
          <div className="flex flex-wrap items-center gap-3">
            {onResetComplaints && (
              <button
                onClick={onResetComplaints}
                className="neu-btn px-3 py-1.5 rounded-xl text-xs text-blue-600 dark:text-blue-400 hover:text-blue-700 dark:hover:text-blue-300 flex items-center gap-1.5 cursor-pointer font-medium"
                title="Seed realistic demo complaints for testing and TV Live Monitor"
              >
                <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                <span>Seed Demo Complaints</span>
              </button>
            )}
            {onClearAllComplaints && (
              <div>
                <button
                  onClick={() => setShowClearModal(true)}
                  className="neu-btn px-3 py-1.5 rounded-xl text-xs text-rose-500 hover:text-rose-600 flex items-center gap-1.5 cursor-pointer font-medium"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Clear All Register Entries</span>
                </button>

                <EmptyRegisterModal
                  isOpen={showClearModal}
                  onClose={() => setShowClearModal(false)}
                  onConfirmClear={onClearAllComplaints}
                  totalComplaints={complaints.length}
                />
              </div>
            )}
          </div>
        )}
      </footer>
    </div>
  );
};
