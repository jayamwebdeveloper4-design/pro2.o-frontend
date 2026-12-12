import React, { useState, useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import Icon from "./Icon";
import { useToast } from "../context/ToastContext";
import {
  getTimeIntimations,
  markTimeIntimationRead,
  deleteTimeIntimation
} from "../api/employeeService";
import { formatDisplayTime } from "../utils/TimeValidation";

const resolveAvatar = (photo) => {
  if (!photo) return null;
  const baseUrl = import.meta.env.VITE_IMAGE_URL || "http://localhost:5000";
  if (photo.startsWith("http://") || photo.startsWith("https://") || photo.startsWith("data:")) {
    return photo;
  }
  return `${baseUrl}${photo.startsWith("/") ? "" : "/"}${photo}`;
};

const formatTimeAgo = (dateStr) => {
  if (!dateStr) return "";
  const now = new Date();
  const date = new Date(dateStr);
  const diffSec = Math.floor((now - date) / 1000);

  if (diffSec < 60) return "Just now";
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDays = Math.floor(diffHr / 24);
  if (diffDays < 7) return `${diffDays}d ago`;
  return date.toLocaleDateString("en-CA");
};

const TimeIntimationPopover = ({ user }) => {
  const [isOpen, setIsOpen] = useState(false);
  const [intimations, setIntimations] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [isLoading, setIsLoading] = useState(false);
  const prevUnreadRef = useRef(null);
  const isFetchingRef = useRef(false);

  const popoverRef = useRef(null);
  const navigate = useNavigate();
  const toast = useToast();

  const fetchIntimations = async (isManual = false) => {
    if (!user || (user.role !== "admin" && user.role !== "subadmin")) {
      return;
    }
    if (isFetchingRef.current) return;
    isFetchingRef.current = true;
    try {
      if (isManual) setIsLoading(true);
      const res = await getTimeIntimations();
      if (res && res.success) {
        const list = res.intimations || [];
        const unread = res.unreadCount || 0;

        if (prevUnreadRef.current !== null && unread > prevUnreadRef.current) {
          const newest = list.find((it) => !it.isRead);
          if (newest) {
            toast.warning(
              `⚠️ Task Time Reminder: ${newest.employeeName} reported ${newest.remainingHours}h remaining task time.`
            );
          }
        }
        prevUnreadRef.current = unread;
        setIntimations(list);
        setUnreadCount(unread);
      }
    } catch (err) {
      console.error("Failed to load time intimations:", err);
    } finally {
      setIsLoading(false);
      isFetchingRef.current = false;
    }
  };

  // Fetch once on mount when user role is ready
  useEffect(() => {
    if (!user || (user.role !== "admin" && user.role !== "subadmin")) return;

    fetchIntimations(false);
  }, [user?.role, user?._id || user?.id]);

  // Listen for custom update event
  useEffect(() => {
    if (!user || (user.role !== "admin" && user.role !== "subadmin")) return;

    const handleUpdate = () => fetchIntimations(false);
    window.addEventListener("time-intimation-updated", handleUpdate);

    return () => {
      window.removeEventListener("time-intimation-updated", handleUpdate);
    };
  }, [user?.role, user?._id || user?.id]);

  useEffect(() => {
    if (isOpen) {
      fetchIntimations();
    }
  }, [isOpen]);

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (popoverRef.current && !popoverRef.current.contains(event.target)) {
        setIsOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, []);

  const handleOpenEmployeeProjects = async (item) => {
    try {
      if (!item.isRead) {
        await markTimeIntimationRead(item._id);
        setIntimations((prev) =>
          prev.map((it) => (it._id === item._id ? { ...it, isRead: true } : it))
        );
        setUnreadCount((prev) => Math.max(0, prev - 1));
      }
    } catch (err) {
      console.error("Error marking intimation read:", err);
    } finally {
      setIsOpen(false);
      const targetEmpId = item.employeeId?._id || item.employeeId?.id || item.employeeId;
      navigate(`/admin/employees?openEmployeeProjects=${targetEmpId}`);
    }
  };

  const handleMarkAllRead = async (e) => {
    e.stopPropagation();
    try {
      await markTimeIntimationRead("all");
      setIntimations((prev) => prev.map((it) => ({ ...it, isRead: true })));
      setUnreadCount(0);
      toast.success("All time intimations marked as read");
    } catch (err) {
      console.error("Error marking all read:", err);
      toast.error("Failed to mark all as read");
    }
  };

  const handleDelete = async (e, id) => {
    e.stopPropagation();
    try {
      await deleteTimeIntimation(id);
      setIntimations((prev) => prev.filter((it) => it._id !== id));
      setUnreadCount((prev) => Math.max(0, prev - 1));
      toast.success("Intimation removed");
    } catch (err) {
      console.error("Error deleting intimation:", err);
      toast.error("Failed to remove intimation");
    }
  };

  return (
    <div className="relative" ref={popoverRef}>
      {/* Trigger Button */}
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        className={`relative p-2 rounded-full transition-all cursor-pointer flex items-center justify-center ${isOpen
            ? "bg-amber-100/80 text-amber-800"
            : unreadCount > 0
              ? "text-amber-600 hover:text-amber-700 hover:bg-amber-50"
              : "text-on-surface-variant hover:text-primary hover:bg-surface-container"
          }`}
        title={
          unreadCount > 0
            ? `${unreadCount} Low Task Time Reminder(s) from Employees`
            : "Employee Task Time Reminders (<= 4h)"
        }
      >
        <Icon name="alarm" size={22} />
        {unreadCount > 0 && (
          <span className="absolute top-1 right-1 w-4 h-4 bg-amber-500 text-white text-[10px] font-extrabold rounded-full flex items-center justify-center animate-pulse border-2 border-white shadow-xs">
            {unreadCount > 9 ? "9+" : unreadCount}
          </span>
        )}
      </button>

      {/* Popover Card */}
      {isOpen && (
        <div className="absolute right-0 mt-2 w-[340px] sm:w-[400px] bg-white rounded-2xl shadow-2xl border border-outline-variant/30 z-50 overflow-hidden animate-toast-in">
          {/* Header */}
          <div className="px-4 py-3 bg-surface-container-lowest border-b border-outline-variant/20 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-lg bg-amber-50 border border-amber-200 flex items-center justify-center text-amber-700">
                <Icon name="schedule" size={18} />
              </div>
              <div>
                <h4 className="text-sm font-extrabold text-on-surface leading-tight">
                  Task Time Reminders
                </h4>
                <p className="text-[11px] text-on-surface-variant">
                  Employees with ≤ 4h remaining task time
                </p>
              </div>
            </div>

            {unreadCount > 0 && (
              <button
                type="button"
                onClick={handleMarkAllRead}
                className="text-[11px] font-bold text-primary hover:underline hover:text-primary-focus cursor-pointer"
              >
                Mark all read
              </button>
            )}
          </div>

          {/* List */}
          <div className="max-h-[380px] overflow-y-auto divide-y divide-outline-variant/10">
            {isLoading && intimations.length === 0 ? (
              <div className="py-8 text-center text-on-surface-variant text-xs flex flex-col items-center gap-2">
                <div className="animate-spin w-5 h-5 border-2 border-primary/20 border-t-primary rounded-full"></div>
                Loading reminders...
              </div>
            ) : intimations.length === 0 ? (
              <div className="py-10 text-center px-4">
                <div className="w-12 h-12 rounded-full bg-surface-container mx-auto flex items-center justify-center text-on-surface-variant/40 mb-2">
                  <Icon name="check_circle" size={24} />
                </div>
                <p className="text-sm font-bold text-on-surface">No Pending Reminders</p>
                <p className="text-xs text-on-surface-variant mt-0.5">
                  No employee has reported ≤ 4 hours task time remaining.
                </p>
              </div>
            ) : (
              intimations.map((item) => {
                const photoUrl = resolveAvatar(item.employeePhoto);
                return (
                  <div
                    key={item._id}
                    onClick={() => handleOpenEmployeeProjects(item)}
                    className={`p-3.5 transition-colors cursor-pointer group flex items-start gap-3 relative ${item.isRead
                        ? "hover:bg-surface-container-low/50 bg-white"
                        : "bg-amber-50/40 hover:bg-amber-50/80 border-l-4 border-amber-500"
                      }`}
                  >
                    {/* Avatar */}
                    <div className="relative flex-shrink-0">
                      {photoUrl ? (
                        <img
                          src={photoUrl}
                          alt={item.employeeName}
                          className="w-10 h-10 rounded-full object-cover border border-outline-variant/30"
                        />
                      ) : (
                        <div className="w-10 h-10 rounded-full bg-primary/10 text-primary font-black text-sm flex items-center justify-center border border-primary/20">
                          {item.employeeName ? item.employeeName.charAt(0).toUpperCase() : "E"}
                        </div>
                      )}
                      {!item.isRead && (
                        <span className="absolute -top-0.5 -right-0.5 w-3 h-3 bg-amber-500 rounded-full border-2 border-white shadow-xs"></span>
                      )}
                    </div>

                    {/* Content */}
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-1">
                        <h5 className="font-extrabold text-sm text-on-surface truncate group-hover:text-primary transition-colors">
                          {item.employeeName}
                        </h5>
                        <span className="text-[10px] text-on-surface-variant/70 font-medium whitespace-nowrap">
                          {formatTimeAgo(item.createdAt)}
                        </span>
                      </div>

                      {item.employeePosition && (
                        <p className="text-[11px] text-on-surface-variant truncate">
                          {item.employeePosition}
                        </p>
                      )}

                      {/* Remaining hours badge */}
                      <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-black bg-amber-100 text-amber-900 border border-amber-300 shadow-2xs">
                          <Icon name="timer" size={12} className="text-amber-700" />
                          {formatDisplayTime(item.remainingHours, 'Hours')} remaining
                        </span>
                        {item.totalHours > 0 && (
                          <span className="text-[10px] font-semibold text-on-surface-variant bg-surface-container px-1.5 py-0.5 rounded">
                            Total: {formatDisplayTime(item.totalHours, 'Hours')}
                          </span>
                        )}
                        {item.ongoingProjectsCount > 0 && (
                          <span className="text-[10px] font-semibold text-on-surface-variant bg-surface-container px-1.5 py-0.5 rounded">
                            {item.ongoingProjectsCount} Active Project{item.ongoingProjectsCount > 1 ? "s" : ""}
                          </span>
                        )}
                      </div>

                      {/* Custom note if any */}
                      {item.message && (
                        <p className="mt-1.5 text-xs text-on-surface bg-white/80 p-2 rounded-lg border border-outline-variant/30 italic text-pretty">
                          "{item.message}"
                        </p>
                      )}

                      <div className="mt-2 flex items-center justify-between">
                        <span className="text-[11px] font-bold text-primary group-hover:underline flex items-center gap-1">
                          View Ongoing Projects <Icon name="arrow_forward" size={12} />
                        </span>

                        <button
                          type="button"
                          onClick={(e) => handleDelete(e, item._id)}
                          className="text-on-surface-variant/40 hover:text-error p-1 rounded transition-colors"
                          title="Dismiss reminder"
                        >
                          <Icon name="close" size={14} />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Footer */}
          {intimations.length > 0 && (
            <div className="px-4 py-2.5 bg-surface-container-lowest border-t border-outline-variant/20 text-center">
              <button
                type="button"
                onClick={() => {
                  setIsOpen(false);
                  navigate("/admin/employees");
                }}
                className="text-xs font-bold text-primary hover:underline cursor-pointer"
              >
                Go to Employee List →
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default TimeIntimationPopover;
