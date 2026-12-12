import React, { useState, useEffect, useMemo, useRef } from "react";
import { useSelector } from "react-redux";
import Icon from "../../../components/Icon";
import FrequentlyAccessedStar from "../../../components/FrequentlyAccessedStar";
import Pagination from "../../../components/Pagination";
import { TableLoader } from "../../../components/Loader";
import { useNavigate, useLocation } from "react-router-dom";
import { useToast } from "../../../context/ToastContext";
import { useConfirmation } from "../../../context/ConfirmationContext";
import { getEmployees } from "../../../api/employeeService";
import {
  getCoordinatorTasks,
  getCoordinatorProjects,
  createCoordinatorTask,
  updateCoordinatorTask,
  deleteCoordinatorTask,
  getCoordinatorAccess,
  updateCoordinatorAccess,
} from "../../../api/coordinatorTaskService";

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
  id,
  value,
  onChange,
  options = [],
  placeholder = "Search developer...",
  className = "",
  dropdownClassName = "max-h-56",
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [search, setSearch] = useState("");
  const containerRef = React.useRef(null);

  const selectedCoord = useMemo(() => {
    return options.find((opt) => opt._id === value);
  }, [options, value]);

  useEffect(() => {
    if (!isOpen) {
      setSearch(selectedCoord ? selectedCoord.name : "");
    }
  }, [isOpen, selectedCoord]);

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (containerRef.current && !containerRef.current.contains(event.target)) {
        setIsOpen(false);
        setSearch(selectedCoord ? selectedCoord.name : "");
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [selectedCoord]);

  const filteredOptions = useMemo(() => {
    if (!search || (selectedCoord && search.trim() === selectedCoord.name.trim())) {
      return options;
    }
    const q = search.toLowerCase().trim();
    return options.filter((opt) => opt.name?.toLowerCase().includes(q));
  }, [options, search, selectedCoord]);

  const handleSelect = (opt) => {
    onChange(opt._id);
    setSearch(opt.name);
    setIsOpen(false);
  };

  const handleInputChange = (e) => {
    setSearch(e.target.value);
    if (!isOpen) setIsOpen(true);
  };

  const handleFocus = () => {
    setIsOpen(true);
    setSearch("");
  };

  return (
    <div ref={containerRef} className={`relative ${className}`}>
      <div
        className={`relative flex items-center rounded-xl border bg-surface-container-low transition-all ${isOpen
            ? "border-emerald-500 ring-2 ring-emerald-500/20"
            : "border-outline-variant/30 hover:border-outline-variant/60"
          }`}
      >
        <input
          id={id}
          type="text"
          value={search}
          onChange={handleInputChange}
          onFocus={handleFocus}
          placeholder={placeholder}
          className="w-full px-3.5 py-2.5 bg-transparent text-on-surface font-medium focus:outline-none text-sm pr-10 cursor-text"
          autoComplete="off"
        />
        <button
          type="button"
          onClick={() => setIsOpen((prev) => !prev)}
          className="absolute right-2.5 top-1/2 -translate-y-1/2 text-on-surface-variant hover:text-on-surface cursor-pointer flex items-center justify-center p-1 rounded-full transition-colors"
        >
          <Icon
            name="keyboard_arrow_down"
            size={20}
            className="transition-transform duration-200"
            style={{ transform: isOpen ? "rotate(180deg)" : "none" }}
          />
        </button>
      </div>

      {isOpen && (
        <div
          className={`absolute z-50 w-full mt-1.5 bg-white border border-outline-variant/30 rounded-xl shadow-xl overflow-y-auto scrollbar-thin py-1.5 ${dropdownClassName}`}
        >
          {filteredOptions.length > 0 ? (
            filteredOptions.map((opt) => {
              const isSelected = opt._id === value;
              return (
                <button
                  key={opt._id}
                  type="button"
                  onClick={() => handleSelect(opt)}
                  className={`w-full text-left px-4 py-2.5 text-sm transition-colors flex items-center justify-between cursor-pointer ${isSelected
                      ? "text-primary font-bold bg-primary/10"
                      : "text-slate-700 font-medium hover:bg-slate-50 hover:text-slate-900"
                    }`}
                >
                  <span>{opt.name}</span>
                  {isSelected && (
                    <Icon name="check" size={16} className="text-primary font-bold" />
                  )}
                </button>
              );
            })
          ) : (
            <div className="px-4 py-3 text-xs text-on-surface-variant text-center">
              No coordinator found
            </div>
          )}
        </div>
      )}
    </div>
  );
};

