import { clearLegacyData, safeJoinCode } from './security';
import React, { useState, useEffect } from 'react';
import {
  Complaint,
  AuthUser,
  StudentUser,
  WardenUser,
  PageView,
  DeviceMode,
} from './types';
import { Header } from './components/Header';
import { Sidebar } from './components/Sidebar';
import { DashboardView } from './components/DashboardView';
import { ComplaintsView } from './components/ComplaintsView';
import { DigitalRegisterView } from './components/DigitalRegisterView';
import { SubmitComplaintView } from './components/SubmitComplaintView';
import { StudentPortalView } from './components/StudentPortalView';
import { TvDisplayView } from './components/TvDisplayView';
import { ManageComplaintModal } from './components/ManageComplaintModal';
import { ProfileSetupView } from './components/ProfileSetupView';
import { WardenStorage } from './components/WardenStorage';
import { StudentJoinRequestsView } from './components/StudentJoinRequestsView';
import { BlockStudentsView } from './components/BlockStudentsView';
import { StaffAdminView } from './components/StaffAdminView';
import { BlockedMembersView } from './components/BlockedMembersView';
import { RotateCodeModal } from './components/RotateCodeModal';
import { AuthModal } from './components/AuthModal';
import { CreateHostelBlockView } from './components/CreateHostelBlockView';
import { WardenVerificationView } from './components/WardenVerificationView';
import { StudentPendingApprovalView } from './components/StudentPendingApprovalView';
import { CheckCircle2, Maximize2, Smartphone, Tablet, Monitor } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { auth, db } from './firebase';
import { useBlockProfile } from './hooks/useBlockProfile';
import { renameBlock } from './services/blockNames';
import { signOut, onAuthStateChanged } from 'firebase/auth';
import { doc, onSnapshot } from 'firebase/firestore';
import {
  subscribeComplaints,
  createComplaintInDb,
  updateComplaintInDb,
  deleteComplaintInDb,
} from './services/complaintsService';
import {
  subscribeJoinRequests,
  subscribeBlockedStudents,
} from './services/wardenManagementService';
import {
  PendingWardenSetup,
  PendingWardenVerification,
  isInteractiveAuthInProgress,
  resolveAuthenticatedProfile,
} from './services/roleLockService';

