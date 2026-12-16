import React, { useState, useEffect } from 'react';
import { Complaint, ComplaintPriority, ComplaintStatus, formatComplaintDate } from '../types';
import { PriorityBadge, StatusBadge, CategoryBadge } from './Badges';
import { X, Save, Trash2, User, Home, Calendar, Image as ImageIcon, ImageOff, ShieldAlert, Loader2 } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { useResolvedPhotoUrl } from '../hooks/useResolvedPhotoUrl';

interface ManageComplaintModalProps {
  complaint: Complaint | null;
  isOpen: boolean;
  onClose: () => void;
  onUpdate: (updated: Complaint) => void;
  onDelete: (id: string) => void;
  isWarden: boolean;
  isChief?: boolean;
  initialPhotoError?: boolean;
}

export const ManageComplaintModal: React.FC<ManageComplaintModalProps> = ({
  complaint,
  isOpen,
  onClose,
  onUpdate,
  onDelete,
  isWarden,
  isChief = false,
  initialPhotoError = false,
}) => {
  const [priority, setPriority] = useState<ComplaintPriority>(complaint?.priority || 'Medium');
  const [status, setStatus] = useState<ComplaintStatus>(complaint?.status || 'New');
  const [assignedTo, setAssignedTo] = useState<string>(complaint?.assignedTo || '');
  const [wardenNotes, setWardenNotes] = useState<string>(complaint?.wardenNotes || '');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const {
    src: resolvedPhotoSrc,
    isLoading: isPhotoLoading,
    hasError: photoError,
    markError,
  } = useResolvedPhotoUrl(complaint?.photoUrl, initialPhotoError);

  useEffect(() => {
    if (complaint) {
      setPriority(complaint.priority);
      setStatus(complaint.status);
      setAssignedTo(complaint.assignedTo || '');
      setWardenNotes(complaint.wardenNotes || '');
      setConfirmDelete(false);
    }
  }, [complaint?.id, complaint?.photoUrl, complaint?.priority, complaint?.status, complaint?.assignedTo, complaint?.wardenNotes, initialPhotoError]);

  if (!complaint || !isOpen) return null;

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    onUpdate({
      ...complaint,
      priority,
      status,
      assignedTo: assignedTo.trim() || undefined,
      wardenNotes: wardenNotes.trim() || undefined,
    });
    onClose();
  };

  const handleDelete = () => {
    onDelete(complaint.id);
    onClose();
  };

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-[#0F0B08]/75 overflow-y-auto overscroll-contain">
        <motion.div
          initial={{ opacity: 0, scale: 0.97 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0, scale: 0.97 }}
          transition={{ duration: 0.16 }}
          className="relative w-full max-w-2xl neu-card rounded-3xl shadow-2xl overflow-hidden my-auto transform-gpu"
        >
          {/* Header */}
          <div className="flex items-center justify-between px-6 py-4 border-b border-slate-300/40 dark:border-white/10">
            <div className="flex items-center gap-2">
              <span className="font-mono text-xs font-bold px-2.5 py-1 neu-inset-sm rounded-lg text-slate-700 dark:text-slate-300">
                {complaint.id}
              </span>
              <CategoryBadge category={complaint.category} />
            </div>
            <button
              onClick={onClose}
              className="w-8 h-8 neu-btn rounded-full flex items-center justify-center text-slate-500 hover:text-slate-800 dark:hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Content Body */}
          <div className="p-6 max-h-[80vh] overflow-y-auto overscroll-contain will-change-scroll space-y-5">
            <div>
              <div className="text-[10px] uppercase font-bold text-slate-400 tracking-wider">
                Ticket Details
              </div>
              <h2 className="font-syne text-xl sm:text-2xl font-bold text-slate-800 dark:text-white mt-0.5 leading-snug">
                {complaint.title}
              </h2>
              <div className="flex flex-wrap items-center gap-3 sm:gap-4 mt-2 text-xs text-slate-500 dark:text-slate-400">
                <div className="flex items-center gap-1.5">
                  <User className="w-3.5 h-3.5 text-slate-400" />
                  <span className="font-semibold text-slate-800 dark:text-slate-200">
                    {complaint.student}
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  <Home className="w-3.5 h-3.5 text-slate-400" />
                  <span>Room {complaint.room}</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <Calendar className="w-3.5 h-3.5 text-slate-400" />
                  <span>{formatComplaintDate(complaint)}</span>
                </div>
              </div>
            </div>

            {/* Description */}
            <div className="neu-inset p-4 rounded-2xl">
              <div className="text-[10px] uppercase font-bold text-slate-400 mb-1">
                Description
              </div>
              <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-200 whitespace-pre-wrap leading-relaxed">
                {complaint.desc}
              </p>
            </div>

            {/* Photo Attachment if present */}
            {complaint.photoUrl && complaint.photoUrl.trim().length > 0 && (
              <div>
                <div className="text-xs text-slate-400 mb-1.5 flex items-center gap-1.5 font-semibold">
                  <ImageIcon className="w-3.5 h-3.5" /> Attached Photo Evidence
                </div>
                <div
                  data-testid={`manage-complaint-photo-${complaint.id}`}
                  className="neu-inset p-3 rounded-2xl overflow-hidden flex items-center justify-center"
                >
                  {isPhotoLoading ? (
                    <div className="py-8 px-4 flex flex-col items-center justify-center text-center text-xs text-slate-500 dark:text-slate-400 gap-2">
                      <Loader2 className="w-5 h-5 animate-spin text-slate-400" />
                      <span>Loading photo evidence...</span>
                    </div>
                  ) : !photoError && resolvedPhotoSrc ? (
                    <img
                      src={resolvedPhotoSrc}
                      alt={`Complaint attachment for ${complaint.title}`}
                      decoding="async"
                      onError={markError}
                      className="w-auto h-auto max-w-full max-h-80 sm:max-h-96 object-contain rounded-xl"
                    />
                  ) : (
                    <div
                      role="status"
                      aria-label="Photo unavailable"
                      className="py-8 px-4 flex flex-col items-center justify-center text-center text-xs text-slate-500 dark:text-slate-400 gap-2"
                    >
                      <ImageOff className="w-6 h-6 text-slate-400" />
                      <span className="font-semibold">Photo unavailable</span>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Current Badges overview */}
            <div className="flex items-center gap-2 pt-1 border-t border-slate-300/40 dark:border-white/10">
              <span className="text-xs text-slate-400">Current Status:</span>
              <StatusBadge status={complaint.status} size="sm" />
              <PriorityBadge priority={complaint.priority} size="sm" />
            </div>

            {/* Editable Management Form for Warden */}
            {isWarden ? (
              <form onSubmit={handleSave} className="space-y-4 pt-3 border-t border-slate-300/40 dark:border-white/10">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                      Update Priority
                    </label>
                    <select
                      value={priority}
                      onChange={(e) => setPriority(e.target.value as ComplaintPriority)}
                      className="w-full px-4 py-2.5 text-xs neu-btn rounded-xl text-slate-800 dark:text-white focus:outline-none cursor-pointer"
                    >
                      <option value="High">High Priority</option>
                      <option value="Medium">Medium Priority</option>
                      <option value="Low">Low Priority</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                      Update Status
                    </label>
                    <select
                      value={status}
                      onChange={(e) => setStatus(e.target.value as ComplaintStatus)}
                      className="w-full px-4 py-2.5 text-xs neu-btn rounded-xl text-slate-800 dark:text-white focus:outline-none cursor-pointer"
                    >
                      <option value="New">New</option>
                      <option value="Pending">Pending</option>
                      <option value="In Progress">In Progress</option>
                      <option value="Resolved">Resolved</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    Assigned Staff / Field Technician
                  </label>
                  <input
                    type="text"
                    value={assignedTo}
                    onChange={(e) => setAssignedTo(e.target.value)}
                    placeholder="e.g. Electrician Suresh, Plumber Ravi"
                    className="w-full px-4 py-2.5 text-xs neu-inset rounded-xl bg-transparent text-slate-800 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500/50"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    Warden Resolution Notes
                  </label>
                  <textarea
                    rows={2}
                    value={wardenNotes}
                    onChange={(e) => setWardenNotes(e.target.value)}
                    placeholder="Add official action notes or remarks..."
                    className="w-full px-4 py-2.5 text-xs neu-inset rounded-xl bg-transparent text-slate-800 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500/50 resize-none"
                  />
                </div>

                <div className="flex flex-col-reverse sm:flex-row items-center justify-between gap-3 pt-3 border-t border-slate-300/40 dark:border-white/10">
                  {isChief ? (
                    !confirmDelete ? (
                      <button
                        type="button"
                        onClick={() => setConfirmDelete(true)}
                        className="neu-btn w-full sm:w-auto px-3.5 py-2 text-xs font-bold text-rose-500 rounded-xl flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        Delete Ticket
                      </button>
                    ) : (
                      <div className="flex items-center gap-2">
                        <span className="text-xs text-rose-500 font-semibold">Confirm delete?</span>
                        <button
                          type="button"
                          onClick={handleDelete}
                          className="px-3 py-1.5 text-xs font-bold bg-rose-500 text-white rounded-xl cursor-pointer"
                        >
                          Yes, Delete
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDelete(false)}
                          className="px-2 py-1 text-xs text-slate-400 hover:text-slate-600 cursor-pointer"
                        >
                          Cancel
                        </button>
                      </div>
                    )
                  ) : (
                    <div />
                  )}

                  <div className="flex items-center gap-2 w-full sm:w-auto">
                    <button
                      type="button"
                      onClick={onClose}
                      className="neu-btn w-full sm:w-auto px-4 py-2.5 text-xs font-semibold text-slate-700 dark:text-slate-300 rounded-xl cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      className="neu-btn-primary w-full sm:w-auto px-5 py-2.5 text-xs font-bold rounded-xl flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Save className="w-3.5 h-3.5" />
                      Save Changes
                    </button>
                  </div>
                </div>
              </form>
            ) : (
              /* Student view of notes & assigned staff */
              <div className="space-y-3 pt-3 border-t border-slate-300/40 dark:border-white/10 text-xs">
                {complaint.assignedTo && (
                  <div className="flex items-center justify-between p-3 neu-inset-sm rounded-xl">
                    <span className="text-slate-600 dark:text-slate-300 font-medium">
                      Assigned Personnel:
                    </span>
                    <span className="font-bold text-blue-600 dark:text-blue-400">
                      {complaint.assignedTo}
                    </span>
                  </div>
                )}
                {complaint.wardenNotes && (
                  <div className="p-3 neu-inset-sm rounded-xl space-y-1">
                    <div className="text-slate-700 dark:text-slate-200 font-semibold flex items-center gap-1">
                      <ShieldAlert className="w-3.5 h-3.5 text-blue-600" />
                      Warden Remarks:
                    </div>
                    <p className="text-slate-600 dark:text-slate-300">{complaint.wardenNotes}</p>
                  </div>
                )}
                <div className="text-right pt-2">
                  <button
                    onClick={onClose}
                    className="neu-btn px-5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-300 rounded-xl cursor-pointer"
                  >
                    Close
                  </button>
                </div>
              </div>
            )}
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
};
