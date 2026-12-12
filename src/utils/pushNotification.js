import api from "../api/api";

/**
 * Convert base64 VAPID string to Uint8Array for PushManager
 */
export function urlBase64ToUint8Array(base64String) {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");

  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);

  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

/**
 * Check if Web Push is supported by the current browser
 */
export const isPushSupported = () => {
  const supported = (
    typeof window !== "undefined" &&
    "serviceWorker" in navigator &&
    "PushManager" in window &&
    "Notification" in window
  );
  if (!supported) {
    console.warn("[WebPush Client] Push notifications NOT supported on this browser (check HTTPS or browser support)");
  }
  return supported;
};

/**
 * Get current browser notification permission
 */
export const getNotificationPermission = () => {
  if (typeof window === "undefined" || !("Notification" in window)) return "unsupported";
  return Notification.permission;
};

/**
 * Register the Service Worker
 */
export const registerServiceWorker = async () => {
  if (!isPushSupported()) {
    console.warn("[WebPush Client] Push notifications are not supported in this browser");
    return null;
  }

  try {
    const swPath = `${import.meta.env.BASE_URL || "/"}sw.js`.replace(/\/+/g, "/");
    console.log(`[WebPush Client] Registering Service Worker at path: ${swPath}`);
    const registration = await navigator.serviceWorker.register(swPath, {
      scope: import.meta.env.BASE_URL || "/"
    });
    console.log("[WebPush Client] ✅ Service Worker registered with scope:", registration.scope);
    return registration;
  } catch (error) {
    console.error("[WebPush Client Error] Service Worker registration failed:", error);
    return null;
  }
};

/**
 * Fetch VAPID public key from env or backend API
 */
export const getVapidPublicKey = async () => {
  const envKey = import.meta.env.VITE_VAPID_PUBLIC_KEY;
  if (envKey && envKey.trim()) {
    console.log("[WebPush Client] Using VAPID key from environment variables:", envKey.slice(0, 12) + "...");
    return envKey.trim();
  }

  try {
    console.log("[WebPush Client] Fetching VAPID key from backend API /push/vapid-public-key...");
    const res = await api.get("/push/vapid-public-key");
    if (res.data && res.data.success && res.data.publicKey) {
      console.log("[WebPush Client] Received VAPID key from backend:", res.data.publicKey.slice(0, 12) + "...");
      return res.data.publicKey;
    }
  } catch (err) {
    console.error("[WebPush Client Error] Failed to fetch VAPID key from backend:", err);
  }
  return null;
};

/**
 * Request notification permission and subscribe user to Web Push
 */
export const subscribeUserToPush = async (userInfo = {}) => {
  if (!isPushSupported()) {
    return { success: false, message: "Push notifications not supported on this device/browser" };
  }

  try {
    let permission = typeof window !== "undefined" && "Notification" in window ? Notification.permission : "unsupported";

    // Only request permission from browser if not already granted
    if (permission !== "granted") {
      console.log("[WebPush Client] Requesting Notification.requestPermission()...");
      permission = await Notification.requestPermission();
      console.log("[WebPush Client] Permission result:", permission);
    } else {
      console.log("[WebPush Client] Notification permission already granted. Proceeding to push subscription...");
    }

    if (permission !== "granted") {
      return { success: false, permission, message: `Notification permission: ${permission}` };
    }

    console.log("[WebPush Client] Waiting for navigator.serviceWorker.ready...");
    const registration = await navigator.serviceWorker.ready;
    console.log("[WebPush Client] Service Worker is ready! Scope:", registration.scope);

    const publicKey = await getVapidPublicKey();
    if (!publicKey) {
      console.error("[WebPush Client Error] No VAPID Public Key available");
      return { success: false, message: "VAPID Public Key could not be retrieved" };
    }

    const convertedVapidKey = urlBase64ToUint8Array(publicKey);

    // Subscribe with pushManager
    console.log("[WebPush Client] Getting existing push subscription...");
    let subscription = await registration.pushManager.getSubscription();
    if (!subscription) {
      console.log("[WebPush Client] No active subscription found, calling pushManager.subscribe()...");
      subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: convertedVapidKey
      });
      console.log("[WebPush Client] New subscription generated:", subscription.endpoint);
    } else {
      console.log("[WebPush Client] Re-using existing subscription:", subscription.endpoint);
    }

    // Send subscription to backend
    const payload = {
      subscription: subscription.toJSON ? subscription.toJSON() : subscription,
      userType: userInfo.userType || "employee",
      userId: userInfo.userId || userInfo.id || userInfo._id || "",
      userEmail: userInfo.userEmail || userInfo.email || "",
      userName: userInfo.userName || userInfo.name || ""
    };

    console.log("[WebPush Client] Sending subscription payload to backend /push/subscribe:", {
      userType: payload.userType,
      userId: payload.userId,
      userEmail: payload.userEmail,
      userName: payload.userName,
      endpoint: payload.subscription?.endpoint?.slice(-30)
    });

    const res = await api.post("/push/subscribe", payload);

    if (res.data && res.data.success) {
      localStorage.setItem("pm_push_subscribed", "true");
      console.log("[WebPush Client] ✅ Subscription saved successfully on backend!");
      return { success: true, permission: "granted", subscription };
    } else {
      console.error("[WebPush Client Error] Backend failed to save subscription:", res.data);
      return { success: false, message: res.data?.message || "Failed to save subscription on server" };
    }
  } catch (error) {
    console.error("[WebPush Client Error] Subscription error:", error);
    return { success: false, message: error.message };
  }
};

