import { useState, createContext, Suspense } from 'react';
import { Outlet } from 'react-router-dom';
import Sidebar from './Sidebar';
import MobileBottomNav from './MobileBottomNav';
import AIChatAssistant from '../AI/AIChatAssistant';
import { useOfflineSync } from '../../context/OfflineSyncContext';
import { useFamilyNotifications } from '../../context/FamilyNotificationContext';
import { useAuth } from '../../hooks/useAuth';
import { isPrimaryOwner } from '../../utils/permissions';
import { WifiOff, RefreshCw, UserCheck, CheckCircle2, XCircle } from 'lucide-react';

export const SidebarContext = createContext(null);

const PageSkeletonLoader = () => (
  <div className="w-full space-y-6 animate-pulse pt-2">
    {/* Header banner skeleton */}
    <div className="h-10 bg-slate-200/70 dark:bg-slate-800/60 rounded-2xl w-48 mb-6" />
    {/* Metric / highlight cards skeleton */}
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
      <div className="h-28 bg-slate-200/60 dark:bg-slate-800/50 rounded-2xl border border-slate-200/50 dark:border-slate-700/50" />
      <div className="h-28 bg-slate-200/60 dark:bg-slate-800/50 rounded-2xl border border-slate-200/50 dark:border-slate-700/50" />
      <div className="h-28 bg-slate-200/60 dark:bg-slate-800/50 rounded-2xl border border-slate-200/50 dark:border-slate-700/50" />
      <div className="h-28 bg-slate-200/60 dark:bg-slate-800/50 rounded-2xl border border-slate-200/50 dark:border-slate-700/50" />
    </div>
    {/* Content list / table skeleton */}
    <div className="h-64 bg-slate-200/60 dark:bg-slate-800/50 rounded-3xl border border-slate-200/50 dark:border-slate-700/50" />
  </div>
);

const Layout = ({ children }) => {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const { isOnline, pendingQueue, isSyncing, syncPendingQueue } = useOfflineSync();
  const { user } = useAuth();
  const isOwner = isPrimaryOwner(user);
  const { pendingApprovals, actingId, approveMember, rejectMember } = useFamilyNotifications();

  return (
    <SidebarContext.Provider value={[sidebarOpen, setSidebarOpen]}>
      <div className="min-h-screen udhaar-page-bg text-deep-navy">
        <Sidebar />
        <main className="pt-18 md:pl-64 min-h-screen transition-all duration-300">
          {/* Full-width responsive container with optimal edge spacing */}
          <div className="p-3 pb-24 sm:p-5 sm:pb-28 lg:p-6 lg:pb-10 w-full max-w-[1800px] mx-auto px-3 sm:px-6 lg:px-8 xl:px-10">
            {(!isOnline || pendingQueue.length > 0) && (
              <div className={`mb-4 rounded-2xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs font-bold border ${
                !isOnline
                  ? 'bg-amber-50 border-amber-300 text-amber-900 dark:bg-amber-950/40 dark:border-amber-800 dark:text-amber-200'
                  : 'bg-emerald-50 border-emerald-300 text-emerald-900 dark:bg-emerald-950/40 dark:border-emerald-800 dark:text-emerald-200'
              }`}>
                <div className="flex items-center gap-2">
                  <WifiOff className="w-4 h-4 shrink-0" />
                  <span>
                    {!isOnline
                      ? `Offline Khata Mode Active${pendingQueue.length > 0 ? ` • ${pendingQueue.length} entry queued for auto-sync` : ' • New entries saved locally'}`
                      : `${pendingQueue.length} offline entry pending sync`}
                  </span>
                </div>
                {isOnline && pendingQueue.length > 0 && (
                  <button
                    type="button"
                    disabled={isSyncing}
                    onClick={syncPendingQueue}
                    className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold cursor-pointer"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
                    <span>{isSyncing ? 'Syncing...' : 'Sync Now'}</span>
                  </button>
                )}
              </div>
            )}
            {isOwner && pendingApprovals.length > 0 && (
              <div className="mb-4 space-y-2">
                {pendingApprovals.map((reqMember) => (
                  <div
                    key={reqMember._id}
                    className="rounded-2xl px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs font-bold border bg-indigo-50/90 border-indigo-300 text-indigo-950 dark:bg-indigo-950/40 dark:border-indigo-800 dark:text-indigo-100 shadow-xs"
                  >
                    <div className="flex items-center gap-2.5 text-left">
                      <UserCheck className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
                      <span>
                        Join Request: <strong>{reqMember.name}</strong> ({reqMember.email}) verified their invite as <strong>{reqMember.familyRoleLabel || 'Family Member'}</strong>. Accept or reject access?
                      </span>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        disabled={actingId === reqMember._id}
                        onClick={() => approveMember(reqMember._id, reqMember.name)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold border-0 cursor-pointer transition disabled:opacity-50"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>{actingId === reqMember._id ? 'Saving...' : 'Accept & Join'}</span>
                      </button>
                      <button
                        type="button"
                        disabled={actingId === reqMember._id}
                        onClick={() => rejectMember(reqMember._id, reqMember.name)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-rose-300 dark:border-rose-800 text-rose-600 hover:bg-rose-50 text-[11px] font-bold cursor-pointer transition disabled:opacity-50"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        <span>Reject</span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
            <Suspense fallback={<PageSkeletonLoader />}>
              {children || <Outlet context={[sidebarOpen, setSidebarOpen]} />}
            </Suspense>
          </div>
        </main>
        {/* Mobile bottom navigation – hidden on lg+ */}
        <MobileBottomNav />
        <AIChatAssistant />
      </div>
    </SidebarContext.Provider>
  );
};

export default Layout;
