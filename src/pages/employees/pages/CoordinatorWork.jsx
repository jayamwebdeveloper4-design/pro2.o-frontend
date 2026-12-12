import React, { useState, useEffect, useMemo, useRef } from "react";
import { useSelector } from "react-redux";
import Icon from "../../../components/Icon";
import FrequentlyAccessedStar from "../../../components/FrequentlyAccessedStar";
import { TableLoader } from "../../../components/Loader";
import { useNavigate, useLocation } from "react-router-dom";
import Pagination from "../../../components/Pagination";
import TimePickerInput from "../../../components/TimePickerInput";
import { useToast } from "../../../context/ToastContext";
import { useConfirmation } from "../../../context/ConfirmationContext";
import {
  getCoordinatorTasks,
  getCoordinatorProjects,
  createCoordinatorTask,
  updateCoordinatorTask,
  deleteCoordinatorTask,
} from "../../../api/coordinatorTaskService";
import { formatDateOnly } from "../../../utils/dateFormatter";
import { formatDisplayTime } from "../../../utils/TimeValidation";
const PAGE_SIZE = 20;

// Helper: Calculate minutes between two dates
const getLogMinutes = (start, end) => {
  if (!start || !end) return 0;
  const diffMs = new Date(end) - new Date(start);
  if (isNaN(diffMs) || diffMs <= 0) return 0;
  return Math.max(1, Math.round(diffMs / 60000));
};

const parseLinks = (linkStr) => {
  if (!linkStr) return [];
  const items = String(linkStr).split(/\n|,/).map((s) => s.trim()).filter(Boolean);
  return items.map((item) => {
    let url = item;
    let description = "";
    if (item.includes("|")) {
      const parts = item.split("|");
      url = parts[0].trim();
      description = parts[1].trim();
    } else if (item.includes("(") && item.endsWith(")")) {
      const match = item.match(/^(.*?)\((.*?)\)$/);
      if (match) {
        url = match[1].trim();
        description = match[2].trim();
      }
    }
    const href = url.startsWith("http://") || url.startsWith("https://") ? url : ("https://" + url);
    return { url, href, description };
  });
};

