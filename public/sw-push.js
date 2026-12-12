// Service Worker Push Notification Handler for Jayam Project Management
const SW_VERSION = "2026.09.29.v3";
const APP_BASE_PATH = "/projectManagement";

self.addEventListener("install", function (event) {
  console.log(`[SW-Push ${SW_VERSION}] Service Worker installing...`);
  self.skipWaiting();
});

self.addEventListener("activate", function (event) {
  console.log(`[SW-Push ${SW_VERSION}] Service Worker activated and claiming clients.`);
  event.waitUntil(self.clients.claim());
});

// Listen for direct messages from frontend client
self.addEventListener("message", function (event) {
  if (event.data && event.data.type === "PING_SW") {
    console.log(`[SW-Push ${SW_VERSION}] Received PING from client`);
    event.ports[0]?.postMessage({ type: "PONG_SW", version: SW_VERSION });
  }
});

// Helper to resolve icon/badge asset URLs with correct base path
function resolveAssetUrl(urlPath, fallback) {
  try {
    if (!urlPath) urlPath = fallback;
    if (urlPath.startsWith("http://") || urlPath.startsWith("https://")) {
      return urlPath;
    }
    const origin = self.location.origin;
    const cleanPath = urlPath.startsWith("/") ? urlPath : "/" + urlPath;
    // Prefix with /projectManagement if not already present
    if (!cleanPath.startsWith("/projectManagement") && cleanPath.endsWith(".png")) {
      return origin + "/projectManagement" + cleanPath;
    }
    return origin + cleanPath;
  } catch (e) {
    return fallback;
  }
}

/**
 * Sanitize any task URL so it navigates to the submodule page instead of directly to tasks.
 * If employee wants to see tasks, they can view them from the submodule page.
 */
