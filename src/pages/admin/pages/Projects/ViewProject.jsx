import Icon from '../../../../components/Icon';
import React, { useState, useEffect, useMemo, useRef } from "react";
import { useParams, useNavigate, useSearchParams, useLocation } from "react-router-dom";
import EmployeeName from '../../../../components/EmployeeName';
import { useToast } from "../../../../context/ToastContext";
import { formatDisplayDate, formatDateOnly } from "../../../../utils/dateFormatter";
import { getProjectById, calculateSubmoduleTimeFromTasks, calculateEndDateFromStartAndHours } from "../../../../api/projectService";
import { getHolidays } from "../../../../api/holidayService";
import DateRangePicker from "../../../../components/DateRangePicker";
import { formatMinutesToDisplay, formatDisplayTime } from "../../../../utils/TimeValidation";

const calcHours = (start, end) => {
  if (!start || !end) return 0;
  const s = new Date(start);
  const e = new Date(end);
  if (isNaN(s.getTime()) || isNaN(e.getTime()) || e < s) return 0;
  const days = Math.ceil((e.getTime() - s.getTime()) / (1000 * 60 * 60 * 24)) + 1;
  return days * 8;
};

const getLogMinutes = (start, end) => {
  if (!start || !end) return 0;
  const startDate = new Date(start);
  const endDate = new Date(end);
  const diffMs = endDate - startDate;
  if (isNaN(diffMs) || diffMs <= 0) return 0;
  startDate.setSeconds(0, 0);
  endDate.setSeconds(0, 0);
  const minuteDiff = Math.round((endDate - startDate) / 60000);
  return Math.max(1, minuteDiff);
};

const formatMinutesToHHMM = (totalMins) => {
  if (!totalMins || totalMins <= 0) return "00:00 hrs";
  const hours = Math.floor(totalMins / 60);
  const mins = Math.round(totalMins % 60);
  const hh = String(hours).padStart(2, "0");
  const mm = String(mins).padStart(2, "0");
  return `${hh}:${mm} hrs`;
};

// Submodule status priority order:
// 1. In Progress
// 2. Pending
// 3. Not Started
// 4. Completed
// Note: Submodules do not have an On Hold status (only projects have On Hold)
const getSubmoduleStatusPriority = (status) => {
  const s = (status || "").toLowerCase().trim().replace(/[-_]/g, " ");
  if (s === "in progress" || s === "inprogress") return 1;
  if (s === "pending") return 2;
  if (s === "not started" || s === "notstarted") return 3;
  if (s === "completed") return 4;
  return 5;
};

const sortSubmodulesByStatusAndDate = (a, b) => {
  const pA = getSubmoduleStatusPriority(a.status);
  const pB = getSubmoduleStatusPriority(b.status);
  if (pA !== pB) return pA - pB;
  const timeA = new Date(a.createdAt || a.creationDate || a.startDate || 0).getTime();
  const timeB = new Date(b.createdAt || b.creationDate || b.startDate || 0).getTime();
  return timeB - timeA;
};

