import React, { useState, useEffect, useMemo, useRef } from "react";
import { useSelector } from "react-redux";
import Icon from "../../../components/Icon";
import FrequentlyAccessedStar from "../../../components/FrequentlyAccessedStar";
import Pagination from "../../../components/Pagination";
import { TableLoader } from "../../../components/Loader";
import { useNavigate, Navigate } from "react-router-dom";
import { useToast } from "../../../context/ToastContext";
import {
  getOtherTasks,
  updateOtherTask,
} from "../../../api/otherTaskService";
import { formatDateOnly } from "../../../utils/dateFormatter";
import { formatDisplayTime } from "../../../utils/TimeValidation";

// Helper to resolve file URLs with backend base URL
const resolveFileUrl = (url) => {
  if (!url) return "";
  if (url.startsWith("http://") || url.startsWith("https://") || url.startsWith("blob:") || url.startsWith("data:")) {
    return url;
  }
  const backendBase = (import.meta.env.VITE_IMAGE_URL || "http://localhost:5000").replace(/\/+$/, "");
  return `${backendBase}${url.startsWith("/") ? "" : "/"}${url}`;
};

const PAGE_SIZE = 20;

const getStatusBadgeColor = (status) => {
  switch (status) {
    case "In Progress":
      return "bg-blue-50 text-blue-700 border-blue-200";
    case "Pending":
      return "bg-orange-50 text-orange-700 border-orange-200";
    case "Completed":
      return "bg-emerald-50 text-emerald-700 border-emerald-200";
    case "On Hold":
      return "bg-amber-50 text-amber-700 border-amber-200";
    case "Not Started":
    default:
      return "bg-gray-100 text-gray-700 border-gray-300";
  }
};

const isValidHttpUrl = (str) => {
  if (!str || typeof str !== "string") return false;
  const trimmed = str.trim();
  if (!/^https?:\/\//i.test(trimmed)) return false;
  try {
    const url = new URL(trimmed);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch (_) {
    return false;
  }
};

const formatMinutes = (minutes) => {
  if (!minutes || minutes <= 0) return "0 mins";
  const hours = Math.floor(minutes / 60);
  const mins = minutes % 60;
  if (hours === 0) return `${mins} min${mins !== 1 ? "s" : ""}`;
  if (mins === 0) return `${hours} hr${hours !== 1 ? "s" : ""}`;
  return `${hours} hr${hours !== 1 ? "s" : ""} ${mins} min${mins !== 1 ? "s" : ""}`;
};

const formatTime12 = (dateStr) => {
  if (!dateStr) return "";
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return "";
  return d.toLocaleTimeString("en-US", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  });
};

const getCurrentTime12 = () => {
  const d = new Date();
  return d.toLocaleTimeString("en-US", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  });
};

const getTaskOverallMinutes = (task, nowTick) => {
  if (!task) return 0;
  let completedMins = 0;
  if (Array.isArray(task.logs)) {
    task.logs.forEach((log) => {
      if (log.startTime && log.endTime) {
        if (typeof log.durationMinutes === "number" && log.durationMinutes > 0) {
          completedMins += log.durationMinutes;
        } else {
          const diffMs = new Date(log.endTime).getTime() - new Date(log.startTime).getTime();
          if (!isNaN(diffMs) && diffMs > 0) {
            completedMins += Math.max(1, Math.round(diffMs / 60000));
          }
        }
      }
    });
  }
  const baseMinutes = Math.max(completedMins, Number(task.actualMinutes) || 0);
  const runningLog = Array.isArray(task.logs) ? task.logs.find((l) => !l.endTime) : null;
  if (runningLog && runningLog.startTime) {
    const startMs = new Date(runningLog.startTime).getTime();
    const curMs = nowTick || Date.now();
    const elapsedMins = Math.max(0, Math.floor((curMs - startMs) / 60000));
    return baseMinutes + elapsedMins;
  }
  return baseMinutes;
};