function sanitizeTaskUrlToSubmodule(rawUrl, data) {
  try {
    const rawStr = String(rawUrl || (data && (data.url || (data.data && data.data.url))) || "");

    // 1. Regex check for task URL patterns:
    // Matches e.g.
    // - /employees/my-project/:pId/my-work/:mId/submodules/:sId/tasks
    // - /employees/my-project/:pId/my-work/:mId/submodules/:sId/work
    // - /employees/my-project/:pId/modules/:mId/submodules/:sId/tasks
    // - /projects/:pId/modules/:mId/submodules/:sId/tasks
    // - /admin/projects/:pId/modules/:mId/submodules/:sId/tasks
    const taskPathRegex = /(?:employees\/my-project|projects)\/([^/?#]+)\/(?:my-work|modules)\/([^/?#]+)\/submodules\/([^/?#]+)\/(?:tasks|work)/i;
    const match = rawStr.match(taskPathRegex);
    if (match) {
      const pId = match[1];
      const mId = match[2];
      const sId = match[3];
      console.log(`[SW-Push] 🔄 Rerouting task URL to submodule: pId=${pId}, mId=${mId}, sId=${sId}`);
      return `${APP_BASE_PATH}/employees/my-project/${pId}/my-work/${mId}/submodules?submoduleId=${sId}`;
    }

    // 2. Check if payload provides explicit task identifiers
    const pId = data?.projectId || data?.data?.projectId || data?.project_id;
    const mId = data?.moduleId || data?.data?.moduleId || data?.module_id;
    const sId = data?.submoduleId || data?.data?.submoduleId || data?.sub_module_id || data?.subModuleId;
    const isTaskNotice = data?.type === "task" ||
      data?.type === "TASK_ASSIGNED" ||
      data?.type === "TASK_CREATED" ||
      data?.type === "task_alert" ||
      data?.target === "task" ||
      Boolean(data?.taskId || data?.taskName);

    if (isTaskNotice && pId && mId && sId) {
      console.log(`[SW-Push] 🔄 Task notification detected from payload. Directing to submodule: sId=${sId}`);
      return `${APP_BASE_PATH}/employees/my-project/${pId}/my-work/${mId}/submodules?submoduleId=${sId}`;
    }

    // 3. Check for any path that contains /submodules/:sId/(tasks or work)
    if (rawStr.includes("/submodules/") && (rawStr.includes("/tasks") || rawStr.includes("/work"))) {
      const subMatch = rawStr.match(/\/submodules\/([^/?#]+)/i);
      const projMatch = rawStr.match(/(?:my-project|projects)\/([^/?#]+)/i);
      const modMatch = rawStr.match(/(?:my-work|modules)\/([^/?#]+)/i);

      if (projMatch && modMatch && subMatch) {
        return `${APP_BASE_PATH}/employees/my-project/${projMatch[1]}/my-work/${modMatch[1]}/submodules?submoduleId=${subMatch[1]}`;
      }
    }

    return rawStr || APP_BASE_PATH;
  } catch (err) {
    console.error("[SW-Push] Error sanitizing task URL to submodule:", err);
    return rawUrl || APP_BASE_PATH;
  }
}

// Handle incoming Web Push notifications immediately
self.addEventListener("push", function (event) {
  let data = {};
  if (event.data) {
    try {
      data = event.data.json();
    } catch (e) {
      data = {
        title: "Project Management Alert",
        body: event.data.text()
      };
    }
  } else {
    data = {
      title: "Project Management Notification",
      body: "You have a new update in Project Management."
    };
  }

  const title = data.title || "Project Management Alert";
  const rawTargetUrl = data.url || (data.data && data.data.url) || APP_BASE_PATH;
  // Ensure task notifications point to submodule rather than directly to task
  const resolvedTargetUrl = sanitizeTaskUrlToSubmodule(rawTargetUrl, data);

  const iconUrl = resolveAssetUrl(data.icon, "/favicon.png");
  const badgeUrl = resolveAssetUrl(data.badge, "/favicon.png");

  const options = {
    body: data.body || "",
    icon: iconUrl,
    badge: badgeUrl,
    vibrate: [250, 100, 250, 100, 250],
    tag: data.tag || `pm-notify-${Date.now()}`,
    renotify: true,
    requireInteraction: data.requireInteraction !== undefined ? data.requireInteraction : true,
    actions: data.actions || [
      {
        action: "open",
        title: "Open"
      }
    ],
    data: {
      url: resolvedTargetUrl,
      rawUrl: rawTargetUrl,
      timestamp: Date.now(),
      ...(data.data || {})
    }
  };

  event.waitUntil(
    self.registration.showNotification(title, options).catch((err) => {
      console.error("[SW-Push Error] Failed to showNotification:", err);
    })
  );
});

// Handle notification click action
self.addEventListener("notificationclick", function (event) {
  console.log("[SW-Push] 👆 Notification clicked:", event.notification.title, "Action:", event.action);
  event.notification.close();

  // If user clicked close action (if any), do not navigate
  if (event.action === "close") {
    return;
  }

  // Determine target navigation URL & ensure task notifications redirect to submodule
  const rawNotifUrl = (event.notification.data && event.notification.data.url) || APP_BASE_PATH;
  const notifUrl = sanitizeTaskUrlToSubmodule(rawNotifUrl, event.notification.data);

  let targetUrl = notifUrl;
  if (!notifUrl.startsWith("http://") && !notifUrl.startsWith("https://")) {
    const cleanPath = notifUrl.startsWith("/") ? notifUrl : "/" + notifUrl;
    if (!cleanPath.startsWith(APP_BASE_PATH)) {
      targetUrl = self.location.origin + APP_BASE_PATH + cleanPath;
    } else {
      targetUrl = self.location.origin + cleanPath;
    }
  }

  console.log("[SW-Push] Navigating to targetUrl:", targetUrl);

  event.waitUntil(
    clients.matchAll({ type: "window", includeUncontrolled: true }).then(function (windowClients) {
      // Check if an existing Project Management tab is open
      for (let i = 0; i < windowClients.length; i++) {
        const client = windowClients[i];
        if (client.url.startsWith(self.location.origin + APP_BASE_PATH) && "focus" in client) {
          if ("navigate" in client) {
            return client.navigate(targetUrl).then(function (navigatedClient) {
              return navigatedClient ? navigatedClient.focus() : client.focus();
            }).catch(function () {
              return client.focus();
            });
          }
          return client.focus();
        }
      }
      // If no matching window is open, open a new window
      if (clients.openWindow) {
        return clients.openWindow(targetUrl);
      }
    })
  );
});

// Handle subscription changes / renewals
self.addEventListener("pushsubscriptionchange", function (event) {
  console.log("[SW-Push] 🔄 Push subscription changed, renewing...");
  event.waitUntil(
    self.registration.pushManager
      .subscribe(event.oldSubscription ? event.oldSubscription.options : { userVisibleOnly: true })
      .then(function (newSubscription) {
        console.log("[SW-Push] Renewed subscription endpoint:", newSubscription ? newSubscription.endpoint : null);
        return clients.matchAll({ type: "window" }).then(function (clientList) {
          clientList.forEach(function (client) {
            client.postMessage({
              type: "PUSH_SUBSCRIPTION_CHANGED",
              subscription: newSubscription ? newSubscription.toJSON() : null
            });
          });
        });
      })
      .catch(function (err) {
        console.error("[SW-Push Error] Push subscription refresh error:", err);
      })
  );
});
