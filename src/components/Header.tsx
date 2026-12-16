import React, { useState, useEffect } from 'react';
import { AuthUser, DeviceMode, StudentUser, WardenUser } from '../types';
import {
  Menu,
  Sun,
  Moon,
  LogOut,
  User,
  Maximize2,
  Smartphone,
  Tablet,
  Monitor,
} from 'lucide-react';

interface HeaderProps {
  currentUser: AuthUser | null;
  onLogout: () => void;
  onOpenProfile?: () => void;
  onToggleSidebar: () => void;
  darkMode: boolean;
  onToggleTheme: () => void;
  deviceMode: DeviceMode;
  onSetDeviceMode: (mode: DeviceMode) => void;
  pageTitle: string;
  isMobileView?: boolean;
  onSwitchRole?: () => void;
}

function formatHeaderClock(date: Date): string {
  const day = String(date.getDate()).padStart(2, '0');
  const month = date.toLocaleString('en-US', { month: 'short' }).toUpperCase();
  const year = date.getFullYear();
  const time = date
    .toLocaleString('en-US', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    })
    .toUpperCase();
  return `${day} ${month} ${year} — ${time}`;
}

export const Header: React.FC<HeaderProps> = ({
  currentUser,
  onLogout,
  onOpenProfile,
  onToggleSidebar,
  darkMode,
  onToggleTheme,
  deviceMode,
  onSetDeviceMode,
  pageTitle,
  isMobileView = false,
}) => {
  const [clockLabel, setClockLabel] = useState(() => formatHeaderClock(new Date()));

  useEffect(() => {
    const timer = setInterval(() => {
      setClockLabel(formatHeaderClock(new Date()));
    }, 30000);
    return () => clearInterval(timer);
  }, []);

  const isWarden = currentUser?.role === 'warden';
  const student = currentUser && !isWarden ? (currentUser as StudentUser) : null;
  const warden = currentUser && isWarden ? (currentUser as WardenUser) : null;

  return (
    <header className="sticky top-0 z-20 bg-[#F5EFE6] dark:bg-[#15100C] border-b border-[#A67C52]/20 dark:border-[#D9B382]/15 px-4 sm:px-8 h-18 flex items-center justify-between gap-4">
      {/* Left section: menu toggle, live status kicker & page title */}
      <div className="flex items-center gap-3 min-w-0">
        <button
          id="mobile-menu-toggle"
          onClick={onToggleSidebar}
          aria-label="Toggle navigation menu"
          className={`${
            isMobileView ? 'flex' : 'flex lg:hidden'
          } neu-btn w-10 h-10 rounded-xl items-center justify-center text-[#5C4033] dark:text-[#D9B382] shrink-0 cursor-pointer`}
        >
          <Menu className="w-4 h-4 shrink-0" />
        </button>

        <div className="min-w-0">
          <div className="hidden sm:flex items-center gap-2.5 text-[10px] font-mono tracking-wider uppercase mb-0.5">
            <span className="inline-flex items-center gap-1.5 font-bold text-emerald-600 dark:text-emerald-400">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
              SYSTEM: ACTIVE
            </span>
            <span className="text-[#856A55] dark:text-[#9C8470]">{clockLabel}</span>
          </div>
          <h1 className="font-syne text-base sm:text-xl font-extrabold tracking-tight text-[#2B1D14] dark:text-[#F5EFE6] truncate">
            {pageTitle}
          </h1>
        </div>
      </div>

      {/* Right controls: Device preview bar, Theme, User Profile link, Sign Out */}
      <div className="flex items-center gap-2.5 shrink-0">
        {!isMobileView && (
          <div className="hidden xl:flex items-center gap-1 p-1 neu-inset rounded-xl">
            {(
              [
                { id: 'auto', label: 'Auto', icon: Maximize2 },
                { id: 'mobile', label: 'Mobile', icon: Smartphone },
                { id: 'tablet', label: 'Tablet', icon: Tablet },
                { id: 'desktop', label: 'Desktop', icon: Monitor },
              ] as const
            ).map((mode) => {
              const Icon = mode.icon;
              const isActive = deviceMode === mode.id;
              return (
                <button
                  key={mode.id}
                  type="button"
                  onClick={() => onSetDeviceMode(mode.id)}
                  className={`px-2.5 py-1.5 rounded-lg text-[11px] font-mono flex items-center gap-1.5 transition-all cursor-pointer whitespace-nowrap ${
                    isActive
                      ? 'neu-btn font-bold text-[#5C4033] dark:text-[#D9B382]'
                      : 'text-[#856A55] dark:text-[#9C8470] hover:text-[#2B1D14] dark:hover:text-[#F5EFE6]'
                  }`}
                >
                  <Icon className="w-3 h-3" />
                  <span>{mode.label}</span>
                </button>
              );
            })}
          </div>
        )}

        <button
          id="theme-toggle-btn"
          onClick={onToggleTheme}
          aria-label={darkMode ? 'Switch to light mode' : 'Switch to dark mode'}
          className="neu-btn w-9 h-9 rounded-xl flex items-center justify-center text-[#5C4033] dark:text-[#D9B382] cursor-pointer"
        >
          {darkMode ? (
            <Sun className="w-4 h-4 text-amber-400" />
          ) : (
            <Moon className="w-4 h-4" />
          )}
        </button>

        {currentUser && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onOpenProfile}
              title="Profile Settings"
              className="py-1.5 px-2.5 sm:px-3 rounded-xl neu-btn flex items-center gap-2.5 text-left cursor-pointer"
            >
              <div className="hidden sm:flex w-7 h-7 neu-inset-sm rounded-lg items-center justify-center text-[#5C4033] dark:text-[#D9B382] shrink-0">
                <User className="w-3.5 h-3.5" />
              </div>
              <div className="text-xs min-w-0">
                <div className="flex items-center gap-1.5">
                  <span className="font-bold text-[#2B1D14] dark:text-[#F5EFE6] truncate max-w-[125px]">
                    {currentUser.name}
                  </span>
                  <span className="hidden sm:inline-flex px-1.5 py-0.5 rounded-md neu-inset-sm font-mono text-[9px] font-bold uppercase tracking-wider text-[#A67C52] dark:text-[#D9B382]">
                    {isWarden ? 'WARDEN' : 'STUDENT'}
                  </span>
                </div>
                <div className="text-[11px] font-mono text-[#856A55] dark:text-[#9C8470] truncate">
                  {warden
                    ? `${warden.designation || 'Warden'}${warden.hostelCode ? ` · ${warden.hostelCode}` : ''}`
                    : student?.room
                    ? `Room ${student.room}${student.rollNo ? ` · ${student.rollNo}` : ''}`
                    : 'Resident'}
                </div>
              </div>
            </button>

            <button
              id="header-logout-btn"
              onClick={onLogout}
              title="Sign Out"
              aria-label="Sign Out"
              className="neu-btn w-9 h-9 rounded-xl text-[#5C4033] dark:text-[#D3C1AE] hover:text-rose-600 dark:hover:text-rose-400 flex items-center justify-center cursor-pointer shrink-0"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        )}
      </div>
    </header>
  );
};
