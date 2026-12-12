import React, { useState, useEffect } from "react";
import Icon from "./Icon";
import { useToast } from "../context/ToastContext";
import {
  isPushSupported,
  getNotificationPermission,
  subscribeUserToPush,
  autoSyncPushSubscription,
  runPushDiagnostics,
  testBackendPush
} from "../utils/pushNotification";

const PushNotificationButton = ({ user }) => {
  const toast = useToast();
  const [permission, setPermission] = useState(getNotificationPermission());
  const [loading, setLoading] = useState(false);
  const [isSupported, setIsSupported] = useState(true);

  useEffect(() => {
    setIsSupported(isPushSupported());
    const currentPerm = getNotificationPermission();
    setPermission(currentPerm);

    if (user && isPushSupported()) {
      autoSyncPushSubscription({
        userId: user._id || user.id,
        userEmail: user.email,
        userName: user.name,
        userType: user.role === "admin" || user.role === "subadmin" ? "admin" : "employee"
      });
    }
  }, [user]);

  const handleToggleNotifications = async () => {
    if (!isSupported) {
      toast.error("Web Push Notifications are not supported in this browser.");
      return;
    }

    if (permission === "denied") {
      toast.error("Notifications are blocked in your browser settings. Please allow notifications in site settings to enable push alerts.");
      return;
    }

    setLoading(true);
    try {
      const userInfo = {
        userId: user?._id || user?.id,
        userEmail: user?.email,
        userName: user?.name,
        userType: user?.role === "admin" || user?.role === "subadmin" ? "admin" : "employee"
      };

      const res = await subscribeUserToPush(userInfo);
      const updatedPerm = getNotificationPermission();
      setPermission(updatedPerm);

      if (res.success) {
        toast.success("Push notifications enabled! You will receive instant updates for assigned projects and tasks.");
        await runPushDiagnostics(userInfo);
      } else {
        if (res.permission === "denied") {
          toast.error("Notification permission was denied. Please allow notifications in your browser.");
        } else {
          toast.error(res.message || "Failed to enable push notifications.");
        }
      }
    } catch (err) {
      console.error("Push subscribe error:", err);
      toast.error("Failed to enable notifications.");
    } finally {
      setLoading(false);
    }
  };

  const handleActiveClick = async () => {
    // When already granted, clicking the button verifies, logs diagnostics, and tests connection
    try {
      setLoading(true);
      const userInfo = {
        userId: user?._id || user?.id,
        userEmail: user?.email,
        userName: user?.name,
        userType: user?.role === "admin" || user?.role === "subadmin" ? "admin" : "employee"
      };

      console.log("[WebPush] Button clicked - running diagnostics & re-syncing subscription...");
      await subscribeUserToPush(userInfo);
      toast.success("Push notifications are active! You will receive instant alerts for assignments and messages.");
    } catch (e) {
      toast.info("Push notifications are active.");
    } finally {
      setLoading(false);
    }
  };

  const isGranted = permission === "granted";
  const isDefault = permission === "default";

  // Hide the notification button completely when push notifications are active (granted)
  if (!isSupported || isGranted) return null;

  const [showPrompt, setShowPrompt] = useState(false);

  useEffect(() => {
    // If permission is default (not yet granted or denied), show banner after 2 seconds
    if (isDefault && isSupported && user) {
      const timer = setTimeout(() => {
        const dismissed = sessionStorage.getItem("pm_push_prompt_dismissed");
        if (!dismissed) setShowPrompt(true);
      }, 1500);
      return () => clearTimeout(timer);
    } else {
      setShowPrompt(false);
    }
  }, [isDefault, isSupported, user]);

  const handleDismissPrompt = () => {
    setShowPrompt(false);
    sessionStorage.setItem("pm_push_prompt_dismissed", "true");
  };

  const handlePromptEnable = async () => {
    setShowPrompt(false);
    await handleToggleNotifications();
  };

  return (
    <div className="relative inline-flex items-center">



      {/* Bell Icon Button in Navbar - Compact size */}
      <button
        type="button"
        onClick={handleToggleNotifications}
        disabled={loading}
        className="relative p-1.5 rounded-md transition-all cursor-pointer flex items-center justify-center text-rose-600 hover:bg-rose-500/10 bg-rose-500/5 ring-1 ring-rose-500/20"
        title="Push notifications are OFF. Click to enable Web Push Notifications."
      >
        <Icon
          name="notifications_off"
          size={16}
          className={loading ? "animate-pulse" : "text-rose-600 animate-pulse"}
        />

        {/* Pulsing Red Dot */}
        <span className="absolute top-0.5 right-0.5 w-1.5 h-1.5 bg-rose-500 rounded-full animate-ping"></span>
        <span className="absolute top-0.5 right-0.5 w-1.5 h-1.5 bg-rose-600 rounded-full ring-1 ring-white"></span>
      </button>
    </div>
  );
};

export default PushNotificationButton;
