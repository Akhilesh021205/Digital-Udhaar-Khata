import React, { lazy, Suspense, useEffect } from 'react';
import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { ToastContainer } from 'react-toastify';
import 'react-toastify/dist/ReactToastify.css';
import { AuthProvider } from './context/AuthContext';
import { GoogleOAuthProvider } from '@react-oauth/google';
import { LanguageProvider } from './context/LanguageContext';
import { ThemeProvider } from './context/ThemeContext';
import { useAuth } from './hooks/useAuth';
import Layout from './components/Layout/Layout';
import Loader from './components/Common/Loader';
import { SecurityLockProvider } from './context/SecurityLockContext';
import { OfflineSyncProvider } from './context/OfflineSyncContext';
import { FamilyNotificationProvider } from './context/FamilyNotificationContext';
import { initSocket } from './services/socket';
import API from './api/axios';
import { isPrimaryOwner, hasPermission } from './utils/permissions';

import LandingPage from './pages/LandingPage';

// Lazy load non-landing routes to keep initial entry bundle ultralight
const LoginPage = lazy(() => import('./pages/LoginPage'));
const ForgotPasswordPage = lazy(() => import('./pages/ForgotPasswordPage'));
const ResetPasswordPage = lazy(() => import('./pages/ResetPasswordPage'));
const RegisterPage = lazy(() => import('./pages/RegisterPage'));
const DashboardPage = lazy(() => import('./pages/DashboardPage'));
const CustomersPage = lazy(() => import('./pages/CustomersPage'));
const CustomerDetailPage = lazy(() => import('./pages/CustomerDetailPage'));
const CashbookPage = lazy(() => import('./pages/CashbookPage'));
const RemindersPage = lazy(() => import('./pages/RemindersPage'));
const SettingsPage = lazy(() => import('./pages/SettingsPage'));
const PermanentHistoryPage = lazy(() => import('./pages/PermanentHistoryPage'));
const SecurityLockSetup = lazy(() => import('./pages/SecuritySetupPage'));
const BiometricDemoPage = lazy(() => import('./pages/BiometricDemoPage'));
const BlockchainPage = lazy(() => import('./pages/BlockchainPage'));
const PaymentCheckoutPage = lazy(() => import('./pages/PaymentCheckoutPage'));
const DisputesAndVerificationPage = lazy(() => import('./pages/DisputesAndVerificationPage'));
const FamilyAccessPage = lazy(() => import('./pages/FamilyAccessPage'));
const AcceptFamilyInvitePage = lazy(() => import('./pages/AcceptFamilyInvitePage'));

const PublicRoute = ({ children }) => {
  const { user, loading } = useAuth();
  if (loading) return <Loader fullPage />;
  return user ? <Navigate to="/dashboard" replace /> : children;
};

const SecuritySetupRoute = ({ children }) => {
  const { user, loading } = useAuth();
  if (loading) return <Loader fullPage />;
  if (!user) return <Navigate to="/login" replace />;
  if (user.hasPin) return <Navigate to="/dashboard" replace />;
  if (user.shopOwner) return <Navigate to="/dashboard" replace />;
  return children;
};

const PermissionRoute = ({ perm, children }) => {
  const { user, loading } = useAuth();
  if (loading) return <Loader fullPage />;
  if (!user) return <Navigate to="/login" replace />;
  if (!hasPermission(user, perm)) return <Navigate to="/dashboard" replace />;
  return children;
};

const PrimaryOwnerRoute = ({ children }) => {
  const { user, loading } = useAuth();
  if (loading) return <Loader fullPage />;
  if (!user) return <Navigate to="/login" replace />;
  if (!isPrimaryOwner(user)) return <Navigate to="/dashboard" replace />;
  return children;
};

// Persistent Authenticated App Layout - Keeps Sidebar, Nav, and Shell permanently mounted
const AuthenticatedLayout = () => {
  const { user, loading } = useAuth();

  if (loading) return <Loader fullPage />;

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  if (!user.hasPin) {
    return <Navigate to="/security-setup" replace />;
  }

  return <Layout />;
};

