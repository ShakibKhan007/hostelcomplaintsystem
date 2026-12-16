import React from 'react';
import { PageView, AuthUser, WardenUser } from '../types';
import {
  LayoutDashboard,
  ClipboardList,
  BookOpen,
  FilePlus2,
  Tv,
  UserCheck,
  UserCog,
  ShieldAlert,
  Users,
  Briefcase,
  Clock,
  Ban,
  Building2,
} from 'lucide-react';

interface SidebarProps {
  currentPage: PageView;
  onSelectPage: (page: PageView) => void;
  isOpen: boolean;
  onClose: () => void;
  currentUser: AuthUser | null;
  totalComplaints: number;
  pendingCount: number;
  pendingJoinRequestsCount?: number;
  blockedMembersCount?: number;
  isMobileView?: boolean;
}

export const Sidebar: React.FC<SidebarProps> = ({
  currentPage,
  onSelectPage,
  isOpen,
  onClose,
  currentUser,
  totalComplaints,
  pendingCount,
  pendingJoinRequestsCount = 0,
  blockedMembersCount = 0,
  isMobileView = false,
}) => {
  const isWarden = currentUser?.role === 'warden';
  const isChief = isWarden && (currentUser as WardenUser)?.level === 'chief';
  const isStudentApproved = !isWarden && (currentUser as any)?.approvalStatus === 'approved';

  const navItems = isWarden
    ? [
        {
          id: 'dashboard' as PageView,
          label: 'Dashboard',
          icon: LayoutDashboard,
          count: null,
        },
        {
          id: 'complaints' as PageView,
          label: 'Complaints',
          icon: ClipboardList,
          count: totalComplaints > 0 ? totalComplaints : null,
        },
        {
          id: 'register' as PageView,
          label: 'Register',
          icon: BookOpen,
          count: null,
        },
        {
          id: 'joinRequests' as PageView,
          label: 'Join Requests',
          icon: ShieldAlert,
          count: pendingJoinRequestsCount > 0 ? pendingJoinRequestsCount : null,
        },
        {
          id: 'studentsRoster' as PageView,
          label: 'Students',
          icon: Users,
          count: null,
        },
        {
          id: 'blockedMembers' as PageView,
          label: 'Blocked',
          icon: Ban,
          count: blockedMembersCount > 0 ? blockedMembersCount : null,
        },
        ...(isChief
          ? [
              {
                id: 'staffAdmin' as PageView,
                label: 'Staff',
                icon: Briefcase,
                count: null,
              },
            ]
          : []),
        {
          id: 'tv' as PageView,
          label: 'TV Monitor',
          icon: Tv,
          count: pendingCount > 0 ? pendingCount : null,
        },
        {
          id: 'profileSetup' as PageView,
          label: 'Settings',
          icon: UserCog,
          count: null,
        },
      ]
    : !isStudentApproved
    ? [
        {
          id: 'pendingReview' as PageView,
          label: 'Approval Status',
          icon: Clock,
          count: null,
        },
        {
          id: 'profileSetup' as PageView,
          label: 'Profile Details',
          icon: UserCog,
          count: null,
        },
      ]
    : [
        {
          id: 'submit' as PageView,
          label: 'Submit Complaint',
          icon: FilePlus2,
          count: null,
        },
        {
          id: 'studentPortal' as PageView,
          label: 'My Complaints',
          icon: Users,
          count: totalComplaints > 0 ? totalComplaints : null,
        },
        {
          id: 'profileSetup' as PageView,
          label: 'Profile & Room Setup',
          icon: UserCog,
          count: null,
        },
      ];

  const handleNavClick = (page: PageView) => {
    onSelectPage(page);
    onClose();
  };

  const healthWidthPercent =
    totalComplaints > 0
      ? Math.max(12, Math.round(((totalComplaints - pendingCount) / totalComplaints) * 100))
      : 100;

  return (
    <>
      {/* Mobile Backdrop */}
      {isOpen && (
        <div
          onClick={onClose}
          className={`${
            isMobileView ? 'absolute' : 'fixed lg:hidden'
          } inset-0 bg-[#15100C]/65 z-30 transition-opacity`}
          aria-hidden="true"
        />
      )}

      {/* Desktop & Mobile Drawer Sidebar */}
      <aside
        className={`${
          isMobileView
            ? 'absolute top-0 bottom-0 left-0 z-40 w-64'
            : 'fixed top-0 bottom-0 left-0 z-40 w-64 lg:translate-x-0'
        } bg-[#E8DCC8] dark:bg-[#19130F] text-[#2B1D14] dark:text-[#F5EFE6] border-r border-[#A67C52]/20 dark:border-[#D9B382]/15 flex flex-col justify-between p-4 transition-transform duration-200 ease-in-out ${
          isOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div>
          {/* Brand Title */}
          <div className="px-2 flex items-center gap-3 mb-6 border-b border-[#A67C52]/20 dark:border-[#D9B382]/15 pb-4">
            <div className="w-10 h-10 neu-icon-well flex items-center justify-center text-[#A67C52] dark:text-[#D9B382] shrink-0">
              <Building2 className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="font-syne font-extrabold text-base leading-tight tracking-tight text-[#2B1D14] dark:text-[#F5EFE6] whitespace-nowrap">
                HostelCare
              </div>
              <div className="font-mono text-[9px] font-bold tracking-[0.18em] uppercase text-[#856A55] dark:text-[#9C8470] mt-0.5">
                SMART OPERATIONS
              </div>
            </div>
          </div>

          {/* Navigation Label */}
          <div className="px-3 mb-2.5 font-mono text-[10px] font-bold tracking-[0.16em] uppercase text-[#856A55] dark:text-[#9C8470]">
            NAVIGATION
          </div>

          {/* Navigation Links */}
          <nav aria-label="Main Navigation">
            <ul className="space-y-1.5">
              {navItems.map((item) => {
                const Icon = item.icon;
                const isActive = currentPage === item.id;
                return (
                  <li key={item.id}>
                    <button
                      id={`nav-${item.id}`}
                      onClick={() => handleNavClick(item.id)}
                      className={`w-full flex items-center justify-between px-3.5 py-2.5 text-xs sm:text-sm rounded-xl transition-all text-left cursor-pointer whitespace-nowrap ${
                        isActive
                          ? 'neu-btn font-bold text-[#5C4033] dark:text-[#D9B382] border-[#A67C52]/35 dark:border-[#D9B382]/25'
                          : 'text-[#5C4033] dark:text-[#D3C1AE] hover:bg-[#DFD0B8]/70 dark:hover:bg-[#201812] hover:text-[#2B1D14] dark:hover:text-[#F5EFE6] font-medium'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <Icon className="w-4 h-4 shrink-0" />
                        <span className="truncate">{item.label}</span>
                      </div>
                      {item.count !== null && (
                        <span
                          className={`font-mono text-[11px] font-bold w-5 h-5 rounded-full flex items-center justify-center tabular-nums neu-inset-sm ${
                            isActive
                              ? 'text-[#5C4033] dark:text-[#D9B382]'
                              : 'text-[#856A55] dark:text-[#9C8470]'
                          }`}
                        >
                          {item.count}
                        </span>
                      )}
                    </button>
                  </li>
                );
              })}
            </ul>
          </nav>
        </div>

        {/* Footer Dispatch Health Card */}
        {currentUser && (
          <div className="pt-3 border-t border-[#A67C52]/20 dark:border-[#D9B382]/15">
            <div className="neu-inset p-3.5 rounded-2xl text-xs space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono font-bold text-[#2B1D14] dark:text-[#F5EFE6] truncate">
                  {currentUser.name}
                </span>
                <span className="neu-inset-sm px-2 py-0.5 rounded-md font-mono text-[9px] font-bold uppercase tracking-wider text-[#A67C52] dark:text-[#D9B382] shrink-0">
                  {isWarden
                    ? (currentUser as WardenUser).level === 'staff'
                      ? 'STAFF'
                      : 'WARDEN'
                    : 'RESIDENT'}
                </span>
              </div>

              <div className="flex items-center justify-between text-[10px] font-mono">
                <span className="text-[#856A55] dark:text-[#9C8470] uppercase tracking-wider">
                  DISPATCH HEALTH
                </span>
                <span className="inline-flex items-center gap-1 font-bold text-emerald-600 dark:text-emerald-400">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                  ONLINE
                </span>
              </div>

              <div className="w-full h-1.5 rounded-full bg-[#DFD0B8] dark:bg-[#120D0A] overflow-hidden">
                <div
                  className="h-full bg-emerald-500 rounded-full transition-all duration-300"
                  style={{ width: `${healthWidthPercent}%` }}
                />
              </div>

              <div className="text-right font-mono text-[10px] text-[#856A55] dark:text-[#9C8470]">
                {pendingCount} open tickets
              </div>
            </div>
          </div>
        )}
      </aside>

      {/* Mobile Bottom Navigation Bar */}
      <nav
        aria-label="Mobile Navigation"
        className={`${
          isMobileView
            ? 'absolute bottom-0 left-0 right-0 z-20'
            : 'lg:hidden fixed bottom-0 left-0 right-0 z-20'
        } bg-[#E8DCC8] dark:bg-[#19130F] border-t border-[#A67C52]/25 dark:border-[#D9B382]/15 px-2 py-1.5 flex items-center justify-around`}
      >
        {isWarden ? (
          <>
            <button
              onClick={() => onSelectPage('dashboard')}
              className={`flex flex-col items-center py-1 px-3 text-xs rounded-xl transition-colors cursor-pointer ${
                currentPage === 'dashboard'
                  ? 'text-[#5C4033] dark:text-[#D9B382] font-bold'
                  : 'text-[#856A55] dark:text-[#9C8470]'
              }`}
            >
              <LayoutDashboard className="w-4 h-4 mb-0.5" />
              <span className="text-[11px]">Dashboard</span>
            </button>

            <button
              onClick={() => onSelectPage('complaints')}
              className={`flex flex-col items-center py-1 px-3 text-xs rounded-xl transition-colors cursor-pointer ${
                currentPage === 'complaints'
                  ? 'text-[#5C4033] dark:text-[#D9B382] font-bold'
                  : 'text-[#856A55] dark:text-[#9C8470]'
              }`}
            >
              <ClipboardList className="w-4 h-4 mb-0.5" />
              <span className="text-[11px]">Complaints</span>
            </button>

            <button
              onClick={() => onSelectPage('register')}
              className={`flex flex-col items-center py-1 px-3 text-xs rounded-xl transition-colors cursor-pointer ${
                currentPage === 'register'
                  ? 'text-[#5C4033] dark:text-[#D9B382] font-bold'
                  : 'text-[#856A55] dark:text-[#9C8470]'
              }`}
            >
              <BookOpen className="w-4 h-4 mb-0.5" />
              <span className="text-[11px]">Register</span>
            </button>

            <button
              onClick={() => onSelectPage('tv')}
              className={`flex flex-col items-center py-1 px-3 text-xs rounded-xl transition-colors cursor-pointer ${
                currentPage === 'tv'
                  ? 'text-[#5C4033] dark:text-[#D9B382] font-bold'
                  : 'text-[#856A55] dark:text-[#9C8470]'
              }`}
            >
              <Tv className="w-4 h-4 mb-0.5" />
              <span className="text-[11px]">TV</span>
            </button>

            <button
              onClick={() => onSelectPage('profileSetup')}
              className={`flex flex-col items-center py-1 px-3 text-xs rounded-xl transition-colors cursor-pointer ${
                currentPage === 'profileSetup'
                  ? 'text-[#5C4033] dark:text-[#D9B382] font-bold'
                  : 'text-[#856A55] dark:text-[#9C8470]'
              }`}
            >
              <UserCog className="w-4 h-4 mb-0.5" />
              <span className="text-[11px]">Settings</span>
            </button>
          </>
        ) : !isStudentApproved ? (
          <>
            <button
              onClick={() => onSelectPage('pendingReview')}
              className={`flex flex-col items-center py-1 px-3 text-xs rounded-xl transition-colors cursor-pointer ${
                currentPage === 'pendingReview'
                  ? 'text-[#5C4033] dark:text-[#D9B382] font-bold'
                  : 'text-[#856A55] dark:text-[#9C8470]'
              }`}
            >
              <Clock className="w-4 h-4 mb-0.5" />
              <span className="text-[11px]">Status</span>
            </button>

            <button
              onClick={() => onSelectPage('profileSetup')}
              className={`flex flex-col items-center py-1 px-3 text-xs rounded-xl transition-colors cursor-pointer ${
                currentPage === 'profileSetup'
                  ? 'text-[#5C4033] dark:text-[#D9B382] font-bold'
                  : 'text-[#856A55] dark:text-[#9C8470]'
              }`}
            >
              <UserCog className="w-4 h-4 mb-0.5" />
              <span className="text-[11px]">Profile</span>
            </button>
          </>
        ) : (
          <>
            <button
              onClick={() => onSelectPage('submit')}
              className={`flex flex-col items-center py-1 px-3 text-xs rounded-xl transition-colors cursor-pointer ${
                currentPage === 'submit'
                  ? 'text-[#5C4033] dark:text-[#D9B382] font-bold'
                  : 'text-[#856A55] dark:text-[#9C8470]'
              }`}
            >
              <FilePlus2 className="w-4 h-4 mb-0.5" />
              <span className="text-[11px]">New Issue</span>
            </button>

            <button
              onClick={() => onSelectPage('studentPortal')}
              className={`flex flex-col items-center py-1 px-3 text-xs rounded-xl transition-colors cursor-pointer ${
                currentPage === 'studentPortal'
                  ? 'text-[#5C4033] dark:text-[#D9B382] font-bold'
                  : 'text-[#856A55] dark:text-[#9C8470]'
              }`}
            >
              <UserCheck className="w-4 h-4 mb-0.5" />
              <span className="text-[11px]">My Tickets</span>
            </button>

            <button
              onClick={() => onSelectPage('profileSetup')}
              className={`flex flex-col items-center py-1 px-3 text-xs rounded-xl transition-colors cursor-pointer ${
                currentPage === 'profileSetup'
                  ? 'text-[#5C4033] dark:text-[#D9B382] font-bold'
                  : 'text-[#856A55] dark:text-[#9C8470]'
              }`}
            >
              <UserCog className="w-4 h-4 mb-0.5" />
              <span className="text-[11px]">Profile</span>
            </button>
          </>
        )}
      </nav>
    </>
  );
};
