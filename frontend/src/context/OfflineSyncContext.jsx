import { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { toast } from 'react-toastify';
import API, { clearApiCache } from '../api/axios';
import { getOfflineQueue, enqueueOfflineAction, removeOfflineAction } from '../utils/offlineQueue';

const OfflineSyncContext = createContext(null);

export const OfflineSyncProvider = ({ children }) => {
  const [isOnline, setIsOnline] = useState(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [pendingQueue, setPendingQueue] = useState(() => getOfflineQueue());
  const [isSyncing, setIsSyncing] = useState(false);

  const syncPendingQueue = useCallback(async () => {
    const current = getOfflineQueue();
    if (!navigator.onLine || current.length === 0 || isSyncing) return;

    setIsSyncing(true);
    let syncedCount = 0;

    for (const item of current) {
      try {
        if (item.kind === 'transaction') {
          await API.post('/transactions', item.payload);
        } else if (item.kind === 'customer') {
          await API.post('/customers', item.payload);
        }
        removeOfflineAction(item.localId);
        syncedCount += 1;
      } catch (err) {
        // Stop syncing if connectivity dropped again; drop item only on permanent 4xx validation error
        if (!err.response) {
          break;
        }
        if (err.response.status >= 400 && err.response.status < 500) {
          removeOfflineAction(item.localId);
        }
      }
    }

    const remaining = getOfflineQueue();
    setPendingQueue(remaining);
    setIsSyncing(false);

    if (syncedCount > 0) {
      clearApiCache();
      window.dispatchEvent(new CustomEvent('offline-sync-complete', { detail: { syncedCount } }));
      toast.success(`Offline Khata synced ${syncedCount} pending record${syncedCount > 1 ? 's' : ''}!`);
    }
  }, [isSyncing]);

  useEffect(() => {
    const handleOnline = () => {
      setIsOnline(true);
      toast.info('Back online! Syncing offline khata entries...');
      syncPendingQueue();
    };
    const handleOffline = () => {
      setIsOnline(false);
      toast.warn('You are offline. New entries will be saved locally & auto-synced later.');
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    // Attempt initial sync if online and items exist from previous session
    if (navigator.onLine && getOfflineQueue().length > 0) {
      syncPendingQueue();
    }

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [syncPendingQueue]);

  /**
   * Executes a transaction POST or stores it in the offline queue when offline/network error occurs.
   * Returns { offlineQueued: boolean, response?: any }
   */
  const submitTransactionSafely = async (payload, meta = {}) => {
    if (!navigator.onLine) {
      const queued = enqueueOfflineAction({
        kind: 'transaction',
        payload,
        label: meta.label || `₹${payload.amount} (${payload.type})`,
      });
      setPendingQueue(getOfflineQueue());
      return { offlineQueued: true, queued };
    }

    try {
      const res = await API.post('/transactions', payload);
      return { offlineQueued: false, response: res };
    } catch (err) {
      if (!err.response) {
        const queued = enqueueOfflineAction({
          kind: 'transaction',
          payload,
          label: meta.label || `₹${payload.amount} (${payload.type})`,
        });
        setPendingQueue(getOfflineQueue());
        return { offlineQueued: true, queued };
      }
      throw err;
    }
  };

  return (
    <OfflineSyncContext.Provider
      value={{
        isOnline,
        pendingQueue,
        isSyncing,
        syncPendingQueue,
        submitTransactionSafely,
      }}
    >
      {children}
    </OfflineSyncContext.Provider>
  );
};

export const useOfflineSync = () => {
  const ctx = useContext(OfflineSyncContext);
  if (!ctx) {
    return {
      isOnline: true,
      pendingQueue: [],
      isSyncing: false,
      syncPendingQueue: async () => {},
      submitTransactionSafely: async (payload) => {
        const res = await API.post('/transactions', payload);
        return { offlineQueued: false, response: res };
      },
    };
  }
  return ctx;
};

