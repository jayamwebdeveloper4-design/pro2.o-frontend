// src/App.jsx
import React, { useEffect, useState } from 'react';
import AppRouter from './router';
import { registerServiceWorker } from './utils/pushNotification';
import { initGlobalTableDragScroll } from './utils/tableDragScroll';
import VersionUpdateModal from './components/VersionUpdateModal';

function App() {
  const [updateAvailable, setUpdateAvailable] = useState(false);
  const [updateSWFn, setUpdateSWFn] = useState(null);
  const [buildTime, setBuildTime] = useState(null);

  useEffect(() => {
    registerServiceWorker();
    const cleanupTableDrag = initGlobalTableDragScroll();

    const handleUpdate = (event) => {
      setUpdateAvailable(true);
      if (event?.detail?.updateSW) {
        setUpdateSWFn(() => event.detail.updateSW);
      }
      if (event?.detail?.buildTime) {
        setBuildTime(event.detail.buildTime);
      }
    };

    window.addEventListener('app-update-available', handleUpdate);

    return () => {
      if (cleanupTableDrag) cleanupTableDrag();
      window.removeEventListener('app-update-available', handleUpdate);
    };
  }, []);

  const handleApplyUpdate = async () => {
    try {
      // 1. Activate waiting Service Worker if available
      if (typeof updateSWFn === 'function') {
        await updateSWFn(true);
      }

      // 2. Wipe all browser Cache Storage (Service Worker / Workbox caches)
      if ('caches' in window) {
        const cacheKeys = await caches.keys();
        await Promise.all(cacheKeys.map((key) => caches.delete(key)));
      }

      // 3. Trigger update on any registered Service Workers
      if ('serviceWorker' in navigator) {
        const registrations = await navigator.serviceWorker.getRegistrations();
        for (const reg of registrations) {
          await reg.update().catch(() => { });
        }
      }

      // 4. Programmatic Hard Refresh: Bypass browser HTTP disk cache
      await fetch(window.location.href, { cache: 'reload', mode: 'no-cors' }).catch(() => { });
    } catch (err) {
      console.error('Error clearing cache on update:', err);
    } finally {
      // 5. Reload page from server
      window.location.reload();
    }
  };

  return (
    <>
      <AppRouter />
      <VersionUpdateModal
        isOpen={updateAvailable}
        onUpdate={handleApplyUpdate}
        buildTime={buildTime}
      />
    </>
  );
}

export default App;