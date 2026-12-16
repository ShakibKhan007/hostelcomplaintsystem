import React from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { ShieldAlert, Clock, LogOut, RefreshCw } from 'lucide-react';

interface SessionTimeoutModalProps {
  isOpen: boolean;
  secondsRemaining: number;
  onStayLoggedIn: () => void;
  onLogoutNow: () => void;
}

export const SessionTimeoutModal: React.FC<SessionTimeoutModalProps> = ({
  isOpen,
  secondsRemaining,
  onStayLoggedIn,
  onLogoutNow,
}) => {
  if (!isOpen) return null;

  const minutes = Math.floor(secondsRemaining / 60);
  const seconds = secondsRemaining % 60;
  const formattedTime = `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0F0B08]/75 overscroll-contain">
        <motion.div
          initial={{ opacity: 0, scale: 0.95, y: 10 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.95, y: 10 }}
          className="w-full max-w-md neu-card rounded-3xl shadow-2xl p-6 sm:p-7 space-y-5"
          role="alertdialog"
          aria-labelledby="session-warning-title"
          aria-describedby="session-warning-desc"
        >
          {/* Header Warning */}
          <div className="flex items-start gap-3.5">
            <div className="w-12 h-12 neu-icon-well text-amber-500 flex items-center justify-center shrink-0">
              <ShieldAlert className="w-6 h-6" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded-full bg-amber-500 text-white">
                  Security Guard
                </span>
                <span className="text-xs text-slate-400">
                  30-Min Inactivity Rule
                </span>
              </div>
              <h2
                id="session-warning-title"
                className="font-syne font-bold text-lg text-slate-800 dark:text-white mt-1"
              >
                Inactivity Warning
              </h2>
            </div>
          </div>

          {/* Description */}
          <div id="session-warning-desc" className="space-y-3">
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed font-sans">
              To protect student records and hostel maintenance data, inactive sessions are automatically terminated after <strong>30 minutes</strong> of inactivity.
            </p>

            {/* Countdown Display Card */}
            <div className="neu-inset p-5 rounded-2xl text-center space-y-1">
              <div className="flex items-center justify-center gap-1.5 text-xs font-semibold uppercase text-slate-500 dark:text-slate-400">
                <Clock className="w-3.5 h-3.5 animate-pulse text-amber-500" />
                <span>Auto Logout In</span>
              </div>
              <div className="font-syne font-bold text-3xl sm:text-4xl text-slate-800 dark:text-white tracking-widest">
                {formattedTime}
              </div>
              <div className="text-[11px] text-slate-400">
                Click below to keep your current session active
              </div>
            </div>
          </div>

          {/* Action Buttons */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
            <button
              type="button"
              onClick={onStayLoggedIn}
              className="neu-btn-primary w-full py-2.5 px-4 text-xs font-bold rounded-xl flex items-center justify-center gap-2 cursor-pointer"
            >
              <RefreshCw className="w-4 h-4" />
              <span>Stay Logged In</span>
            </button>
            <button
              type="button"
              onClick={onLogoutNow}
              className="neu-btn w-full py-2.5 px-4 text-xs font-semibold text-slate-700 dark:text-slate-300 rounded-xl flex items-center justify-center gap-2 cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
              <span>Log Out Now</span>
            </button>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
};