/**
 * Unsubscribe user from Web Push
 */
export const unsubscribeUserFromPush = async () => {
  if (!isPushSupported()) return { success: true };

  try {
    const registration = await Promise.race([
      navigator.serviceWorker.ready,
      new Promise((resolve) => setTimeout(() => resolve(null), 2000))
    ]);

    if (registration) {
      const subscription = await registration.pushManager.getSubscription();

      if (subscription) {
        const endpoint = subscription.endpoint;
        console.log("[WebPush Client] Unsubscribing push endpoint:", endpoint);
        try {
          await subscription.unsubscribe();
        } catch (e) {
          console.warn("[WebPush Client] PushManager unsubscribe warning:", e.message);
        }

        try {
          await api.post("/push/unsubscribe", { endpoint });
        } catch (e) {
          console.warn("[WebPush Client] Backend push unsubscribe warning:", e.message);
        }
      }
    }

    localStorage.removeItem("pm_push_subscribed");
    return { success: true, message: "Unsubscribed from push notifications" };
  } catch (error) {
    console.error("[WebPush Client Error] Unsubscribe error:", error);
    localStorage.removeItem("pm_push_subscribed");
    return { success: false, message: error.message };
  }
};

/**
 * Send a test push notification from the backend to verify end-to-end delivery
 */
export const testBackendPush = async (userInfo = {}) => {
  try {
    console.log("[WebPush Diagnostics] 🧪 Requesting backend test push notification...");
    const reg = await navigator.serviceWorker.ready;
    const sub = await reg.pushManager.getSubscription();

    const payload = {
      endpoint: sub ? sub.endpoint : undefined,
      userId: userInfo.userId || userInfo.id || userInfo._id,
      title: "Jayam Project Management 🚀",
      body: `Test notification received successfully at ${new Date().toLocaleTimeString()}!`,
      url: "/projectManagement"
    };

    const res = await api.post("/push/test", payload);
    console.log("[WebPush Diagnostics] 📥 Backend test push response:", res.data);
    return res.data;
  } catch (error) {
    console.error("[WebPush Diagnostics Error] Backend test push failed:", error);
    return { success: false, message: error.message };
  }
};

/**
 * Trigger a direct local notification via the Service Worker to verify OS/browser permissions
 */
export const testLocalNotification = async () => {
  try {
    console.log("[WebPush Diagnostics] 🔔 Testing local Service Worker notification...");
    if (!("Notification" in window)) {
      console.error("[WebPush Diagnostics] Notifications not supported in window");
      return false;
    }

    if (Notification.permission !== "granted") {
      console.warn(`[WebPush Diagnostics] Permission is currently: ${Notification.permission}`);
      const perm = await Notification.requestPermission();
      if (perm !== "granted") return false;
    }

    const reg = await navigator.serviceWorker.ready;
    await reg.showNotification("Local Notification Test 🔔", {
      body: "If you see this, Windows OS and Browser Notification permissions are working!",
      icon: "/favicon.png",
      badge: "/favicon.png",
      vibrate: [200, 100, 200],
      tag: `local-test-${Date.now()}`,
      actions: [
        {
          action: "open",
          title: "Open"
        }
      ],
      data: {
        url: "/projectManagement"
      }
    });

    console.log("[WebPush Diagnostics] ✅ Local test notification invoked on Service Worker!");
    return true;
  } catch (err) {
    console.error("[WebPush Diagnostics Error] Local test notification failed:", err);
    return false;
  }
};