const AppRoutes = () => (
  <Routes>
    {/* Public Standalone Landing Page - ALWAYS rendered at root '/' */}
    <Route path="/" element={<LandingPage />} />

    {/* Public Standalone Auth Routes */}
    <Route path="/login" element={<PublicRoute><LoginPage /></PublicRoute>} />
    <Route path="/forgot-password" element={<PublicRoute><ForgotPasswordPage /></PublicRoute>} />
    <Route path="/reset-password" element={<ResetPasswordPage />} />
    <Route path="/reset-password/:token" element={<ResetPasswordPage />} />
    <Route path="/accept-family-invite" element={<AcceptFamilyInvitePage />} />
    <Route path="/register" element={<PublicRoute><RegisterPage /></PublicRoute>} />
    <Route path="/security-setup" element={<SecuritySetupRoute><SecurityLockSetup /></SecuritySetupRoute>} />
    <Route path="/biometric-demo" element={<BiometricDemoPage />} />
    <Route path="/pay/:customerId/:token" element={<PaymentCheckoutPage />} />
    <Route path="/pay/:customerId" element={<PaymentCheckoutPage />} />
    <Route path="/pay" element={<PaymentCheckoutPage />} />
    <Route path="/payment/:customerId/:token" element={<PaymentCheckoutPage />} />
    <Route path="/payment/:customerId" element={<PaymentCheckoutPage />} />
    <Route path="/payment" element={<PaymentCheckoutPage />} />

    {/* Persistent App Shell Layout - Sidebar & Navigation stay permanently mounted during navigation */}
    <Route element={<AuthenticatedLayout />}>
      <Route path="/dashboard" element={<DashboardPage />} />
      <Route path="/customers" element={<PermissionRoute perm="canViewCustomers"><CustomersPage /></PermissionRoute>} />
      <Route path="/customers/:id" element={<PermissionRoute perm="canViewCustomers"><CustomerDetailPage /></PermissionRoute>} />
      <Route path="/transactions" element={<Navigate to="/history" replace />} />
      <Route path="/cashbook" element={<PermissionRoute perm="canViewCustomers"><CashbookPage /></PermissionRoute>} />
      <Route path="/reminders" element={<PrimaryOwnerRoute><RemindersPage /></PrimaryOwnerRoute>} />
      <Route path="/settings" element={<SettingsPage />} />
      <Route path="/history" element={<PermissionRoute perm="canViewCustomers"><PermanentHistoryPage /></PermissionRoute>} />
      <Route path="/disputes" element={<PermissionRoute perm="canViewCustomers"><DisputesAndVerificationPage /></PermissionRoute>} />
      <Route path="/family" element={<PrimaryOwnerRoute><FamilyAccessPage /></PrimaryOwnerRoute>} />
      <Route path="/blockchain" element={<PrimaryOwnerRoute><BlockchainPage /></PrimaryOwnerRoute>} />
    </Route>

    <Route path="*" element={<Navigate to="/" replace />} />
  </Routes>
);

function App() {
  useEffect(() => {
    initSocket();

    // 1. Instant prefetch of primary page bundles so client navigation is 0ms
    const prefetchPages = () => {
      import('./pages/DashboardPage');
      import('./pages/CustomersPage');
      import('./pages/CashbookPage');
      import('./pages/PermanentHistoryPage');
      import('./pages/RemindersPage');
      import('./pages/SettingsPage');
      import('./pages/CustomerDetailPage');
    };

    if (typeof window !== 'undefined' && 'requestIdleCallback' in window) {
      window.requestIdleCallback(prefetchPages, { timeout: 1000 });
    } else {
      setTimeout(prefetchPages, 100);
    }

    // 2. Warm up Render backend and keep it awake during active session (every 8 mins)
    const keepAliveInterval = setInterval(() => {
      try {
        if (window.location.hostname !== 'localhost' && window.location.hostname !== '127.0.0.1') {
          fetch('https://digital-udhaar-khata.onrender.com/api/health', { mode: 'cors', cache: 'no-store' }).catch(() => {});
        }
      } catch (e) {}
    }, 8 * 60 * 1000);

    // 3. Prefetch core datasets in background for instant hydration (strictly matching user permissions)
    try {
      const storedUser = JSON.parse(localStorage.getItem('udhaar-user'));
      if (storedUser?.token) {
        if (hasPermission(storedUser, 'canViewCustomers') || hasPermission(storedUser, 'canViewAnalytics')) {
          API.get('/transactions/stats').catch(() => {});
        }
        if (hasPermission(storedUser, 'canViewCustomers')) {
          API.get('/customers?sort=balance-high').catch(() => {});
          API.get('/customers').catch(() => {});
          API.get('/cashbook', { params: { period: 'today' } }).catch(() => {});
          API.get('/history').catch(() => {});
        }
      }
    } catch (e) {
      // Safe fail
    }

    return () => clearInterval(keepAliveInterval);
  }, []);

  return (
    <BrowserRouter>
      <ThemeProvider>
        <AuthProvider>
            <LanguageProvider>
              <SecurityLockProvider>
                <OfflineSyncProvider>
                  <FamilyNotificationProvider>
                    <Suspense fallback={<Loader fullPage />}>
                      <AppRoutes />
                    </Suspense>
                    <ToastContainer
                      position="top-right"
                      autoClose={2500}
                      hideProgressBar
                      pauseOnHover={false}
                      pauseOnFocusLoss={false}
                      toastClassName="dark:bg-slate-800 dark:text-white font-medium text-xs rounded-xl shadow-lg border border-slate-200 dark:border-slate-700"
                    />
                  </FamilyNotificationProvider>
                </OfflineSyncProvider>
              </SecurityLockProvider>
            </LanguageProvider>
        </AuthProvider>
      </ThemeProvider>
    </BrowserRouter>
  );
}

export default App;
