import React, { useState, useEffect } from 'react';
import { WardenUser } from '../types';
import { PendingWardenVerification } from '../services/roleLockService';
import {
  checkJoinCodeAvailability,
  generateRandomJoinCode,
  linkExistingWardenWithMasterCode,
} from '../services/wardenManagementService';
import {
  Building2,
  User,
  KeyRound,
  Lock,
  Eye,
  EyeOff,
  RefreshCw,
  CheckCircle2,
  AlertCircle,
  ArrowRight,
  LogOut,
  Loader2,
  Sun,
  Moon,
  ShieldCheck,
} from 'lucide-react';

interface WardenVerificationViewProps {
  pendingVerification: PendingWardenVerification;
  onVerified: (warden: WardenUser) => void;
  onCancelSignOut: () => void;
  darkMode?: boolean;
  onToggleTheme?: () => void;
}

const SUGGESTED_BLOCK_NAMES = [
  'Boys Hostel - Block A',
  'Girls Hostel - Block B',
  'Senior Scholars Block',
  'Diploma Hostel Wing',
];

export const WardenVerificationView: React.FC<WardenVerificationViewProps> = ({
  pendingVerification,
  onVerified,
  onCancelSignOut,
  darkMode = false,
  onToggleTheme,
}) => {
  const hasExistingBlock = Boolean(pendingVerification.existingBlockId?.trim());

  const [wardenName, setWardenName] = useState(pendingVerification.displayName || '');
  const [blockName, setBlockName] = useState(
    pendingVerification.existingBlockName || 'Boys Hostel - Block A'
  );
  const [joinCode, setJoinCode] = useState(
    () =>
      pendingVerification.existingHostelCode ||
      pendingVerification.existingBlockId ||
      generateRandomJoinCode('BLK')
  );
  const [masterCode, setMasterCode] = useState('');
  const [showMasterCode, setShowMasterCode] = useState(false);

  const [isCheckingCode, setIsCheckingCode] = useState(false);
  const [codeAvailability, setCodeAvailability] = useState<{
    available: boolean;
    message?: string;
  } | null>(null);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (hasExistingBlock) {
      setCodeAvailability(null);
      return;
    }

    const clean = joinCode.trim().toUpperCase().replace(/[^A-Z0-9-]/g, '');
    if (!clean || clean.length < 3) {
      setCodeAvailability({
        available: false,
        message: 'Join code must be at least 3 letters or numbers.',
      });
      return;
    }

    let isCurrent = true;
    setIsCheckingCode(true);

    const timer = setTimeout(async () => {
      const res = await checkJoinCodeAvailability(clean);
      if (!isCurrent) return;
      setIsCheckingCode(false);
      setCodeAvailability({
        available: res.available,
        message: res.available ? 'Join code is available' : res.reason,
      });
    }, 350);

    return () => {
      isCurrent = false;
      clearTimeout(timer);
    };
  }, [joinCode, hasExistingBlock]);

  const handleGenerateCode = () => {
    const prefixSource = blockName.trim() || 'BLK';
    setJoinCode(generateRandomJoinCode(prefixSource));
    setError(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!wardenName.trim()) {
      setError('Please enter your full name.');
      return;
    }
    if (!hasExistingBlock) {
      if (!blockName.trim()) {
        setError('Please enter a name for your hostel block.');
        return;
      }
      if (codeAvailability && !codeAvailability.available) {
        setError(codeAvailability.message || 'Please choose an available join code.');
        return;
      }
    }
    if (!masterCode.trim()) {
      setError('Please enter the Warden Master Code to verify and link access.');
      return;
    }

    setIsSubmitting(true);
    try {
      const result = await linkExistingWardenWithMasterCode({
        uid: pendingVerification.uid,
        email: pendingVerification.email,
        wardenName,
        masterCodeRaw: masterCode,
        existingBlockId: pendingVerification.existingBlockId,
        blockName: hasExistingBlock
          ? pendingVerification.existingBlockName || pendingVerification.existingBlockId
          : blockName,
        joinCodeRaw: joinCode,
        designation: pendingVerification.designation,
        phone: pendingVerification.phone,
      });

      if (!result.success || !result.warden) {
        setError(result.error || 'Could not verify Warden Master Code.');
        return;
      }

      onVerified(result.warden);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F5EFE6] dark:bg-[#15100C] text-[#2B1D14] dark:text-[#F5EFE6] flex flex-col transition-colors duration-300">
      <header className="w-full max-w-3xl mx-auto px-4 sm:px-6 pt-5 pb-2 flex items-center justify-between gap-4">
        <div className="flex items-center gap-2.5 min-w-0">
          <Building2 className="w-5 h-5 text-[#5C4033] dark:text-[#D9B382] shrink-0" />
          <span className="font-syne text-base font-extrabold tracking-tight truncate">
            HostelCare
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {onToggleTheme && (
            <button
              type="button"
              onClick={onToggleTheme}
              aria-label={darkMode ? 'Switch to light mode' : 'Switch to dark mode'}
              className="neu-btn w-9 h-9 rounded-xl flex items-center justify-center text-[#5C4033] dark:text-[#D9B382] cursor-pointer shrink-0"
            >
              {darkMode ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4" />}
            </button>
          )}
          <button
            type="button"
            onClick={onCancelSignOut}
            className="neu-btn px-3.5 py-2 rounded-xl text-xs font-semibold text-[#5C4033] dark:text-[#D9B382] flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Switch Account</span>
          </button>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center px-4 sm:px-6 py-6 sm:py-10">
        <div className="w-full max-w-xl neu-card p-6 sm:p-8 rounded-3xl space-y-6">
          <div className="pb-4 border-b border-[#A67C52]/20 dark:border-white/10 space-y-1.5">
            <div className="flex flex-wrap items-center gap-2 text-xs text-[#856A55] dark:text-[#D3C1AE]">
              <span className="font-semibold text-[#5C4033] dark:text-[#D9B382]">
                First-Time Warden Verification
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono break-all">{pendingVerification.email}</span>
            </div>

            <h1 className="font-syne text-xl sm:text-2xl font-extrabold tracking-tight text-[#2B1D14] dark:text-[#F1E8DA]">
              Verify Warden Master Code
            </h1>
            <p className="text-xs sm:text-sm text-[#5C4033]/85 dark:text-[#D3C1AE] leading-relaxed">
              Enter the Warden Master Code once to verify authorization and link your account. Future logins will open the dashboard directly.
            </p>
          </div>

          {error && (
            <div
              role="alert"
              className="p-3 rounded-xl border border-rose-500/35 bg-rose-500/10 text-rose-700 dark:text-rose-300 text-xs flex items-start gap-2.5"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label
                htmlFor="verify-warden-name-input"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
              >
                Warden Full Name *
              </label>
              <div className="relative">
                <User className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  id="verify-warden-name-input"
                  type="text"
                  required
                  value={wardenName}
                  onChange={(e) => setWardenName(e.target.value)}
                  placeholder="e.g. Arun Ku. Mohanty"
                  className="w-full pl-10 pr-4 py-2.5 text-sm neu-inset rounded-lg text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none"
                />
              </div>
            </div>

            {hasExistingBlock ? (
              <div className="neu-inset p-3.5 rounded-lg space-y-1 text-xs">
                <div className="font-medium text-slate-500 dark:text-slate-400">
                  Assigned Hostel Block
                </div>
                <div className="flex flex-wrap items-center gap-2 text-slate-900 dark:text-white font-medium">
                  <span>{pendingVerification.existingBlockName || pendingVerification.existingBlockId}</span>
                  <span aria-hidden="true" className="text-slate-400">·</span>
                  <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                    Block {pendingVerification.existingBlockId}
                  </span>
                  {pendingVerification.existingHostelCode && (
                    <>
                      <span aria-hidden="true" className="text-slate-400">·</span>
                      <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                        Code {pendingVerification.existingHostelCode}
                      </span>
                    </>
                  )}
                </div>
              </div>
            ) : (
              <>
                <div className="space-y-2">
                  <label
                    htmlFor="verify-block-name-input"
                    className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                  >
                    Hostel Block Name *
                  </label>
                  <div className="relative">
                    <Building2 className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                    <input
                      id="verify-block-name-input"
                      type="text"
                      required
                      value={blockName}
                      onChange={(e) => setBlockName(e.target.value)}
                      placeholder="e.g. Boys Hostel - Block A"
                      className="w-full pl-10 pr-4 py-2.5 text-sm neu-inset rounded-lg text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none"
                    />
                  </div>
                  <div className="flex flex-wrap gap-1.5 pt-0.5">
                    {SUGGESTED_BLOCK_NAMES.map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => setBlockName(preset)}
                        className="px-2.5 py-1 text-[11px] neu-btn rounded-md text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white cursor-pointer whitespace-nowrap"
                      >
                        {preset}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <label
                      htmlFor="verify-join-code-input"
                      className="text-xs font-medium text-slate-700 dark:text-slate-300"
                    >
                      Student Join Code *
                    </label>
                    <button
                      type="button"
                      onClick={handleGenerateCode}
                      className="text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white flex items-center gap-1 cursor-pointer whitespace-nowrap"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      <span>Generate Code</span>
                    </button>
                  </div>
                  <div className="relative">
                    <KeyRound className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                    <input
                      id="verify-join-code-input"
                      type="text"
                      required
                      value={joinCode}
                      onChange={(e) =>
                        setJoinCode(e.target.value.toUpperCase().replace(/[^A-Z0-9-]/g, ''))
                      }
                      placeholder="e.g. BLK-A742"
                      className="w-full pl-10 pr-24 py-2.5 text-sm font-mono font-semibold tracking-wider neu-inset rounded-lg text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none"
                    />
                    <div className="absolute right-3 top-1/2 -translate-y-1/2 flex items-center gap-1 text-[11px] font-medium">
                      {isCheckingCode ? (
                        <Loader2 className="w-4 h-4 animate-spin text-slate-400" />
                      ) : codeAvailability?.available ? (
                        <span className="text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Available</span>
                        </span>
                      ) : codeAvailability ? (
                        <span className="text-rose-600 dark:text-rose-400">Taken</span>
                      ) : null}
                    </div>
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1.5">
                    {codeAvailability && !codeAvailability.available && codeAvailability.message
                      ? codeAvailability.message
                      : 'Residents will enter this code to request access to your block.'}
                  </p>
                </div>
              </>
            )}

            <div>
              <label
                htmlFor="verify-master-code-input"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
              >
                Warden Master Code *
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  id="verify-master-code-input"
                  type={showMasterCode ? 'text' : 'password'}
                  required
                  value={masterCode}
                  onChange={(e) => setMasterCode(e.target.value)}
                  placeholder="Enter Warden Master Code"
                  className="w-full pl-10 pr-11 py-2.5 text-sm neu-inset rounded-lg text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowMasterCode((prev) => !prev)}
                  aria-label={showMasterCode ? 'Hide master code' : 'Show master code'}
                  className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
                >
                  {showMasterCode ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1.5 flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5 shrink-0 text-slate-500" />
                <span>Required on first login only. Verified directly by database security rules.</span>
              </p>
            </div>

            <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-between gap-3">
              <button
                type="button"
                onClick={onCancelSignOut}
                disabled={isSubmitting}
                className="px-4 py-2.5 neu-btn rounded-lg text-xs font-medium text-slate-600 dark:text-slate-300 cursor-pointer whitespace-nowrap"
              >
                Cancel
              </button>

              <button
                type="submit"
                disabled={
                  isSubmitting ||
                  (!hasExistingBlock && (isCheckingCode || codeAvailability?.available === false))
                }
                className="px-5 py-2.5 neu-btn-primary rounded-lg text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-55 whitespace-nowrap"
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Verifying...</span>
                  </>
                ) : (
                  <>
                    <span>Verify & Link Warden Access</span>
                    <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </button>
            </div>
          </form>
        </div>
      </main>
    </div>
  );
};