const CoordinatorTasks = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const toast = useToast();
  const confirm = useConfirmation();
  const user = useSelector((state) => state.auth.user);

  const [tasks, setTasks] = useState([]);
  const [coordinators, setCoordinators] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Filters & Search (ProjectsList style)
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState("All");

  // Pagination & Server Stats State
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

  // Access Modal State
  const [isAccessModalOpen, setIsAccessModalOpen] = useState(false);
  const [accessEmployeeList, setAccessEmployeeList] = useState([]);
  const [selectedAccessEmpId, setSelectedAccessEmpId] = useState("");
  const [empAccessMap, setEmpAccessMap] = useState({});
  const [isLoadingAccess, setIsLoadingAccess] = useState(false);
  const [isSavingAccess, setIsSavingAccess] = useState(false);

  const DEFAULT_COORDINATOR_PERMISSIONS = [
    { name: "Co-OrdinatorTask", canAdd: false, canEdit: false },
    { name: "Timesheet Manual", canAdd: false, canEdit: false },
  ];

  // Open Access Modal
  const handleOpenAccessModal = async () => {
    setIsAccessModalOpen(true);
    setIsLoadingAccess(true);
    try {
      const res = await getCoordinatorAccess();
      if (res && res.success && Array.isArray(res.data)) {
        const empList = res.data;
        setAccessEmployeeList(empList);

        const map = {};
        empList.forEach((emp) => {
          map[String(emp._id)] = emp.accesses || DEFAULT_COORDINATOR_PERMISSIONS.map(p => ({ ...p }));
        });
        setEmpAccessMap(map);

        if (empList.length > 0) {
          setSelectedAccessEmpId(String(empList[0]._id));
        }
      }
    } catch (err) {
      console.error("Failed to load coordinator access:", err);
      toast.error("Failed to load coordinator access");
    } finally {
      setIsLoadingAccess(false);
    }
  };

  // Toggle permission check
  const handleToggleAccess = (empId, accIndex, field) => {
    setEmpAccessMap((prev) => {
      const currentList = prev[empId] || DEFAULT_COORDINATOR_PERMISSIONS.map((def) => ({ ...def }));
      const updated = currentList.map((item, idx) => {
        if (idx === accIndex) {
          const newVal = !item[field];
          if (item.name.toLowerCase().includes("timesheet") || item.name.toLowerCase().includes("time sheet")) {
            return { ...item, canAdd: newVal, canEdit: newVal };
          }
          return { ...item, [field]: newVal };
        }
        return item;
      });
      return { ...prev, [empId]: updated };
    });
  };

  // Save employee access configuration
  const handleSaveAccess = async (e) => {
    e.preventDefault();
    if (!selectedAccessEmpId) return;

    try {
      setIsSavingAccess(true);
      const accesses = empAccessMap[selectedAccessEmpId] || DEFAULT_COORDINATOR_PERMISSIONS;
      const res = await updateCoordinatorAccess({
        employeeId: selectedAccessEmpId,
        accesses,
      });

      if (res && res.success) {
        toast.success("Coordinator access updated successfully");
        setIsAccessModalOpen(false);
        fetchCoordinators();
      } else {
        toast.error(res?.message || "Failed to update access");
      }
    } catch (err) {
      console.error("Save coordinator access error:", err);
      toast.error(err?.response?.data?.message || err?.message || "Failed to save access");
    } finally {
      setIsSavingAccess(false);
    }
  };

  // Form Fields
    const [projectsList, setProjectsList] = useState([]);
  const [projectId, setProjectId] = useState("");
  const [projectName, setProjectName] = useState("");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [assignedTo, setAssignedTo] = useState("");
  const [taskTime, setTaskTime] = useState("");
  const [timeType, setTimeType] = useState("Hours");
  const [requireCompletionLink, setRequireCompletionLink] = useState("No");

  // Load Coordinator Employees (filtered directly by backend, with fallback)
  const fetchCoordinators = async () => {
    try {
      const res = await getEmployees({ designationType: "Co-Ordinator", activeOnly: true });
      if (res && res.employees && res.employees.length > 0) {
        setCoordinators(res.employees);
      } else {
        const allRes = await getEmployees({ activeOnly: true });
        if (allRes && allRes.employees) {
          setCoordinators(allRes.employees);
        }
      }
    } catch (err) {
      console.error("Failed to load coordinators:", err);
    }
  };

  // Load Coordinator Tasks (Server-side paginated & filtered)
  const fetchTasks = async (page = currentPage, status = statusFilter, search = searchTerm) => {
    try {
      setIsLoading(true);
      const params = {
        page,
        limit: pageSize,
      };
      if (status && status !== "All") {
        params.status = status;
      }
      if (search && search.trim()) {
        params.search = search.trim();
      }

      const res = await getCoordinatorTasks(params);
      if (res && res.success) {
        setTasks(res.data || []);
        if (res.pagination) {
          setCurrentPage(res.pagination.currentPage || page);
          setTotalPages(res.pagination.totalPages || 1);
          setTotalItems(res.pagination.totalItems || 0);
        } else {
          setCurrentPage(page);
          setTotalItems((res.data || []).length);
          setTotalPages(Math.ceil((res.data || []).length / pageSize) || 1);
        }
        if (res.stats) {
          setServerStats(res.stats);
        }
      }
    } catch (err) {
      console.error("Failed to load coordinator tasks:", err);
      toast.error("Failed to load coordinator tasks");
    } finally {
      setIsLoading(false);
    }
  };

  
  useEffect(() => {
    const loadProjects = async () => {
      try {
        const res = await getCoordinatorProjects();
        if (res && res.success) {
          setProjectsList(res.data || []);
        }
      } catch (err) {
        console.error("Failed to load projects:", err);
      }
    };
    loadProjects();
  }, []);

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
    fetchCoordinators();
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

  // Open Modal for Add
  const handleOpenAddModal = () => {
    setEditingTask(null);
    setTitle("");
    setDescription("");
    setAssignedTo("");
    setTaskTime("");
    setTimeType("Hours");
    setRequireCompletionLink("No");
    setIsModalOpen(true);
  };

  // Open Modal for Edit
  const handleOpenEditModal = (task) => {
    if (String(task?.status || '').toLowerCase() === 'completed') {
      toast.error("Completed tasks cannot be edited");
      return;
    }
    setEditingTask(task);
    setTitle(task.title || "");
    setDescription(task.description || "");
    setAssignedTo(task.assignedTo?._id || task.assignedTo || "");
    setRequireCompletionLink(task.requireCompletionLink || "No");
    const savedTimeType = task.timeType || (task.estimatedMinutes && task.estimatedMinutes < 60 ? "Minutes" : "Hours");
    setTimeType(savedTimeType);

    if (task.estimatedMinutes !== undefined && task.estimatedMinutes !== null && task.estimatedMinutes > 0) {
      if (savedTimeType === "Minutes") {
        setTaskTime(String(task.estimatedMinutes));
      } else {
        const val = +(task.estimatedMinutes / 60).toFixed(2);
        setTaskTime(String(val));
      }
    } else if (task.taskTime !== undefined && task.taskTime !== null && task.taskTime !== "") {
      setTaskTime(String(task.taskTime));
    } else {
      setTaskTime(task.estHours ? String(task.estHours) : "");
    }
    setIsModalOpen(true);
  };

  const handleCloseModal = () => {
    if (isSubmitting) return;
    setIsModalOpen(false);
    setEditingTask(null);
  };

  // Open / Close View Modal
  const handleOpenViewModal = (task) => {
    setViewingTask(task);
    setIsViewModalOpen(true);
  };

  const handleCloseViewModal = () => {
    setIsViewModalOpen(false);
    setViewingTask(null);
  };

  // Quick Status Change
  const handleStatusChange = async (taskId, newStatus) => {
    try {
      const res = await updateCoordinatorTask(taskId, { status: newStatus });
      if (res.success) {
        toast.success(`Task status changed to "${newStatus}"`);
        fetchTasks(currentPage, statusFilter, searchTerm);
      } else {
        toast.error(res.message || "Failed to update status");
      }
    } catch (err) {
      console.error("Status update error:", err);
      toast.error("Failed to update status");
    }
  };

  // Submit Add / Edit Form
  const handleSubmit = async (e) => {
    e.preventDefault();

    if (!title.trim()) {
      toast.error("Task title is required");
      return;
    }

    if (!assignedTo) {
      toast.error("Please select an assigned Co-Ordinator");
      return;
    }

    if (!taskTime || String(taskTime).trim() === "") {
      toast.error("Estimated time is required");
      return;
    }

    const num = parseFloat(taskTime) || 0;
    const estMinutes = timeType === "Minutes" ? Math.round(num) : Math.round(num * 60);

    const payload = {
      title: title.trim(),
      description: description.trim(),
      assignedTo,
      assignedBy: user?.name || "Admin",
      timeType: timeType || "Hours",
      taskTime: String(taskTime).trim(),
      estimatedMinutes: estMinutes,
      status: editingTask?.status || "Not Started",
      requireCompletionLink: requireCompletionLink || "No",
    };

    try {
      setIsSubmitting(true);
      if (editingTask) {
        const res = await updateCoordinatorTask(editingTask._id, payload);
        if (res.success) {
          toast.success("Coordinator task updated successfully");
          fetchTasks(currentPage, statusFilter, searchTerm);
          handleCloseModal();
        } else {
          toast.error(res.message || "Failed to update task");
        }
      } else {
        const res = await createCoordinatorTask(payload);
        if (res.success) {
          toast.success("Coordinator task created successfully");
          setCurrentPage(1);
          fetchTasks(1, statusFilter, searchTerm);
          handleCloseModal();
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
      title: "Delete Coordinator Task",
      message: `Are you sure you want to delete the task "${task.title}"? This action cannot be undone.`,
      confirmText: "Delete",
      type: "danger",
      onConfirm: async () => {
        try {
          const res = await deleteCoordinatorTask(task._id);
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

  const STATUS_PRIORITY = {
    "In Progress": 1,
    "Pending": 2,
    "Not Started": 3,
    "On Hold": 4,
    "Completed": 5,
  };

  // The server returns already paginated & filtered tasks, sorted with In Progress first, Pending 2nd, Not Started 3rd, Completed last
  const filteredTasks = useMemo(() => {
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

  // Statistics (Matching ProjectList status cards from server across all tasks)
  const stats = serverStats;

  return (
    <div className="space-y-6">
      {/* ── Header Section ────────────────────────────────────────── */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-headline-lg font-headline-lg text-on-surface">Coordinator Task</h2>
            <FrequentlyAccessedStar
              name="Coordinator Task"
              path="/admin/coordinator-tasks"
              icon="assignment"
              size={22}
            />
          </div>
          <p className="text-body-md text-on-surface-variant mt-1">
            Manage coordinator task assignments, modules, timelines, and work progress.
          </p>
        </div>
      </div>

      {/* ── Status Summary Cards (Exact ProjectsList Design) ──────── */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        {/* Card: Completed */}
        <div
          onClick={() => setStatusFilter("Completed")}
          className="bg-white p-5 rounded-xl border border-outline-variant/30 shadow-sm flex items-center gap-4 cursor-pointer"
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
          onClick={() => setStatusFilter("In Progress")}
          className="bg-white p-5 rounded-xl border border-outline-variant/30 shadow-sm flex items-center gap-4 cursor-pointer"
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
          onClick={() => setStatusFilter("Pending")}
          className="bg-white p-5 rounded-xl border border-outline-variant/30 shadow-sm flex items-center gap-4 cursor-pointer"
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

        {/* Card: On Hold */}
        <div
          onClick={() => setStatusFilter("On Hold")}
          className="bg-white p-5 rounded-xl border border-outline-variant/30 shadow-sm flex items-center gap-4 cursor-pointer"
        >
          <div className="w-12 h-12 rounded-full bg-amber-50 text-amber-600 flex items-center justify-center flex-shrink-0">
            <Icon name="pause_circle" size={26} />
          </div>
          <div>
            <span className="text-xs font-bold text-on-surface-variant/70 uppercase tracking-wider block">
              ON HOLD
            </span>
            <span className="text-2xl font-black text-on-surface mt-0.5 block">
              {stats.onHold}
            </span>
          </div>
        </div>

        {/* Card: Not Started */}
        <div
          onClick={() => setStatusFilter("Not Started")}
          className="bg-white p-5 rounded-xl border border-outline-variant/30 shadow-sm flex items-center gap-4 cursor-pointer"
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

      {/* ── Toolbar: Filters, Add Task, and Search (Exact ProjectsList Design) ── */}
      <div className="flex flex-col lg:flex-row justify-between items-stretch lg:items-center gap-4">
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 flex-1">
          {/* Search */}
          <div className="relative w-full sm:w-[280px] lg:w-[320px] flex-shrink-0">
            <Icon
              name="search"
              size={20}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-on-surface-variant pointer-events-none"
            />
            <input
              type="text"
              placeholder="Search by task or coordinator..."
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

          {/* Add Task Button */}
          <button
            onClick={handleOpenAddModal}
            className="px-6 py-2.5 bg-primary text-white rounded-lg font-bold text-label-md shadow-lg shadow-primary/20 hover:scale-[1.02] active:scale-[0.98] transition-all cursor-pointer flex items-center gap-2 whitespace-nowrap self-start sm:self-auto"
          >
            <Icon name="add_circle" size={18} />
            Add Task
          </button>

          {/* Access Button (Matching reference image) */}
          <button
            onClick={handleOpenAccessModal}
            className="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-bold text-label-md shadow-md shadow-emerald-600/25 active:scale-[0.98] transition-all cursor-pointer flex items-center gap-2 whitespace-nowrap self-start sm:self-auto"
            title="Configure Coordinator Edit Access"
          >
            <Icon name="admin_panel_settings" size={18} />
            <span>Access</span>
          </button>
        </div>

        {/* Status Tabs */}
        <div className="flex bg-surface-container-low border border-outline-variant/20 rounded-xl p-1 gap-1 self-start lg:self-auto overflow-x-auto scrollbar-none max-w-full">
          {[
            { label: "All", value: "All" },
            { label: "Ongoing", value: "In Progress" },
            { label: "Not Started", value: "Not Started" },
            { label: "Pending", value: "Pending" },
            { label: "On Hold", value: "On Hold" },
            { label: "Completed", value: "Completed" },
          ].map((tab) => {
            const isActive = statusFilter === tab.value;
            return (
              <button
                key={tab.value}
                type="button"
                onClick={() => setStatusFilter(tab.value)}
                className={`px-4 py-2 text-xs sm:text-sm font-bold rounded-lg transition-all duration-200 cursor-pointer whitespace-nowrap ${isActive
                    ? "bg-primary text-white shadow-sm"
                    : "text-on-surface-variant/80 hover:text-on-surface hover:bg-surface-container-high"
                  }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* ── Table (Matching ProjectsList Table Design) ─────────────── */}
      <div className="bg-white rounded-xl shadow-sm border border-outline-variant/30 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-surface-container/40 border-b border-outline-variant/20 text-xs font-bold text-on-surface-variant uppercase tracking-wider whitespace-nowrap">
                <th className="py-3.5 px-3 text-center w-1 whitespace-nowrap">
                  #
                </th>
                <th className="py-3.5 px-4 whitespace-nowrap">
                  Task Name
                </th>
                <th className="py-3.5 px-4 whitespace-nowrap">
                  Assigned Co-Ordinator
                </th>
                <th className="py-3.5 px-3 text-center whitespace-nowrap">
                  Est. Timing
                </th>
                <th className="py-3.5 px-3 text-center whitespace-nowrap">
                  Actual Timing
                </th>
                <th className="py-3.5 px-3 text-center whitespace-nowrap">
                  Created Date
                </th>
                <th className="py-3.5 px-3 text-center w-1 whitespace-nowrap">
                  Actions
                </th>
                <th className="py-3.5 px-3 text-center w-1 whitespace-nowrap">
                  Status
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-outline-variant/20">
              {isLoading ? (
                <tr>
                  <td colSpan="8" className="py-12">
                    <TableLoader />
                  </td>
                </tr>
              ) : filteredTasks.length > 0 ? (
                filteredTasks.map((task, idx) => {
                  const coordinatorData =
                    typeof task.assignedTo === "object" && task.assignedTo !== null
                      ? task.assignedTo
                      : null;

                  const coordName =
                    coordinatorData?.name || task.assignedToName || "Unassigned";
                  const coordPhoto = coordinatorData?.photo || "";
                  const coordDesignation =
                    coordinatorData?.position || "Co-Ordinator";

                  let estText = "—";
                  if (task.estimatedMinutes !== undefined && task.estimatedMinutes !== null && task.estimatedMinutes > 0) {
                    if (task.timeType === "Minutes") {
                      estText = `${task.estimatedMinutes} mins`;
                    } else {
                      const h = Math.floor(task.estimatedMinutes / 60);
                      const m = task.estimatedMinutes % 60;
                      if (h > 0 && m > 0) estText = `${h}h ${m}m`;
                      else if (h > 0) estText = `${h} hrs`;
                      else estText = `${m} mins`;
                    }
                  } else if (task.taskTime) {
                    estText = `${task.taskTime} ${task.timeType === "Minutes" ? "mins" : "hrs"}`;
                  } else if (task.estHours || task.estMinutes) {
                    estText = `${task.estHours || 0}h ${task.estMinutes || 0}m`;
                  }

                  let actualText = "—";
                  if (task.actualMinutes !== undefined && task.actualMinutes !== null && task.actualMinutes > 0) {
                    const h = Math.floor(task.actualMinutes / 60);
                    const m = task.actualMinutes % 60;
                    if (h > 0 && m > 0) actualText = `${h}h ${m}m`;
                    else if (h > 0) actualText = `${h} hrs`;
                    else actualText = `${m} mins`;
                  } else if (task.actualHours || task.actualMinutes) {
                    actualText = `${task.actualHours || 0}h ${task.actualMinutes || 0}m`;
                  }

                  const formatTaskCreatedDate = (t) => {
                    if (t.createdDate) return t.createdDate;
                    if (!t.createdAt) return "—";
                    const d = new Date(t.createdAt);
                    const day = String(d.getDate()).padStart(2, "0");
                    const month = String(d.getMonth() + 1).padStart(2, "0");
                    const year = d.getFullYear();
                    return `${day}-${month}-${year}`;
                  };

                  const statusBadgeClass = getStatusBadge(task.status);

                  return (
                    <tr
                      key={task._id}
                      className="hover:bg-surface-container-lowest/70 transition-colors"
                    >
                      {/* # */}
                      <td className="py-3.5 px-3 text-center text-sm font-semibold text-on-surface-variant w-1 whitespace-nowrap">
                        {(currentPage - 1) * pageSize + idx + 1}
                      </td>

                      {/* Task Name & Description */}
                      <td className="py-3.5 px-4">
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
                          onClick={() => handleOpenViewModal(task)}
                          className="font-bold text-sm text-primary hover:underline flex items-center gap-1.5 cursor-pointer text-left"
                          title="View task details"
                        >
                          <span>{task.title}</span>
                        </button>
                        {task.description && (
                          <div className="text-xs text-on-surface-variant/80 mt-0.5 line-clamp-1 max-w-md">
                            {task.description}
                          </div>
                        )}
                        {task.completionLink && (
                          <div className="mt-1 flex items-center gap-2 flex-wrap">
                            {parseLinks(task.completionLink).map((lnk, lIdx) => (
                              <a
                                key={lIdx}
                                href={lnk.href}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 px-2.5 py-0.5 bg-blue-50 hover:bg-blue-100 text-blue-700 rounded-md text-xs font-semibold border border-blue-200 transition-colors max-w-[260px]"
                                title={lnk.description ? (lnk.url + " (" + lnk.description + ")") : lnk.url}
                                onClick={(e) => e.stopPropagation()}
                              >
                                <Icon name="link" size={13} className="flex-shrink-0" />
                                <span className="truncate">{lnk.url}</span>
                                <Icon name="open_in_new" size={11} className="flex-shrink-0" />
                              </a>
                            ))}
                            <a
                              href="/admin/updated-link"
                              className="text-[11px] font-bold text-emerald-600 hover:text-emerald-700 hover:underline flex items-center gap-0.5"
                              title="View in Updated Link page"
                            >
                              <span>Updated Link</span>
                              <Icon name="arrow_forward" size={12} />
                            </a>
                          </div>
                        )}
                        {task.requireCompletionLink === "Yes" && !task.completionLink && (
                          <div className="mt-1">
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-purple-50 text-purple-700 rounded-md text-[11px] font-bold border border-purple-200">
                              <Icon name="link" size={12} />
                              Link Required
                            </span>
                          </div>
                        )}
                      </td>

                      {/* Assigned Co-Ordinator */}
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <div className="flex items-center gap-2.5">
                          <div className="w-8 h-8 rounded-full bg-primary/10 text-primary font-bold text-xs flex items-center justify-center flex-shrink-0">
                            {coordName.charAt(0).toUpperCase()}
                          </div>
                          <div className="min-w-0">
                            <div className="text-xs font-bold text-on-surface">
                              {coordName}
                            </div>
                            <div className="text-[11px] text-on-surface-variant">
                              {coordDesignation}
                            </div>
                          </div>
                        </div>
                      </td>

                      {/* Est. Timing */}
                      <td className="py-3.5 px-3 text-center align-middle whitespace-nowrap">
                        <span className="text-xs font-semibold text-on-surface bg-surface-container-low px-2 py-1 rounded-md border border-outline-variant/20 inline-flex items-center gap-1">
                          <Icon name="schedule" size={14} className="text-on-surface-variant" />
                          {estText}
                        </span>
                      </td>

                      {/* Actual Timing */}
                      <td className="py-3.5 px-3 text-center align-middle whitespace-nowrap">
                        <span className="text-xs font-semibold text-on-surface bg-surface-container-low px-2 py-1 rounded-md border border-outline-variant/20 inline-flex items-center gap-1">
                          <Icon name="timer" size={14} className="text-on-surface-variant" />
                          {actualText}
                        </span>
                      </td>

                      {/* Created Date */}
                      <td className="py-3.5 px-3 text-center align-middle whitespace-nowrap">
                        <span className="text-xs font-semibold text-on-surface whitespace-nowrap">
                          {formatTaskCreatedDate(task)}
                        </span>
                      </td>

                      {/* Actions */}
                      <td className="py-3.5 px-3 text-center align-middle w-1 whitespace-nowrap">
                        <div className="flex justify-center items-center gap-1">
                          {/* View */}
                          <button
                            type="button"
                            onClick={() => handleOpenViewModal(task)}
                            className="p-1.5 text-on-secondary-container hover:text-primary hover:bg-surface-container rounded-lg transition-colors cursor-pointer flex items-center justify-center"
                            title="View task details"
                          >
                            <Icon name="visibility" size={18} />
                          </button>

                          {/* Edit - only when task is not completed */}
                          {String(task.status || '').toLowerCase() !== 'completed' && (
                            <button
                              type="button"
                              onClick={() => handleOpenEditModal(task)}
                              className="p-1.5 text-on-secondary-container hover:text-primary hover:bg-surface-container rounded-lg transition-colors cursor-pointer flex items-center justify-center"
                              title="Edit task details"
                            >
                              <Icon name="edit" size={18} />
                            </button>
                          )}

                          {/* Quick Pause / Resume Status Toggle */}
                          {(task.status === "In Progress" || task.status === "Pending") && (
                            <button
                              type="button"
                              onClick={() => handleStatusChange(task._id, "On Hold")}
                              className="p-1.5 text-amber-600 hover:text-amber-700 hover:bg-amber-100/60 rounded-lg transition-colors cursor-pointer flex items-center justify-center"
                              title="Put On Hold"
                            >
                              <Icon name="pause_circle" size={18} />
                            </button>
                          )}
                          {task.status === "On Hold" && (
                            <button
                              type="button"
                              onClick={() => handleStatusChange(task._id, "In Progress")}
                              className="p-1.5 text-blue-600 hover:text-blue-700 hover:bg-blue-100/60 rounded-lg transition-colors cursor-pointer flex items-center justify-center"
                              title="Mark In Progress"
                            >
                              <Icon name="play_circle" size={18} />
                            </button>
                          )}

                          {/* Delete */}
                          <button
                            type="button"
                            onClick={() => handleDeleteTask(task)}
                            className="p-1.5 text-on-secondary-container hover:text-error hover:bg-surface-container rounded-lg transition-colors cursor-pointer flex items-center justify-center"
                            title="Delete"
                          >
                            <Icon name="delete" size={18} />
                          </button>
                        </div>
                      </td>

                      {/* Status Pill Badge */}
                      <td className="py-3.5 px-3 text-center align-middle w-1 whitespace-nowrap">
                        <span
                          className={`inline-block px-3 py-1 rounded-full text-xs font-bold border whitespace-nowrap ${statusBadgeClass}`}
                        >
                          {task.status}
                        </span>
                      </td>
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td colSpan="8" className="py-14 text-center text-on-surface-variant">
                    <div className="flex flex-col items-center justify-center max-w-sm mx-auto">
                      <div className="w-12 h-12 rounded-full bg-surface-container-low flex items-center justify-center text-on-surface-variant/60 mb-3">
                        <Icon name="assignment" size={24} />
                      </div>
                      <p className="text-sm font-semibold text-on-surface">No coordinator tasks found</p>
                      <p className="text-xs text-on-surface-variant mt-1">
                        {searchTerm || statusFilter !== "All"
                          ? "Try adjusting your search query or status filter tab."
                          : "Get started by adding a new coordinator task."}
                      </p>
                      {!searchTerm && statusFilter === "All" && (
                        <button
                          onClick={handleOpenAddModal}
                          className="mt-4 px-4 py-2 bg-primary text-white rounded-lg text-xs font-bold shadow-md shadow-primary/20 hover:scale-[1.02] cursor-pointer flex items-center gap-1.5"
                        >
                          <Icon name="add" size={16} />
                          Add Task
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination Component */}
        {totalItems > 0 && (
          <Pagination
            currentPage={currentPage}
            totalPages={totalPages}
            totalItems={totalItems}
            pageSize={pageSize}
            onPageChange={handlePageChange}
            itemLabel="coordinator tasks"
            isLoading={isLoading}
          />
        )}
      </div>

      {/* ── Add / Edit Task Modal Popup ────────────────────────────── */}
      {isModalOpen && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
          {/* Backdrop */}
          <div
            className="absolute inset-0 bg-black/50 backdrop-blur-sm transition-opacity"
            onClick={handleCloseModal}
          />

          {/* Dialog Container */}
          <div className="bg-surface rounded-2xl shadow-2xl w-full max-w-[540px] overflow-hidden relative z-10 animate-toast-in border border-outline-variant/30 flex flex-col max-h-[90vh]">
            {/* Modal Header */}
            <div className="px-6 py-4 border-b border-outline-variant/20 flex justify-between items-center bg-gradient-to-r from-primary/5 via-transparent to-transparent">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-lg bg-primary/10 text-primary flex items-center justify-center">
                  <Icon name={editingTask ? "edit_note" : "add_task"} size={22} />
                </div>
                <div>
                  <h3 className="text-title-md font-bold text-on-surface">
                    {editingTask ? "Edit Coordinator Task" : "Add Coordinator Task"}
                  </h3>
                  <p className="text-xs text-on-surface-variant">
                    {editingTask
                      ? "Update task details and timing"
                      : "Create and assign task to Co-Ordinator"}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={handleCloseModal}
                disabled={isSubmitting}
                className="text-on-surface-variant hover:text-on-surface p-1 rounded-lg hover:bg-surface-container transition-colors cursor-pointer disabled:opacity-40"
              >
                <Icon name="close" size={20} />
              </button>
            </div>

            {/* Modal Form */}
            <form onSubmit={handleSubmit} className="p-6 space-y-4 overflow-y-auto">
              
              {/* Field 0: Project (Optional / Selectable) */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="font-semibold text-sm text-on-surface" htmlFor="taskProject">
                    Project <span className="text-on-surface-variant font-normal text-xs">(Optional)</span>
                  </label>
                  {projectName && (
                    <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200">
                      Selected: {projectName}
                    </span>
                  )}
                </div>
                <SearchableSelect
                  id="taskProject"
                  value={projectId}
                  onChange={(pId) => {
                    setProjectId(pId);
                    const found = projectsList.find(p => String(p._id) === String(pId));
                    setProjectName(found ? found.projectName : "");
                  }}
                  options={projectsList.map(p => ({ _id: p._id, name: p.projectName, clientName: p.clientName }))}
                  placeholder="Select client project..."
                  dropdownClassName="max-h-56"
                />
                <p className="text-xs text-on-surface-variant">
                  Select a project or clear to create a general coordination task.
                </p>
              </div>

              {/* Field 1: Title */}
              <div className="space-y-1.5">
                <label className="font-semibold text-sm text-on-surface" htmlFor="taskTitle">
                  Title <span className="text-red-500">*</span>
                </label>
                <input
                  id="taskTitle"
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Enter task title..."
                  required
                  autoFocus
                  className="w-full px-3.5 py-2.5 bg-surface-container-low border border-outline-variant/30 rounded-lg text-on-surface font-medium focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent transition-all text-sm"
                />
              </div>

              {/* Field 2: Description */}
              <div className="space-y-1.5">
                <label className="font-semibold text-sm text-on-surface" htmlFor="taskDesc">
                  Description
                </label>
                <textarea
                  id="taskDesc"
                  rows="3"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Enter detailed task instructions or description..."
                  className="w-full px-3.5 py-2 bg-surface-container-low border border-outline-variant/30 rounded-lg text-on-surface font-medium focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent transition-all text-sm leading-relaxed"
                />
              </div>

              {/* Field 3: Assign to (Searchable Select dropdown matching Image 1) */}
              <div className="space-y-1.5">
                <label className="font-semibold text-sm text-on-surface" htmlFor="assignedTo">
                  Assign to <span className="text-red-500">*</span>
                </label>
                <SearchableSelect
                  id="assignedTo"
                  value={assignedTo}
                  onChange={setAssignedTo}
                  options={coordinators}
                  placeholder="Search developer..."
                  dropdownClassName="max-h-56"
                />
                {coordinators.length === 0 && (
                  <p className="text-xs text-amber-600 mt-1">
                    No employees currently marked with designation type &apos;Co-Ordinator&apos;.
                    Please update employee designation in Employees page.
                  </p>
                )}
              </div>

              {/* Field 4: Est. Time with h / m toggle matching Image 2 */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="font-semibold text-sm text-on-surface" htmlFor="taskTime">
                    est time ({timeType === "Minutes" ? "mins" : "hrs"}) <span className="text-red-500">*</span>
                  </label>
                  <div className="flex items-center gap-0.5 bg-slate-100 p-0.5 rounded text-[10px]">
                    <button
                      type="button"
                      onClick={() => setTimeType("Hours")}
                      className={`px-1.5 py-0.5 font-bold rounded cursor-pointer transition-all ${timeType !== "Minutes"
                          ? "bg-white text-primary shadow-xs"
                          : "text-slate-600 hover:text-slate-900"
                        }`}
                      title="Hours (h)"
                    >
                      h
                    </button>
                    <span className="text-slate-300 text-[9px] font-bold">/</span>
                    <button
                      type="button"
                      onClick={() => setTimeType("Minutes")}
                      className={`px-1.5 py-0.5 font-bold rounded cursor-pointer transition-all ${timeType === "Minutes"
                          ? "bg-white text-primary shadow-xs"
                          : "text-slate-600 hover:text-slate-900"
                        }`}
                      title="Minutes (m)"
                    >
                      m
                    </button>
                  </div>
                </div>
                <div className="relative">
                  <input
                    id="taskTime"
                    type="text"
                    value={taskTime}
                    onChange={(e) => setTaskTime(e.target.value.replace(/[^0-9.]/g, ""))}
                    placeholder={timeType === "Minutes" ? "e.g. 30" : "e.g. 2"}
                    className="w-full h-11 px-3.5 pr-12 bg-surface-container-low border border-outline-variant/30 rounded-lg text-on-surface font-medium focus:outline-none focus:ring-2 focus:ring-primary text-sm"
                    required
                  />
                  <span className="absolute right-3.5 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400 pointer-events-none uppercase">
                    {timeType === "Minutes" ? "MIN" : "HR"}
                  </span>
                </div>
              </div>

              {/* Field 5: Require Completion Link (Yes / No) */}
              <div className="space-y-1.5">
                <label className="font-semibold text-sm text-on-surface block">
                  Require Completion Link? <span className="text-red-500">*</span>
                </label>
                <div className="flex items-center gap-6 h-11 px-4 bg-surface-container-low border border-outline-variant/30 rounded-lg">
                  <label className="flex items-center gap-2 text-sm font-semibold text-on-surface cursor-pointer">
                    <input
                      type="radio"
                      name="coordinatorRequireCompletionLink"
                      value="Yes"
                      checked={requireCompletionLink === "Yes"}
                      onChange={(e) => setRequireCompletionLink(e.target.value)}
                      className="accent-primary w-4 h-4 cursor-pointer"
                    />
                    <span>Yes</span>
                  </label>
                  <label className="flex items-center gap-2 text-sm font-semibold text-on-surface cursor-pointer">
                    <input
                      type="radio"
                      name="coordinatorRequireCompletionLink"
                      value="No"
                      checked={requireCompletionLink === "No"}
                      onChange={(e) => setRequireCompletionLink(e.target.value)}
                      className="accent-primary w-4 h-4 cursor-pointer"
                    />
                    <span>No</span>
                  </label>
                </div>
                <p className="text-[11px] text-on-surface-variant/80">
                  If &apos;Yes&apos;, the employee must submit a completion link upon finishing the task, which sends the update to the Updated Link page.
                </p>
              </div>

              {/* Modal Actions */}
              <div className="pt-3 flex justify-end gap-3 border-t border-outline-variant/20">
                <button
                  type="button"
                  onClick={handleCloseModal}
                  disabled={isSubmitting}
                  className="px-5 py-2.5 border border-outline-variant/30 rounded-lg font-bold text-sm hover:bg-surface-container-low transition-colors cursor-pointer disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="px-6 py-2.5 bg-primary text-white rounded-lg font-bold text-sm hover:brightness-110 active:scale-[0.98] transition-all cursor-pointer shadow-md shadow-primary/20 flex items-center gap-2 disabled:opacity-60"
                >
                  {isSubmitting ? (
                    <>
                      <Icon name="sync" size={18} className="animate-spin" />
                      Saving...
                    </>
                  ) : (
                    <>
                      <Icon name="check" size={18} />
                      {editingTask ? "Update Task" : "Create Task"}
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── View Task Details Modal Popup ────────────────────────── */}
      {isViewModalOpen && viewingTask && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
          {/* Backdrop */}
          <div
            className="absolute inset-0 bg-black/50 backdrop-blur-sm transition-opacity"
            onClick={handleCloseViewModal}
          />

          {/* Modal Dialog */}
          <div className="bg-surface rounded-2xl shadow-2xl w-full max-w-[520px] overflow-hidden relative z-10 animate-toast-in border border-outline-variant/30 flex flex-col max-h-[90vh]">
            {/* Header */}
            <div className="px-6 py-4 border-b border-outline-variant/20 flex justify-between items-center bg-gradient-to-r from-primary/5 via-transparent to-transparent">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-lg bg-primary/10 text-primary flex items-center justify-center">
                  <Icon name="visibility" size={22} />
                </div>
                <div>
                  <h3 className="text-title-md font-bold text-on-surface">Task Details</h3>
                  <p className="text-xs text-on-surface-variant">Title and description</p>
                </div>
              </div>

              <button
                type="button"
                onClick={handleCloseViewModal}
                className="text-on-surface-variant hover:text-on-surface p-1 rounded-lg hover:bg-surface-container transition-colors cursor-pointer"
              >
                <Icon name="close" size={20} />
              </button>
            </div>

            {/* Body: Title & Description Only */}
            <div className="p-6 space-y-4 overflow-y-auto">
                            {/* Associated Project */}
              {(viewingTask.projectName || viewingTask.projectId?.projectName) && (
                <div className="space-y-1.5">
                  <span className="text-xs font-bold text-on-surface-variant/70 uppercase tracking-wider block">
                    Associated Project
                  </span>
                  <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold bg-emerald-50 text-emerald-800 border border-emerald-200">
                    <Icon name="business_center" size={15} className="text-emerald-600" />
                    <span>{viewingTask.projectName || viewingTask.projectId?.projectName}</span>
                  </div>
                </div>
              )}
              {/* Title */}
              <div className="space-y-1.5">
                <span className="text-xs font-bold text-on-surface-variant/70 uppercase tracking-wider block">
                  Title
                </span>
                <div className="text-base font-bold text-on-surface bg-surface-container-low px-3.5 py-2.5 rounded-lg border border-outline-variant/20 leading-snug">
                  {viewingTask.title}
                </div>
              </div>

              {/* Description */}
              <div className="space-y-1.5">
                <span className="text-xs font-bold text-on-surface-variant/70 uppercase tracking-wider block">
                  Description
                </span>
                <div className="text-sm text-on-surface bg-surface-container-low px-3.5 py-3 rounded-lg border border-outline-variant/20 leading-relaxed whitespace-pre-wrap min-h-[80px]">
                  {viewingTask.description ? (
                    viewingTask.description
                  ) : (
                    <span className="text-on-surface-variant/60 italic">No description provided</span>
                  )}
                </div>
              </div>

              {/* Require Completion Link */}
              <div className="space-y-1.5">
                <span className="text-xs font-bold text-on-surface-variant/70 uppercase tracking-wider block">
                  Require Completion Link
                </span>
                <div>
                  <span
                    className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold border ${
                      viewingTask.requireCompletionLink === "Yes"
                        ? "bg-purple-50 text-purple-700 border-purple-200"
                        : "bg-gray-100 text-gray-700 border-gray-200"
                    }`}
                  >
                    <Icon name={viewingTask.requireCompletionLink === "Yes" ? "check_circle" : "cancel"} size={14} />
                    {viewingTask.requireCompletionLink === "Yes" ? "Yes - Required" : "No - Optional"}
                  </span>
                </div>
              </div>

              {/* Submitted Completion Link */}
              {viewingTask.completionLink ? (
                <div className="space-y-2 bg-blue-50/60 p-3.5 rounded-xl border border-blue-200/70">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-blue-900 uppercase tracking-wider flex items-center gap-1">
                      <Icon name="link" size={15} className="text-blue-600" />
                      Submitted Completion Link
                    </span>
                    <a
                      href="/admin/updated-link"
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
              ) : viewingTask.requireCompletionLink === "Yes" ? (
                <div className="bg-amber-50 p-3 rounded-lg border border-amber-200 text-xs font-medium text-amber-800 flex items-center gap-2">
                  <Icon name="info" size={16} className="text-amber-600 flex-shrink-0" />
                  <span>Completion link is required and will be submitted once the coordinator finishes this task.</span>
                </div>
              ) : null}
            </div>

            {/* Actions */}
            <div className="px-6 py-3.5 border-t border-outline-variant/20 bg-surface-container-low/40 flex justify-between items-center gap-2.5">
              {viewingTask.completionLink ? (
                <a
                  href="/admin/updated-link"
                  className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg font-bold text-xs sm:text-sm flex items-center gap-1.5 shadow-sm transition-colors"
                >
                  <Icon name="open_in_new" size={16} />
                  <span>View in Updated Links</span>
                </a>
              ) : <div />}
              <button
                type="button"
                onClick={handleCloseViewModal}
                className="px-5 py-2 bg-primary text-white rounded-lg font-bold text-xs sm:text-sm hover:brightness-110 active:scale-[0.98] transition-all cursor-pointer shadow-md shadow-primary/20"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Configure Employee Edit Access Modal (Matching Reference Image) ── */}
      {isAccessModalOpen && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
          <div
            className="absolute inset-0 bg-slate-900/60 backdrop-blur-md transition-opacity"
            onClick={() => {
              if (!isSavingAccess) setIsAccessModalOpen(false);
            }}
          />
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-[560px] overflow-hidden relative z-10 animate-toast-in border border-slate-100 flex flex-col max-h-[90vh]">
            {/* Header */}
            <div className="px-6 py-4 border-b border-slate-100 flex justify-between items-center bg-slate-50/80">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center font-bold">
                  <Icon name="admin_panel_settings" size={20} />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-800">
                    Configure Employee Edit Access
                  </h3>
                  <p className="text-xs text-slate-500 font-medium">
                    Coordinator Work Permissions
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  if (!isSavingAccess) setIsAccessModalOpen(false);
                }}
                className="p-1.5 rounded-full text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 transition-colors cursor-pointer flex items-center justify-center"
              >
                <Icon name="close" size={18} />
              </button>
            </div>

            {/* Form */}
            <form onSubmit={handleSaveAccess} className="p-6 space-y-4 overflow-y-auto">
              {isLoadingAccess ? (
                <div className="py-12 flex flex-col items-center justify-center text-slate-500">
                  <Icon name="sync" size={28} className="animate-spin text-emerald-600 mb-2" />
                  <span className="text-xs font-semibold">Loading coordinator permissions...</span>
                </div>
              ) : accessEmployeeList.length > 0 ? (
                <>
                  {/* Select Developer Dropdown */}
                  <div className="space-y-1.5">
                    <label className="font-bold text-xs text-slate-600 block">
                      Select Developer
                    </label>
                    <div className="relative">
                      <select
                        value={selectedAccessEmpId}
                        onChange={(e) => setSelectedAccessEmpId(e.target.value)}
                        className="w-full h-11 pl-3.5 pr-10 bg-slate-50 border border-slate-200 rounded-xl text-sm font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500/30 appearance-none cursor-pointer"
                      >
                        {accessEmployeeList.map((emp) => (
                          <option key={emp._id} value={emp._id}>
                            {emp.name} ({emp.position || emp.designationType || "Developer"})
                          </option>
                        ))}
                      </select>
                      <Icon
                        name="keyboard_arrow_down"
                        size={20}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 pointer-events-none"
                      />
                    </div>
                  </div>

                  {/* Permissions Table (Matching reference image) */}
                  <div className="border border-slate-200/80 rounded-xl overflow-hidden mt-3 shadow-xs">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="bg-slate-50/90 border-b border-slate-200 text-slate-500 font-bold uppercase tracking-wider text-[11px]">
                          <th className="py-3 px-4">ACCESS NAME</th>
                          <th className="py-3 px-4 text-center w-[120px]">ADD ACCESS</th>
                          <th className="py-3 px-4 text-center w-[120px]">EDIT ACCESS</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 bg-white">
                        {(empAccessMap[selectedAccessEmpId] || DEFAULT_COORDINATOR_PERMISSIONS).map(
                          (acc, index) => {
                            const isManualTimesheet =
                              acc.name.toLowerCase().includes("timesheet") ||
                              acc.name.toLowerCase().includes("time sheet");

                            return (
                              <tr key={acc.name} className="hover:bg-slate-50/60 transition-colors">
                                <td className="py-3.5 px-4 font-semibold text-slate-800">
                                  {acc.name}
                                </td>
                                <td className="py-3.5 px-4 text-center align-middle">
                                  <label className="inline-flex items-center justify-center cursor-pointer">
                                    <input
                                      type="checkbox"
                                      checked={Boolean(acc.canAdd)}
                                      onChange={() =>
                                        handleToggleAccess(selectedAccessEmpId, index, "canAdd")
                                      }
                                      className="w-4 h-4 text-emerald-600 focus:ring-emerald-500 rounded border-slate-300 cursor-pointer"
                                    />
                                  </label>
                                </td>
                                <td className="py-3.5 px-4 text-center align-middle">
                                  {isManualTimesheet ? (
                                    <span className="text-slate-400 font-semibold">—</span>
                                  ) : (
                                    <label className="inline-flex items-center justify-center cursor-pointer">
                                      <input
                                        type="checkbox"
                                        checked={Boolean(acc.canEdit)}
                                        onChange={() =>
                                          handleToggleAccess(selectedAccessEmpId, index, "canEdit")
                                        }
                                        className="w-4 h-4 text-emerald-600 focus:ring-emerald-500 rounded border-slate-300 cursor-pointer"
                                      />
                                    </label>
                                  )}
                                </td>
                              </tr>
                            );
                          }
                        )}
                      </tbody>
                    </table>
                  </div>
                </>
              ) : (
                <div className="py-8 text-center text-sm text-slate-500 font-medium">
                  No employees found.
                </div>
              )}

              {/* Action Buttons */}
              <div className="pt-4 flex justify-end gap-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsAccessModalOpen(false)}
                  disabled={isSavingAccess}
                  className="px-5 py-2 border border-slate-300 rounded-xl font-bold text-xs text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer shadow-xs disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSavingAccess || accessEmployeeList.length === 0}
                  className="px-6 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-bold text-xs active:scale-[0.98] transition-all cursor-pointer shadow-md shadow-emerald-600/25 flex items-center gap-1.5 disabled:opacity-50"
                >
                  {isSavingAccess ? (
                    <>
                      <Icon name="sync" size={16} className="animate-spin" />
                      <span>Updating...</span>
                    </>
                  ) : (
                    <span>Update</span>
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

export default CoordinatorTasks;
