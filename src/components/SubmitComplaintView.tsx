import React, { useState, useEffect } from 'react';
import { Complaint, AuthUser, StudentUser, ComplaintCategory, ComplaintPriority } from '../types';
import { CATEGORIES } from '../data/mockData';
import { auth } from '../firebase';
import {
  ALLOWED_COMPLAINT_PHOTO_ACCEPT,
  compressImageFileToDataUrl,
  validJpeg,
  jpegByteSize,
  FIRESTORE_PHOTO_URI_PREFIX,
  validateComplaintPhoto,
} from '../services/storageService';
import { StudentPendingApprovalView } from './StudentPendingApprovalView';
import {
  FilePlus2,
  Upload,
  CheckCircle2,
  Copy,
  Check,
  X,
  AlertCircle,
  ArrowRight,
  Loader2,
} from 'lucide-react';
import { motion } from 'motion/react';

interface SubmitComplaintViewProps {
  currentUser: AuthUser | null;
  onSubmit: (complaint: Complaint, photoData?: string) => Promise<void> | void;
  onGoToComplaints: () => void;
}

export async function submitComplaintWithOptionalPhoto(params: {
  complaint: Omit<Complaint, 'photoUrl'>;
  selectedPhotoFile: File | null;
  preparedPhoto?: string;
  onPhotoPrepared?: (photoData: string) => void;
  preparePhoto?: (file: File) => Promise<string>;
  onStatusChange?: (status: string) => void;
  onSubmit: (complaint: Complaint, photoData?: string) => Promise<void> | void;
}): Promise<Complaint> {
  const {
    complaint,
    selectedPhotoFile,
    preparedPhoto,
    onPhotoPrepared,
    preparePhoto = compressImageFileToDataUrl,
    onStatusChange,
    onSubmit,
  } = params;

  let photoData: string | undefined;
  if (selectedPhotoFile) {
    const validation = validateComplaintPhoto(selectedPhotoFile);
    if (!validation.valid) throw new Error(validation.error);
    onStatusChange?.('Preparing private photo...');
    try {
      photoData = preparedPhoto || await preparePhoto(selectedPhotoFile);
      if (!validJpeg(photoData)) throw new Error('Invalid photo.');
      if (!preparedPhoto) onPhotoPrepared?.(photoData);
    } catch {
      throw new Error('Photo upload failed: Please retry or remove the photo to submit without it. Your complaint details are preserved.');
    }
  }
  onStatusChange?.('Recording complaint in cloud database...');
  const finalComplaint: Complaint = {
    ...complaint,
    photoUrl: photoData ? FIRESTORE_PHOTO_URI_PREFIX + complaint.id : undefined,
  };
  await onSubmit(finalComplaint, photoData);
  return finalComplaint;
}