const OtherWork = () => {
  const toast = useToast();
  const navigate = useNavigate();
  const currentEmployee = useSelector((state) => state.auth?.user || state.auth?.employee);

  const isCoordinator = useMemo(() => {
    if (!currentEmployee) return false;
    const dType = String(currentEmployee.designationType || currentEmployee.positionType || currentEmployee.position || '').toLowerCase().trim();
    return dType === 'co-ordinator' || dType === 'coordinator' || dType.includes('co-ordinator') || dType.includes('coordinator') || dType.includes('coord');
  }, [currentEmployee]);

  if (isCoordinator) {
    return <Navigate to="/employees/coordinator-work" replace />;
  }

  // Priority mapping from normalized employee priorities
  const prioMap = useMemo(() => {
    const map = {};
    if (currentEmployee?.projectPriorities && Array.isArray(currentEmployee.projectPriorities)) {
      currentEmployee.projectPriorities.forEach((item, index) => {
        const rawId = String(item.projectId?._id || item.projectId?.id || item.projectId || item.taskId || "");
        if (rawId) {
          map[rawId] = Number(item.priority) || (index + 1);
        }
      });
    }
    return map;
  }, [currentEmployee?.projectPriorities]);

  // State
  const [tasks, setTasks] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isActionLoading, setIsActionLoading] = useState(false);
  const [nowTick, setNowTick] = useState(Date.now());

  // Search & Filter (Toolbar matching standard projects / coordinator tasks)
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState("All");

  // Pagination
  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalItems, setTotalItems] = useState(0);

  // Lightbox Preview
  const [lightboxImage, setLightboxImage] = useState(null);

  // Stop Log / Status Update Modal State
  const [stopModalTask, setStopModalTask] = useState(null);
  const [stopStatus, setStopStatus] = useState("Pending");
  const [stopLink, setStopLink] = useState("");
  const [stopNotes, setStopNotes] = useState("");

  // Details Modal State
  const [detailsTask, setDetailsTask] = useState(null);

  // Check if any other task is actively running
  const activeRunningTask = useMemo(() => {
    return tasks.find(
      (t) => t.status === "In Progress" || t.logs?.some((l) => !l.endTime)
    );
  }, [tasks]);

  const activeStoppingLog = useMemo(() => {
    if (!stopModalTask || !Array.isArray(stopModalTask.logs)) return null;
    return stopModalTask.logs.find((l) => !l.endTime) || null;
  }, [stopModalTask]);

  // Tick interval for live actual time updates in table
  useEffect(() => {
    const interval = setInterval(() => {
      setNowTick(Date.now());
    }, 15000);
    return () => clearInterval(interval);
  }, []);

  // Fetch Tasks
  const fetchTasks = async (page = 1, status = statusFilter, search = searchTerm) => {
    setIsLoading(true);
    try {
      const params = {
        page,
        limit: PAGE_SIZE,
      };
      if (status && status !== "All") params.status = status;
      if (search && search.trim()) params.search = search.trim();

      const res = await getOtherTasks(params);
      if (res && res.success) {
        const list = res.data || [];
        list.sort((a, b) => {
          const pA = a.priority ?? prioMap[String(a._id)];
          const pB = b.priority ?? prioMap[String(b._id)];
          if (pA !== undefined && pB !== undefined) return pA - pB;
          if (pA !== undefined) return -1;
          if (pB !== undefined) return 1;
          return 0;
        });
        setTasks(list);
        if (res.pagination) {
          const total = Number(res.pagination.totalItems ?? res.pagination.total ?? 0);
          const page = Number(res.pagination.currentPage ?? res.pagination.page ?? 1);
          const pages = Number(res.pagination.totalPages ?? 1);
          setTotalItems(total);
          setTotalPages(pages);
          setCurrentPage(page);
        } else {
          const count = (res.data || []).length;
          setTotalItems(count);
          setTotalPages(Math.ceil(count / PAGE_SIZE) || 1);
          setCurrentPage(page);
        }
      }
    } catch (err) {
      console.error("Failed to load other tasks:", err);
      toast.error("Failed to load your assigned tasks");
    } finally {
      setIsLoading(false);
    }
  };

  const isInitialMount = useRef(true);

  useEffect(() => {
    if (isInitialMount.current) {
      isInitialMount.current = false;
      fetchTasks(1, statusFilter, searchTerm);
      return;
    }
    const timer = setTimeout(() => {
      setCurrentPage(1);
      fetchTasks(1, statusFilter, searchTerm);
    }, 350);
    return () => clearTimeout(timer);
  }, [searchTerm, statusFilter]);

  const handlePageChange = (newPage) => {
    if (newPage === currentPage || isLoading) return;
    setCurrentPage(newPage);
    fetchTasks(newPage, statusFilter, searchTerm);
  };

  // Start / Continue Task
  const handleStartTask = async (task) => {
    if (isActionLoading) return;

    // Concurrency Check: If employee already has another other task running locally
    if (activeRunningTask && String(activeRunningTask._id) !== String(task._id)) {
      toast.error(
        `Another task is already in progress: "${activeRunningTask.title}". Please stop it before starting this task.`,
        8000,
        {
          actionText: "View running task",
          onClick: () => {
            // Scroll to the running task row or highlight it
            const rowEl = document.getElementById(`task-row-${activeRunningTask._id}`);
            if (rowEl) {
              rowEl.scrollIntoView({ behavior: "smooth", block: "center" });
              rowEl.classList.add("ring-2", "ring-primary", "bg-blue-50/60");
              setTimeout(() => {
                rowEl.classList.remove("ring-2", "ring-primary", "bg-blue-50/60");
              }, 4000);
            }
          },
        }
      );
      return;
    }

    setIsActionLoading(true);
    try {
      const nowIso = new Date().toISOString();
      const existingLogs = Array.isArray(task.logs) ? [...task.logs] : [];

      const newLog = {
        startTime: nowIso,
        date: nowIso,
        status: "In Progress",
        description: "Started task work session",
      };

      const payload = {
        status: "In Progress",
        logs: [...existingLogs, newLog],
      };

      const res = await updateOtherTask(task._id, payload);
      if (res.success) {
        toast.success(`Task "${task.title}" is now In Progress!`);
        fetchTasks(currentPage, statusFilter, searchTerm);
      } else {
        toast.error(res.message || "Failed to start task");
      }
    } catch (err) {
      console.error("Start task error:", err);
      const data = err.response?.data;
      const msg = data?.message || err.message || "Failed to start task";
      const runningTask = data?.runningTask;
      const navigatePath = data?.navigatePath || runningTask?.navigatePath;

      if (navigatePath) {
        const actionLabel = runningTask?.type
          ? `View running ${runningTask.type}`
          : "View running task";
        toast.error(msg, 10000, {
          actionText: actionLabel,
          onClick: () => {
            navigate(navigatePath, {
              state: {
                highlightTaskId: runningTask?.taskId,
                targetTaskName: runningTask?.title,
                source: "other-task-warning",
              },
            });
          },
        });
      } else {
        toast.error(msg);
      }
    } finally {
      setIsActionLoading(false);
    }
  };

  // Open Stop Modal
  const handleOpenStopModal = (task) => {
    setStopModalTask(task);
    setStopStatus("Completed");
    setStopLink(task.completionLink || "");
    setStopNotes("");
  };

  const handleCloseStopModal = () => {
    if (isActionLoading) return;
    setStopModalTask(null);
  };

  // Confirm Stop / Finish Task
  const handleSubmitStop = async (e) => {
    e.preventDefault();
    if (!stopModalTask) return;

    if (stopStatus === "Completed" && stopModalTask.requireCompletionLink === "Yes") {
      if (!stopLink.trim()) {
        toast.error("A completion link is required to complete this task");
        return;
      }
      if (!isValidHttpUrl(stopLink.trim())) {
        toast.error("Completion link must start with http:// or https://");
        return;
      }
    }

    setIsActionLoading(true);
    try {
      const nowIso = new Date().toISOString();
      const existingLogs = Array.isArray(stopModalTask.logs)
        ? stopModalTask.logs.map((l) => ({ ...l }))
        : [];

      // Find the open running log
      const openIdx = existingLogs.findIndex((l) => !l.endTime);
      if (openIdx !== -1) {
        const startMs = new Date(existingLogs[openIdx].startTime).getTime();
        const endMs = new Date(nowIso).getTime();
        const durationMins = Math.max(1, Math.round((endMs - startMs) / 60000));

        existingLogs[openIdx].endTime = nowIso;
        existingLogs[openIdx].durationMinutes = durationMins;
        existingLogs[openIdx].status = stopStatus;
        if (stopNotes.trim()) {
          existingLogs[openIdx].description = stopNotes.trim();
        }
      }

      const payload = {
        status: stopStatus,
        logs: existingLogs,
      };

      if (stopStatus === "Completed" && stopLink.trim()) {
        payload.completionLink = stopLink.trim();
        payload.linkAdded = true;
        if (stopNotes.trim()) {
          payload.linkDescription = stopNotes.trim();
        }
      }

      const res = await updateOtherTask(stopModalTask._id, payload);
      if (res.success) {
        toast.success(
          stopStatus === "Completed"
            ? `Task "${stopModalTask.title}" completed successfully!`
            : `Task updated to "${stopStatus}". Timesheet updated.`
        );
        handleCloseStopModal();
        fetchTasks(currentPage, statusFilter, searchTerm);
      } else {
        toast.error(res.message || "Failed to update task");
      }
    } catch (err) {
      console.error("Stop task error:", err);
      toast.error(err.response?.data?.message || "Failed to update task");
    } finally {
      setIsActionLoading(false);
    }
  };

  return (
    <div className="space-y-6 animate-fade-in pb-12">
      {/* ── Header Section (Matching standard project pages) ──────── */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-headline-lg font-headline-lg text-on-surface">Other Tasks</h2>
            <FrequentlyAccessedStar
              name="Other Tasks"
              path="/employees/other-tasks"
              icon="assignment"
              size={22}
            />
          </div>
          <p className="text-body-md text-on-surface-variant mt-1">
            Overview of other tasks assigned to you. Work sessions automatically synchronize with your daily Timesheet.
          </p>
        </div>

        <button
          onClick={() => fetchTasks(currentPage, statusFilter, searchTerm)}
          disabled={isLoading}
          className="p-2.5 rounded-xl border border-outline-variant/30 text-on-surface-variant hover:text-on-surface hover:bg-surface-container-high transition-all"
          title="Refresh"
        >
          <Icon name="refresh" size={20} className={isLoading ? "animate-spin" : ""} />
        </button>
      </div>

      {/* ── Toolbar: Search & Status Filter (Matching standard projects) ── */}
      <div className="flex flex-col lg:flex-row justify-between items-stretch lg:items-center gap-4">
        {/* Search Input */}
        <div className="relative w-full lg:w-[320px] flex-shrink-0">
          <Icon
            name="search"
            size={20}
            className="absolute left-3 top-1/2 -translate-y-1/2 text-on-surface-variant pointer-events-none"
          />
          <input
            type="text"
            placeholder="Search tasks..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full h-11 bg-surface-container-low border border-outline-variant/30 rounded-lg pl-11 pr-10 text-sm text-on-surface placeholder:text-on-surface-variant/70 focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent transition-all"
          />
          {searchTerm && (
            <button
              type="button"
              onClick={() => setSearchTerm("")}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-on-surface-variant hover:text-on-surface cursor-pointer"
            >
              <Icon name="close" size={18} />
            </button>
          )}
        </div>

        {/* Status Filter Dropdown */}
        <div className="flex items-center gap-2">
          <span className="text-xs font-bold text-on-surface-variant uppercase tracking-wider whitespace-nowrap">
            STATUS:
          </span>
          <div className="relative min-w-[150px]">
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="w-full h-11 pl-3 pr-8 bg-surface-container-low border border-outline-variant/30 rounded-lg text-on-surface text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent appearance-none cursor-pointer"
            >
              <option value="All">All</option>
              <option value="Not Started">Not Started</option>
              <option value="In Progress">In Progress</option>
              <option value="Pending">Pending</option>
              <option value="Completed">Completed</option>
              <option value="On Hold">On Hold</option>
            </select>
            <Icon
              name="keyboard_arrow_down"
              size={20}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-on-surface-variant pointer-events-none"
            />
          </div>
        </div>
      </div>

      {/* ── Main Tasks Table (Standard Project Table Style) ────────── */}
      <div className="bg-white rounded-lg shadow-sm border border-outline-variant/30 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[800px]">
            <thead>
              <tr className="bg-surface-container/40 border-b border-outline-variant/20">
                <th className="py-3.5 px-4 text-xs font-bold text-on-surface-variant uppercase tracking-wider">
                  Task
                </th>
                <th className="py-3.5 px-4 text-xs font-bold text-on-surface-variant uppercase tracking-wider w-[130px]">
                  Create Date
                </th>
                <th className="py-3.5 px-4 text-xs font-bold text-on-surface-variant uppercase tracking-wider text-center w-[120px]">
                  Est Time
                </th>
                <th className="py-3.5 px-4 text-xs font-bold text-on-surface-variant uppercase tracking-wider text-center w-[120px]">
                  Act Time
                </th>
                <th className="py-3.5 px-4 text-xs font-bold text-on-surface-variant uppercase tracking-wider text-center w-[130px]">
                  Status
                </th>
                <th className="py-3.5 px-4 text-xs font-bold text-on-surface-variant uppercase tracking-wider text-center w-[160px]">
                  Action
                </th>
              </tr>
            </thead>

            <tbody className="divide-y divide-outline-variant/20">
              {isLoading ? (
                <TableLoader
                  colSpan={6}
                  message="Loading other tasks..."
                  subMessage="Fetching your assigned tasks."
                  icon="assignment"
                />
              ) : tasks.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-16 text-center text-on-surface-variant">
                    <div className="w-14 h-14 mx-auto mb-3 rounded-full bg-surface-container-high flex items-center justify-center text-on-surface-variant/40">
                      <Icon name="assignment" size={28} />
                    </div>
                    <p className="text-sm font-semibold text-on-surface">
                      {searchTerm || statusFilter !== "All"
                        ? "No tasks found matching your filter"
                        : "No tasks assigned to you"}
                    </p>
                    <p className="text-xs text-on-surface-variant mt-1">
                      {searchTerm || statusFilter !== "All"
                        ? "Try clearing your filters to see all tasks"
                        : "Tasks assigned by administrators will appear here"}
                    </p>
                  </td>
                </tr>
              ) : (
                tasks.map((task) => {
                  const isTaskRunning =
                    task.status === "In Progress" ||
                    (Array.isArray(task.logs) && task.logs.some((l) => !l.endTime));

                  const displayStatus = isTaskRunning ? "In Progress" : task.status || "Not Started";
                  const statusColor = getStatusBadgeColor(displayStatus);
                  const overallActMinutes = getTaskOverallMinutes(task, isTaskRunning ? nowTick : null);

                  return (
                    <tr
                      key={task._id}
                      className={`hover:bg-surface-container-lowest/50 transition-colors ${
                        isTaskRunning ? "bg-blue-50/20" : ""
                      }`}
                    >
                      {/* 1. Task Column */}
                      <td className="py-3.5 px-4 align-middle">
                        <div className="flex flex-col">
                          <div className="flex items-center gap-2 flex-wrap">
                            <button
                              type="button"
                              onClick={() => setDetailsTask(task)}
                              className="font-bold text-primary hover:underline text-sm text-left cursor-pointer transition-all"
                            >
                              {task.title}
                            </button>
                            {(() => {
                              const pVal = task.priority ?? prioMap[String(task._id)];
                              if (pVal !== undefined && pVal !== null && task.status !== "Completed") {
                                return (
                                  <span className="px-2 py-0.5 rounded-full bg-primary/10 text-primary font-black text-[11px] whitespace-nowrap inline-block">
                                    Priority #{pVal}
                                  </span>
                                );
                              }
                              return null;
                            })()}
                          </div>
                          {task.description && (
                            <span
                              className="text-xs text-on-surface-variant/70 mt-0.5 truncate max-w-[280px] block"
                              title={task.description}
                            >
                              {task.description.length > 50
                                ? `${task.description.slice(0, 50)}...`
                                : task.description}
                            </span>
                          )}

                          {/* Attachments Indicator */}
                          {task.attachments && task.attachments.length > 0 && (
                            <div className="mt-1 flex items-center gap-1.5 flex-wrap">
                              <button
                                type="button"
                                onClick={() => setDetailsTask(task)}
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100 transition-colors cursor-pointer"
                                title="Click to view attached images/documents"
                              >
                                <Icon name="attach_file" size={12} />
                                <span>{task.attachments.length} attachment{task.attachments.length > 1 ? "s" : ""}</span>
                              </button>
                            </div>
                          )}
                          {task.completionLink && (
                            <div className="mt-1 flex items-center gap-1.5 flex-wrap">
                              <a
                                href={
                                  task.completionLink.startsWith("http")
                                    ? task.completionLink
                                    : `https://${task.completionLink}`
                                }
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 px-2 py-0.5 bg-blue-50 hover:bg-blue-100 text-blue-700 rounded text-xs font-semibold border border-blue-200 transition-colors max-w-[220px] truncate"
                                title={task.completionLink}
                                onClick={(e) => e.stopPropagation()}
                              >
                                <Icon name="link" size={13} className="flex-shrink-0" />
                                <span className="truncate">{task.completionLink}</span>
                                <Icon name="open_in_new" size={11} className="flex-shrink-0" />
                              </a>
                            </div>
                          )}
                          {task.requireCompletionLink === "Yes" && !task.completionLink && (
                            <div className="mt-1">
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-purple-50 text-purple-700 rounded text-[11px] font-bold border border-purple-200">
                                <Icon name="link" size={12} />
                                Link Required
                              </span>
                            </div>
                          )}
                        </div>
                      </td>

                      {/* 2. Create Date Column */}
                      <td className="py-3.5 px-4 text-xs text-on-surface-variant font-medium whitespace-nowrap align-middle">
                        {task.createdAt ? formatDateOnly(task.createdAt) : "—"}
                      </td>

                      {/* 3. Est Time Column */}
                      <td className="py-3.5 px-4 text-xs text-slate-700 font-semibold text-center whitespace-nowrap align-middle">
                        {task.estimatedMinutes > 0 ? formatMinutes(task.estimatedMinutes) : "—"}
                      </td>

                      {/* 4. Act Time Column */}
                      <td className="py-3.5 px-4 text-xs text-center whitespace-nowrap align-middle">
                        {isTaskRunning ? (
                          <span className="text-teal-600 font-bold inline-flex items-center gap-1">
                            <Icon name="schedule" size={13} className="animate-spin" />
                            {formatMinutes(overallActMinutes)}
                          </span>
                        ) : overallActMinutes > 0 ? (
                          <span className="text-primary font-bold">
                            {formatMinutes(overallActMinutes)}
                          </span>
                        ) : (
                          <span className="text-on-surface-variant/40 italic">—</span>
                        )}
                      </td>

                      {/* 5. Status Column (Pill Badge) */}
                      <td className="py-3.5 px-4 w-[130px] text-center align-middle">
                        <span
                          className={`inline-block px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${statusColor}`}
                        >
                          {displayStatus}
                        </span>
                      </td>

                      {/* 6. Action Column */}
                      <td className="py-3.5 px-4 text-center w-[160px] align-middle">
                        <div className="flex items-center justify-center gap-1.5">
                          {isTaskRunning ? (
                            <button
                              type="button"
                              onClick={() => handleOpenStopModal(task)}
                              disabled={isActionLoading}
                              className="px-3.5 py-1.5 text-xs font-bold rounded-lg transition-all shadow-sm whitespace-nowrap bg-red-600 text-white hover:bg-red-700 cursor-pointer active:scale-[0.97] flex items-center justify-center gap-1"
                              title="Stop / Pause Task"
                            >
                              <Icon name="stop" size={15} />
                              <span>Stop</span>
                            </button>
                          ) : task.status === "Completed" ? (
                            <span className="text-xs text-green-700 font-bold bg-green-50 border border-green-200 px-2.5 py-1 rounded-full inline-flex items-center gap-1">
                              <Icon name="check_circle" size={13} />
                              <span>Completed</span>
                            </span>
                          ) : task.status === "Pending" ? (
                            <button
                              type="button"
                              onClick={() => handleStartTask(task)}
                              disabled={isActionLoading}
                              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg font-bold text-xs bg-orange-500 text-white hover:brightness-110 active:scale-[0.98] transition-all cursor-pointer shadow-sm shadow-orange-500/20 whitespace-nowrap"
                              title="Continue Task"
                            >
                              <Icon name="play_arrow" size={16} />
                              <span>Continue</span>
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => handleStartTask(task)}
                              disabled={isActionLoading}
                              className="px-3.5 py-1.5 bg-emerald-600 text-white hover:bg-emerald-700 rounded-lg text-xs font-bold transition-all cursor-pointer inline-flex items-center gap-1.5 shadow-sm shadow-emerald-600/20 active:scale-95 whitespace-nowrap"
                              title="Start Task"
                            >
                              <Icon name="play_arrow" size={16} />
                              <span>Start</span>
                            </button>
                          )}

                          {/* Details Eye Icon Button */}
                          <button
                            type="button"
                            onClick={() => setDetailsTask(task)}
                            className="p-1.5 text-on-surface-variant hover:text-primary hover:bg-surface-container rounded-lg transition-colors cursor-pointer inline-flex items-center justify-center"
                            title="View Task Details"
                          >
                            <Icon name="visibility" size={17} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Table Footer: Reusable Pagination */}
        <Pagination
          currentPage={currentPage}
          totalPages={totalPages}
          totalItems={totalItems}
          pageSize={PAGE_SIZE}
          onPageChange={handlePageChange}
          itemLabel="tasks"
          isLoading={isLoading}
        />
      </div>

      {/* ── Stop Work Log Modal (Normal Task Stop UI) ──────────────── */}
      {stopModalTask && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="absolute inset-0 bg-slate-900/60 backdrop-blur-md transition-opacity"
            onClick={handleCloseStopModal}
          />
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-[500px] overflow-hidden relative z-10 animate-toast-in border border-slate-100 flex flex-col max-h-[90vh]">
            {/* Modal Header */}
            <div className="px-6 py-4 border-b border-slate-100 flex justify-between items-center bg-slate-50/80 flex-shrink-0">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-error/10 text-error flex items-center justify-center font-bold">
                  <Icon name="stop" size={20} />
                </div>
                <h3 className="text-title-md font-bold text-slate-800">
                  Stop Work Log
                </h3>
              </div>
              <button
                type="button"
                onClick={handleCloseStopModal}
                disabled={isActionLoading}
                className="p-1.5 rounded-full text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 transition-colors cursor-pointer flex items-center justify-center"
              >
                <Icon name="close" size={18} />
              </button>
            </div>

            <form onSubmit={handleSubmitStop} className="p-6 space-y-4 overflow-y-auto">
              {/* Task Title & Start Time Info Box */}
              <div className="bg-slate-50 p-4 rounded-xl border border-slate-200/80 space-y-2">
                <div>
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                    Task Title
                  </span>
                  <h4 className="text-sm font-bold text-slate-800 mt-0.5">
                    {stopModalTask.title}
                  </h4>
                </div>
                <div className="pt-2 text-xs text-slate-500 flex items-center justify-between border-t border-slate-200/60">
                  <span>
                    Date:{" "}
                    <strong>
                      {formatDateOnly(activeStoppingLog?.date || activeStoppingLog?.startTime || new Date())}
                    </strong>
                  </span>
                  <span>
                    Start Time:{" "}
                    <strong>
                      {formatTime12(activeStoppingLog?.startTime)}
                    </strong>
                  </span>
                </div>
              </div>

              {/* End Time (Automatic Current Time) */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="font-semibold text-xs text-slate-600">
                    End Time
                  </label>
                  <span className="text-[11px] font-bold text-slate-500 bg-slate-100 px-2.5 py-0.5 rounded-full flex items-center gap-1 border border-slate-200">
                    <Icon name="schedule" size={12} className="text-slate-500" />
                    Automatic Current Time
                  </span>
                </div>
                <div className="h-11 px-3.5 bg-slate-100/90 border border-slate-200 rounded-xl flex items-center justify-between text-slate-700 font-bold text-sm">
                  <span className="flex items-center gap-2">
                    <Icon name="schedule" size={16} className="text-slate-500" />
                    {getCurrentTime12()}
                  </span>
                  <span className="text-xs text-slate-400 font-normal">Auto-recorded</span>
                </div>
              </div>

              {/* Status Selection: Pending & Completed ONLY */}
              <div className="space-y-1.5">
                <label className="font-semibold text-xs text-slate-600" htmlFor="stopStatusSelect">
                  Update Status <span className="text-error">*</span>
                </label>
                <div className="relative">
                  <select
                    id="stopStatusSelect"
                    value={stopStatus}
                    onChange={(e) => setStopStatus(e.target.value)}
                    className="w-full h-11 pl-4 pr-10 bg-white border-2 border-emerald-500 rounded-xl text-slate-800 text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-emerald-500/20 appearance-none cursor-pointer shadow-sm transition-all"
                  >
                    <option value="Completed">
                      Completed (Task Finished)
                    </option>
                    <option value="Pending">
                      Pending (Still Pending / Allows Start Again)
                    </option>
                  </select>
                  <Icon
                    name="keyboard_arrow_down"
                    size={20}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-700 pointer-events-none"
                  />
                </div>
              </div>

              {/* Completion Link Section when Status is Completed */}
              {stopStatus === "Completed" && (
                <div className="space-y-3 p-4 bg-emerald-50/70 border border-emerald-200/80 rounded-xl animate-fade-in">
                  <div className="flex items-center justify-between">
                    <label
                      className="font-bold text-xs text-emerald-950 flex items-center gap-1.5"
                      htmlFor="stopCompletionLinkInput"
                    >
                      <Icon name="link" size={16} className="text-emerald-700" />
                      <span>Completion Link</span>
                      {stopModalTask.requireCompletionLink === "Yes" && (
                        <span className="text-error font-bold">* (Required)</span>
                      )}
                    </label>
                    {stopModalTask.requireCompletionLink === "Yes" ? (
                      <span className="text-[10px] font-bold text-purple-700 bg-purple-100 px-2 py-0.5 rounded-full border border-purple-200">
                        Link Required by Admin
                      </span>
                    ) : (
                      <span className="text-[10px] text-slate-500 font-medium">Optional</span>
                    )}
                  </div>

                  <input
                    id="stopCompletionLinkInput"
                    type="url"
                    required={stopModalTask.requireCompletionLink === "Yes"}
                    value={stopLink}
                    onChange={(e) => setStopLink(e.target.value)}
                    placeholder="https://..."
                    className={`w-full h-11 px-3.5 bg-white border ${
                      stopLink.trim() && !isValidHttpUrl(stopLink.trim())
                        ? "border-red-500 focus:ring-red-500"
                        : "border-emerald-300 focus:ring-emerald-500"
                    } rounded-xl text-slate-800 text-sm font-medium focus:outline-none focus:ring-2 transition-all shadow-xs`}
                  />
                  {stopLink.trim() && !isValidHttpUrl(stopLink.trim()) && (
                    <p className="text-[11px] text-red-500 font-medium">
                      Link must start with http:// or https://
                    </p>
                  )}

                  <div className="space-y-1">
                    <label className="text-[11px] font-semibold text-slate-600 block">
                      Link Notes / Description (Optional)
                    </label>
                    <textarea
                      rows={1}
                      value={stopNotes}
                      onChange={(e) => {
                        setStopNotes(e.target.value);
                        e.target.style.height = 'auto';
                        e.target.style.height = Math.min(e.target.scrollHeight, 180) + 'px';
                      }}
                      onFocus={(e) => {
                        e.target.style.height = 'auto';
                        e.target.style.height = Math.min(e.target.scrollHeight, 180) + 'px';
                      }}
                      placeholder="Brief summary of updates covered, demo notes, or PR details..."
                      className="w-full min-h-[40px] max-h-[180px] p-2.5 bg-white border border-slate-200 rounded-lg text-slate-800 text-xs font-medium focus:outline-none focus:ring-2 focus:ring-emerald-500 transition-all resize-y overflow-y-auto leading-relaxed"
                    />
                  </div>

                  <p className="text-[11px] text-emerald-800/80 leading-relaxed">
                    💡 Submitting this link will automatically record it on the task and send it to the <strong>Updated Link</strong> page for Admin and Employee verification.
                  </p>
                </div>
              )}

              {/* Work Notes when Pending */}
              {stopStatus === "Pending" && (
                <div className="space-y-1 animate-fade-in">
                  <label className="text-xs font-semibold text-slate-600 block">
                    Work Notes / Description (Optional)
                  </label>
                  <textarea
                    rows={2}
                    value={stopNotes}
                    onChange={(e) => setStopNotes(e.target.value)}
                    placeholder="Brief summary of work done during this session..."
                    className="w-full p-3 bg-white border border-slate-200 rounded-xl text-slate-800 text-xs font-medium focus:outline-none focus:ring-2 focus:ring-primary transition-all resize-none"
                  />
                </div>
              )}

              {/* Action Buttons */}
              <div className="pt-4 border-t border-slate-100 flex justify-end gap-3 flex-shrink-0">
                <button
                  type="button"
                  onClick={handleCloseStopModal}
                  disabled={isActionLoading}
                  className="px-5 py-2 border border-slate-300 rounded-xl font-bold text-xs text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer shadow-sm"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isActionLoading}
                  className="px-6 py-2 bg-gradient-to-r from-red-500 to-red-600 hover:from-red-600 hover:to-red-700 text-white rounded-xl font-bold text-xs active:scale-[0.98] transition-all cursor-pointer shadow-md shadow-red-500/20 flex items-center gap-1.5 disabled:opacity-50"
                >
                  <Icon name="check" size={16} />
                  <span>{isActionLoading ? "Stopping..." : "Save & Stop Log"}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── View Details & Logs Modal ─────────────────────────────── */}
      {detailsTask && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm animate-fade-in">
          <div className="bg-surface rounded-2xl border border-outline-variant/30 shadow-2xl w-full max-w-2xl overflow-hidden flex flex-col max-h-[90vh]">
            <div className="px-6 py-4 border-b border-outline-variant/20 flex items-center justify-between bg-surface-container-low">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-emerald-100 text-emerald-800 flex items-center justify-center">
                  <Icon name="visibility" size={18} />
                </div>
                <div>
                  <h3 className="font-bold text-base text-on-surface">{detailsTask.title}</h3>
                  <p className="text-xs text-on-surface-variant">Task Details & Logs</p>
                </div>
              </div>
              <button
                onClick={() => setDetailsTask(null)}
                className="p-1.5 rounded-lg text-on-surface-variant hover:text-on-surface hover:bg-surface-container transition-all"
              >
                <Icon name="close" size={20} />
              </button>
            </div>

            <div className="p-6 space-y-4 overflow-y-auto">
              {/* Summary cards */}
              <div className="grid grid-cols-2 gap-3 bg-surface-container-low p-3.5 rounded-xl border border-outline-variant/20 text-xs">
                <div>
                  <span className="text-on-surface-variant uppercase font-bold text-[10px] block">
                    Estimated Time
                  </span>
                  <span className="font-semibold text-on-surface mt-0.5 block">
                    {formatMinutes(detailsTask.estimatedMinutes)}
                  </span>
                </div>
                <div>
                  <span className="text-on-surface-variant uppercase font-bold text-[10px] block">
                    Actual Time Spent
                  </span>
                  <span className="font-semibold text-emerald-700 mt-0.5 block">
                    {formatMinutes(getTaskOverallMinutes(detailsTask, nowTick))}
                  </span>
                </div>
              </div>

              {/* Description */}
              {detailsTask.description && (
                <div>
                  <h4 className="text-xs font-bold uppercase tracking-wider text-on-surface-variant/80 mb-1">
                    Description
                  </h4>
                  <div className="p-4 bg-surface-container-low rounded-xl border border-outline-variant/20 text-sm md:text-base leading-relaxed text-on-surface whitespace-pre-wrap font-normal select-text break-words">
                    {detailsTask.description}
                  </div>
                </div>
              )}

              {/* Attachments from Admin (Images & Documents) */}
              {detailsTask.attachments && detailsTask.attachments.length > 0 && (
                <div>
                  <h4 className="text-xs font-bold uppercase tracking-wider text-on-surface-variant/80 mb-2 flex items-center gap-1.5">
                    <Icon name="attach_file" size={16} className="text-emerald-600" />
                    <span>Attached Images & Documents ({detailsTask.attachments.length})</span>
                  </h4>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {detailsTask.attachments.map((att, idx) => {
                      const isImg = att.fileType === "image" || /\.(png|jpe?g|webp|gif|svg)$/i.test(att.name || att.url || "");
                      const isPdf = att.fileType === "pdf" || /\.pdf$/i.test(att.name || att.url || "");
                      const isExcel = /\.(xlsx?|csv)$/i.test(att.name || att.url || "");
                      const isWord = /\.(docx?|rtf|txt)$/i.test(att.name || att.url || "");
                      const fileUrl = resolveFileUrl(att.url);

                      return (
                        <div
                          key={att.id || idx}
                          className="flex items-center gap-2.5 p-2.5 rounded-xl border border-outline-variant/20 bg-surface-container-low hover:bg-surface-container transition-all"
                        >
                          {/* Thumbnail / File Icon */}
                          {isImg ? (
                            <div
                              onClick={() => setLightboxImage({ url: fileUrl, title: att.name })}
                              className="w-12 h-12 rounded-lg bg-surface-container-high overflow-hidden border border-outline-variant/30 flex-shrink-0 cursor-pointer relative group/img flex items-center justify-center"
                              title="Click to view image"
                            >
                              <img
                                src={fileUrl}
                                alt={att.name || "Attachment"}
                                className="w-full h-full object-cover group-hover/img:scale-110 transition-transform"
                                onError={(e) => {
                                  e.currentTarget.style.display = "none";
                                  e.currentTarget.nextSibling.style.display = "flex";
                                }}
                              />
                              <div className="hidden w-full h-full items-center justify-center bg-emerald-50 text-emerald-700">
                                <Icon name="image" size={20} />
                              </div>
                              <div className="absolute inset-0 bg-black/40 opacity-0 group-hover/img:opacity-100 transition-opacity flex items-center justify-center text-white">
                                <Icon name="visibility" size={16} />
                              </div>
                            </div>
                          ) : (
                            <div
                              className={`w-12 h-12 rounded-lg flex items-center justify-center flex-shrink-0 ${
                                isPdf
                                  ? "bg-rose-50 text-rose-700 border border-rose-200"
                                  : isExcel
                                  ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                                  : isWord
                                  ? "bg-blue-50 text-blue-700 border border-blue-200"
                                  : "bg-slate-100 text-slate-700 border border-slate-200"
                              }`}
                            >
                              <Icon
                                name={isPdf ? "picture_as_pdf" : isExcel ? "table_chart" : isWord ? "description" : "insert_drive_file"}
                                size={22}
                              />
                            </div>
                          )}

                          {/* File Details */}
                          <div className="flex-1 min-w-0 pr-1">
                            <a
                              href={fileUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-xs font-bold text-on-surface hover:text-emerald-700 truncate block transition-colors"
                              title={att.name || att.originalName}
                            >
                              {att.name || att.originalName || "Attachment"}
                            </a>
                            <div className="flex items-center gap-2 mt-0.5 text-[11px] text-on-surface-variant/70">
                              {att.size && <span>{att.size}</span>}
                              {att.size && <span>•</span>}
                              <span className="capitalize">{att.fileType || "file"}</span>
                            </div>
                          </div>

                          {/* Download / Open Button */}
                          <a
                            href={fileUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            download={att.name || true}
                            className="p-2 rounded-lg text-emerald-700 hover:bg-emerald-50 transition-colors flex items-center justify-center flex-shrink-0"
                            title="Open / Download file"
                          >
                            <Icon name="download" size={18} />
                          </a>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Completion Link */}
              {detailsTask.completionLink && (
                <div>
                  <h4 className="text-xs font-bold uppercase tracking-wider text-on-surface-variant/80 mb-1">
                    Completion Link
                  </h4>
                  <div className="p-3 bg-blue-50/50 rounded-xl border border-blue-200 text-xs">
                    <a
                      href={
                        detailsTask.completionLink.startsWith("http")
                          ? detailsTask.completionLink
                          : `https://${detailsTask.completionLink}`
                      }
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-blue-700 font-semibold underline flex items-center gap-1.5 break-all"
                    >
                      <Icon name="link" size={14} />
                      <span>{detailsTask.completionLink}</span>
                    </a>
                    {detailsTask.linkDescription && (
                      <p className="text-[11px] text-on-surface-variant mt-1.5">
                        {detailsTask.linkDescription}
                      </p>
                    )}
                  </div>
                </div>
              )}

              {/* Work Logs */}
              <div>
                <h4 className="text-xs font-bold uppercase tracking-wider text-on-surface-variant/80 mb-1.5">
                  Work Sessions ({detailsTask.logs?.length || 0})
                </h4>
                {!detailsTask.logs || detailsTask.logs.length === 0 ? (
                  <p className="text-xs text-on-surface-variant text-center py-4 italic">
                    No work sessions recorded yet.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {detailsTask.logs.map((log, idx) => (
                      <div
                        key={idx}
                        className="p-3 rounded-xl border border-outline-variant/20 bg-surface-container-low flex items-center justify-between gap-3 text-xs"
                      >
                        <div>
                          <div className="font-bold text-on-surface">
                            {formatDateOnly(log.date || log.startTime)}
                          </div>
                          <div className="text-on-surface-variant mt-0.5">
                            {formatDisplayTime(log.startTime)} -{" "}
                            {log.endTime ? formatDisplayTime(log.endTime) : "In Progress"}
                          </div>
                          {log.description && (
                            <div className="text-on-surface-variant/80 mt-1 italic">
                              {log.description}
                            </div>
                          )}
                        </div>
                        <div className="text-right">
                          <span
                            className={`inline-block px-2 py-0.5 rounded-full font-bold text-[10px] border ${getStatusBadgeColor(
                              log.status || (log.endTime ? "Completed" : "In Progress")
                            )}`}
                          >
                            {log.status || (log.endTime ? "Completed" : "In Progress")}
                          </span>
                          <div className="font-bold text-on-surface mt-1">
                            {log.endTime ? formatMinutes(log.durationMinutes) : "Running"}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <div className="px-6 py-3 border-t border-outline-variant/20 flex justify-end bg-surface-container-low">
              <button
                onClick={() => setDetailsTask(null)}
                className="px-4 py-2 rounded-xl bg-surface-container-high text-on-surface font-semibold text-xs hover:bg-surface-container transition-all"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Image Lightbox Preview Modal ───────────────────────────── */}
      {lightboxImage && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-fade-in"
          onClick={() => setLightboxImage(null)}
        >
          <div
            className="relative max-w-4xl max-h-[90vh] bg-surface rounded-2xl overflow-hidden shadow-2xl flex flex-col border border-white/10"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-3 border-b border-outline-variant/20 flex items-center justify-between bg-surface-container-low">
              <span className="text-xs font-bold text-on-surface truncate max-w-md">
                {lightboxImage.title || "Image Preview"}
              </span>
              <div className="flex items-center gap-2">
                <a
                  href={lightboxImage.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  download={lightboxImage.title || true}
                  className="p-1.5 rounded-lg text-on-surface-variant hover:text-on-surface hover:bg-surface-container transition-all"
                  title="Open full size / Download"
                >
                  <Icon name="open_in_new" size={18} />
                </a>
                <button
                  type="button"
                  onClick={() => setLightboxImage(null)}
                  className="p-1.5 rounded-lg text-on-surface-variant hover:text-on-surface hover:bg-surface-container transition-all"
                >
                  <Icon name="close" size={18} />
                </button>
              </div>
            </div>
            <div className="p-2 flex items-center justify-center overflow-auto max-h-[80vh] bg-black/40">
              <img
                src={lightboxImage.url}
                alt={lightboxImage.title || "Preview"}
                className="max-w-full max-h-[75vh] object-contain rounded-lg shadow-lg"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default OtherWork;
