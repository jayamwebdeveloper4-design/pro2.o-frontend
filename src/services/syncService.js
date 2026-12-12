import { getPendingAttendance, removeSyncedRecords, getPendingTimesheets, removeSyncedTimesheets } from '../utils/offlineDb';
import { syncOfflineAttendance, createTimeSheet } from '../api/employeeService';

/**
 * Synchronize all pending offline attendance & timesheet records stored in IndexedDB with the backend server.
 */
export const syncOfflineData = async () => {
  if (!navigator.onLine) {
    return { success: false, message: 'Device is offline' };
  }

  let totalSynced = 0;

  try {
    // 1. Sync pending attendance logs
    const pendingLogs = await getPendingAttendance();
    if (pendingLogs && pendingLogs.length > 0) {
      const grouped = pendingLogs.reduce((acc, log) => {
        acc[log.employeeId] = acc[log.employeeId] || [];
        acc[log.employeeId].push(log);
        return acc;
      }, {});

      for (const [employeeId, logs] of Object.entries(grouped)) {
        const response = await syncOfflineAttendance({
          employeeId,
          logs: logs.map(l => ({ type: l.type, date: l.date, time: l.time })),
        });

        if (response?.success) {
          const syncedIds = logs.map(l => l.offlineId);
          await removeSyncedRecords(syncedIds);
          totalSynced += syncedIds.length;
        }
      }
    }

    // 2. Sync pending timesheets
    const pendingTimesheets = await getPendingTimesheets();
    if (pendingTimesheets && pendingTimesheets.length > 0) {
      const syncedTsIds = [];
      // Group by employeeId + date + taskDetails to collapse duplicates
      const tsMap = new Map();
      for (const ts of pendingTimesheets) {
        const key = `${ts.employeeId}_${ts.date}_${ts.taskDetails || ts.task || 'Lunch Break'}`;
        if (!tsMap.has(key)) {
          tsMap.set(key, { main: ts, allIds: [ts.offlineId] });
        } else {
          const item = tsMap.get(key);
          item.allIds.push(ts.offlineId);
          // Prefer completed status / record with endingTime
          if (ts.status === 'Completed' || (ts.endingTime && ts.endingTime !== ts.startingTime)) {
            item.main = ts;
          }
        }
      }

      for (const { main, allIds } of tsMap.values()) {
        try {
          const finalEndTime = (main.endingTime && main.endingTime !== main.startingTime)
            ? main.endingTime
            : (main.status === 'Pending' ? null : main.endingTime);

          await createTimeSheet({
            employeeId: main.employeeId,
            date: main.date,
            taskDetails: main.taskDetails || 'Lunch Break',
            startingTime: main.startingTime,
            endingTime: finalEndTime,
            status: main.status || 'Completed',
            projectId: main.projectId || null,
            moduleId: main.moduleId || null,
            subModuleId: main.subModuleId || null
          });
          syncedTsIds.push(...allIds);
        } catch (err) {
          // If already recorded/throttled on backend, consider it synced so we remove it from IndexedDB
          if (err.response?.status === 200 || err.response?.data?.throttled || err.response?.data?.message?.includes('already')) {
            syncedTsIds.push(...allIds);
          } else {
            console.error('Failed to sync offline timesheet entry:', err);
          }
        }
      }

      if (syncedTsIds.length > 0) {
        await removeSyncedTimesheets(syncedTsIds);
        totalSynced += syncedTsIds.length;
      }
    }

    return { success: true, count: totalSynced };
  } catch (error) {
    console.error('Offline Sync Error:', error);
    return { success: false, error: error.message };
  }
};

