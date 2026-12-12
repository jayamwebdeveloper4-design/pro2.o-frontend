import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App";
import { BrowserRouter } from "react-router-dom";
import { Provider } from "react-redux";
import { store } from "./store/store";
import { ToastProvider } from "./context/ToastContext";
import { ConfirmationProvider } from "./context/ConfirmationContext";
import { FrequentlyAccessedProvider } from "./context/FrequentlyAccessedContext";
import { registerSW } from "virtual:pwa-register";
import "./index.css";

// Global catch for dynamic chunk errors (prevents White Screen on deployment)
window.addEventListener('error', (event) => {
  const message = event.message || (event.error && event.error.message) || '';
  const isChunkError =
    /loading chunk/i.test(message) ||
    /failed to fetch dynamically imported module/i.test(message) ||
    (event.target && event.target.tagName === 'SCRIPT');

  if (isChunkError) {
    const lastReload = sessionStorage.getItem('last_chunk_reload');
    const now = Date.now();
    // Allow at most 1 automatic reload per 10 seconds to prevent endless loops
    if (!lastReload || now - parseInt(lastReload, 10) > 10000) {
      sessionStorage.setItem('last_chunk_reload', now.toString());
      window.location.reload();
    }
  }
}, true);

// Register PWA service worker with prompt update mechanism
const updateSW = registerSW({
  immediate: true,
  onNeedRefresh() {
    console.log("[PWA] New update available, triggering version update modal...");
    window.dispatchEvent(
      new CustomEvent("app-update-available", {
        detail: {
          updateSW,
          buildTime: import.meta.env.VITE_APP_BUILD_TIME || new Date().toISOString(),
        },
      })
    );
  },
  onOfflineReady() {
    console.log("[PWA] App is cached and ready to work offline.");
  },
});

// Proactively check for Service Worker updates when the tab becomes active or periodically
if (typeof window !== "undefined" && "serviceWorker" in navigator) {
  navigator.serviceWorker.ready.then((registration) => {
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "visible") {
        registration.update().catch(() => {});
      }
    });
    // Check every hour for deployed updates
    setInterval(() => {
      registration.update().catch(() => {});
    }, 60 * 60 * 1000);
  }).catch(() => {});
}

ReactDOM.createRoot(document.getElementById("root")).render(
  <Provider store={store}>
    <BrowserRouter basename={import.meta.env.BASE_URL}>
      <ToastProvider>
        <ConfirmationProvider>
          <FrequentlyAccessedProvider>
            <App />
          </FrequentlyAccessedProvider>
        </ConfirmationProvider>
      </ToastProvider>
    </BrowserRouter>
  </Provider>
);