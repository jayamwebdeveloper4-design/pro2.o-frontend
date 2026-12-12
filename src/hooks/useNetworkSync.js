import { useState, useEffect, useCallback, useRef } from 'react';
import { syncOfflineData } from '../services/syncService';
import { getPendingAttendance, getPendingTimesheets } from '../utils/offlineDb';

export function useNetworkSync() {
  const [isOnline, setIsOnline] = useState(navigator.onLine);
  const [pendingCount, setPendingCount] = useState(0);
  const [isSyncing, setIsSyncing] = useState(false);
  const isSyncingRef = useRef(false);

  const checkPending = useCallback(async () => {
    try {
      const [logs, timesheets] = await Promise.all([
        getPendingAttendance(),
        getPendingTimesheets()
      ]);
      setPendingCount((logs ? logs.length : 0) + (timesheets ? timesheets.length : 0));
    } catch (err) {
      console.error('Error fetching pending count:', err);
    }
  }, []);

  const triggerSync = useCallback(async () => {
    if (!navigator.onLine || isSyncingRef.current) return;
    try {
      isSyncingRef.current = true;
      setIsSyncing(true);
      await syncOfflineData();
      await checkPending();
    } catch (err) {
      console.error('Error during triggerSync:', err);
    } finally {
      isSyncingRef.current = false;
      setIsSyncing(false);
    }
  }, [checkPending]);

  useEffect(() => {
    checkPending();

    // Trigger sync on initial load if online
    if (navigator.onLine) {
      triggerSync();
    }

    const handleOnline = () => {
      setIsOnline(true);
      triggerSync();
    };
    const handleOffline = () => {
      setIsOnline(false);
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [triggerSync, checkPending]);

  return { isOnline, pendingCount, isSyncing, triggerSync, refreshPending: checkPending };
}