const ViewProject = () => {
  const { projectId } = useParams();
  const [searchParams] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();
  const toast = useToast();

  const [project, setProject] = useState(null);
  const [submodules, setSubmodules] = useState([]);
  const [tasks, setTasks] = useState([]);
  const [activeTab, setActiveTab] = useState(() => {
    const tab = searchParams.get("tab") || location.state?.tab;
    const emp = searchParams.get("employee") || location.state?.employee;
    if (emp && !tab) return "submodules";
    return tab === "team" ? "modules" : (tab || "modules");
  });

  const [selectedDeveloper, setSelectedDeveloper] = useState("all");
  const [logStartDate, setLogStartDate] = useState("");
  const [logEndDate, setLogEndDate] = useState("");
  const [holidays, setHolidays] = useState([]);

  // Employee filter & search state for Submodules tab
  const [selectedSubmoduleEmployee, setSelectedSubmoduleEmployee] = useState(() => {
    return searchParams.get("employee") || location.state?.employee || "all";
  });
  const [submoduleSearch, setSubmoduleSearch] = useState("");

  // Modal state for viewing tasks of a submodule
  const [selectedTasksSubmodule, setSelectedTasksSubmodule] = useState(null);
  const [taskModalSearch, setTaskModalSearch] = useState("");
  const [taskModalStatusFilter, setTaskModalStatusFilter] = useState("all");

  const handleTabChange = (newTab) => {
    setActiveTab(newTab);
    const newParams = new URLSearchParams(searchParams);
    newParams.set("tab", newTab);
    navigate(`?${newParams.toString()}`, { replace: true });
  };

  // Extract all distinct employees assigned to or who worked on this project
  const projectEmployees = useMemo(() => {
    const names = new Set();
    // 1. From project-level assigned employees
    (project?.employees || project?.assignEmployee || []).forEach((emp) => {
      const n = (typeof emp === "object" ? emp?.name : emp) || "";
      if (n.trim()) names.add(n.trim());
    });
    // 2. From submodules developer / assignedEmployee / timeLogs
    (submodules || []).forEach((sub) => {
      const devStr = sub.developer || sub.assignedEmployee || "";
      devStr
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean)
        .forEach((d) => names.add(d));
      (sub.timeLogs || sub.logs || []).forEach((l) => {
        const ln = (l.employeeName || l.developer || "").trim();
        if (ln) names.add(ln);
      });
    });
    // 3. From all project time logs
    (project?.allLogs || []).forEach((log) => {
      const ln = (log.developer || log.employeeName || "").trim();
      if (ln) names.add(ln);
    });
    return Array.from(names).sort((a, b) => a.localeCompare(b));
  }, [project, submodules]);

  const lastAppliedEmpRef = useRef(searchParams.get("employee") || location.state?.employee || "");
  const lastAppliedTabRef = useRef(searchParams.get("tab") || location.state?.tab || "");

  useEffect(() => {
    const tabParam = searchParams.get("tab") || location.state?.tab;
    const empParam = searchParams.get("employee") || location.state?.employee;

    if (empParam) {
      if (projectEmployees.length > 0) {
        const matched = projectEmployees.find(
          (name) => name.toLowerCase().trim() === empParam.toLowerCase().trim()
        );
        setSelectedSubmoduleEmployee(matched || empParam);
        lastAppliedEmpRef.current = empParam;
      } else if (empParam !== lastAppliedEmpRef.current) {
        setSelectedSubmoduleEmployee(empParam);
        lastAppliedEmpRef.current = empParam;
      }
      if (!tabParam) {
        setActiveTab("submodules");
      }
    }
    if (tabParam && tabParam !== lastAppliedTabRef.current) {
      lastAppliedTabRef.current = tabParam;
      setActiveTab(tabParam === "team" ? "modules" : tabParam);
    }
  }, [searchParams, location.state, projectEmployees]);

  // Filter submodules strictly by selected employee and optional search query
  const filteredSubmodules = useMemo(() => {
    return (submodules || []).filter((sub) => {
      // 1. Employee filter
      if (selectedSubmoduleEmployee !== "all") {
        const empLower = selectedSubmoduleEmployee.toLowerCase().trim();

        // Check assigned developer
        const devs = (sub.developer || sub.assignedEmployee || "")
          .toLowerCase()
          .split(",")
          .map((s) => s.trim());
        const isAssigned = devs.some((d) => d === empLower || d.includes(empLower));

        // Check if employee worked on this submodule via time logs
        const hasLoggedTime = (sub.timeLogs || sub.logs || []).some((l) => {
          const lName = (l.employeeName || l.developer || "").toLowerCase().trim();
          return lName === empLower || lName.includes(empLower);
        });

        // Check tasks assigned to employee
        const hasTaskMatch = (sub.tasks || []).some((t) => {
          const tDev = (t.developer || t.assignedEmployee || "").toLowerCase().trim();
          return tDev === empLower || tDev.includes(empLower);
        });

        if (!isAssigned && !hasLoggedTime && !hasTaskMatch) {
          return false;
        }
      }

      // 2. Search query filter
      if (submoduleSearch.trim()) {
        const q = submoduleSearch.toLowerCase().trim();
        const subName = (sub.name || sub.subModule || "").toLowerCase();
        const modName = (sub.moduleName || "").toLowerCase();
        const devName = (sub.developer || sub.assignedEmployee || "").toLowerCase();
        if (!subName.includes(q) && !modName.includes(q) && !devName.includes(q)) {
          return false;
        }
      }

      return true;
    });

    return list.sort(sortSubmodulesByStatusAndDate);
  }, [submodules, selectedSubmoduleEmployee, submoduleSearch]);

  // Total Estimated & Actual Time for selected employee (or filtered submodules)
  const employeeTimeSummary = useMemo(() => {
    const empLower = selectedSubmoduleEmployee !== "all"
      ? selectedSubmoduleEmployee.toLowerCase().trim()
      : null;

    // 1. Estimated Minutes
    let estMins = 0;
    (filteredSubmodules || []).forEach((sub) => {
      if (sub.totalHours) {
        const str = String(sub.totalHours).toLowerCase().trim();
        const val = parseFloat(str.replace(/[^0-9.]/g, ""));
        if (!isNaN(val)) {
          estMins += str.includes("min") ? Math.round(val) : Math.round(val * 60);
          return;
        }
      }
      const s = sub.estimatedStartDate || sub.startDate;
      const e = sub.estimatedEndDate || sub.endDate;
      if (s && e) {
        estMins += Math.round(calcHours(s, e) * 60);
        return;
      }
      if (sub.tasks && sub.tasks.length > 0) {
        let taskMins = 0;
        sub.tasks.forEach((t) => {
          const raw = t.taskTime || t.totalHours || t.estimatedHours;
          if (raw) {
            const tStr = String(raw).toLowerCase().trim();
            const v = parseFloat(tStr.replace(/[^0-9.]/g, ""));
            if (!isNaN(v)) {
              taskMins += (t.timeType === "Minutes" || tStr.includes("min")) ? v : v * 60;
            }
          }
        });
        estMins += Math.round(taskMins);
      }
    });

    // 2. Actual Minutes
    let actMins = 0;
    const subIds = new Set((filteredSubmodules || []).map((s) => String(s.id || s._id)));

    const allProjectLogs = project?.allLogs || [];
    if (allProjectLogs.length > 0) {
      allProjectLogs.forEach((log) => {
        const isMatchingSub = !log.submoduleId || subIds.has(String(log.submoduleId));
        if (!isMatchingSub) return;

        if (empLower) {
          const lName = (log.employeeName || log.developer || "").toLowerCase().trim();
          if (lName === empLower || lName.includes(empLower)) {
            if (log.startTime && log.endTime) {
              actMins += getLogMinutes(log.startTime, log.endTime);
            }
          }
        } else {
          if (log.startTime && log.endTime) {
            actMins += getLogMinutes(log.startTime, log.endTime);
          }
        }
      });
    } else {
      (filteredSubmodules || []).forEach((sub) => {
        (sub.timeLogs || sub.logs || []).forEach((log) => {
          if (empLower) {
            const lName = (log.employeeName || log.developer || "").toLowerCase().trim();
            if (lName === empLower || lName.includes(empLower)) {
              if (log.startTime && log.endTime) {
                actMins += getLogMinutes(log.startTime, log.endTime);
              }
            }
          } else {
            if (log.startTime && log.endTime) {
              actMins += getLogMinutes(log.startTime, log.endTime);
            }
          }
        });
      });
    }

    // Fallback if 0 and employee has TotalTiming
    if (actMins === 0 && empLower) {
      const empObj = (project?.employees || project?.assignEmployee || []).find((e) => {
        const n = (typeof e === "object" ? e.name : e) || "";
        return n.toLowerCase().trim() === empLower;
      });
      if (empObj && empObj.TotalTiming) {
        actMins = Math.floor(empObj.TotalTiming / 60);
      }
    }

    const remainingMins = Math.max(0, estMins - actMins);
    const isExceeded = actMins > estMins;
    const exceededMins = isExceeded ? actMins - estMins : 0;

    return {
      estimatedMinutes: estMins,
      actualMinutes: actMins,
      remainingMinutes: remainingMins,
      estimatedFormatted: formatMinutesToHHMM(estMins),
      actualFormatted: formatMinutesToHHMM(actMins),
      remainingFormatted: formatMinutesToHHMM(remainingMins),
      isExceeded,
      exceededMinutes: exceededMins,
      exceededFormatted: formatMinutesToHHMM(exceededMins),
    };
  }, [project, filteredSubmodules, selectedSubmoduleEmployee]);

  // Extract and enrich tasks of selected submodule with ongoing & actual time details
  const [isLoadingTaskModal, setIsLoadingTaskModal] = useState(false);

  // Fetch fresh submodule and task times when opening View Task modal
  const handleOpenTaskModal = async (sub) => {
    if (!sub) return;
    setSelectedTasksSubmodule(sub);
    setTaskModalSearch("");
    setTaskModalStatusFilter("all");

    try {
      setIsLoadingTaskModal(true);
      const res = await getProjectById(projectId);
      if (res && res.success && res.project) {
        setProject(res.project);
        const subIdToFind = String(sub._id || sub.id);
        let updatedSub = null;
        (res.project.modules || []).forEach((m) => {
          (m.submodules || m.subModules || []).forEach((sm) => {
            if (String(sm._id || sm.id) === subIdToFind) {
              updatedSub = {
                ...sm,
                moduleId: m.id || m._id,
                moduleName: m.name || m.moduleName
              };
            }
          });
        });
        if (updatedSub) {
          setSelectedTasksSubmodule(updatedSub);
        }
      }
    } catch (err) {
      console.warn("Could not refresh task modal data:", err);
    } finally {
      setIsLoadingTaskModal(false);
    }
  };

  // Extract and enrich tasks of selected submodule with ongoing & actual time details
  const modalSubmoduleTasks = useMemo(() => {
    if (!selectedTasksSubmodule) return [];
    const rawTasks = selectedTasksSubmodule.tasks || [];
    const subId = String(selectedTasksSubmodule.id || selectedTasksSubmodule._id || "");

    const allProjectLogs = project?.allLogs || [];
    const subLogs = selectedTasksSubmodule.timeLogs || selectedTasksSubmodule.logs || [];

    // All logs associated with this submodule (merging and deduplicating subLogs and allProjectLogs)
    const rawCandidateLogs = [
      ...(Array.isArray(subLogs) ? subLogs : []),
      ...allProjectLogs.filter((l) => {
        const lSubId = String(l.submoduleId || l.subModuleId || "");
        return lSubId && lSubId === subId;
      })
    ];

    const seenLogKeys = new Set();
    const candidateLogs = rawCandidateLogs.filter((l) => {
      const key = String(l.id || l._id || `${l.startTime}_${l.endTime}_${l.taskDetails}`);
      if (seenLogKeys.has(key)) return false;
      seenLogKeys.add(key);
      return true;
    });

    const getLogsForTask = (t) => {
      const tId = String(t.id || t._id || t.taskId || "").trim();
      const tName = (t.name || t.taskName || "").trim().toLowerCase();
      const tDesc = (t.description || "").trim().toLowerCase();

      // First check within candidate submodule logs
      let matchedLogs = candidateLogs.filter((l) => {
        const lTaskId = String(l.taskId || "").trim();
        if (lTaskId && tId && (lTaskId === tId || String(t._id) === lTaskId || String(t.taskId) === lTaskId)) {
          return true;
        }
        const lDesc = (l.taskDetails || l.taskName || l.description || "").trim().toLowerCase();
        if (tName && lDesc && (lDesc === tName || lDesc.includes(tName) || tName.includes(lDesc))) {
          return true;
        }
        if (tDesc && lDesc && (lDesc === tDesc || lDesc.includes(tDesc) || tDesc.includes(lDesc))) {
          return true;
        }
        return false;
      });

      // If no matched logs in submodule, check if any log in allProjectLogs explicitly matches this task's ID
      if (matchedLogs.length === 0 && tId && allProjectLogs.length > 0) {
        matchedLogs = allProjectLogs.filter((l) => {
          const lTaskId = String(l.taskId || "").trim();
          return lTaskId && (lTaskId === tId || String(t._id) === lTaskId || String(t.taskId) === lTaskId);
        });
      }

      return matchedLogs;
    };

    const taskList = rawTasks.map((t) => {
      const tLogs = getLogsForTask(t);
      let actMins = 0;
      let hasActiveTimer = false;
      let latestActiveLog = null;

      tLogs.forEach((l) => {
        if (l.startTime && !l.endTime) {
          hasActiveTimer = true;
          latestActiveLog = l;
        }
        if (l.totalMinutes !== undefined && l.totalMinutes !== null && !isNaN(Number(l.totalMinutes))) {
          actMins += Number(l.totalMinutes) || 0;
        } else if (l.startTime && l.endTime) {
          actMins += getLogMinutes(l.startTime, l.endTime);
        }
      });

      // If logs matching yielded 0, but backend pre-calculated actualMinutes / actualFormatted on the task
      if (actMins === 0) {
        if (t.actualMinutes && !isNaN(Number(t.actualMinutes))) {
          actMins = Number(t.actualMinutes) || 0;
        } else if (t.actualFormatted && typeof t.actualFormatted === "string") {
          const parts = t.actualFormatted.replace(/[^0-9:]/g, "").split(":");
          if (parts.length === 2) {
            actMins = parseInt(parts[0], 10) * 60 + parseInt(parts[1], 10);
          }
        }
      }

      const st = (t.status || "Not Started").trim();
      const isInProgress = st.toLowerCase() === "in progress" || st.toLowerCase() === "inprogress" || hasActiveTimer;

      let estMins = 0;
      const rawTime = t.taskTime || t.totalHours || t.estimatedHours;
      if (rawTime) {
        const timeStr = String(rawTime).toLowerCase().trim();
        const numVal = parseFloat(timeStr.replace(/[^0-9.]/g, ""));
        if (!isNaN(numVal)) {
          estMins =
            t.timeType === "Minutes" || timeStr.includes("min")
              ? Math.round(numVal)
              : Math.round(numVal * 60);
        }
      }

      return {
        ...t,
        status: st,
        isInProgress,
        hasActiveTimer,
        latestActiveLog,
        taskLogs: tLogs,
        actualMinutes: actMins,
        actualFormatted: formatMinutesToHHMM(actMins),
        estimatedMinutes: estMins,
        estimatedFormatted:
          estMins > 0 ? formatMinutesToDisplay(estMins) : "—",
      };
    });

    return taskList.sort((a, b) => {
      const getTaskPriority = (task) => {
        if (task.isInProgress) return 1;
        const s = (task.status || "").toLowerCase().trim();
        if (s === "in progress" || s === "inprogress") return 1;
        if (s === "pending") return 2;
        if (s === "not started" || s === "notstarted") return 3;
        if (s === "completed") return 4;
        return 5;
      };
      const pA = getTaskPriority(a);
      const pB = getTaskPriority(b);
      if (pA !== pB) return pA - pB;
      const timeA = new Date(a.createdAt || a.creationDate || 0).getTime();
      const timeB = new Date(b.createdAt || b.creationDate || 0).getTime();
      return timeB - timeA;
    });
  }, [selectedTasksSubmodule, project]);

  const filteredModalTasks = useMemo(() => {
    return modalSubmoduleTasks.filter((t) => {
      if (taskModalStatusFilter === "In Progress" || taskModalStatusFilter === "inprogress") {
        if (!t.isInProgress) return false;
      } else if (taskModalStatusFilter !== "all") {
        if (t.status.toLowerCase() !== taskModalStatusFilter.toLowerCase()) return false;
      }

      if (taskModalSearch.trim()) {
        const q = taskModalSearch.toLowerCase().trim();
        const name = (t.name || t.taskName || "").toLowerCase();
        const dev = (t.developer || t.assignedEmployee || "").toLowerCase();
        const desc = (t.description || "").toLowerCase();
        if (!name.includes(q) && !dev.includes(q) && !desc.includes(q)) return false;
      }
      return true;
    });
  }, [modalSubmoduleTasks, taskModalStatusFilter, taskModalSearch]);

  const modalTaskStats = useMemo(() => {
    const total = modalSubmoduleTasks.length;
    const inProgress = modalSubmoduleTasks.filter((t) => t.isInProgress).length;
    const pending = modalSubmoduleTasks.filter((t) => t.status === "Pending").length;
    const notStarted = modalSubmoduleTasks.filter((t) => t.status === "Not Started").length;
    const completed = modalSubmoduleTasks.filter((t) => t.status === "Completed").length;
    return { total, inProgress, pending, notStarted, completed };
  }, [modalSubmoduleTasks]);

  useEffect(() => {
    const fetchHolidayData = async () => {
      try {
        const res = await getHolidays();
        if (res && res.success && res.holidays) {
          const holidayStrings = res.holidays.map(h => {
            if (!h.holidayDate) return null;
            const d = new Date(h.holidayDate);
            if (isNaN(d.getTime())) return null;
            const yyyy = d.getUTCFullYear();
            const mm = String(d.getUTCMonth() + 1).padStart(2, '0');
            const dd = String(d.getUTCDate()).padStart(2, '0');
            return `${yyyy}-${mm}-${dd}`;
          }).filter(Boolean);
          setHolidays(holidayStrings);
        }
      } catch (err) {
        console.error("Error fetching holidays:", err);
      }
    };
    fetchHolidayData();
  }, []);

  useEffect(() => {
    const fetchProjectDetails = async () => {
      try {
        const res = await getProjectById(projectId);
        if (res && res.success && res.project) {
          const mappedProject = res.project;

          // Extract submodules, tasks, and logs
          const projectModules = mappedProject.modules || [];
          const projectSubmodules = [];
          const projectTasks = [];
          const projectLogs = [];

          projectModules.forEach((m) => {
            (m.submodules || m.subModules || []).forEach((sm) => {
              // Add submodule details
              projectSubmodules.push({
                ...sm,
                moduleId: m.id || m._id,
                moduleName: m.name || m.moduleName
              });

              // Add tasks
              (sm.tasks || []).forEach((t) => {
                projectTasks.push({
                  ...t,
                  submoduleId: sm.id || sm._id,
                  submoduleName: sm.name || sm.subModule,
                  projectId: mappedProject.id || mappedProject._id
                });
              });

              // Add logs
              (sm.timeLogs || sm.logs || []).forEach((tl) => {
                projectLogs.push({
                  ...tl,
                  submoduleId: sm.id || sm._id,
                  submoduleName: sm.name || sm.subModule,
                  projectId: mappedProject.id || mappedProject._id
                });
              });
            });
          });

          projectSubmodules.sort(sortSubmodulesByStatusAndDate);
          projectTasks.sort((a, b) => {
            const timeA = new Date(a.createdAt || a.creationDate || a.startDate || 0).getTime();
            const timeB = new Date(b.createdAt || b.creationDate || b.startDate || 0).getTime();
            return timeB - timeA;
          });

          mappedProject.allLogs = projectLogs;
          setProject(mappedProject);
          setSubmodules(projectSubmodules);
          setTasks(projectTasks);
        } else {
          toast.error("Project not found");
          navigate("/admin/projects");
        }
      } catch (err) {
        console.error("Error loading project details:", err);
        toast.error("Failed to load project details");
      }
    };
    fetchProjectDetails();
  }, [projectId, navigate, toast]);

  if (!project) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <div className="text-center space-y-2">
          <Icon name="sync" size={48} className="text-primary animate-spin" />
          <p className="text-on-surface-variant font-medium">Loading project details...</p>
        </div>
      </div>
    );
  }

  // Formatting helpers
  const formatCurrency = (val) => {
    if (val === "Not Applicable" || (typeof val === "string" && val.toLowerCase() === "not applicable")) {
      return "Not Applicable";
    }
    if (val === null || val === undefined || val === "" || isNaN(Number(val))) {
      return "—";
    }
    return new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency: "INR",
      maximumFractionDigits: 0,
    }).format(val || 0);
  };

  const getStatusColor = (status) => {
    switch (status) {
      case "Completed":
        return "bg-emerald-50 border-emerald-200 text-emerald-700";
      case "In Progress":
        return "bg-blue-50 border-blue-200 text-blue-700";
      case "Pending":
        return "bg-orange-50 border-orange-200 text-orange-700";
      case "On Hold":
        return "bg-amber-50 border-amber-200 text-amber-700";
      case "Not Started":
      default:
        return "bg-surface-container-high border-outline-variant/30 text-on-surface-variant";
    }
  };

  // Calculate project completion percentage based on submodules
  const completedSubmodules = submodules.filter((s) => s.status === "Completed").length;
  const totalSubmodules = submodules.length;
  const overallProgress = totalSubmodules > 0 ? Math.round((completedSubmodules / totalSubmodules) * 100) : 0;

  // Read time logs directly from the project object
  const allLogs = project.allLogs || [];

  // Calculate Actual Project Start Date/Time (earliest timelog start date)
  const getActualProjectStartDate = () => {
    const logs = allLogs.length > 0 ? allLogs : [];
    const validStartDates = [];

    logs.forEach((log) => {
      if (log.startTime) {
        const d = new Date(log.startTime);
        if (!isNaN(d.getTime())) validStartDates.push(d);
      }
    });

    if (validStartDates.length === 0 && project?.modules) {
      (project.modules || []).forEach((mod) => {
        (mod.submodules || mod.subModules || []).forEach((sub) => {
          (sub.timeLogs || sub.logs || []).forEach((tl) => {
            const st = tl.startTime || tl.startingTime;
            if (st) {
              const d = new Date(st);
              if (!isNaN(d.getTime())) validStartDates.push(d);
            }
          });
        });
      });
    }

    if (validStartDates.length === 0) return null;
    const minTimestamp = Math.min(...validStartDates.map((d) => d.getTime()));
    return new Date(minTimestamp);
  };

  // Calculate Actual Project End Date/Time (only when all modules, submodules, and tasks are fully completed)
  const isProjectFullyCompleted = () => {
    const projectModules = project?.modules || [];

    if (projectModules.length === 0) {
      return project?.status === "Completed" || project?.projectStatus === "Completed" || project?.isDirectCompleted === true;
    }

    let totalItemsCount = 0;
    for (const mod of projectModules) {
      const subs = mod.submodules || mod.subModules || [];
      if (subs.length > 0) {
        for (const sub of subs) {
          totalItemsCount++;
          if (sub.status !== "Completed") {
            return false;
          }
          const subTasks = sub.tasks || [];
          if (subTasks.length > 0) {
            for (const t of subTasks) {
              totalItemsCount++;
              if (t.status !== "Completed") {
                return false;
              }
            }
          }
        }
      } else {
        totalItemsCount++;
        if (mod.status !== "Completed") {
          return false;
        }
      }
    }

    if (tasks && tasks.length > 0) {
      const anyIncompleteTask = tasks.some((t) => t.status !== "Completed");
      if (anyIncompleteTask) return false;
    }

    if (submodules && submodules.length > 0) {
      const anyIncompleteSub = submodules.some((s) => s.status !== "Completed");
      if (anyIncompleteSub) return false;
    }

    return totalItemsCount > 0 || project?.status === "Completed" || project?.projectStatus === "Completed";
  };

  const getActualProjectEndDate = () => {
    if (!isProjectFullyCompleted()) {
      return null;
    }

    const logs = allLogs.length > 0 ? allLogs : [];
    const validEndDates = [];

    logs.forEach((log) => {
      if (log.endTime) {
        const d = new Date(log.endTime);
        if (!isNaN(d.getTime())) validEndDates.push(d);
      }
    });

    if (project?.modules) {
      (project.modules || []).forEach((mod) => {
        (mod.submodules || mod.subModules || []).forEach((sub) => {
          if (sub.actualEndDate) {
            const d = new Date(sub.actualEndDate);
            if (!isNaN(d.getTime())) validEndDates.push(d);
          }
          (sub.timeLogs || sub.logs || []).forEach((tl) => {
            const et = tl.endTime || tl.endingTime;
            if (et) {
              const d = new Date(et);
              if (!isNaN(d.getTime())) validEndDates.push(d);
            }
          });
        });
      });
    }

    if (validEndDates.length === 0) {
      if (project.updatedAt) {
        const d = new Date(project.updatedAt);
        if (!isNaN(d.getTime())) return d;
      }
      return null;
    }
    const maxTimestamp = Math.max(...validEndDates.map((d) => d.getTime()));
    return new Date(maxTimestamp);
  };

  const actStartDate = getActualProjectStartDate();
  const actEndDate = getActualProjectEndDate();

  const uniqueDevelopers = Array.from(new Set(allLogs.map(log => log.developer || log.employeeName).filter(Boolean)));

  const getLogSortTime = (log) => {
    if (!log) return 0;
    if (log.createdAt) {
      const t = new Date(log.createdAt).getTime();
      if (!isNaN(t) && t > 0) return t;
    }
    if (log.startTime || log.startingTime) {
      const t = new Date(log.startTime || log.startingTime).getTime();
      if (!isNaN(t) && t > 0) return t;
    }
    if (log.endTime || log.endingTime) {
      const t = new Date(log.endTime || log.endingTime).getTime();
      if (!isNaN(t) && t > 0) return t;
    }
    if (log.date) {
      const t = new Date(log.date).getTime();
      if (!isNaN(t) && t > 0) return t;
    }
    const idStr = String(log._id || log.id || '');
    if (idStr.length === 24) {
      const t = parseInt(idStr.substring(0, 8), 16) * 1000;
      if (!isNaN(t) && t > 0) return t;
    }
    return 0;
  };

  const sortedLogs = [...allLogs].sort((a, b) => {
    const timeA = getLogSortTime(a);
    const timeB = getLogSortTime(b);
    if (timeA !== timeB) {
      return timeB - timeA; // Descending: Most recent on top
    }
    const createdAtA = a.createdAt ? new Date(a.createdAt).getTime() : 0;
    const createdAtB = b.createdAt ? new Date(b.createdAt).getTime() : 0;
    if (createdAtA !== createdAtB) {
      return createdAtB - createdAtA;
    }
    const dateA = a.startTime ? new Date(a.startTime).getTime() : (a.date ? new Date(a.date).getTime() : 0);
    const dateB = b.startTime ? new Date(b.startTime).getTime() : (b.date ? new Date(b.date).getTime() : 0);
    return dateB - dateA;
  });

  const filteredLogs = sortedLogs.filter(log => {
    // 1. Filter by developer
    if (selectedDeveloper !== "all" && (log.developer || log.employeeName) !== selectedDeveloper) {
      return false;
    }

    // 2. Filter by date range (startTime)
    if (log.startTime) {
      const logDate = new Date(log.startTime);
      const logDateOnly = new Date(logDate.getFullYear(), logDate.getMonth(), logDate.getDate());

      if (logStartDate) {
        const parts = logStartDate.split('-');
        const startDateOnly = new Date(parseInt(parts[0], 10), parseInt(parts[1], 10) - 1, parseInt(parts[2], 10));
        if (logDateOnly < startDateOnly) return false;
      }

      if (logEndDate) {
        const parts = logEndDate.split('-');
        const endDateOnly = new Date(parseInt(parts[0], 10), parseInt(parts[1], 10) - 1, parseInt(parts[2], 10));
        if (logDateOnly > endDateOnly) return false;
      }
    } else {
      if (logStartDate || logEndDate) return false;
    }

    return true;
  });

  // Calculate total logged time
  const parseTimeToMinutes = (timeStr) => {
    if (!timeStr) return 0;
    const parts = timeStr.split("T");
    const timeParts = parts[1] ? parts[1].split(":") : parts[0].split(":");
    const hours = parseInt(timeParts[0]) || 0;
    const minutes = parseInt(timeParts[1]) || 0;
    return hours * 60 + minutes;
  };

  const calculateDuration = (start, end) => {
    if (!start) return 0;
    if (!end) return 0;
    const startMin = parseTimeToMinutes(start);
    const endMin = parseTimeToMinutes(end);
    let diff = endMin - startMin;
    if (diff < 0) diff += 24 * 60; // Handle overnight logs
    return diff;
  };

  const formatMinutes = (totalMin) => {
    if (!totalMin || totalMin <= 0) return "00:00 hrs";
    const hours = Math.floor(totalMin / 60);
    const mins = Math.floor(totalMin % 60);
    const hh = String(hours).padStart(2, "0");
    const mm = String(mins).padStart(2, "0");
    return `${hh}:${mm} hrs`;
  };

  const totalLoggedMinutes = filteredLogs.reduce((sum, log) => {
    return sum + calculateDuration(log.startTime, log.endTime);
  }, 0);

  const getSubmoduleEstimatedMinutes = (sub) => {
    if (sub.totalHours) {
      const str = String(sub.totalHours).toLowerCase().trim();
      const val = parseFloat(str.replace(/[^0-9.]/g, ""));
      if (!isNaN(val)) {
        return str.includes("min") ? Math.round(val) : Math.round(val * 60);
      }
    }
    const s = sub.estimatedStartDate || sub.startDate;
    const e = sub.estimatedEndDate || sub.endDate;
    if (s && e) {
      return Math.round(calcHours(s, e) * 60);
    }
    if (sub.tasks && sub.tasks.length > 0) {
      let taskMins = 0;
      sub.tasks.forEach((t) => {
        const raw = t.taskTime || t.totalHours || t.estimatedHours;
        if (raw) {
          const tStr = String(raw).toLowerCase().trim();
          const v = parseFloat(tStr.replace(/[^0-9.]/g, ""));
          if (!isNaN(v)) {
            taskMins += (t.timeType === "Minutes" || tStr.includes("min")) ? v : v * 60;
          }
        }
      });
      return Math.round(taskMins);
    }
    return 0;
  };

  const getSubmoduleActualMinutes = (sub, filterEmployee = null) => {
    const logs = sub?.timeLogs || sub?.logs || [];
    if (logs.length === 0) return 0;
    const empLower = filterEmployee && filterEmployee !== "all" ? filterEmployee.toLowerCase().trim() : null;

    let totalMins = 0;
    logs.forEach((log) => {
      if (empLower) {
        const lName = (log.employeeName || log.developer || "").toLowerCase().trim();
        if (lName === empLower || lName.includes(empLower)) {
          if (log.startTime && log.endTime) {
            totalMins += getLogMinutes(log.startTime, log.endTime);
          }
        }
      } else {
        if (log.startTime && log.endTime) {
          totalMins += getLogMinutes(log.startTime, log.endTime);
        }
      }
    });
    return totalMins;
  };

  const getSubmoduleActualTime = (sub, filterEmployee = null) => {
    const totalMins = getSubmoduleActualMinutes(sub, filterEmployee);
    return formatMinutesToHHMM(totalMins);
  };

  const getSubmoduleRemainingTime = (sub, filterEmployee = null) => {
    const estMins = getSubmoduleEstimatedMinutes(sub);
    const actMins = getSubmoduleActualMinutes(sub, filterEmployee);
    if (estMins === 0) return "—";
    const remMins = Math.max(0, estMins - actMins);
    return formatMinutesToHHMM(remMins);
  };

  const getProjectActualMinutes = () => {
    let totalMins = 0;

    if (allLogs && allLogs.length > 0) {
      allLogs.forEach((log) => {
        if (log.startTime && log.endTime) {
          totalMins += getLogMinutes(log.startTime, log.endTime);
        }
      });
    } else {
      (project?.modules || []).forEach((mod) => {
        (mod?.submodules || mod?.subModules || []).forEach((sub) => {
          (sub?.timeLogs || sub?.logs || []).forEach((log) => {
            if (log.startTime && log.endTime) {
              totalMins += getLogMinutes(log.startTime, log.endTime);
            }
          });
        });
      });
    }

    return totalMins;
  };

  const getProjectActualTimeDisplay = () => {
    let totalMins = getProjectActualMinutes();

    if (totalMins === 0 && project?.totalActualHours && project.totalActualHours !== (project.totalEstimatedHours || parseFloat(project.totalHours) || 0)) {
      totalMins = Math.round(project.totalActualHours * 60);
    }

    if (totalMins === 0) return "00:00 hrs";

    const hours = Math.floor(totalMins / 60);
    const mins = Math.floor(totalMins % 60);
    const hh = String(hours).padStart(2, "0");
    const mm = String(mins).padStart(2, "0");
    return `${hh}:${mm} hrs`;
  };

  const renderTimeline = (start, end) => {
    if (!start || !end) return "—";

    const startClean = String(start).trim();
    const endClean = String(end).trim();

    if (!startClean || !endClean) return "—";

    const toUTCStartOfDay = (dateInput) => {
      if (!dateInput) return null;
      const d = new Date(dateInput);
      if (isNaN(d.getTime())) return null;
      return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
    };

    const d1 = toUTCStartOfDay(startClean);
    const d2 = toUTCStartOfDay(endClean);

    if (!d1 || !d2) return "—";
    if (d1 > d2) return "—";

    let workingDays = 0;
    const current = new Date(d1.getTime());
    const holidaySet = new Set(holidays);

    while (current <= d2) {
      const isSunday = current.getUTCDay() === 0;

      const yyyy = current.getUTCFullYear();
      const mm = String(current.getUTCMonth() + 1).padStart(2, '0');
      const dd = String(current.getUTCDate()).padStart(2, '0');
      const dateStr = `${yyyy}-${mm}-${dd}`;

      const isHoliday = holidaySet.has(dateStr);

      if (!isSunday && !isHoliday) {
        workingDays++;
      }

      current.setUTCDate(current.getUTCDate() + 1);
    }

    const hrs = workingDays * 8;

    return (
      <span className="text-sm font-medium whitespace-nowrap">
        {hrs} hrs / {workingDays} day{workingDays !== 1 ? "s" : ""}
      </span>
    );
  };

  const formatTime12h = (timeStr, fallback = "—") => {
    if (!timeStr) return fallback;
    const dateObj = new Date(timeStr);
    if (isNaN(dateObj.getTime())) return fallback;
    return dateObj.toLocaleTimeString("en-US", {
      hour: "numeric",
      minute: "2-digit",
      hour12: true,
    });
  };

  const formatDateDisplay = (timeStr, fallback = "—") => {
    if (!timeStr) return fallback;
    const dateObj = new Date(timeStr);
    if (isNaN(dateObj.getTime())) return fallback;
    const d = String(dateObj.getDate()).padStart(2, "0");
    const m = String(dateObj.getMonth() + 1).padStart(2, "0");
    const y = dateObj.getFullYear();
    return `${d}-${m}-${y}`;
  };

  const totalModulesCount = project.modules?.length || 0;
  const completedModulesCount = project.modules
    ? project.modules.filter((mod) => mod.status === "Completed").length
    : 0;

  const totalEstimatedHours = project.totalEstimatedHours || (project.totalHours ? parseFloat(String(project.totalHours).replace(/[^0-9.]/g, '')) : 0);

  const getAutoProjectStartDate = () => {
    if (project.startDate) return project.startDate;
    if (actStartDate) return actStartDate;
    return null;
  };

  const getAutoProjectEndDate = () => {
    if (!isProjectFullyCompleted()) {
      return null;
    }
    if (project.endDate) return project.endDate;
    if (actEndDate) return actEndDate;
    return null;
  };

  const autoStartDate = getAutoProjectStartDate();
  const autoEndDate = getAutoProjectEndDate();
  const actualMinutesLogged = getProjectActualMinutes();
  const actualHoursVal = actualMinutesLogged > 0 ? (actualMinutesLogged / 60) : 0;

  const moduleProgress = totalModulesCount
    ? Math.round((completedModulesCount / totalModulesCount) * 100)
    : 0;

  const submoduleProgress = totalSubmodules
    ? Math.round((completedSubmodules / totalSubmodules) * 100)
    : 0;

  const hoursProgress = totalEstimatedHours
    ? Math.min(Math.round((actualHoursVal / totalEstimatedHours) * 100), 100)
    : 0;

  const CircularProgress = ({ percentage, color = "#10B981" }) => {
    const radius = 22;
    const stroke = 5;
    const normalizedRadius = radius - stroke / 2;
    const circumference = normalizedRadius * 2 * Math.PI;
    const strokeDashoffset =
      circumference - (percentage / 100) * circumference;

    return (
      <div className="relative flex items-center justify-center w-14 h-14">
        <svg height={radius * 2} width={radius * 2}>
          <circle
            stroke="#E5E7EB"
            fill="transparent"
            strokeWidth={stroke}
            r={normalizedRadius}
            cx={radius}
            cy={radius}
          />
          <circle
            stroke={color}
            fill="transparent"
            strokeWidth={stroke}
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={strokeDashoffset}
            r={normalizedRadius}
            cx={radius}
            cy={radius}
            style={{
              transform: "rotate(-90deg)",
              transformOrigin: "50% 50%",
            }}
          />
        </svg>

        <div className="absolute inset-0 flex items-center justify-center text-xs font-bold">
          {percentage}%
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-6">
      {/* Header section */}
      <div className="flex justify-between items-center">
        <div>
          <div className="flex items-center gap-1.5 text-xs font-semibold text-on-surface-variant/70 mb-1">
            <span className="cursor-pointer hover:text-primary transition-colors" onClick={() => navigate("/admin/projects")}>Projects</span>
            <Icon name="chevron_right" size={12} className="pointer-events-none" />
            <span className="text-on-surface-variant font-bold">Project Details</span>
          </div>
          <h2 className="text-headline-lg font-headline-lg text-on-surface">Project Details</h2>
          <p className="text-body-md text-on-surface-variant mt-1">
            View status, modules, schedules, assigned team, and log details.
          </p>
        </div>
        <button
          onClick={() => navigate("/admin/projects")}
          className="px-5 py-2 border border-outline-variant/30 text-on-surface hover:text-primary hover:border-primary/50 hover:bg-primary/5 rounded-lg font-bold text-label-md transition-colors cursor-pointer flex items-center gap-1.5"
        >
          <Icon name="arrow_back" size={18} />
          Back to List
        </button>
      </div>

      {/* Row 1: Project Details & Overall Metrics */}
      <div className="bg-white rounded-xl shadow-sm border border-outline-variant/30 overflow-hidden p-6 space-y-6 flex flex-col">
        <div className="flex flex-col md:flex-row gap-6 items-start">
          {/* Project Image */}
          <div className="w-full md:w-60 h-44 relative overflow-hidden bg-surface-container rounded-lg border border-outline-variant/20 flex-shrink-0">
            <img
              src={
                project.image && (project.image.startsWith("data:") || project.image.startsWith("http"))
                  ? project.image
                  : project.image
                    ? `${import.meta.env.VITE_IMAGE_URL || "http://localhost:5000"}${project.image}`
                    : "https://images.unsplash.com/photo-1460925895917-afdab827c52f?w=400&auto=format&fit=crop&q=60"
              }
              alt={project.name || project.projectName}
              className="w-full h-full object-cover"
              onError={(e) => {
                e.target.onerror = null;
                e.target.src = "https://images.unsplash.com/photo-1460925895917-afdab827c52f?w=400&auto=format&fit=crop&q=60";
              }}
            />
            <span
              className={`absolute top-3 right-3 px-3 py-1 rounded-full text-xs font-bold border shadow-sm ${getStatusColor(
                project.status || project.projectStatus
              )}`}
            >
              {project.status || project.projectStatus}
            </span>
          </div>

          {/* Project Summary info */}
          <div className="flex-1 space-y-4 w-full">
            <div>
              <div className="flex flex-wrap items-center gap-2.5">
                <h3 className="text-xl font-bold text-on-surface leading-snug">{project.name || project.projectName}</h3>
                {(project.technologies || project.techStack) && (project.technologies || project.techStack).length > 0 && (
                  <div className="flex flex-wrap gap-1.5 items-center">
                    {(project.technologies || project.techStack).map((t) => (
                      <span
                        key={t}
                        className="px-2 py-0.5 rounded bg-surface-container-high border border-outline-variant/20 text-[10px] font-bold text-on-surface-variant"
                      >
                        {t}
                      </span>
                    ))}
                  </div>
                )}
              </div>
              {(project.client || project.clientName) && (
                <p className="text-sm text-on-surface-variant font-medium mt-1">Client: {project.client || project.clientName}</p>
              )}
            </div>

            {/* Quick Details Grid */}
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-4 text-xs border-y border-outline-variant/10 py-3">
              <div>
                <span className="block text-[10px] font-bold uppercase text-on-surface-variant/70 tracking-wider">
                  Project Type
                </span>
                <span className="font-semibold text-on-surface mt-0.5 block">{project.type || project.projectType}</span>
              </div>
              <div>
                <span className="block text-[10px] font-bold uppercase text-on-surface-variant/70 tracking-wider">
                  Total Budget
                </span>
                <span className="font-semibold text-on-surface mt-0.5 block">{formatCurrency(project.budget)}</span>
              </div>
              <div>
                <span className="block text-[10px] font-bold uppercase text-on-surface-variant/70 tracking-wider">
                  Start Date
                </span>
                <span className="font-semibold text-on-surface mt-0.5 block">
                  {autoStartDate ? (
                    typeof autoStartDate === 'string' && autoStartDate.length === 10
                      ? formatDateOnly(autoStartDate)
                      : formatDateDisplay(autoStartDate)
                  ) : (
                    <span className="text-on-surface-variant/40 italic">Not set</span>
                  )}
                </span>
                <div className="mt-1.5 pt-1.5 border-t border-outline-variant/10">
                  <span className="block text-[9px] font-bold uppercase text-on-surface-variant/70 tracking-wider">
                    Act Start Date
                  </span>
                  <span className="font-semibold text-primary text-xs block mt-0.5">
                    {actStartDate ? (
                      formatDateDisplay(actStartDate)
                    ) : (
                      <span className="text-on-surface-variant/40 italic font-normal">Not started</span>
                    )}
                  </span>
                </div>
              </div>
              <div>
                <span className="block text-[10px] font-bold uppercase text-on-surface-variant/70 tracking-wider">
                  End Date
                </span>
                <span className="font-semibold text-on-surface mt-0.5 block">
                  {autoEndDate ? (
                    typeof autoEndDate === 'string' && autoEndDate.length === 10
                      ? formatDateOnly(autoEndDate)
                      : formatDateDisplay(autoEndDate)
                  ) : (
                    <span className="text-on-surface-variant/40 italic">Not set</span>
                  )}
                </span>
                <div className="mt-1.5 pt-1.5 border-t border-outline-variant/10">
                  <span className="block text-[9px] font-bold uppercase text-on-surface-variant/70 tracking-wider">
                    Act End Date
                  </span>
                  <span className="font-semibold text-primary text-xs block mt-0.5">
                    {actEndDate ? (
                      formatDateDisplay(actEndDate)
                    ) : (
                      <span className="text-on-surface-variant/40 italic font-normal">Not ended</span>
                    )}
                  </span>
                </div>
              </div>
              <div>
                <span className="block text-[10px] font-bold uppercase text-on-surface-variant/70 tracking-wider">
                  Total Hours
                </span>
                <span className="font-semibold text-on-surface mt-0.5 block">
                  {totalEstimatedHours ? `${totalEstimatedHours} hrs` : <span className="text-on-surface-variant/40 italic">0 hrs</span>}
                </span>
                <div className="mt-1.5 pt-1.5 border-t border-outline-variant/10">
                  <span className="block text-[9px] font-bold uppercase text-on-surface-variant/70 tracking-wider">
                    Act Total Hours
                  </span>
                  <span className="font-semibold text-primary text-xs block mt-0.5">
                    {getProjectActualTimeDisplay()}
                  </span>
                </div>
              </div>
            </div>

            {/* Description */}
            <div className="space-y-1">
              <span className="block text-[10px] font-bold uppercase text-on-surface-variant/70 tracking-wider">
                Description
              </span>
              <p className="text-xs text-on-surface-variant leading-relaxed">
                {(project.description || project.projectDescription) || <span className="italic opacity-60">No description provided for this project.</span>}
              </p>
            </div>
          </div>
        </div>

        {/* 3 Overview Metrics Cards */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-4 border-t border-outline-variant/10">
          {/* Modules Completed / Total */}
          <div className="bg-surface-container-low border border-outline-variant/20 rounded-xl p-4 flex items-center gap-4">
            <div className="w-10 h-10 rounded-full bg-primary/10 text-primary flex items-center justify-center flex-shrink-0">
              <Icon name="view_module" size={20} />
            </div>
            <div className="flex-1 min-w-0">
              <span className="block text-[10px] font-bold uppercase text-on-surface-variant/70 tracking-wider">Modules Status</span>
              <span className="text-base font-bold text-on-surface mt-0.5 block">
                {completedModulesCount} / {totalModulesCount} Completed
              </span>
            </div>

            <CircularProgress
              percentage={moduleProgress}
              color="#10B981"
            />
          </div>

          {/* Submodules Completed / Total */}
          <div className="bg-surface-container-low border border-outline-variant/20 rounded-xl p-4 flex items-center gap-4">
            <div className="w-10 h-10 rounded-full bg-blue-100 text-blue-600 flex items-center justify-center flex-shrink-0">
              <Icon name="assignment" size={20} />
            </div>
            <div className="flex-1 min-w-0">
              <span className="block text-[10px] font-bold uppercase text-on-surface-variant/70 tracking-wider">Submodules Status</span>
              <span className="text-base font-bold text-on-surface mt-0.5 block">
                {completedSubmodules} / {totalSubmodules} Completed
              </span>
            </div>
            <CircularProgress
              percentage={submoduleProgress}
              color="#2563EB"
            />
          </div>

          {/* Timing: Estimated vs Actual */}
          <div className="bg-surface-container-low border border-outline-variant/20 rounded-xl p-4 flex items-center gap-4">
            <div className="w-10 h-10 rounded-full bg-amber-100 text-amber-600 flex items-center justify-center flex-shrink-0">
              <Icon name="schedule" size={20} />
            </div>
            <div className="flex-1 min-w-0">
              <span className="block text-[10px] font-bold uppercase text-on-surface-variant/70 tracking-wider">Project Hours</span>
              <div className="flex justify-between items-center mt-0.5">
                <span className="text-xs font-semibold text-on-surface-variant block">
                  Est: <span className="font-bold text-on-surface">{totalEstimatedHours} hrs / {Math.round(totalEstimatedHours / 8)} day{Math.round(totalEstimatedHours / 8) !== 1 ? "s" : ""}</span>
                </span>
                <span className="text-xs font-semibold text-on-surface-variant block">
                  Actual: <span className="font-bold text-on-surface">{getProjectActualTimeDisplay()}</span>
                </span>
              </div>
            </div>
            <CircularProgress
              percentage={hoursProgress}
              color="#F59E0B"
            />
          </div>
        </div>
      </div>

      {/* Row 2: Tabbed Details */}
      <div className="bg-white rounded-xl shadow-sm border border-outline-variant/30 overflow-hidden flex flex-col">
        {/* Tabs header */}
        <div className="flex border-b border-outline-variant/20 overflow-x-auto scrollbar-thin bg-surface-container/20">
          <button
            onClick={() => handleTabChange("modules")}
            className={`flex-1 py-3.5 px-4 text-center font-bold text-xs border-b-2 transition-all cursor-pointer whitespace-nowrap flex items-center justify-center gap-1.5 ${activeTab === "modules"
              ? "border-primary text-primary bg-primary/5"
              : "border-transparent text-on-surface-variant hover:text-on-surface hover:bg-surface-container-low"
              }`}
          >
            <Icon name="view_module" size={16} />
            Modules ({project.modules?.length || 0})
          </button>
          <button
            onClick={() => handleTabChange("submodules")}
            className={`flex-1 py-3.5 px-4 text-center font-bold text-xs border-b-2 transition-all cursor-pointer whitespace-nowrap flex items-center justify-center gap-1.5 ${activeTab === "submodules"
              ? "border-primary text-primary bg-primary/5"
              : "border-transparent text-on-surface-variant hover:text-on-surface hover:bg-surface-container-low"
              }`}
          >
            <Icon name="assignment" size={16} />
            Sub-Modules ({submodules.length})
          </button>
          <button
            onClick={() => handleTabChange("logs")}
            className={`flex-1 py-3.5 px-4 text-center font-bold text-xs border-b-2 transition-all cursor-pointer whitespace-nowrap flex items-center justify-center gap-1.5 ${activeTab === "logs"
              ? "border-primary text-primary bg-primary/5"
              : "border-transparent text-on-surface-variant hover:text-on-surface hover:bg-surface-container-low"
              }`}
          >
            <Icon name="history" size={16} />
            Time Logs ({allLogs.length})
          </button>

          <button
            onClick={() => handleTabChange("urls")}
            className={`flex-1 py-3.5 px-4 text-center font-bold text-xs border-b-2 transition-all cursor-pointer whitespace-nowrap flex items-center justify-center gap-1.5 ${activeTab === "urls"
              ? "border-primary text-primary bg-primary/5"
              : "border-transparent text-on-surface-variant hover:text-on-surface hover:bg-surface-container-low"
              }`}
          >
            <Icon name="link" size={16} />
            URLs / Links ({((Array.isArray(project.urls) && project.urls.length > 0) ? project.urls : (project.links || [])).length})
          </button>

          <button
            onClick={() => handleTabChange("extensions")}
            className={`flex-1 py-3.5 px-4 text-center font-bold text-xs border-b-2 transition-all cursor-pointer whitespace-nowrap flex items-center justify-center gap-1.5 ${activeTab === "extensions"
              ? "border-primary text-primary bg-primary/5"
              : "border-transparent text-on-surface-variant hover:text-on-surface hover:bg-surface-container-low"
              }`}
          >
            <Icon name="event_repeat" size={16} />
            Deadline Extensions ({project.deadlineExtensions?.length || 0})
          </button>
        </div>

        {/* Tab Content Box */}
        <div className="p-6 min-h-[400px]">
          {/* TAB: MODULES */}
          {activeTab === "modules" && (
            <div className="space-y-4">
              <div className="border border-outline-variant/30 rounded-lg overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse min-w-[600px]">
                    <thead>
                      <tr className="bg-surface-container/40 border-b border-outline-variant/20">
                        <th className="py-2.5 px-4 text-xs font-bold text-on-surface-variant uppercase tracking-wider w-[80px]">
                          S.No.
                        </th>
                        <th className="py-2.5 px-4 text-xs font-bold text-on-surface-variant uppercase tracking-wider">
                          Module Name
                        </th>
                        <th className="py-2.5 px-4 text-xs font-bold text-on-surface-variant uppercase tracking-wider w-[140px]">
                          Creation Date
                        </th>
                        <th className="py-2.5 px-4 text-xs font-bold text-on-surface-variant uppercase tracking-wider w-[180px]">
                          Developer
                        </th>
                        <th className="py-2.5 px-4 text-xs font-bold text-on-surface-variant uppercase tracking-wider w-[120px]">
                          Est. Time
                        </th>
                        <th className="py-2.5 px-4 text-xs font-bold text-on-surface-variant uppercase tracking-wider w-[150px] text-center">
                          Status
                        </th>
                        <th className="py-2.5 px-4 text-xs font-bold text-on-surface-variant uppercase tracking-wider w-[180px] text-center">
                          Submodules Progress
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-outline-variant/20">
                      {project.modules && project.modules.length > 0 ? (
                        project.modules.map((mod, index) => {
                          const modId = mod.id || mod._id;
                          const moduleSubmodules = submodules.filter((s) => s.moduleId === modId);
                          const mTotal = moduleSubmodules.length;
                          const mCompleted = moduleSubmodules.filter((s) => s.status === "Completed").length;
                          const mProgress = mTotal > 0 ? Math.round((mCompleted / mTotal) * 100) : 0;

                          return (
                            <tr key={modId || index} className="hover:bg-surface-container-lowest/50 transition-colors">
                              <td className="py-2.5 px-4 text-sm font-semibold text-on-surface-variant w-[80px]">
                                {index + 1}
                              </td>
                              <td className="py-2.5 px-4">
                                <span className="font-semibold text-on-surface text-sm">{mod.name || mod.moduleName}</span>
                              </td>
                              <td className="py-2.5 px-4 text-xs font-medium text-on-surface-variant w-[140px]">
                                {mod.createdAt || mod.creationDate ? formatDateOnly(mod.createdAt || mod.creationDate) : <span className="text-on-surface-variant/40 italic">Not set</span>}
                              </td>
                              <td className="py-2.5 px-4 text-sm text-on-surface-variant font-medium w-[180px]">
                                <EmployeeName name={mod.developer || mod.assignedEmployee} />
                              </td>
                              <td className="py-2.5 px-4 text-xs font-bold text-primary w-[120px]">
                                {mod.timeType === "Minutes based" && mod.totalMin ? (
                                  <span>{mod.totalMin} {String(mod.totalMin).includes("min") ? "" : "min"}</span>
                                ) : mod.totalHours ? (
                                  <span>{mod.totalHours} {String(mod.totalHours).includes("hrs") ? "" : "hrs"}</span>
                                ) : mod.startDate && mod.endDate ? (
                                  <span>{calcHours(mod.startDate, mod.endDate)} hrs</span>
                                ) : (
                                  <span className="text-on-surface-variant/40 font-normal italic">—</span>
                                )}
                              </td>
                              <td className="py-2.5 px-4 text-center w-[150px]">
                                {(() => {
                                  const st = mod.status || "Not Started";
                                  let badge = "bg-slate-50 text-slate-600 border-slate-200";
                                  if (st === "Completed") badge = "bg-emerald-50 text-emerald-700 border-emerald-200";
                                  else if (st === "In Progress") badge = "bg-blue-50 text-blue-700 border-blue-200";
                                  else if (st === "Pending") badge = "bg-orange-50 text-orange-700 border-orange-200";
                                  else if (st === "On Hold") badge = "bg-amber-50 text-amber-700 border-amber-200";
                                  return (
                                    <span className={`inline-block px-2.5 py-0.5 rounded-full text-xs font-bold border ${badge}`}>
                                      {st}
                                    </span>
                                  );
                                })()}
                              </td>
                              <td className="py-2.5 px-4 w-[200px] text-center">
                                {mTotal > 0 ? (
                                  <div className="flex flex-col items-center gap-1 w-full max-w-[130px] mx-auto">
                                    <div className="flex items-center justify-between w-full text-[10px] font-bold text-on-surface-variant">
                                      <span>{mCompleted}/{mTotal} Submodules Completed</span>
                                      <span className="text-primary">{mProgress}%</span>
                                    </div>
                                    <div className="w-full bg-surface-container-high rounded-full h-1 overflow-hidden border border-outline-variant/10">
                                      <div
                                        className="bg-primary h-full rounded-full transition-all duration-300"
                                        style={{ width: `${mProgress}%` }}
                                      />
                                    </div>
                                  </div>
                                ) : (
                                  <span className="text-xs text-on-surface-variant/40 italic">No submodules created</span>
                                )}
                              </td>
                            </tr>
                          );
                        })
                      ) : (
                        <tr>
                          <td colSpan="7" className="py-8 text-center text-sm text-on-surface-variant font-medium">
                            No modules created for this project yet.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* TAB: SUBMODULES */}
          {activeTab === "submodules" && (
            <div className="space-y-4">
              {/* Employee & Search Filter Controls */}
              <div className="bg-surface-container-low/40 p-4 rounded-xl border border-outline-variant/20 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div className="flex flex-wrap items-center gap-3">
                    <span className="text-xs font-bold text-on-surface-variant uppercase tracking-wider">
                      Filter by Employee:
                    </span>
                    <select
                      value={selectedSubmoduleEmployee}
                      onChange={(e) => setSelectedSubmoduleEmployee(e.target.value)}
                      className="text-xs bg-surface border border-outline-variant/40 rounded-lg px-3 py-1.5 font-medium text-on-surface focus:outline-none focus:border-primary shadow-sm"
                    >
                      <option value="all">All Employees ({submodules.length})</option>
                      {projectEmployees.map((empName) => {
                        const empLower = empName.toLowerCase().trim();
                        const count = submodules.filter((sub) => {
                          const devs = (sub.developer || sub.assignedEmployee || "")
                            .toLowerCase()
                            .split(",")
                            .map((s) => s.trim());
                          const isAssigned = devs.some((d) => d === empLower || d.includes(empLower));
                          const hasLoggedTime = (sub.timeLogs || sub.logs || []).some((l) => {
                            const lName = (l.employeeName || l.developer || "").toLowerCase().trim();
                            return lName === empLower || lName.includes(empLower);
                          });
                          const hasTaskMatch = (sub.tasks || []).some((t) => {
                            const tDev = (t.developer || t.assignedEmployee || "").toLowerCase().trim();
                            return tDev === empLower || tDev.includes(empLower);
                          });
                          return isAssigned || hasLoggedTime || hasTaskMatch;
                        }).length;

                        return (
                          <option key={empName} value={empName}>
                            {empName} ({count})
                          </option>
                        );
                      })}
                    </select>

                    {(selectedSubmoduleEmployee !== "all" || submoduleSearch.trim()) && (
                      <button
                        onClick={() => {
                          setSelectedSubmoduleEmployee("all");
                          setSubmoduleSearch("");
                        }}
                        className="text-xs text-primary font-bold hover:underline cursor-pointer flex items-center gap-1"
                      >
                        <Icon name="close" size={14} />
                        Reset Filter
                      </button>
                    )}
                  </div>

                  {/* Submodule Search Input */}
                  <div className="relative w-full sm:w-64">
                    <span className="absolute inset-y-0 left-0 flex items-center pl-3 pointer-events-none text-on-surface-variant/60">
                      <Icon name="search" size={16} />
                    </span>
                    <input
                      type="text"
                      placeholder="Search submodules..."
                      value={submoduleSearch}
                      onChange={(e) => setSubmoduleSearch(e.target.value)}
                      className="w-full text-xs pl-9 pr-3 py-1.5 bg-surface border border-outline-variant/40 rounded-lg text-on-surface placeholder:text-on-surface-variant/40 focus:outline-none focus:border-primary shadow-sm"
                    />
                  </div>
                </div>

                {/* Filter Feedback Tag & Total Time Stats */}
                <div className="flex flex-wrap items-center justify-between gap-3 pt-2.5 border-t border-outline-variant/10 text-xs text-on-surface-variant">
                  <div className="flex flex-wrap items-center gap-2">
                    {selectedSubmoduleEmployee !== "all" ? (
                      <>
                        <span className="font-semibold text-primary">Filtered for:</span>
                        <span className="bg-primary/10 text-primary font-bold px-2 py-0.5 rounded-md">
                          {selectedSubmoduleEmployee}
                        </span>
                        <span className="text-on-surface-variant/70">
                          — showing {filteredSubmodules.length} of {submodules.length} submodules
                        </span>
                      </>
                    ) : (
                      <span className="text-on-surface-variant/70 font-medium">
                        Showing all {submodules.length} submodules
                      </span>
                    )}
                  </div>

                  {/* Total Estimated, Actual & Remaining Time Display */}
                  <div className="flex flex-wrap items-center gap-2 sm:gap-3">
                    <div className="flex items-center gap-1.5 bg-surface px-3 py-1.5 rounded-lg border border-outline-variant/30 shadow-xs">
                      <Icon name="schedule" size={15} className="text-primary" />
                      <span className="text-on-surface-variant font-medium">Total Est. Time:</span>
                      <span className="font-bold text-primary text-xs">
                        {employeeTimeSummary.estimatedFormatted}
                      </span>
                    </div>

                    <div className="flex items-center gap-1.5 bg-surface px-3 py-1.5 rounded-lg border border-outline-variant/30 shadow-xs">
                      <Icon name="timer" size={15} className="text-emerald-600" />
                      <span className="text-on-surface-variant font-medium">Total Actual Time:</span>
                      <span className="font-bold text-emerald-600 text-xs">
                        {employeeTimeSummary.actualFormatted}
                      </span>
                    </div>

                    <div className="flex items-center gap-1.5 bg-surface px-3 py-1.5 rounded-lg border border-outline-variant/30 shadow-xs">
                      <Icon name="hourglass_top" size={15} className="text-amber-600" />
                      <span className="text-on-surface-variant font-medium">Remaining Est. Time:</span>
                      <span className="font-bold text-amber-600 text-xs">
                        {employeeTimeSummary.remainingFormatted}
                      </span>
                      {employeeTimeSummary.isExceeded && (
                        <span className="text-[10px] font-bold text-rose-600 bg-rose-50 px-1.5 py-0.5 rounded border border-rose-200 ml-1">
                          +{employeeTimeSummary.exceededFormatted} over
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              </div>

              <div className="border border-outline-variant/30 rounded-lg overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse min-w-[950px]">
                    <thead>
                      <tr className="bg-surface-container/40 border-b border-outline-variant/20">
                        <th className="py-2.5 px-4 text-xs font-bold text-on-surface-variant uppercase tracking-wider w-[60px]">
                          S.NO.
                        </th>
                        <th className="py-2.5 px-4 text-xs font-bold text-on-surface-variant uppercase tracking-wider w-[180px]">
                          SUB-MODULE NAME
                        </th>
                        <th className="py-2.5 px-4 text-xs font-bold text-on-surface-variant uppercase tracking-wider w-[130px]">
                          CREATION DATE
                        </th>
                        <th className="py-2.5 px-4 text-xs font-bold text-on-surface-variant uppercase tracking-wider w-[140px]">
                          DEVELOPER
                        </th>
                        <th className="py-2.5 px-4 text-xs font-bold text-on-surface-variant uppercase tracking-wider w-[120px] text-center">
                          STATUS
                        </th>
                        <th className="py-2.5 px-4 text-xs font-bold text-on-surface-variant uppercase tracking-wider w-[110px]">
                          EST. TIME
                        </th>
                        <th className="py-2.5 px-4 text-xs font-bold text-on-surface-variant uppercase tracking-wider w-[130px]">
                          ACTUAL TIMELINE
                        </th>
                    
                        <th className="py-2.5 px-4 text-xs font-bold text-on-surface-variant uppercase tracking-wider w-[140px] text-center">
                          ACTION / TASKS
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-outline-variant/20">
                      {filteredSubmodules.length > 0 ? (
                        filteredSubmodules.map((sub, index) => {
                          const subId = sub.id || sub._id;
                          return (
                            <tr
                              key={subId || index}
                              onClick={() => handleOpenTaskModal(sub)}
                              className="hover:bg-primary/5 transition-colors cursor-pointer group"
                            >
                              <td className="py-2.5 px-4 text-sm font-semibold text-on-surface-variant">
                                {index + 1}
                              </td>
                              <td className="py-2.5 px-4">
                                <span className="font-semibold text-on-surface text-sm block leading-tight group-hover:text-primary transition-colors">
                                  {sub.name || sub.subModule}
                                </span>
                                {sub.moduleName && (
                                  <span className="block text-[10px] text-primary/80 font-bold uppercase mt-0.5">
                                    Module: {sub.moduleName}
                                  </span>
                                )}
                              </td>
                              <td className="py-2.5 px-4 text-xs font-medium text-on-surface-variant w-[130px]">
                                {sub.createdAt || sub.creationDate ? formatDateOnly(sub.createdAt || sub.creationDate) : <span className="text-on-surface-variant/40 italic">Not set</span>}
                              </td>
                              <td className="py-2.5 px-4 text-sm text-on-surface-variant font-medium w-[140px]">
                                <EmployeeName name={sub.developer || sub.assignedEmployee} />
                              </td>
                              <td className="py-2.5 px-4 text-center w-[120px]">
                                {(() => {
                                  const st = sub.status || "Not Started";
                                  const badge = sub.status === "Completed" ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                                    : sub.status === "In Progress" ? "bg-blue-50 text-blue-700 border-blue-200"
                                      : sub.status === "Pending" ? "bg-orange-50 text-orange-700 border-orange-200"
                                        : "bg-slate-50 text-slate-600 border-slate-200";
                                  return (
                                    <span className={`inline-block px-2.5 py-0.5 rounded-full text-xs font-bold border ${badge}`}>
                                      {st}
                                    </span>
                                  );
                                })()}
                              </td>
                              <td className="py-2.5 px-4 text-xs font-bold text-primary w-[110px]">
                                {(() => {
                                  const timeSummary = calculateSubmoduleTimeFromTasks(sub.tasks, sub.totalHours, sub.timeType);
                                  if (timeSummary.displayStr && timeSummary.displayStr !== "—") {
                                    return <span>{timeSummary.displayStr}</span>;
                                  }
                                  if ((sub.estimatedStartDate || sub.startDate) && (sub.estimatedEndDate || sub.endDate)) {
                                    return <span>{calcHours(sub.estimatedStartDate || sub.startDate, sub.estimatedEndDate || sub.endDate)} hrs</span>;
                                  }
                                  return <span className="text-on-surface-variant/40 font-normal italic">—</span>;
                                })()}
                              </td>
                              <td className="py-2.5 px-4 text-xs font-semibold text-on-surface-variant w-[130px]">
                                <span className="text-sm font-bold text-primary whitespace-nowrap">
                                  {getSubmoduleActualTime(sub, selectedSubmoduleEmployee)}
                                </span>
                              </td>
                              
                              <td className="py-2.5 px-4 text-center w-[140px]" onClick={(e) => e.stopPropagation()}>
                                <button
                                  type="button"
                                  onClick={() => handleOpenTaskModal(sub)}
                                  className="px-2.5 py-1.5 bg-primary/10 hover:bg-primary text-primary hover:text-white rounded-lg font-bold text-xs active:scale-[0.98] transition-all cursor-pointer shadow-xs inline-flex items-center gap-1.5 whitespace-nowrap group/btn"
                                  title={`View tasks and ongoing details for ${sub.name || sub.subModule}`}
                                >
                                  <Icon name="task" size={15} />
                                  <span>View Task</span>
                                  <span className="bg-primary/20 group-hover/btn:bg-white/25 text-primary group-hover/btn:text-white text-[10px] font-extrabold px-1.5 py-0.5 rounded-full transition-colors">
                                    {(sub.tasks || []).length}
                                  </span>
                                </button>
                              </td>
                            </tr>
                          );
                        })
                      ) : (
                        <tr>
                          <td colSpan="9" className="py-8 text-center text-sm text-on-surface-variant font-medium">
                            {selectedSubmoduleEmployee !== "all"
                              ? `No sub-modules found for employee "${selectedSubmoduleEmployee}".`
                              : submoduleSearch.trim()
                              ? `No sub-modules matching "${submoduleSearch}".`
                              : "No sub-modules created for this project."}
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* TAB: TIME LOGS */}
          {activeTab === "logs" && (
            <div className="space-y-4">
              {/* Filters for Time Logs */}
              <div className="bg-surface-container-low/40 p-4 rounded-xl border border-outline-variant/20 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div className="flex flex-wrap items-center gap-3">
                    <span className="text-xs font-bold text-on-surface-variant uppercase tracking-wider">
                      Filter Logs:
                    </span>
                    {/* Developer Filter */}
                    <div className="relative min-w-[160px]">
                      <select
                        value={selectedDeveloper}
                        onChange={(e) => setSelectedDeveloper(e.target.value)}
                        className="w-full bg-white border border-outline-variant/30 rounded-lg py-1.5 px-3 text-xs font-semibold text-on-surface focus:outline-none focus:border-primary cursor-pointer appearance-none pr-8"
                      >
                        <option value="all">All Developers</option>
                        {uniqueDevelopers.map((dev) => (
                          <option key={dev} value={dev}>
                            {dev}
                          </option>
                        ))}
                      </select>
                      <Icon
                        name="expand_more"
                        size={16}
                        className="absolute right-2 top-1/2 -translate-y-1/2 text-on-surface-variant/60 pointer-events-none"
                      />
                    </div>
                  </div>

                  {/* Log Summary info */}
                  <div className="text-xs font-medium text-on-surface-variant flex items-center gap-3">
                    <span>
                      Showing <strong>{filteredLogs.length}</strong> of <strong>{allLogs.length}</strong> logs
                    </span>
                    <span className="h-3 w-px bg-outline-variant/30"></span>
                    <span>
                      Total Duration: <strong className="text-primary">{formatMinutes(totalLoggedMinutes)}</strong>
                    </span>
                  </div>
                </div>

                {/* Date range picker for logs */}
                <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-outline-variant/10">
                  <span className="text-xs font-bold text-on-surface-variant uppercase tracking-wider">
                    Date Range:
                  </span>
                  <DateRangePicker
                    startDate={logStartDate}
                    endDate={logEndDate}
                    onChange={({ startDate, endDate }) => {
                      setLogStartDate(startDate);
                      setLogEndDate(endDate);
                    }}
                  />
                </div>
              </div>

              {/* Logs Table */}
              <div className="border border-outline-variant/30 rounded-lg overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse min-w-[900px]">
                    <thead>
                      <tr className="bg-surface-container/40 border-b border-outline-variant/20">
                        <th className="py-2.5 px-4 text-xs font-bold text-on-surface-variant uppercase tracking-wider w-[60px]">
                          S.No.
                        </th>
                        <th className="py-2.5 px-4 text-xs font-bold text-on-surface-variant uppercase tracking-wider w-[120px]">
                          Date
                        </th>
                        <th className="py-2.5 px-4 text-xs font-bold text-on-surface-variant uppercase tracking-wider w-[140px]">
                          Developer
                        </th>
                        <th className="py-2.5 px-4 text-xs font-bold text-on-surface-variant uppercase tracking-wider w-[150px]">
                          Sub-Module
                        </th>
                        <th className="py-2.5 px-4 text-xs font-bold text-on-surface-variant uppercase tracking-wider">
                          Description
                        </th>
                        <th className="py-2.5 px-4 text-xs font-bold text-on-surface-variant uppercase tracking-wider w-[100px]">
                          Start Time
                        </th>
                        <th className="py-2.5 px-4 text-xs font-bold text-on-surface-variant uppercase tracking-wider w-[100px]">
                          End Time
                        </th>
                        <th className="py-2.5 px-4 text-xs font-bold text-on-surface-variant uppercase tracking-wider w-[100px]">
                          Duration
                        </th>
                        <th className="py-2.5 px-4 text-xs font-bold text-on-surface-variant uppercase tracking-wider w-[100px] text-center">
                          Status
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-outline-variant/20">
                      {filteredLogs.length > 0 ? (
                        filteredLogs.map((log, index) => {
                          const durationMin = calculateDuration(log.startTime, log.endTime);

                          return (
                            <tr key={log._id || log.id || index} className="hover:bg-surface-container-lowest/50 transition-colors">
                              <td className="py-2.5 px-4 text-xs font-semibold text-on-surface-variant">
                                {index + 1}
                              </td>
                              <td className="py-2.5 px-4 text-xs font-medium text-on-surface">
                                {formatDateDisplay(log.startTime)}
                              </td>
                              <td className="py-2.5 px-4 text-xs font-semibold text-on-surface">
                                <EmployeeName name={log.developer || log.employeeName} fallback="—" />
                              </td>
                              <td className="py-2.5 px-4 text-xs font-medium text-primary">
                                {log.submoduleName || log.subModuleName || "—"}
                              </td>
                              <td className="py-2.5 px-4 text-xs text-on-surface-variant max-w-[250px] truncate" title={log.description}>
                                {log.description || <span className="italic opacity-50">No description</span>}
                              </td>
                              <td className="py-2.5 px-4 text-xs font-medium text-on-surface-variant">
                                {formatTime12h(log.startTime)}
                              </td>
                              <td className="py-2.5 px-4 text-xs font-medium text-on-surface-variant">
                                {formatTime12h(log.endTime)}
                              </td>
                              <td className="py-2.5 px-4 text-xs font-bold text-primary">
                                {formatMinutes(durationMin)}
                              </td>
                              <td className="py-2.5 px-4 text-center">
                                <span className={`inline-block px-2 py-0.5 rounded text-[10px] font-bold border ${log.status === "Completed" ? "bg-emerald-50 text-emerald-700 border-emerald-200" : log.status === "In Progress" ? "bg-blue-50 text-blue-700 border-blue-200" : "bg-slate-50 text-slate-600 border-slate-200"}`}>
                                  {log.status || "Completed"}
                                </span>
                              </td>
                            </tr>
                          );
                        })
                      ) : (
                        <tr>
                          <td colSpan="9" className="py-8 text-center text-sm text-on-surface-variant font-medium">
                            No time logs found matching the selected filters.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* TAB: URLS / LINKS */}
          {activeTab === "urls" && (
            <div className="space-y-4">
              <div className="border border-outline-variant/30 rounded-lg overflow-hidden">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-surface-container/40 border-b border-outline-variant/20">
                      <th className="py-2.5 px-4 text-xs font-bold text-on-surface-variant uppercase tracking-wider w-[60px]">
                        S.No.
                      </th>
                      <th className="py-2.5 px-4 text-xs font-bold text-on-surface-variant uppercase tracking-wider">
                        Link Name
                      </th>
                      <th className="py-2.5 px-4 text-xs font-bold text-on-surface-variant uppercase tracking-wider">
                        URL
                      </th>
                      <th className="py-2.5 px-4 text-xs font-bold text-on-surface-variant uppercase tracking-wider">
                        Description
                      </th>
                      <th className="py-2.5 px-4 text-xs font-bold text-on-surface-variant uppercase tracking-wider w-[120px]">
                        Uploaded By
                      </th>
                      <th className="py-2.5 px-4 text-xs font-bold text-on-surface-variant uppercase tracking-wider w-[120px]">
                        Date
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-outline-variant/20">
                    {(() => {
                      const displayLinks = (Array.isArray(project.urls) && project.urls.length > 0)
                        ? project.urls
                        : (Array.isArray(project.links) ? project.links : []);
                      return displayLinks && displayLinks.length > 0 ? (
                        displayLinks.map((link, index) => (
                          <tr key={link.id || link._id || index} className="hover:bg-surface-container-lowest/50 transition-colors">
                            <td className="py-2.5 px-4 text-xs font-semibold text-on-surface-variant">
                              {index + 1}
                            </td>
                            <td className="py-2.5 px-4 font-semibold text-on-surface text-xs">
                              {link.name}
                            </td>
                            <td className="py-2.5 px-4 text-xs font-medium text-primary">
                              <a
                                href={link.url?.startsWith("http") ? link.url : `https://${link.url}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="hover:underline flex items-center gap-1"
                              >
                                {link.url}
                                <Icon name="open_in_new" size={12} />
                              </a>
                            </td>
                            <td className="py-2.5 px-4 text-xs text-on-surface-variant">
                              {link.description || "—"}
                            </td>
                            <td className="py-2.5 px-4 text-xs text-on-surface-variant">
                              <span className={`inline-block px-2.5 py-0.5 rounded text-[10px] font-bold border ${link.uploadedBy === "Manager"
                                ? "bg-purple-50 border-purple-200 text-purple-700"
                                : "bg-blue-50 border-blue-200 text-blue-700"
                                }`}>
                                {link.uploadedBy || "Manager"}
                              </span>
                            </td>
                            <td className="py-2.5 px-4 text-xs text-on-surface-variant">
                              {link.date ? formatDateOnly(link.date) : "—"}
                            </td>
                          </tr>
                        ))
                      ) : (
                        <tr>
                          <td colSpan="6" className="py-8 text-center text-sm text-on-surface-variant font-medium">
                            No URLs or links added for this project.
                          </td>
                        </tr>
                      );
                    })()}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* TAB: DEADLINE EXTENSIONS */}
          {activeTab === "extensions" && (
            <div className="space-y-4">
              <div className="border border-outline-variant/30 rounded-lg overflow-hidden">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-surface-container/40 border-b border-outline-variant/20">
                      <th className="py-2.5 px-4 text-xs font-bold text-on-surface-variant uppercase tracking-wider w-[60px]">
                        S.No.
                      </th>
                      <th className="py-2.5 px-4 text-xs font-bold text-on-surface-variant uppercase tracking-wider">
                        Requested By
                      </th>
                      <th className="py-2.5 px-4 text-xs font-bold text-on-surface-variant uppercase tracking-wider">
                        Reason
                      </th>
                      <th className="py-2.5 px-4 text-xs font-bold text-on-surface-variant uppercase tracking-wider">
                        Extension Date
                      </th>
                      <th className="py-2.5 px-4 text-xs font-bold text-on-surface-variant uppercase tracking-wider text-center">
                        Status
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-outline-variant/20">
                    {project.deadlineExtensions && project.deadlineExtensions.length > 0 ? (
                      project.deadlineExtensions.map((ext, index) => (
                        <tr key={ext.id || ext._id || index} className="hover:bg-surface-container-lowest/50 transition-colors">
                          <td className="py-2.5 px-4 text-xs font-semibold text-on-surface-variant">
                            {index + 1}
                          </td>
                          <td className="py-2.5 px-4 font-semibold text-on-surface text-xs">
                            {ext.requestedBy || (ext.extendedTo ? "Admin" : "Developer")}
                          </td>
                          <td className="py-2.5 px-4 text-xs text-on-surface-variant">
                            {ext.reason || "—"}
                          </td>
                          <td className="py-2.5 px-4 text-xs font-medium text-primary">
                            {ext.extendedTo ? formatDateOnly(ext.extendedTo) : (ext.extensionDate ? formatDateOnly(ext.extensionDate) : "—")}
                          </td>
                          <td className="py-2.5 px-4 text-center">
                            <span className={`inline-block px-2.5 py-0.5 rounded-full text-xs font-bold border ${(ext.status === "Approved" || (!ext.status && ext.extendedTo)) ? "bg-emerald-50 text-emerald-700 border-emerald-200" : ext.status === "Rejected" ? "bg-rose-50 text-rose-700 border-rose-200" : "bg-amber-50 text-amber-700 border-amber-200"}`}>
                              {ext.status || (ext.extendedTo ? "Approved" : "Pending")}
                            </span>
                          </td>
                        </tr>
                      ))
                    ) : (
                      <tr>
                        <td colSpan="5" className="py-8 text-center text-sm text-on-surface-variant font-medium">
                          No deadline extensions requested for this project.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Submodule Tasks Popup Modal */}
      {selectedTasksSubmodule && (
        <div
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6 animate-fade-in"
          onClick={() => {
            setSelectedTasksSubmodule(null);
            setTaskModalSearch("");
            setTaskModalStatusFilter("all");
          }}
        >
          <div
            className="bg-white rounded-2xl shadow-2xl border border-outline-variant/30 max-w-4xl w-full max-h-[90vh] flex flex-col overflow-hidden animate-scale-up"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="px-6 py-4 border-b border-outline-variant/20 flex items-center justify-between bg-surface-container/20">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center flex-shrink-0">
                  <Icon name="assignment" size={22} />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="text-base sm:text-lg font-bold text-on-surface truncate">
                      {selectedTasksSubmodule.name || selectedTasksSubmodule.subModule}
                    </h3>
                    <span
                      className={`inline-block px-2.5 py-0.5 rounded-full text-xs font-bold border ${
                        selectedTasksSubmodule.status === "Completed"
                          ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                          : selectedTasksSubmodule.status === "In Progress"
                          ? "bg-blue-50 text-blue-700 border-blue-200"
                          : selectedTasksSubmodule.status === "Pending"
                          ? "bg-orange-50 text-orange-700 border-orange-200"
                          : "bg-slate-50 text-slate-600 border-slate-200"
                      }`}
                    >
                      {selectedTasksSubmodule.status || "Not Started"}
                    </span>
                  </div>
                  <div className="flex items-center gap-3 text-xs text-on-surface-variant mt-0.5 flex-wrap">
                    {selectedTasksSubmodule.moduleName && (
                      <span className="font-semibold text-primary">
                        Module: {selectedTasksSubmodule.moduleName}
                      </span>
                    )}
                    <span>•</span>
                    <span className="inline-flex items-center gap-1">
                      Dev: <EmployeeName name={selectedTasksSubmodule.developer || selectedTasksSubmodule.assignedEmployee} className="font-semibold text-on-surface" />
                    </span>
                    <span>•</span>
                    <span>
                      Est: <strong className="text-on-surface">{calculateSubmoduleTimeFromTasks(selectedTasksSubmodule.tasks, selectedTasksSubmodule.totalHours, selectedTasksSubmodule.timeType).displayStr}</strong>
                    </span>
                    <span>•</span>
                    <span>
                      Actual: <strong className="text-emerald-700 font-bold">{getSubmoduleActualTime(selectedTasksSubmodule)}</strong>
                    </span>
                    {isLoadingTaskModal && (
                      <span className="inline-flex items-center gap-1 text-[11px] text-primary font-semibold ml-1">
                        <Icon name="sync" size={12} className="animate-spin" />
                        <span>Updating actual time...</span>
                      </span>
                    )}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2 flex-shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    const modId = selectedTasksSubmodule.moduleId;
                    const subId = selectedTasksSubmodule.id || selectedTasksSubmodule._id;
                    setSelectedTasksSubmodule(null);
                    setTaskModalSearch("");
                    setTaskModalStatusFilter("all");
                    navigate(`/admin/projects/${projectId}/modules/${modId}/submodules/${subId}`);
                  }}
                  className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 bg-primary text-white rounded-lg text-xs font-bold hover:brightness-110 active:scale-[0.98] transition-all shadow-xs cursor-pointer"
                  title="Open Full Task Manager"
                >
                  <Icon name="open_in_new" size={14} />
                  <span>Task Manager</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedTasksSubmodule(null);
                    setTaskModalSearch("");
                    setTaskModalStatusFilter("all");
                  }}
                  className="p-1.5 text-on-surface-variant hover:text-on-surface hover:bg-surface-container rounded-lg transition-colors cursor-pointer"
                  title="Close modal"
                >
                  <Icon name="close" size={20} />
                </button>
              </div>
            </div>

            {/* Quick Status Bar & Ongoing Alert */}
            <div className="px-6 py-3 bg-surface-container-low/50 border-b border-outline-variant/15 flex flex-wrap items-center justify-between gap-3">
              {/* Filter Pills */}
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setTaskModalStatusFilter("all")}
                  className={`px-3 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                    taskModalStatusFilter === "all"
                      ? "bg-on-surface text-surface shadow-xs"
                      : "bg-surface hover:bg-surface-container text-on-surface-variant border border-outline-variant/30"
                  }`}
                >
                  All ({modalTaskStats.total})
                </button>

                <button
                  type="button"
                  onClick={() => setTaskModalStatusFilter("In Progress")}
                  className={`px-3 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                    taskModalStatusFilter === "In Progress" || taskModalStatusFilter === "inprogress"
                      ? "bg-blue-600 text-white shadow-xs"
                      : modalTaskStats.inProgress > 0
                      ? "bg-blue-50 text-blue-700 border border-blue-200 hover:bg-blue-100"
                      : "bg-surface hover:bg-surface-container text-on-surface-variant border border-outline-variant/30"
                  }`}
                >
                  {modalTaskStats.inProgress > 0 && (
                    <span className="w-2 h-2 rounded-full bg-blue-500 animate-pulse" />
                  )}
                  <span>In Progress ({modalTaskStats.inProgress})</span>
                </button>

                <button
                  type="button"
                  onClick={() => setTaskModalStatusFilter("Pending")}
                  className={`px-3 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                    taskModalStatusFilter === "Pending"
                      ? "bg-orange-600 text-white shadow-xs"
                      : "bg-surface hover:bg-surface-container text-on-surface-variant border border-outline-variant/30"
                  }`}
                >
                  Pending ({modalTaskStats.pending})
                </button>

                <button
                  type="button"
                  onClick={() => setTaskModalStatusFilter("Not Started")}
                  className={`px-3 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                    taskModalStatusFilter === "Not Started"
                      ? "bg-slate-700 text-white shadow-xs"
                      : "bg-surface hover:bg-surface-container text-on-surface-variant border border-outline-variant/30"
                  }`}
                >
                  Not Started ({modalTaskStats.notStarted})
                </button>

                <button
                  type="button"
                  onClick={() => setTaskModalStatusFilter("Completed")}
                  className={`px-3 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                    taskModalStatusFilter === "Completed"
                      ? "bg-emerald-600 text-white shadow-xs"
                      : "bg-surface hover:bg-surface-container text-on-surface-variant border border-outline-variant/30"
                  }`}
                >
                  Completed ({modalTaskStats.completed})
                </button>
              </div>

              {/* Search input in modal */}
              <div className="relative w-full sm:w-56">
                <span className="absolute inset-y-0 left-0 flex items-center pl-2.5 pointer-events-none text-on-surface-variant/60">
                  <Icon name="search" size={14} />
                </span>
                <input
                  type="text"
                  placeholder="Search tasks..."
                  value={taskModalSearch}
                  onChange={(e) => setTaskModalSearch(e.target.value)}
                  className="w-full text-xs pl-8 pr-3 py-1 bg-surface border border-outline-variant/40 rounded-lg text-on-surface placeholder:text-on-surface-variant/40 focus:outline-none focus:border-primary"
                />
              </div>
            </div>

            {/* In Progress Tasks Banner (if any task is currently in progress) */}
            {modalTaskStats.inProgress > 0 && taskModalStatusFilter === "all" && (
              <div className="mx-6 mt-4 p-3 bg-blue-50/90 border border-blue-200/80 rounded-xl flex items-center justify-between gap-3 shadow-xs">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-8 h-8 rounded-lg bg-blue-600 text-white flex items-center justify-center flex-shrink-0 animate-pulse">
                    <Icon name="timer" size={18} />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-extrabold uppercase tracking-wider text-blue-900">
                        ⚡ Active / In Progress Tasks ({modalTaskStats.inProgress})
                      </span>
                      <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-bold bg-blue-200 text-blue-800">
                        <span className="w-1.5 h-1.5 rounded-full bg-blue-600 animate-ping" />
                        In Progress
                      </span>
                    </div>
                    <p className="text-xs text-blue-800 font-medium truncate mt-0.5">
                      {modalSubmoduleTasks
                        .filter((t) => t.isInProgress)
                        .map((t) => `${t.name || t.taskName || "Task"} (${t.developer || t.assignedEmployee || "Dev"})`)
                        .join(" • ")}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setTaskModalStatusFilter("In Progress")}
                  className="text-xs font-bold text-blue-700 hover:text-blue-900 underline whitespace-nowrap cursor-pointer"
                >
                  View In Progress Only
                </button>
              </div>
            )}

            {/* Tasks List */}
            <div className="p-6 overflow-y-auto flex-1 divide-y divide-outline-variant/15 space-y-3">
              {filteredModalTasks.length > 0 ? (
                filteredModalTasks.map((t, tIdx) => {
                  const isInProgress = t.isInProgress;
                  let badge = "bg-slate-50 text-slate-700 border-slate-200";
                  if (t.status === "Completed") badge = "bg-emerald-50 text-emerald-700 border-emerald-200";
                  else if (t.status === "In Progress" || isInProgress) badge = "bg-blue-50 text-blue-700 border-blue-200";
                  else if (t.status === "Pending") badge = "bg-orange-50 text-orange-700 border-orange-200";

                  return (
                    <div
                      key={t.id || t._id || tIdx}
                      className={`p-4 rounded-xl transition-all border ${
                        isInProgress
                          ? "bg-blue-50/30 border-blue-300 shadow-sm ring-1 ring-blue-200"
                          : "bg-surface hover:bg-surface-container-low border-outline-variant/30"
                      }`}
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-xs font-bold text-on-surface-variant">#{tIdx + 1}</span>
                            <h4 className="text-sm font-bold text-on-surface leading-tight">
                              {t.name || t.taskName}
                            </h4>
                            {t.type && (
                              <span className="text-[10px] font-bold uppercase tracking-wider bg-surface-container px-2 py-0.5 rounded text-on-surface-variant">
                                {t.type}
                              </span>
                            )}
                            {isInProgress && (
                              <span className="inline-flex items-center gap-1 text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-full bg-blue-100 text-blue-800 border border-blue-300 animate-pulse">
                                <span className="w-1.5 h-1.5 rounded-full bg-blue-600" />
                                In Progress
                              </span>
                            )}
                          </div>

                          {t.description && (
                            <p className="text-xs text-on-surface-variant mt-1.5 line-clamp-2 leading-relaxed">
                              {t.description}
                            </p>
                          )}

                          {/* Task details metadata row */}
                          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 mt-2.5 text-xs text-on-surface-variant">
                            <div className="flex items-center gap-1.5">
                              <Icon name="person" size={14} className="text-primary/70" />
                              <span className="inline-flex items-center gap-1">
                                Dev: <EmployeeName name={t.completedByName || t.completedBy || t.developer || t.assignedEmployee || t.latestActiveLog?.employeeName || selectedTasksSubmodule?.developer || selectedTasksSubmodule?.assignedEmployee} className="font-semibold text-on-surface" />
                              </span>
                            </div>

                            <div className="flex items-center gap-1.5">
                              <Icon name="schedule" size={14} className="text-primary/70" />
                              <span>
                                Est: <strong className="text-on-surface font-semibold">{t.estimatedFormatted}</strong>
                              </span>
                            </div>

                            <div className="flex items-center gap-1.5">
                              <Icon name="timer" size={14} className="text-emerald-600" />
                              <span>
                                Actual: <strong className="text-emerald-700 font-bold">{t.actualFormatted}</strong>
                              </span>
                            </div>

                            {t.createdAt && (
                              <div className="flex items-center gap-1.5 text-on-surface-variant/70">
                                <Icon name="date_range" size={13} />
                                <span>{formatDateOnly(t.createdAt)}</span>
                              </div>
                            )}

                            {t.requireCompletionLink && t.requireCompletionLink !== "No" && (
                              (t.requireCompletionLink === "Grouped" || t.taskGroupId) ? (
                                <span className="inline-flex items-center gap-1 text-[10px] font-bold px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-800 border border-indigo-200" title={t.groupTitle || 'Grouped Task'}>
                                  <Icon name="link" size={12} />
                                  {t.groupTitle ? `${t.groupTitle} (Shared Link)` : 'Shared Link'}
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200">
                                  <Icon name="link" size={12} />
                                  Requires Link
                                </span>
                              )
                            )}
                          </div>
                        </div>

                        {/* Status badge */}
                        <div className="flex flex-col items-end gap-1.5 flex-shrink-0">
                          <span className={`inline-block px-3 py-1 rounded-full text-xs font-bold border ${badge}`}>
                            {t.status || "Not Started"}
                          </span>

                          {isInProgress && t.hasActiveTimer && (
                            <span className="text-[10px] font-bold text-blue-700 flex items-center gap-1">
                              <span className="w-1.5 h-1.5 rounded-full bg-blue-600 animate-ping" />
                              Timer Active
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })
              ) : (
                <div className="py-12 text-center">
                  <div className="w-12 h-12 rounded-full bg-surface-container flex items-center justify-center mx-auto text-on-surface-variant/50 mb-2">
                    <Icon name="assignment" size={24} />
                  </div>
                  <p className="text-sm font-semibold text-on-surface">No tasks found</p>
                  <p className="text-xs text-on-surface-variant mt-0.5">
                    {taskModalSearch.trim() || taskModalStatusFilter !== "all"
                      ? "No tasks match your current filter or search criteria."
                      : "This submodule has no tasks created yet."}
                  </p>
                </div>
              )}
            </div>

            {/* Modal Footer */}
            <div className="px-6 py-3.5 border-t border-outline-variant/20 bg-surface-container/10 flex items-center justify-between gap-3">
              <div className="text-xs text-on-surface-variant font-medium">
                Showing <strong className="text-on-surface">{filteredModalTasks.length}</strong> of {modalSubmoduleTasks.length} tasks
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const modId = selectedTasksSubmodule.moduleId;
                    const subId = selectedTasksSubmodule.id || selectedTasksSubmodule._id;
                    setSelectedTasksSubmodule(null);
                    setTaskModalSearch("");
                    setTaskModalStatusFilter("all");
                    navigate(`/admin/projects/${projectId}/modules/${modId}/submodules/${subId}`);
                  }}
                  className="sm:hidden px-3 py-1.5 bg-primary text-white rounded-lg text-xs font-bold hover:brightness-110 active:scale-[0.98] transition-all cursor-pointer"
                >
                  Task Manager
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedTasksSubmodule(null);
                    setTaskModalSearch("");
                    setTaskModalStatusFilter("all");
                  }}
                  className="px-4 py-1.5 bg-surface-container hover:bg-surface-container-high text-on-surface rounded-lg text-xs font-bold transition-all cursor-pointer"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default ViewProject;
