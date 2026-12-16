import React, { useState, useEffect } from 'react';
import { WardenUser, StaffMember } from '../types';
import {
  subscribeStaffMembers,
  addStaffMember,
  updateStaffMemberStatus,
  deleteStaffMember,
} from '../services/wardenManagementService';
import {
  ShieldCheck,
  UserPlus,
  Mail,
  Phone,
  Briefcase,
  Trash2,
  CheckCircle2,
  AlertCircle,
  X,
  Loader2,
  Clock,
  Shield,
  ToggleLeft,
  ToggleRight,
  Share2,
  Copy,
  Check,
  HelpCircle,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

interface StaffAdminViewProps {
  warden: WardenUser;
}

const COMMON_DESIGNATIONS = [
  'Assistant Warden',
  'Hostel Supervisor',
  'Residential Caretaker',
  'Hostel Superintendent',
  'Maintenance & Electrical In-Charge',
  'Sanitation & Hygiene Lead',
  'Security & Gate Supervisor',
  'Night Shift Caretaker',
];

export const StaffAdminView: React.FC<StaffAdminViewProps> = ({ warden }) => {
  const [staffList, setStaffList] = useState<StaffMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  // Form state
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [designation, setDesignation] = useState(COMMON_DESIGNATIONS[0]);
  const [customDesignation, setCustomDesignation] = useState('');
  const [duties, setDuties] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Guide and sharing states
  const [sharingStaff, setSharingStaff] = useState<StaffMember | null>(null);
  const [copiedNotice, setCopiedNotice] = useState(false);
  const [showGuideBanner, setShowGuideBanner] = useState(true);

  // Deletion prompt
  const [deletingStaff, setDeletingStaff] = useState<StaffMember | null>(null);

  const isChief = warden.level === 'chief';
  const blockId = warden.blockId || '';
  const hostelCode = warden.hostelCode || blockId || 'BLOCK-A';
  const blockName = warden.hostelName || warden.block || 'Hostel Block';

  useEffect(() => {
    if (!isChief || !blockId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    const unsubscribe = subscribeStaffMembers(blockId, (list) => {
      setStaffList(list);
      setLoading(false);
    });
    return () => unsubscribe();
  }, [isChief, blockId]);

  if (!isChief) {
    return (
      <div className="neu-card p-8 rounded-3xl text-center space-y-2 max-w-lg mx-auto my-8">
        <Shield className="w-8 h-8 text-rose-500 mx-auto" />
        <h2 className="font-syne text-lg font-bold text-slate-800 dark:text-white">
          Chief Warden Access Only
        </h2>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Only the Chief Warden of this hostel block can manage or deactivate sub-staff accounts.
        </p>
      </div>
    );
  }

  const handleAddStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    setActionError(null);
    setIsSubmitting(true);

    const finalDesignation =
      designation === 'Other' && customDesignation.trim()
        ? customDesignation.trim()
        : designation;

    try {
      const res = await addStaffMember({
        name: name.trim(),
        email: email.trim().toLowerCase(),
        phone: phone.trim(),
        designation: finalDesignation,
        duties: duties.trim(),
        block: blockName,
        blockId,
        hostelCode,
        addedByWardenId: warden.id,
        addedByWardenName: warden.name,
        status: 'active',
      });

      if (!res.success) {
        setActionError(res.error || 'Failed to add staff member.');
        setIsSubmitting(false);
        return;
      }

      setActionSuccess(
        `Added ${name.trim()} (${finalDesignation}). They can now sign in with Google using ${email.trim().toLowerCase()}.`
      );
      setIsAddModalOpen(false);
      setName('');
      setEmail('');
      setPhone('');
      setDuties('');
      setCustomDesignation('');
      setTimeout(() => setActionSuccess(null), 5000);
    } catch (err: any) {
      setActionError(err?.message || 'Error creating staff record.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const getShareableText = (staff: StaffMember) => {
    const portalUrl = window.location.origin + window.location.pathname;
    return `HOSTEL ADMINISTRATION ACCESS DETAILS
------------------------------------------------
Member: ${staff.name}
Role: ${staff.designation}
Assigned Hostel: ${staff.block || blockName} (${staff.hostelCode || hostelCode})

HOW TO ACCESS THE WARDEN PORTAL:
1. Open Portal: ${portalUrl}
2. Select Portal: "Warden & Sub-Staff"
3. Click "Continue with Google" using your registered Google email: ${staff.email}

Authority Granted: View complaints & join requests for ${staff.block || blockName}, and update complaint status, priority, technician assignment, and notes.
------------------------------------------------`;
  };

  const handleCopyCredentials = (staff: StaffMember) => {
    const text = getShareableText(staff);
    navigator.clipboard.writeText(text);
    setCopiedNotice(true);
    setTimeout(() => setCopiedNotice(false), 2500);
  };

  const handleToggleStatus = async (staff: StaffMember) => {
    const nextStatus = staff.status === 'active' ? 'inactive' : 'active';
    const res = await updateStaffMemberStatus(staff.id, nextStatus);
    if (res.success) {
      setActionSuccess(`Staff status updated to ${nextStatus}.`);
      setTimeout(() => setActionSuccess(null), 3000);
    } else {
      setActionError(res.error || 'Failed to update staff status.');
    }
  };

  const handleDeleteConfirm = async () => {
    if (!deletingStaff) return;
    try {
      const res = await deleteStaffMember(deletingStaff.id);
      if (res.success) {
        setActionSuccess(`Revoked administrative staff access for ${deletingStaff.name}.`);
        setDeletingStaff(null);
        setTimeout(() => setActionSuccess(null), 4000);
      } else {
        setActionError(res.error || 'Failed to remove staff.');
      }
    } catch {
      setActionError('Failed to remove staff.');
    }
  };

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 neu-card p-6 rounded-3xl">
        <div className="flex items-center gap-3.5">
          <div className="neu-icon-well w-12 h-12 rounded-2xl flex items-center justify-center text-emerald-600 dark:text-emerald-400 shrink-0">
            <ShieldCheck className="w-6 h-6" />
          </div>
          <div>
            <h1 className="font-syne text-xl sm:text-2xl font-bold text-slate-800 dark:text-white">
              Hostel Administration & Sub-Staff
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Manage assistant wardens, caretakers, and operational supervisors for{' '}
              <strong className="text-slate-700 dark:text-slate-200">{blockName}</strong>
            </p>
          </div>
        </div>

        <button
          onClick={() => {
            setActionError(null);
            setIsAddModalOpen(true);
          }}
          className="px-4 py-2.5 neu-btn-primary rounded-xl font-bold text-xs flex items-center gap-2 cursor-pointer shadow-md hover:scale-[1.01] transition-transform w-full sm:w-auto justify-center"
        >
          <UserPlus className="w-4 h-4" />
          <span>Add Sub-Staff Member</span>
        </button>
      </div>

      {actionSuccess && (
        <div className="p-3 rounded-lg bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900/50 text-emerald-700 dark:text-emerald-300 text-xs flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span className="font-medium">{actionSuccess}</span>
        </div>
      )}

      {actionError && (
        <div className="p-3 rounded-lg bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900/50 text-rose-700 dark:text-rose-300 text-xs flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{actionError}</span>
        </div>
      )}

      {/* Primary Chief Warden Card */}
      <div className="neu-card p-6 rounded-3xl border-2 border-emerald-500/30 bg-emerald-500/5 space-y-3">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3.5">
            <div className="w-12 h-12 neu-icon-well rounded-2xl flex items-center justify-center text-emerald-600 dark:text-emerald-400 shrink-0 font-bold text-base">
              CW
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="font-syne font-bold text-base text-slate-800 dark:text-white">
                  {warden.name}
                </h3>
                <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 font-bold font-mono text-[10px] uppercase">
                  Primary Warden
                </span>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {warden.designation || 'Chief Hostel Warden'} — {blockName}
              </p>
            </div>
          </div>

          <div className="text-right hidden sm:block">
            <div className="text-[10px] font-mono text-slate-400 uppercase">HOSTEL CODE</div>
            <div className="font-mono font-bold text-sm text-emerald-600 dark:text-emerald-400">
              {hostelCode}
            </div>
          </div>
        </div>

        <div className="neu-inset-sm p-3 rounded-2xl flex flex-wrap items-center gap-4 text-xs text-slate-600 dark:text-slate-300">
          <div className="flex items-center gap-1.5">
            <Mail className="w-3.5 h-3.5 text-slate-400" />
            <span>{warden.email || 'warden@hostel.edu'}</span>
          </div>
          {warden.phone && (
            <div className="flex items-center gap-1.5">
              <Phone className="w-3.5 h-3.5 text-slate-400" />
              <span>{warden.phone}</span>
            </div>
          )}
          <div className="flex items-center gap-1.5 ml-auto text-[11px] text-slate-400">
            <Shield className="w-3.5 h-3.5 text-emerald-500" />
            <span>Full Administrative Authority</span>
          </div>
        </div>
      </div>

      {/* Sub-Staff Access Quick Guide Banner */}
      <div className="neu-card p-5 rounded-3xl border border-blue-500/20 bg-blue-500/5 space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5 text-blue-700 dark:text-blue-300 font-bold text-sm">
            <HelpCircle className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
            <span>How Can Sub-Staff Access The Hostel Portal?</span>
          </div>
          <button
            type="button"
            onClick={() => setShowGuideBanner(!showGuideBanner)}
            className="text-xs text-blue-600 dark:text-blue-400 font-semibold hover:underline flex items-center gap-1 cursor-pointer"
          >
            <span>{showGuideBanner ? 'Hide Details' : 'View Instructions'}</span>
            {showGuideBanner ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          </button>
        </div>

        <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
          Assistant wardens, caretakers, and supervisors access this hostel block by signing in with Google using the verified email registered below.
        </p>

        {showGuideBanner && (
          <div className="pt-2 border-t border-blue-500/15 grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <div className="p-3 neu-inset-sm rounded-2xl space-y-1">
              <div className="font-bold text-blue-700 dark:text-blue-300 flex items-center gap-1.5">
                <span className="w-4 h-4 rounded-full bg-blue-500/20 text-blue-600 dark:text-blue-400 flex items-center justify-center font-mono text-[10px]">1</span>
                <span>Portal Choice</span>
              </div>
              <p className="text-[11px] text-slate-600 dark:text-slate-400">
                On the login screen, select <strong>Warden & Sub-Staff</strong> portal.
              </p>
            </div>
            <div className="p-3 neu-inset-sm rounded-2xl space-y-1">
              <div className="font-bold text-blue-700 dark:text-blue-300 flex items-center gap-1.5">
                <span className="w-4 h-4 rounded-full bg-blue-500/20 text-blue-600 dark:text-blue-400 flex items-center justify-center font-mono text-[10px]">2</span>
                <span>Google Sign-In</span>
              </div>
              <p className="text-[11px] text-slate-600 dark:text-slate-400">
                Click <strong>Continue with Google</strong> using the exact registered Google email address.
              </p>
            </div>
            <div className="p-3 neu-inset-sm rounded-2xl space-y-1">
              <div className="font-bold text-blue-700 dark:text-blue-300 flex items-center gap-1.5">
                <span className="w-4 h-4 rounded-full bg-blue-500/20 text-blue-600 dark:text-blue-400 flex items-center justify-center font-mono text-[10px]">3</span>
                <span>Scoped Caretaker Access</span>
              </div>
              <p className="text-[11px] text-slate-600 dark:text-slate-400">
                Active sub-staff can read & triage complaints and view join requests for <strong>{blockName}</strong> only.
              </p>
            </div>
          </div>
        )}
      </div>

      {/* Sub-Staff Section Header */}
      <div className="flex items-center justify-between pt-2">
        <h2 className="font-syne font-bold text-base text-slate-800 dark:text-white flex items-center gap-2">
          <span>Sub-Staff Directory</span>
          <span className="px-2 py-0.5 rounded-full bg-blue-500/10 text-blue-600 dark:text-blue-400 text-xs font-mono font-bold">
            {staffList.length} Staff Members
          </span>
        </h2>
      </div>

      {/* Staff List */}
      {loading ? (
        <div className="neu-card p-12 rounded-3xl text-center">
          <Loader2 className="w-8 h-8 animate-spin mx-auto text-blue-500 mb-2" />
          <p className="text-xs text-slate-500">Loading staff directory...</p>
        </div>
      ) : staffList.length === 0 ? (
        <div className="neu-card p-12 rounded-3xl text-center space-y-3">
          <div className="w-12 h-12 neu-icon-well rounded-2xl flex items-center justify-center mx-auto text-slate-400">
            <Briefcase className="w-6 h-6" />
          </div>
          <h3 className="font-syne text-base font-bold text-slate-800 dark:text-white">
            No sub-staff members added yet
          </h3>
          <p className="text-xs text-slate-500 max-w-md mx-auto">
            You can delegate hostel duties by adding assistant wardens, floor caretakers, or maintenance supervisors to this block.
          </p>
          <button
            onClick={() => {
              setIsAddModalOpen(true);
            }}
            className="neu-btn-primary px-4 py-2 rounded-xl text-xs font-bold cursor-pointer"
          >
            Add First Staff Member
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {staffList.map((staff) => {
            const isActive = staff.status === 'active';
            return (
              <div
                key={staff.id}
                className="neu-card p-5 rounded-2xl space-y-3.5 relative border border-white/60 dark:border-white/5 flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-start gap-3">
                      <div className="w-10 h-10 neu-icon-well rounded-xl flex items-center justify-center font-bold text-sm text-emerald-600 dark:text-emerald-400 shrink-0">
                        {staff.name.slice(0, 2).toUpperCase()}
                      </div>
                      <div>
                        <h4 className="font-bold text-sm text-slate-800 dark:text-white">
                          {staff.name}
                        </h4>
                        <div className="inline-flex items-center gap-1.5 mt-0.5 px-2 py-0.5 rounded-lg bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 text-xs font-semibold">
                          <Briefcase className="w-3 h-3" />
                          <span>{staff.designation}</span>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => handleToggleStatus(staff)}
                        title={isActive ? 'Deactivate staff' : 'Activate staff'}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-blue-600 transition-colors cursor-pointer"
                      >
                        {isActive ? (
                          <ToggleRight className="w-6 h-6 text-emerald-500" />
                        ) : (
                          <ToggleLeft className="w-6 h-6 text-slate-400" />
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeletingStaff(staff)}
                        title="Revoke access"
                        className="p-1.5 rounded-lg text-slate-400 hover:text-rose-500 hover:bg-rose-500/10 transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  {/* Contact & Responsibilities */}
                  <div className="mt-3 neu-inset-sm p-3 rounded-xl space-y-1.5 text-[11px] text-slate-600 dark:text-slate-300">
                    <div className="flex items-center gap-2 truncate">
                      <Mail className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <span className="truncate">{staff.email}</span>
                    </div>
                    {staff.phone && (
                      <div className="flex items-center gap-2">
                        <Phone className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        <span>{staff.phone}</span>
                      </div>
                    )}
                    {staff.duties && (
                      <div className="pt-1 border-t border-slate-200/50 dark:border-white/5">
                        <span className="font-semibold text-slate-700 dark:text-slate-300">Assigned Duties: </span>
                        <span>{staff.duties}</span>
                      </div>
                    )}
                  </div>
                </div>

                <div className="pt-3 border-t border-slate-200/50 dark:border-white/5 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setSharingStaff(staff);
                        setCopiedNotice(false);
                      }}
                      className="px-2.5 py-1.5 neu-btn rounded-xl text-[11px] font-bold text-blue-600 dark:text-blue-400 flex items-center gap-1.5 cursor-pointer hover:bg-blue-500/10"
                      title="Share portal login credentials with this staff member"
                    >
                      <Share2 className="w-3.5 h-3.5" />
                      <span>Share Login</span>
                    </button>
                    <span
                      className={`font-bold uppercase font-mono text-[10px] px-2 py-0.5 rounded-full ${
                        isActive
                          ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                          : 'bg-slate-500/10 text-slate-400'
                      }`}
                    >
                      {staff.status}
                    </span>
                  </div>

                  <div className="flex items-center gap-1 text-[10px] text-slate-400">
                    <Clock className="w-3 h-3" />
                    <span>Added {new Date(staff.createdAt).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' })}</span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Add Staff Modal */}
      {isAddModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0F0B08]/75 overscroll-contain">
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            className="neu-card rounded-3xl max-w-lg w-full p-6 sm:p-7 shadow-2xl relative border border-white/60 dark:border-white/10"
          >
            <button
              onClick={() => setIsAddModalOpen(false)}
              className="absolute top-5 right-5 p-2 rounded-xl text-slate-400 hover:text-slate-600 dark:hover:text-white transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="flex items-center gap-3 mb-5">
              <div className="neu-icon-well w-12 h-12 rounded-2xl flex items-center justify-center text-emerald-600 dark:text-emerald-400 shrink-0">
                <UserPlus className="w-6 h-6" />
              </div>
              <div>
                <h3 className="font-syne text-xl font-bold text-slate-800 dark:text-white">
                  Add Administrative Sub-Staff
                </h3>
                <p className="text-xs text-slate-500">
                  Provision new staff member for {blockName}
                </p>
              </div>
            </div>

            <form onSubmit={handleAddStaff} className="space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Full Name *
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Samuel Green"
                  className="w-full px-3.5 py-2 text-xs neu-inset rounded-xl bg-transparent text-slate-800 dark:text-white focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Official Email Address *
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="e.g. s.green@hostel.edu"
                  className="w-full px-3.5 py-2 text-xs neu-inset rounded-xl bg-transparent text-slate-800 dark:text-white focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Contact Phone Number
                  </label>
                  <input
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+91 98765 43210"
                    className="w-full px-3.5 py-2 text-xs neu-inset rounded-xl bg-transparent text-slate-800 dark:text-white focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Staff Designation *
                  </label>
                  <select
                    value={designation}
                    onChange={(e) => setDesignation(e.target.value)}
                    className="w-full px-3 py-2 text-xs neu-inset rounded-xl bg-[var(--neu-bg)] text-slate-800 dark:text-white focus:outline-none"
                  >
                    {COMMON_DESIGNATIONS.map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                    <option value="Other">Other (Custom Title)</option>
                  </select>
                </div>
              </div>

              {designation === 'Other' && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Custom Designation Title *
                  </label>
                  <input
                    type="text"
                    required
                    value={customDesignation}
                    onChange={(e) => setCustomDesignation(e.target.value)}
                    placeholder="e.g. Floor 2 Caretaker"
                    className="w-full px-3.5 py-2 text-xs neu-inset rounded-xl bg-transparent text-slate-800 dark:text-white focus:outline-none"
                  />
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Assigned Duties & Operational Responsibilities
                </label>
                <textarea
                  rows={2}
                  value={duties}
                  onChange={(e) => setDuties(e.target.value)}
                  placeholder="e.g. Electrical & Plumbing complaints triage, 2nd floor corridor inspection"
                  className="w-full p-2.5 text-xs neu-inset rounded-xl bg-transparent text-slate-800 dark:text-white focus:outline-none"
                />
              </div>

              <div className="p-3 rounded-xl bg-blue-500/10 border border-blue-500/20 text-[11px] text-slate-600 dark:text-slate-300">
                Sub-staff sign in securely via <strong>Continue with Google</strong> using the official Google email entered above.
              </div>

              <div className="flex items-center justify-end gap-2 pt-3">
                <button
                  type="button"
                  onClick={() => setIsAddModalOpen(false)}
                  className="px-4 py-2 neu-btn rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="px-5 py-2 neu-btn-primary rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-md disabled:opacity-50"
                >
                  {isSubmitting ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>Adding Staff...</span>
                    </>
                  ) : (
                    <>
                      <UserPlus className="w-3.5 h-3.5" />
                      <span>Add Staff Member</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </motion.div>
        </div>
      )}

      {/* Delete Confirmation */}
      {deletingStaff && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0F0B08]/75 overscroll-contain">
          <div className="neu-card rounded-3xl max-w-md w-full p-6 shadow-2xl space-y-4">
            <div className="flex items-center gap-3 text-rose-600 dark:text-rose-400">
              <div className="neu-icon-well w-10 h-10 rounded-xl flex items-center justify-center">
                <Trash2 className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-syne font-bold text-base text-slate-800 dark:text-white">
                  Revoke Staff Access
                </h3>
                <p className="text-xs text-slate-500">
                  {deletingStaff.name} ({deletingStaff.designation})
                </p>
              </div>
            </div>

            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              Are you sure you want to revoke administrative access for <strong>{deletingStaff.name}</strong>? They will be unlinked from {blockName} management.
            </p>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setDeletingStaff(null)}
                className="px-4 py-2 neu-btn rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleDeleteConfirm}
                className="px-4 py-2 neu-btn rounded-xl text-xs font-bold text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 cursor-pointer"
              >
                Revoke Access
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Share Login Credentials Modal */}
      {sharingStaff && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0F0B08]/75 overscroll-contain">
          <div className="neu-card rounded-3xl max-w-lg w-full p-6 sm:p-7 shadow-2xl space-y-4 relative border border-white/60 dark:border-white/10">
            <button
              onClick={() => setSharingStaff(null)}
              className="absolute top-5 right-5 p-2 rounded-xl text-slate-400 hover:text-slate-600 dark:hover:text-white transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="flex items-center gap-3">
              <div className="neu-icon-well w-11 h-11 rounded-2xl flex items-center justify-center text-blue-600 dark:text-blue-400 shrink-0">
                <Share2 className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-syne text-lg font-bold text-slate-800 dark:text-white">
                  Sub-Staff Login Credentials
                </h3>
                <p className="text-xs text-slate-500">
                  {sharingStaff.name} — {sharingStaff.designation}
                </p>
              </div>
            </div>

            {/* Quick Summary Pill Card */}
            <div className="neu-inset-sm p-3.5 rounded-2xl space-y-2 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-slate-500">Official Google Email:</span>
                <span className="font-mono font-bold text-slate-800 dark:text-white">{sharingStaff.email}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-500">Assigned Hostel:</span>
                <span className="font-semibold text-slate-800 dark:text-white">{sharingStaff.block || blockName}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-500">Login Portal:</span>
                <span className="font-semibold text-emerald-600 dark:text-emerald-400">Warden & Sub-Staff (Google SSO)</span>
              </div>
            </div>

            {/* Preformatted Copyable Message */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Shareable Message (WhatsApp, SMS, or Email)
              </label>
              <textarea
                readOnly
                rows={7}
                value={getShareableText(sharingStaff)}
                className="w-full p-3 text-[11px] font-mono neu-inset rounded-2xl bg-transparent text-slate-800 dark:text-slate-200 select-all focus:outline-none"
              />
            </div>

            <div className="flex items-center justify-between pt-1">
              <span className="text-[11px] text-slate-500">
                Sub-staff sign in using Google SSO with this registered email.
              </span>
              <button
                type="button"
                onClick={() => handleCopyCredentials(sharingStaff)}
                className="px-4 py-2 neu-btn-primary rounded-xl font-bold text-xs flex items-center gap-2 cursor-pointer shadow-md hover:scale-[1.02] transition-transform"
              >
                {copiedNotice ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-300" />
                    <span>Copied to Clipboard!</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    <span>Copy Instructions</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
};