function isTvRouteRequested(): boolean {
  try {
    const path = window.location.pathname.replace(/\/+$/, '').toLowerCase();
    const hash = window.location.hash.replace(/^#\/?/, '').replace(/\/+$/, '').toLowerCase();
    const params = new URLSearchParams(window.location.search);
    const pageParam = (params.get('page') || params.get('view') || params.get('mode') || '').toLowerCase();
    return (
      path === '/tv' ||
      path === '/kiosk' ||
      path.endsWith('/tv') ||
      path.endsWith('/kiosk') ||
      hash === 'tv' ||
      hash === 'kiosk' ||
      pageParam === 'tv' ||
      pageParam === 'kiosk' ||
      params.get('tv') === '1' ||
      params.get('tv') === 'true' ||
      params.get('kiosk') === '1' ||
      params.get('kiosk') === 'true'
    );
  } catch {
    return false;
  }
}

export default function App() {
  // Theme state
  const [darkMode, setDarkMode] = useState<boolean>(() => {
    const saved = localStorage.getItem('hostel_theme');
    if (saved) return saved === 'dark';
    return window.matchMedia('(prefers-color-scheme: dark)').matches;
  });

  useEffect(() => {
    if (darkMode) {
      document.documentElement.classList.add('dark');
      localStorage.setItem('hostel_theme', 'dark');
    } else {
      document.documentElement.classList.remove('dark');
      localStorage.setItem('hostel_theme', 'light');
    }
  }, [darkMode]);

  // Auth Loading state for persistent session verification
  const [isAuthLoading, setIsAuthLoading] = useState(true);

  // Current authenticated user (authoritatively resolved from Firebase Auth + /email_roles)
  const [account, setCurrentUser] = useState<AuthUser | null>(null);
  const currentUser = useBlockProfile(account);
  const [pendingWardenSetup, setPendingWardenSetup] = useState<PendingWardenSetup | null>(null);
  const [pendingWardenVerification, setPendingWardenVerification] =
    useState<PendingWardenVerification | null>(null);

  // Complaints state (kept in real-time sync with Firebase Firestore)
  const [complaints, setComplaints] = useState<Complaint[]>([]);
  const [syncedBlock, setSyncedBlock] = useState<string | null>(null);
  useEffect(clearLegacyData, []);

  // Device simulation mode ('auto', 'mobile', 'tablet', 'desktop')
  const [deviceMode, setDeviceMode] = useState<DeviceMode>('auto');

  // Navigation page (supports direct /tv or ?page=tv kiosk URLs)
  const [currentPage, setCurrentPage] = useState<PageView>(() =>
    isTvRouteRequested() ? 'tv' : 'submit'
  );

  // Sidebar toggle for mobile/tablet
  const [sidebarOpen, setSidebarOpen] = useState(false);

  // Selected complaint for modal
  const [selectedComplaint, setSelectedComplaint] = useState<Complaint | null>(null);

  // Notification Toast
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Warden Join Requests & blocked members
  const [pendingJoinRequestsCount, setPendingJoinRequestsCount] = useState(0);
  const [blockedMembersCount, setBlockedMembersCount] = useState(0);
  const [isRotateCodeModalOpen, setIsRotateCodeModalOpen] = useState(false);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3500);
  };

  // Persistent Firebase Authentication Listener - Single authoritative source of truth
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      if (isInteractiveAuthInProgress()) {
        return;
      }

      if (firebaseUser) {
        try {
          let intendedRole: 'student' | 'warden' | undefined;
          let inviteCode: string | null = null;
          try {
            const storedRole = sessionStorage.getItem('pending_portal_role');
            if (storedRole === 'student' || storedRole === 'warden') {
              intendedRole = storedRole;
            }
            const urlCode = new URLSearchParams(window.location.search).get('joinCode');
            inviteCode = safeJoinCode(urlCode || sessionStorage.getItem('pending_join_code'));
          } catch {}

          const resolution = await resolveAuthenticatedProfile(firebaseUser, {
            intendedRole,
            inviteCode,
          });

          if (auth.currentUser?.uid !== firebaseUser.uid) return;
          if (resolution.status === 'needs_block_setup') {
            setPendingWardenVerification(null);
            setPendingWardenSetup(resolution.pendingWarden);
            setCurrentUser(null);
            setIsAuthLoading(false);
            return;
          }

          if (resolution.status === 'needs_warden_verification') {
            setPendingWardenSetup(null);
            setPendingWardenVerification(resolution.pendingVerification);
            setCurrentUser(null);
            setIsAuthLoading(false);
            return;
          }

          if (resolution.status === 'error') {
            setPendingWardenSetup(null);
            setPendingWardenVerification(null);
            setCurrentUser(null);
            try {
              sessionStorage.removeItem('pending_portal_role');
              await signOut(auth);
            } catch {}
            setIsAuthLoading(false);
            return;
          }

          const profile = resolution.profile;
          setPendingWardenSetup(null);
          setPendingWardenVerification(null);
          setCurrentUser(profile);
          try {
            sessionStorage.removeItem('pending_portal_role');
          } catch {}

          if (resolution.status === 'redirect') {
            showToast(resolution.redirectNotice);
          }

          if (profile.role === 'warden') {
            setCurrentPage(isTvRouteRequested() ? 'tv' : 'dashboard');
          } else if (!profile.profileCompleted || profile.room === 'Unassigned') {
            setCurrentPage('profileSetup');
          } else if (profile.approvalStatus !== 'approved') {
            setCurrentPage('pendingReview');
          } else {
            setCurrentPage('submit');
          }
        } catch (e) {
          console.warn('Error loading user profile on auth change:', e);
          setCurrentUser(null);
        }
      } else {
        setPendingWardenSetup(null);
        setPendingWardenVerification(null);
        setSelectedComplaint(null);
        setComplaints([]);
        setCurrentUser(null);
      }
      setIsAuthLoading(false);
    });

    return () => unsubscribe();
  }, []);

  // Real-time synchronization of student approval status from Firestore
  useEffect(() => {
    if (isAuthLoading || !currentUser?.id || currentUser.role !== 'student') return;

    const userRef = doc(db, 'users', currentUser.id);
    const unsub = onSnapshot(
      userRef,
      (snap) => {
        if (snap.exists()) {
          const data = snap.data();
          if (
            data.approvalStatus &&
            data.approvalStatus !== (currentUser as StudentUser).approvalStatus
          ) {
            const updated = { ...currentUser, ...data, id: currentUser.id, role: 'student' } as StudentUser;
            setCurrentUser(updated);

            if (data.approvalStatus === 'approved') {
              setCurrentPage('submit');
              showToast('🎉 Warden approved your join request! You can now submit maintenance tickets.');
            } else if (data.approvalStatus === 'blocked') {
              setCurrentPage('pendingReview');
              showToast('Your account is restricted by the hostel administration.');
            } else if (data.approvalStatus === 'rejected') {
              setCurrentPage('pendingReview');
              showToast('Your join request was declined by the hostel warden.');
            }
          }
        }
      },
      (err) => {
        console.warn('Real-time student status listener warning:', err);
      }
    );

    return () => unsub();
  }, [currentUser?.id, currentUser?.role]);

  // Strict role & approval security: Ensure students only access pages permitted for their status
  useEffect(() => {
    if (currentUser) {
      if (currentPage === 'profileSetup') {
        return; // Profile setup is universally accessible
      }
      if (currentUser.role === 'student') {
        const isApproved = currentUser.approvalStatus === 'approved';
        if (!isApproved) {
          // If not approved yet, lock them exclusively to pendingReview
          if (currentPage !== 'pendingReview') {
            setCurrentPage('pendingReview');
          }
        } else {
          // Once approved, wardens-only pages or pendingReview redirects to submit
          if (['dashboard', 'complaints', 'register', 'tv', 'joinRequests', 'studentsRoster', 'staffAdmin', 'blockedMembers', 'pendingReview'].includes(currentPage)) {
            setCurrentPage('submit');
          }
        }
      } else if (currentUser.role === 'warden') {
        if (['submit', 'studentPortal', 'pendingReview'].includes(currentPage)) {
          setCurrentPage('dashboard');
        } else if (
          currentUser.level !== 'chief' &&
          ['joinRequests', 'staffAdmin', 'blockedMembers'].includes(currentPage)
        ) {
          setCurrentPage('dashboard');
        }
      }
    }
  }, [currentUser, currentPage]);

  // Real-time synchronization of student join requests and blocked members for wardens
  useEffect(() => {
    if (isAuthLoading) return;
    if (currentUser?.role === 'warden' && currentUser.blockId) {
      const unsubRequests = subscribeJoinRequests(currentUser.blockId, (requests) => {
        const pending = requests.filter((r) => r.status === 'pending').length;
        setPendingJoinRequestsCount(pending);
      });
      const unsubBlocked = subscribeBlockedStudents(currentUser.blockId, (blocked) => {
        setBlockedMembersCount(blocked.length);
      });
      return () => {
        unsubRequests();
        unsubBlocked();
      };
    } else {
      setPendingJoinRequestsCount(0);
      setBlockedMembersCount(0);
    }
  }, [currentUser?.role, currentUser?.blockId, isAuthLoading]);

  // Real-time synchronization with Firebase Firestore (Runs only when session is verified)
  useEffect(() => {
    setSyncedBlock(null);
    if (isAuthLoading) return;
    if (!account) {
      setComplaints([]);
      return;
    }

    const unsubscribe = subscribeComplaints(
      account,
      (firestoreComplaints) => {
        if (Array.isArray(firestoreComplaints)) {
          // Double safeguard: students only ever hold their own tickets in state
          if (account.role === 'student') {
            setComplaints(firestoreComplaints.filter((c) => c.studentId === account.id));
          } else {
            setComplaints(firestoreComplaints);
            setSyncedBlock(account.blockId ?? null);
          }
        }
      },
      (err) => {
        setSyncedBlock(null);
        setComplaints([]);
        setSelectedComplaint(null);
        if (err.message.includes('permission-denied')) void signOut(auth);
      }
    );

    return () => unsubscribe();
  }, [account, isAuthLoading]);

  // Auth Handlers
  const handleLoginSuccess = (user: AuthUser, redirectNotice?: string) => {
    setPendingWardenSetup(null);
    setPendingWardenVerification(null);
    setCurrentUser(user);
    try {
      sessionStorage.removeItem('pending_portal_role');
    } catch {}
    if (!user.profileCompleted || (user.role === 'student' && user.room === 'Unassigned')) {
      setCurrentPage('profileSetup');
      showToast(redirectNotice || `Welcome ${user.name}! Please set up your profile.`);
    } else if (user.role === 'student') {
      if ((user as StudentUser).approvalStatus !== 'approved') {
        setCurrentPage('pendingReview');
        showToast(redirectNotice || `Welcome ${user.name}. Your join request is under preview.`);
      } else {
        setCurrentPage('submit');
        showToast(redirectNotice || `Welcome back, ${user.name}`);
      }
    } else {
      setCurrentPage(isTvRouteRequested() ? 'tv' : 'dashboard');
      showToast(redirectNotice || `Welcome back, ${user.name}`);
    }
  };

  const handleLogout = async () => {
    try {
      await signOut(auth);
    } catch {
      // Clear the view even when the browser cannot persist a sign-out.
      setSelectedComplaint(null);
      setComplaints([]);
      setCurrentUser(null);
      showToast('Sign-out failed. Clear site data on this device before leaving.');
      return;
    }
    try {
      sessionStorage.removeItem('pending_portal_role');
      sessionStorage.removeItem('pending_join_code');
    } catch {}
    setPendingWardenSetup(null);
    setPendingWardenVerification(null);
    setCurrentUser(null);
    setSelectedComplaint(null);
    setComplaints([]);
    showToast('Signed out successfully.');
  };

  // Complaint CRUD Operations with Ownership & Security Checks
  const handleAddComplaint = async (newComplaint: Complaint, photoData?: string) => {
    const studentUid = auth.currentUser?.uid || currentUser?.id;
    if (!studentUid) {
      const msg = 'Authentication error: You must be signed in to log a complaint.';
      showToast(msg);
      throw new Error(msg);
    }

    if (currentUser?.role === 'warden') {
      const msg = 'Access restricted: Wardens cannot submit complaints.';
      showToast(msg);
      throw new Error(msg);
    }

    if (currentUser?.role === 'student' && currentUser.approvalStatus !== 'approved') {
      const msg =
        'Access restricted: Your join request is under preview. Please wait for warden approval.';
      showToast(msg);
      throw new Error(msg);
    }

    // Always strictly derive studentId from authenticated user
    const securedComplaint: Complaint = {
      ...newComplaint,
      studentId: studentUid,
      status: 'New',
    };

    try {
      await createComplaintInDb(securedComplaint, photoData);
      setComplaints((prev) => [securedComplaint, ...prev.filter((c) => c.id !== securedComplaint.id)]);
      showToast(`Ticket ${securedComplaint.id} saved to Cloud Database!`);
    } catch (err: any) {
      console.error('Failed to submit complaint:', err);
      if (err.message?.includes('permission-denied') || err.message?.includes('PERMISSION_DENIED')) {
        showToast('Check your approval and wait 10 seconds between tickets.');
      } else {
        showToast('Failed to record complaint in database.');
      }
      throw err;
    }
  };

  const handleUpdateComplaint = async (updated: Complaint) => {
    try {
      await updateComplaintInDb(updated);
      setComplaints((prev) => prev.map((c) => (c.id === updated.id ? updated : c)));
      showToast(`Ticket ${updated.id} updated in Cloud Database!`);
    } catch (err: any) {
      console.error('Failed to update complaint:', err);
      if (err.message?.includes('permission-denied') || err.message?.includes('PERMISSION_DENIED')) {
        showToast('Permission denied: Only hostel wardens can update complaint statuses or records.');
      } else {
        showToast('Failed to update ticket.');
      }
    }
  };

  const handleDeleteComplaint = async (id: string) => {
    if (currentUser?.role !== 'warden' || currentUser.level !== 'chief') {
      showToast('Permission denied: Only the Chief Warden can delete complaints.');
      return;
    }

    try {
      await deleteComplaintInDb(id);
      setComplaints((prev) => prev.filter((c) => c.id !== id));
      showToast(`Ticket ${id} removed from Cloud Database.`);
    } catch (err: any) {
      console.error('Failed to delete complaint:', err);
      if (err.message?.includes('permission-denied') || err.message?.includes('PERMISSION_DENIED')) {
        showToast('Permission denied: Only the Chief Warden can delete records.');
      } else {
        showToast('Failed to delete ticket.');
      }
    }
  };

  const handleClearAllComplaints = async () => {
    if (currentUser?.role !== 'warden' || currentUser.level !== 'chief') {
      showToast('Permission denied: Only the Chief Warden can clear records.');
      return;
    }

    const failed: Complaint[] = [];
    for (const item of complaints) {
      try {
        await deleteComplaintInDb(item.id);
      } catch {
        failed.push(item);
      }
    }
    showToast(failed.length ? `${failed.length} complaints could not be deleted. Please retry.` : 'All complaints cleared.');
  };

  // Loading state while verifying authentication session
  if (isAuthLoading) {
    return (
      <div className="min-h-screen bg-[#F5EFE6] dark:bg-[#15100C] text-[#2B1D14] dark:text-[#F5EFE6] flex flex-col items-center justify-center p-4 transition-colors duration-300">
        <div className="flex flex-col items-center gap-3">
          <div className="w-8 h-8 border-2 border-[#5C4033] dark:border-[#D9B382] border-t-transparent animate-spin rounded-full" />
          <div className="font-mono text-xs uppercase tracking-widest text-[#5C4033] dark:text-[#D9B382] font-bold">
            Verifying Hostel Portal Session...
          </div>
        </div>
      </div>
    );
  }

  // If user is logged out (or awaiting first-time Master Code verification / block setup)
  if (!currentUser) {
    if (pendingWardenVerification) {
      return (
        <WardenVerificationView
          pendingVerification={pendingWardenVerification}
          onVerified={(warden) =>
            handleLoginSuccess(
              warden,
              'Warden Master Code verified. Your Google account is now permanently linked.'
            )
          }
          onCancelSignOut={() => handleLogout()}
          darkMode={darkMode}
          onToggleTheme={() => setDarkMode((prev) => !prev)}
        />
      );
    }

    if (pendingWardenSetup) {
      return (
        <CreateHostelBlockView
          pendingWarden={pendingWardenSetup}
          onBlockCreated={(warden) =>
            handleLoginSuccess(
              warden,
              'Hostel block created and linked to your Chief Warden account.'
            )
          }
          onCancelSignOut={() => handleLogout()}
          darkMode={darkMode}
          onToggleTheme={() => setDarkMode((prev) => !prev)}
        />
      );
    }

    return (
      <div className="min-h-screen bg-[#F5EFE6] dark:bg-[#15100C] transition-colors duration-300">
        <AuthModal
          onLoginSuccess={handleLoginSuccess}
          onNeedsBlockSetup={(pending) => {
            setPendingWardenVerification(null);
            setPendingWardenSetup(pending);
          }}
          onNeedsWardenVerification={(pending) => {
            setPendingWardenSetup(null);
            setPendingWardenVerification(pending);
          }}
          darkMode={darkMode}
          onToggleTheme={() => setDarkMode((prev) => !prev)}
        />
      </div>
    );
  }

  const isWarden = currentUser.role === 'warden';
  const isChief = isWarden && (currentUser as WardenUser).level === 'chief';
  const handleRenameBlock = currentUser.role === 'warden' && currentUser.level === 'chief'
    ? async (name: string) => {
        await renameBlock(db, currentUser, name);
        if (auth.currentUser?.uid === currentUser.id) showToast('Block name updated.');
      }
    : undefined;

  const getPageTitle = () => {
    switch (currentPage) {
      case 'dashboard':
        return 'Warden Dashboard';
      case 'joinRequests':
        return 'Student Join Requests & Verification';
      case 'studentsRoster':
        return 'Block Students Directory';
      case 'staffAdmin':
        return 'Staff Administration';
      case 'blockedMembers':
        return 'Blocked Members Directory';
      case 'studentPortal':
        return 'Student Service Portal';
      case 'complaints':
        return 'Hostel Complaints Directory';
      case 'register':
        return 'Digital Complaint Register';
      case 'submit':
        return 'Submit Maintenance Issue';
      case 'tv':
        return 'TV / Kiosk Live Monitor';
      case 'profileSetup':
        return currentUser.role === 'warden' ? 'Settings' : 'Profile & Account Setup';
      case 'pendingReview':
        return 'Request Under Preview';
    }
  };

  const pendingCount = complaints.filter(
    (c) => c.status === 'Pending' || c.status === 'New'
  ).length;

  return (
    <div className="min-h-screen bg-[#F5EFE6] dark:bg-[#15100C] text-[#2B1D14] dark:text-[#F5EFE6] flex flex-col font-sans transition-colors duration-300">
      {/* Toast Notification */}
      <AnimatePresence>
        {toastMessage && (
          <motion.div
            initial={{ opacity: 0, y: -20, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -20, scale: 0.95 }}
            className="fixed top-4 right-4 z-50 flex items-center gap-2.5 px-5 py-3 neu-card rounded-2xl shadow-2xl text-xs font-bold text-slate-800 dark:text-white"
          >
            <CheckCircle2 className="w-4 h-4 text-emerald-500" />
            <span>{toastMessage}</span>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Device Mode Simulator Top Toolbar (Visible when not in full auto mode and not in live TV monitor) */}
      {deviceMode !== 'auto' && currentPage !== 'tv' && (
        <div className="neu-card mx-4 mt-3 py-2 px-4 rounded-2xl flex flex-wrap items-center justify-between gap-3 text-xs z-50 sticky top-3 shadow-md">
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse shrink-0" />
            <span className="font-bold tracking-wider uppercase text-slate-700 dark:text-slate-200">
              Simulating: {deviceMode} View
            </span>
            <span className="text-slate-400 text-[11px] hidden sm:inline">
              ({deviceMode === 'mobile' ? '390 × 844 px' : deviceMode === 'tablet' ? '768 × 900 px' : '1080 px desktop'})
            </span>
          </div>

          <div className="flex items-center gap-1.5 neu-inset p-1 rounded-xl relative">
            {(
              [
                { id: 'auto', label: 'Auto (Full View)', icon: Maximize2 },
                { id: 'mobile', label: 'Mobile', icon: Smartphone },
                { id: 'tablet', label: 'Tablet', icon: Tablet },
                { id: 'desktop', label: 'Desktop', icon: Monitor },
              ] as const
            ).map((item) => {
              const Icon = item.icon;
              const isActive = deviceMode === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => setDeviceMode(item.id)}
                  className={`relative z-10 px-3 py-1.5 text-xs rounded-lg flex items-center gap-1.5 transition-colors cursor-pointer ${
                    isActive
                      ? 'text-blue-600 dark:text-blue-400 font-bold'
                      : 'text-slate-500 hover:text-slate-800 dark:hover:text-white'
                  }`}
                >
                  {isActive && (
                    <motion.div
                      layoutId="activeDeviceModePill"
                      className="absolute inset-0 neu-btn rounded-lg -z-10 shadow-xs"
                      transition={{ type: 'spring', stiffness: 450, damping: 35 }}
                    />
                  )}
                  <Icon className="w-3.5 h-3.5" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Main Layout Container with Device Mode Container wrapper */}
      <div
        className={`w-full transition-all duration-300 mx-auto ${
          currentPage === 'tv'
            ? 'w-full min-h-screen bg-[#15100C]'
            : deviceMode === 'mobile'
            ? 'w-[390px] max-w-[calc(100vw-24px)] h-[844px] max-h-[calc(100vh-80px)] my-4 shadow-2xl border-[8px] border-[#E8DCC8] dark:border-[#201812] rounded-[36px] overflow-hidden flex flex-col relative bg-[#F5EFE6] dark:bg-[#15100C]'
            : deviceMode === 'tablet'
            ? 'w-[768px] max-w-[calc(100vw-24px)] h-[900px] max-h-[calc(100vh-80px)] my-4 shadow-2xl border-[8px] border-[#E8DCC8] dark:border-[#201812] rounded-[28px] overflow-hidden flex flex-col relative bg-[#F5EFE6] dark:bg-[#15100C]'
            : deviceMode === 'desktop'
            ? 'max-w-6xl my-6 shadow-2xl neu-card rounded-3xl overflow-hidden min-h-[760px]'
            : 'min-h-screen'
        }`}
      >
        {/* Device Notch Pill for simulated mobile */}
        {deviceMode === 'mobile' && currentPage !== 'tv' && (
          <div className="w-28 h-4 bg-[#1a1a1b] dark:bg-black rounded-full mx-auto mt-2 mb-1 shrink-0 z-50 pointer-events-none" />
        )}

        <div className={`relative flex flex-1 overflow-hidden ${deviceMode === 'mobile' || deviceMode === 'tablet' ? 'flex-col' : ''}`}>
          {/* Navigation Sidebar (Hidden when viewing live monitor) */}
          {currentPage !== 'tv' && (
            <Sidebar
              currentPage={currentPage}
              onSelectPage={(page) => {
                setCurrentPage(page);
                try {
                  if (page === 'tv') {
                    window.history.replaceState({}, '', './#tv');
                  } else if (isTvRouteRequested()) {
                    window.history.replaceState({}, '', './');
                  }
                } catch {}
              }}
              isOpen={sidebarOpen}
              onClose={() => setSidebarOpen(false)}
              currentUser={currentUser}
              totalComplaints={complaints.length}
              pendingCount={pendingCount}
              pendingJoinRequestsCount={pendingJoinRequestsCount}
              blockedMembersCount={blockedMembersCount}
              isMobileView={deviceMode === 'mobile' || deviceMode === 'tablet'}
            />
          )}

          {/* Main App Content Area */}
          <div
            className={`flex-1 flex flex-col min-w-0 ${
              currentPage === 'tv'
                ? 'w-full min-h-screen bg-[#15100C]'
                : deviceMode === 'mobile' || deviceMode === 'tablet'
                ? 'overflow-y-auto pb-20'
                : 'lg:ml-64 pb-16 lg:pb-0'
            }`}
          >
            {/* Header (Hidden when viewing live monitor) */}
            {currentPage !== 'tv' && (
              <Header
                currentUser={currentUser}
                onLogout={handleLogout}
                onOpenProfile={() => setCurrentPage('profileSetup')}
                onToggleSidebar={() => setSidebarOpen((prev) => !prev)}
                darkMode={darkMode}
                onToggleTheme={() => setDarkMode((prev) => !prev)}
                deviceMode={deviceMode}
                onSetDeviceMode={setDeviceMode}
                pageTitle={getPageTitle()}
                isMobileView={deviceMode === 'mobile' || deviceMode === 'tablet'}
              />
            )}

            {/* Page Views Container */}
            <main className={currentPage === 'tv' ? 'flex-1 w-full bg-[#15100C]' : 'flex-1 p-3.5 sm:p-6 md:p-8 max-w-7xl w-full mx-auto'}>
              <AnimatePresence mode="wait">
                <motion.div
                  key={currentPage}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  transition={{ duration: 0.18 }}
                >
                  {currentUser.role === 'warden' && currentUser.blockId &&
                    (currentPage === 'profileSetup' || currentPage === 'dashboard') && (
                      <WardenStorage
                        complaints={syncedBlock === currentUser.blockId ? complaints : null}
                        openSettings={currentPage === 'dashboard' ? () => setCurrentPage('profileSetup') : undefined}
                      />
                  )}
                  {isWarden && currentPage === 'dashboard' && (
                    <DashboardView
                      complaints={complaints}
                      onSelectComplaint={(c) => setSelectedComplaint(c)}
                      onGoToComplaints={() => setCurrentPage('complaints')}
                      onGoToRegister={() => setCurrentPage('register')}
                      onClearAllComplaints={isChief ? handleClearAllComplaints : undefined}
                      isWarden={isWarden}
                      isChief={isChief}
                      currentUser={currentUser}
                      onRenameBlock={handleRenameBlock}
                      onOpenRotateCodeModal={isChief ? () => setIsRotateCodeModalOpen(true) : undefined}
                      onGoToJoinRequests={isChief ? () => setCurrentPage('joinRequests') : undefined}
                      onGoToStudentsRoster={() => setCurrentPage('studentsRoster')}
                      onGoToStaffAdmin={isChief ? () => setCurrentPage('staffAdmin') : undefined}
                      onGoToBlockedMembers={isChief ? () => setCurrentPage('blockedMembers') : undefined}
                      pendingJoinRequestsCount={pendingJoinRequestsCount}
                      blockedMembersCount={blockedMembersCount}
                    />
                  )}

                  {isChief && currentPage === 'joinRequests' && (
                    <StudentJoinRequestsView
                      warden={currentUser as WardenUser}
                      onOpenRotateCodeModal={() => setIsRotateCodeModalOpen(true)}
                      onGoToBlockedMembers={() => setCurrentPage('blockedMembers')}
                    />
                  )}

                  {isWarden && currentPage === 'studentsRoster' && (
                    <BlockStudentsView
                      warden={currentUser as WardenUser}
                      complaints={complaints}
                      onOpenJoinRequests={() => setCurrentPage('joinRequests')}
                      onGoToBlockedMembers={() => setCurrentPage('blockedMembers')}
                    />
                  )}

                  {isChief && currentPage === 'blockedMembers' && (
                    <BlockedMembersView
                      warden={currentUser as WardenUser}
                      onGoToJoinRequests={() => setCurrentPage('joinRequests')}
                      onGoToRoster={() => setCurrentPage('studentsRoster')}
                    />
                  )}

                  {isChief && currentPage === 'staffAdmin' && (
                    <StaffAdminView warden={currentUser as WardenUser} />
                  )}

                  {currentUser.role === 'student' && currentPage === 'pendingReview' && (
                    <StudentPendingApprovalView
                      currentUser={currentUser as StudentUser}
                      onEditProfile={() => setCurrentPage('profileSetup')}
                      onLogout={() => handleLogout()}
                      onRefreshProfile={(updated) => {
                        setCurrentUser(updated);
                        if (updated.approvalStatus === 'approved') {
                          setCurrentPage('submit');
                          showToast('🎉 Join request approved! Complaint portal is now open.');
                        }
                      }}
                    />
                  )}

                  {currentUser.role === 'student' && (currentUser as StudentUser).approvalStatus === 'approved' && currentPage === 'studentPortal' && (
                    <StudentPortalView
                      currentUser={currentUser as StudentUser}
                      complaints={complaints}
                      onSelectComplaint={(c) => {
                        if (isWarden || c.studentId === currentUser.id) {
                          setSelectedComplaint(c);
                        }
                      }}
                      onGoToSubmit={() => setCurrentPage('submit')}
                    />
                  )}

                  {isWarden && currentPage === 'complaints' && (
                    <ComplaintsView
                      complaints={complaints}
                      onSelectComplaint={(c) => setSelectedComplaint(c)}
                      isWarden={isWarden}
                    />
                  )}

                  {isWarden && currentPage === 'register' && (
                    <DigitalRegisterView
                      complaints={complaints}
                      onSelectComplaint={(c) => setSelectedComplaint(c)}
                      onClearAllComplaints={handleClearAllComplaints}
                    />
                  )}

                  {currentUser.role === 'student' && (currentUser as StudentUser).approvalStatus === 'approved' && currentPage === 'submit' && (
                    <SubmitComplaintView
                      currentUser={currentUser}
                      onSubmit={handleAddComplaint}
                      onGoToComplaints={() => setCurrentPage('studentPortal')}
                    />
                  )}

                  {isWarden && currentPage === 'tv' && (
                    <TvDisplayView
                      complaints={complaints}
                      onExit={() => {
                        try {
                          if (isTvRouteRequested()) {
                            window.history.replaceState({}, '', './');
                          }
                        } catch {}
                        void handleLogout();
                      }}
                    />
                  )}

                  {currentPage === 'profileSetup' && (
                    <ProfileSetupView
                      currentUser={currentUser}
                      onRenameBlock={handleRenameBlock}
                      onOpenRotateCodeModal={isChief ? () => setIsRotateCodeModalOpen(true) : undefined}
                      onProfileComplete={(updatedUser) => {
                        try {
                          sessionStorage.removeItem('pending_join_code');
                        } catch {}
                        setCurrentUser(updatedUser);
                        if (updatedUser.role === 'student') {
                          if (updatedUser.approvalStatus !== 'approved') {
                            setCurrentPage('pendingReview');
                            showToast('Join request submitted! Your request is under preview by the warden.');
                          } else {
                            setCurrentPage('submit');
                            showToast(`Profile updated! Welcome, ${updatedUser.name}`);
                          }
                        } else {
                          setCurrentPage('dashboard');
                          showToast(`Profile saved! Welcome, ${updatedUser.name}`);
                        }
                      }}
                      isEditingExisting={Boolean(currentUser.profileCompleted)}
                    />
                  )}
                </motion.div>
              </AnimatePresence>
            </main>
          </div>
        </div>

        {/* Home Indicator for simulated mobile */}
        {deviceMode === 'mobile' && (
          <div className="w-32 h-1 bg-[#1a1a1b]/40 dark:bg-white/40 rounded-full mx-auto my-1.5 shrink-0 pointer-events-none" />
        )}
      </div>

      {/* Rotate Code Modal for Chief Warden */}
      {isChief && (
        <RotateCodeModal
          isOpen={isRotateCodeModalOpen}
          onClose={() => setIsRotateCodeModalOpen(false)}
          warden={currentUser as WardenUser}
          onCodeUpdated={(newCode) => {
            setCurrentUser((prev) => (prev ? { ...prev, hostelCode: newCode } : prev));
            showToast(`Hostel Join Code updated to ${newCode}. Previous code invalidated.`);
          }}
        />
      )}

      {/* Detail / Management Modal - Only accessible for warden or student's own ticket */}
      <ManageComplaintModal
        complaint={
          selectedComplaint && (isWarden || selectedComplaint.studentId === currentUser.id)
            ? selectedComplaint
            : null
        }
        isOpen={
          !!selectedComplaint && (isWarden || selectedComplaint.studentId === currentUser.id)
        }
        onClose={() => setSelectedComplaint(null)}
        onUpdate={handleUpdateComplaint}
        onDelete={handleDeleteComplaint}
        isWarden={isWarden}
        isChief={isChief}
      />
    </div>
  );
}
