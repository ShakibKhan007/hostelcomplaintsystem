import { CATEGORIES } from '../data/mockData';
import React, { useState, useEffect } from 'react';
import { Complaint, formatComplaintDate } from '../types';
import { PriorityBadge, StatusBadge, CategoryBadge } from './Badges';
import {
  Tv,
  Maximize2,
  Minimize2,
  AlertTriangle,
  ArrowLeft,
  Radio,
  ShieldCheck,
  CalendarDays,
  DoorOpen,
} from 'lucide-react';

// Include categories used by existing quick suggestions without displaying arbitrary labels.
const tvCategories = new Set<string>([...CATEGORIES, 'Civil', 'Network']);

// Free-text fields may contain contact details even when the profile is hidden.
function displayText(value: string | undefined) {
  return typeof value === 'string' ? value.trim()
    .replace(/[^\s@]+@[^\s@]+\.[^\s@]+/g, '[email hidden]')
    .replace(/\+?\d(?:[ .()-]*\d){9,}/g, '[phone hidden]') : '';
}

function roomLabel(value: string) {
  const room = displayText(value);
  if (!room || room === 'N/A' || room === 'Unassigned') return 'Room unavailable';
  return /^room\b/i.test(room) ? room : 'Room ' + room;
}

interface TvDisplayViewProps {
  complaints: Complaint[];
  onExit?: () => void;
}

