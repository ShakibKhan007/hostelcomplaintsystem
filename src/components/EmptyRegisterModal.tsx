import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  AlertTriangle,
  Lock,
  Eye,
  EyeOff,
  Trash2,
  X,
  ShieldAlert,
  Loader2,
} from 'lucide-react';
import {
  EmailAuthProvider,
  reauthenticateWithCredential,
  reauthenticateWithPopup,
} from 'firebase/auth';
import { auth, googleProvider } from '../firebase';

interface EmptyRegisterModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirmClear: () => Promise<void> | void;
  totalComplaints: number;
}

export const EmptyRegisterModal: React.FC<EmptyRegisterModalProps> = ({
  isOpen,
  onClose,
  onConfirmClear,
  totalComplaints,
}) => {
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isVerifying, setIsVerifying] = useState(false);

  // Check if current authenticated user signed in with Google
  const currentUser = auth.currentUser;
  const isGoogleUser = currentUser?.providerData.some(
    (p) => p.providerId === 'google.com'
  );

  useEffect(() => {
    if (isOpen) {
      setPassword('');
      setError(null);
      setShowPassword(false);
      setIsVerifying(false);
    }
  }, [isOpen]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen && !isVerifying) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, isVerifying, onClose]);

  if (!isOpen) return null;

  // Re-authenticate using real Firebase Auth credentials
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const user = auth.currentUser;
    if (!user) {
      setError('Active session not found. Please sign in again.');
      return;
    }

    setIsVerifying(true);
    try {
      if (isGoogleUser) {
        // Re-authenticate Google user with popup
        await reauthenticateWithPopup(user, googleProvider);
      } else {
        // Re-authenticate Email/Password user
        if (!password.trim()) {
          setError('Please enter your account password to confirm.');
          setIsVerifying(false);
          return;
        }
        if (!user.email) {
          setError('User email not found for re-authentication.');
          setIsVerifying(false);
          return;
        }

        const credential = EmailAuthProvider.credential(user.email, password.trim());
        await reauthenticateWithCredential(user, credential);
      }

      // Re-authentication successful, proceed with clear action
      await onConfirmClear();
      onClose();
    } catch (err: any) {
      console.error('Reauthentication error:', err);
      if (err.code === 'auth/wrong-password' || err.code === 'auth/invalid-credential') {
        setError('Incorrect password. Identity verification failed.');
      } else if (err.code === 'auth/popup-closed-by-user') {
        setError('Verification cancelled.');
      } else {
        setError(err?.message || 'Verification error. Please try again.');
      }
    } finally {
      setIsVerifying(false);
    }
  };

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0F0B08]/75 overscroll-contain">
        <motion.div
          initial={{ opacity: 0, scale: 0.95, y: 12 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.95, y: 12 }}
          className="w-full max-w-md neu-card rounded-3xl shadow-2xl p-6 sm:p-7 space-y-5 relative"
          role="alertdialog"
          aria-labelledby="empty-register-title"
          aria-describedby="empty-register-desc"
        >
          {/* Close button */}
          <button
            onClick={onClose}
            disabled={isVerifying}
            className="w-8 h-8 neu-btn rounded-full flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-white transition-colors cursor-pointer absolute top-4 right-4"
            title="Cancel and close"
          >
            <X className="w-4 h-4" />
          </button>

          {/* Header Warning */}
          <div className="flex items-start gap-3.5 pr-6">
            <div className="w-12 h-12 neu-icon-well text-rose-500 flex items-center justify-center shrink-0">
              <ShieldAlert className="w-6 h-6" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded-full bg-rose-500 text-white">
                  Administrative Override
                </span>
                <span className="text-xs text-rose-500 font-semibold">
                  Irreversible
                </span>
              </div>
              <h2
                id="empty-register-title"
                className="font-syne font-bold text-lg text-slate-800 dark:text-white mt-1"
              >
                Empty Digital Register
              </h2>
            </div>
          </div>

          {/* Description & Impact */}
          <div id="empty-register-desc" className="space-y-3">
            <div className="p-3.5 neu-inset-sm rounded-2xl bg-rose-500/10 text-xs text-rose-700 dark:text-rose-300 leading-relaxed flex items-start gap-2.5">
              <AlertTriangle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
              <div>
                <strong>Warning:</strong> You are about to permanently delete{' '}
                <strong className="underline">{totalComplaints} recorded complaint(s)</strong> from
                the digital register and live cloud database.
              </div>
            </div>

            <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
              To prevent accidental deletion or unauthorized tampering, Firebase security requires
              re-authenticating your <strong>{currentUser?.email || 'Warden'}</strong> session.
            </p>
          </div>

          {/* Error notice */}
          {error && (
            <div className="p-3 neu-inset-sm rounded-xl bg-rose-500/10 text-rose-600 dark:text-rose-400 text-xs flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* Re-Authentication Form */}
          <form onSubmit={handleSubmit} className="space-y-4 pt-1">
            {!isGoogleUser ? (
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  Confirm Account Password *
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    autoFocus
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      if (error) setError(null);
                    }}
                    placeholder="Enter your account password"
                    autoComplete="current-password"
                    disabled={isVerifying}
                    className="w-full pl-10 pr-10 py-2.5 text-xs neu-inset rounded-xl bg-transparent text-slate-800 dark:text-white focus:outline-none focus:ring-2 focus:ring-rose-500/50"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    disabled={isVerifying}
                    className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-white cursor-pointer"
                    title={showPassword ? 'Hide password' : 'Show password'}
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>
            ) : (
              <div className="p-3 neu-inset-sm rounded-xl text-xs text-slate-600 dark:text-slate-300">
                Clicking confirm will open a Google pop-up to verify your warden identity.
              </div>
            )}

            {/* Action Buttons */}
            <div className="flex flex-col-reverse sm:flex-row items-center justify-end gap-2.5 pt-2 border-t border-slate-300/40 dark:border-white/10">
              <button
                type="button"
                onClick={onClose}
                disabled={isVerifying}
                className="neu-btn w-full sm:w-auto px-4 py-2 text-xs font-semibold text-slate-700 dark:text-slate-300 rounded-xl cursor-pointer disabled:opacity-50"
              >
                Cancel
              </button>

              <button
                type="submit"
                disabled={isVerifying || (!isGoogleUser && !password.trim())}
                className="w-full sm:w-auto px-5 py-2.5 text-xs font-bold uppercase tracking-wider bg-rose-600 hover:bg-rose-700 text-white rounded-xl flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 shadow-md"
              >
                {isVerifying ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Verifying...</span>
                  </>
                ) : (
                  <>
                    <Trash2 className="w-4 h-4" />
                    <span>Authorize & Empty Register</span>
                  </>
                )}
              </button>
            </div>
          </form>
        </motion.div>
      </div>
    </AnimatePresence>
  );
};