export const SubmitComplaintView: React.FC<SubmitComplaintViewProps> = ({
  currentUser,
  onSubmit,
  onGoToComplaints,
}) => {
  const isStudent = currentUser?.role === 'student';
  const isWarden = currentUser?.role === 'warden';

  const [studentName, setStudentName] = useState(
    isStudent && currentUser ? currentUser.name : ''
  );
  const [roomNumber, setRoomNumber] = useState(
    isStudent && currentUser && currentUser.room !== 'Unassigned' ? currentUser.room : ''
  );

  useEffect(() => {
    if (currentUser?.role === 'student') {
      setStudentName(currentUser.name || '');
      if (currentUser.room && currentUser.room !== 'Unassigned') {
        setRoomNumber(currentUser.room);
      }
    }
  }, [currentUser]);

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState<ComplaintCategory>('Plumbing');
  const [priority, setPriority] = useState<ComplaintPriority>('Medium');

  // Preview and submit the same JPEG, including when retrying a failed write.
  const [photo, setPhoto] = useState<
    | { status: 'compressing' }
    | { status: 'failed'; message: string }
    | { status: 'ready'; file: File; data: string }
    | null
  >(null);
  const photoBlocked = photo?.status === 'compressing' || photo?.status === 'failed';
  const pendingComplaintIdRef = React.useRef<string | null>(null);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [statusNotice, setStatusNotice] = useState<string>('');
  const [submittedId, setSubmittedId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  if (isStudent && currentUser && (currentUser as StudentUser).approvalStatus !== 'approved') {
    return (
      <StudentPendingApprovalView
        currentUser={currentUser as StudentUser}
        onEditProfile={onGoToComplaints}
      />
    );
  }

  if (isWarden) {
    return (
      <div className="max-w-2xl mx-auto py-12 px-4 text-center">
        <div className="neu-card p-8 rounded-3xl">
          <div className="inline-flex items-center justify-center w-14 h-14 neu-icon-well text-amber-500 mb-4">
            <AlertCircle className="w-8 h-8" />
          </div>
          <h2 className="font-syne text-2xl font-bold text-slate-800 dark:text-white mb-2">
            Resident Submission Only
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto mb-6">
            Wardens and hostel administrators oversee and dispatch complaints. This form is designated for hostel residents.
          </p>
          <button
            onClick={onGoToComplaints}
            className="neu-btn-primary px-5 py-2.5 rounded-xl text-xs font-bold"
          >
            Go to Maintenance Console
          </button>
        </div>
      </div>
    );
  }

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    // Reset input value so selecting the same file again triggers onChange
    e.target.value = '';
    if (!file || isSubmitting || photo) return;
    setErrorMessage('');
    setPhoto({ status: 'compressing' });
    try {
      const data = await compressImageFileToDataUrl(file);
      setPhoto({ status: 'ready', file, data });
    } catch (error) {
      setPhoto({
        status: 'failed',
        message: error instanceof Error ? error.message : 'Could not prepare this photo.',
      });
    }
  };

  const removePhoto = () => {
    setPhoto(null);
    setErrorMessage('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting || photoBlocked) return;
    setErrorMessage('');

    if (!studentName.trim() || !roomNumber.trim() || !title.trim() || !description.trim()) {
      setErrorMessage('Please fill in all required fields.');
      return;
    }

    setIsSubmitting(true);
    setStatusNotice('Authenticating submission...');

    try {
      const currentUid = auth.currentUser?.uid || currentUser?.id;
      if (!currentUid) {
        throw new Error('Authentication required. Please sign in to submit a complaint.');
      }

      if (!pendingComplaintIdRef.current) {
        pendingComplaintIdRef.current = `CMP-${crypto.randomUUID()}`;
      }
      const complaintId = pendingComplaintIdRef.current;

      const studentHostelCode = (currentUser as StudentUser)?.hostelCode || 'BLOCK-A';
      const studentBlockId = (currentUser as StudentUser)?.blockId || studentHostelCode;
      const studentBlock =
        currentUser?.block || (currentUser as StudentUser)?.hostelName || 'Main Block';

      await submitComplaintWithOptionalPhoto({
        complaint: {
          id: complaintId,
          student: studentName.trim(),
          studentId: currentUid,
          room: roomNumber.trim(),
          title: title.trim(),
          desc: description.trim(),
          category,
          priority,
          status: 'New',
          date: new Date().toLocaleDateString('en-IN', {
            day: '2-digit',
            month: 'short',
            year: 'numeric',
          }),
          blockId: studentBlockId,
          hostelCode: studentHostelCode,
          hostelName: studentBlock,
          block: studentBlock,
        },
        selectedPhotoFile: photo?.status === 'ready' ? photo.file : null,
        preparedPhoto: photo?.status === 'ready' ? photo.data : undefined,
        onStatusChange: setStatusNotice,
        onSubmit,
      });

      pendingComplaintIdRef.current = null;
      setSubmittedId(complaintId);

      if (!isStudent) {
        setStudentName('');
        setRoomNumber('');
      }
      setTitle('');
      setDescription('');
      setCategory('Plumbing');
      setPriority('Medium');
      removePhoto();
    } catch (err: any) {
      console.error('Submission error:', err);
      if (err.message?.includes('permission-denied') || err.message?.includes('PERMISSION_DENIED')) {
        setErrorMessage('Check your block approval and wait 10 seconds between submissions.');
      } else {
        setErrorMessage(err.message || 'Failed to submit complaint. Please check your connection and try again.');
      }
    } finally {
      setIsSubmitting(false);
      setStatusNotice('');
    }
  };

  const handleCopyId = () => {
    if (submittedId) {
      navigator.clipboard?.writeText(submittedId);
      setCopiedId(true);
      setTimeout(() => setCopiedId(false), 2000);
    }
  };

  // Success Confirmation Screen
  if (submittedId) {
    return (
      <motion.div
        initial={{ opacity: 0, scale: 0.98 }}
        animate={{ opacity: 1, scale: 1 }}
        className="max-w-xl mx-auto my-6 p-6 sm:p-8 neu-card rounded-3xl text-center space-y-4"
      >
        <div className="w-14 h-14 neu-icon-well text-emerald-500 mx-auto flex items-center justify-center">
          <CheckCircle2 className="w-8 h-8" />
        </div>

        <div>
          <div className="text-xs font-mono font-bold text-emerald-600 dark:text-emerald-400">
            Complaint submitted
          </div>
          <h2 className="font-syne text-2xl sm:text-3xl font-bold text-slate-800 dark:text-white mt-1">
            Complaint Registered
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-md mx-auto">
            Your ticket has been officially logged in the digital register and queued for maintenance action.
          </p>
        </div>

        {/* Complaint ID Tag with Copy */}
        <div className="p-4 neu-inset rounded-2xl inline-flex flex-col sm:flex-row items-center gap-4">
          <div>
            <div className="text-xs text-slate-400 font-mono">Tracking Ticket ID</div>
            <div className="font-mono text-xl sm:text-2xl font-bold text-slate-800 dark:text-white">
              {submittedId}
            </div>
          </div>
          <button
            onClick={handleCopyId}
            className="neu-btn px-4 py-2 rounded-xl text-xs font-bold text-slate-700 dark:text-slate-300 flex items-center gap-1.5 cursor-pointer"
          >
            {copiedId ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
            {copiedId ? 'Copied!' : 'Copy ID'}
          </button>
        </div>

        <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-3">
          <button
            onClick={() => setSubmittedId(null)}
            className="neu-btn w-full sm:w-auto px-5 py-2.5 rounded-xl text-xs font-semibold text-slate-700 dark:text-slate-300 cursor-pointer"
          >
            Submit Another Issue
          </button>
          <button
            onClick={onGoToComplaints}
            className="neu-btn-primary w-full sm:w-auto px-5 py-2.5 rounded-xl text-xs font-bold flex items-center justify-center gap-2 cursor-pointer"
          >
            <span>{isStudent ? 'Track My Ticket' : 'View All Tickets'}</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </motion.div>
    );
  }

  return (
    <div className="max-w-2xl mx-auto">
      <div className="neu-card p-6 sm:p-8 rounded-3xl space-y-6">
        <div>
          <div className="text-xs font-bold text-blue-600 dark:text-blue-400 uppercase tracking-wider mb-1">
            Resident Service Ticket Form
          </div>
          <h2 className="font-syne text-2xl font-bold tracking-tight text-slate-800 dark:text-white">
            Log Maintenance Complaint
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Fill in the details below. Our warden & maintenance staff will attend to it promptly.
          </p>
        </div>

        {errorMessage && (
          <div className="neu-inset-sm p-3.5 rounded-xl bg-rose-500/10 text-rose-600 dark:text-rose-400 text-xs flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{errorMessage}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Student Name *
              </label>
              <input
                type="text"
                required
                value={studentName}
                onChange={(e) => setStudentName(e.target.value)}
                placeholder="e.g. Arun Kumar"
                readOnly={isStudent && !!currentUser?.name}
                className={`w-full px-4 py-2.5 text-xs neu-inset rounded-xl bg-transparent text-slate-800 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500/50 ${
                  isStudent ? 'opacity-80' : ''
                }`}
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Room Number *
              </label>
              <input
                type="text"
                required
                value={roomNumber}
                onChange={(e) => setRoomNumber(e.target.value)}
                placeholder="e.g. B-215"
                readOnly={isStudent && !!currentUser?.room}
                className={`w-full px-4 py-2.5 text-xs neu-inset rounded-xl bg-transparent text-slate-800 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500/50 ${
                  isStudent ? 'opacity-80' : ''
                }`}
              />
            </div>
          </div>

          {/* Quick Issue Autofill Chips */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Quick Issue Suggestions
              </label>
              <span className="text-[10px] text-slate-400">Click to autofill</span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {[
                { label: '🚰 Leaking Tap', cat: 'Plumbing' as ComplaintCategory, title: 'Washbasin Tap Continuously Dripping', desc: 'The washbasin tap has a steady continuous leak and cannot be shut tightly.', prio: 'Medium' as ComplaintPriority },
                { label: '💡 Flickering Light', cat: 'Electrical' as ComplaintCategory, title: 'Ceiling Tube Light Blinking Constantly', desc: 'Main room tube light is blinking rapidly and producing an electrical hum.', prio: 'Medium' as ComplaintPriority },
                { label: '⚡ Socket Dead', cat: 'Electrical' as ComplaintCategory, title: 'Study Desk Wall Socket Not Working', desc: 'The study desk power outlet is completely dead. Laptop charger will not power on.', prio: 'High' as ComplaintPriority },
                { label: '🚪 Jammed Lock', cat: 'Civil' as ComplaintCategory, title: 'Room Door Lock Cylinder Jammed', desc: 'The entrance door lock key cylinder binds tightly when attempting to lock from outside.', prio: 'High' as ComplaintPriority },
                { label: '🪑 Broken Chair', cat: 'Furniture' as ComplaintCategory, title: 'Study Chair Base Caster Wheel Broken', desc: 'One caster wheel snapped off the revolving chair base causing it to tilt dangerously.', prio: 'Low' as ComplaintPriority },
                { label: '📶 Wi-Fi Dropout', cat: 'Network' as ComplaintCategory, title: 'Corridor Access Point Unstable Connection', desc: 'Frequent Wi-Fi dropouts and high packet loss in this wing of the block.', prio: 'Medium' as ComplaintPriority },
              ].map((p, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => {
                    setTitle(p.title);
                    setCategory(p.cat);
                    setDescription(p.desc);
                    setPriority(p.prio);
                  }}
                  className="px-2.5 py-1 text-[11px] neu-btn rounded-lg text-slate-600 dark:text-slate-300 hover:text-blue-600 dark:hover:text-blue-400 font-medium cursor-pointer transition-colors"
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
              Complaint Title / Subject *
            </label>
            <input
              type="text"
              required
              value={title}
              aria-describedby="tv-title-notice"
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Bathroom washbasin tap continuously leaking"
              className="w-full px-4 py-2.5 text-xs neu-inset rounded-xl bg-transparent text-slate-800 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500/50"
            />
            <p id="tv-title-notice" className="mt-1.5 text-xs text-slate-600 dark:text-slate-300">
              The hostel TV shows your complaint title and room number. Keep personal details out of the title.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Facility Category *
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as ComplaintCategory)}
                className="w-full px-4 py-2.5 text-xs neu-btn rounded-xl font-semibold text-slate-700 dark:text-slate-200 focus:outline-none cursor-pointer"
              >
                {CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Urgency / Priority *
              </label>
              <select
                value={priority}
                onChange={(e) => setPriority(e.target.value as ComplaintPriority)}
                className="w-full px-4 py-2.5 text-xs neu-btn rounded-xl font-semibold text-slate-700 dark:text-slate-200 focus:outline-none cursor-pointer"
              >
                <option value="High">High (Urgent / Safety Issue)</option>
                <option value="Medium">Medium (Standard Maintenance)</option>
                <option value="Low">Low (Minor Defect)</option>
              </select>
            </div>
          </div>

          {/* Dynamic Resolution SLA Estimate Card */}
          <div className="p-3 neu-inset-sm rounded-xl text-xs flex items-center gap-2.5 text-slate-600 dark:text-slate-300">
            <span className="font-bold text-blue-600 dark:text-blue-400 font-mono text-[11px] shrink-0">
              {priority === 'High' ? '⚡ 2–4 HRS SLA' : priority === 'Medium' ? '🛠️ 24 HRS SLA' : '📋 48 HRS SLA'}
            </span>
            <span className="text-[11px] text-slate-500 dark:text-slate-400">
              {priority === 'High'
                ? 'High urgency: Escalated directly to on-duty warden & emergency technicians.'
                : priority === 'Medium'
                ? 'Standard repair: Queued for routine campus maintenance contractor dispatch.'
                : 'Minor issue: Scheduled during non-critical facility upgrade rounds.'}
            </span>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
              Detailed Description *
            </label>
            <textarea
              required
              rows={4}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Provide exact details (location in room, timing, frequency)..."
              className="w-full px-4 py-2.5 text-xs neu-inset rounded-xl bg-transparent text-slate-800 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500/50 resize-none"
            />
          </div>

          {/* Photo Upload Attachment via private Firestore documents */}
          <div>
            <p className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
              Attach a photo (optional)
            </p>
            {photo?.status === 'compressing' ? (
              <div role="status" className="flex items-center justify-center gap-2 neu-inset rounded-2xl p-6 text-xs">
                <Loader2 className="w-4 h-4 animate-spin" />
                Compressing photo to 100 KB or less…
              </div>
            ) : photo?.status === 'failed' ? (
              <div role="alert" className="neu-inset rounded-2xl p-4 text-xs text-rose-600 dark:text-rose-400">
                <p>{photo.message}</p>
                <button type="button" onClick={removePhoto} className="mt-2 font-semibold underline">
                  Remove photo to try again or submit without it
                </button>
              </div>
            ) : photo?.status === 'ready' ? (
              <div className="relative neu-inset p-3 rounded-2xl flex flex-col items-center gap-2">
                <img
                  src={photo.data}
                  alt="Compressed complaint photo preview"
                  className="max-h-56 w-auto rounded-xl object-contain"
                />
                <p role="status" className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                  Ready to submit · {Math.ceil(jpegByteSize(photo.data) / 1000)} KB of 100 KB
                </p>
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={removePhoto}
                  aria-label="Remove attached photo"
                  title="Remove attached photo"
                  className="absolute top-4 right-4 p-2 bg-rose-500 text-white rounded-full hover:bg-rose-600 cursor-pointer shadow-md"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            ) : (
              <label className="flex flex-col items-center justify-center p-6 neu-inset rounded-2xl hover:opacity-90 cursor-pointer transition-all">
                <div className="w-10 h-10 neu-icon-well text-slate-500 flex items-center justify-center mb-2">
                  <Upload className="w-5 h-5" />
                </div>
                <span className="text-xs text-slate-800 dark:text-slate-200 font-bold">
                  Choose a photo
                </span>
                <span className="text-xs text-center text-slate-600 dark:text-slate-300 mt-1">
                  Automatically compressed to 100 KB or less before upload.
                </span>
                <span className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                  JPG, PNG or WebP · Original up to 20 MB
                </span>
                <input
                  type="file"
                  disabled={isSubmitting}
                  accept={ALLOWED_COMPLAINT_PHOTO_ACCEPT}
                  onChange={handlePhotoUpload}
                  className="sr-only"
                />
              </label>
            )}
          </div>

          <div className="pt-2">
            <button
              type="submit"
              disabled={isSubmitting || photoBlocked}
              className="w-full py-3.5 px-4 neu-btn-primary rounded-xl text-xs font-bold tracking-wider flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>{statusNotice || 'Registering Complaint...'}</span>
                </>
              ) : (
                <>
                  <FilePlus2 className="w-4 h-4" />
                  <span>Submit Complaint Ticket</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
