import React, { useState, useEffect } from 'react';
import { AuthUser } from '../types';
import {
  signInWithPopup,
  signInWithEmailAndPassword,
  signOut,
} from 'firebase/auth';
import { auth, googleProvider } from '../firebase';
import { verifyHostelCode } from '../services/hostelService';
import {
  PendingWardenSetup,
  PendingWardenVerification,
  resolveAuthenticatedProfile,
  setInteractiveAuthInProgress,
} from '../services/roleLockService';
import {
  AlertCircle,
  Eye,
  EyeOff,
  Loader2,
  ChevronDown,
  ChevronUp,
  Sun,
  Moon,
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

interface AuthModalProps {
  onLoginSuccess: (user: AuthUser, redirectNotice?: string) => void;
  onNeedsBlockSetup: (pendingWarden: PendingWardenSetup) => void;
  onNeedsWardenVerification: (pendingVerification: PendingWardenVerification) => void;
  sessionExpiredNotice?: string | null;
  onClearNotice?: () => void;
  darkMode?: boolean;
  onToggleTheme?: () => void;
}

export const AuthModal: React.FC<AuthModalProps> = ({
  onLoginSuccess,
  onNeedsBlockSetup,
  onNeedsWardenVerification,
  darkMode = false,
  onToggleTheme,
}) => {
  const [selectedRole, setSelectedRole] = useState<'student' | 'warden'>('student');

  const [inviteCode] = useState<string | null>(() => {
    try {
      const code = new URLSearchParams(window.location.search).get('joinCode');
      if (code) {
        localStorage.setItem('pending_join_code', code.toUpperCase().trim());
        return code.toUpperCase().trim();
      }
      return localStorage.getItem('pending_join_code');
    } catch {
      return null;
    }
  });
  const [invitedHostelName, setInvitedHostelName] = useState<string | null>(null);

  const [showEmailForm, setShowEmailForm] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (inviteCode) {
      verifyHostelCode(inviteCode).then((block) => {
        if (block) {
          setInvitedHostelName(block.name);
        }
      });
    }
  }, [inviteCode]);

  const handleGoogleSignIn = async () => {
    setError(null);
    setIsLoading(true);
    setInteractiveAuthInProgress(true);

    try {
      try {
        sessionStorage.setItem('pending_portal_role', selectedRole);
      } catch {}

      const result = await signInWithPopup(auth, googleProvider);
      const resolution = await resolveAuthenticatedProfile(result.user, {
        intendedRole: selectedRole,
        inviteCode,
        invitedHostelName,
      });

      if (resolution.status === 'error') {
        try {
          sessionStorage.removeItem('pending_portal_role');
          await signOut(auth);
        } catch {}
        setError(resolution.error);
        return;
      }

      if (resolution.status === 'needs_block_setup') {
        try {
          sessionStorage.removeItem('pending_portal_role');
        } catch {}
        onNeedsBlockSetup(resolution.pendingWarden);
        return;
      }

      if (resolution.status === 'needs_warden_verification') {
        try {
          sessionStorage.removeItem('pending_portal_role');
        } catch {}
        onNeedsWardenVerification(resolution.pendingVerification);
        return;
      }

      try {
        sessionStorage.removeItem('pending_portal_role');
        localStorage.setItem('hostel_user', JSON.stringify(resolution.profile));
      } catch {}

      if (resolution.status === 'redirect') {
        onLoginSuccess(resolution.profile, resolution.redirectNotice);
      } else {
        onLoginSuccess(resolution.profile);
      }
    } catch (err: any) {
      if (err.code === 'auth/popup-closed-by-user' || err.code === 'auth/cancelled-popup-request') {
        return;
      }
      if (err.code === 'auth/popup-blocked') {
        setError('Popup was blocked by your browser. Please allow popups for this site.');
      } else {
        setError(err.message || 'Google sign-in failed. Please try again.');
      }
    } finally {
      setInteractiveAuthInProgress(false);
      setIsLoading(false);
    }
  };

  const handleEmailAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const cleanEmail = email.trim().toLowerCase();
    const cleanPassword = password.trim();

    if (!cleanEmail || !cleanPassword) {
      setError('Please enter both your email address and password.');
      return;
    }

    if (selectedRole !== 'warden') {
      setError('Student accounts sign in with Google.');
      return;
    }

    setIsLoading(true);
    setInteractiveAuthInProgress(true);

    try {
      const cred = await signInWithEmailAndPassword(auth, cleanEmail, cleanPassword);
      const resolution = await resolveAuthenticatedProfile(cred.user, {
        intendedRole: selectedRole,
        inviteCode,
        invitedHostelName,
      });

      if (resolution.status === 'error') {
        try {
          await signOut(auth);
        } catch {}
        setError(resolution.error);
        return;
      }

      if (resolution.status === 'needs_block_setup') {
        onNeedsBlockSetup(resolution.pendingWarden);
        return;
      }

      if (resolution.status === 'needs_warden_verification') {
        onNeedsWardenVerification(resolution.pendingVerification);
        return;
      }

      try {
        localStorage.setItem('hostel_user', JSON.stringify(resolution.profile));
      } catch {}

      if (resolution.status === 'redirect') {
        onLoginSuccess(resolution.profile, resolution.redirectNotice);
      } else {
        onLoginSuccess(resolution.profile);
      }
    } catch (err: any) {
      if (err.code === 'auth/operation-not-allowed') {
        setError('Please use "Continue with Google" above to sign in.');
      } else if (
        err.code === 'auth/invalid-credential' ||
        err.code === 'auth/wrong-password' ||
        err.code === 'auth/user-not-found'
      ) {
        setError('Invalid email or password. Try signing in with Google above.');
      } else {
        setError(err.message || 'Sign-in failed. Please check your credentials.');
      }
    } finally {
      setInteractiveAuthInProgress(false);
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F5EFE6] dark:bg-[#15100C] text-[#2B1D14] dark:text-[#F5EFE6] flex flex-col justify-center py-12 px-4 sm:px-6 lg:px-8 relative transition-colors duration-300">
      {onToggleTheme && (
        <div className="absolute top-4 right-4 sm:top-6 sm:right-6">
          <button
            type="button"
            onClick={onToggleTheme}
            className="neu-btn w-9 h-9 rounded-xl flex items-center justify-center text-[#5C4033] dark:text-[#D9B382] cursor-pointer"
            aria-label={darkMode ? 'Switch to light mode' : 'Switch to dark mode'}
          >
            {darkMode ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4" />}
          </button>
        </div>
      )}

      <div className="sm:mx-auto sm:w-full sm:max-w-sm">
        <div className="text-center mb-6">
          <h1 className="font-syne text-2xl sm:text-3xl font-extrabold tracking-tight text-[#2B1D14] dark:text-[#F1E8DA]">
            HostelCare
          </h1>
          <p className="text-sm text-[#5C4033]/85 dark:text-[#D3C1AE] mt-1">
            Sign in to report or manage hostel maintenance
          </p>
        </div>

        {inviteCode && (
          <div className="mb-4 neu-card p-3.5 text-xs text-[#5C4033] dark:text-[#D3C1AE]">
            <span className="font-bold text-[#2B1D14] dark:text-[#F1E8DA]">Invite code {inviteCode}:</span>{' '}
            {invitedHostelName ? `Joining ${invitedHostelName}` : 'Will be linked on sign-in.'}
          </div>
        )}

        <div className="neu-card p-6 space-y-5">
          {/* Segmented Role Selector with Smooth Sliding Pill */}
          <div>
            <label className="block text-xs font-semibold text-[#5C4033] dark:text-[#D3C1AE] mb-2">
              Sign in as
            </label>
            <div className="relative grid grid-cols-2 p-1 neu-inset rounded-xl overflow-hidden">
              <motion.div
                aria-hidden="true"
                initial={false}
                animate={{ x: selectedRole === 'warden' ? '100%' : '0%' }}
                transition={{ type: 'spring', stiffness: 420, damping: 32, mass: 0.8 }}
                className="absolute top-1 bottom-1 left-1 w-[calc(50%-4px)] neu-btn-primary rounded-lg shadow-xs pointer-events-none"
              />
              <button
                type="button"
                onClick={() => {
                  setSelectedRole('student');
                  setError(null);
                }}
                className={`relative z-10 py-2 px-3 rounded-lg text-xs font-bold cursor-pointer transition-colors duration-200 whitespace-nowrap ${
                  selectedRole === 'student'
                    ? 'text-[#F5EFE6] dark:text-[#15100C]'
                    : 'text-[#5C4033] dark:text-[#D3C1AE] hover:text-[#2B1D14] dark:hover:text-white'
                }`}
              >
                Student
              </button>
              <button
                type="button"
                onClick={() => {
                  setSelectedRole('warden');
                  setError(null);
                }}
                className={`relative z-10 py-2 px-3 rounded-lg text-xs font-bold cursor-pointer transition-colors duration-200 whitespace-nowrap ${
                  selectedRole === 'warden'
                    ? 'text-[#F5EFE6] dark:text-[#15100C]'
                    : 'text-[#5C4033] dark:text-[#D3C1AE] hover:text-[#2B1D14] dark:hover:text-white'
                }`}
              >
                Warden / Staff
              </button>
            </div>
          </div>

          {error && (
            <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-700 dark:text-rose-300 text-xs flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {/* Primary Google Sign-In Button */}
          <button
            type="button"
            onClick={handleGoogleSignIn}
            disabled={isLoading}
            className="w-full py-2.5 px-4 neu-btn-primary text-sm flex items-center justify-center gap-2.5 cursor-pointer disabled:opacity-60 whitespace-nowrap"
          >
            {isLoading ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24">
                <path
                  fill="#4285F4"
                  d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                />
                <path
                  fill="#34A853"
                  d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
                />
                <path
                  fill="#EA4335"
                  d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
                />
              </svg>
            )}
            <span>Continue with Google</span>
          </button>

          {/* Optional Email/Password Accordion for Wardens */}
          <AnimatePresence initial={false}>
            {selectedRole === 'warden' && (
              <motion.div
                key="warden-email-toggle"
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={{ opacity: 0, height: 0 }}
                transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
                className="overflow-hidden"
              >
                <div className="pt-2 border-t border-slate-200 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={() => setShowEmailForm(!showEmailForm)}
                    className="w-full flex items-center justify-between py-1 text-xs text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 cursor-pointer"
                  >
                    <span>Sign in with email & password</span>
                    {showEmailForm ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                  </button>

                  <AnimatePresence initial={false}>
                    {showEmailForm && (
                      <motion.form
                        key="warden-email-form"
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: 'auto' }}
                        exit={{ opacity: 0, height: 0 }}
                        transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                        onSubmit={handleEmailAuth}
                        className="space-y-3 pt-3 overflow-hidden"
                      >
                        <div>
                          <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                            Email
                          </label>
                          <input
                            type="email"
                            required
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            placeholder="warden@college.edu"
                            className="w-full px-3 py-2 text-xs neu-inset text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-slate-400"
                          />
                        </div>

                        <div>
                          <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                            Password
                          </label>
                          <div className="relative">
                            <input
                              type={showPassword ? 'text' : 'password'}
                              required
                              value={password}
                              onChange={(e) => setPassword(e.target.value)}
                              placeholder="Password"
                              className="w-full pl-3 pr-9 py-2 text-xs neu-inset text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-slate-400"
                            />
                            <button
                              type="button"
                              onClick={() => setShowPassword(!showPassword)}
                              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                            >
                              {showPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                            </button>
                          </div>
                        </div>

                        <button
                          type="submit"
                          disabled={isLoading}
                          className="w-full py-2 px-4 neu-btn text-xs font-medium cursor-pointer disabled:opacity-60"
                        >
                          {isLoading ? 'Signing in...' : 'Sign In'}
                        </button>
                      </motion.form>
                    )}
                  </AnimatePresence>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
    </div>
  );
};
