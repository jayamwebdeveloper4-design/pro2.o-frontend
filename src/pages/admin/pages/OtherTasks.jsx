import React, { useState, useEffect, useMemo, useRef } from "react";
import Icon from "../../../components/Icon";
import FrequentlyAccessedStar from "../../../components/FrequentlyAccessedStar";
import Pagination from "../../../components/Pagination";
import { TableLoader } from "../../../components/Loader";
import { useNavigate, useLocation } from "react-router-dom";
import { useToast } from "../../../context/ToastContext";
import { useConfirmation } from "../../../context/ConfirmationContext";
import { getEmployees } from "../../../api/employeeService";
import {
  getOtherTasks,
  createOtherTask,
  updateOtherTask,
  deleteOtherTask,
  uploadOtherTaskAttachment,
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

const getStatusBadge = (status) => {
  switch (status) {
    case "In Progress":
      return "bg-blue-50 text-blue-800 border-blue-200";
    case "Pending":
      return "bg-orange-50 text-orange-800 border-orange-200";
    case "Completed":
      return "bg-green-50 text-green-800 border-green-200";
    case "On Hold":
      return "bg-amber-50 text-amber-800 border-amber-200";
    case "Not Started":
    default:
      return "bg-gray-100 text-gray-600 border-gray-300";
  }
};

const SearchableSelect = ({
  value,
  onChange,
  options = [],
  placeholder = "Search employee...",
  className = "",
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [search, setSearch] = useState("");
  const containerRef = useRef(null);

  const selectedItem = useMemo(() => {
    return options.find((opt) => opt._id === value);
  }, [options, value]);

  useEffect(() => {
    if (!isOpen) {
      setSearch(selectedItem ? selectedItem.name : "");
    }
  }, [isOpen, selectedItem]);

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (containerRef.current && !containerRef.current.contains(event.target)) {
        setIsOpen(false);
        setSearch(selectedItem ? selectedItem.name : "");
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [selectedItem]);

  const filteredOptions = useMemo(() => {
    if (!search || (selectedItem && search.trim() === selectedItem.name.trim())) {
      return options;
    }
    const q = search.toLowerCase().trim();
    return options.filter((opt) => opt.name?.toLowerCase().includes(q));
  }, [options, search, selectedItem]);

  const handleSelect = (opt) => {
    onChange(opt._id);
    setSearch(opt.name);
    setIsOpen(false);
  };

  return (
    <div ref={containerRef} className={`relative ${className}`}>
      <div
        className={`relative flex items-center rounded-xl border bg-surface-container-low transition-all ${
          isOpen
            ? "border-emerald-500 ring-2 ring-emerald-500/20"
            : "border-outline-variant/30 hover:border-outline-variant/60"
        }`}
      >
        <input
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
          className="w-full px-3.5 py-2.5 bg-transparent text-sm font-medium text-on-surface placeholder:text-on-surface-variant/40 outline-none rounded-xl"
        />
        <button
          type="button"
          onClick={() => setIsOpen(!isOpen)}
          className="pr-3 text-on-surface-variant hover:text-on-surface"
        >
          <Icon name={isOpen ? "expand_less" : "expand_more"} size={20} />
        </button>
      </div>

      {isOpen && (
        <div className="absolute z-50 left-0 right-0 mt-1 max-h-56 overflow-y-auto rounded-xl border border-outline-variant/30 bg-surface shadow-xl py-1">
          {filteredOptions.length === 0 ? (
            <div className="px-3.5 py-2 text-xs text-on-surface-variant/60">No employee found</div>
          ) : (
            filteredOptions.map((opt) => (
              <div
                key={opt._id}
                onClick={() => handleSelect(opt)}
                className={`px-3.5 py-2 text-sm cursor-pointer transition-colors flex items-center justify-between ${
                  opt._id === value
                    ? "bg-emerald-50 text-emerald-800 font-semibold"
                    : "text-on-surface hover:bg-surface-container-high"
                }`}
              >
                <div>
                  <div className="font-medium">{opt.name}</div>
                  {opt.position && (
                    <div className="text-xs text-on-surface-variant/70">{opt.position}</div>
                  )}
                </div>
                {opt._id === value && <Icon name="check" size={16} className="text-emerald-600" />}
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
};

// Helper: Format minutes into hrs string
const formatMinutes = (minutes) => {
  if (!minutes || minutes <= 0) return "0 mins";
  const hours = Math.floor(minutes / 60);
  const mins = minutes % 60;
  if (hours === 0) return `${mins} min${mins !== 1 ? "s" : ""}`;
  if (mins === 0) return `${hours} hr${hours !== 1 ? "s" : ""}`;
  return `${hours} hr${hours !== 1 ? "s" : ""} ${mins} min${mins !== 1 ? "s" : ""}`;
};

// Helper: Calculate total actual minutes including running timer
const getTaskTotalActualMinutes = (task, nowTick) => {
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

const OtherTasks = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const toast = useToast();
  const confirm = useConfirmation();

  // State
  const [tasks, setTasks] = useState([]);
  const [employees, setEmployees] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [nowTick, setNowTick] = useState(Date.now());

  // Search & Filters
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState("All");

  // Pagination & Server Stats
  const [currentPage, setCurrentPage] = useState(1);
  const pageSize = 20;
  const [totalPages, setTotalPages] = useState(1);
  const [totalItems, setTotalItems] = useState(0);
  const [serverStats, setServerStats] = useState({
    total: 0,
    completed: 0,
    inProgress: 0,
    pending: 0,
    onHold: 0,
    notStarted: 0,
  });

  // Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingTask, setEditingTask] = useState(null);
  const [isViewModalOpen, setIsViewModalOpen] = useState(false);
  const [viewingTask, setViewingTask] = useState(null);

  // Form State
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [assignedTo, setAssignedTo] = useState("");
  const [taskTime, setTaskTime] = useState("");
  const [timeType, setTimeType] = useState("Hours");
  const [requireCompletionLink, setRequireCompletionLink] = useState("No");

  // Attachments State
  const [attachments, setAttachments] = useState([]);
  const [isUploadingFile, setIsUploadingFile] = useState(false);
  const [lightboxImage, setLightboxImage] = useState(null);
  const fileInputRef = useRef(null);

  // Live timer interval for active tasks
  useEffect(() => {
    const hasRunning = tasks.some((t) => t.status === "In Progress" || t.logs?.some((l) => !l.endTime));
    if (!hasRunning) return;
    const interval = setInterval(() => {
      setNowTick(Date.now());
    }, 15000);
    return () => clearInterval(interval);
  }, [tasks]);

  // Load Employees
  const fetchEmployeesList = async () => {
    try {
      const res = await getEmployees();
      let empData = [];
      if (Array.isArray(res)) empData = res;
      else if (res && Array.isArray(res.data)) empData = res.data;
      else if (res && Array.isArray(res.employees)) empData = res.employees;

      const isCoordinatorEmp = (emp) => {
        if (!emp) return false;
        const dType = String(emp.designationType || emp.positionType || "").toLowerCase();
        const pos = String(emp.position || "").toLowerCase();
        return (
          dType.includes("coord") ||
          dType.includes("co-ord") ||
          pos.includes("coord") ||
          pos.includes("co-ord")
        );
      };
      const activeList = empData.filter(
        (e) =>
          !e.isDelete &&
          e.status !== "Inactive" &&
          e.status !== "Relieved" &&
          e.status !== false &&
          !isCoordinatorEmp(e)
      );
      setEmployees(activeList);
    } catch (err) {
      console.error("Failed to load employees:", err);
    }
  };

  // Load Tasks
  const fetchTasks = async (page = 1, status = statusFilter, search = searchTerm) => {
    setIsLoading(true);
    try {
      const params = {
        page,
        limit: pageSize,
      };
      if (status && status !== "All") params.status = status;
      if (search && search.trim()) params.search = search.trim();

      const res = await getOtherTasks(params);
      if (res && res.success) {
        setTasks(res.data || []);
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
          setTotalPages(Math.ceil(count / pageSize) || 1);
          setCurrentPage(page);
        }
        if (res.stats) {
          setServerStats(res.stats);
        }
      }
    } catch (err) {
      console.error("Failed to load other tasks:", err);
      toast.error("Failed to load other tasks");
    } finally {
      setIsLoading(false);
    }
  };

  const isInitialMount = useRef(true);

  // Auto-open create task modal if navigated from UpdatedLink with autoOpenAddTask flag
  useEffect(() => {
    if (!isLoading && location.state?.autoOpenAddTask) {
      const initName = location.state.initialTaskName || (location.state.referenceTaskName ? `New: ${location.state.referenceTaskName}` : "");
      const targetAssignedTo = location.state.assignedTo || "";
      handleOpenAddModal();
      if (initName) {
        setTitle(initName);
      }
      if (targetAssignedTo) {
        setAssignedTo(targetAssignedTo);
      }
      navigate(location.pathname, { replace: true, state: {} });
    }
  }, [isLoading, location.state]);

  useEffect(() => {
    fetchEmployeesList();
  }, []);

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

  // Modal Handlers
  const handleOpenAddModal = () => {
    setEditingTask(null);
    setTitle("");
    setDescription("");
    setAssignedTo("");
    setTaskTime("");
    setTimeType("Hours");
    setRequireCompletionLink("No");
    setAttachments([]);
    setIsModalOpen(true);
  };

  const handleOpenEditModal = (task) => {
    if (String(task?.status || "").toLowerCase() === "completed") {
      toast.error("Completed tasks cannot be edited");
      return;
    }
    setEditingTask(task);
    setTitle(task.title || "");
    setDescription(task.description || "");
    setAssignedTo(task.assignedTo?._id || task.assignedTo || "");
    setRequireCompletionLink(task.requireCompletionLink || "No");
    setAttachments(Array.isArray(task.attachments) ? task.attachments : []);

    const savedType = task.timeType || (task.estimatedMinutes && task.estimatedMinutes < 60 ? "Minutes" : "Hours");
    setTimeType(savedType);

    if (task.estimatedMinutes) {
      if (savedType === "Minutes") {
        setTaskTime(String(task.estimatedMinutes));
      } else {
        const val = +(task.estimatedMinutes / 60).toFixed(2);
        setTaskTime(String(val));
      }
    } else {
      setTaskTime("");
    }
    setIsModalOpen(true);
  };

  const handleCloseModal = () => {
    if (isSubmitting) return;
    setIsModalOpen(false);
    setEditingTask(null);
  };

  const handleOpenViewModal = (task) => {
    setViewingTask(task);
    setIsViewModalOpen(true);
  };

  const handleCloseViewModal = () => {
    setIsViewModalOpen(false);
    setViewingTask(null);
  };

  // Attachment upload handler (supports multiple images / documents)
  const handleFileSelect = async (e) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;

    setIsUploadingFile(true);
    try {
      for (const file of files) {
        try {
          const res = await uploadOtherTaskAttachment(file);
          if (res && res.success && res.file) {
            setAttachments((prev) => [...prev, res.file]);
          } else {
            // Fallback to Base64 data URL if direct upload doesn't respond with file
            const reader = new FileReader();
            reader.onload = () => {
              const ext = file.name.split(".").pop().toLowerCase();
              const isImg = file.type.startsWith("image/") || ["jpg", "jpeg", "png", "webp", "gif"].includes(ext);
              const isPdf = file.type === "application/pdf" || ext === "pdf";
              const sizeMB = (file.size / (1024 * 1024)).toFixed(1);

              setAttachments((prev) => [
                ...prev,
                {
                  id: `att_${Date.now()}_${Math.random()}`,
                  name: file.name,
                  originalName: file.name,
                  fileData: reader.result,
                  url: reader.result,
                  fileType: isImg ? "image" : isPdf ? "pdf" : "document",
                  size: `${sizeMB} MB`,
                  uploadedBy: "Admin",
                  uploadedAt: new Date(),
                },
              ]);
            };
            reader.readAsDataURL(file);
          }
        } catch (uploadErr) {
          console.warn("Direct upload failed, using Base64 fallback:", uploadErr);
          const reader = new FileReader();
          reader.onload = () => {
            const ext = file.name.split(".").pop().toLowerCase();
            const isImg = file.type.startsWith("image/") || ["jpg", "jpeg", "png", "webp", "gif"].includes(ext);
            const isPdf = file.type === "application/pdf" || ext === "pdf";
            const sizeMB = (file.size / (1024 * 1024)).toFixed(1);

            setAttachments((prev) => [
              ...prev,
              {
                id: `att_${Date.now()}_${Math.random()}`,
                name: file.name,
                originalName: file.name,
                fileData: reader.result,
                url: reader.result,
                fileType: isImg ? "image" : isPdf ? "pdf" : "document",
                size: `${sizeMB} MB`,
                uploadedBy: "Admin",
                uploadedAt: new Date(),
              },
            ]);
          };
          reader.readAsDataURL(file);
        }
      }
      toast.success(`${files.length} file(s) attached`);
    } catch (err) {
      console.error("File selection error:", err);
      toast.error("Failed to attach file(s)");
    } finally {
      setIsUploadingFile(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const handleRemoveAttachment = (attId) => {
    setAttachments((prev) => prev.filter((a) => (a.id || a.url) !== attId));
  };

  // Submit Form
  const handleSubmitTask = async (e) => {
    e.preventDefault();
    if (!title.trim()) {
      toast.error("Please enter a task title");
      return;
    }
    if (!assignedTo) {
      toast.error("Please assign an employee");
      return;
    }

    let estMinutes = 0;
    if (taskTime) {
      const val = parseFloat(taskTime) || 0;
      estMinutes = timeType === "Minutes" ? Math.round(val) : Math.round(val * 60);
    }

    const payload = {
      title: title.trim(),
      description: description.trim(),
      assignedTo,
      timeType,
      estimatedMinutes: estMinutes,
      requireCompletionLink,
      attachments,
    };

    setIsSubmitting(true);
    try {
      if (editingTask) {
        const res = await updateOtherTask(editingTask._id, payload);
        if (res.success) {
          toast.success("Other Task updated successfully");
          setIsModalOpen(false);
          setEditingTask(null);
          fetchTasks(currentPage, statusFilter, searchTerm);
        } else {
          toast.error(res.message || "Failed to update task");
        }
      } else {
        const res = await createOtherTask(payload);
        if (res.success) {
          toast.success("Other Task created successfully");
          setIsModalOpen(false);
          setCurrentPage(1);
          fetchTasks(1, statusFilter, searchTerm);
        } else {
          toast.error(res.message || "Failed to create task");
        }
      }
    } catch (err) {
      console.error("Task submit error:", err);
      toast.error(err.response?.data?.message || "Failed to save task");
    } finally {
      setIsSubmitting(false);
    }
  };

  // Delete Task
  const handleDeleteTask = (task) => {
    confirm({
      title: "Delete Other Task",
      message: `Are you sure you want to delete the task "${task.title}"? Associated time entries will be unlinked.`,
      confirmText: "Delete",
      type: "danger",
      onConfirm: async () => {
        try {
          const res = await deleteOtherTask(task._id);
          if (res.success) {
            toast.success("Task deleted successfully");
            const targetPage = tasks.length === 1 && currentPage > 1 ? currentPage - 1 : currentPage;
            setCurrentPage(targetPage);
            fetchTasks(targetPage, statusFilter, searchTerm);
          } else {
            toast.error(res.message || "Failed to delete task");
          }
        } catch (err) {
          console.error("Delete task error:", err);
          toast.error(err.response?.data?.message || "Failed to delete task");
        }
      },
    });
  };

  const stats = serverStats;

  return (
    <div className="space-y-6">
      {/* ── Header Section ────────────────────────────────────────── */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-headline-lg font-headline-lg text-on-surface">Other Tasks</h2>
            <FrequentlyAccessedStar
              name="Other Tasks"
              path="/admin/other-tasks"
              icon="assignment"
              size={22}
            />
          </div>
          <p className="text-body-md text-on-surface-variant mt-1">
            Create, assign, and track ad-hoc tasks with automatic timesheet integration.
          </p>
        </div>

      </div>

      {/* ── Status Summary Cards ──────────────────────────────────── */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Card: Completed */}
        <div
          onClick={() => setStatusFilter(statusFilter === "Completed" ? "All" : "Completed")}
          className={`p-5 rounded-xl border shadow-sm flex items-center gap-4 cursor-pointer transition-all ${
            statusFilter === "Completed"
              ? "bg-emerald-50/70 border-emerald-500 ring-2 ring-emerald-500/20"
              : "bg-white border-outline-variant/30 hover:border-outline-variant/60"
          }`}
        >
          <div className="w-12 h-12 rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center flex-shrink-0">
            <Icon name="check_circle" size={26} />
          </div>
          <div>
            <span className="text-xs font-bold text-on-surface-variant/70 uppercase tracking-wider block">
              COMPLETED
            </span>
            <span className="text-2xl font-black text-on-surface mt-0.5 block">
              {stats.completed}
            </span>
          </div>
        </div>

        {/* Card: In Progress */}
        <div
          onClick={() => setStatusFilter(statusFilter === "In Progress" ? "All" : "In Progress")}
          className={`p-5 rounded-xl border shadow-sm flex items-center gap-4 cursor-pointer transition-all ${
            statusFilter === "In Progress"
              ? "bg-blue-50/70 border-blue-500 ring-2 ring-blue-500/20"
              : "bg-white border-outline-variant/30 hover:border-outline-variant/60"
          }`}
        >
          <div className="w-12 h-12 rounded-full bg-blue-50 text-blue-600 flex items-center justify-center flex-shrink-0">
            <Icon name="sync" size={26} />
          </div>
          <div>
            <span className="text-xs font-bold text-on-surface-variant/70 uppercase tracking-wider block">
              IN PROGRESS
            </span>
            <span className="text-2xl font-black text-on-surface mt-0.5 block">
              {stats.inProgress}
            </span>
          </div>
        </div>

        {/* Card: Pending */}
        <div
          onClick={() => setStatusFilter(statusFilter === "Pending" ? "All" : "Pending")}
          className={`p-5 rounded-xl border shadow-sm flex items-center gap-4 cursor-pointer transition-all ${
            statusFilter === "Pending"
              ? "bg-orange-50/70 border-orange-500 ring-2 ring-orange-500/20"
              : "bg-white border-outline-variant/30 hover:border-outline-variant/60"
          }`}
        >
          <div className="w-12 h-12 rounded-full bg-orange-50 text-orange-600 flex items-center justify-center flex-shrink-0">
            <Icon name="pending_actions" size={26} />
          </div>
          <div>
            <span className="text-xs font-bold text-on-surface-variant/70 uppercase tracking-wider block">
              PENDING
            </span>
            <span className="text-2xl font-black text-on-surface mt-0.5 block">
              {stats.pending}
            </span>
          </div>
        </div>


        {/* Card: Not Started */}
        <div
          onClick={() => setStatusFilter(statusFilter === "Not Started" ? "All" : "Not Started")}
          className={`p-5 rounded-xl border shadow-sm flex items-center gap-4 cursor-pointer transition-all ${
            statusFilter === "Not Started"
              ? "bg-gray-100 border-gray-500 ring-2 ring-gray-400/20"
              : "bg-white border-outline-variant/30 hover:border-outline-variant/60"
          }`}
        >
          <div className="w-12 h-12 rounded-full bg-surface-container-high text-on-surface-variant flex items-center justify-center flex-shrink-0 border border-outline-variant/20">
            <Icon name="schedule" size={26} />
          </div>
          <div>
            <span className="text-xs font-bold text-on-surface-variant/70 uppercase tracking-wider block">
              NOT STARTED
            </span>
            <span className="text-2xl font-black text-on-surface mt-0.5 block">
              {stats.notStarted}
            </span>
          </div>
        </div>
      </div>

      {/* ── Search & Filter Controls ─────────────────────────────── */}
      <div className="bg-white p-4 rounded-xl border border-outline-variant/30 shadow-sm flex flex-col lg:flex-row items-center justify-between gap-4">
        {/* Search */}
        <div className="relative w-full lg:w-80 flex-shrink-0">
          <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-on-surface-variant/50">
            <Icon name="search" size={20} />
          </div>
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search by title, desc, employee..."
            className="w-full pl-10 pr-4 py-2.5 bg-surface-container-low border border-outline-variant/30 rounded-xl text-sm font-medium text-on-surface placeholder:text-on-surface-variant/40 outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 transition-all"
          />
          {searchTerm && (
            <button
              onClick={() => setSearchTerm("")}
              className="absolute inset-y-0 right-0 pr-3 flex items-center text-on-surface-variant/50 hover:text-on-surface cursor-pointer"
            >
              <Icon name="close" size={16} />
            </button>
          )}
        </div>

        {/* Status Filter Tabs & Create Task Button */}
        <div className="flex flex-wrap items-center justify-between lg:justify-end gap-3 w-full lg:w-auto">
          <div className="flex flex-wrap items-center gap-1.5">
            {["All", "Not Started", "In Progress", "Pending", "Completed", "On Hold"].map((st) => (
              <button
                key={st}
                onClick={() => setStatusFilter(st)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                  statusFilter === st
                    ? "bg-emerald-600 text-white shadow-sm"
                    : "bg-surface-container-high text-on-surface-variant hover:text-on-surface hover:bg-surface-container"
                }`}
              >
                {st}
              </button>
            ))}
          </div>

          <button
            onClick={handleOpenAddModal}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-xs shadow-sm transition-all whitespace-nowrap cursor-pointer active:scale-95"
          >
            <Icon name="add" size={16} />
            <span>Create Task</span>
          </button>
        </div>
      </div>

      {/* ── Tasks Table ───────────────────────────────────────────── */}
      <div className="bg-white rounded-xl border border-outline-variant/30 shadow-sm overflow-hidden">
        {isLoading ? (
          <TableLoader rows={5} columns={6} />
        ) : tasks.length === 0 ? (
          <div className="py-16 text-center text-on-surface-variant">
            <div className="w-16 h-16 mx-auto mb-3 rounded-full bg-surface-container-high flex items-center justify-center text-on-surface-variant/40">
              <Icon name="assignment" size={32} />
            </div>
            <p className="text-base font-semibold text-on-surface">No other tasks found</p>
            <p className="text-xs text-on-surface-variant mt-1">
              {searchTerm || statusFilter !== "All"
                ? "Try adjusting your search query or filters"
                : "Get started by creating a new task for an employee"}
            </p>
            {searchTerm || statusFilter !== "All" ? (
              <button
                onClick={() => {
                  setSearchTerm("");
                  setStatusFilter("All");
                }}
                className="mt-4 px-3.5 py-1.5 rounded-lg bg-surface-container-high text-xs font-semibold text-on-surface hover:bg-surface-container transition-all"
              >
                Clear Filters
              </button>
            ) : (
              <button
                onClick={handleOpenAddModal}
                className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700 transition-all"
              >
                <Icon name="add" size={16} />
                <span>Create Task</span>
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-surface-container-low text-xs font-bold text-on-surface-variant/70 uppercase tracking-wider border-b border-outline-variant/20">
                  <th className="px-5 py-3.5">Task Info</th>
                  <th className="px-5 py-3.5">Assigned Employee</th>
                  <th className="px-5 py-3.5">Estimated Time</th>
                  <th className="px-5 py-3.5">Actual Time</th>
                  <th className="px-5 py-3.5">Status</th>
                  <th className="px-5 py-3.5">Submission / Link</th>
                  <th className="px-5 py-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline-variant/20 text-sm">
                {tasks.map((task) => {
                  const emp = task.assignedTo;
                  const isRunning = task.status === "In Progress" || task.logs?.some((l) => !l.endTime);
                  const totalActual = getTaskTotalActualMinutes(task, nowTick);

                  return (
                    <tr
                      key={task._id}
                      className="hover:bg-surface-container-low/50 transition-colors"
                    >
                      {/* Task Info */}
                      <td className="px-5 py-4 max-w-xs">
                        <div className="font-semibold text-on-surface hover:text-emerald-700 cursor-pointer flex items-center gap-1.5 flex-wrap" onClick={() => handleOpenViewModal(task)}>
                          <span>{task.title}</span>
                          {task.attachments && task.attachments.length > 0 && (
                            <span
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200"
                              title={`${task.attachments.length} attachment(s)`}
                            >
                              <Icon name="attach_file" size={12} />
                              <span>{task.attachments.length}</span>
                            </span>
                          )}
                        </div>
                        {task.description && (
                          <div className="text-xs text-on-surface-variant line-clamp-2 mt-0.5">
                            {task.description}
                          </div>
                        )}
                        <div className="text-[11px] text-on-surface-variant/60 mt-1">
                          Created {formatDateOnly(task.createdAt)}
                        </div>
                      </td>

                      {/* Assigned Employee */}
                      <td className="px-5 py-4 whitespace-nowrap">
                        {emp ? (
                          <div className="flex items-center gap-2.5">
                            <div className="w-8 h-8 rounded-full bg-emerald-100 text-emerald-800 flex items-center justify-center font-bold text-xs uppercase">
                              {emp.name ? emp.name.charAt(0) : "E"}
                            </div>
                            <div>
                              <div className="font-medium text-on-surface">{emp.name}</div>
                              <div className="text-[11px] text-on-surface-variant/70">
                                {emp.position || emp.email || "Employee"}
                              </div>
                            </div>
                          </div>
                        ) : (
                          <span className="text-xs text-on-surface-variant/60 italic">Unassigned</span>
                        )}
                      </td>

                      {/* Estimated Time */}
                      <td className="px-5 py-4 whitespace-nowrap">
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-surface-container text-xs font-semibold text-on-surface">
                          <Icon name="schedule" size={14} className="text-on-surface-variant" />
                          {formatMinutes(task.estimatedMinutes)}
                        </span>
                      </td>

                      {/* Actual Time */}
                      <td className="px-5 py-4 whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-surface-container text-xs font-semibold text-on-surface">
                          <Icon
                            name={isRunning ? "sync" : "timer"}
                            size={14}
                            className={isRunning ? "text-blue-600 animate-spin" : "text-on-surface-variant"}
                          />
                          <span>{formatMinutes(totalActual)}</span>
                          {isRunning && (
                            <span className="w-2 h-2 rounded-full bg-blue-500 animate-ping inline-block" />
                          )}
                        </div>
                      </td>

                      {/* Status */}
                      <td className="px-5 py-4 whitespace-nowrap">
                        <span
                          className={`inline-block px-2.5 py-1 rounded-md text-xs font-bold border ${getStatusBadge(
                            task.status
                          )}`}
                        >
                          {task.status || "Not Started"}
                        </span>
                      </td>

                      {/* Submission Link */}
                      <td className="px-5 py-4 whitespace-nowrap">
                        {task.completionLink ? (
                          <a
                            href={task.completionLink}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-600 hover:text-emerald-700 underline max-w-[140px] truncate"
                          >
                            <Icon name="link" size={14} />
                            <span>View Link</span>
                          </a>
                        ) : task.requireCompletionLink === "Yes" ? (
                          <span className="text-[11px] text-orange-600 font-medium flex items-center gap-1">
                            <Icon name="warning" size={12} /> Link Required
                          </span>
                        ) : (
                          <span className="text-xs text-on-surface-variant/40">—</span>
                        )}
                      </td>

                      {/* Actions */}
                      <td className="px-5 py-4 whitespace-nowrap text-right">
                        <div className="flex items-center justify-end gap-1">
                          <button
                            onClick={() => handleOpenViewModal(task)}
                            className="p-1.5 rounded-lg text-on-surface-variant hover:text-on-surface hover:bg-surface-container transition-all"
                            title="View Details & Logs"
                          >
                            <Icon name="visibility" size={18} />
                          </button>
                          <button
                            onClick={() => handleOpenEditModal(task)}
                            disabled={task.status === "Completed"}
                            className="p-1.5 rounded-lg text-on-surface-variant hover:text-emerald-600 hover:bg-surface-container transition-all disabled:opacity-30 disabled:pointer-events-none"
                            title="Edit Task"
                          >
                            <Icon name="edit" size={18} />
                          </button>
                          <button
                            onClick={() => handleDeleteTask(task)}
                            className="p-1.5 rounded-lg text-on-surface-variant hover:text-red-600 hover:bg-surface-container transition-all"
                            title="Delete Task"
                          >
                            <Icon name="delete" size={18} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {/* Table Footer: Reusable Pagination */}
        <Pagination
          currentPage={currentPage}
          totalPages={totalPages}
          totalItems={totalItems}
          pageSize={pageSize}
          onPageChange={handlePageChange}
          itemLabel="tasks"
          isLoading={isLoading}
        />
      </div>

      {/* ── Create / Edit Task Modal ──────────────────────────────── */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm animate-fade-in">
          <div className="bg-surface rounded-2xl border border-outline-variant/30 shadow-2xl w-full max-w-lg overflow-hidden flex flex-col max-h-[90vh]">
            <div className="px-6 py-4 border-b border-outline-variant/20 flex items-center justify-between bg-surface-container-low">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-emerald-100 text-emerald-800 flex items-center justify-center">
                  <Icon name={editingTask ? "edit" : "add"} size={18} />
                </div>
                <h3 className="font-bold text-base text-on-surface">
                  {editingTask ? "Edit Other Task" : "Create Other Task"}
                </h3>
              </div>
              <button
                onClick={handleCloseModal}
                disabled={isSubmitting}
                className="p-1.5 rounded-lg text-on-surface-variant hover:text-on-surface hover:bg-surface-container transition-all"
              >
                <Icon name="close" size={20} />
              </button>
            </div>

            <form onSubmit={handleSubmitTask} className="p-6 space-y-4 overflow-y-auto">
              {/* Title */}
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-on-surface-variant/80 mb-1.5">
                  Task Title <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Design holiday promo banner or server update"
                  className="w-full px-3.5 py-2.5 bg-surface-container-low border border-outline-variant/30 rounded-xl text-sm font-medium text-on-surface placeholder:text-on-surface-variant/40 outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 transition-all"
                />
              </div>

              {/* Description */}
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-on-surface-variant/80 mb-1.5">
                  Description
                </label>
                <textarea
                  rows={3}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Provide instructions, requirements, or reference links..."
                  className="w-full px-3.5 py-2 bg-surface-container-low border border-outline-variant/30 rounded-xl text-sm font-medium text-on-surface placeholder:text-on-surface-variant/40 outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 transition-all resize-none"
                />
              </div>

              {/* Assign To Employee */}
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-on-surface-variant/80 mb-1.5">
                  Assign Employee <span className="text-red-500">*</span>
                </label>
                <SearchableSelect
                  value={assignedTo}
                  onChange={(id) => setAssignedTo(id)}
                  options={employees}
                  placeholder="Search and select employee..."
                />
              </div>

              {/* Estimated Time & Unit Toggle */}
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-on-surface-variant/80 mb-1.5">
                  Estimated Time
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    step="0.1"
                    min="0"
                    value={taskTime}
                    onChange={(e) => setTaskTime(e.target.value)}
                    placeholder={timeType === "Hours" ? "e.g. 2.5" : "e.g. 45"}
                    className="flex-1 px-3.5 py-2.5 bg-surface-container-low border border-outline-variant/30 rounded-xl text-sm font-medium text-on-surface placeholder:text-on-surface-variant/40 outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 transition-all"
                  />
                  <div className="flex bg-surface-container-low border border-outline-variant/30 rounded-xl p-1">
                    <button
                      type="button"
                      onClick={() => setTimeType("Hours")}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                        timeType === "Hours"
                          ? "bg-emerald-600 text-white shadow-sm"
                          : "text-on-surface-variant hover:text-on-surface"
                      }`}
                    >
                      Hours
                    </button>
                    <button
                      type="button"
                      onClick={() => setTimeType("Minutes")}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                        timeType === "Minutes"
                          ? "bg-emerald-600 text-white shadow-sm"
                          : "text-on-surface-variant hover:text-on-surface"
                      }`}
                    >
                      Minutes
                    </button>
                  </div>
                </div>
              </div>

              {/* Require Completion Link Toggle */}
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-on-surface-variant/80 mb-1.5">
                  Require Completion Link on Finish?
                </label>
                <div className="flex items-center gap-3">
                  <label className="flex items-center gap-2 cursor-pointer text-sm text-on-surface">
                    <input
                      type="radio"
                      name="requireCompletionLink"
                      value="Yes"
                      checked={requireCompletionLink === "Yes"}
                      onChange={() => setRequireCompletionLink("Yes")}
                      className="text-emerald-600 focus:ring-emerald-500"
                    />
                    <span>Yes (Employee must provide link)</span>
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer text-sm text-on-surface">
                    <input
                      type="radio"
                      name="requireCompletionLink"
                      value="No"
                      checked={requireCompletionLink === "No"}
                      onChange={() => setRequireCompletionLink("No")}
                      className="text-emerald-600 focus:ring-emerald-500"
                    />
                    <span>No</span>
                  </label>
                </div>
              </div>

              {/* Attachments Section (Images / Documents) */}
              <div className="space-y-3 pt-2">
                <div className="flex items-center justify-between">
                  <div>
                    <label className="block text-xs font-bold uppercase tracking-wider text-on-surface-variant/80 flex items-center gap-1.5">
                      <Icon name="attach_file" size={16} className="text-emerald-600" />
                      <span>Attach Images / Documents for Employee</span>
                    </label>
                    <p className="text-[11px] text-on-surface-variant mt-0.5">
                      Upload references, screenshots, briefs, or documents (PNG, JPG, PDF, Word, Excel)
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={isUploadingFile}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 rounded-lg text-xs font-bold border border-emerald-300 transition-all cursor-pointer disabled:opacity-50"
                  >
                    <Icon name="cloud_upload" size={16} />
                    <span>{isUploadingFile ? "Uploading..." : "+ Add Files"}</span>
                  </button>
                  <input
                    type="file"
                    ref={fileInputRef}
                    multiple
                    onChange={handleFileSelect}
                    accept="image/*,.pdf,.doc,.docx,.xls,.xlsx,.csv,.txt"
                    className="hidden"
                  />
                </div>

                {/* Upload Box / Dropzone */}
                {attachments.length === 0 ? (
                  <div
                    onClick={() => fileInputRef.current?.click()}
                    className="border-2 border-dashed border-outline-variant/40 hover:border-emerald-500 rounded-xl p-5 text-center bg-surface-container-low/40 hover:bg-surface-container-low transition-all cursor-pointer group"
                  >
                    <div className="w-10 h-10 rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center mx-auto mb-2 group-hover:scale-110 transition-transform">
                      <Icon name="cloud_upload" size={20} />
                    </div>
                    <p className="text-xs font-bold text-on-surface">
                      Click to browse and attach files
                    </p>
                    <p className="text-[11px] text-on-surface-variant/60 mt-0.5">
                      Supports PNG, JPG, WebP, PDF, DOCX, XLSX (Up to 25MB each)
                    </p>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-56 overflow-y-auto p-1">
                    {attachments.map((att, idx) => {
                      const isImg = att.fileType === "image" || /\.(png|jpe?g|webp|gif|svg)$/i.test(att.name || att.url || "");
                      const isPdf = att.fileType === "pdf" || /\.pdf$/i.test(att.name || att.url || "");
                      const isExcel = /\.(xlsx?|csv)$/i.test(att.name || att.url || "");
                      const isWord = /\.(docx?|rtf|txt)$/i.test(att.name || att.url || "");
                      const fileUrl = resolveFileUrl(att.url || att.fileData);

                      return (
                        <div
                          key={att.id || idx}
                          className="flex items-center gap-2.5 p-2 rounded-xl border border-outline-variant/30 bg-surface-container-low hover:bg-surface-container transition-all"
                        >
                          {/* Thumbnail / Icon */}
                          {isImg ? (
                            <div
                              onClick={() => setLightboxImage({ url: fileUrl, title: att.name })}
                              className="w-11 h-11 rounded-lg bg-surface-container-high overflow-hidden border border-outline-variant/30 flex-shrink-0 cursor-pointer relative group/img flex items-center justify-center"
                              title="Click to preview image"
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
                                <Icon name="image" size={18} />
                              </div>
                              <div className="absolute inset-0 bg-black/40 opacity-0 group-hover/img:opacity-100 transition-opacity flex items-center justify-center text-white">
                                <Icon name="visibility" size={14} />
                              </div>
                            </div>
                          ) : (
                            <div
                              className={`w-11 h-11 rounded-lg flex items-center justify-center flex-shrink-0 ${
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
                                size={20}
                              />
                            </div>
                          )}

                          {/* File Details */}
                          <div className="flex-1 min-w-0">
                            <span
                              className="text-xs font-bold text-on-surface truncate block"
                              title={att.name || att.originalName}
                            >
                              {att.name || att.originalName || "Attachment"}
                            </span>
                            <span className="text-[10px] text-on-surface-variant/70 block">
                              {att.size || "File"}
                            </span>
                          </div>

                          {/* Remove Button */}
                          <button
                            type="button"
                            onClick={() => handleRemoveAttachment(att.id || att.url)}
                            className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                            title="Remove file"
                          >
                            <Icon name="delete" size={16} />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="pt-4 border-t border-outline-variant/20 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={handleCloseModal}
                  disabled={isSubmitting}
                  className="px-4 py-2.5 rounded-xl border border-outline-variant/30 text-on-surface-variant hover:text-on-surface hover:bg-surface-container font-semibold text-sm transition-all"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-sm shadow-sm transition-all disabled:opacity-60"
                >
                  {isSubmitting ? (
                    <>
                      <Icon name="sync" size={18} className="animate-spin" />
                      <span>Saving...</span>
                    </>
                  ) : (
                    <span>{editingTask ? "Update Task" : "Assign Task"}</span>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── View Details Modal ────────────────────────────────────── */}
      {isViewModalOpen && viewingTask && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm animate-fade-in">
          <div className="bg-surface rounded-2xl border border-outline-variant/30 shadow-2xl w-full max-w-2xl overflow-hidden flex flex-col max-h-[90vh]">
            <div className="px-6 py-4 border-b border-outline-variant/20 flex items-center justify-between bg-surface-container-low">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-emerald-100 text-emerald-800 flex items-center justify-center">
                  <Icon name="assignment" size={18} />
                </div>
                <div>
                  <h3 className="font-bold text-base text-on-surface">{viewingTask.title}</h3>
                  <span className={`text-[11px] font-bold px-2 py-0.5 rounded border ${getStatusBadge(viewingTask.status)}`}>
                    {viewingTask.status}
                  </span>
                </div>
              </div>
              <button
                onClick={handleCloseViewModal}
                className="p-1.5 rounded-lg text-on-surface-variant hover:text-on-surface hover:bg-surface-container transition-all"
              >
                <Icon name="close" size={20} />
              </button>
            </div>

            <div className="p-6 space-y-6 overflow-y-auto text-sm">
              {/* Task Details */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 bg-surface-container-low/50 p-4 rounded-xl border border-outline-variant/20">
                <div>
                  <span className="text-xs text-on-surface-variant/70 block uppercase font-bold">Assigned To</span>
                  <span className="font-semibold text-on-surface mt-0.5 block">
                    {viewingTask.assignedTo?.name || "Unassigned"}
                  </span>
                  <span className="text-xs text-on-surface-variant">
                    {viewingTask.assignedTo?.email || ""}
                  </span>
                </div>
                <div>
                  <span className="text-xs text-on-surface-variant/70 block uppercase font-bold">Assigned By</span>
                  <span className="font-semibold text-on-surface mt-0.5 block">
                    {viewingTask.assignedBy?.name || "Admin"}
                  </span>
                </div>
                <div>
                  <span className="text-xs text-on-surface-variant/70 block uppercase font-bold">Estimated Time</span>
                  <span className="font-semibold text-on-surface mt-0.5 block">
                    {formatMinutes(viewingTask.estimatedMinutes)}
                  </span>
                </div>
                <div>
                  <span className="text-xs text-on-surface-variant/70 block uppercase font-bold">Total Actual Time</span>
                  <span className="font-semibold text-on-surface mt-0.5 block text-emerald-700">
                    {formatMinutes(getTaskTotalActualMinutes(viewingTask, nowTick))}
                  </span>
                </div>
              </div>

              {/* Description */}
              {viewingTask.description && (
                <div>
                  <h4 className="text-xs font-bold uppercase tracking-wider text-on-surface-variant/80 mb-1">
                    Description
                  </h4>
                  <div className="p-4 bg-surface-container-low rounded-xl border border-outline-variant/20 text-sm md:text-base leading-relaxed text-on-surface whitespace-pre-wrap font-normal select-text break-words">
                    {viewingTask.description}
                  </div>
                </div>
              )}

              {/* Attachments from Admin (Images & Documents) */}
              {viewingTask.attachments && viewingTask.attachments.length > 0 && (
                <div>
                  <h4 className="text-xs font-bold uppercase tracking-wider text-on-surface-variant/80 mb-2 flex items-center gap-1.5">
                    <Icon name="attach_file" size={16} className="text-emerald-600" />
                    <span>Attached Images & Documents ({viewingTask.attachments.length})</span>
                  </h4>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {viewingTask.attachments.map((att, idx) => {
                      const isImg = att.fileType === "image" || /\.(png|jpe?g|webp|gif|svg)$/i.test(att.name || att.url || "");
                      const isPdf = att.fileType === "pdf" || /\.pdf$/i.test(att.name || att.url || "");
                      const isExcel = /\.(xlsx?|csv)$/i.test(att.name || att.url || "");
                      const isWord = /\.(docx?|rtf|txt)$/i.test(att.name || att.url || "");
                      const fileUrl = resolveFileUrl(att.url);

                      return (
                        <div
                          key={att.id || idx}
                          className="flex items-center gap-3 p-3 rounded-xl border border-outline-variant/20 bg-surface-container-low hover:bg-surface-container transition-all"
                        >
                          {isImg ? (
                            <div
                              onClick={() => setLightboxImage({ url: fileUrl, title: att.name })}
                              className="w-12 h-12 rounded-lg bg-surface-container-high overflow-hidden border border-outline-variant/30 flex-shrink-0 cursor-pointer relative group/img flex items-center justify-center"
                              title="Click to view full image"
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

                          <a
                            href={fileUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            download={att.name || true}
                            className="p-2 rounded-lg text-emerald-700 hover:bg-emerald-50 transition-colors flex items-center justify-center"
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

              {/* Completion Link / Submission */}
              {viewingTask.completionLink && (
                <div>
                  <h4 className="text-xs font-bold uppercase tracking-wider text-on-surface-variant/80 mb-1">
                    Submitted Link
                  </h4>
                  <div className="p-3.5 bg-emerald-50/50 rounded-xl border border-emerald-200">
                    <a
                      href={viewingTask.completionLink}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-emerald-700 font-semibold underline flex items-center gap-1.5 break-all"
                    >
                      <Icon name="link" size={16} />
                      <span>{viewingTask.completionLink}</span>
                    </a>
                    {viewingTask.linkDescription && (
                      <p className="text-xs text-on-surface-variant mt-2">
                        {viewingTask.linkDescription}
                      </p>
                    )}
                  </div>
                </div>
              )}

              {/* Logs History */}
              <div>
                <h4 className="text-xs font-bold uppercase tracking-wider text-on-surface-variant/80 mb-2">
                  Session Work Logs ({viewingTask.logs?.length || 0})
                </h4>
                {!viewingTask.logs || viewingTask.logs.length === 0 ? (
                  <p className="text-xs text-on-surface-variant italic">No work logs recorded yet.</p>
                ) : (
                  <div className="space-y-2">
                    {viewingTask.logs.map((log, idx) => (
                      <div
                        key={idx}
                        className="p-3 rounded-xl border border-outline-variant/20 bg-surface-container-low flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                      >
                        <div>
                          <div className="font-medium text-xs text-on-surface">
                            {formatDateOnly(log.date || log.startTime)}:{" "}
                            <span className="text-on-surface-variant">
                              {formatDisplayTime(log.startTime)} -{" "}
                              {log.endTime ? formatDisplayTime(log.endTime) : "In Progress"}
                            </span>
                          </div>
                          {log.description && (
                            <p className="text-xs text-on-surface-variant mt-1">{log.description}</p>
                          )}
                        </div>
                        <div className="flex items-center gap-2">
                          <span
                            className={`text-[10px] font-bold px-2 py-0.5 rounded border ${getStatusBadge(
                              log.status || (log.endTime ? "Completed" : "In Progress")
                            )}`}
                          >
                            {log.status || (log.endTime ? "Completed" : "In Progress")}
                          </span>
                          <span className="text-xs font-bold text-on-surface">
                            {log.endTime
                              ? formatMinutes(log.durationMinutes)
                              : "Running"}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <div className="px-6 py-3 border-t border-outline-variant/20 flex justify-end bg-surface-container-low">
              <button
                onClick={handleCloseViewModal}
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

export default OtherTasks;
