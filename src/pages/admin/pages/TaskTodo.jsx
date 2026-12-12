import React, { useState, useEffect } from "react";
import { useSelector } from "react-redux";
import { useSearchParams, useLocation } from "react-router-dom";
import Icon from "../../../components/Icon";
import FrequentlyAccessedStar from "../../../components/FrequentlyAccessedStar";
import { useToast } from "../../../context/ToastContext";
import { useConfirmation } from "../../../context/ConfirmationContext";
import {
  getAdminTodos,
  createAdminTodo,
  updateAdminTodo,
  toggleAdminTodoStatus,
  postponeAdminTodo,
  deleteAdminTodo,
} from "../../../api/adminTodoService";

// Helper utilities for date formatting & calculation
const getTodayString = () => {
  const d = new Date();
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
};

const formatDateDisplay = (dateStr) => {
  if (!dateStr) return "";
  const cleanDate = dateStr.split("T")[0];
  const parts = cleanDate.split("-");
  if (parts.length !== 3) return dateStr;
  const [year, month, day] = parts;
  return `${day.padStart(2, "0")}-${month.padStart(2, "0")}-${year}`;
};

const normalizeDateString = (dateValue) => {
  if (!dateValue) return "";
  let cleanDate = "";
  if (typeof dateValue === "string") {
    cleanDate = dateValue.split("T")[0].trim();
  } else if (dateValue instanceof Date) {
    const y = dateValue.getFullYear();
    const m = String(dateValue.getMonth() + 1).padStart(2, "0");
    const d = String(dateValue.getDate()).padStart(2, "0");
    cleanDate = `${y}-${m}-${d}`;
  }

  if (cleanDate.includes("-")) {
    const parts = cleanDate.split("-");
    if (parts.length === 3 && parts[0].length === 2 && parts[2].length === 4) {
      cleanDate = `${parts[2]}-${parts[1]}-${parts[0]}`;
    }
  }
  return cleanDate;
};

const getItemDateTime = (item) => {
  const normDate = normalizeDateString(item?.date || item?.createdAt);
  if (normDate) {
    const parts = normDate.split("-");
    if (parts.length === 3) {
      const [y, m, d] = parts;
      const t = new Date(Number(y), Number(m) - 1, Number(d)).getTime();
      if (!isNaN(t)) return t;
    }
  }
  const fallback = new Date(item?.createdAt || item?.date || 0).getTime();
  return isNaN(fallback) ? 0 : fallback;
};

