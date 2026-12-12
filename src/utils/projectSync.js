// Utility for real-time cross-tab synchronization of Projects, Modules, and Submodules

const CHANNEL_NAME = "project_module_sync_channel";
const STORAGE_KEY = "project_module_sync_event";

let channel = null;
if (typeof window !== "undefined" && "BroadcastChannel" in window) {
  try {
    channel = new BroadcastChannel(CHANNEL_NAME);
  } catch (e) {
    console.error("BroadcastChannel not supported or failed:", e);
  }
}

/**
 * Broadcast a project/module/submodule update event to other open tabs.
 * @param {Object} payload - Event details e.g. { type, projectId, moduleId, totalHours, modules, submodules, timestamp }
 */
export const broadcastProjectUpdate = (payload) => {
  const data = {
    ...payload,
    timestamp: payload.timestamp || Date.now(),
  };

  // 1. Send via BroadcastChannel (instant multi-tab channel)
  if (channel) {
    try {
      channel.postMessage(data);
    } catch (e) {
      console.error("Error posting to BroadcastChannel:", e);
    }
  }

  // 2. Fallback via localStorage storage event (fires 'storage' event in other tabs)
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    // Clear sync event key after dispatching to keep localStorage clean
    setTimeout(() => {
      try {
        localStorage.removeItem(STORAGE_KEY);
      } catch (e) {
        // Ignore errors
      }
    }, 100);
  } catch (e) {
    // Ignore quota/serialization errors
  }
};

/**
 * Subscribe to project/module sync events from other tabs.
 * @param {Function} callback - Function called with event payload
 * @returns {Function} Unsubscribe cleanup function
 */
export const subscribeProjectUpdate = (callback) => {
  // Listener for BroadcastChannel
  const handleMessage = (event) => {
    if (event && event.data) {
      callback(event.data);
    }
  };

  if (channel) {
    channel.addEventListener("message", handleMessage);
  }

  // Listener for window storage event (cross-tab fallback)
  const handleStorage = (event) => {
    if (event.key === STORAGE_KEY && event.newValue) {
      try {
        const data = JSON.parse(event.newValue);
        callback(data);
      } catch (e) {
        // Ignore JSON parse errors
      }
    }
  };

  window.addEventListener("storage", handleStorage);

  // Return unsubscribe cleanup function
  return () => {
    if (channel) {
      channel.removeEventListener("message", handleMessage);
    }
    window.removeEventListener("storage", handleStorage);
  };
};