/**
 * Run a full diagnostics check of the Web Push environment
 */
export const runPushDiagnostics = async (userInfo = {}) => {
  console.group("%c[WebPush Diagnostic Suite]", "background: #2563eb; color: white; padding: 4px 8px; border-radius: 4px; font-weight: bold;");

  const report = {
    browserSupport: isPushSupported(),
    permission: getNotificationPermission(),
    serviceWorkerReady: false,
    activeSwScope: null,
    activeSwScript: null,
    subscriptionFound: false,
    subscriptionEndpoint: null,
    vapidKeyMatched: false,
    backendStatus: null
  };

  console.log("1️⃣ Browser Push Support:", report.browserSupport ? "✅ Supported" : "❌ Unsupported");
  console.log("2️⃣ Notification Permission:", report.permission === "granted" ? "✅ Granted" : `⚠️ ${report.permission}`);

  try {
    if ("serviceWorker" in navigator) {
      const registrations = await navigator.serviceWorker.getRegistrations();
      console.log(`3️⃣ Service Worker Registrations found: ${registrations.length}`);
      registrations.forEach((reg, idx) => {
        console.log(`   - Reg #${idx + 1}: Scope="${reg.scope}", Active="${reg.active ? reg.active.scriptURL : 'None'}"`);
      });

      const readyReg = await navigator.serviceWorker.ready;
      report.serviceWorkerReady = true;
      report.activeSwScope = readyReg.scope;
      report.activeSwScript = readyReg.active ? readyReg.active.scriptURL : null;
      console.log("   - Service Worker Ready:", report.activeSwScript);

      const sub = await readyReg.pushManager.getSubscription();
      if (sub) {
        report.subscriptionFound = true;
        report.subscriptionEndpoint = sub.endpoint;
        console.log("4️⃣ Active Push Subscription Endpoint:", sub.endpoint);
      } else {
        console.warn("4️⃣ No active push subscription in PushManager!");
      }
    }
  } catch (e) {
    console.error("3️⃣ Service Worker Check Error:", e);
  }

  try {
    const vapidKey = await getVapidPublicKey();
    console.log("5️⃣ Backend VAPID Public Key:", vapidKey ? `✅ Retrieved (${vapidKey.slice(0, 15)}...)` : "❌ Failed to retrieve");

    const statusRes = await api.get("/push/status");
    report.backendStatus = statusRes.data;
    console.log("6️⃣ Backend Push Service Status:", statusRes.data);
  } catch (e) {
    console.warn("6️⃣ Backend Push Status Error:", e.message);
  }

  console.table({
    "Supported": report.browserSupport,
    "Permission": report.permission,
    "SW Ready": report.serviceWorkerReady,
    "SW Script": report.activeSwScript || "None",
    "Subscription Exists": report.subscriptionFound,
    "Endpoint Domain": report.subscriptionEndpoint ? (report.subscriptionEndpoint.split("/")[2] || "None") : "None"
  });

  console.groupEnd();
  return report;
};

/**
 * Auto-sync subscription if notification permission is already granted
 */
export const autoSyncPushSubscription = async (userInfo = {}) => {
  if (!isPushSupported()) return;

  if (Notification.permission === "granted") {
    try {
      console.log(`[WebPush Client] 🔄 Auto-syncing push subscription for: ${userInfo.userName || userInfo.userEmail || "user"}...`);
      await registerServiceWorker();
      await subscribeUserToPush(userInfo);
    } catch (e) {
      console.warn("[WebPush Client] Auto-sync push failed silently:", e.message);
    }
  } else {
    console.log(`[WebPush Client] Current notification permission is "${Notification.permission}" (auto-sync skipped)`);
  }
};

// Expose debug utilities to browser window object for testing
if (typeof window !== "undefined") {
  window.__WEBPUSH__ = {
    isPushSupported,
    getNotificationPermission,
    registerServiceWorker,
    subscribeUserToPush,
    unsubscribeUserFromPush,
    testLocalNotification,
    testBackendPush,
    runPushDiagnostics
  };
  window.testWebPush = (userInfo = {}) => testBackendPush(userInfo);
  window.checkWebPushStatus = (userInfo = {}) => runPushDiagnostics(userInfo);
  window.testLocalNotification = () => testLocalNotification();
}

