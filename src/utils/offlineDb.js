import { openDB } from 'idb';

const DB_NAME = 'jayam_pwa_db';
const DB_VERSION = 2;
const STORE_ATTENDANCE = 'pending_attendance';
const STORE_TIMESHEETS = 'pending_timesheets';

export const initDB = async () => {
  return openDB(DB_NAME, DB_VERSION, {
    upgrade(db) {
      if (!db.objectStoreNames.contains(STORE_ATTENDANCE)) {
        const store = db.createObjectStore(STORE_ATTENDANCE, { keyPath: 'offlineId' });
        store.createIndex('employeeId', 'employeeId', { unique: false });
        store.createIndex('synced', 'synced', { unique: false });
      }
      if (!db.objectStoreNames.contains(STORE_TIMESHEETS)) {
        const store = db.createObjectStore(STORE_TIMESHEETS, { keyPath: 'offlineId' });
        store.createIndex('employeeId', 'employeeId', { unique: false });
        store.createIndex('synced', 'synced', { unique: false });
      }
    },
  });
};

/**
 * Store punch event offline in IndexedDB
 * Prevents duplicate entries for the same date and type.
 * Preserves initial loginTime and updates logoutTime on existing record.
 */
export const saveOfflineAttendance = async ({ employeeId, type, date, time }) => {
  const db = await initDB();
  const targetDate = date || new Date().toLocaleDateString('en-CA');
  const targetTime = time || new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true });

  const allRecords = await db.getAll(STORE_ATTENDANCE);
  const existing = allRecords.find(
    (r) => String(r.employeeId) === String(employeeId) && r.date === targetDate && r.type === type
  );

  if (existing) {
    if (type === 'login') {
      // If login is already stored, do not replace loginTime or create duplicate
      return existing;
    } else if (type === 'logout') {
      // If logout is already stored, update logout time without duplicating
      existing.time = targetTime;
      existing.createdAt = new Date().toISOString();
      await db.put(STORE_ATTENDANCE, existing);
      return existing;
    }
  }

  const record = {
    offlineId: crypto.randomUUID(),
    employeeId,
    type, // 'login' or 'logout'
    date: targetDate,
    time: targetTime,
    createdAt: new Date().toISOString(),
    synced: false,
  };
  await db.put(STORE_ATTENDANCE, record);
  return record;
};

/**
 * Retrieve all unsynced attendance records from IndexedDB
 */
export const getPendingAttendance = async () => {
  const db = await initDB();
  return await db.getAll(STORE_ATTENDANCE);
};

/**
 * Remove synced records from IndexedDB after successful server upload
 */
export const removeSyncedRecords = async (offlineIds) => {
  if (!offlineIds || offlineIds.length === 0) return;
  const db = await initDB();
  const tx = db.transaction(STORE_ATTENDANCE, 'readwrite');
  for (const id of offlineIds) {
    await tx.store.delete(id);
  }
  await tx.done;
};

/**
 * Save or update offline timesheet entry (e.g. Lunch Break) in IndexedDB
 */
export const saveOfflineTimesheet = async (timesheetData) => {
  const db = await initDB();
  const allRecords = await db.getAll(STORE_TIMESHEETS);

  let existing = null;
  if (timesheetData.offlineId) {
    existing = allRecords.find((r) => r.offlineId === timesheetData.offlineId);
  }
  if (!existing && timesheetData.employeeId && timesheetData.date) {
    existing = allRecords.find(
      (r) => String(r.employeeId) === String(timesheetData.employeeId) &&
             r.date === timesheetData.date &&
             (r.taskDetails === (timesheetData.taskDetails || 'Lunch Break') || r.task === (timesheetData.taskDetails || 'Lunch Break'))
    );
  }

  const offlineId = timesheetData.offlineId || (existing ? existing.offlineId : crypto.randomUUID());
  const record = {
    ...existing,
    ...timesheetData,
    offlineId,
    createdAt: (existing && existing.createdAt) || timesheetData.createdAt || new Date().toISOString(),
    synced: false,
  };
  await db.put(STORE_TIMESHEETS, record);
  return record;
};

/**
 * Retrieve all unsynced timesheet records from IndexedDB
 */
export const getPendingTimesheets = async () => {
  const db = await initDB();
  return await db.getAll(STORE_TIMESHEETS);
};

/**
 * Remove synced timesheets from IndexedDB
 */
export const removeSyncedTimesheets = async (offlineIds) => {
  if (!offlineIds || offlineIds.length === 0) return;
  const db = await initDB();
  const tx = db.transaction(STORE_TIMESHEETS, 'readwrite');
  for (const id of offlineIds) {
    await tx.store.delete(id);
  }
  await tx.done;
};