export const TvDisplayView: React.FC<TvDisplayViewProps> = ({ complaints, onExit }) => {
  const [currentTime, setCurrentTime] = useState(new Date());
  const [isFullscreen, setIsFullscreen] = useState<boolean>(() =>
    typeof document !== 'undefined' ? Boolean(document.fullscreenElement) : false
  );
  useEffect(() => {
    const timer = setInterval(() => {
      setCurrentTime(new Date());
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  // Automatically attempt fullscreen when TV Display loads (and fallback to first click/touch if browser requires user gesture)
  useEffect(() => {
    const handleFullscreenChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', handleFullscreenChange);

    const tryEnterFullscreen = () => {
      if (!document.fullscreenElement && document.documentElement.requestFullscreen) {
        document.documentElement
          .requestFullscreen()
          .then(() => {
            setIsFullscreen(true);
          })
          .catch(() => {
            // Browser blocked auto-fullscreen without gesture; wait for first tap/click on kiosk
          });
      }
    };

    tryEnterFullscreen();

    const handleFirstInteraction = () => {
      if (!document.fullscreenElement && document.documentElement.requestFullscreen) {
        document.documentElement.requestFullscreen().catch(() => {});
      }
      window.removeEventListener('click', handleFirstInteraction);
      window.removeEventListener('touchstart', handleFirstInteraction);
    };

    window.addEventListener('click', handleFirstInteraction, { once: true });
    window.addEventListener('touchstart', handleFirstInteraction, { once: true });

    return () => {
      document.removeEventListener('fullscreenchange', handleFullscreenChange);
      window.removeEventListener('click', handleFirstInteraction);
      window.removeEventListener('touchstart', handleFirstInteraction);
    };
  }, []);

  // Listen for Escape key to exit TV monitor
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (document.fullscreenElement) {
          document.exitFullscreen().catch(() => {});
          setIsFullscreen(false);
        } else if (onExit) {
          onExit();
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onExit]);

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen().catch(() => {});
      setIsFullscreen(true);
    } else {
      document.exitFullscreen().catch(() => {});
      setIsFullscreen(false);
    }
  };

  const highPriorityOpen = complaints.filter(
    (c) => c.priority === 'High' && c.status !== 'Resolved'
  );
  const pendingCount = complaints.filter(
    (c) => c.status === 'Pending' || c.status === 'New'
  ).length;
  const inProgressCount = complaints.filter((c) => c.status === 'In Progress').length;
  const resolvedCount = complaints.filter((c) => c.status === 'Resolved').length;

  const urgentList = complaints
    .filter((c) => c.status !== 'Resolved')
    .sort((a, b) => {
      const pMap = { High: 0, Medium: 1, Low: 2 };
      return pMap[a.priority] - pMap[b.priority];
    });

  const formatTwoDigit = (n: number) => String(n).padStart(2, '0');

  return (
    <div className="dark min-h-screen bg-[#15100C] text-[#F5EFE6] p-4 sm:p-6 md:p-8 flex flex-col justify-between space-y-6">
      <div className="space-y-6">
        {/* Top Control Bar with Exit Button */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-white/10">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 neu-icon-well text-blue-400 flex items-center justify-center font-bold">
              <Tv className="w-6 h-6" />
            </div>
            <div>
              <div className="flex items-center gap-2.5">
                <h2 className="font-syne text-xl sm:text-2xl font-extrabold tracking-tight text-white">
                  HostelCare Live Monitor
                </h2>
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold px-2.5 py-0.5 neu-inset-sm rounded-full text-emerald-400">
                  <Radio className="w-3 h-3 animate-pulse" />
                  <span>LIVE FEED</span>
                </span>
              </div>
              <p className="text-xs text-slate-400 mt-0.5">
                Warden Operations Center & Reception Display Board · Standalone Kiosk Mode
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3 sm:gap-4 self-start md:self-center">
            {/* Digital Clock */}
            <div className="text-right pr-2">
              <div className="font-syne text-xl sm:text-2xl font-bold text-white tracking-wider">
                {currentTime.toLocaleTimeString('en-US', {
                  hour12: true,
                  hour: '2-digit',
                  minute: '2-digit',
                  second: '2-digit',
                })}
              </div>
              <div className="text-xs text-slate-400">
                {currentTime.toLocaleDateString('en-GB', {
                  day: '2-digit',
                  month: 'short',
                  year: 'numeric',
                })}
              </div>
            </div>

            <span className="flex items-center gap-2 text-emerald-400 text-xs"><ShieldCheck size={16} /> Profiles &amp; photos hidden</span>
            {/* Fullscreen Toggle */}
            <button
              onClick={toggleFullscreen}
              className="w-10 h-10 neu-btn rounded-xl flex items-center justify-center text-slate-300 hover:text-white transition-colors cursor-pointer"
              title={isFullscreen ? 'Exit Fullscreen' : 'Enter Fullscreen TV Mode'}
            >
              {isFullscreen ? <Minimize2 className="w-5 h-5" /> : <Maximize2 className="w-5 h-5" />}
            </button>

            {/* Sign out on exit */}
            {onExit && (
              <button
                onClick={onExit}
                className="flex items-center gap-2 px-4 py-2.5 neu-btn rounded-xl font-syne text-xs font-bold text-white hover:text-white transition-all cursor-pointer"
                title="Exit monitor and sign out"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>Sign out</span>
              </button>
            )}
          </div>
        </div>

        {/* Stats Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {/* High Urgency */}
          <div className="neu-card p-5 sm:p-6 rounded-3xl">
            <div className="text-xs font-bold text-rose-500 uppercase tracking-wider">Critical Urgency</div>
            <div className="font-syne text-4xl sm:text-5xl font-bold text-rose-500 my-1">
              {formatTwoDigit(highPriorityOpen.length)}
            </div>
            <div className="text-xs text-slate-400">Immediate response required</div>
          </div>

          {/* Pending */}
          <div className="neu-card p-5 sm:p-6 rounded-3xl">
            <div className="text-xs font-bold text-amber-400 uppercase tracking-wider">Pending Action</div>
            <div className="font-syne text-4xl sm:text-5xl font-bold text-amber-400 my-1">
              {formatTwoDigit(pendingCount)}
            </div>
            <div className="text-xs text-slate-400">Awaiting inspection</div>
          </div>

          {/* In Progress */}
          <div className="neu-card p-5 sm:p-6 rounded-3xl">
            <div className="text-xs font-bold text-blue-400 uppercase tracking-wider">In Progress</div>
            <div className="font-syne text-4xl sm:text-5xl font-bold text-blue-400 my-1">
              {formatTwoDigit(inProgressCount)}
            </div>
            <div className="text-xs text-slate-400">Technicians assigned</div>
          </div>

          {/* Resolved */}
          <div className="neu-card p-5 sm:p-6 rounded-3xl">
            <div className="text-xs font-bold text-emerald-400 uppercase tracking-wider">Resolved Today</div>
            <div className="font-syne text-4xl sm:text-5xl font-bold text-emerald-400 my-1">
              {formatTwoDigit(resolvedCount)}
            </div>
            <div className="text-xs text-slate-400">Completed successfully</div>
          </div>
        </div>

        {/* Live Urgent Issues Queue */}
        <div className="neu-card p-6 rounded-3xl space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-white/10">
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-400" />
              <h3 className="font-syne text-base font-bold text-white tracking-wide">
                Active Hostel Tickets Queue ({urgentList.length})
              </h3>
            </div>
            <span className="text-xs text-slate-400">Sorted by urgency</span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 max-h-[560px] overflow-y-auto pr-1">
            {urgentList.length > 0 ? (
              urgentList.map((item) => (
                <article
                  key={item.id}
                  className={`neu-card min-w-0 px-4 py-3 rounded-2xl flex flex-col gap-2 ${
                    item.priority === 'High'
                      ? 'border border-rose-500/40 bg-rose-950/20'
                      : ''
                  }`}
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="mr-auto">
                      <CategoryBadge category={tvCategories.has(item.category) ? item.category : 'Other'} />
                    </span>
                    <PriorityBadge priority={item.priority} />
                    <StatusBadge status={item.status} />
                  </div>

                  <h4 dir="auto" className="text-lg font-bold leading-snug text-white [overflow-wrap:anywhere]">
                    {displayText(item.title) || 'Untitled complaint'}
                  </h4>

                  <div className="mt-auto flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-white/10">
                    <span className="flex items-center gap-1.5 text-sm font-bold text-blue-300 min-w-0 [overflow-wrap:anywhere]">
                      <DoorOpen aria-hidden="true" className="w-4 h-4 shrink-0" />
                      {roomLabel(item.room)}
                    </span>
                    <span className="flex items-center gap-1.5 text-xs text-slate-300">
                      <CalendarDays aria-hidden="true" className="w-3.5 h-3.5 shrink-0" />
                      {item.createdAt || item.date ? 'Submitted ' + formatComplaintDate(item) : 'Date unavailable'}
                    </span>
                  </div>
                </article>
              ))
            ) : (
              <div className="col-span-full py-16 flex flex-col items-center justify-center text-center text-xs text-slate-400 gap-3">
                <span>No active or unresolved complaints at this time. All clear!</span>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Subtle Footer for Kiosk Operator */}
      <div className="pt-4 border-t border-white/10 flex flex-col sm:flex-row items-center justify-between gap-2 text-slate-400 text-xs">
        <div>
          HostelCare Digital Grievance System · TV Live Kiosk Screen
        </div>
        <div className="flex items-center gap-3">
          <span>Press <kbd className="px-1.5 py-0.5 neu-inset-sm rounded text-[10px] text-white">Esc</kbd> to {isFullscreen ? 'exit fullscreen' : 'sign out'}</span>
          {onExit && (
            <button
              onClick={onExit}
              className="text-slate-300 hover:text-white underline cursor-pointer"
            >
              Sign out
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
