import React, { useState } from 'react';
import { WardenUser } from '../types';
import { rotateHostelJoinCode, generateRandomJoinCode } from '../services/wardenManagementService';
import {
  KeyRound,
  RefreshCw,
  Copy,
  Check,
  AlertTriangle,
  X,
  ShieldAlert,
  Loader2,
  Lock,
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

interface RotateCodeModalProps {
  isOpen: boolean;
  onClose: () => void;
  warden: WardenUser;
  onCodeUpdated: (newCode: string) => void;
}

export const RotateCodeModal: React.FC<RotateCodeModalProps> = ({
  isOpen,
  onClose,
  warden,
  onCodeUpdated,
}) => {
  const currentCode = warden.hostelCode || 'BLOCK-A';
  const [newCodeInput, setNewCodeInput] = useState(() => generateRandomJoinCode(warden.block || 'BLK'));
  const [copied, setCopied] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmStep, setConfirmStep] = useState(false);

  if (!isOpen) return null;

  const handleCopyCurrent = () => {
    navigator.clipboard.writeText(currentCode);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleGenerateFresh = () => {
    const fresh = generateRandomJoinCode(warden.block || 'BLK');
    setNewCodeInput(fresh);
    setError(null);
  };

  const handleApplyRotation = async () => {
    setError(null);
    setIsLoading(true);
    try {
      const res = await rotateHostelJoinCode(warden, newCodeInput);
      if (!res.success) {
        setError(res.error || 'Failed to update hostel code.');
        setIsLoading(false);
        return;
      }
      if (res.code) {
        onCodeUpdated(res.code);
        onClose();
      }
    } catch (err: any) {
      setError(err?.message || 'Error updating code.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0F0B08]/75 overscroll-contain">
        <motion.div
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0, scale: 0.95 }}
          className="neu-card rounded-3xl max-w-lg w-full p-6 sm:p-7 shadow-2xl relative border border-white/60 dark:border-white/10"
        >
          {/* Close button */}
          <button
            onClick={onClose}
            className="absolute top-5 right-5 p-2 rounded-xl text-slate-400 hover:text-slate-600 dark:hover:text-white transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>

          {/* Header */}
          <div className="flex items-center gap-3 mb-5">
            <div className="neu-icon-well w-12 h-12 rounded-2xl flex items-center justify-center text-amber-600 dark:text-amber-400 shrink-0">
              <KeyRound className="w-6 h-6" />
            </div>
            <div>
              <h2 className="font-syne text-xl font-bold text-slate-800 dark:text-white">
                Hostel Join Code Security
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Change or rotate join code if leaked or compromised
              </p>
            </div>
          </div>

          {/* Warning Banner */}
          <div className="p-3 rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/50 text-xs mb-5 space-y-1">
            <div className="flex items-center gap-1.5 font-semibold text-amber-800 dark:text-amber-300">
              <ShieldAlert className="w-4 h-4 shrink-0" />
              <span>Anti-Leak Security Protection</span>
            </div>
            <p className="text-slate-600 dark:text-slate-300 leading-relaxed text-[11px]">
              If a student code is leaked or shared outside your hostel, rotating it immediately invalidates the previous code. Students with the old code will no longer be able to join.
            </p>
          </div>

          {/* Current Active Code */}
          <div className="mb-5 neu-inset p-4 rounded-xl">
            <div className="text-[11px] font-mono text-slate-400 dark:text-slate-500 uppercase tracking-wider mb-1 flex items-center justify-between">
              <span>Current Active Code</span>
              <span className="text-emerald-600 dark:text-emerald-400 font-semibold">
                Active
              </span>
            </div>
            <div className="flex items-center justify-between">
              <div className="font-mono text-xl sm:text-2xl font-black text-slate-800 dark:text-white tracking-widest">
                {currentCode}
              </div>
              <button
                type="button"
                onClick={handleCopyCurrent}
                className="px-3 py-1.5 neu-btn rounded-xl text-xs font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-1.5 cursor-pointer active:neu-pressed"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copied ? 'Copied' : 'Copy'}</span>
              </button>
            </div>
          </div>

          {/* New Code Input & Generator */}
          <div className="space-y-3 mb-6">
            <div className="flex items-center justify-between">
              <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                New Join Code
              </label>
              <button
                type="button"
                onClick={handleGenerateFresh}
                className="text-[11px] font-bold text-blue-600 dark:text-blue-400 hover:underline flex items-center gap-1 cursor-pointer"
              >
                <RefreshCw className="w-3 h-3" />
                <span>Generate Random</span>
              </button>
            </div>
            <div className="relative">
              <input
                type="text"
                value={newCodeInput}
                onChange={(e) => {
                  setNewCodeInput(e.target.value.toUpperCase().replace(/[^A-Z0-9-]/g, ''));
                  setError(null);
                }}
                placeholder="e.g. BLK-A-7294"
                className="w-full px-4 py-3 neu-inset rounded-2xl bg-transparent font-mono text-base font-bold text-slate-800 dark:text-white tracking-wider focus:outline-none focus:ring-2 focus:ring-amber-500/50"
              />
            </div>
            <p className="text-[11px] text-slate-400">
              Only uppercase letters, numbers, and hyphens. You can type a custom code or click "Generate Random".
            </p>
          </div>

          {error && (
            <div className="mb-4 p-3 rounded-xl bg-rose-500/10 text-rose-600 dark:text-rose-400 text-xs flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* Actions */}
          <div className="flex flex-col sm:flex-row items-center gap-3 justify-end pt-2">
            <button
              type="button"
              onClick={onClose}
              className="w-full sm:w-auto px-4 py-2.5 neu-btn rounded-xl font-semibold text-xs text-slate-600 dark:text-slate-300 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleApplyRotation}
              disabled={isLoading || !newCodeInput.trim() || newCodeInput.trim() === currentCode}
              className="w-full sm:w-auto px-5 py-2.5 neu-btn-primary rounded-xl font-bold text-xs flex items-center justify-center gap-2 cursor-pointer shadow-md disabled:opacity-50"
            >
              {isLoading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Rotating Code...</span>
                </>
              ) : (
                <>
                  <Lock className="w-4 h-4" />
                  <span>Save & Invalidate Old Code</span>
                </>
              )}
            </button>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
};