const getAdjacentDate = (dateStr, daysDelta) => {
  const baseDate = dateStr || getTodayString();
  const parts = baseDate.split("-");
  if (parts.length !== 3) return getTodayString();
  const [year, month, day] = parts;
  const d = new Date(year, month - 1, day);
  d.setDate(d.getDate() + daysDelta);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${dd}`;
};

const formatTableRelativeDate = (dateValue) => {
  if (!dateValue) return "-";
  const cleanDate = normalizeDateString(dateValue);
  const today = getTodayString();
  const yesterday = getAdjacentDate(today, -1);
  const tomorrow = getAdjacentDate(today, 1);
  const formatted = formatDateDisplay(dateValue);

  if (cleanDate === today) {
    return (
      <div className="flex flex-col items-center justify-center">
        <span className="font-bold text-primary text-xs tracking-wide">Today</span>
        <span className="text-[10px] text-on-surface-variant/70 font-medium">{formatted}</span>
      </div>
    );
  }
  if (cleanDate === yesterday) {
    return (
      <div className="flex flex-col items-center justify-center">
        <span className="font-bold text-amber-600 text-xs tracking-wide">Yesterday</span>
        <span className="text-[10px] text-on-surface-variant/70 font-medium">{formatted}</span>
      </div>
    );
  }
  if (cleanDate === tomorrow) {
    return (
      <div className="flex flex-col items-center justify-center">
        <span className="font-bold text-blue-600 text-xs tracking-wide">Tomorrow</span>
        <span className="text-[10px] text-on-surface-variant/70 font-medium">{formatted}</span>
      </div>
    );
  }

  return (
    <span className="font-medium text-xs text-on-surface-variant">
      {formatted}
    </span>
  );
};

const TaskTodo = () => {
  const toast = useToast();
  const confirm = useConfirmation();
  const user = useSelector((state) => state.auth.user);
  const canEdit = user?.role === "admin" || !!user?.permissions?.todo?.edit;
  const canDelete = user?.role === "admin" || !!user?.permissions?.todo?.delete;

  const [searchParams] = useSearchParams();
  const location = useLocation();
  const dateFromQuery = searchParams.get("date") || location.state?.selectedDate;

  // Selected date state (defaults to query date or empty for all)
  const [selectedDate, setSelectedDate] = useState(dateFromQuery );
  const [todos, setTodos] = useState([]);
  const [stats, setStats] = useState({ total: 0, pending: 0, completed: 0, postponed: 0 });
  const [isLoading, setIsLoading] = useState(false);
  const [activeTab, setActiveTab] = useState("all"); // 'all' | 'pending' | 'completed' | 'postponed'
  const [searchTerm, setSearchTerm] = useState("");

  // Sync when query param changes
  useEffect(() => {
    const qDate = searchParams.get("date") || location.state?.selectedDate;
    if (qDate && qDate !== selectedDate) {
      setSelectedDate(qDate);
    }
  }, [searchParams, location.state]);

  // Add modal state
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [modalDate, setModalDate] = useState(getTodayString());
  const [modalDescription, setModalDescription] = useState("");
  const [isModalSaving, setIsModalSaving] = useState(false);

  // Edit modal state
  const [editingItem, setEditingItem] = useState(null);
  const [editDescription, setEditDescription] = useState("");
  const [isUpdating, setIsUpdating] = useState(false);

  // Postpone modal state
  const [postponingItem, setPostponingItem] = useState(null);
  const [targetPostponeDate, setTargetPostponeDate] = useState("");
  const [isPostponing, setIsPostponing] = useState(false);

  // Fetch tasks when selectedDate changes or window updates
  useEffect(() => {
    fetchTodos(selectedDate);

    const handleTodoUpdated = () => {
      fetchTodos(selectedDate);
    };

    window.addEventListener("todo-updated", handleTodoUpdated);
    return () => {
      window.removeEventListener("todo-updated", handleTodoUpdated);
    };
  }, [selectedDate]);

  const fetchTodos = async (date) => {
    try {
      setIsLoading(true);
      const res = await getAdminTodos(date);
      if (res.success) {
        setTodos(res.todos || []);
        if (res.stats) {
          setStats(res.stats);
        }
      }
    } catch (error) {
      console.error("fetchTodos error:", error);
      toast.error("Failed to load Task To-Do items");
    } finally {
      setIsLoading(false);
    }
  };

  // Add Modal Handlers
  const openAddModal = () => {
    setModalDate(selectedDate || getTodayString());
    setModalDescription("");
    setIsAddModalOpen(true);
  };

  const closeAddModal = () => {
    setIsAddModalOpen(false);
    setModalDescription("");
  };

  const handleModalAddTodo = async (e) => {
    e.preventDefault();
    const trimmed = modalDescription.trim();
    if (!trimmed) {
      toast.error("Please enter a to-do description");
      return;
    }
    const targetDate = modalDate || selectedDate;
    setIsModalSaving(true);
    try {
      const res = await createAdminTodo({
        todoDescription: trimmed,
        date: targetDate,
      });
      if (res.success) {
        toast.success("Task To-Do item added successfully");
        closeAddModal();
        window.dispatchEvent(new Event("todo-updated"));
        if (targetDate !== selectedDate) {
          setSelectedDate(targetDate);
        } else {
          fetchTodos(selectedDate);
        }
      }
    } catch (error) {
      toast.error(error.response?.data?.message || "Failed to add Task To-Do item");
    } finally {
      setIsModalSaving(false);
    }
  };

  // Toggle status checkbox (pending -> completed)
  const handleToggleStatus = async (item) => {
    if (item.status === "completed") return; // Completed task checkbox is disabled
    const newStatus = "completed";
    setTodos((prev) =>
      prev.map((t) => (t._id === item._id ? { ...t, status: newStatus } : t))
    );
    try {
      const res = await toggleAdminTodoStatus(item._id, newStatus);
      if (res.success) {
        toast.success("Task marked as Completed");
        window.dispatchEvent(new Event("todo-updated"));
        fetchTodos(selectedDate);
      }
    } catch (error) {
      fetchTodos(selectedDate);
      toast.error(error.response?.data?.message || "Failed to update task status");
    }
  };

  // Postpone Modal Handlers
  const openPostponeModal = (item) => {
    setPostponingItem(item);
    setTargetPostponeDate(getAdjacentDate(selectedDate, 1));
  };

  const closePostponeModal = () => {
    setPostponingItem(null);
    setTargetPostponeDate("");
  };

  const handlePostponeSubmit = async (e) => {
    e.preventDefault();
    if (!targetPostponeDate) {
      toast.error("Please select a target postponed date");
      return;
    }
    if (targetPostponeDate === selectedDate) {
      toast.error("Target postponed date must be different from current task date");
      return;
    }
    setIsPostponing(true);
    try {
      const res = await postponeAdminTodo(postponingItem._id, targetPostponeDate);
      if (res.success) {
        toast.success(`Task postponed to ${formatDateDisplay(targetPostponeDate)}`);
        closePostponeModal();
        window.dispatchEvent(new Event("todo-updated"));
        fetchTodos(selectedDate);
      }
    } catch (error) {
      toast.error(error.response?.data?.message || "Failed to postpone task");
    } finally {
      setIsPostponing(false);
    }
  };

  // Edit Modal Handlers
  const openEditModal = (item) => {
    setEditingItem(item);
    setEditDescription(item.todoDescription);
  };

  const closeEditModal = () => {
    setEditingItem(null);
    setEditDescription("");
  };

  const handleUpdate = async (e) => {
    e.preventDefault();
    const trimmed = editDescription.trim();
    if (!trimmed) {
      toast.error("Please enter a description");
      return;
    }
    setIsUpdating(true);
    try {
      const res = await updateAdminTodo(editingItem._id, { todoDescription: trimmed });
      if (res.success) {
        toast.success("Task To-Do item updated successfully");
        closeEditModal();
        window.dispatchEvent(new Event("todo-updated"));
        fetchTodos(selectedDate);
      }
    } catch (error) {
      toast.error(error.response?.data?.message || "Failed to update Task To-Do item");
    } finally {
      setIsUpdating(false);
    }
  };

  // Delete Handler
  const handleDelete = (item) => {
    const truncated =
      item.todoDescription.length > 30
        ? item.todoDescription.substring(0, 30) + "..."
        : item.todoDescription;
    confirm({
      title: "Delete Task To-Do Item",
      message: `Are you sure you want to delete "${truncated}"?`,
      confirmText: "Delete",
      type: "danger",
      onConfirm: async () => {
        try {
          const res = await deleteAdminTodo(item._id);
          if (res.success) {
            toast.success("Task To-Do item deleted successfully");
            window.dispatchEvent(new Event("todo-updated"));
            fetchTodos(selectedDate);
          }
        } catch (error) {
          toast.error(error.response?.data?.message || "Failed to delete Task To-Do item");
        }
      },
    });
  };

  // ── Date-wise filter & dynamic tab counts ──────────────────────────────────
  const dateWiseTodos = todos.filter((item) => {
    if (!selectedDate) return true;
    const itemDate = normalizeDateString(item.date || item.createdAt);
    return itemDate === selectedDate;
  });

  const tabCounts = {
    all: dateWiseTodos.length,
    pending: dateWiseTodos.filter((t) => t.status === "pending").length,
    completed: dateWiseTodos.filter((t) => t.status === "completed").length,
  };

  // Filtering and sorting tasks (Date-wise list out first, then pending on same date)
  const filteredTodos = dateWiseTodos
    .filter((item) => {
      const matchesSearch = item.todoDescription
        .toLowerCase()
        .includes(searchTerm.toLowerCase());
      if (!matchesSearch) return false;

      if (activeTab === "pending") return item.status === "pending";
      if (activeTab === "completed") return item.status === "completed";
      return true;
    })
    .sort((a, b) => {
      // 1. Primary: Date-wise ordering (newest date first)
      const dateA = getItemDateTime(a);
      const dateB = getItemDateTime(b);
      if (dateA !== dateB) {
        return dateB - dateA;
      }

      // 2. Secondary (within the same date): Pending tasks first
      if (a.status === "pending" && b.status !== "pending") return -1;
      if (a.status !== "pending" && b.status === "pending") return 1;

      // 3. Tertiary (within same date & status): Newest created first
      const timeA = new Date(a.createdAt || 0).getTime();
      const timeB = new Date(b.createdAt || 0).getTime();
      return timeB - timeA;
    });

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Header & Date Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-headline-lg font-headline-lg text-on-surface">Task To-Do</h2>
            <FrequentlyAccessedStar
              name="Admin To-do"
              path="/admin/task-todo"
              icon="check_box"
              size={22}
            />
          </div>
          <p className="text-body-md text-on-surface-variant mt-1">
            Manage daily tasks, mark completions with checkboxes, and postpone tasks date-wise.
          </p>
        </div>

        {/* Date Controls */}
        <div className="flex items-center gap-2 bg-white p-1.5 rounded-xl border border-outline-variant/30 shadow-sm self-start sm:self-auto">
          <button
            type="button"
            onClick={() => setSelectedDate(getAdjacentDate(selectedDate, -1))}
            className="p-1.5 text-on-surface-variant hover:text-primary hover:bg-surface-container rounded-lg transition-colors cursor-pointer"
            title="Previous Day"
          >
            <Icon name="chevron_left" size={20} />
          </button>

          <div className="flex items-center gap-2 px-1">
            <Icon name="calendar_today" size={18} className="text-primary" />
            <input
              type="date"
              value={selectedDate || ""}
              onChange={(e) => setSelectedDate(e.target.value)}
              className="bg-transparent text-sm font-bold text-on-surface focus:outline-none cursor-pointer"
            />
          </div>
         {selectedDate  && <button
            type="button"
            onClick={() => setSelectedDate("")}
            className="p-1.5 text-on-surface-variant hover:text-primary hover:bg-surface-container rounded-lg transition-colors cursor-pointer"
          >
            <Icon name="close" size={20} />
          </button>}


          {/* <button
            type="button"
            onClick={() => setSelectedDate(getTodayString())}
            className={`px-2.5 py-1 text-xs font-bold rounded-md transition-all cursor-pointer ${
              selectedDate === getTodayString()
                ? "bg-primary text-white"
                : "bg-surface-container-low text-on-surface-variant hover:text-primary"
            }`}
          >
            Today
          </button>
 */}

          <button
            type="button"
            onClick={() => setSelectedDate(getAdjacentDate(selectedDate, 1))}
            className="p-1.5 text-on-surface-variant hover:text-primary hover:bg-surface-container rounded-lg transition-colors cursor-pointer"
            title="Next Day"
          >
            <Icon name="chevron_right" size={20} />
          </button>
        </div>
      </div>

      {/* ── Tabs & Search Bar & Add Button ───────────────────────────────── */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        {/* Status Filter Tabs */}
        <div className="flex items-center gap-1 p-1 bg-surface-container-low border border-outline-variant/30 rounded-lg self-start">
          {[
            { id: "all", label: `All (${tabCounts.all})` },
            { id: "pending", label: `Pending (${tabCounts.pending})` },
            { id: "completed", label: `Completed (${tabCounts.completed})` },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`px-3 py-1.5 text-xs font-bold rounded-md transition-all cursor-pointer capitalize ${
                activeTab === tab.id
                  ? "bg-white text-primary shadow-sm"
                  : "text-on-surface-variant hover:text-on-surface"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Right side: Search Bar + Add Task To-Do Button */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
          {/* Search Input */}
          <div className="relative w-full sm:w-[280px] lg:w-[320px]">
            <Icon
              name="search"
              size={20}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-on-surface-variant pointer-events-none"
            />
            <input
              type="text"
              placeholder="Search Task To-Do items..."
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

          {/* Add Task To-Do Button */}
          {canEdit && (
            <button
              type="button"
              onClick={openAddModal}
              className="px-5 py-2.5 bg-primary text-white rounded-lg font-bold text-label-md shadow-lg shadow-primary/20 hover:scale-[1.02] active:scale-[0.98] transition-all cursor-pointer flex items-center justify-center gap-2 shrink-0 h-11"
            >
              <Icon name="add_circle" size={18} />
              Add Task To-Do
            </button>
          )}
        </div>
      </div>

      {/* ── Table View (Matching ToDoList.jsx table design) ───────────────── */}
      <div className="bg-white rounded-lg shadow-sm border border-outline-variant/30 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[650px]">
            <thead>
              <tr className="bg-surface-container/40 border-b border-outline-variant/20">
                <th className="py-3.5 px-4 text-xs font-bold text-on-surface-variant uppercase tracking-wider w-[70px]">
                  S.No.
                </th>
                <th className="py-3.5 px-4 text-xs font-bold text-on-surface-variant uppercase tracking-wider w-[100px] text-center">
                  Status
                </th>
                <th className="py-3.5 px-4 text-xs font-bold text-on-surface-variant uppercase tracking-wider">
                  Task To-Do Description
                </th>
                <th className="py-3.5 px-4 text-xs font-bold text-on-surface-variant uppercase tracking-wider text-center w-[140px]">
                  Created Date
                </th>
                <th className="py-3.5 px-4 text-xs font-bold text-on-surface-variant uppercase tracking-wider text-center w-[210px]">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-outline-variant/20">
              {isLoading ? (
                <tr>
                  <td colSpan="5" className="py-12 text-center text-sm text-on-surface-variant font-medium">
                    Loading Task To-Do items...
                  </td>
                </tr>
              ) : filteredTodos.length > 0 ? (
                filteredTodos.map((todo, index) => {
                  const isDone = todo.status === "completed";
                  return (
                    <tr
                      key={todo._id}
                      className={`hover:bg-surface-container-lowest/50 transition-colors ${
                        isDone ? "bg-surface-container-low/20" : ""
                      }`}
                    >
                      {/* S.No. */}
                      <td className="py-3.5 px-4 text-sm font-semibold text-on-surface-variant">
                        {index + 1}
                      </td>

                      {/* Status Checkbox & Badge */}
                      <td className="py-3.5 px-4 text-center">
                        <div className="flex items-center justify-center gap-2">
                          <input
                            type="checkbox"
                            checked={isDone}
                            onChange={() => handleToggleStatus(todo)}
                            disabled={isDone || !canEdit}
                            className="w-4 h-4 text-emerald-600 rounded border-outline-variant focus:ring-emerald-500 accent-emerald-600 cursor-pointer disabled:cursor-not-allowed disabled:opacity-80"
                            title={isDone ? "Completed" : "Mark as Completed"}
                          />

                          <span
                            className={`px-2 py-0.5 text-[11px] font-bold rounded-md capitalize ${
                              isDone
                                ? "bg-emerald-100 text-emerald-700"
                                : "bg-amber-100 text-amber-700"
                            }`}
                          >
                            {todo.status}
                          </span>
                        </div>
                      </td>

                      {/* Description + Postponed badge */}
                      <td className="py-3.5 px-4 text-sm font-medium leading-relaxed">
                        <div className="space-y-1">
                          <span
                            className={`break-words ${
                              isDone ? "text-on-surface-variant/80 font-medium" : "text-on-surface"
                            }`}
                          >
                            {todo.todoDescription}
                          </span>

                          {todo.isPostponed && todo.postponedFromDate && (
                            <div className="flex items-center gap-1 text-[11px] font-semibold text-indigo-600 bg-indigo-50 px-2 py-0.5 rounded-md w-fit">
                              <Icon name="schedule" size={12} />
                              <span>
                                Postponed from {formatDateDisplay(todo.postponedFromDate)}
                              </span>
                            </div>
                          )}
                        </div>
                      </td>

                      {/* Created Date */}
                      <td className="py-3.5 px-4 text-xs font-medium text-on-surface-variant text-center whitespace-nowrap">
                        {formatTableRelativeDate(todo.date || todo.createdAt)}
                      </td>

                      {/* Actions */}
                      <td className="py-3.5 px-4 text-center">
                        <div className="flex justify-center gap-1">
                          {/* Postpone Action */}
                          {canEdit && !isDone && (
                            <button
                              type="button"
                              onClick={() => openPostponeModal(todo)}
                              className="px-2.5 py-1 text-xs font-bold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200/60 rounded-lg transition-all cursor-pointer flex items-center gap-1.5 shadow-xs"
                              title="Postpone Date"
                            >
                              <Icon name="event_repeat" size={15} />
                              <span>Postpone</span>
                            </button>
                          )}

                          {/* Edit Action */}
                          {canEdit && !isDone && (
                            <button
                              type="button"
                              onClick={() => openEditModal(todo)}
                              className="p-1.5 text-on-secondary-container hover:text-primary hover:bg-surface-container rounded-lg transition-colors cursor-pointer"
                              title="Edit"
                            >
                              <Icon name="edit" size={18} />
                            </button>
                          )}

                          {/* Delete Action */}
                          {canDelete && (
                            <button
                              type="button"
                              onClick={() => handleDelete(todo)}
                              className="p-1.5 text-on-secondary-container hover:text-error hover:bg-surface-container rounded-lg transition-colors cursor-pointer"
                              title="Delete"
                            >
                              <Icon name="delete" size={18} />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td colSpan="5" className="py-12 text-center text-sm text-on-surface-variant font-medium">
                    No Task To-Do items found{selectedDate ? ` for ${formatDateDisplay(selectedDate)}` : ""}. Click &quot;Add Task To-Do&quot; to start.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* ── Edit Modal (Matching ToDoList.jsx modal) ──────────────────────── */}
      {editingItem && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={closeEditModal} />
          <div className="bg-white rounded-xl shadow-xl w-full max-w-[460px] overflow-hidden relative z-10 animate-toast-in border border-outline-variant/30">
            {/* Header */}
            <div className="px-6 py-4 border-b border-outline-variant/20 flex justify-between items-center bg-gradient-to-r from-primary/5 to-transparent">
              <h3 className="text-title-md font-bold text-on-surface flex items-center gap-2">
                <Icon name="edit_note" size={20} className="text-primary" />
                Edit Task To-Do Item
              </h3>
              <button
                type="button"
                onClick={closeEditModal}
                disabled={isUpdating}
                className="text-on-surface-variant hover:text-on-surface p-1 rounded-lg hover:bg-surface-container transition-colors cursor-pointer disabled:opacity-40"
              >
                <Icon name="close" size={20} />
              </button>
            </div>

            {/* Form */}
            <form onSubmit={handleUpdate} className="p-6 space-y-4">
              <div className="space-y-1.5">
                <label className="font-semibold text-sm text-[#4b5563]" htmlFor="editTodoDesc">
                  Description <span className="text-primary">*</span>
                </label>
                <textarea
                  id="editTodoDesc"
                  rows="3"
                  value={editDescription}
                  onChange={(e) => setEditDescription(e.target.value)}
                  className="w-full px-3 py-2 bg-surface-container-low border border-outline-variant/30 rounded-lg text-on-surface font-medium focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent transition-all text-sm leading-relaxed"
                  placeholder="Enter to-do description..."
                  autoFocus
                  required
                />
              </div>
              <div className="pt-2 flex justify-end gap-3 border-t border-outline-variant/20">
                <button
                  type="button"
                  onClick={closeEditModal}
                  disabled={isUpdating}
                  className="px-5 py-2 border border-outline-variant/30 rounded-lg font-bold text-sm hover:bg-surface-container-low transition-colors cursor-pointer disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isUpdating}
                  className="px-6 py-2 bg-primary text-white rounded-lg font-bold text-sm hover:brightness-110 active:scale-[0.98] transition-all cursor-pointer shadow-md shadow-primary/10 flex items-center gap-1.5 disabled:opacity-60"
                >
                  {isUpdating ? (
                    <>
                      <Icon name="sync" size={16} className="animate-spin" />
                      Saving...
                    </>
                  ) : (
                    <>
                      <Icon name="save" size={18} />
                      Save
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── Postpone Modal (Matching ToDoList.jsx modal) ──────────────────── */}
      {postponingItem && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={closePostponeModal} />
          <div className="bg-white rounded-xl shadow-xl w-full max-w-[460px] overflow-hidden relative z-10 animate-toast-in border border-outline-variant/30">
            {/* Header */}
            <div className="px-6 py-4 border-b border-outline-variant/20 flex justify-between items-center bg-indigo-50/50">
              <h3 className="text-title-md font-bold text-on-surface flex items-center gap-2">
                <Icon name="event_repeat" size={20} className="text-indigo-600" />
                Postpone Task To-Do
              </h3>
              <button
                type="button"
                onClick={closePostponeModal}
                disabled={isPostponing}
                className="text-on-surface-variant hover:text-on-surface p-1 rounded-lg hover:bg-surface-container transition-colors cursor-pointer disabled:opacity-40"
              >
                <Icon name="close" size={20} />
              </button>
            </div>

            {/* Form */}
            <form onSubmit={handlePostponeSubmit} className="p-6 space-y-4">
              <div className="space-y-1 bg-surface-container-low p-3 rounded-lg border border-outline-variant/20">
                <span className="text-xs font-bold text-on-surface-variant uppercase">Current Task:</span>
                <p className="text-sm font-semibold text-on-surface leading-snug">
                  {postponingItem.todoDescription}
                </p>
                <p className="text-xs text-on-surface-variant pt-1">
                  Current Date: <span className="font-bold text-primary">{formatDateDisplay(postponingItem.date)}</span>
                </p>
              </div>

              <div className="space-y-1.5">
                <label className="font-semibold text-sm text-[#4b5563]" htmlFor="postponeDate">
                  Select New Target Date <span className="text-primary">*</span>
                </label>
                <input
                  id="postponeDate"
                  type="date"
                  value={targetPostponeDate}
                  onChange={(e) => setTargetPostponeDate(e.target.value)}
                  min={getTodayString()}
                  className="w-full px-3 py-2 bg-surface-container-low border border-outline-variant/30 rounded-lg text-on-surface font-semibold text-sm focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent transition-all cursor-pointer"
                  required
                />
              </div>

              <div className="pt-2 flex justify-end gap-3 border-t border-outline-variant/20">
                <button
                  type="button"
                  onClick={closePostponeModal}
                  disabled={isPostponing}
                  className="px-5 py-2 border border-outline-variant/30 rounded-lg font-bold text-sm hover:bg-surface-container-low transition-colors cursor-pointer disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isPostponing || !targetPostponeDate}
                  className="px-6 py-2 bg-indigo-600 text-white rounded-lg font-bold text-sm hover:bg-indigo-700 active:scale-[0.98] transition-all cursor-pointer shadow-md shadow-indigo-600/15 flex items-center gap-1.5 disabled:opacity-60"
                >
                  {isPostponing ? (
                    <>
                      <Icon name="sync" size={16} className="animate-spin" />
                      Postponing...
                    </>
                  ) : (
                    <>
                      <Icon name="schedule" size={18} />
                      Confirm Postpone
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── Add Task To-Do Modal ────────────────────────────────────────── */}
      {isAddModalOpen && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={closeAddModal} />
          <div className="bg-white rounded-xl shadow-xl w-full max-w-[500px] overflow-hidden relative z-10 animate-toast-in border border-outline-variant/30">
            {/* Header */}
            <div className="px-6 py-4 border-b border-outline-variant/20 flex justify-between items-center bg-gradient-to-r from-primary/5 to-transparent">
              <h3 className="text-title-md font-bold text-on-surface flex items-center gap-2">
                <Icon name="add_task" size={20} className="text-primary" />
                Add New Task To-Do
              </h3>
              <button
                type="button"
                onClick={closeAddModal}
                disabled={isModalSaving}
                className="text-on-surface-variant hover:text-on-surface p-1 rounded-lg hover:bg-surface-container transition-colors cursor-pointer disabled:opacity-40"
              >
                <Icon name="close" size={20} />
              </button>
            </div>

            {/* Form */}
            <form onSubmit={handleModalAddTodo} className="p-6 space-y-4">
              <div className="space-y-1.5">
                <label className="font-semibold text-sm text-[#4b5563]" htmlFor="modalDate">
                  Target Date <span className="text-primary">*</span>
                </label>
                <div className="flex items-center gap-2 bg-surface-container-low border border-outline-variant/30 rounded-lg px-3 py-2">
                  <Icon name="calendar_month" size={18} className="text-primary flex-shrink-0" />
                  <input
                    id="modalDate"
                    type="date"
                    value={modalDate}
                    onChange={(e) => setModalDate(e.target.value)}
                    className="w-full bg-transparent text-sm font-semibold text-on-surface focus:outline-none cursor-pointer"
                    required
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="font-semibold text-sm text-[#4b5563]" htmlFor="modalTodoDesc">
                  Task To-Do Description <span className="text-primary">*</span>
                </label>
                <textarea
                  id="modalTodoDesc"
                  rows="3"
                  value={modalDescription}
                  onChange={(e) => setModalDescription(e.target.value)}
                  placeholder="Enter task to-do description..."
                  className="w-full px-3 py-2.5 bg-surface-container-low border border-outline-variant/30 rounded-lg text-on-surface font-medium focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent transition-all text-sm leading-relaxed"
                  autoFocus
                  required
                />
              </div>

              <div className="pt-2 flex justify-end gap-3 border-t border-outline-variant/20">
                <button
                  type="button"
                  onClick={closeAddModal}
                  disabled={isModalSaving}
                  className="px-5 py-2 border border-outline-variant/30 rounded-lg font-bold text-sm hover:bg-surface-container-low transition-colors cursor-pointer disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isModalSaving || !modalDescription.trim()}
                  className="px-6 py-2 bg-primary text-white rounded-lg font-bold text-sm hover:brightness-110 active:scale-[0.98] transition-all cursor-pointer shadow-md shadow-primary/10 flex items-center gap-1.5 disabled:opacity-60"
                >
                  {isModalSaving ? (
                    <>
                      <Icon name="sync" size={16} className="animate-spin" />
                      Saving...
                    </>
                  ) : (
                    <>
                      <Icon name="save" size={18} />
                      Save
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

export default TaskTodo;
