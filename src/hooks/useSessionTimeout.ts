import { useState, useEffect, useRef, useCallback } from 'react';

// 30 minutes in milliseconds
export const SESSION_TIMEOUT_MS = 30 * 60 * 1000;
// 2 minutes warning before logout
export const SESSION_WARNING_MS = 2 * 60 * 1000;
const STORAGE_KEY = 'hostel_last_activity';

interface UseSessionTimeoutOptions {
  enabled: boolean;
  onTimeout: () => void;
  timeoutMs?: number;
  warningMs?: number;
}

export function useSessionTimeout({
  enabled,
  onTimeout,
  timeoutMs = SESSION_TIMEOUT_MS,
  warningMs = SESSION_WARNING_MS,
}: UseSessionTimeoutOptions) {
  const [showWarning, setShowWarning] = useState(false);
  const [secondsRemaining, setSecondsRemaining] = useState(Math.floor(warningMs / 1000));
  
  const lastActivityRef = useRef<number>(Date.now());
  const throttleRef = useRef<number>(0);
  const onTimeoutRef = useRef(onTimeout);
  onTimeoutRef.current = onTimeout;

  // Initialize or reset activity
  const resetActivity = useCallback(() => {
    const now = Date.now();
    lastActivityRef.current = now;
    try {
      localStorage.setItem(STORAGE_KEY, String(now));
    } catch {
      // Ignore storage errors
    }
    setShowWarning(false);
    setSecondsRemaining(Math.floor(warningMs / 1000));
  }, [warningMs]);

  // Throttled activity updater for dom events
  const handleUserActivity = useCallback(() => {
    const now = Date.now();
    // Throttle activity updates to at most once every 3 seconds for performance
    if (now - throttleRef.current > 3000) {
      throttleRef.current = now;
      lastActivityRef.current = now;
      try {
        localStorage.setItem(STORAGE_KEY, String(now));
      } catch {
        // Ignore storage errors
      }
      if (showWarning) {
        setShowWarning(false);
      }
    }
  }, [showWarning]);

  // Set up activity event listeners and interval check
  useEffect(() => {
    if (!enabled) {
      setShowWarning(false);
      return;
    }

    // Sync from localStorage if available
    try {
      const savedActivity = localStorage.getItem(STORAGE_KEY);
      if (savedActivity) {
        const parsed = parseInt(savedActivity, 10);
        if (!isNaN(parsed) && parsed > 0) {
          lastActivityRef.current = parsed;
        }
      } else {
        const now = Date.now();
        lastActivityRef.current = now;
        localStorage.setItem(STORAGE_KEY, String(now));
      }
    } catch {
      lastActivityRef.current = Date.now();
    }

    // Listen for DOM events indicating activity
    const activityEvents = [
      'mousedown',
      'mousemove',
      'keydown',
      'touchstart',
      'scroll',
      'click',
      'wheel',
    ];

    activityEvents.forEach((evt) => {
      window.addEventListener(evt, handleUserActivity, { passive: true });
    });

    // Cross-tab synchronization via StorageEvent
    const handleStorageChange = (e: StorageEvent) => {
      if (e.key === STORAGE_KEY && e.newValue) {
        const updated = parseInt(e.newValue, 10);
        if (!isNaN(updated)) {
          lastActivityRef.current = updated;
          setShowWarning(false);
        }
      }
    };
    window.addEventListener('storage', handleStorageChange);

    // Check interval every 1 second
    const checkInterval = setInterval(() => {
      const now = Date.now();
      const timeSinceActivity = now - lastActivityRef.current;
      const timeLeft = timeoutMs - timeSinceActivity;

      if (timeLeft <= 0) {
        // Session has expired!
        setShowWarning(false);
        onTimeoutRef.current();
      } else if (timeLeft <= warningMs) {
        // Within warning threshold
        setShowWarning(true);
        setSecondsRemaining(Math.max(1, Math.ceil(timeLeft / 1000)));
      } else {
        setShowWarning(false);
      }
    }, 1000);

    // Check immediately when tab regains focus or visibility
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        const now = Date.now();
        // Read latest timestamp across tabs
        try {
          const stored = localStorage.getItem(STORAGE_KEY);
          if (stored) {
            const parsed = parseInt(stored, 10);
            if (!isNaN(parsed)) {
              lastActivityRef.current = Math.max(lastActivityRef.current, parsed);
            }
          }
        } catch {
          // Ignore
        }

        const elapsed = now - lastActivityRef.current;
        if (elapsed >= timeoutMs) {
          setShowWarning(false);
          onTimeoutRef.current();
        } else if (elapsed >= timeoutMs - warningMs) {
          setShowWarning(true);
          setSecondsRemaining(Math.max(1, Math.ceil((timeoutMs - elapsed) / 1000)));
        }
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('focus', handleVisibilityChange);

    return () => {
      activityEvents.forEach((evt) => {
        window.removeEventListener(evt, handleUserActivity);
      });
      window.removeEventListener('storage', handleStorageChange);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('focus', handleVisibilityChange);
      clearInterval(checkInterval);
    };
  }, [enabled, timeoutMs, warningMs, handleUserActivity]);

  return {
    showWarning,
    secondsRemaining,
    resetActivity,
  };
}
