import React, { createContext, useContext, useState, useEffect, lazy, Suspense } from 'react';
import { useLocation } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';

const SecurityLockScreen = lazy(() => import('../components/Security/SecurityLockScreen'));

const SecurityLockContext = createContext();

const INACTIVITY_TIMEOUT_MS = null; // Inactivity auto-lock disabled

export const SecurityLockProvider = ({ children }) => {
  const { user, loading } = useAuth();
  const [unlocked, setUnlocked] = useState(() => {
    return localStorage.getItem('udhaar-unlocked') === 'true';
  });

  const handleUnlock = () => {
    const now = Date.now().toString();
    localStorage.setItem('udhaar-unlocked', 'true');
    localStorage.setItem('udhaar-last-active', now);
    setUnlocked(true);
  };

  // Keep unlocked state synced with localStorage on auth update
  useEffect(() => {
    const isUnlocked = localStorage.getItem('udhaar-unlocked') === 'true';
    if (isUnlocked && !unlocked) {
      setUnlocked(true);
    }
  }, [user, unlocked]);

  // Lock the app when visibility becomes hidden (minimized, tab switch) only after 1 minute
  useEffect(() => {
    if (!user || !user.hasPin) return;

    const handleVisibilityChange = () => {
      const now = Date.now();
      if (document.visibilityState === 'hidden') {
        localStorage.setItem('udhaar-last-active', now.toString());
      } else if (document.visibilityState === 'visible') {
        const wasUnlocked = localStorage.getItem('udhaar-unlocked') === 'true';
        if (wasUnlocked) {
          const lastActiveRaw = localStorage.getItem('udhaar-last-active');
          if (!lastActiveRaw) {
            localStorage.setItem('udhaar-last-active', now.toString());
            return;
          }
          const lastActive = parseInt(lastActiveRaw, 10);
          if (!isNaN(lastActive) && (now - lastActive >= INACTIVITY_TIMEOUT_MS)) {
            setUnlocked(false);
            localStorage.setItem('udhaar-unlocked', 'false');
          } else {
            localStorage.setItem('udhaar-last-active', now.toString());
          }
        }
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [user]);

  // Reset unlocked state when user logs out
  useEffect(() => {
    if (!user) {
      setUnlocked(false);
      localStorage.removeItem('udhaar-unlocked');
      localStorage.removeItem('udhaar-last-active');
    }
  }, [user]);

  const location = useLocation();

  if (loading) {
    return null;
  }

  // Only lock protected app routes (Dashboard, Customers, Cashbook, History, Settings, Blockchain, etc.)
  // Never block the public Landing Page ('/') or auth/pay routes
  const isProtectedPath = Boolean(
    location.pathname.startsWith('/dashboard') ||
    location.pathname.startsWith('/customers') ||
    location.pathname.startsWith('/cashbook') ||
    location.pathname.startsWith('/reminders') ||
    location.pathname.startsWith('/settings') ||
    location.pathname.startsWith('/history') ||
    location.pathname.startsWith('/blockchain')
  );

  const isLocked = Boolean(user && user.hasPin && !unlocked && isProtectedPath);

  return (
    <SecurityLockContext.Provider value={{ unlocked, setUnlocked: handleUnlock }}>
      <div inert={isLocked ? "" : undefined} className={isLocked ? "select-none pointer-events-none" : ""}>
        {children}
      </div>
      {isLocked && (
        <Suspense fallback={null}>
          <SecurityLockScreen onUnlock={handleUnlock} />
        </Suspense>
      )}
    </SecurityLockContext.Provider>
  );
};

export const useSecurityLock = () => useContext(SecurityLockContext);
