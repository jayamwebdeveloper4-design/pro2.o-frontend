import Icon from '../../../../components/Icon';
import React, { useState, useEffect } from "react";

import { useParams, useNavigate } from "react-router-dom";

import { useSelector } from "react-redux";

import { useToast } from "../../../../context/ToastContext";

import { formatDisplayDate, formatDateOnly } from "../../../../utils/dateFormatter";

import { getProjectById, updateProject, calculateSubmoduleTimeFromTasks, calculateEndDateFromStartAndHours } from "../../../../api/projectService";

import { getHolidays } from "../../../../api/holidayService";

import { getTodos } from "../../../../api/todoService";

import DateRangePicker from "../../../../components/DateRangePicker";

const calcHours = (start, end) => {
  if (!start || !end) return 0;
  const s = new Date(start);
  const e = new Date(end);
  if (isNaN(s.getTime()) || isNaN(e.getTime()) || e < s) return 0;
  const days = Math.ceil((e.getTime() - s.getTime()) / (1000 * 60 * 60 * 24)) + 1;
  return days * 8;
};


const ViewMyProject = () => {
  const { projectId } = useParams();
  const navigate = useNavigate();
  const toast = useToast();

  const [project, setProject] = useState(null);
  const [submodules, setSubmodules] = useState([]);
  const [tasks, setTasks] = useState([]);
  const [activeTab, setActiveTab] = useState("modules"); // "modules" | "submodules" | "team" | "documents" | "urls"
  const [logStartDate, setLogStartDate] = useState("");
  const [logEndDate, setLogEndDate] = useState("");
  const [holidays, setHolidays] = useState([]);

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

  // Doc Upload Modal state
  const [isDocModalOpen, setIsDocModalOpen] = useState(false);
  const [selectedFile, setSelectedFile] = useState(null);
  const [docName, setDocName] = useState("");

  // Link Add/Edit Modal state
  const [isLinkModalOpen, setIsLinkModalOpen] = useState(false);
  const [editingLink, setEditingLink] = useState(null);
  const [linkName, setLinkName] = useState("");
  const [linkUrl, setLinkUrl] = useState("");
  const [linkDesc, setLinkDesc] = useState("");

  // Checklist Modal state
  const [isChecklistModalOpen, setIsChecklistModalOpen] = useState(false);
  const [selectedLinkType, setSelectedLinkType] = useState("Other"); // "Live" | "Demo" | "Other"
  const [todos, setTodos] = useState([]);

  useEffect(() => {
    const fetchTodosData = async () => {
      try {
        const res = await getTodos();
        if (res && res.success) {
          setTodos(res.todos || []);
        }
      } catch (err) {
        console.error("Error fetching todos:", err);
      }
    };
    fetchTodosData();
  }, []);
  const employee = useSelector((state) => state.auth.user);
  const loggedInEmployeeName = employee?.name || "Employee";

  const fetchProjectDetails = async () => {
    try {
      const res = await getProjectById(projectId);
      if (res && res.success && res.project) {
        const found = res.project;
        const resolvedUrls = (Array.isArray(found.urls) && found.urls.length > 0)
          ? found.urls
          : (Array.isArray(found.links) ? found.links : []);
        const resolvedDocs = (Array.isArray(found.documents) && found.documents.length > 0)
          ? found.documents
          : (Array.isArray(found.uploadFiles) ? found.uploadFiles : []);

        // Migrate document/url records to have default uploadedBy: "Manager" if missing
        found.documents = resolvedDocs.map(doc => ({
          uploadedBy: doc.uploadedBy || "Manager",
          ...doc
        }));
        found.uploadFiles = found.documents;

        found.urls = resolvedUrls.map(url => ({
          uploadedBy: url.uploadedBy || "Manager",
          ...url
        }));
        found.links = found.urls;

        setProject(found);

        // Gather submodules, tasks, and time logs
        const allSubmodules = [];
        const allTasks = [];
        const projectLogs = [];

        if (found.modules) {
          found.modules.forEach(mod => {
            const subs = mod.submodules || mod.subModules || [];
            subs.forEach(sub => {
              allSubmodules.push({
                ...sub,
                moduleId: mod.id || mod._id,
                moduleName: mod.name || mod.moduleName,
                moduleTimeType: mod.timeType || (mod.totalMin ? "Minutes based" : "Hours based"),
                moduleTotalMin: mod.totalMin || ""
              });
              if (sub.tasks) {
                sub.tasks.forEach(t => {
                  allTasks.push({
                    ...t,
                    submoduleId: sub.id || sub._id,
                    submoduleName: sub.name || sub.subModule,
                    projectId: found.id || found._id
                  });
                });
              }
              const subLogs = sub.timeLogs || sub.logs || [];
              subLogs.forEach(tl => {
                projectLogs.push({
                  ...tl,
                  submoduleId: sub.id || sub._id,
                  submoduleName: sub.name || sub.subModule,
                  projectId: found.id || found._id
                });
              });
            });
          });
        }
        found.allLogs = projectLogs;
        setProject(found);
        setSubmodules(allSubmodules);
        setTasks(allTasks);
      } else {
        toast.error("Project not found");
        navigate("/employees/my-project");
      }
    } catch (e) {
      console.error("Error loading project:", e);
      toast.error("Failed to load project details from server");
    }
  };

  useEffect(() => {
    fetchProjectDetails();
  }, [projectId]);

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

  // Add Document handler
  const handleAddDocument = async (e) => {
    e.preventDefault();
    if (!selectedFile) {
      toast.error("Please select a file to upload");
      return;
    }

    const fileReaderPromise = new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(reader.result);
      reader.onerror = (error) => reject(error);
      reader.readAsDataURL(selectedFile);
    });

    try {
      const base64String = await fileReaderPromise;
      const displayName = docName.trim() || selectedFile.name;

      const newDoc = {
        id: Date.now(),
        name: displayName,
        size: `${(selectedFile.size / (1024 * 1024)).toFixed(1)} MB`,
        date: new Date().toISOString().split("T")[0],
        uploadedBy: `Employee (${loggedInEmployeeName})`,
        fileData: base64String,
        url: ""
      };

      const updatedDocuments = [...(project.documents || []), newDoc];
      const updatedProject = { ...project, documents: updatedDocuments, uploadFiles: updatedDocuments };

      const res = await updateProject(project.id || project._id, updatedProject);
      if (res && res.success) {
        toast.success("Document uploaded successfully");
        fetchProjectDetails();
      }
    } catch (err) {
      console.error(err);
      toast.error("Failed to upload document");
    }

    setDocName("");
    setSelectedFile(null);
    setIsDocModalOpen(false);
  };

  // Delete Document handler
  const handleDeleteDocument = async (docId) => {
    const updatedDocuments = (project.documents || []).filter((doc) => String(doc.id || doc._id) !== String(docId));
    const updatedProject = { ...project, documents: updatedDocuments, uploadFiles: updatedDocuments };

    try {
      const res = await updateProject(project.id || project._id, updatedProject);
      if (res && res.success) {
        toast.success("Document deleted successfully");
        fetchProjectDetails();
      }
    } catch (err) {
      console.error(err);
      toast.error("Failed to delete document");
    }
  };

  // Add or Edit Link handler
  const handleAddOrEditLink = async (e) => {
    e.preventDefault();
    if (!linkName.trim() || !linkUrl.trim()) {
      toast.error("Please enter both link name and URL");
      return;
    }

    let updatedUrls;
    if (editingLink) {
      updatedUrls = (project.urls || []).map((link) => {
        if (link.id === editingLink.id) {
          return {
            ...link,
            name: linkName.trim(),
            url: linkUrl.trim(),
            description: linkDesc.trim(),
          };
        }
        return link;
      });
    } else {
      const newLink = {
        id: Date.now(),
        name: linkName.trim(),
        url: linkUrl.trim(),
        description: linkDesc.trim(),
        date: new Date().toISOString().split("T")[0],
        uploadedBy: `Employee (${loggedInEmployeeName})`
      };
      updatedUrls = [...(project.urls || []), newLink];
    }

    const updatedProject = { ...project, urls: updatedUrls, links: updatedUrls };

    try {
      const res = await updateProject(project.id || project._id, updatedProject);
      if (res && res.success) {
        toast.success(editingLink ? "Link updated successfully" : "Link added successfully");
        fetchProjectDetails();
      }
    } catch (err) {
      console.error(err);
      toast.error("Failed to save link");
    }

    setLinkName("");
    setLinkUrl("");
    setLinkDesc("");
    setEditingLink(null);
    setIsLinkModalOpen(false);
  };

  // Edit Link start trigger
  const handleStartEditLink = (link) => {
    setEditingLink(link);
    setLinkName(link.name);
    setLinkUrl(link.url);
    setLinkDesc(link.description || "");
    setIsLinkModalOpen(true);
  };

  // Delete Link handler
  const handleDeleteLink = async (linkId) => {
    const updatedUrls = (project.urls || []).filter((link) => String(link.id || link._id) !== String(linkId));
    const updatedProject = { ...project, urls: updatedUrls, links: updatedUrls };

    try {
      const res = await updateProject(project.id || project._id, updatedProject);
      if (res && res.success) {
        toast.success("Link deleted successfully");
        fetchProjectDetails();
      }
    } catch (err) {
      console.error(err);
      toast.error("Failed to delete link");
    }
  };



  // ── Gather time logs for this project ───────────────────────────────────────
  const projectLogs = project?.allLogs || [];

  const isEmployeeMatch = (log) => {
    if (!employee) return false;
    const logDev = (log.developer || log.employeeName || "").trim().toLowerCase();
    const empName = (loggedInEmployeeName || employee.name || "").trim().toLowerCase();
    if (logDev && empName && logDev === empName) return true;

    const logEmail = (log.employeeEmail || "").trim().toLowerCase();
    const empEmail = (employee.email || "").trim().toLowerCase();
    if (logEmail && empEmail && logEmail === empEmail) return true;

    const logEmpId = String(log.employeeId || "").trim();
    const empId = String(employee.id || employee._id || "").trim();
    if (logEmpId && empId && logEmpId === empId) return true;

    return false;
  };

  const rawEmployeeLogs = projectLogs.filter(isEmployeeMatch);

  const filteredEmployeeLogs = rawEmployeeLogs.filter(log => {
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

  const allEmployeeLogs = [...filteredEmployeeLogs].sort((a, b) => {
    const timeA = getLogSortTime(a);
    const timeB = getLogSortTime(b);
    if (timeA !== timeB) {
      return timeA - timeB;
    }
    const createdAtA = a.createdAt ? new Date(a.createdAt).getTime() : 0;
    const createdAtB = b.createdAt ? new Date(b.createdAt).getTime() : 0;
    if (createdAtA !== createdAtB) {
      return createdAtA - createdAtB;
    }
    const dateA = a.startTime ? new Date(a.startTime).getTime() : (a.date ? new Date(a.date).getTime() : 0);
    const dateB = b.startTime ? new Date(b.startTime).getTime() : (b.date ? new Date(b.date).getTime() : 0);
    return dateA - dateB;
  });

  function getLogMinutes(start, end) {
    if (!start || !end) return 0;
    const startDate = new Date(start);
    const endDate = new Date(end);
    const diffMs = endDate - startDate;
    if (isNaN(diffMs) || diffMs <= 0) return 0;
    startDate.setSeconds(0, 0);
    endDate.setSeconds(0, 0);
    const minuteDiff = Math.round((endDate - startDate) / 60000);
    return Math.max(1, minuteDiff);
  }

  let totalMinutes = 0;
  allEmployeeLogs.forEach(log => {
    if (log.startTime && log.endTime) {
      totalMinutes += getLogMinutes(log.startTime, log.endTime);
    }
  });

  const formatTotalTime = (totalMins) => {
    if (!totalMins || totalMins <= 0) return "00:00 hrs";
    const hours = Math.floor(totalMins / 60);
    const mins = Math.floor(totalMins % 60);
    const hh = String(hours).padStart(2, "0");
    const mm = String(mins).padStart(2, "0");
    return `${hh}:${mm} hrs`;
  };

  const calculateDuration = (start, end) => {
    if (!start || !end) return "—";
    const diffMs = new Date(end) - new Date(start);
    if (isNaN(diffMs) || diffMs < 0) return "—";

    const diffMins = getLogMinutes(start, end);
    if (diffMins <= 0) return "—";
    const hours = Math.floor(diffMins / 60);
    const mins = Math.floor(diffMins % 60);
    const hh = String(hours).padStart(2, "0");
    const mm = String(mins).padStart(2, "0");
    return `${hh}:${mm} hrs`;
  };

  function getSubmoduleActualTime(sub) {
    const logs = (sub?.timeLogs || sub?.logs || []).filter(isEmployeeMatch);
    if (logs.length === 0) return "00:00 hrs";

    let totalMins = 0;

    logs.forEach((log) => {
      if (log.startTime && log.endTime) {
        totalMins += getLogMinutes(log.startTime, log.endTime);
      }
    });

    if (totalMins === 0) return "00:00 hrs";

    const hours = Math.floor(totalMins / 60);
    const mins = Math.floor(totalMins % 60);
    const hh = String(hours).padStart(2, "0");
    const mm = String(mins).padStart(2, "0");
    return `${hh}:${mm} hrs`;
  }

  function getProjectActualMinutes() {
    let totalMins = 0;
    const pLogs = (typeof projectLogs !== "undefined" ? projectLogs : project?.allLogs) || [];
    const empLogs = pLogs.filter(isEmployeeMatch);

    empLogs.forEach((log) => {
      if (log.startTime && log.endTime) {
        totalMins += getLogMinutes(log.startTime, log.endTime);
      }
    });

    return totalMins;
  }

  function getProjectActualTimeDisplay() {
    let totalMins = getProjectActualMinutes();

    if (totalMins === 0) return "00:00 hrs";

    const hours = Math.floor(totalMins / 60);
    const mins = Math.floor(totalMins % 60);
    const hh = String(hours).padStart(2, "0");
    const mm = String(mins).padStart(2, "0");
    return `${hh}:${mm} hrs`;
  }

  // Calculate Actual Project Start Date/Time for logged-in employee (earliest timelog start date)
  const getActualProjectStartDate = () => {
    const logs = (projectLogs || []).filter(isEmployeeMatch);
    const validStartDates = [];

    logs.forEach((log) => {
      if (log.startTime) {
        const d = new Date(log.startTime);
        if (!isNaN(d.getTime())) validStartDates.push(d);
      }
    });

    if (validStartDates.length === 0) return null;
    const minTimestamp = Math.min(...validStartDates.map((d) => d.getTime()));
    return new Date(minTimestamp);
  };

  // Calculate Actual Project End Date/Time for logged-in employee (only when all modules, submodules, and tasks are fully completed)
  const isEmployeeProjectFullyCompleted = () => {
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

    if (submodules && submodules.length > 0) {
      const anyIncompleteSub = submodules.some((s) => s.status !== "Completed");
      if (anyIncompleteSub) return false;
    }

    return totalItemsCount > 0 || project?.status === "Completed" || project?.projectStatus === "Completed";
  };

  const getActualProjectEndDate = () => {
    if (!isEmployeeProjectFullyCompleted()) {
      return null;
    }

    const logs = (projectLogs || []).filter(isEmployeeMatch);
    const validEndDates = [];

    logs.forEach((log) => {
      if (log.endTime) {
        const d = new Date(log.endTime);
        if (!isNaN(d.getTime())) validEndDates.push(d);
      }
    });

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

  const totalModulesCount = project.modules?.length || 0;
  const completedModulesCount = project.modules
    ? project.modules.filter((mod) => {
      const modSubs = submodules.filter(s => s.moduleId === mod.id);
      if (modSubs.length > 0) {
        return modSubs.every(s => s.status === "Completed");
      }
      return mod.status === "Completed";
    }).length
    : 0;

  const totalEstimatedHours = project.totalEstimatedHours || (project.totalHours ? parseFloat(String(project.totalHours).replace(/[^0-9.]/g, '')) : 0);

  const getAutoProjectStartDate = () => {
    if (project.startDate) return project.startDate;
    if (actStartDate) return actStartDate;
    return null;
  };

  const getAutoProjectEndDate = () => {
    if (!isEmployeeProjectFullyCompleted()) {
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

  const renderTimeline = (start, end, subItem = null) => {
    if (subItem && (subItem.timeType === "Hours based" || (!start && subItem.totalHours))) {
      const h = parseFloat(subItem.totalHours || subItem.estimatedHours);
      if (!isNaN(h) && h > 0) {
        const d = parseFloat((h / 8).toFixed(2));
        return (
          <span className="text-sm font-medium whitespace-nowrap">
            {h} hrs / {d} day{d !== 1 ? "s" : ""}
          </span>
        );
      }
      if (subItem.totalHours || subItem.estimatedHours) {
        return <span className="text-sm font-medium whitespace-nowrap">{subItem.totalHours || subItem.estimatedHours} hrs</span>;
      }
    }

    if (!start || !end) return "—";

    const startClean = start.trim();
    const endClean = end.trim();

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

  const formatDateShort = (timeStr, fallback = "—") => {
    if (!timeStr) return fallback;
    const dateObj = new Date(timeStr);
    if (isNaN(dateObj.getTime())) return fallback;
    return dateObj.toLocaleDateString("en-US", {
      year: "numeric",
      month: "short",
      day: "numeric",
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
            <span className="cursor-pointer hover:text-primary transition-colors" onClick={() => navigate("/employees/my-project")}>Projects</span>
            <Icon name="chevron_right" size={12} className="pointer-events-none" />
            <span className="text-on-surface-variant font-bold">Project Details</span>
          </div>
          <h2 className="text-headline-lg font-headline-lg text-on-surface">Project Details</h2>
          <p className="text-body-md text-on-surface-variant mt-1">
            View status, modules, schedules, assigned team, and log details.
          </p>
        </div>
        <div className="flex items-center gap-2.5">
          <button
            onClick={() => navigate(`/employees/manager-requests?projectId=${project.id}&openSubmit=true`, { state: { projectId: project.id, projectName: project.name, openSubmit: true } })}
            className="px-4 py-2 bg-primary text-white rounded-lg font-bold text-label-md hover:brightness-110 active:scale-[0.98] transition-all cursor-pointer shadow-sm flex items-center gap-1.5"
          >
            <Icon name="add_comment" size={18} />
            Request to Manager
          </button>
          <button
            onClick={() => navigate("/employees/my-project")}
            className="px-5 py-2 border border-outline-variant/30 text-on-surface hover:text-primary hover:border-primary/50 hover:bg-primary/5 rounded-lg font-bold text-label-md transition-colors cursor-pointer flex items-center gap-1.5 text-sm"
          >
            <Icon name="arrow_back" size={18} />
            Back to List
          </button>
        </div>
      </div>

      {/* Row 1: Project Details & Overall Metrics */}
      <div className="bg-white rounded-xl shadow-sm border border-outline-variant/30 overflow-hidden p-6 space-y-6 flex flex-col">
        <div className="flex flex-col md:flex-row gap-6 items-start">
          {/* Project Image */}
          <div className="w-full md:w-60 h-44 relative overflow-hidden bg-surface-container rounded-lg border border-outline-variant/20 flex-shrink-0">
            <img
              src={project.image || "https://images.unsplash.com/photo-1460925895917-afdab827c52f?w=400&auto=format&fit=crop&q=60"}
              alt={project.name}
              className="w-full h-full object-cover"
              onError={(e) => {
                e.target.onerror = null;
                e.target.src = "https://images.unsplash.com/photo-1460925895917-afdab827c52f?w=400&auto=format&fit=crop&q=60";
              }}
            />
            <span
              className={`absolute top-3 right-3 px-3 py-1 rounded-full text-xs font-bold border shadow-sm ${getStatusColor(
                project.status
              )}`}
            >
              {project.status}
            </span>
          </div>

          {/* Project Summary info */}
          <div className="flex-1 space-y-4 w-full">
            <div>
              <div className="flex flex-wrap items-center gap-2.5">
                <h3 className="text-xl font-bold text-on-surface leading-snug">{project.name}</h3>
                {project.technologies && project.technologies.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 items-center">
                    {project.technologies.map((t) => (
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
            </div>

            {/* Quick Details Grid (Excluding Budget & Client) */}
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-4 text-xs border-y border-outline-variant/10 py-3">
              <div>
                <span className="block text-[10px] font-bold uppercase text-on-surface-variant/70 tracking-wider">
                  Project Type
                </span>
                <span className="font-semibold text-on-surface mt-0.5 block">{project.type}</span>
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
                {project.description || <span className="italic opacity-60">No description provided for this project.</span>}
              </p>
            </div>
          </div>
        </div>

        {/* Overview Metrics Cards */}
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
            onClick={() => setActiveTab("modules")}
            className={`flex-1 py-3.5 px-4 text-center font-bold text-xs border-b-2 transition-all cursor-pointer whitespace-nowrap flex items-center justify-center gap-1.5 ${activeTab === "modules"
              ? "border-primary text-primary bg-primary/5"
              : "border-transparent text-on-surface-variant hover:text-on-surface hover:bg-surface-container-low"
              }`}
          >
            <Icon name="view_module" size={16} />
            Modules ({project.modules?.length || 0})
          </button>
          <button
            onClick={() => setActiveTab("submodules")}
            className={`flex-1 py-3.5 px-4 text-center font-bold text-xs border-b-2 transition-all cursor-pointer whitespace-nowrap flex items-center justify-center gap-1.5 ${activeTab === "submodules"
              ? "border-primary text-primary bg-primary/5"
              : "border-transparent text-on-surface-variant hover:text-on-surface hover:bg-surface-container-low"
              }`}
          >
            <Icon name="assignment" size={16} />
            Sub-Modules ({submodules.length})
          </button>
          <button
            onClick={() => setActiveTab("team")}
            className={`flex-1 py-3.5 px-4 text-center font-bold text-xs border-b-2 transition-all cursor-pointer whitespace-nowrap flex items-center justify-center gap-1.5 ${activeTab === "team"
              ? "border-primary text-primary bg-primary/5"
              : "border-transparent text-on-surface-variant hover:text-on-surface hover:bg-surface-container-low"
              }`}
          >
            <Icon name="group" size={16} />
            Team ({project.employees?.length || 0})
          </button>
          <button
            onClick={() => setActiveTab("logs")}
            className={`flex-1 py-3.5 px-4 text-center font-bold text-xs border-b-2 transition-all cursor-pointer whitespace-nowrap flex items-center justify-center gap-1.5 ${activeTab === "logs"
              ? "border-primary text-primary bg-primary/5"
              : "border-transparent text-on-surface-variant hover:text-on-surface hover:bg-surface-container-low"
              }`}
          >
            <Icon name="history" size={16} />
            Time Logs ({allEmployeeLogs.length})
          </button>


          <button
            onClick={() => setActiveTab("urls")}
            className={`flex-1 py-3.5 px-4 text-center font-bold text-xs border-b-2 transition-all cursor-pointer whitespace-nowrap flex items-center justify-center gap-1.5 ${activeTab === "urls"
              ? "border-primary text-primary bg-primary/5"
              : "border-transparent text-on-surface-variant hover:text-on-surface hover:bg-surface-container-low"
              }`}
          >
            <Icon name="link" size={16} />
            URLs / Links ({project.urls?.length || 0})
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
                        <th className="py-2.5 px-4 text-xs font-bold text-on-surface-variant uppercase tracking-wider w-[160px]">
                          Developer
                        </th>
                        <th className="py-2.5 px-4 text-xs font-bold text-on-surface-variant uppercase tracking-wider w-[120px]">
                          Est. Time
                        </th>
                        <th className="py-2.5 px-4 text-xs font-bold text-on-surface-variant uppercase tracking-wider w-[140px] text-center">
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
                          const moduleSubmodules = submodules.filter((s) => s.moduleId === mod.id);
                          const mTotal = moduleSubmodules.length;
                          const mCompleted = moduleSubmodules.filter((s) => s.status === "Completed").length;
                          const mProgress = mTotal > 0 ? Math.round((mCompleted / mTotal) * 100) : 0;

                          return (
                            <tr key={mod.id} className="hover:bg-surface-container-lowest/50 transition-colors">
                              <td className="py-2.5 px-4 text-sm font-semibold text-on-surface-variant w-[80px]">
                                {index + 1}
                              </td>
                              <td className="py-2.5 px-4">
                                <span className="font-semibold text-on-surface text-sm">{mod.name}</span>
                              </td>
                              <td className="py-2.5 px-4 text-xs font-medium text-on-surface-variant w-[140px]">
                                {mod.createdAt ? formatDateOnly(mod.createdAt) : <span className="text-on-surface-variant/40 italic">Not set</span>}
                              </td>
                              <td className="py-2.5 px-4 text-sm text-on-surface-variant font-medium w-[160px]">
                                {mod.developer || <span className="text-on-surface-variant/40 italic">Unassigned</span>}
                              </td>
                              <td className="py-2.5 px-4 text-xs font-bold text-primary w-[120px]">
                                {(mod.timeType === "Minutes based" || mod.timeType === "Minutes") && mod.totalMin ? (
                                  <span>{mod.totalMin} {String(mod.totalMin).includes("min") ? "" : "min"}</span>
                                ) : mod.totalHours ? (
                                  <span>{mod.totalHours} {String(mod.totalHours).includes("hrs") ? "" : "hrs"}</span>
                                ) : mod.startDate && mod.endDate ? (
                                  <span>{calcHours(mod.startDate, mod.endDate)} hrs</span>
                                ) : (
                                  <span className="text-on-surface-variant/40 font-normal italic">—</span>
                                )}
                              </td>
                              <td className="py-2.5 px-4 text-center w-[140px]">
                                {(() => {
                                  let st = mod.status || "Not Started";
                                  if (mTotal > 0) {
                                    if (mCompleted === mTotal) {
                                      st = "Completed";
                                    } else if (mCompleted > 0 || moduleSubmodules.some(s => s.status === "In Progress")) {
                                      st = "In Progress";
                                    } else {
                                      st = "Not Started";
                                    }
                                  }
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
                              <td className="py-2.5 px-4 w-[180px] text-center">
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
              <div className="border border-outline-variant/30 rounded-lg overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse min-w-[800px]">
                    <thead>
                      <tr className="bg-surface-container/40 border-b border-outline-variant/20">
                        <th className="py-2.5 px-4 text-xs font-bold text-on-surface-variant uppercase tracking-wider w-[70px]">
                          S.NO.
                        </th>
                        <th className="py-2.5 px-4 text-xs font-bold text-on-surface-variant uppercase tracking-wider w-[180px]">
                          SUB-MODULE NAME
                        </th>
                        <th className="py-2.5 px-4 text-xs font-bold text-on-surface-variant uppercase tracking-wider w-[140px]">
                          CREATION DATE
                        </th>
                        <th className="py-2.5 px-4 text-xs font-bold text-on-surface-variant uppercase tracking-wider w-[150px]">
                          DEVELOPER
                        </th>
                        <th className="py-2.5 px-4 text-xs font-bold text-on-surface-variant uppercase tracking-wider w-[130px] text-center">
                          STATUS
                        </th>
                        <th className="py-2.5 px-4 text-xs font-bold text-on-surface-variant uppercase tracking-wider w-[120px]">
                          EST. TIME
                        </th>
                        <th className="py-2.5 px-4 text-xs font-bold text-on-surface-variant uppercase tracking-wider w-[150px]">
                          ACTUAL TIMELINE
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-outline-variant/20">
                      {submodules.length > 0 ? (
                        submodules.map((sub, index) => (
                          <tr key={sub.id} className="hover:bg-surface-container-lowest/50 transition-colors">
                            <td className="py-2.5 px-4 text-sm font-semibold text-on-surface-variant">
                              {index + 1}
                            </td>
                            <td className="py-2.5 px-4">
                              <span className="font-semibold text-on-surface text-sm block leading-tight">
                                {sub.name}
                              </span>
                              {sub.moduleName && (
                                <span className="block text-[10px] text-primary/80 font-bold uppercase mt-0.5">
                                  Module: {sub.moduleName}
                                </span>
                              )}
                            </td>
                            <td className="py-2.5 px-4 text-xs font-medium text-on-surface-variant w-[140px]">
                              {sub.createdAt ? formatDateOnly(sub.createdAt) : <span className="text-on-surface-variant/40 italic">Not set</span>}
                            </td>
                            <td className="py-2.5 px-4 text-sm text-on-surface-variant font-medium w-[150px]">
                              {sub.developer || sub.assignedEmployee || <span className="text-on-surface-variant/40 italic">Unassigned</span>}
                            </td>
                            <td className="py-2.5 px-4 text-center w-[130px]">
                              {(() => {
                                const st = sub.status || "Not Started";
                                let badge = "bg-slate-50 text-slate-600 border-slate-200";
                                if (st === "Completed") badge = "bg-emerald-50 text-emerald-700 border-emerald-200";
                                else if (st === "In Progress") badge = "bg-blue-50 text-blue-700 border-blue-200";
                                else if (st === "On Hold") badge = "bg-amber-50 text-amber-700 border-amber-200";
                                return (
                                  <span className={`inline-block px-2.5 py-0.5 rounded-full text-xs font-bold border ${badge}`}>
                                    {st}
                                  </span>
                                );
                              })()}
                            </td>
                            <td className="py-2.5 px-4 text-xs font-bold text-primary w-[120px]">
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
                            <td className="py-2.5 px-4 text-xs font-semibold text-on-surface-variant w-[150px]">
                              <span className="text-sm font-bold text-primary whitespace-nowrap">
                                {getSubmoduleActualTime(sub)}
                              </span>
                            </td>
                          </tr>
                        ))
                      ) : (
                        <tr>
                          <td colSpan="7" className="py-8 text-center text-sm text-on-surface-variant font-medium">
                            No sub-modules created for this project.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* TAB: TEAM MEMBERS */}
          {activeTab === "team" && (
            <div className="space-y-4">
              <div className="border border-outline-variant/30 rounded-lg overflow-hidden">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-surface-container/40 border-b border-outline-variant/20">
                      <th className="py-2.5 px-4 text-xs font-bold text-on-surface-variant uppercase tracking-wider w-[80px]">
                        S.No.
                      </th>
                      <th className="py-2.5 px-4 text-xs font-bold text-on-surface-variant uppercase tracking-wider">
                        Employee Name
                      </th>
                      <th className="py-2.5 px-4 text-xs font-bold text-on-surface-variant uppercase tracking-wider">
                        Assigned Role
                      </th>
                      <th className="py-2.5 px-4 text-xs font-bold text-on-surface-variant uppercase tracking-wider">
                        Modules
                      </th>
                      <th className="py-2.5 px-4 text-xs font-bold text-on-surface-variant uppercase tracking-wider">
                        Sub-Module
                      </th>
                      <th className="py-2.5 px-4 text-xs font-bold text-on-surface-variant uppercase tracking-wider">
                        Total Time
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-outline-variant/20">
                    {project.employees && project.employees.length > 0 ? (
                      project.employees.map((ae, index) => (
                        <tr
                          key={ae.id}
                          className="hover:bg-surface-container-lowest/50 transition-colors"
                        >
                          <td className="py-2.5 px-4 text-sm font-semibold text-on-surface-variant">
                            {index + 1}
                          </td>

                          <td className="py-2.5 px-4">
                            <span className="font-semibold text-on-surface text-sm">
                              {ae.name}
                            </span>
                          </td>

                          <td className="py-2.5 px-4">
                            <span className="text-on-surface-variant text-sm font-medium">
                              {ae.role}
                            </span>
                          </td>

                          <td className="py-2.5 px-4">
                            <div className="text-sm">
                              <div>Total: {ae.module?.[0]?.["Total Modules"]}</div>
                              <div className="text-green-600">
                                Completed: {ae.module?.[0]?.["Completed Modules"]}
                              </div>
                              <div className="text-red-600">
                                Pending: {ae.module?.[0]?.["Total Modules"] - ae.module?.[0]?.["Completed Modules"]}
                              </div>
                            </div>
                          </td>

                          <td className="py-2.5 px-4">
                            <div className="text-sm">
                              <div>Total: {ae.submodules?.[0]?.["Total Submodules"] || ae.tasks?.[0]?.["Total Tasks"] || 0}</div>
                              <div className="text-green-600">
                                Completed: {ae.submodules?.[0]?.["Completed Submodules"] || ae.tasks?.[0]?.["Completed Tasks"] || 0}
                              </div>
                              <div className="text-blue-600">
                                In Progress: {ae.submodules?.[0]?.["In Progress Submodules"] || ae.tasks?.[0]?.["In Progress Tasks"] || 0}
                              </div>
                              <div className="text-orange-600">
                                Hold: {ae.submodules?.[0]?.["On Hold Submodules"] || ae.tasks?.[0]?.["On Hold Tasks"] || 0}
                              </div>
                              <div className="text-red-600">
                                Not Started: {ae.submodules?.[0]?.["Not Started Submodules"] || ae.tasks?.[0]?.["Not Started Tasks"] || 0}
                              </div>
                            </div>
                          </td>

                          <td className="py-2.5 px-4 text-sm font-medium">
                            {(() => {
                              const totalSecs = ae.TotalTiming || 0;
                              if (totalSecs <= 0) return "00:00 hrs";
                              const totalMins = Math.floor(totalSecs / 60);
                              const hours = Math.floor(totalMins / 60);
                              const mins = Math.floor(totalMins % 60);
                              const hh = String(hours).padStart(2, "0");
                              const mm = String(mins).padStart(2, "0");
                              return `${hh}:${mm} hrs`;
                            })()}
                          </td>
                        </tr>
                      ))
                    ) : (
                      <tr>
                        <td colSpan="6" className="py-8 text-center text-sm text-on-surface-variant font-medium">
                          No team members assigned to this project.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}


          {/* TAB: TIME LOGS */}
          {activeTab === "logs" && (
            <div className="space-y-4">
              <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-3 text-xs bg-surface-container-low border border-outline-variant/20 p-3 rounded-lg">
                <div className="flex flex-wrap items-center gap-4">
                  <div>
                    <span className="font-bold text-on-surface-variant">Time Logs for: </span>
                    <span className="font-bold text-primary text-sm">{loggedInEmployeeName}</span>
                  </div>

                  <div className="flex items-center gap-2">
                    <span className="font-bold text-on-surface-variant">Date Range:</span>
                    <DateRangePicker
                      startDateStr={logStartDate}
                      endDateStr={logEndDate}
                      onChange={(start, end) => {
                        setLogStartDate(start);
                        setLogEndDate(end);
                      }}
                      className="w-[240px]"
                    />
                  </div>

                  {(logStartDate || logEndDate) && (
                    <button
                      onClick={() => {
                        setLogStartDate("");
                        setLogEndDate("");
                      }}
                      className="text-primary hover:underline font-bold text-xs cursor-pointer"
                    >
                      Clear Dates
                    </button>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <span className="font-bold text-on-surface-variant">Total Logged Time:</span>
                  <span className="font-mono font-bold text-primary text-sm">{formatTotalTime(totalMinutes)}</span>
                </div>
              </div>

              <div className="border border-outline-variant/30 rounded-lg overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse min-w-[700px]">
                    <thead>
                      <tr className="bg-surface-container/40 border-b border-outline-variant/20">
                        <th className="py-2.5 px-4 text-xs font-bold text-on-surface-variant uppercase tracking-wider w-[80px]">
                          S.No.
                        </th>
                        <th className="py-2.5 px-4 text-xs font-bold text-on-surface-variant uppercase tracking-wider w-[200px]">
                          Sub-Module Reference
                        </th>
                        <th className="py-2.5 px-4 text-xs font-bold text-on-surface-variant uppercase tracking-wider">
                          Description of Activity
                        </th>
                        <th className="py-2.5 px-4 text-xs font-bold text-on-surface-variant uppercase tracking-wider w-[120px] text-center">
                          Status
                        </th>
                        <th className="py-2.5 px-4 text-xs font-bold text-on-surface-variant uppercase tracking-wider w-[120px]">
                          Date
                        </th>
                        <th className="py-2.5 px-4 text-xs font-bold text-on-surface-variant uppercase tracking-wider w-[120px] text-center">
                          Start Time
                        </th>
                        <th className="py-2.5 px-4 text-xs font-bold text-on-surface-variant uppercase tracking-wider w-[120px] text-center">
                          End Time
                        </th>
                        <th className="py-2.5 px-4 text-xs font-bold text-on-surface-variant uppercase tracking-wider w-[120px] text-center">
                          Duration
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-outline-variant/20">
                      {allEmployeeLogs.length > 0 ? (
                        allEmployeeLogs.map((log, index) => {
                          const logDateFormatted = formatDateShort(log.startTime);
                          const startTimeFormatted = formatTime12h(log.startTime);
                          const endTimeFormatted = formatTime12h(log.endTime, "Active / In Progress");
                          const logStatus = log.status || (log.endTime ? "Completed" : log.startTime ? "In Progress" : "Pending");

                          return (
                            <tr key={log.id} className="hover:bg-surface-container-lowest/50 transition-colors">
                              <td className="py-3 px-4 text-sm font-semibold text-on-surface-variant w-[80px]">
                                {index + 1}
                              </td>
                              <td className="py-3 px-4">
                                <span className="font-semibold text-on-surface text-sm block leading-tight max-w-[190px] truncate" title={log.submoduleName || log.taskName}>
                                  {log.submoduleName || log.taskName || 'General'}
                                </span>
                              </td>
                              <td className="py-3 px-4 text-xs text-on-surface-variant font-medium leading-relaxed">
                                {(() => {
                                  const raw = log.description || "";
                                  if (typeof raw === "string" && /<[a-z][\s\S]*>/i.test(raw)) {
                                    return raw.replace(/<img[^>]*>/gi, '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
                                  }
                                  return raw;
                                })()}
                              </td>
                              <td className="py-3 px-4 text-center whitespace-nowrap">
                                <span className={`inline-block px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${getStatusColor(logStatus)}`}>
                                  {logStatus}
                                </span>
                              </td>
                              <td className="py-3 px-4 text-xs text-on-surface-variant font-medium whitespace-nowrap">
                                {logDateFormatted}
                              </td>
                              <td className="py-3 px-4 text-xs text-on-surface-variant font-medium text-center">
                                {startTimeFormatted}
                              </td>
                              <td className="py-3 px-4 text-xs text-on-surface-variant font-medium text-center">
                                {endTimeFormatted}
                              </td>
                              <td className="py-3 px-4 text-center">
                                <span className="text-xs text-primary font-bold">
                                  {calculateDuration(log.startTime, log.endTime)}
                                </span>
                              </td>
                            </tr>
                          );
                        })
                      ) : (
                        <tr>
                          <td colSpan="8" className="py-8 text-center text-sm text-on-surface-variant font-medium">
                            No time logs recorded for this employee.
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
              <div className="flex justify-between items-center mb-2">
                <h3 className="text-sm font-bold text-on-surface">Project Links & References</h3>
                <button
                  type="button"
                  onClick={() => {
                    setEditingLink(null);
                    setLinkName("");
                    setLinkUrl("");
                    setLinkDesc("");
                    setIsLinkModalOpen(true);
                  }}
                  className="px-3 py-1.5 bg-primary text-white rounded-lg font-bold text-xs hover:brightness-110 active:scale-[0.98] transition-all cursor-pointer shadow-sm shadow-primary/10 flex items-center gap-1.5"
                >
                  <Icon name="add" size={16} />
                  Add Link
                </button>
              </div>

              <div className="border border-outline-variant/30 rounded-lg overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse min-w-[600px]">
                    <thead>
                      <tr className="bg-surface-container/40 border-b border-outline-variant/20">
                        <th className="py-2.5 px-4 text-xs font-bold text-on-surface-variant uppercase tracking-wider w-[80px]">
                          S.No.
                        </th>
                        <th className="py-2.5 px-4 text-xs font-bold text-on-surface-variant uppercase tracking-wider w-[220px]">
                          Link Name
                        </th>
                        <th className="py-2.5 px-4 text-xs font-bold text-on-surface-variant uppercase tracking-wider">
                          URL Link
                        </th>
                        <th className="py-2.5 px-4 text-xs font-bold text-on-surface-variant uppercase tracking-wider">
                          Description
                        </th>
                        <th className="py-2.5 px-4 text-xs font-bold text-on-surface-variant uppercase tracking-wider w-[160px]">
                          Added On
                        </th>
                        <th className="py-2.5 px-4 text-xs font-bold text-on-surface-variant uppercase tracking-wider w-[120px]">
                          Uploaded By
                        </th>
                        <th className="py-2.5 px-4 text-xs font-bold text-on-surface-variant uppercase tracking-wider w-[100px] text-center">
                          Actions
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-outline-variant/20">
                      {project.urls && project.urls.length > 0 ? (
                        project.urls.map((link, index) => (
                          <tr key={link.id || link._id || index} className="hover:bg-surface-container-lowest/50 transition-colors">
                            <td className="py-2.5 px-4 text-sm font-semibold text-on-surface-variant w-[80px]">
                              {index + 1}
                            </td>
                            <td className="py-2.5 px-4 font-semibold text-on-surface text-sm w-[220px]">
                              {link.name}
                            </td>
                            <td className="py-2.5 px-4 text-sm text-primary font-medium max-w-[260px]">
                              <a
                                href={link.url?.startsWith("http") ? link.url : `https://${link.url}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                title={link.url}
                                className="hover:underline flex items-center gap-1 truncate"
                              >
                                <span className="truncate">{link.url}</span>
                                <Icon name="open_in_new" size={14} className="flex-shrink-0" />
                              </a>
                            </td>
                            <td className="py-2.5 px-4 font-semibold text-on-surface text-sm w-[220px]">
                              {link.description || <span className="text-on-surface-variant/30 italic">—</span>}
                            </td>
                            <td className="py-2.5 px-4 text-xs font-semibold text-on-surface-variant w-[160px]">
                              {link.date ? formatDateOnly(link.date) : <span className="text-on-surface-variant/30 italic">—</span>}
                            </td>
                            <td className="py-2.5 px-4">
                              <span className={`inline-block px-2.5 py-0.5 rounded text-[10px] font-bold border ${link.uploadedBy === "Manager"
                                ? "bg-purple-50 border-purple-200 text-purple-700"
                                : "bg-blue-50 border-blue-200 text-blue-700"
                                }`}>
                                {link.uploadedBy || "Manager"}
                              </span>
                            </td>
                            <td className="py-2.5 px-4 text-center">
                              <div className="flex items-center justify-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => handleStartEditLink(link)}
                                  className="p-1 text-on-surface-variant hover:text-primary hover:bg-primary/10 rounded transition-colors cursor-pointer"
                                  title="Edit Link"
                                >
                                  <Icon name="edit" size={16} />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDeleteLink(link.id || link._id)}
                                  className="p-1 text-on-surface-variant hover:text-rose-600 hover:bg-rose-50 rounded transition-colors cursor-pointer"
                                  title="Delete Link"
                                >
                                  <Icon name="delete" size={16} />
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))
                      ) : (
                        <tr>
                          <td colSpan="7" className="py-8 text-center text-sm text-on-surface-variant font-medium">
                            No links or references added for this project.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>



      {/* Add/Edit Link Modal */}
      {isLinkModalOpen && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={() => setIsLinkModalOpen(false)} />
          <div className="bg-white rounded-lg shadow-xl w-full max-w-[480px] overflow-hidden relative z-10 animate-toast-in border border-outline-variant/30">
            <div className="px-6 py-4 border-b border-outline-variant/20 flex justify-between items-center bg-gradient-to-r from-primary/5 to-transparent">
              <h3 className="text-title-md font-bold text-on-surface flex items-center gap-2">
                <Icon name={editingLink ? "edit" : "add_link"} size={22} className="text-primary" />
                {editingLink ? "Edit Link" : "Add Link"}
              </h3>
              <button
                onClick={() => setIsLinkModalOpen(false)}
                className="text-on-surface-variant hover:text-on-surface p-1 rounded-lg hover:bg-surface-container transition-colors cursor-pointer flex items-center justify-center"
              >
                <Icon name="close" size={20} />
              </button>
            </div>
            <form onSubmit={handleAddOrEditLink} className="p-6 space-y-4">
              <div className="space-y-1">
                <label className="font-semibold text-sm text-[#4b5563]" htmlFor="linkName">
                  Link Name
                </label>
                <input
                  id="linkName"
                  type="text"
                  value={linkName}
                  onChange={(e) => setLinkName(e.target.value)}
                  className="w-full px-3 py-2 bg-surface-container-low border border-outline-variant/30 rounded-lg text-on-surface font-medium focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent transition-all text-sm"
                  placeholder="e.g. Figma Design"
                  required
                />
              </div>
              <div className="space-y-1">
                <label className="font-semibold text-sm text-[#4b5563]" htmlFor="linkUrl">
                  URL Link
                </label>
                <input
                  id="linkUrl"
                  type="text"
                  value={linkUrl}
                  onChange={(e) => setLinkUrl(e.target.value)}
                  className="w-full px-3 py-2 bg-surface-container-low border border-outline-variant/30 rounded-lg text-on-surface font-medium focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent transition-all text-sm"
                  placeholder="e.g. https://figma.com/..."
                  required
                />
              </div>
              <div className="space-y-1">
                <label className="font-semibold text-sm text-[#4b5563]" htmlFor="linkDesc">
                  Description
                </label>
                <textarea
                  id="linkDesc"
                  value={linkDesc}
                  onChange={(e) => setLinkDesc(e.target.value)}
                  className="w-full px-3 py-2 bg-surface-container-low border border-outline-variant/30 rounded-lg text-on-surface font-medium focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent transition-all text-sm min-h-[80px]"
                  placeholder="e.g. UI/UX mockup links"
                />
              </div>
              <div className="space-y-1">
                <span className="block font-semibold text-sm text-[#4b5563]">Added By</span>
                <span className="text-sm font-medium text-on-surface-variant block">{loggedInEmployeeName}</span>
              </div>
              <div className="pt-4 flex justify-end gap-3 border-t border-outline-variant/20">
                <button
                  type="button"
                  onClick={() => setIsLinkModalOpen(false)}
                  className="px-5 py-2 border border-outline-variant/30 rounded-lg font-bold text-label-md hover:bg-surface-container-low transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-6 py-2 bg-primary text-white rounded-lg font-bold text-label-md hover:brightness-110 active:scale-[0.98] transition-all cursor-pointer shadow-md shadow-primary/10 flex items-center gap-1.5"
                >
                  <Icon name="save" size={18} />
                  {editingLink ? "Update" : "Save"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── Link Checklist Modal ────────────────────────────────────────── */}
      {isChecklistModalOpen && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={() => setIsChecklistModalOpen(false)} />
          <div className="bg-white rounded-xl shadow-xl w-full max-w-[500px] overflow-hidden relative z-10 animate-toast-in border border-outline-variant/30 flex flex-col max-h-[90vh]">

            {/* Modal Header */}
            <div className="px-6 py-4 border-b border-outline-variant/20 flex justify-between items-center bg-gradient-to-r from-primary/5 to-transparent flex-shrink-0">
              <h3 className="text-title-md font-bold text-on-surface flex items-center gap-2">
                <Icon name="playlist_add_check" size={22} className="text-primary" />
                Link Verification Checklist
              </h3>
              <button
                onClick={() => setIsChecklistModalOpen(false)}
                className="text-on-surface-variant hover:text-on-surface p-1 rounded-lg hover:bg-surface-container transition-colors cursor-pointer flex items-center justify-center"
              >
                <Icon name="close" size={20} />
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-6 overflow-y-auto space-y-5 flex-1 custom-scrollbar">

              {/* Category Selection */}
              <div className="space-y-2">
                <label className="block text-sm font-bold text-on-surface">
                  What kind of link are you adding?
                </label>
                <div className="grid grid-cols-3 gap-3">
                  {/* Option: Live URL */}
                  <label className={`flex flex-col items-center justify-center p-3.5 border rounded-lg cursor-pointer transition-all gap-1.5 select-none ${selectedLinkType === "Live"
                    ? "border-primary bg-primary/5 text-primary font-bold shadow-sm"
                    : "border-outline-variant/30 hover:bg-surface-container-low text-on-surface-variant font-semibold"
                    }`}>
                    <input
                      type="radio"
                      name="linkType"
                      value="Live"
                      checked={selectedLinkType === "Live"}
                      onChange={() => setSelectedLinkType("Live")}
                      className="sr-only"
                    />
                    <Icon name="language" size={24} />
                    <span className="text-xs">Live URL</span>
                  </label>

                  {/* Option: Demo URL */}
                  <label className={`flex flex-col items-center justify-center p-3.5 border rounded-lg cursor-pointer transition-all gap-1.5 select-none ${selectedLinkType === "Demo"
                    ? "border-primary bg-primary/5 text-primary font-bold shadow-sm"
                    : "border-outline-variant/30 hover:bg-surface-container-low text-on-surface-variant font-semibold"
                    }`}>
                    <input
                      type="radio"
                      name="linkType"
                      value="Demo"
                      checked={selectedLinkType === "Demo"}
                      onChange={() => setSelectedLinkType("Demo")}
                      className="sr-only"
                    />
                    <Icon name="developer_mode" size={24} />
                    <span className="text-xs">Demo URL</span>
                  </label>

                  {/* Option: Other Link */}
                  <label className={`flex flex-col items-center justify-center p-3.5 border rounded-lg cursor-pointer transition-all gap-1.5 select-none ${selectedLinkType === "Other"
                    ? "border-primary bg-primary/5 text-primary font-bold shadow-sm"
                    : "border-outline-variant/30 hover:bg-surface-container-low text-on-surface-variant font-semibold"
                    }`}>
                    <input
                      type="radio"
                      name="linkType"
                      value="Other"
                      checked={selectedLinkType === "Other"}
                      onChange={() => setSelectedLinkType("Other")}
                      className="sr-only"
                    />
                    <Icon name="link" size={24} />
                    <span className="text-xs">Other / Reference</span>
                  </label>
                </div>
              </div>

              {/* Checklist Section */}
              {(selectedLinkType === "Live" || selectedLinkType === "Demo") && (
                <div className="space-y-3 pt-2">
                  <div className="bg-amber-50 border border-amber-200 text-amber-900 rounded-lg p-3.5 flex gap-2.5 text-xs">
                    <Icon name="info" size={18} className="text-amber-700  flex-shrink-0" />
                    <p className="font-semibold leading-normal">
                      Please review all deployment checklist items below to proceed with adding the {selectedLinkType} URL:
                    </p>
                  </div>

                  <div className="space-y-2.5">
                    {todos && todos.length > 0 ? (
                      todos.map((t, idx) => {
                        const key = t._id || t.id || idx;
                        return (
                          <div
                            key={key}
                            className="flex items-start gap-3 p-3.5 border border-outline-variant/20 rounded-lg bg-surface-container-lowest text-on-surface"
                          >
                            <Icon name="check_circle" size={18} className="text-primary  mt-0.5 flex-shrink-0" />
                            <span className="text-xs font-semibold leading-relaxed">
                              {t.todoDescription}
                            </span>
                          </div>
                        );
                      })
                    ) : (
                      <p className="text-center text-xs text-on-surface-variant/60 italic font-semibold py-6 bg-surface-container-low/20 border border-outline-variant/20 rounded-lg">
                        No to-do checklist items configured.
                      </p>
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Modal Footer */}
            <div className="px-6 py-4 border-t border-outline-variant/20 flex justify-end gap-3 flex-shrink-0 bg-surface-container-low/40 rounded-b-xl">
              <button
                type="button"
                onClick={() => setIsChecklistModalOpen(false)}
                className="px-5 py-2 border border-outline-variant/30 rounded-lg font-bold text-sm hover:bg-surface-container-low transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  setIsChecklistModalOpen(false);

                  // Prefill name based on category
                  if (selectedLinkType === "Live") {
                    setLinkName("Live URL");
                  } else if (selectedLinkType === "Demo") {
                    setLinkName("Demo URL");
                  } else {
                    setLinkName("");
                  }
                  setLinkUrl("");
                  setLinkDesc("");
                  setIsLinkModalOpen(true);
                }}
                className="px-6 py-2 bg-primary text-white rounded-lg font-bold text-sm hover:brightness-110 active:scale-[0.98] transition-all cursor-pointer shadow-md shadow-primary/20 flex items-center gap-1.5"
              >
                <Icon name="check_circle" size={18} />
                OK
              </button>
            </div>

          </div>
        </div>
      )}
    </div>
  );
};

export default ViewMyProject;