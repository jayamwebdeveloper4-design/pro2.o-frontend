import React, { useState, useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import Icon from "./Icon";
import { useToast } from "../context/ToastContext";
import { getAdminTodos, toggleAdminTodoStatus } from "../api/adminTodoService";

// Helper utilities for date calculations
const getTodayString = () => {
  const d = new Date();
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
};

const getAdjacentDate = (dateStr, daysDelta) => {
  if (!dateStr) return getTodayString();
  const parts = dateStr.split("-");
  if (parts.length !== 3) return getTodayString();
  const [year, month, day] = parts;
  const d = new Date(year, month - 1, day);
  d.setDate(d.getDate() + daysDelta);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${dd}`;
};

const formatDateDisplay = (dateStr) => {
  if (!dateStr) return "";
  const cleanDate = dateStr.split("T")[0];
  const parts = cleanDate.split("-");
  if (parts.length !== 3) return dateStr;
  const [year, month, day] = parts;
  return `${day.padStart(2, "0")}-${month.padStart(2, "0")}-${year}`;
};

const PendingTasksPopover = ({ user }) => {
  const [isOpen, setIsOpen] = useState(false);
  const [todos, setTodos] = useState([]);
  const [isLoading, setIsLoading] = useState(false);
  const [completingId, setCompletingId] = useState(null);

  const popoverRef = useRef(null);
  const navigate = useNavigate();
  const toast = useToast();

  const todayStr = getTodayString();
  const yesterdayStr = getAdjacentDate(todayStr, -1);
  const tomorrowStr = getAdjacentDate(todayStr, 1);

  const hasAutoPoppedRef = useRef(false);

  // Fetch pending tasks
  const fetchTasks = async () => {
    try {
      setIsLoading(true);
      const res = await getAdminTodos(); // Fetch all tasks
      if (res && res.success) {
        const allTodos = res.todos || [];
        setTodos(allTodos);

        // Auto-show popup on login if there are pending tasks and not shown yet this session
        if (!hasAutoPoppedRef.current) {
          hasAutoPoppedRef.current = true;
          const alreadyShown = sessionStorage.getItem("todo_login_popup_shown");
          if (!alreadyShown) {
            const pendingCount = allTodos.filter((t) => t.status === "pending").length;
            if (pendingCount > 0) {
              setIsOpen(true);
              sessionStorage.setItem("todo_login_popup_shown", "true");
            }
          }
        }
      }
    } catch (err) {
      console.error("Failed to load pending tasks:", err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchTasks();

    const handleTodoUpdated = () => {
      fetchTasks();
    };

    window.addEventListener("todo-updated", handleTodoUpdated);
    const interval = setInterval(fetchTasks, 60000); // refresh every 1 minute

    return () => {
      window.removeEventListener("todo-updated", handleTodoUpdated);
      clearInterval(interval);
    };
  }, []);

  // Fetch whenever opened to ensure freshness
  useEffect(() => {
    if (isOpen) {
      fetchTasks();
    }
  }, [isOpen]);

  // Click outside to close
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

  // Category wise pending lists
  const pendingTodos = todos.filter((t) => t.status === "pending");

  const todayTasks = pendingTodos.filter((t) => t.date === todayStr);
  const yesterdayTasks = pendingTodos.filter(
    (t) => t.date === yesterdayStr || (t.date && t.date < todayStr)
  );
  const tomorrowTasks = pendingTodos.filter((t) => t.date === tomorrowStr);

  const totalPendingCount = todayTasks.length + yesterdayTasks.length + tomorrowTasks.length;

  // Complete a task directly from popover
  const handleToggleComplete = async (task, e) => {
    e.stopPropagation();
    setCompletingId(task._id);

    // Optimistically update
    setTodos((prev) =>
      prev.map((t) => (t._id === task._id ? { ...t, status: "completed" } : t))
    );

    try {
      const res = await toggleAdminTodoStatus(task._id, "completed");
      if (res.success) {
        toast.success("Task marked as Completed");
        window.dispatchEvent(new Event("todo-updated"));
      } else {
        fetchTasks();
        toast.error(res.message || "Failed to complete task");
      }
    } catch (err) {
      fetchTasks();
      toast.error(err.response?.data?.message || "Failed to update task");
    } finally {
      setCompletingId(null);
    }
  };

  // Navigate to task's specific date
  const handleNavigateToDate = (targetDate, e) => {
    if (e) e.stopPropagation();
    setIsOpen(false);
    navigate(`/admin/task-todo?date=${targetDate || todayStr}`, {
      state: { selectedDate: targetDate || todayStr },
    });
  };

  return (
    <div ref={popoverRef} className="relative">
      {/* Trigger Button in Top Navbar */}
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        className={`relative p-2 rounded-full transition-all cursor-pointer flex items-center justify-center ${
          isOpen
            ? "text-primary bg-primary/10"
            : "text-on-surface-variant hover:text-primary hover:bg-surface-container"
        }`}
        title={`Task To-Do (${totalPendingCount} pending)`}
      >
        <Icon name="checklist" size={22} />
        {totalPendingCount > 0 && (
          <span className="absolute top-1 right-1 min-w-4 h-4 px-1 bg-primary text-white text-[10px] font-bold rounded-full flex items-center justify-center border-2 border-white shadow-xs animate-pulse">
            {totalPendingCount > 9 ? "9+" : totalPendingCount}
          </span>
        )}
      </button>

      {/* Popover Dropdown Panel */}
      {isOpen && (
        <div className="absolute right-0 top-12 w-[340px] sm:w-[390px] bg-white border border-outline-variant/30 rounded-2xl shadow-2xl z-50 overflow-hidden animate-toast-in">
          {/* Header */}
          <div className="px-5 py-3.5 border-b border-outline-variant/20 flex items-center justify-between bg-gradient-to-r from-primary/10 via-primary/5 to-transparent">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-primary text-white flex items-center justify-center shadow-sm">
                <Icon name="checklist" size={18} />
              </div>
              <div>
                <h3 className="text-sm font-bold text-on-surface leading-tight flex items-center gap-1.5">
                  Task To-Do
                  {totalPendingCount > 0 && (
                    <span className="bg-primary/15 text-primary text-[10px] font-bold px-1.5 py-0.2 rounded-full">
                      {totalPendingCount} Pending
                    </span>
                  )}
                </h3>
                <p className="text-[11px] text-on-surface-variant">Pending tasks by category</p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => handleNavigateToDate(todayStr)}
              className="text-xs font-bold text-primary hover:underline flex items-center gap-1 cursor-pointer"
            >
              <span>View All</span>
              <Icon name="chevron_right" size={16} />
            </button>
          </div>

          {/* Body Content */}
          <div className="max-h-[420px] overflow-y-auto custom-scrollbar p-3 space-y-4">
            {isLoading && todos.length === 0 ? (
              <div className="py-8 text-center text-xs text-on-surface-variant font-medium flex flex-col items-center gap-2">
                <Icon name="sync" size={20} className="animate-spin text-primary" />
                <span>Loading pending tasks...</span>
              </div>
            ) : totalPendingCount === 0 ? (
              <div className="py-8 text-center space-y-1">
                <div className="w-10 h-10 rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center mx-auto mb-2">
                  <Icon name="task_alt" size={22} />
                </div>
                <p className="text-sm font-bold text-on-surface">All caught up!</p>
                <p className="text-xs text-on-surface-variant">
                  No pending tasks for today, yesterday, or tomorrow.
                </p>
              </div>
            ) : (
              <>
                {/* ── 1. Today Section ─────────────────────────────── */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between px-2 py-1 bg-emerald-50/80 rounded-lg border border-emerald-200/50">
                    <div className="flex items-center gap-1.5">
                      <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                      <span className="text-xs font-bold text-emerald-800">Today</span>
                      <span className="text-[10px] font-semibold text-emerald-700/80">
                        ({formatDateDisplay(todayStr)})
                      </span>
                    </div>
                    <span className="text-[11px] font-bold px-1.5 py-0.5 rounded bg-white text-emerald-700 shadow-2xs">
                      {todayTasks.length}
                    </span>
                  </div>

                  {todayTasks.length === 0 ? (
                    <p className="text-[11px] text-on-surface-variant/70 italic px-2 py-1">
                      No pending tasks for today 🎉
                    </p>
                  ) : (
                    <div className="space-y-1">
                      {todayTasks.map((task) => (
                        <div
                          key={task._id}
                          className="group flex items-start gap-2.5 p-2.5 rounded-xl hover:bg-surface-container-low border border-outline-variant/15 hover:border-outline-variant/40 transition-all cursor-pointer bg-white"
                          onClick={(e) => handleNavigateToDate(task.date, e)}
                        >
                          {/* Complete Checkbox */}
                          <button
                            type="button"
                            onClick={(e) => handleToggleComplete(task, e)}
                            disabled={completingId === task._id}
                            className="mt-0.5 w-4 h-4 rounded border-2 border-outline-variant/80 hover:border-primary flex items-center justify-center transition-all bg-white hover:bg-primary/5 flex-shrink-0 cursor-pointer group-hover:border-primary"
                            title="Click to complete this task"
                          >
                            {completingId === task._id ? (
                              <Icon name="sync" size={12} className="animate-spin text-primary" />
                            ) : null}
                          </button>

                          {/* Task Description */}
                          <div className="flex-1 min-w-0">
                            <p className="text-xs font-semibold text-on-surface leading-snug break-words">
                              {task.todoDescription}
                            </p>
                          </div>

                          {/* Navigate Arrow */}
                          <button
                            type="button"
                            onClick={(e) => handleNavigateToDate(task.date, e)}
                            className="text-on-surface-variant/60 group-hover:text-primary p-1 rounded hover:bg-surface-container transition-colors flex-shrink-0"
                            title="Navigate to this task"
                          >
                            <Icon name="arrow_forward" size={15} />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* ── 2. Yesterday Section ─────────────────────────── */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between px-2 py-1 bg-amber-50/80 rounded-lg border border-amber-200/50">
                    <div className="flex items-center gap-1.5">
                      <span className="w-2 h-2 rounded-full bg-amber-500" />
                      <span className="text-xs font-bold text-amber-800">Yesterday</span>
                      <span className="text-[10px] font-semibold text-amber-700/80">
                        ({formatDateDisplay(yesterdayStr)})
                      </span>
                    </div>
                    <span className="text-[11px] font-bold px-1.5 py-0.5 rounded bg-white text-amber-700 shadow-2xs">
                      {yesterdayTasks.length}
                    </span>
                  </div>

                  {yesterdayTasks.length === 0 ? (
                    <p className="text-[11px] text-on-surface-variant/70 italic px-2 py-1">
                      No pending tasks from yesterday ✨
                    </p>
                  ) : (
                    <div className="space-y-1">
                      {yesterdayTasks.map((task) => (
                        <div
                          key={task._id}
                          className="group flex items-start gap-2.5 p-2.5 rounded-xl hover:bg-surface-container-low border border-outline-variant/15 hover:border-outline-variant/40 transition-all cursor-pointer bg-white"
                          onClick={(e) => handleNavigateToDate(task.date, e)}
                        >
                          {/* Complete Checkbox */}
                          <button
                            type="button"
                            onClick={(e) => handleToggleComplete(task, e)}
                            disabled={completingId === task._id}
                            className="mt-0.5 w-4 h-4 rounded border-2 border-outline-variant/80 hover:border-amber-600 flex items-center justify-center transition-all bg-white hover:bg-amber-50 flex-shrink-0 cursor-pointer group-hover:border-amber-600"
                            title="Click to complete this task"
                          >
                            {completingId === task._id ? (
                              <Icon name="sync" size={12} className="animate-spin text-amber-600" />
                            ) : null}
                          </button>

                          {/* Task Description */}
                          <div className="flex-1 min-w-0">
                            <p className="text-xs font-semibold text-on-surface leading-snug break-words">
                              {task.todoDescription}
                            </p>
                            {task.date && task.date < yesterdayStr && (
                              <span className="text-[10px] text-amber-700 font-bold">
                                Overdue ({formatDateDisplay(task.date)})
                              </span>
                            )}
                          </div>

                          {/* Navigate Arrow */}
                          <button
                            type="button"
                            onClick={(e) => handleNavigateToDate(task.date, e)}
                            className="text-on-surface-variant/60 group-hover:text-amber-600 p-1 rounded hover:bg-surface-container transition-colors flex-shrink-0"
                            title="Navigate to this task"
                          >
                            <Icon name="arrow_forward" size={15} />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* ── 3. Tomorrow Section ──────────────────────────── */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between px-2 py-1 bg-blue-50/80 rounded-lg border border-blue-200/50">
                    <div className="flex items-center gap-1.5">
                      <span className="w-2 h-2 rounded-full bg-blue-500" />
                      <span className="text-xs font-bold text-blue-800">Tomorrow</span>
                      <span className="text-[10px] font-semibold text-blue-700/80">
                        ({formatDateDisplay(tomorrowStr)})
                      </span>
                    </div>
                    <span className="text-[11px] font-bold px-1.5 py-0.5 rounded bg-white text-blue-700 shadow-2xs">
                      {tomorrowTasks.length}
                    </span>
                  </div>

                  {tomorrowTasks.length === 0 ? (
                    <p className="text-[11px] text-on-surface-variant/70 italic px-2 py-1">
                      No pending tasks scheduled for tomorrow
                    </p>
                  ) : (
                    <div className="space-y-1">
                      {tomorrowTasks.map((task) => (
                        <div
                          key={task._id}
                          className="group flex items-start gap-2.5 p-2.5 rounded-xl hover:bg-surface-container-low border border-outline-variant/15 hover:border-outline-variant/40 transition-all cursor-pointer bg-white"
                          onClick={(e) => handleNavigateToDate(task.date, e)}
                        >
                          {/* Complete Checkbox */}
                          <button
                            type="button"
                            onClick={(e) => handleToggleComplete(task, e)}
                            disabled={completingId === task._id}
                            className="mt-0.5 w-4 h-4 rounded border-2 border-outline-variant/80 hover:border-blue-600 flex items-center justify-center transition-all bg-white hover:bg-blue-50 flex-shrink-0 cursor-pointer group-hover:border-blue-600"
                            title="Click to complete this task"
                          >
                            {completingId === task._id ? (
                              <Icon name="sync" size={12} className="animate-spin text-blue-600" />
                            ) : null}
                          </button>

                          {/* Task Description */}
                          <div className="flex-1 min-w-0">
                            <p className="text-xs font-semibold text-on-surface leading-snug break-words">
                              {task.todoDescription}
                            </p>
                          </div>

                          {/* Navigate Arrow */}
                          <button
                            type="button"
                            onClick={(e) => handleNavigateToDate(task.date, e)}
                            className="text-on-surface-variant/60 group-hover:text-blue-600 p-1 rounded hover:bg-surface-container transition-colors flex-shrink-0"
                            title="Navigate to this task"
                          >
                            <Icon name="arrow_forward" size={15} />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </>
            )}
          </div>

          {/* Footer */}
          <div className="p-2.5 bg-surface-container-low/50 border-t border-outline-variant/20 flex items-center justify-between">
            <button
              type="button"
              onClick={() => handleNavigateToDate(todayStr)}
              className="w-full py-2 bg-primary text-white rounded-xl font-bold text-xs hover:brightness-110 active:scale-[0.98] transition-all cursor-pointer flex items-center justify-center gap-1.5 shadow-sm shadow-primary/20"
            >
              <Icon name="calendar_today" size={15} />
              <span>Go to Task To-Do Board</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export default PendingTasksPopover;