const isValidHttpUrl = (str) => {
  if (!str || typeof str !== 'string') return false;
  const trimmed = str.trim();
  if (!/^https?:\/\//i.test(trimmed)) return false;
  try {
    const url = new URL(trimmed);
    return url.protocol === 'http:' || url.protocol === 'https:';
  } catch (_) {
    return false;
  }
};

// Helper: Format duration
const calculateDuration = (start, end) => {
  if (!start) return "—";
  if (!end) return "In Progress";
  const diffMs = new Date(end) - new Date(start);
  if (isNaN(diffMs) || diffMs < 0) return "—";

  const diffMins = getLogMinutes(start, end);
  const hours = Math.floor(diffMins / 60);
  const mins = diffMins % 60;

  if (hours === 0) {
    return `${mins} min${mins !== 1 ? "s" : ""}`;
  }
  if (mins === 0) {
    return `${hours} hr${hours !== 1 ? "s" : ""}`;
  }
  return `${hours} hr${hours !== 1 ? "s" : ""} ${mins} min${mins !== 1 ? "s" : ""}`;
};

// Helper: Format minutes into hrs string
const formatMinutes = (minutes) => {
  if (!minutes || minutes <= 0) return "0 hrs";
  const hours = Math.floor(minutes / 60);
  const mins = minutes % 60;
  if (hours === 0) return `${mins} min${mins !== 1 ? "s" : ""}`;
  if (mins === 0) return `${hours} hr${hours !== 1 ? "s" : ""}`;
  return `${hours} hr${hours !== 1 ? "s" : ""} ${mins} min${mins !== 1 ? "s" : ""}`;
};

// Helper: Calculate total overall actual minutes for a task across all completed logs + running log
const getTaskOverallMinutes = (task, nowTick) => {
  if (!task) return 0;

  let completedMins = 0;
  if (Array.isArray(task.logs) && task.logs.length > 0) {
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

  // Base minutes from completed logs or stored actualMinutes
  const baseMinutes = Math.max(completedMins, Number(task.actualMinutes) || 0);

  // If there's an active running log, add its elapsed time to the base minutes
  const runningLog = Array.isArray(task.logs)
    ? task.logs.find((l) => !l.endTime)
    : null;

  if (runningLog && runningLog.startTime) {
    const startMs = new Date(runningLog.startTime).getTime();
    const currentMs = nowTick ? new Date(nowTick).getTime() : Date.now();
    const diffMs = currentMs - startMs;
    if (!isNaN(diffMs) && diffMs > 0) {
      const runningMins = Math.round(diffMs / 60000);
      if (baseMinutes === 0 && runningMins === 0) {
        return 1; // Show at least 1 min when actively running
      }
      return baseMinutes + runningMins;
    }
    if (baseMinutes === 0) return 1;
  }

  return baseMinutes;
};

// Helper: Format 12h time string
const formatTime12 = (dateObj) => {
  if (!dateObj) return "";
  const d = new Date(dateObj);
  if (isNaN(d.getTime())) return "";
  let hours = d.getHours();
  const minutes = String(d.getMinutes()).padStart(2, "0");
  const ampm = hours >= 12 ? "PM" : "AM";
  hours = hours % 12;
  hours = hours ? hours : 12;
  return `${String(hours).padStart(2, "0")}:${minutes} ${ampm}`;
};

// Helper: Parse time string and ampm to Date
const parseTimeStringToDate = (dateStr, timeStr, ampm) => {
  if (!timeStr) return new Date();
  const [hStr, mStr] = timeStr.split(":");
  let h = parseInt(hStr, 10) || 0;
  const m = parseInt(mStr, 10) || 0;
  if (ampm === "PM" && h < 12) h += 12;
  if (ampm === "AM" && h === 12) h = 0;
  const d = new Date(dateStr);
  d.setHours(h, m, 0, 0);
  return d;
};

// Helper: Extract URL from description if present
const extractUrl = (text) => {
  if (!text) return null;
  const match = text.match(/(https?:\/\/[^\s]+)/i);
  return match ? match[0] : null;
};

// Status Badge Styling matching MyProject screenshot
const getStatusBadgeColor = (status) => {
  switch (status) {
    case "Completed":
      return "bg-green-50 text-green-800 border-green-200";
    case "In Progress":
      return "bg-blue-50 text-blue-800 border-blue-200";
    case "Pending":
      return "bg-orange-50 text-orange-800 border-orange-200";
    case "On Hold":
      return "bg-amber-50 text-amber-800 border-amber-200";
    case "Not Started":
    default:
      return "bg-gray-100 text-gray-600 border-gray-300";
  }
};


// Reusable Searchable Select dropdown for project / developer picking
const SearchableSelect = ({
  id,
  value,
  onChange,
  options = [],
  placeholder = "Select or search...",
  className = "",
  dropdownClassName = "max-h-56",
  allowNone = true,
  noneLabel = "— None (General Task) —"
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [search, setSearch] = useState("");
  const containerRef = useRef(null);

  const selectedOpt = useMemo(() => {
    return options.find((opt) => String(opt._id) === String(value));
  }, [options, value]);

  useEffect(() => {
    if (!isOpen) {
      setSearch(selectedOpt ? (selectedOpt.projectName || selectedOpt.name || "") : "");
    }
  }, [isOpen, selectedOpt]);

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (containerRef.current && !containerRef.current.contains(event.target)) {
        setIsOpen(false);
        setSearch(selectedOpt ? (selectedOpt.projectName || selectedOpt.name || "") : "");
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [selectedOpt]);

  const filteredOptions = useMemo(() => {
    if (!search || (selectedOpt && search.trim() === (selectedOpt.projectName || selectedOpt.name || "").trim())) {
      return options;
    }
    const q = search.toLowerCase().trim();
    return options.filter((opt) => {
      const label = (opt.projectName || opt.name || "").toLowerCase();
      const client = (opt.clientName || "").toLowerCase();
      return label.includes(q) || client.includes(q);
    });
  }, [options, search, selectedOpt]);

  const handleSelect = (opt) => {
    if (!opt) {
      onChange("", "");
      setSearch("");
    } else {
      onChange(opt._id, opt.projectName || opt.name || "");
      setSearch(opt.projectName || opt.name || "");
    }
    setIsOpen(false);
  };

  return (
    <div ref={containerRef} className={`relative ${className}`}>
      <div
        className={`relative flex items-center rounded-xl border bg-slate-50 transition-all ${isOpen
            ? "border-emerald-500 ring-2 ring-emerald-500/20 bg-white"
            : "border-slate-200 hover:border-slate-300"
          }`}
      >
        <input
          id={id}
          type="text"
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            if (!isOpen) setIsOpen(true);
          }}
          onFocus={() => {
            setIsOpen(true);
            setSearch("");
          }}
          placeholder={placeholder}
          className="w-full h-11 px-3.5 bg-transparent text-slate-800 font-medium focus:outline-none text-sm pr-10 cursor-text"
          autoComplete="off"
        />
        <button
          type="button"
          onClick={() => setIsOpen((prev) => !prev)}
          className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer flex items-center justify-center p-1 rounded-full transition-colors"
        >
          <Icon
            name="keyboard_arrow_down"
            size={18}
            className={`transition-transform duration-200 ${isOpen ? "rotate-180 text-emerald-600" : ""}`}
          />
        </button>
      </div>

      {isOpen && (
        <div
          className={`absolute z-50 left-0 right-0 mt-1.5 bg-white border border-slate-200 rounded-xl shadow-xl overflow-hidden ${dropdownClassName}`}
        >
          <div className="max-h-56 overflow-y-auto divide-y divide-slate-100 custom-scrollbar">
            {allowNone && (
              <button
                type="button"
                onClick={() => handleSelect(null)}
                className={`w-full text-left px-3.5 py-2.5 text-xs font-semibold transition-colors flex items-center justify-between cursor-pointer ${!value
                    ? "bg-emerald-50 text-emerald-700 font-bold"
                    : "text-slate-500 hover:bg-slate-50"
                  }`}
              >
                <span>{noneLabel}</span>
                {!value && <Icon name="check" size={16} className="text-emerald-600" />}
              </button>
            )}
            {filteredOptions.length > 0 ? (
              filteredOptions.map((opt) => {
                const isSelected = String(opt._id) === String(value);
                const title = opt.projectName || opt.name || "Untitled";
                return (
                  <button
                    key={opt._id}
                    type="button"
                    onClick={() => handleSelect(opt)}
                    className={`w-full text-left px-3.5 py-2.5 text-sm transition-colors flex items-center justify-between cursor-pointer ${isSelected
                        ? "bg-emerald-50 text-emerald-800 font-bold"
                        : "text-slate-700 hover:bg-slate-50 font-medium"
                      }`}
                  >
                    <div className="flex flex-col min-w-0 pr-2">
                      <span className="truncate">{title}</span>
                      {opt.clientName && (
                        <span className="text-[11px] text-slate-400 font-normal truncate">
                          Client: {opt.clientName}
                        </span>
                      )}
                    </div>
                    {isSelected && (
                      <Icon name="check" size={16} className="text-emerald-600 flex-shrink-0" />
                    )}
                  </button>
                );
              })
            ) : (
              <div className="px-3.5 py-4 text-center text-xs text-slate-400 font-medium">
                No matching projects found
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

const CoordinatorWork = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const toast = useToast();
  const confirm = useConfirmation();
  const loggedInUser = useSelector((state) => state.auth.user);
  const currentEmpId =
    loggedInUser?.id || loggedInUser?._id || localStorage.getItem("lastEmployeeId") || "";

  // Main tasks & state
  const [tasks, setTasks] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState("All");
  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalItems, setTotalItems] = useState(0);

  // Stop Modal State
  const [isStopModalOpen, setIsStopModalOpen] = useState(false);
  const [stoppingTask, setStoppingTask] = useState(null);
  const [stoppingLog, setStoppingLog] = useState(null);
  const [stopEndTime, setStopEndTime] = useState("");
  const [stopAmPm, setStopAmPm] = useState("AM");
  const [stopStatus, setStopStatus] = useState("Completed");
  const [stopCompletionUrls, setStopCompletionUrls] = useState([""]);
  const handleAddStopCompletionUrl = () => setStopCompletionUrls((prev) => [...prev, ""]);
  const handleRemoveStopCompletionUrl = (idx) => setStopCompletionUrls((prev) => prev.filter((_, i) => i !== idx));
  const handleStopCompletionUrlChange = (idx, val) => setStopCompletionUrls((prev) => prev.map((item, i) => (i === idx ? val : item)));
  const [stopLinkDescription, setStopLinkDescription] = useState("");

  // Standalone Link Modal State (For submitting or updating completion link directly)
  const [isLinkModalOpen, setIsLinkModalOpen] = useState(false);
  const [linkTask, setLinkTask] = useState(null);
  const [modalCompletionUrls, setModalCompletionUrls] = useState([""]);
  const handleAddModalCompletionUrl = () => setModalCompletionUrls((prev) => [...prev, ""]);
  const handleRemoveModalCompletionUrl = (idx) => setModalCompletionUrls((prev) => prev.filter((_, i) => i !== idx));
  const handleModalCompletionUrlChange = (idx, val) => setModalCompletionUrls((prev) => prev.map((item, i) => (i === idx ? val : item)));
  const [modalLinkDescription, setModalLinkDescription] = useState("");
  const [isSubmittingLink, setIsSubmittingLink] = useState(false);

  // Details Modal State
  const [viewingTask, setViewingTask] = useState(null);
  const [isDetailsModalOpen, setIsDetailsModalOpen] = useState(false);

  // Add / Edit Task Modal State (Employee only edits title, description, est time, and link requirement)
  const [isTaskModalOpen, setIsTaskModalOpen] = useState(false);
  const [editingTask, setEditingTask] = useState(null);
  // Projects List for Coordinator Task Assignment
  const [projectsList, setProjectsList] = useState([]);
  const [taskFormProjectId, setTaskFormProjectId] = useState("");
  const [taskFormProjectName, setTaskFormProjectName] = useState("");
  const [taskFormTitle, setTaskFormTitle] = useState("");
  const [taskFormDescription, setTaskFormDescription] = useState("");
  const [taskFormTime, setTaskFormTime] = useState("");
  const [taskFormTimeType, setTaskFormTimeType] = useState("Hours");
  const [taskFormRequireCompletionLink, setTaskFormRequireCompletionLink] = useState("No");
  const [isSubmittingTask, setIsSubmittingTask] = useState(false);

  const [serverActiveTask, setServerActiveTask] = useState(null);
  const [taskAccessPermissions, setTaskAccessPermissions] = useState(null);

  // Check employee permissions for Task and Timesheet Manual
  const { canAddTask, canEditTask, hasManualTimesheetAccess } = useMemo(() => {
    // Admin or subadmin always has full access
    if (loggedInUser?.role === "admin" || loggedInUser?.role === "subadmin") {
      return { canAddTask: true, canEditTask: true, hasManualTimesheetAccess: true };
    }

    const accessList = [
      ...(Array.isArray(taskAccessPermissions) ? taskAccessPermissions : []),
      ...(Array.isArray(loggedInUser?.editAccess) ? loggedInUser.editAccess : []),
    ];

    const taskPermission = accessList.find((a) => {
      if (!a || !a.name) return false;
      const norm = a.name.trim().toLowerCase().replace(/[-_\s]/g, "");
      return norm === "coordinatortask" || norm === "task";
    });

    const timesheetPermission = accessList.find((a) => {
      if (!a || !a.name) return false;
      const norm = a.name.trim().toLowerCase().replace(/[-_\s]/g, "");
      return norm.includes("timesheet");
    });

    return {
      canAddTask: Boolean(taskPermission?.canAdd),
      canEditTask: Boolean(taskPermission?.canEdit),
      hasManualTimesheetAccess: Boolean(
        timesheetPermission && (timesheetPermission.canAdd || timesheetPermission.canEdit)
      ),
    };
  }, [loggedInUser, taskAccessPermissions]);

  // Live timer tick for active in-progress task duration
  const [currentTimeTick, setCurrentTimeTick] = useState(Date.now());
  useEffect(() => {
    const timer = setInterval(() => setCurrentTimeTick(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  // Fetch coordinator tasks assigned to this employee (server-side paginated & filtered)
  const fetchMyCoordinatorTasks = async (page = currentPage, status = statusFilter, search = searchTerm) => {
    try {
      setIsLoading(true);
      const params = {
        page,
        limit: PAGE_SIZE,
      };
      if (currentEmpId) {
        params.assignedTo = currentEmpId;
      }
      if (status && status !== "All") {
        params.status = status;
      }
      if (search && search.trim()) {
        params.search = search.trim();
      }

      const res = await getCoordinatorTasks(params);
      if (res && res.success) {
        if (res.activeRunningTask) {
          setServerActiveTask(res.activeRunningTask);
        } else {
          setServerActiveTask(null);
        }

        // Store employee access from CoordinatorTask response
        if (res.userAccess && Array.isArray(res.userAccess)) {
          setTaskAccessPermissions(res.userAccess);
        }

        const myTasks = res.data || [];

        if (!res.userAccess && myTasks.length > 0) {
          const firstWithAccess = myTasks.find(
            (t) => (t.accesses && t.accesses.length > 0) || (t.employeeAccess && t.employeeAccess.length > 0)
          );
          if (firstWithAccess) {
            if (firstWithAccess.accesses && firstWithAccess.accesses.length > 0) {
              setTaskAccessPermissions(firstWithAccess.accesses);
            } else if (Array.isArray(firstWithAccess.employeeAccess)) {
              const matched = firstWithAccess.employeeAccess.find(
                (ea) => String(ea.employeeId) === String(currentEmpId)
              );
              if (matched && matched.accesses) {
                setTaskAccessPermissions(matched.accesses);
              }
            }
          }
        }

        setTasks(myTasks);

        if (res.pagination) {
          setCurrentPage(res.pagination.currentPage || page);
          setTotalPages(res.pagination.totalPages || 1);
          setTotalItems(res.pagination.totalItems || 0);
        } else {
          setCurrentPage(page);
          setTotalItems(myTasks.length);
          setTotalPages(Math.ceil(myTasks.length / PAGE_SIZE) || 1);
        }
      } else {
        setTasks([]);
        setServerActiveTask(null);
        setTotalItems(0);
        setTotalPages(1);
      }
    } catch (err) {
      console.error("Failed to load coordinator tasks:", err);
      toast.error("Failed to load coordinator tasks");
    } finally {
      setIsLoading(false);
    }
  };


  // Fetch all projects for task creation dropdown
  useEffect(() => {
    const loadProjects = async () => {
      try {
        const res = await getCoordinatorProjects();
        if (res && res.success) {
          setProjectsList(res.data || []);
        }
      } catch (err) {
        console.error("Failed to load projects for coordinator tasks:", err);
      }
    };
    loadProjects();
  }, []);

  const isInitialMount = useRef(true);

  // Auto-open create task modal if navigated from UpdatedLink with autoOpenAddTask flag
  useEffect(() => {
    if (!isLoading && location.state?.autoOpenAddTask) {
      const initName = location.state.initialTaskName || (location.state.referenceTaskName ? `New: ${location.state.referenceTaskName}` : "");
      handleOpenAddTaskModal();
      if (initName) {
        setTaskFormTitle(initName);
      }
      navigate(location.pathname, { replace: true, state: {} });
    }
  }, [isLoading, location.state]);

  useEffect(() => {
    if (isInitialMount.current) {
      isInitialMount.current = false;
      if (currentEmpId) {
        fetchMyCoordinatorTasks(1, statusFilter, searchTerm);
      }
      return;
    }

    const timer = setTimeout(() => {
      setCurrentPage(1);
      fetchMyCoordinatorTasks(1, statusFilter, searchTerm);
    }, 350);

    return () => clearTimeout(timer);
  }, [searchTerm, statusFilter, currentEmpId]);

  const handlePageChange = (newPage) => {
    if (newPage === currentPage || isLoading) return;
    setCurrentPage(newPage);
    fetchMyCoordinatorTasks(newPage, statusFilter, searchTerm);
  };

  // Find currently active running log across all tasks (client state or server-authoritative lookup across 10,000+ records)
  const activeRunningLogInfo = useMemo(() => {
    for (const task of tasks) {
      if (Array.isArray(task.logs)) {
        const runningLog = task.logs.find((l) => !l.endTime);
        if (runningLog) {
          return { task, log: runningLog };
        }
      }
    }
    if (serverActiveTask && Array.isArray(serverActiveTask.logs)) {
      const runningLog = serverActiveTask.logs.find((l) => !l.endTime);
      if (runningLog) {
        return { task: serverActiveTask, log: runningLog };
      }
    }
    return null;
  }, [tasks, serverActiveTask]);

  const STATUS_PRIORITY = {
    "In Progress": 1,
    "Pending": 2,
    "Not Started": 3,
    "On Hold": 4,
    "Completed": 5,
  };

  // Tasks for current page:
  // Active running task at the very top, then sorted by Status:
  // 1. In Progress
  // 2. Pending
  // 3. Not Started
  // 4. On Hold
  // 5. Completed
  // Secondary sort: Latest created first
  const paginatedTasks = useMemo(() => {
    return [...tasks].sort((a, b) => {
      const aRunning = Array.isArray(a.logs) && a.logs.some((l) => !l.endTime);
      const bRunning = Array.isArray(b.logs) && b.logs.some((l) => !l.endTime);

      if (aRunning && !bRunning) return -1;
      if (!aRunning && bRunning) return 1;

      const aStatus = aRunning ? "In Progress" : (a.status || "Not Started");
      const bStatus = bRunning ? "In Progress" : (b.status || "Not Started");

      const aPriority = STATUS_PRIORITY[aStatus] ?? 99;
      const bPriority = STATUS_PRIORITY[bStatus] ?? 99;

      if (aPriority !== bPriority) {
        return aPriority - bPriority;
      }

      const aDate = new Date(a.createdAt || 0).getTime();
      const bDate = new Date(b.createdAt || 0).getTime();
      return bDate - aDate;
    });
  }, [tasks]);

  // Start Time Log for a Task
  const handleStartTaskLog = async (task) => {
    if (!task) return;

    // Check if another task log is currently running
    if (activeRunningLogInfo) {
      toast.error(
        `An active time log is already running for "${activeRunningLogInfo.task.title}". Please stop it before starting another task.`
      );
      return;
    }

    const now = new Date();
    const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;

    const newLog = {
      startTime: now.toISOString(),
      endTime: null,
      date: todayStr,
      status: "In Progress",
      description: task.title,
      durationMinutes: 0,
    };

    // Append log & update task status to "In Progress" (Backend handles timesheet sync)
    const currentLogs = Array.isArray(task.logs) ? [...task.logs] : [];
    const updatedLogs = [...currentLogs, newLog];

    try {
      const payload = {
        status: "In Progress",
        logs: updatedLogs,
      };

      const res = await updateCoordinatorTask(task._id, payload);

      if (res && res.success) {
        const taskTitle = (task.title || "Task").replace(/<[^>]*>/g, '').trim();
        toast.success(`Time log started for "${taskTitle}" at ${formatTime12(now)}`);
        fetchMyCoordinatorTasks();
      } else {
        toast.error(res?.message || "Failed to start time log");
        fetchMyCoordinatorTasks();
      }
    } catch (err) {
      console.error("Failed to update coordinator task:", err);
      const errMsg =
        err?.response?.data?.message ||
        err?.message ||
        "Failed to start task log";
      toast.error(errMsg);
      fetchMyCoordinatorTasks();
    }
  };

  // Open Stop Log Modal
  const handleOpenStopModal = (task, log) => {
    const targetLog =
      log ||
      (Array.isArray(task.logs) ? task.logs.find((l) => !l.endTime) : null);

    if (!targetLog) {
      toast.error("No active running log found for this task.");
      return;
    }

    setStoppingTask(task);
    setStoppingLog(targetLog);

    const now = new Date();
    let hours = now.getHours();
    const ampm = hours >= 12 ? "PM" : "AM";
    hours = hours % 12;
    if (hours === 0) hours = 12;
    const minutes = String(now.getMinutes()).padStart(2, "0");
    const hhStr = String(hours).padStart(2, "0");

    setStopEndTime(`${hhStr}:${minutes}`);
    setStopAmPm(ampm);
    setStopStatus("Completed");
    if (task.completionLink) {
      const parsed = parseLinks(task.completionLink);
      setStopCompletionUrls(parsed.length > 0 ? parsed.map((p) => p.url) : [task.completionLink]);
    } else {
      setStopCompletionUrls([""]);
    }
    setStopLinkDescription(task.linkDescription || "");
    setIsStopModalOpen(true);
  };

  // Check if chosen end time in stop modal is same as start time
  const isSameAsStartTime = useMemo(() => {
    if (!stoppingLog?.startTime || !stopEndTime) return false;
    const startDT = new Date(stoppingLog.startTime);
    const logDateStr =
      stoppingLog.date ||
      (stoppingLog.startTime
        ? stoppingLog.startTime.split("T")[0]
        : new Date().toISOString().split("T")[0]);
    const endDT = parseTimeStringToDate(logDateStr, stopEndTime, stopAmPm);
    const startTotalMins = startDT.getHours() * 60 + startDT.getMinutes();
    const endTotalMins = endDT.getHours() * 60 + endDT.getMinutes();
    return endTotalMins === startTotalMins;
  }, [stoppingLog, stopEndTime, stopAmPm]);

  const isEndTimeBeforeStart = useMemo(() => {
    if (!stoppingLog?.startTime || !stopEndTime) return false;
    const startDT = new Date(stoppingLog.startTime);
    const logDateStr =
      stoppingLog.date ||
      (stoppingLog.startTime
        ? stoppingLog.startTime.split("T")[0]
        : new Date().toISOString().split("T")[0]);
    const endDT = parseTimeStringToDate(logDateStr, stopEndTime, stopAmPm);
    const startTotalMins = startDT.getHours() * 60 + startDT.getMinutes();
    const endTotalMins = endDT.getHours() * 60 + endDT.getMinutes();
    return endTotalMins < startTotalMins;
  }, [stoppingLog, stopEndTime, stopAmPm]);

  // Confirm Stop Log & Update Status
  const handleConfirmStopLog = async (e) => {
    e.preventDefault();

    if (!stoppingTask || !stoppingLog) {
      toast.error("Invalid task or log state");
      return;
    }

    if (!stopStatus) {
      toast.error("Please select a status (Completed or Pending)");
      return;
    }

    // If marking as Completed and task requires completion link, validate input
    const isLinkRequired =
      stoppingTask.requireCompletionLink === "Yes" ||
      stoppingTask.requireCompletionLink === "yes";

    const validStopUrls = stopCompletionUrls.map((u) => (u || "").trim()).filter(Boolean);
    if (stopStatus === "Completed" && isLinkRequired) {
      if (validStopUrls.length === 0 && !stoppingTask.completionLink) {
        toast.error("Please enter at least one completion link to complete this task");
        return;
      }
    }
    if (stopStatus === "Completed" && validStopUrls.length > 0) {
      const invalidUrls = validStopUrls.filter((u) => !isValidHttpUrl(u));
      if (invalidUrls.length > 0) {
        toast.error("Completion links must be valid URLs starting with http:// or https://");
        return;
      }
    }

    const logDateStr =
      stoppingLog.date ||
      (stoppingLog.startTime
        ? stoppingLog.startTime.split("T")[0]
        : new Date().toISOString().split("T")[0]);

    const endDateTime = hasManualTimesheetAccess
      ? parseTimeStringToDate(logDateStr, stopEndTime, stopAmPm)
      : new Date();
    const startDateTime = new Date(stoppingLog.startTime);

    if (isNaN(endDateTime.getTime())) {
      toast.error("Invalid End Time");
      return;
    }

    const startTotalMins = startDateTime.getHours() * 60 + startDateTime.getMinutes();
    const endTotalMins = endDateTime.getHours() * 60 + endDateTime.getMinutes();

    if (endTotalMins === startTotalMins) {
      toast.error("Start Time and End Time cannot be the same");
      return;
    }

    if (endDateTime < startDateTime || endTotalMins < startTotalMins) {
      toast.error("End Time must be after Start Time");
      return;
    }

    const durationMins = getLogMinutes(startDateTime, endDateTime);

    // Update log entry
    const currentLogs = Array.isArray(stoppingTask.logs) ? stoppingTask.logs : [];
    const updatedLogs = currentLogs.map((l) => {
      const isTarget =
        (l._id && stoppingLog._id && String(l._id) === String(stoppingLog._id)) ||
        (!l.endTime && l.startTime === stoppingLog.startTime);

      if (isTarget) {
        return {
          ...l,
          endTime: endDateTime.toISOString(),
          status: stopStatus,
          durationMinutes: durationMins,
        };
      }
      return l;
    });

    const updatePayload = {
      status: stopStatus,
      logs: updatedLogs,
    };

    if (stopStatus === "Completed") {
      const isReq = stoppingTask.requireCompletionLink === "Yes" || stoppingTask.requireCompletionLink === "yes";
      const validUrls = stopCompletionUrls.map((u) => (u || "").trim()).filter(Boolean);
      if (isReq && validUrls.length === 0 && !stoppingTask.completionLink) {
        toast.error("Completion link is required for this task");
        return;
      }
      if (validUrls.length > 0) {
        updatePayload.completionLink = validUrls.join(", ");
        updatePayload.linkDescription = stopLinkDescription ? stopLinkDescription.trim() : "";
        updatePayload.linkAdded = true;
      }
    }

    // Save Coordinator Task status and updated logs (Backend handles timesheet sync & TaskSubmission sync)
    try {
      const res = await updateCoordinatorTask(stoppingTask._id, updatePayload);

      if (res && res.success) {
        toast.success(
          `Time log stopped & task marked as "${stopStatus}" (${calculateDuration(
            startDateTime,
            endDateTime
          )}).`
        );
        setIsStopModalOpen(false);
        setStoppingTask(null);
        setStoppingLog(null);
        setStopCompletionUrls([""]);
        setStopLinkDescription("");
        fetchMyCoordinatorTasks();
      } else {
        toast.error(res?.message || "Failed to stop time log");
      }
    } catch (err) {
      console.error("Failed to stop coordinator task log:", err);
      toast.error("Failed to save stopped time log");
    }
  };

  // Open Standalone Link Modal (Only for non-completed tasks)
  const handleOpenLinkModal = (task) => {
    if (String(task?.status || '').toLowerCase() === "completed") {
      toast.error("Completed tasks cannot be updated with new links");
      return;
    }
    setLinkTask(task);
    if (task.completionLink) {
      const parsed = parseLinks(task.completionLink);
      setModalCompletionUrls(parsed.length > 0 ? parsed.map((p) => p.url) : [task.completionLink]);
    } else {
      setModalCompletionUrls([""]);
    }
    setModalLinkDescription(task.linkDescription || "");
    setIsLinkModalOpen(true);
  };

  const handleCloseLinkModal = () => {
    if (isSubmittingLink) return;
    setIsLinkModalOpen(false);
    setLinkTask(null);
    setModalCompletionUrls([""]);
  };

  const handleSubmitLinkModal = async (e) => {
    e.preventDefault();
    if (!linkTask) return;

    if (String(linkTask?.status || '').toLowerCase() === "completed") {
      toast.error("Completed tasks cannot be updated with new links");
      setIsLinkModalOpen(false);
      return;
    }

    const rawUrls = modalCompletionUrls.map((u) => (u || "").trim()).filter(Boolean);
    if (rawUrls.length === 0) {
      toast.error("Please enter at least one completion link URL");
      return;
    }

    const invalidUrls = rawUrls.filter((u) => !isValidHttpUrl(u));
    if (invalidUrls.length > 0) {
      toast.error("Links must be valid web URLs starting with http:// or https://");
      return;
    }

    try {
      setIsSubmittingLink(true);
      const formattedLinks = rawUrls.join(", ");
      const res = await updateCoordinatorTask(linkTask._id, {
        completionLink: formattedLinks,
        linkDescription: modalLinkDescription.trim(),
        linkAdded: true,
        status: "Completed",
      });

      if (res && res.success) {
        toast.success("Completion link submitted successfully and sent to Updated Link page!");
        setIsLinkModalOpen(false);
        setLinkTask(null);
        fetchMyCoordinatorTasks();
      } else {
        toast.error(res?.message || "Failed to update link");
      }
    } catch (err) {
      console.error("Submit link error:", err);
      toast.error(err?.response?.data?.message || err?.message || "Failed to submit link");
    } finally {
      setIsSubmittingLink(false);
    }
  };

  // Open Details Modal
  const handleOpenDetails = (task) => {
    setViewingTask(task);
    setIsDetailsModalOpen(true);
  };

  // Open Modal for Add Task
  const handleOpenAddTaskModal = () => {
    setEditingTask(null);
    setTaskFormProjectId("");
    setTaskFormProjectName("");
    setTaskFormTitle("");
    setTaskFormDescription("");
    setTaskFormTime("");
    setTaskFormTimeType("Hours");
    setTaskFormRequireCompletionLink("No");
    setIsTaskModalOpen(true);
  };

  // Open Modal for Edit Task (Only title, description, est time, and requireCompletionLink)
  const handleOpenEditTaskModal = (task) => {
    if (String(task?.status || '').toLowerCase() === 'completed') {
      toast.error("Completed tasks cannot be edited");
      return;
    }
    setEditingTask(task);
    const pId = task.projectId?._id || task.projectId || "";
    const pName = task.projectName || (task.projectId?.projectName ? task.projectId.projectName : "");
    setTaskFormProjectId(pId);
    setTaskFormProjectName(pName);
    setTaskFormTitle(task.title || "");
    setTaskFormDescription(task.description || "");
    setTaskFormRequireCompletionLink(task.requireCompletionLink || "No");

    const savedType =
      task.timeType ||
      (task.estimatedMinutes && task.estimatedMinutes < 60 ? "Minutes" : "Hours");
    setTaskFormTimeType(savedType);

    if (
      task.estimatedMinutes !== undefined &&
      task.estimatedMinutes !== null &&
      task.estimatedMinutes > 0
    ) {
      if (savedType === "Minutes") {
        setTaskFormTime(String(task.estimatedMinutes));
      } else {
        const val = +(task.estimatedMinutes / 60).toFixed(2);
        setTaskFormTime(String(val));
      }
    } else if (
      task.taskTime !== undefined &&
      task.taskTime !== null &&
      task.taskTime !== ""
    ) {
      setTaskFormTime(String(task.taskTime));
    } else {
      setTaskFormTime("");
    }

    setIsTaskModalOpen(true);
  };

  // Save Add / Edit Task
  const handleSaveTask = async (e) => {
    e.preventDefault();

    if (!taskFormTitle.trim()) {
      toast.error("Task title is required");
      return;
    }

    if (!taskFormTime || String(taskFormTime).trim() === "") {
      toast.error("Estimated time is required");
      return;
    }

    const num = parseFloat(taskFormTime) || 0;
    const estMinutes =
      taskFormTimeType === "Minutes" ? Math.round(num) : Math.round(num * 60);

    try {
      setIsSubmittingTask(true);

      if (editingTask) {
        // Edit title, description, est time, and requireCompletionLink
        const payload = {
          title: taskFormTitle.trim(),
          projectId: taskFormProjectId || null,
          projectName: taskFormProjectName || "",
          description: taskFormDescription.trim(),
          timeType: taskFormTimeType,
          taskTime: String(taskFormTime).trim(),
          estimatedMinutes: estMinutes,
          requireCompletionLink: taskFormRequireCompletionLink || "No",
        };

        const res = await updateCoordinatorTask(editingTask._id, payload);
        if (res && res.success) {
          toast.success("Task updated successfully");
          setIsTaskModalOpen(false);
          setEditingTask(null);
          fetchMyCoordinatorTasks();
        } else {
          toast.error(res?.message || "Failed to update task");
        }
      } else {
        // Create new Task assigned to currently logged-in employee
        const payload = {
          title: taskFormTitle.trim(),
          projectId: taskFormProjectId || null,
          projectName: taskFormProjectName || "",
          description: taskFormDescription.trim(),
          assignedTo: currentEmpId,
          assignedBy: loggedInUser?.name || "Self",
          timeType: taskFormTimeType,
          taskTime: String(taskFormTime).trim(),
          estimatedMinutes: estMinutes,
          status: "Not Started",
          requireCompletionLink: taskFormRequireCompletionLink || "No",
        };

        const res = await createCoordinatorTask(payload);
        if (res && res.success) {
          toast.success("Task created successfully");
          setIsTaskModalOpen(false);
          fetchMyCoordinatorTasks();
        } else {
          toast.error(res?.message || "Failed to create task");
        }
      }
    } catch (err) {
      console.error("Save task error:", err);
      toast.error(err?.response?.data?.message || err?.message || "Failed to save task");
    } finally {
      setIsSubmittingTask(false);
    }
  };

  // Delete Task with confirmation
  const handleDeleteTask = (task) => {
    if (!task) return;
    confirm({
      title: "Delete Coordinator Task",
      message: `Are you sure you want to delete the task "${task.title}"? This action cannot be undone.`,
      confirmText: "Delete",
      type: "danger",
      onConfirm: async () => {
        try {
          const res = await deleteCoordinatorTask(task._id);
          if (res && res.success) {
            toast.success("Task deleted successfully");
            const targetPage = tasks.length === 1 && currentPage > 1 ? currentPage - 1 : currentPage;
            setCurrentPage(targetPage);
            fetchMyCoordinatorTasks(targetPage, statusFilter, searchTerm);
          } else {
            toast.error(res?.message || "Failed to delete task");
          }
        } catch (err) {
          console.error("Delete task error:", err);
          toast.error(err?.response?.data?.message || err?.message || "Failed to delete task");
        }
      },
    });
  };

  return (
    <div className="space-y-6 animate-fade-in pb-12">
      {/* ── Header Section ────────────────────────────────────────── */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-headline-lg font-headline-lg text-on-surface">
              Coordinator Work
            </h2>
            <FrequentlyAccessedStar
              name="Coordinator Work"
              path="/employees/coordinator-work"
              icon="business_center"
              size={22}
            />
          </div>
          <p className="text-body-md text-on-surface-variant mt-1">
            Overview of the coordinator tasks you are currently assigned to and collaborate on.
          </p>
        </div>
      </div>

      {/* ── Toolbar filters and search (Matching MyProject UI) ─────── */}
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

        {canAddTask && (
          <div className="flex items-center justify-end">
            <button
              onClick={handleOpenAddTaskModal}
              className="h-10 px-5 bg-primary text-white rounded-lg font-bold text-sm hover:brightness-110 active:scale-[0.98] transition-all cursor-pointer shadow-md shadow-primary/20 flex items-center gap-2 flex-shrink-0"
            >
              <Icon name="add" size={18} />
              Add Task
            </button>
          </div>
        )}

        {/* Filter Dropdowns */}
        <div className="flex flex-col sm:flex-row gap-3">
          {/* Status Filter */}
          <div className="flex items-center gap-2">
            <span className="text-xs font-bold text-on-surface-variant uppercase tracking-wider whitespace-nowrap">
              STATUS:
            </span>
            <div className="relative min-w-[140px]">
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
      </div>

      {/* ── Main Tasks Table (Matching My Projects Table UI) ───────── */}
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
                  message="Loading coordinator tasks..."
                  subMessage="Fetching assigned deadlines and task requirements."
                  icon="business_center"
                />
              ) : paginatedTasks.length > 0 ? (
                paginatedTasks.map((task) => {
                  const isTaskRunning =
                    Array.isArray(task.logs) && task.logs.some((l) => !l.endTime);
                  const activeLog = isTaskRunning
                    ? task.logs.find((l) => !l.endTime)
                    : null;

                  const displayStatus = isTaskRunning
                    ? "In Progress"
                    : task.status || "Not Started";

                  const statusColor = getStatusBadgeColor(displayStatus);

                  const overallActMinutes = getTaskOverallMinutes(
                    task,
                    isTaskRunning ? currentTimeTick : null
                  );

                  return (
                    <tr
                      key={task._id}
                      className="hover:bg-surface-container-lowest/50 transition-colors"
                    >
                      {/* 1. Task Column */}
                      <td className="py-3.5 px-4 align-middle">
                        <div className="flex flex-col">
                          {/* Project Badge if associated */}
                          {(task.projectName || task.projectId?.projectName) && (
                            <div className="mb-1">
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200/80">
                                <Icon name="business_center" size={12} className="text-emerald-600" />
                                <span>{task.projectName || task.projectId?.projectName}</span>
                              </span>
                            </div>
                          )}
                          <button
                            type="button"
                            onClick={() => handleOpenDetails(task)}
                            className="font-bold text-primary hover:underline text-sm text-left cursor-pointer transition-all block"
                          >
                            {task.title}
                          </button>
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
                          {task.completionLink && (
                            <div className="mt-1 flex items-center gap-1.5 flex-wrap">
                              {parseLinks(task.completionLink).map((lnk, lIdx) => (
                                <a
                                  key={lIdx}
                                  href={lnk.href}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 px-2 py-0.5 bg-blue-50 hover:bg-blue-100 text-blue-700 rounded text-xs font-semibold border border-blue-200 transition-colors max-w-[220px] truncate"
                                  title={lnk.description ? (lnk.url + " (" + lnk.description + ")") : lnk.url}
                                  onClick={(e) => e.stopPropagation()}
                                >
                                  <Icon name="link" size={13} className="flex-shrink-0" />
                                  <span className="truncate">{lnk.url}</span>
                                  <Icon name="open_in_new" size={11} className="flex-shrink-0" />
                                </a>
                              ))}
                            </div>
                          )}
                          {(task.requireCompletionLink === "Yes" || task.requireCompletionLink === "yes") && !task.completionLink && (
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
                        {task.estimatedMinutes > 0
                          ? formatMinutes(task.estimatedMinutes)
                          : task.taskTime
                            ? formatDisplayTime(task.taskTime, task.timeType || "Hours")
                            : "—"}
                      </td>

                      {/* 4. Act Time Column */}
                      <td className="py-3.5 px-4 text-xs text-center whitespace-nowrap align-middle">
                        {isTaskRunning ? (
                          <span className="text-teal-600 font-bold inline-flex items-center gap-1">
                            <Icon name="schedule" size={13} />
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

                      {/* Status Column (Matching screenshot pill badge) */}
                      <td className="py-3.5 px-4 w-[130px] text-center align-middle">
                        <span
                          className={`inline-block px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${statusColor}`}
                        >
                          {displayStatus}
                        </span>
                      </td>

                      {/* Actions Column (Matching green My Work button and chevron) */}
                      <td className="py-3.5 px-4 text-center w-[160px] align-middle">
                        <div className="flex items-center justify-center gap-1.5">
                          {isTaskRunning ? (
                            <button
                              type="button"
                              onClick={() => handleOpenStopModal(task, activeLog)}
                              className="px-3 py-1 text-xs font-bold rounded-lg transition-all shadow-sm whitespace-nowrap bg-error text-white hover:bg-error/90 cursor-pointer active:scale-[0.97] flex items-center justify-center gap-1"
                              title="Stop time log"
                            >
                              <Icon name="stop" size={15} />
                              <span>Stop</span>
                            </button>
                          ) : task.status === "Completed" ? (
                            <span className="text-xs text-green-700 font-bold bg-green-50 border border-green-200 px-2.5 py-0.5 rounded-full inline-flex items-center gap-1">
                              <Icon name="check_circle" size={13} />
                              <span>Completed</span>
                            </span>
                          ) : task.status === "Pending" ? (
                            <button
                              type="button"
                              onClick={() => handleStartTaskLog(task)}
                              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg font-bold text-xs bg-orange-500 text-white hover:brightness-110 active:scale-[0.98] transition-all cursor-pointer shadow-sm shadow-orange-500/20 whitespace-nowrap"
                              title="Continue Task"
                            >
                              <Icon name="play_arrow" size={16} />
                              <span>Continue</span>
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => handleStartTaskLog(task)}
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
                            onClick={() => handleOpenDetails(task)}
                            className="p-1.5 text-on-secondary-container hover:text-primary hover:bg-surface-container rounded-lg transition-colors cursor-pointer inline-flex items-center justify-center"
                            title="View Task Details"
                          >
                            <Icon name="visibility" size={17} />
                          </button>

                          {/* Submit Completion Link button - Only for non-completed tasks where link is required */}
                          {String(task.status || '').toLowerCase() !== "completed" && (task.requireCompletionLink === "Yes" || task.requireCompletionLink === "yes") && (
                            <button
                              type="button"
                              onClick={() => handleOpenLinkModal(task)}
                              className={`p-1.5 rounded-lg transition-colors cursor-pointer inline-flex items-center justify-center ${task.completionLink
                                  ? "text-blue-600 hover:text-blue-800 hover:bg-blue-50"
                                  : "text-purple-600 hover:text-purple-800 hover:bg-purple-50"
                                }`}
                              title={task.completionLink ? "Update Completion Link" : "Submit Completion Link"}
                            >
                              <Icon name="link" size={17} />
                            </button>
                          )}

                          {/* Edit Task (Title, Description, Est Time) */}
                          {canEditTask && String(task.status || '').toLowerCase() !== "completed" && (
                            <button
                              type="button"
                              onClick={() => handleOpenEditTaskModal(task)}
                              className="p-1.5 text-on-secondary-container hover:text-primary hover:bg-surface-container rounded-lg transition-colors cursor-pointer inline-flex items-center justify-center"
                              title="Edit Task"
                            >
                              <Icon name="edit" size={17} />
                            </button>
                          )}

                          {/* Delete Task */}

                          {canEditTask && task.status !== "Completed" && (
                            <button
                              type="button"
                              onClick={() => handleDeleteTask(task)}
                              className="p-1.5 text-slate-400 hover:text-error hover:bg-error/10 rounded-lg transition-colors cursor-pointer inline-flex items-center justify-center"
                              title="Delete Task"
                            >
                              <Icon name="delete" size={17} />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td
                    colSpan="6"
                    className="py-12 text-center text-sm text-on-surface-variant font-medium"
                  >
                    No coordinator tasks found.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Table Footer: Reusable Pagination */}
        {totalItems > 0 && (
          <Pagination
            currentPage={currentPage}
            totalPages={totalPages}
            totalItems={totalItems}
            pageSize={PAGE_SIZE}
            onPageChange={handlePageChange}
            itemLabel="tasks"
            isLoading={isLoading}
          />
        )}
      </div>

      {/* ── 1. Stop Time Log Modal ──────────────────────────────────── */}
      {isStopModalOpen && stoppingLog && stoppingTask && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
          <div
            className="absolute inset-0 bg-slate-900/60 backdrop-blur-md transition-opacity"
            onClick={() => setIsStopModalOpen(false)}
          />
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-[460px] overflow-hidden relative z-10 animate-toast-in border border-slate-100 flex flex-col max-h-[90vh]">
            {/* Modal Header */}
            <div className="px-6 py-4 border-b border-slate-100 flex justify-between items-center bg-slate-50/80 flex-shrink-0">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-error/10 text-error flex items-center justify-center font-bold">
                  <Icon name="stop" size={20} />
                </div>
                <h3 className="text-title-md font-bold text-slate-800">
                  Stop Time Log
                </h3>
              </div>
              <button
                onClick={() => setIsStopModalOpen(false)}
                className="p-1.5 rounded-full text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 transition-colors cursor-pointer flex items-center justify-center"
              >
                <Icon name="close" size={18} />
              </button>
            </div>

            {/* Modal Form */}
            <form onSubmit={handleConfirmStopLog} className="flex flex-col flex-1 overflow-hidden min-h-0">
              <div className="p-6 space-y-4 overflow-y-auto flex-1 custom-scrollbar">
                {/* Task Details Summary Card */}
                <div className="bg-slate-50 p-4 rounded-xl border border-slate-200/70 space-y-1.5">
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                    Work Description
                  </span>
                  <h4 className="text-sm font-bold text-slate-800">
                    {stoppingTask.title}
                  </h4>
                  <div className="pt-2 text-xs text-slate-500 flex items-center justify-between border-t border-slate-200/60">
                    <span>
                      Date:{" "}
                      <strong>
                        {formatDateOnly(stoppingLog.date || stoppingLog.startTime)}
                      </strong>
                    </span>
                    <span>
                      Start Time:{" "}
                      <strong>{formatTime12(stoppingLog.startTime)}</strong>
                    </span>
                  </div>
                </div>

                {/* End Time Input (Manual Entry if access granted, else disabled / automatic current time) */}
                {hasManualTimesheetAccess ? (
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <label
                        className="font-semibold text-xs text-slate-600"
                        htmlFor="stopEndTimeInput"
                      >
                        End Time <span className="text-error">*</span>
                      </label>
                      <button
                        type="button"
                        onClick={() => {
                          const now = new Date();
                          let hours = now.getHours();
                          const ampm = hours >= 12 ? "PM" : "AM";
                          hours = hours % 12;
                          if (hours === 0) hours = 12;
                          const minutes = String(now.getMinutes()).padStart(2, "0");
                          const hhStr = String(hours).padStart(2, "0");
                          setStopEndTime(`${hhStr}:${minutes}`);
                          setStopAmPm(ampm);
                        }}
                        className="text-[11px] text-primary hover:underline font-bold cursor-pointer flex items-center gap-1"
                      >
                        <Icon name="schedule" size={13} />
                        Set Current Time
                      </button>
                    </div>
                    <TimePickerInput
                      id="stopEndTimeInput"
                      value={stopEndTime}
                      amPm={stopAmPm}
                      onChangeTime={(t) => setStopEndTime(t)}
                      onChangeAmPm={(a) => setStopAmPm(a)}
                      className="w-full justify-between"
                    />
                    {isSameAsStartTime && (
                      <p className="text-[11px] font-semibold text-error mt-1 flex items-center gap-1">
                        <Icon name="error" size={14} />
                        Start time and End time cannot be the same
                      </p>
                    )}
                    {isEndTimeBeforeStart && (
                      <p className="text-[11px] font-semibold text-error mt-1 flex items-center gap-1">
                        <Icon name="error" size={14} />
                        End Time must be after Start Time
                      </p>
                    )}
                  </div>
                ) : (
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
                        {stopEndTime} {stopAmPm}
                      </span>
                      <span className="text-xs text-slate-400 font-normal">Auto-recorded</span>
                    </div>
                  </div>
                )}

                {/* Status Selection Dropdown */}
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
                      <option value="" disabled>
                        Select Status...
                      </option>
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
                        {(stoppingTask.requireCompletionLink === "Yes" || stoppingTask.requireCompletionLink === "yes") && (
                          <span className="text-error font-bold">* (Required)</span>
                        )}
                      </label>
                      {(stoppingTask.requireCompletionLink === "Yes" || stoppingTask.requireCompletionLink === "yes") ? (
                        <span className="text-[10px] font-bold text-purple-700 bg-purple-100 px-2 py-0.5 rounded-full border border-purple-200">
                          Link Required by Admin
                        </span>
                      ) : (
                        <span className="text-[10px] text-slate-500 font-medium">Optional</span>
                      )}
                    </div>

                    <div className="flex items-center justify-between mb-1">
                      <span className="text-[11px] text-slate-500">Provide one or more URLs for the completed task</span>
                      <button
                        type="button"
                        onClick={handleAddStopCompletionUrl}
                        className="text-xs font-bold text-emerald-700 hover:text-emerald-800 hover:underline flex items-center gap-1 cursor-pointer transition-colors"
                      >
                        <Icon name="add" size={14} />
                        Add Another Link
                      </button>
                    </div>

                    <div className="space-y-2 max-h-[180px] overflow-y-auto p-1 custom-scrollbar">
                      {stopCompletionUrls.map((urlVal, sIdx) => {
                        const trimmedVal = (urlVal || "").trim();
                        const isInvalid = trimmedVal.length > 0 && !isValidHttpUrl(trimmedVal);
                        return (
                          <div key={sIdx} className="space-y-1">
                            <div className="flex items-center gap-2">
                              <input
                                type="url"
                                required={(stoppingTask.requireCompletionLink === "Yes" || stoppingTask.requireCompletionLink === "yes") && sIdx === 0}
                                value={urlVal}
                                onChange={(e) => handleStopCompletionUrlChange(sIdx, e.target.value)}
                                placeholder={sIdx === 0 ? "https://..." : "https://another-link..."}
                                className={`flex-1 h-10 px-3 bg-white border ${isInvalid
                                    ? "border-red-500 focus:ring-red-500"
                                    : "border-emerald-300 focus:ring-emerald-500"
                                  } rounded-xl text-slate-800 text-xs font-medium focus:outline-none focus:ring-2 transition-all shadow-xs`}
                              />
                              {stopCompletionUrls.length > 1 && (
                                <button
                                  type="button"
                                  onClick={() => handleRemoveStopCompletionUrl(sIdx)}
                                  className="p-2 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-all cursor-pointer flex-shrink-0"
                                  title="Remove link"
                                >
                                  <Icon name="delete" size={16} />
                                </button>
                              )}
                            </div>
                            {isInvalid && (
                              <p className="text-[10px] text-red-500 font-medium pl-1">
                                Link must start with http:// or https://
                              </p>
                            )}
                          </div>
                        );
                      })}
                    </div>

                    <div className="space-y-1">
                      <label className="text-[11px] font-semibold text-slate-600 block">
                        Link Notes / Description (Optional)
                      </label>
                      <textarea
                        rows={1}
                        value={stopLinkDescription}
                        onChange={(e) => {
                          setStopLinkDescription(e.target.value);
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
              </div>

              {/* Action Buttons */}
              <div className="px-6 py-4 border-t border-slate-100 flex justify-end gap-3 bg-slate-50/80 flex-shrink-0">
                <button
                  type="button"
                  onClick={() => setIsStopModalOpen(false)}
                  className="px-5 py-2 border border-slate-300 rounded-xl font-bold text-xs text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer shadow-sm"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={hasManualTimesheetAccess && (isSameAsStartTime || isEndTimeBeforeStart)}
                  className="px-6 py-2 bg-gradient-to-r from-error to-red-600 hover:from-red-600 hover:to-red-700 text-white rounded-xl font-bold text-xs active:scale-[0.98] transition-all cursor-pointer shadow-md shadow-error/20 flex items-center gap-1.5 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <Icon name="check" size={16} />
                  <span>Save & Stop Log</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── 2. Task Details View Modal ─────────────────────────────── */}
      {isDetailsModalOpen && viewingTask && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
          <div
            className="absolute inset-0 bg-slate-900/60 backdrop-blur-md transition-opacity"
            onClick={() => setIsDetailsModalOpen(false)}
          />
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-[550px] overflow-hidden relative z-10 animate-toast-in border border-slate-100 flex flex-col max-h-[85vh]">
            <div className="px-6 py-4 border-b border-slate-100 flex justify-between items-center bg-slate-50/80 flex-shrink-0">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-primary/10 text-primary flex items-center justify-center font-bold">
                  <Icon name="assignment" size={20} />
                </div>
                <h3 className="text-title-md font-bold text-slate-800">
                  Coordinator Task Details
                </h3>
              </div>
              <button
                onClick={() => setIsDetailsModalOpen(false)}
                className="p-1.5 rounded-full text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 transition-colors cursor-pointer flex items-center justify-center"
              >
                <Icon name="close" size={18} />
              </button>
            </div>

            <div className="p-6 space-y-4 overflow-y-auto overflow-x-hidden flex-1 custom-scrollbar">
              {/* Associated Project */}
              {(viewingTask.projectName || viewingTask.projectId?.projectName) && (
                <div>
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                    Associated Project
                  </span>
                  <div className="inline-flex items-center gap-1.5 px-3 py-1 mt-1 rounded-lg text-xs font-bold bg-emerald-50 text-emerald-800 border border-emerald-200">
                    <Icon name="business_center" size={14} className="text-emerald-600" />
                    <span>{viewingTask.projectName || viewingTask.projectId?.projectName}</span>
                  </div>
                </div>
              )}
              <div>
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                  Task Title
                </span>
                <h4 className="text-base font-bold text-slate-800 mt-0.5 break-words [overflow-wrap:anywhere]">
                  {viewingTask.title}
                </h4>
              </div>

              {viewingTask.description && (
                <div className="pt-2 border-t border-slate-100">
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-1">
                    Description & Instructions
                  </span>
                  <div className="text-sm font-medium text-black leading-relaxed bg-slate-50 p-4 rounded-xl border border-slate-200/60 whitespace-pre-wrap break-words [overflow-wrap:anywhere] max-w-full">
                    {viewingTask.description}
                  </div>
                </div>
              )}
              {/* Require Completion Link Indicator */}
              <div className="pt-2 border-t border-slate-100">
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-1">
                  Require Completion Link
                </span>
                <span
                  className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold border ${viewingTask.requireCompletionLink === "Yes" || viewingTask.requireCompletionLink === "yes"
                      ? "bg-purple-50 text-purple-700 border-purple-200"
                      : "bg-gray-100 text-gray-700 border-gray-200"
                    }`}
                >
                  <Icon
                    name={
                      viewingTask.requireCompletionLink === "Yes" || viewingTask.requireCompletionLink === "yes"
                        ? "check_circle"
                        : "cancel"
                    }
                    size={14}
                  />
                  {viewingTask.requireCompletionLink === "Yes" || viewingTask.requireCompletionLink === "yes"
                    ? "Yes - Link Required"
                    : "No - Optional"}
                </span>
              </div>

              {/* Submitted Completion Link */}
              {viewingTask.completionLink ? (
                <div className="space-y-2 bg-blue-50/70 p-3.5 rounded-xl border border-blue-200/80">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-blue-900 uppercase tracking-wider flex items-center gap-1">
                      <Icon name="link" size={15} className="text-blue-600" />
                      Submitted Completion Link
                    </span>
                    <a
                      href="/employees/updated-link"
                      className="text-xs font-bold text-primary hover:underline flex items-center gap-1"
                    >
                      <span>Open Updated Links</span>
                      <Icon name="arrow_forward" size={13} />
                    </a>
                  </div>

                  <div className="space-y-1.5">
                    {parseLinks(viewingTask.completionLink).map((lnk, vIdx) => (
                      <div key={vIdx} className="bg-white p-2.5 rounded-lg border border-blue-200 flex items-center justify-between gap-2">
                        <a
                          href={lnk.href}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-sm font-semibold text-blue-700 hover:underline truncate flex items-center gap-1.5"
                          title={lnk.url}
                        >
                          <span className="truncate">{lnk.url}</span>
                          <Icon name="open_in_new" size={14} className="flex-shrink-0" />
                        </a>
                      </div>
                    ))}
                  </div>

                  {viewingTask.linkDescription && (
                    <div className="text-xs text-slate-700 pt-1">
                      <span className="font-bold">Notes / Description: </span>
                      {viewingTask.linkDescription}
                    </div>
                  )}
                </div>
              ) : (viewingTask.requireCompletionLink === "Yes" || viewingTask.requireCompletionLink === "yes") ? (
                <div className="bg-amber-50 p-3 rounded-lg border border-amber-200 text-xs font-medium text-amber-800 flex items-center gap-2">
                  <Icon name="info" size={16} className="text-amber-600 flex-shrink-0" />
                  <span>Completion link is required to complete this task. Please submit it when stopping and completing the task.</span>
                </div>
              ) : null}
            </div>

            <div className="px-6 py-4 border-t border-slate-100 flex justify-between items-center bg-slate-50/80 flex-shrink-0">
              <div className="flex items-center gap-2">
                {viewingTask.completionLink && (
                  <a
                    href="/employees/updated-link"
                    className="px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg font-bold text-xs flex items-center gap-1 shadow-sm transition-colors"
                  >
                    <Icon name="open_in_new" size={14} />
                    <span>View in Updated Links</span>
                  </a>
                )}
                <button
                  type="button"
                  onClick={() => {
                    const t = viewingTask;
                    setIsDetailsModalOpen(false);
                    handleOpenLinkModal(t);
                  }}
                  className="px-3 py-1.5 bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 rounded-lg font-bold text-xs flex items-center gap-1 transition-colors cursor-pointer"
                >
                  <Icon name="link" size={14} />
                  <span>{viewingTask.completionLink ? "Update Link" : "Submit Link"}</span>
                </button>
              </div>

              <button
                type="button"
                onClick={() => setIsDetailsModalOpen(false)}
                className="px-5 py-2 bg-slate-200 hover:bg-slate-300 text-slate-800 rounded-xl font-bold text-xs transition-colors cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Standalone Submit / Update Completion Link Modal ──────── */}
      {isLinkModalOpen && linkTask && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
          <div
            className="absolute inset-0 bg-slate-900/60 backdrop-blur-md transition-opacity"
            onClick={handleCloseLinkModal}
          />
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-[480px] overflow-hidden relative z-10 animate-toast-in border border-slate-100 flex flex-col max-h-[90vh]">
            <div className="px-6 py-4 border-b border-slate-100 flex justify-between items-center bg-slate-50/80 flex-shrink-0">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center font-bold">
                  <Icon name="link" size={20} />
                </div>
                <div>
                  <h3 className="text-title-md font-bold text-slate-800">
                    {linkTask.completionLink ? "Update Completion Link" : "Submit Completion Link"}
                  </h3>
                  <p className="text-xs text-slate-500">
                    Coordinator Task: {linkTask.title}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={handleCloseLinkModal}
                disabled={isSubmittingLink}
                className="p-1.5 rounded-full text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 transition-colors cursor-pointer flex items-center justify-center disabled:opacity-50"
              >
                <Icon name="close" size={18} />
              </button>
            </div>

            <form onSubmit={handleSubmitLinkModal} className="flex flex-col flex-1 overflow-hidden min-h-0">
              <div className="p-6 space-y-4 overflow-y-auto flex-1 custom-scrollbar">
                <div className="bg-slate-50 p-3 rounded-xl border border-slate-200/70">
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                    Task
                  </span>
                  <span className="text-sm font-bold text-slate-800 block mt-0.5">
                    {linkTask.title}
                  </span>
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <label className="font-semibold text-xs text-slate-700 flex items-center gap-1.5">
                      <span>Completion Link URL(s)</span>
                      <span className="text-error">*</span>
                      {(linkTask.requireCompletionLink === "Yes" || linkTask.requireCompletionLink === "yes") && (
                        <span className="text-[10px] font-bold text-purple-700 bg-purple-100 px-2 py-0.5 rounded-full border border-purple-200">
                          Required
                        </span>
                      )}
                    </label>
                    <button
                      type="button"
                      onClick={handleAddModalCompletionUrl}
                      className="text-xs font-bold text-primary hover:underline flex items-center gap-1 cursor-pointer transition-colors"
                    >
                      <Icon name="add" size={14} />
                      Add Another Link
                    </button>
                  </div>

                  <div className="space-y-2.5 max-h-[220px] overflow-y-auto p-1 custom-scrollbar">
                    {modalCompletionUrls.map((urlVal, mIdx) => {
                      const trimmedVal = (urlVal || "").trim();
                      const isInvalid = trimmedVal.length > 0 && !isValidHttpUrl(trimmedVal);
                      return (
                        <div key={mIdx} className="space-y-1">
                          <div className="flex items-center gap-2">
                            <input
                              type="url"
                              required={mIdx === 0}
                              value={urlVal}
                              onChange={(e) => handleModalCompletionUrlChange(mIdx, e.target.value)}
                              placeholder={mIdx === 0 ? "https://..." : "https://another-link..."}
                              className={`flex-1 h-11 px-3.5 bg-slate-50 border ${isInvalid
                                  ? "border-red-500 focus:ring-red-500"
                                  : "border-slate-200 focus:ring-primary"
                                } rounded-xl text-slate-800 text-sm font-medium focus:outline-none focus:ring-2 focus:border-transparent transition-all`}
                              autoFocus={mIdx === 0}
                            />
                            {modalCompletionUrls.length > 1 && (
                              <button
                                type="button"
                                onClick={() => handleRemoveModalCompletionUrl(mIdx)}
                                className="p-2 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-xl transition-all cursor-pointer flex-shrink-0"
                                title="Remove link"
                              >
                                <Icon name="delete" size={18} />
                              </button>
                            )}
                          </div>
                          {isInvalid && (
                            <p className="text-[11px] text-red-500 font-medium pl-1">
                              Link must start with http:// or https://
                            </p>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="font-semibold text-xs text-slate-700 block" htmlFor="standaloneLinkDescInput">
                    Notes / Description (Optional)
                  </label>
                  <textarea
                    id="standaloneLinkDescInput"
                    rows={2}
                    value={modalLinkDescription}
                    onChange={(e) => setModalLinkDescription(e.target.value)}
                    placeholder="Enter details, PR notes, or covered features..."
                    className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent transition-all resize-none"
                  />
                </div>

                <p className="text-[11px] text-slate-500 leading-relaxed bg-blue-50/50 p-2.5 rounded-lg border border-blue-100">
                  Submitting this link updates the task to <strong>Completed</strong> and sends this entry to the <strong>Updated Link</strong> page for Admin and Employee verification.
                </p>
              </div>

              <div className="px-6 py-4 border-t border-slate-100 flex justify-end gap-3 bg-slate-50/80 flex-shrink-0">
                <button
                  type="button"
                  onClick={handleCloseLinkModal}
                  disabled={isSubmittingLink}
                  className="px-5 py-2 border border-slate-300 rounded-xl font-bold text-xs text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer shadow-sm disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingLink}
                  className="px-6 py-2 bg-primary hover:brightness-110 text-white rounded-xl font-bold text-xs active:scale-[0.98] transition-all cursor-pointer shadow-md shadow-primary/20 flex items-center gap-1.5 disabled:opacity-60"
                >
                  {isSubmittingLink ? (
                    <>
                      <Icon name="sync" size={16} className="animate-spin" />
                      <span>Submitting...</span>
                    </>
                  ) : (
                    <>
                      <Icon name="check" size={16} />
                      <span>{linkTask.completionLink ? "Update & Send Link" : "Submit & Send Link"}</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── 3. Add / Edit Task Modal (Title, Description, Est Time) ── */}
      {isTaskModalOpen && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
          <div
            className="absolute inset-0 bg-slate-900/60 backdrop-blur-md transition-opacity"
            onClick={() => {
              if (!isSubmittingTask) setIsTaskModalOpen(false);
            }}
          />
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-[500px] overflow-hidden relative z-10 animate-toast-in border border-slate-100 flex flex-col max-h-[90vh]">
            {/* Header */}
            <div className="px-6 py-4 border-b border-slate-100 flex justify-between items-center bg-slate-50/80 flex-shrink-0">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-primary/10 text-primary flex items-center justify-center font-bold">
                  <Icon name={editingTask ? "edit" : "add_task"} size={20} />
                </div>
                <h3 className="text-title-md font-bold text-slate-800">
                  {editingTask ? "Edit Coordinator Task" : "Add Coordinator Task"}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => {
                  if (!isSubmittingTask) setIsTaskModalOpen(false);
                }}
                className="p-1.5 rounded-full text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 transition-colors cursor-pointer flex items-center justify-center"
              >
                <Icon name="close" size={18} />
              </button>
            </div>

            {/* Form */}
            <form onSubmit={handleSaveTask} className="flex flex-col flex-1 overflow-hidden min-h-0">
              <div className="p-6 space-y-4 overflow-y-auto flex-1 custom-scrollbar">

                {/* Field 0: Project (Optional / Selectable) */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label
                      htmlFor="taskFormProject"
                      className="font-semibold text-xs text-slate-600 block"
                    >
                      Project <span className="text-slate-400 font-normal">(Optional)</span>
                    </label>
                    {taskFormProjectName && (
                      <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200">
                        Selected: {taskFormProjectName}
                      </span>
                    )}
                  </div>
                  <SearchableSelect
                    id="taskFormProject"
                    value={taskFormProjectId}
                    onChange={(pId, pName) => {
                      setTaskFormProjectId(pId);
                      setTaskFormProjectName(pName);
                    }}
                    options={projectsList}
                    placeholder="Choose or search a project..."
                    allowNone={true}
                    noneLabel="— General Coordinator Task (No Project) —"
                  />
                  <p className="text-[11px] text-slate-500">
                    Associate this task with a client project or leave blank for general coordination work.
                  </p>
                </div>

                {/* Field 1: Task Title */}
                <div className="space-y-1.5">
                  <label
                    htmlFor="taskFormTitle"
                    className="font-semibold text-xs text-slate-600 block"
                  >
                    Task Title <span className="text-error">*</span>
                  </label>
                  <input
                    id="taskFormTitle"
                    type="text"
                    required
                    value={taskFormTitle}
                    onChange={(e) => setTaskFormTitle(e.target.value)}
                    placeholder="Enter task title..."
                    className="w-full h-11 px-3.5 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent transition-all"
                  />
                </div>

                {/* Field 2: Description */}
                <div className="space-y-1.5">
                  <label
                    htmlFor="taskFormDescription"
                    className="font-semibold text-xs text-slate-600 block"
                  >
                    Description
                  </label>
                  <textarea
                    id="taskFormDescription"
                    rows={3}
                    value={taskFormDescription}
                    onChange={(e) => setTaskFormDescription(e.target.value)}
                    placeholder="Describe the task details, links or requirements..."
                    className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent transition-all resize-none"
                  />
                </div>

                {/* Field 3: Est. Time with Hours / Minutes toggle */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label
                      htmlFor="taskFormTime"
                      className="font-semibold text-xs text-slate-600 block"
                    >
                      Estimated Time ({taskFormTimeType === "Minutes" ? "Minutes" : "Hours"}){" "}
                      <span className="text-error">*</span>
                    </label>
                    <div className="flex items-center gap-0.5 bg-slate-100 p-0.5 rounded-lg text-[10px]">
                      <button
                        type="button"
                        onClick={() => setTaskFormTimeType("Hours")}
                        className={`px-2 py-0.5 font-bold rounded cursor-pointer transition-all ${taskFormTimeType !== "Minutes"
                            ? "bg-white text-primary shadow-xs"
                            : "text-slate-600 hover:text-slate-900"
                          }`}
                        title="Hours"
                      >
                        Hours
                      </button>
                      <button
                        type="button"
                        onClick={() => setTaskFormTimeType("Minutes")}
                        className={`px-2 py-0.5 font-bold rounded cursor-pointer transition-all ${taskFormTimeType === "Minutes"
                            ? "bg-white text-primary shadow-xs"
                            : "text-slate-600 hover:text-slate-900"
                          }`}
                        title="Minutes"
                      >
                        Minutes
                      </button>
                    </div>
                  </div>
                  <div className="relative">
                    <input
                      id="taskFormTime"
                      type="text"
                      required
                      value={taskFormTime}
                      onChange={(e) =>
                        setTaskFormTime(e.target.value.replace(/[^0-9.]/g, ""))
                      }
                      placeholder={taskFormTimeType === "Minutes" ? "e.g. 30" : "e.g. 2"}
                      className="w-full h-11 px-3.5 pr-14 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent transition-all"
                    />
                    <span className="absolute right-3.5 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400 pointer-events-none uppercase">
                      {taskFormTimeType === "Minutes" ? "MIN" : "HR"}
                    </span>
                  </div>
                </div>

                {/* Field 4: Require Completion Link (Yes / No) */}
                <div className="space-y-1.5">
                  <label className="font-semibold text-xs text-slate-600 block">
                    Require Completion Link? <span className="text-error">*</span>
                  </label>
                  <div className="flex items-center gap-6 h-11 px-4 bg-slate-50 border border-slate-200 rounded-xl">
                    <label className="flex items-center gap-2 text-sm font-semibold text-slate-800 cursor-pointer">
                      <input
                        type="radio"
                        name="empTaskRequireCompletionLink"
                        value="Yes"
                        checked={taskFormRequireCompletionLink === "Yes"}
                        onChange={(e) => setTaskFormRequireCompletionLink(e.target.value)}
                        className="accent-primary w-4 h-4 cursor-pointer"
                      />
                      <span>Yes</span>
                    </label>
                    <label className="flex items-center gap-2 text-sm font-semibold text-slate-800 cursor-pointer">
                      <input
                        type="radio"
                        name="empTaskRequireCompletionLink"
                        value="No"
                        checked={taskFormRequireCompletionLink === "No"}
                        onChange={(e) => setTaskFormRequireCompletionLink(e.target.value)}
                        className="accent-primary w-4 h-4 cursor-pointer"
                      />
                      <span>No</span>
                    </label>
                  </div>
                  <p className="text-[11px] text-slate-500">
                    If &apos;Yes&apos;, you must enter a completion link when marking this task completed.
                  </p>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="px-6 py-4 border-t border-slate-100 flex justify-end gap-3 bg-slate-50/80 flex-shrink-0">
                <button
                  type="button"
                  onClick={() => setIsTaskModalOpen(false)}
                  disabled={isSubmittingTask}
                  className="px-5 py-2 border border-slate-300 rounded-xl font-bold text-xs text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer shadow-sm disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingTask}
                  className="px-6 py-2 bg-primary hover:brightness-110 text-white rounded-xl font-bold text-xs active:scale-[0.98] transition-all cursor-pointer shadow-md shadow-primary/20 flex items-center gap-1.5 disabled:opacity-60"
                >
                  {isSubmittingTask ? (
                    <>
                      <Icon name="sync" size={16} className="animate-spin" />
                      <span>Saving...</span>
                    </>
                  ) : (
                    <>
                      <Icon name="check" size={16} />
                      <span>{editingTask ? "Update Task" : "Create Task"}</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default CoordinatorWork;
