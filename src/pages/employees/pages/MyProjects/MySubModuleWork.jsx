import Icon from '../../../../components/Icon';
import { TableLoader } from '../../../../components/Loader';
import TimePickerInput from '../../../../components/TimePickerInput';
import React, { useEffect, useState, useRef, useMemo } from "react";

import { useParams, useNavigate } from "react-router-dom";
import { useSelector } from "react-redux";

import { useToast } from "../../../../context/ToastContext";

import { formatDisplayDate } from "../../../../utils/dateFormatter";

import { getSubmoduleWork, updateSubmoduleWork, addTaskByEmployee, deleteTaskByEmployee, 
  getCreationTime, formatTaskDateTime, uploadTaskImage, calculateSubmoduleTimeFromTasks 
} from "../../../../api/projectService";
import { createTaskSubmission } from "../../../../api/taskSubmissionService";

import { getEditAccesses } from "../../../../api/editAccessService";

import { useConfirmation } from "../../../../context/ConfirmationContext";
import { broadcastProjectUpdate } from "../../../../utils/projectSync";
import RechtextEditor from "../../../admin/pages/PrepareModule/Rechtext";

export const parseLinks = (linkStr) => {
  if (!linkStr) return [];
  const items = String(linkStr).split(/\n|,/).map(s => s.trim()).filter(Boolean);
  return items.map(item => {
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

    const href = url.startsWith('http://') || url.startsWith('https://') ? url : `https://${url}`;
    return { url, href, description };
  });
};

const stripHtmlTags = (str) => {
  if (!str || typeof str !== 'string') return '';
  return str
    .replace(/<img[^>]*>/gi, '')
    .replace(/<p>\s*(<br\s*\/?>)?\s*<\/p>/gi, '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(?:p|div|li|tr|h[1-6])>/gi, '\n')
    .replace(/<[^>]*>/g, '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/[^\S\r\n]+/g, ' ')
    .replace(/\n\s*\n\s*\n+/g, '\n\n')
    .trim();
};

export const isValidHttpUrl = (str) => {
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

const renderParsedLinks = (linkStr, colorClass = "text-emerald-600") => {
  if (!linkStr) return null;
  const links = parseLinks(linkStr);
  if (links.length === 0) return null;

  return (
    <div className="space-y-1.5 mt-1">
      {links.map((linkObj, idx) => (
        <div key={idx} className="flex items-center gap-1.5 flex-wrap">
          <a
            href={linkObj.href}
            target="_blank"
            rel="noopener noreferrer"
            className={`inline-flex items-center gap-1 text-xs ${colorClass} hover:underline font-bold`}
            title={linkObj.url}
          >
            <Icon name="link" size={14} />
            <span className="truncate max-w-[240px]">{linkObj.url}</span>
          </a>
          {linkObj.description && (
            <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-slate-100 border border-slate-200 text-slate-700">
              {linkObj.description}
            </span>
          )}
        </div>
      ))}
    </div>
  );
};

const MySubModuleWork = () => {
  const { projectId, moduleId, submoduleId } = useParams();
  const navigate = useNavigate();
  const toast = useToast();
  const confirm = useConfirmation();

  const loggedInUser = useSelector((state) => state.auth.user);
  const currentEmpId = loggedInUser?.id || loggedInUser?._id || localStorage.getItem('lastEmployeeId') || "";

  const logsEndRef = useRef(null);
  const shouldScrollToBottom = useRef(false);
  const hasAutoOpenedTasksModal = useRef(false);

  const [moduleName, setModuleName] = useState("");
  const [submodule, setSubmodule] = useState(null);
  const [employeeName, setEmployeeName] = useState("");
  const [employeeId, setEmployeeId] = useState("");

  // Tasks list and log data
  const [tasks, setTasks] = useState([]);
  const [logs, setLogs] = useState([]);
  const [isLoading, setIsLoading] = useState(true);

  // Expand/collapse state for task descriptions in logs table
  const [expandedDescLogs, setExpandedDescLogs] = useState({});

  const toggleExpandDesc = (logId) => {
    setExpandedDescLogs((prev) => ({
      ...prev,
      [logId]: !prev[logId],
    }));
  };

  // Modals state
  const [isTasksModalOpen, setIsTasksModalOpen] = useState(false);
  const [isLogModalOpen, setIsLogModalOpen] = useState(false);
  const [isSubmittingLog, setIsSubmittingLog] = useState(false);
  const [startingTaskId, setStartingTaskId] = useState(null);
  const [startingAgainLogId, setStartingAgainLogId] = useState(null);
  const [completionLinksMap, setCompletionLinksMap] = useState({});

  // Tracks which tasks already had a completion link submitted individually
  // (via Stop Log or Mark Complete) so we never ask for / resubmit it again
  // when the whole submodule is completed.
  const [submittedLinkTaskIds, setSubmittedLinkTaskIds] = useState(new Set());

  // Completion Link Modal State
  const [isCompletionLinkModalOpen, setIsCompletionLinkModalOpen] = useState(false);
  const [isCompletionLinkRequired, setIsCompletionLinkRequired] = useState(true);
  const [pendingTaskForCompletion, setPendingTaskForCompletion] = useState(null);
  const [pendingSubmoduleForCompletion, setPendingSubmoduleForCompletion] = useState(false);
  const [submittedSubmoduleLink, setSubmittedSubmoduleLink] = useState(false);
  const [pendingStopLogPayload, setPendingStopLogPayload] = useState(null);
  const [completionUrls, setCompletionUrls] = useState([""]);
  const [completionLinkDesc, setCompletionLinkDesc] = useState("");
  const [isSubmittingCompletionLink, setIsSubmittingCompletionLink] = useState(false);

  // Add Task inline form state (inside Tasks modal)
  const [isAddTaskFormOpen, setIsAddTaskFormOpen] = useState(false);
  const [newTaskName, setNewTaskName] = useState("");
  const [newTaskDesc, setNewTaskDesc] = useState("");
  const [newTaskType, setNewTaskType] = useState("Feature");
  const [newTaskLinkId, setNewTaskLinkId] = useState("");
  const [newTaskCustomLinks, setNewTaskCustomLinks] = useState([
    { url: "", description: "" }
  ]);
  const [isAddingTask, setIsAddingTask] = useState(false);
  const [projectLinks, setProjectLinks] = useState([]);

  // Description Mode & Task Images for Add Task Modal
  const [taskDescMode, setTaskDescMode] = useState("text");
  const [taskImages, setTaskImages] = useState([]);
  const [isUploadingImage, setIsUploadingImage] = useState(false);

  const stripHtmlToText = (html) => {
    if (!html) return "";
    if (!/<[a-z][\s\S]*>/i.test(html)) return html;
    const doc = new DOMParser().parseFromString(html, "text/html");
    doc.querySelectorAll("br").forEach((br) => br.replaceWith("\n"));
    doc.querySelectorAll("p, div, h1, h2, h3, li").forEach((el) => {
      el.after("\n");
    });
    return (doc.body.textContent || "").replace(/\n{3,}/g, "\n\n").trim();
  };

  const textToHtml = (text, images = []) => {
    if (!text && (!images || images.length === 0)) return "";
    let html = "";
    if (text) {
      if (/<[a-z][\s\S]*>/i.test(text)) {
        html = text;
      } else {
        const paragraphs = text
          .split(/\n\n+/)
          .map((p) => `<p>${p.replace(/\n/g, "<br>")}</p>`)
          .join("");
        html = paragraphs || `<p>${text}</p>`;
      }
    }
    if (images && images.length > 0) {
      images.forEach((imgUrl) => {
        if (imgUrl && !html.includes(imgUrl)) {
          const fullUrl = imgUrl.startsWith("http")
            ? imgUrl
            : `${import.meta.env.VITE_IMAGE_URL }${imgUrl}`;
          html += `<p><img src="${fullUrl}" data-relative-url="${imgUrl}" alt="Task image" style="max-width: 100%; max-height: 400px; object-fit: contain; border-radius: 8px; margin: 8px 0; display: block;" /></p><p><br></p>`;
        }
      });
    }
    return html;
  };

  const uploadAndAddImage = async (file) => {
    if (!file) return;
    try {
      setIsUploadingImage(true);
      const res = await uploadTaskImage(file);
      if (res && res.success && res.url) {
        const fullUrl = res.url.startsWith("http")
          ? res.url
          : `${import.meta.env.VITE_IMAGE_URL || "http://localhost:5000"}${res.url}`;

        const imgTag = `<p><img src="${fullUrl}" data-relative-url="${res.url}" alt="Task image" style="max-width: 100%; max-height: 400px; object-fit: contain; border-radius: 8px; margin: 8px 0; display: block;" /></p><p><br></p>`;

        setNewTaskDesc((prev) => {
          if (!prev || !prev.trim()) {
            return imgTag;
          }
          if (/<[a-z][\s\S]*>/i.test(prev)) {
            return prev + imgTag;
          }
          const prevHtml = prev
            .split(/\n\n+/)
            .map((p) => `<p>${p.replace(/\n/g, "<br>")}</p>`)
            .join("");
          return (prevHtml || `<p>${prev}</p>`) + imgTag;
        });

        setTaskImages((prev) => (prev.includes(res.url) ? prev : [...prev, res.url]));
        setTaskDescMode("image");
        toast.success("Image uploaded successfully!");
      } else {
        toast.error(res?.message || "Failed to upload image");
      }
    } catch (err) {
      console.error("Image upload error:", err);
      toast.error("Failed to upload image");
    } finally {
      setIsUploadingImage(false);
    }
  };

  const handlePasteImage = async (e) => {
    const items = e.clipboardData?.items || [];
    let imageFile = null;

    for (let i = 0; i < items.length; i++) {
      if (items[i].type && items[i].type.indexOf("image") !== -1) {
        imageFile = items[i].getAsFile();
        if (imageFile) break;
      }
    }

    if (!imageFile) return;

    e.preventDefault();
    e.stopPropagation();
    await uploadAndAddImage(imageFile);
  };

  // Handlers for multiple completion links
  const handleAddCompletionUrlRow = () => {
    setCompletionUrls((prev) => [...prev, ""]);
  };

  const handleRemoveCompletionUrlRow = (index) => {
    setCompletionUrls((prev) => prev.filter((_, i) => i !== index));
  };

  const handleCompletionUrlChange = (index, value) => {
    setCompletionUrls((prev) =>
      prev.map((item, i) => (i === index ? value : item))
    );
  };

  // Handlers for multiple custom task reference links
  const handleAddTaskCustomLinkRow = () => {
    setNewTaskCustomLinks((prev) => [...prev, { url: "", description: "" }]);
  };

  const handleRemoveTaskCustomLinkRow = (index) => {
    setNewTaskCustomLinks((prev) => prev.filter((_, i) => i !== index));
  };

  const handleTaskCustomLinkRowChange = (index, field, value) => {
    setNewTaskCustomLinks((prev) =>
      prev.map((item, i) => (i === index ? { ...item, [field]: value } : item))
    );
  };

  // Access permissions
  const [taskCanAdd, setTaskCanAdd] = useState(false);
  const [taskCanEdit, setTaskCanEdit] = useState(false);
  const [projectEmployeeAccess, setProjectEmployeeAccess] = useState([]);

  // Form states for log entry
  const [logDate, setLogDate] = useState("");
  const [logDescription, setLogDescription] = useState("");
  const [startLogTime, setStartLogTime] = useState("");
  const [startLogAmPm, setStartLogAmPm] = useState("AM");
  const [targetTaskId, setTargetTaskId] = useState(null);
  const [logStartTime, setLogStartTime] = useState("");
  const [logEndTime, setLogEndTime] = useState("");
  const [logStatus, setLogStatus] = useState("Pending");
  const [editingLogId, setEditingLogId] = useState(null);

  // Stop Log Modal state
  const [isStopModalOpen, setIsStopModalOpen] = useState(false);
  const [stoppingLog, setStoppingLog] = useState(null);
  const [stopEndTime, setStopEndTime] = useState("");
  const [stopAmPm, setStopAmPm] = useState("AM");
  const [stopStatus, setStopStatus] = useState("");

  // Image View Modal state (View Only - No Download)
  const [isImageViewModalOpen, setIsImageViewModalOpen] = useState(false);
  const [viewingImages, setViewingImages] = useState([]);
  const [viewingImageIndex, setViewingImageIndex] = useState(0);
  const [viewingImageTitle, setViewingImageTitle] = useState("");
  const [viewingDescription, setViewingDescription] = useState("");
  const [previewZoomImage, setPreviewZoomImage] = useState(null);
  const [reviewPopupTask, setReviewPopupTask] = useState(null);

  const handleOpenImageViewModal = (images = [], title = "", desc = "") => {
    let imgList = Array.isArray(images) ? [...images] : (images ? [images] : []);
    if (imgList.length === 0 && desc && typeof desc === "string") {
      const imgRegex = /<img[^>]+src=["']([^"']+)["']/gi;
      let match;
      while ((match = imgRegex.exec(desc)) !== null) {
        if (match[1] && !imgList.includes(match[1])) {
          imgList.push(match[1]);
        }
      }
    }
    setViewingImages(imgList);
    setViewingImageIndex(0);
    setViewingImageTitle(title || "Description & Details");
    setViewingDescription(desc || "");
    setIsImageViewModalOpen(true);
  };

  const handleDownloadImage = async (imgUrl, filename = "task-image") => {
    try {
      const src = imgUrl.startsWith("http")
        ? imgUrl
        : `${import.meta.env.VITE_IMAGE_URL || "http://localhost:5000"}${imgUrl}`;
      const res = await fetch(src);
      const blob = await res.blob();
      const blobUrl = window.URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = blobUrl;
      const cleanName = filename.replace(/[^a-z0-9_-]/gi, "_").toLowerCase();
      link.download = `${cleanName}.png`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.URL.revokeObjectURL(blobUrl);
    } catch (err) {
      console.error("Download error:", err);
      const src = imgUrl.startsWith("http")
        ? imgUrl
        : `${import.meta.env.VITE_IMAGE_URL || "http://localhost:5000"}${imgUrl}`;
      const link = document.createElement("a");
      link.href = src;
      link.setAttribute("download", `${filename}.png`);
      link.target = "_blank";
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    }
  };

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === "Escape") {
        if (previewZoomImage) {
          setPreviewZoomImage(null);
        } else if (isImageViewModalOpen) {
          setIsImageViewModalOpen(false);
        }
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isImageViewModalOpen, previewZoomImage]);

  // Determine if the current developer has "Timesheet Manual" access on this project
  const hasManualTimesheetAccess = useMemo(() => {
    // 1. Admin or subadmin always has manual access
    if (loggedInUser?.role === 'admin' || loggedInUser?.role === 'subadmin') return true;

    if (!projectEmployeeAccess || !Array.isArray(projectEmployeeAccess) || projectEmployeeAccess.length === 0) {
      return false;
    }

    const uId = String(currentEmpId || employeeId || loggedInUser?._id || loggedInUser?.id || "").trim().toLowerCase();
    const uName = String(loggedInUser?.name || employeeName || "").trim().toLowerCase();
    const uEmail = String(loggedInUser?.email || "").trim().toLowerCase();

    // Find developer access entry
    const devAcc = projectEmployeeAccess.find((ea) => {
      if (!ea) return false;
      const eaId = String(ea.employeeId || "").trim().toLowerCase();
      const eaName = String(ea.employeeName || "").trim().toLowerCase();

      const idMatch = Boolean(eaId && uId && (eaId === uId || eaId.includes(uId) || uId.includes(eaId)));
      const nameMatch = Boolean(eaName && uName && (
        eaName === uName ||
        eaName.includes(uName) ||
        uName.includes(eaName) ||
        eaName.replace(/\s+/g, '') === uName.replace(/\s+/g, '')
      ));
      const emailMatch = Boolean(uEmail && eaName && uEmail.includes(eaName.split(' ')[0]));

      return idMatch || nameMatch || emailMatch;
    });

    if (!devAcc || !Array.isArray(devAcc.accesses)) return false;

    const tsAcc = devAcc.accesses.find(
      (a) => a.name && (
        a.name.toLowerCase().includes("timesheet") ||
        a.name.toLowerCase().includes("time sheet")
      )
    );

    return Boolean(tsAcc && (tsAcc.canAdd || tsAcc.canEdit));
  }, [projectEmployeeAccess, currentEmpId, employeeId, loggedInUser, employeeName]);

  // Helper to format ISO date string to HH:MM for time input
  const formatISOToTimeInput = (isoString) => {
    if (!isoString) return "";
    const d = new Date(isoString);
    if (isNaN(d.getTime())) return "";
    const hours = String(d.getHours()).padStart(2, "0");
    const minutes = String(d.getMinutes()).padStart(2, "0");
    return `${hours}:${minutes}`;
  };

  // Helper to format ISO date string to YYYY-MM-DD for date input
  const formatISOToDateInput = (isoString) => {
    if (!isoString) return "";
    const d = new Date(isoString);
    if (isNaN(d.getTime())) return "";
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
  };

  // Helper to parse time string (HH:MM or 12h AM/PM) into Date object
  const parseTimeStringToDate = (logDateStr, timeStr, defaultAmPm = "AM") => {
    if (!timeStr) return null;
    let cleanStr = timeStr.trim().toUpperCase();

    let ampm = defaultAmPm;
    if (cleanStr.includes("PM")) ampm = "PM";
    else if (cleanStr.includes("AM")) ampm = "AM";

    cleanStr = cleanStr.replace(/AM|PM/g, "").trim();
    let [hStr, mStr] = cleanStr.split(":");
    let hours = parseInt(hStr, 10);
    let minutes = parseInt(mStr, 10);
    if (isNaN(hours) || isNaN(minutes)) return null;

    if (ampm === "PM" && hours < 12) hours += 12;
    if (ampm === "AM" && hours === 12) hours = 0;

    const d = new Date(logDateStr.includes("T") ? logDateStr : `${logDateStr}T00:00:00`);
    if (isNaN(d.getTime())) return null;
    d.setHours(hours, minutes, 0, 0);
    return d;
  };

  // Small helper: does a task require a completion link?
  const taskRequiresLink = (task) =>
    !!task && (
      task.requireCompletionLink === "Yes" ||
      task.requireCompletionLink === "yes" ||
      task.requireCompletionLink === "Grouped" ||
      Boolean(task.taskGroupId)
    );

  const isLastRemainingTaskInGroup = (task) => {
    if (!task) return true;
    const targetId = String(task.id || task._id || task.taskId || "");
    const targetName = (task.name || task.taskName || "").trim().toLowerCase();

    // Determine group tasks
    let groupTasks = [];
    if (task.taskGroupId) {
      groupTasks = tasks.filter((t) => t.taskGroupId && t.taskGroupId === task.taskGroupId);
    } else if (task.groupTitle) {
      groupTasks = tasks.filter((t) => t.groupTitle && t.groupTitle === task.groupTitle);
    }
    // Fallback if taskGroupId was not populated or only 1 found: match all tasks with requireCompletionLink === "Grouped"
    if (groupTasks.length <= 1) {
      const allGrouped = tasks.filter((t) => t.requireCompletionLink === "Grouped" || t.taskGroupId);
      if (allGrouped.length > 1) {
        groupTasks = allGrouped;
      }
    }

    if (groupTasks.length <= 1) return true;

    // Check if any OTHER task in the same group is still incomplete
    const incompleteOthers = groupTasks.filter((t) => {
      const currId = String(t.id || t._id || t.taskId || "");
      const currName = (t.name || t.taskName || "").trim().toLowerCase();

      const isSameTask =
        (targetId && currId && targetId !== "undefined" && currId !== "undefined" && targetId === currId) ||
        (t === task) ||
        (targetName && currName && targetName === currName);

      if (isSameTask) return false;

      const isDone = String(t.status || "").toLowerCase() === "completed" || Boolean(t.linkAdded) || (currId && submittedLinkTaskIds.has(String(currId)));
      return !isDone;
    });

    return incompleteOthers.length === 0;
  };

  // Find the task a given time log belongs to (by taskId, or by matching
  // description/name as a fallback). Returns the index in `tasks`, or -1.
  const findMatchingTaskIndex = (log) => {
    if (!log) return -1;
    const targetTaskId = log.taskId;
    return tasks.findIndex((t) => {
      const tId = t.id || t._id || t.taskId;
      if (targetTaskId && tId && String(tId) === String(targetTaskId)) {
        return true;
      }
      if (log.description) {
        const descClean = log.description.trim().toLowerCase();
        const nameMatch = t.name && t.name.trim().toLowerCase() === descClean;
        const descMatch = t.description && t.description.trim().toLowerCase() === descClean;
        if (nameMatch || descMatch) return true;
      }
      return false;
    });
  };

  const fetchSubmoduleDetails = async () => {
    try {
      setIsLoading(true);
      const res = await getSubmoduleWork(projectId, moduleId, submoduleId);
      if (res && res.success && res.submodule) {
        setModuleName(res.moduleName || "");
        const currentName = loggedInUser?.name || res.employeeName || "";
        setEmployeeName(currentName);
        setEmployeeId(currentEmpId);
        setProjectLinks(res.projectLinks || []);
        setProjectEmployeeAccess(res.employeeAccess || []);

        let loadedSub = res.submodule;
        if (!loadedSub.status || loadedSub.status === "Not Started") {
          const actStart = loadedSub.actualStartDate || new Date().toISOString();
          loadedSub = {
            ...loadedSub,
            status: "In Progress",
            actualStartDate: actStart
          };
          updateSubmoduleWork(projectId, moduleId, submoduleId, {
            status: "In Progress",
            actualStartDate: actStart
          });
        }

        setSubmodule(loadedSub);
        const rawLogs = loadedSub.logs || loadedSub.timeLogs || [];
        const todayStr = `${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, "0")}-${String(new Date().getDate()).padStart(2, "0")}`;
        const sanitizedLogs = rawLogs.map(l => {
          if (!l.endTime && l.startTime) {
            const startDayStr = l.startTime.split('T')[0];
            if (startDayStr < todayStr) {
              const [y, m, d] = startDayStr.split('-').map(Number);
              const pastCutoff = new Date(Date.UTC(y, m - 1, d, 14, 0, 0, 0)); // 14:00 UTC = 19:30 IST
              return { ...l, endTime: pastCutoff.toISOString(), status: l.status || "Pending" };
            }
          }
          return l;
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

        const sortedLogs = [...sanitizedLogs].sort((a, b) => {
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
        setLogs(sortedLogs);

        const loadedTasks = [...(loadedSub.tasks || [])].sort((a, b) => getCreationTime(b) - getCreationTime(a));
        setTasks(loadedTasks);

        // Populate submittedLinkTaskIds from loaded tasks in database
        const completedOrLinkAddedTaskIds = new Set();
        loadedTasks.forEach((t) => {
          const tId = t.id || t._id || t.taskId;
          if (t.linkAdded || t.status === "Completed") {
            if (tId) completedOrLinkAddedTaskIds.add(String(tId));
          }
        });
        setSubmittedLinkTaskIds(completedOrLinkAddedTaskIds);

        // Auto open Assigned Tasks modal on page load if pending tasks count > 0
        if (!hasAutoOpenedTasksModal.current) {
          hasAutoOpenedTasksModal.current = true;
          const pendingTasks = loadedTasks.filter(
            (t) => t.status !== "Completed" && !t.linkAdded
          );
          if (pendingTasks.length > 0) {
            setIsTasksModalOpen(true);
          }
        }
      } else {
        toast.error("Submodule not found");
        navigate(`/employees/my-project/${projectId}/my-work/${moduleId}/submodules`);
      }
    } catch (err) {
      console.error("Error loading submodule work:", err);
      toast.error("Failed to load details from server");
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchSubmoduleDetails();
    // Initialize Log Date to today
    const today = new Date().toISOString().split("T")[0];
    setLogDate(today);
  }, [projectId, moduleId, submoduleId]);

  // Fetch task access permissions for current project
  useEffect(() => {
    const fetchAccess = async () => {
      try {
        const res = await getEditAccesses(projectId);
        if (res && res.success && res.editAccesses) {
          const taskAccess = res.editAccesses.find(
            (a) => a.name && a.name.trim().toLowerCase() === "task"
          );
          setTaskCanAdd(taskAccess?.canAdd || false);
          setTaskCanEdit(taskAccess?.canEdit || false);
        }
      } catch (e) {
        // silent fail
      }
    };
    if (projectId) fetchAccess();
  }, [projectId]);

  // Auto scroll down to the end of the page after adding a new time log
  useEffect(() => {
    if (shouldScrollToBottom.current && logs.length > 0) {
      const timer = setTimeout(() => {
        window.scrollTo({
          top: document.documentElement.scrollHeight || document.body.scrollHeight,
          behavior: "smooth"
        });
        const main = document.querySelector('main') || document.querySelector('.overflow-y-auto');
        if (main && typeof main.scrollTo === 'function') {
          main.scrollTo({
            top: main.scrollHeight,
            behavior: "smooth"
          });
        }
        if (logsEndRef.current) {
          logsEndRef.current.scrollIntoView({ behavior: "smooth", block: "end" });
        }
        shouldScrollToBottom.current = false;
      }, 350);
      return () => clearTimeout(timer);
    }
  }, [logs]);

  const getLogMinutes = (start, end) => {
    if (!start || !end) return 0;
    const startDate = new Date(start);
    const endDate = new Date(end);
    const diffMs = endDate - startDate;
    if (isNaN(diffMs) || diffMs <= 0) return 0;
    startDate.setSeconds(0, 0);
    endDate.setSeconds(0, 0);
    const minuteDiff = Math.floor((endDate - startDate) / 60000);
    return Math.max(0, minuteDiff);
  };

  // Duration Calculator helper
  const calculateDuration = (start, end) => {
    if (!start) return "—";
    if (!end) return "In Progress";
    const diffMs = new Date(end) - new Date(start);
    if (isNaN(diffMs) || diffMs <= 0) return "0 mins";

    const diffMins = getLogMinutes(start, end);
    if (diffMins <= 0) return "0 mins";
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

  // Estimated duration from totalHours or start/end dates (excluding Sundays)
  const calculateEstimatedDuration = (sub) => {
    if (!sub) return "—";
    const timeSummary = calculateSubmoduleTimeFromTasks(sub.tasks, sub.totalHours, sub.timeType);
    if (timeSummary.displayStr && timeSummary.displayStr !== "—" && timeSummary.displayStr !== "0 hrs") {
      return timeSummary.displayStr;
    }

    const startDate = sub.estimatedStartDate || sub.startDate;
    const endDate = sub.estimatedEndDate || sub.endDate;

    if (!startDate || !endDate) {
      return "8 hours (Default)";
    }

    const start = new Date(startDate);
    const end = new Date(endDate);

    if (isNaN(start) || isNaN(end) || end < start) {
      return "—";
    }

    let days = 0;
    let current = new Date(start);
    while (current <= end) {
      if (current.getDay() !== 0) { // 0 is Sunday
        days++;
      }
      current.setDate(current.getDate() + 1);
    }
    const hours = days * 8;

    return `${hours} hrs (${days} day${days !== 1 ? "s" : ""})`;
  };

  // Total logged time
  const calculateTotalLoggedTime = (logs = []) => {
    const totalMinutes = logs.reduce((total, log) => {
      if (!log.startTime || !log.endTime) return total;
      return total + getLogMinutes(log.startTime, log.endTime);
    }, 0);

    const hours = Math.floor(totalMinutes / 60);
    const minutes = totalMinutes % 60;

    if (!hours) {
      return `${minutes} min${minutes !== 1 ? "s" : ""}`;
    }

    if (!minutes) {
      return `${hours} hr${hours !== 1 ? "s" : ""}`;
    }

    return `${hours} hr${hours !== 1 ? "s" : ""} ${minutes} min${minutes !== 1 ? "s" : ""}`;
  };

  // Get logged minutes for a specific task
  const getTaskLoggedMinutes = (taskId) => {
    if (!taskId) return 0;
    return logs.reduce((total, log) => {
      if (
        String(log.taskId) !== String(taskId) ||
        !log.startTime ||
        !log.endTime
      ) {
        return total;
      }
      return total + getLogMinutes(log.startTime, log.endTime);
    }, 0);
  };

  const formatTaskMinutes = (minutes) => {
    if (!minutes || minutes <= 0) return "0 hrs";
    const hours = Math.floor(minutes / 60);
    const mins = minutes % 60;
    const hoursFormatted = mins > 0 ? `${hours}.${String(mins).padStart(2, "0")}` : `${hours}`;
    return `${hoursFormatted} hrs`;
  };

  // Get status badge helper
  const getStatusColor = (status) => {
    switch (status) {
      case "Completed":
        return "bg-emerald-50 border-emerald-200 text-emerald-700";
      case "In Progress":
        return "bg-blue-50 border-blue-200 text-blue-700";
      case "Pending":
      case "Pause":
        return "bg-orange-50 border-orange-200 text-orange-700";
      case "On Hold":
        return "bg-amber-50 border-amber-200 text-amber-700";
      case "Not Started":
      default:
        return "bg-surface-container-high border-outline-variant/30 text-on-surface-variant";
    }
  };

  // Open Start Log Modal
  const handleOpenStartModal = async () => {
    if (logs.some((l) => !l.endTime)) {
      toast.error("An active time log is already running. Please stop the active time log before starting a new one.");
      return;
    }
    if ((tasks || []).some((t) => t.status === "In Progress")) {
      toast.error("Another task is already in progress. Please stop or complete the active task before starting a new time log.");
      return;
    }
    setLogDescription("");
    setTargetTaskId(null);
    const now = new Date();
    let hours = now.getHours();
    const ampm = hours >= 12 ? "PM" : "AM";
    hours = hours % 12;
    if (hours === 0) hours = 12;
    const minutes = String(now.getMinutes()).padStart(2, "0");
    const hhStr = String(hours).padStart(2, "0");
    setStartLogTime(`${hhStr}:${minutes}`);
    setStartLogAmPm(ampm);
    setIsLogModalOpen(true);
  };

  // Start a new time log entry (captures manual or auto start time based on project access)
  const handleStartLog = async (e) => {
    e.preventDefault();
    if (isSubmittingLog) return;
    const now = new Date();
    const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
    if (logs.some((l) => !l.endTime && (!l.date || l.date === todayStr || (l.startTime && l.startTime.startsWith(todayStr))))) {
      toast.error("An active time log is already running. Please stop the active time log before starting a new one.");
      return;
    }
    if ((tasks || []).some((t) => t.status === "In Progress" && (!targetTaskId || String(t.id || t._id) !== String(targetTaskId)))) {
      toast.error("Another task is already in progress. Please stop or complete the active task before starting a new one.");
      return;
    }
    const trimmedDesc = logDescription.trim() || (targetTaskId ? "Task Work" : "");
    if (!trimmedDesc) {
      toast.error("Please enter Work Description");
      return;
    }

    let startTimeIso = now.toISOString();
    let displayStartTime = now.toLocaleTimeString("en-US", {
      hour: "numeric",
      minute: "2-digit",
      hour12: true,
    });

    if (hasManualTimesheetAccess && startLogTime) {
      const customStartDate = parseTimeStringToDate(todayStr, startLogTime, startLogAmPm);
      if (customStartDate && !isNaN(customStartDate.getTime())) {
        startTimeIso = customStartDate.toISOString();
        displayStartTime = `${startLogTime} ${startLogAmPm}`;
      }
    }

    const targetEmpId = currentEmpId || employeeId;
    const targetEmpName = loggedInUser?.name || employeeName;
    const newLog = {
      id: String(Date.now()),
      date: todayStr,
      workDate: todayStr,
      description: trimmedDesc,
      startTime: startTimeIso,
      endTime: null,
      employeeId: targetEmpId,
      employeeName: targetEmpName,
      developer: targetEmpName,
      status: "Pending",
      taskId: targetTaskId || null,
    };

    // Mark previous logs with matching description as restarted so Start Again won't display on them
    const updatedLogs = logs.map((l) => {
      const matchByDesc = l.description && l.description.trim().toLowerCase() === trimmedDesc.toLowerCase();
      if (matchByDesc) {
        return { ...l, isRestarted: true };
      }
      return l;
    });
    updatedLogs.push(newLog);

    // If tied to a task, update target task status to "In Progress"
    let updatedTasks = tasks;
    if (targetTaskId) {
      const matchedTaskIndex = tasks.findIndex(
        (t) => String(t.id || t._id) === String(targetTaskId)
      );
      if (matchedTaskIndex !== -1) {
        updatedTasks = tasks.map((t, idx) =>
          idx === matchedTaskIndex ? { ...t, status: "In Progress" } : t
        );
      }
    }

    const newStatus = submodule.status === "Not Started" ? "In Progress" : submodule.status;

    try {
      setIsSubmittingLog(true);
      const payload = {
        logs: updatedLogs,
        tasks: updatedTasks,
        status: newStatus
      };

      const res = await updateSubmoduleWork(projectId, moduleId, submoduleId, payload);
      if (res && res.success) {
        const matchedTask = targetTaskId ? tasks.find(t => String(t.id || t._id) === String(targetTaskId)) : null;
        const taskName = (matchedTask?.name || matchedTask?.taskName || "").replace(/<[^>]*>/g, '').trim();
        if (taskName) {
          toast.success(`Started time log for task "${taskName}" at ${displayStartTime}`);
        } else {
          toast.success(`Time log started at ${displayStartTime}`);
        }
        setIsLogModalOpen(false);
        setLogDescription("");
        setTargetTaskId(null);
        shouldScrollToBottom.current = true;
        fetchSubmoduleDetails();
      }
    } catch (err) {
      console.error(err);
      toast.error("Failed to start time log entry");
    } finally {
      setIsSubmittingLog(false);
    }
  };

  // Open Stop Log Modal to set End Time and Status
  const handleOpenStopModal = (log) => {
    setStoppingLog(log);
    const now = new Date();
    let hours = now.getHours();
    const ampm = hours >= 12 ? "PM" : "AM";
    hours = hours % 12;
    if (hours === 0) hours = 12;
    const minutes = String(now.getMinutes()).padStart(2, "0");
    const hhStr = String(hours).padStart(2, "0");

    setStopEndTime(`${hhStr}:${minutes}`);
    setStopAmPm(ampm);
    setStopStatus("");
    setIsStopModalOpen(true);
  };

  // Save stopped time log entry with specified End Time & Status.
  // If manual access is not granted, exact current time is saved automatically.
  const handleConfirmStopLog = async (e) => {
    e.preventDefault();
    if (!stoppingLog || !stopStatus) {
      toast.error("Please select Status");
      return;
    }

    let endDateTime;
    const startDateTime = new Date(stoppingLog.startTime);

    if (hasManualTimesheetAccess) {
      if (!stopEndTime) {
        toast.error("Please enter valid End Time");
        return;
      }
      const logDateStr = stoppingLog.startTime
        ? stoppingLog.startTime.split("T")[0]
        : new Date().toISOString().split("T")[0];

      endDateTime = parseTimeStringToDate(logDateStr, stopEndTime, stopAmPm);

      if (!endDateTime || isNaN(endDateTime.getTime())) {
        toast.error("Invalid End Time. Format example: 05:30 PM or 17:30");
        return;
      }
    } else {
      endDateTime = new Date();
    }

    const startMin = Math.floor(startDateTime.getTime() / 60000);
    const endMin = Math.floor(endDateTime.getTime() / 60000);
    if (endMin <= startMin || endDateTime <= startDateTime) {
      toast.error("Start Time and End Time cannot be the same. The time log must be at least 1 minute.");
      return;
    }

    const updatedLogs = logs.map((l) => {
      if (String(l.id || l._id) === String(stoppingLog.id || stoppingLog._id)) {
        return {
          ...l,
          endTime: endDateTime.toISOString(),
          status: stopStatus,
        };
      }
      return l;
    });

    // Find task using taskId, _id, id, or fallback to name/description matching
    const matchedTaskIndex = findMatchingTaskIndex(stoppingLog);
    const matchedTask = matchedTaskIndex !== -1 ? tasks[matchedTaskIndex] : null;
    const matchedTaskId = matchedTask ? (matchedTask.id || matchedTask._id || matchedTask.taskId) : null;
    const alreadySubmittedForTask = matchedTask?.linkAdded || (matchedTaskId && submittedLinkTaskIds.has(String(matchedTaskId)));

    // Gate: prompt for completion link (mandatory if required, optional otherwise)
    const isGroupTask = matchedTask?.requireCompletionLink === "Grouped" || Boolean(matchedTask?.taskGroupId);
    const isLastTask = isGroupTask ? isLastRemainingTaskInGroup(matchedTask) : true;
    const requiresLinkNow = taskRequiresLink(matchedTask) && (!isGroupTask || isLastTask);

    if (matchedTask && stopStatus === "Completed" && (!isGroupTask || isLastTask) && !alreadySubmittedForTask) {
      const updatedTasksForPayload = tasks.map((t, idx) =>
        idx === matchedTaskIndex
          ? { ...t, status: "Completed", linkAdded: requiresLinkNow ? true : Boolean(t.linkAdded) }
          : t
      );

      setIsStopModalOpen(false);
      setStoppingLog(null);

      setIsCompletionLinkRequired(requiresLinkNow);
      setPendingTaskForCompletion(matchedTask);
      setPendingStopLogPayload({ updatedLogs, updatedTasks: updatedTasksForPayload });
      const existingVal = completionLinksMap[matchedTaskId] || matchedTask?.completionLink || "";
      const existingDesc = matchedTask?.linkDescription || "";
      if (existingVal) {
        const parsed = parseLinks(existingVal);
        if (parsed.length > 0) {
          setCompletionUrls(parsed.map(p => p.url));
        } else {
          setCompletionUrls([existingVal]);
        }
      } else {
        setCompletionUrls([""]);
      }
      setCompletionLinkDesc(existingDesc);
      setIsCompletionLinkModalOpen(true);
      return;
    }

    let updatedTasks = tasks;
    if (matchedTaskIndex !== -1 && stopStatus) {
      updatedTasks = tasks.map((t, idx) =>
        idx === matchedTaskIndex
          ? {
            ...t,
            status: stopStatus,
            linkAdded: stopStatus === "Completed" ? (taskRequiresLink(t) && !isGroupTask ? true : Boolean(t.linkAdded)) : Boolean(t.linkAdded)
          }
          : t
      );
    }

    const allTasksCompleted = updatedTasks.length > 0 && updatedTasks.every((t) => t.status === "Completed");
    const hasActiveLogs = updatedLogs.some((l) => !l.endTime);
    const shouldAutoCompleteSubmodule = allTasksCompleted && !hasActiveLogs;

    try {
      const res = await updateSubmoduleWork(projectId, moduleId, submoduleId, {
        logs: updatedLogs,
        tasks: updatedTasks,
        status: shouldAutoCompleteSubmodule ? "Completed" : undefined,
      });
      if (res && res.success) {
        if (shouldAutoCompleteSubmodule) {
          broadcastProjectUpdate({
            projectId,
            moduleId,
            type: 'SUBMODULE_UPDATED'
          });
          toast.success(`Time log stopped & all tasks completed! Sub-module marked as Completed.`);
          setIsStopModalOpen(false);
          setStoppingLog(null);
          setIsTasksModalOpen(false);
          navigate(`/employees/my-project/${projectId}/my-work/${moduleId}/submodules`);
          return;
        }

        if (matchedTaskIndex !== -1 && stopStatus) {
          if (isGroupTask && stopStatus === "Completed" && !requiresLinkNow) {
            toast.success(`Time log stopped & task "${tasks[matchedTaskIndex].name}" completed! Group completion link will be required on the final task.`);
          } else {
            toast.success(`Time log stopped & task "${tasks[matchedTaskIndex].name}" status updated to "${stopStatus}".`);
          }
        } else {
          toast.success(`Time log stopped. Status updated to "${stopStatus}".`);
        }
        fetchSubmoduleDetails();
      }
    } catch (err) {
      console.error(err);
      toast.error("Failed to stop time log");
    }

    setIsStopModalOpen(false);
    setStoppingLog(null);
  };

  const handleOpenCompletionLinkModalForTask = (task, isRequired = true) => {
    setIsCompletionLinkRequired(Boolean(isRequired));
    setPendingTaskForCompletion(task);
    setPendingStopLogPayload(null);
    const tId = task.id || task._id || task.taskId;
    const existingVal = completionLinksMap[tId] || task.completionLink || "";
    const existingDesc = task.linkDescription || "";
    if (existingVal) {
      const parsed = parseLinks(existingVal);
      if (parsed.length > 0) {
        setCompletionUrls(parsed.map(p => p.url));
      } else {
        setCompletionUrls([existingVal]);
      }
    } else {
      setCompletionUrls([""]);
    }
    setCompletionLinkDesc(existingDesc);
    setIsCompletionLinkModalOpen(true);
  };

  const handleSubmitCompletionLink = async (e) => {
    e.preventDefault();
    const rawUrls = completionUrls.map((u) => (u || "").trim()).filter(Boolean);
    if (rawUrls.length === 0 && isCompletionLinkRequired) {
      toast.error("Please enter at least one completion link URL");
      return;
    }

    if (rawUrls.length > 0) {
      const invalidUrls = rawUrls.filter((u) => !isValidHttpUrl(u));
      if (invalidUrls.length > 0) {
        toast.error("Links must be valid web URLs starting with http:// or https://");
        return;
      }
    }

    const hasLinks = rawUrls.length > 0;
    const formattedLinksString = rawUrls.join(", ");
    const trimmedLinkDesc = completionLinkDesc.trim();

    let groupTasks = [];
    let isGroup = false;
    if (pendingTaskForCompletion) {
      const grpId = pendingTaskForCompletion.taskGroupId;
      if (grpId) {
        groupTasks = tasks.filter((t) => t.taskGroupId && t.taskGroupId === grpId);
      } else if (pendingTaskForCompletion.groupTitle) {
        groupTasks = tasks.filter((t) => t.groupTitle && t.groupTitle === pendingTaskForCompletion.groupTitle);
      } else if (pendingTaskForCompletion.requireCompletionLink === "Grouped") {
        groupTasks = tasks.filter((t) => t.requireCompletionLink === "Grouped");
      }
      if (groupTasks.length <= 1) {
        const allGrouped = tasks.filter((t) => t.requireCompletionLink === "Grouped" || t.taskGroupId);
        if (allGrouped.length > 1) groupTasks = allGrouped;
      }
      isGroup = groupTasks.length > 1;
    }

    setIsSubmittingCompletionLink(true);
    try {
      if (pendingTaskForCompletion && hasLinks) {
        const tId = pendingTaskForCompletion.id || pendingTaskForCompletion._id || pendingTaskForCompletion.taskId;
        const grpId = pendingTaskForCompletion.taskGroupId;

        await createTaskSubmission({
          projectId,
          moduleId,
          subModuleId: submoduleId,
          taskId: tId,
          taskGroupId: grpId || "",
          groupedTasks: isGroup
            ? groupTasks.map((gt) => ({
              taskId: String(gt.id || gt._id || gt.taskId),
              taskName: gt.name || gt.taskName || ""
            }))
            : [],
          completionLink: formattedLinksString,
          linkDescription: trimmedLinkDesc,
          taskName: isGroup
            ? groupTasks.map((gt) => gt.name || gt.taskName).join(", ")
            : (pendingTaskForCompletion.name || pendingTaskForCompletion.taskName),
          taskDescription: stripHtmlTags(pendingTaskForCompletion.description || pendingTaskForCompletion.taskDescription || ""),
          status: "Completed"
        });

        // Remember this link so the final "Complete Submodule" step doesn't
        // ask for it again or submit it a second time.
        if (isGroup) {
          groupTasks.forEach((gt) => {
            const gid = String(gt.id || gt._id || gt.taskId);
            setCompletionLinksMap((prev) => ({ ...prev, [gid]: formattedLinksString }));
            setSubmittedLinkTaskIds((prev) => new Set([...prev, gid]));
          });
        } else {
          setCompletionLinksMap((prev) => ({ ...prev, [tId]: formattedLinksString }));
          setSubmittedLinkTaskIds((prev) => {
            const next = new Set(prev);
            next.add(String(tId));
            return next;
          });
        }
      } else if (pendingSubmoduleForCompletion && hasLinks) {
        await createTaskSubmission({
          projectId,
          moduleId,
          subModuleId: submoduleId,
          taskId: "",
          completionLink: formattedLinksString,
          linkDescription: trimmedLinkDesc,
          taskName: submodule.name || submodule.subModule,
          taskDescription: stripHtmlTags(submodule.description || ""),
          status: "Completed"
        });
        setSubmittedSubmoduleLink(true);
      }

      let updatedT = tasks;
      let updatedL = logs;

      if (pendingStopLogPayload) {
        updatedL = pendingStopLogPayload.updatedLogs;
        const grpId = pendingTaskForCompletion?.taskGroupId;
        const isGroupedMode = isGroup || grpId || pendingTaskForCompletion?.requireCompletionLink === "Grouped";
        if (isGroupedMode) {
          updatedT = (pendingStopLogPayload.updatedTasks || []).map((t) => {
            const matchGrp = grpId
              ? (t.taskGroupId && t.taskGroupId === grpId)
              : (t.requireCompletionLink === "Grouped" || t.taskGroupId);
            if (matchGrp) {
              return {
                ...t,
                status: "Completed",
                linkAdded: hasLinks ? true : Boolean(t.linkAdded),
                ...(hasLinks ? { completionLink: formattedLinksString, linkDescription: trimmedLinkDesc } : {}),
                completedBy: loggedInUser?.name || employeeName || submodule?.assignedEmployee || "",
                completedByName: loggedInUser?.name || employeeName || submodule?.assignedEmployee || "",
                completedByEmployeeId: currentEmpId || employeeId || "",
                completedAt: new Date().toISOString()
              };
            }
            return t;
          });
        } else {
          const targetId = pendingTaskForCompletion?.id || pendingTaskForCompletion?._id || pendingTaskForCompletion?.taskId;
          updatedT = (pendingStopLogPayload.updatedTasks || []).map((t) => {
            const currId = t.id || t._id || t.taskId;
            const isTarget = (currId && targetId && String(currId) === String(targetId)) || (t.name && t.name === pendingTaskForCompletion?.name);
            if (isTarget) {
              return {
                ...t,
                status: "Completed",
                linkAdded: hasLinks ? true : Boolean(t.linkAdded),
                ...(hasLinks ? { completionLink: formattedLinksString, linkDescription: trimmedLinkDesc } : {}),
                completedBy: loggedInUser?.name || employeeName || submodule?.assignedEmployee || "",
                completedByName: loggedInUser?.name || employeeName || submodule?.assignedEmployee || "",
                completedByEmployeeId: currentEmpId || employeeId || "",
                completedAt: new Date().toISOString()
              };
            }
            return t;
          });
        }
      } else if (pendingTaskForCompletion) {
        const targetId = pendingTaskForCompletion.id || pendingTaskForCompletion._id || pendingTaskForCompletion.taskId;
        const grpId = pendingTaskForCompletion.taskGroupId;
        updatedT = tasks.map((t) => {
          const currId = t.id || t._id || t.taskId;
          const isTarget = (currId && targetId && String(currId) === String(targetId)) || (t.name && t.name === pendingTaskForCompletion.name);
          const isInGroup = grpId
            ? (t.taskGroupId && t.taskGroupId === grpId)
            : (isGroup && (t.requireCompletionLink === "Grouped" || t.taskGroupId));
          if (isTarget || isInGroup) {
            return {
              ...t,
              status: "Completed",
              linkAdded: hasLinks ? true : Boolean(t.linkAdded),
              ...(hasLinks ? { completionLink: formattedLinksString, linkDescription: trimmedLinkDesc } : {}),
              completedBy: loggedInUser?.name || employeeName || submodule?.assignedEmployee || "",
              completedByName: loggedInUser?.name || employeeName || submodule?.assignedEmployee || "",
              completedByEmployeeId: currentEmpId || employeeId || "",
              completedAt: new Date().toISOString()
            };
          }
          return t;
        });
      }

      const allTasksCompleted = updatedT.length > 0 && updatedT.every((t) => t.status === "Completed");
      const hasActiveLogs = updatedL.some((l) => !l.endTime);
      const shouldAutoCompleteSubmodule = pendingSubmoduleForCompletion || (allTasksCompleted && !hasActiveLogs);

      const res = await updateSubmoduleWork(projectId, moduleId, submoduleId, {
        logs: updatedL,
        tasks: updatedT,
        status: shouldAutoCompleteSubmodule ? "Completed" : undefined,
        linkAdded: pendingSubmoduleForCompletion && hasLinks ? true : undefined,
        completionLink: pendingSubmoduleForCompletion && hasLinks ? formattedLinksString : undefined,
        linkDescription: pendingSubmoduleForCompletion && hasLinks ? trimmedLinkDesc : undefined
      });

      if (res && res.success) {
        if (shouldAutoCompleteSubmodule) {
          broadcastProjectUpdate({
            projectId,
            moduleId,
            type: 'SUBMODULE_UPDATED'
          });
          toast.success(pendingSubmoduleForCompletion
            ? (hasLinks
              ? `Submodule "${submodule.name}" completed & link(s) submitted to admin!`
              : `Submodule "${submodule.name}" marked as Completed!`)
            : `Task completed & all tasks finished! Sub-module marked as Completed.`
          );
          setIsTasksModalOpen(false);
          setIsCompletionLinkModalOpen(false);
          navigate(`/employees/my-project/${projectId}/my-work/${moduleId}/submodules`);
          return;
        } else {
          toast.success(hasLinks
            ? `Task "${pendingTaskForCompletion?.name || 'Task'}" completed & link(s) submitted to admin!`
            : `Task "${pendingTaskForCompletion?.name || 'Task'}" marked as Completed.`
          );
          fetchSubmoduleDetails();
        }
      } else {
        toast.error(res?.message || "Failed to update completion status");
      }

      setIsCompletionLinkModalOpen(false);
      setPendingTaskForCompletion(null);
      setPendingSubmoduleForCompletion(false);
      setPendingStopLogPayload(null);
      setCompletionUrls([""]);
      setCompletionLinkDesc("");
    } catch (err) {
      console.error("Submit completion link error:", err);
      toast.error("Failed to submit completion link. Please try again.");
    } finally {
      setIsSubmittingCompletionLink(false);
    }
  };

  // Mark a task Completed directly (without going through a time log).
  // Prompts for a completion link: mandatory if required, optional otherwise (deferred on intermediate grouped tasks).
  const handleCompleteTaskDirectly = (task) => {
    if (logs.some((l) => !l.endTime)) {
      toast.error("Please stop the active running time log before marking this task as completed.");
      return;
    }
    const tId = task?.id || task?._id || task?.taskId;
    const isGroupTask = task?.requireCompletionLink === "Grouped" || Boolean(task?.taskGroupId);
    const isLastTask = !isGroupTask || isLastRemainingTaskInGroup(task);
    const requiresLinkNow = taskRequiresLink(task) && isLastTask;
    const alreadySubmitted = Boolean(task?.linkAdded) || (tId && submittedLinkTaskIds.has(String(tId)));

    if (!isLastTask || alreadySubmitted) {
      completeTaskWithoutLink(task);
      return;
    }

    handleOpenCompletionLinkModalForTask(task, requiresLinkNow);
  };

  const completeTaskWithoutLink = async (task) => {
    if (logs.some((l) => !l.endTime)) {
      toast.error("Please stop the active running time log before marking this task as completed.");
      return;
    }
    const isGroupTask = task?.requireCompletionLink === "Grouped" || task?.taskGroupId;
    const targetId = task.id || task._id || task.taskId;
    const updatedTasks = tasks.map((t) => {
      const currId = t.id || t._id || t.taskId;
      const isTarget = (currId && targetId && String(currId) === String(targetId)) ||
        (t.name && task.name && t.name.trim().toLowerCase() === task.name.trim().toLowerCase());
      if (isTarget) {
        return {
          ...t,
          status: "Completed",
          linkAdded: taskRequiresLink(t) && !isGroupTask ? true : Boolean(t.linkAdded),
          completedBy: loggedInUser?.name || employeeName || submodule?.assignedEmployee || "",
          completedByName: loggedInUser?.name || employeeName || submodule?.assignedEmployee || "",
          completedByEmployeeId: currentEmpId || employeeId || "",
          completedAt: new Date().toISOString()
        };
      }
      return t;
    });

    const allTasksCompleted = updatedTasks.length > 0 && updatedTasks.every((t) => t.status === "Completed");

    if (allTasksCompleted) {
      try {
        const res = await updateSubmoduleWork(projectId, moduleId, submoduleId, {
          tasks: updatedTasks,
          status: "Completed",
        });
        if (res && res.success) {
          broadcastProjectUpdate({
            projectId,
            moduleId,
            type: 'SUBMODULE_UPDATED'
          });
          toast.success(`Task "${task.name}" completed & all tasks finished! Sub-module marked as Completed.`);
          setIsTasksModalOpen(false);
          navigate(`/employees/my-project/${projectId}/my-work/${moduleId}/submodules`);
          return;
        } else {
          toast.error(res?.message || "Failed to update task");
        }
      } catch (err) {
        console.error(err);
        toast.error("Failed to mark task as completed");
      }
      return;
    }

    try {
      const res = await updateSubmoduleWork(projectId, moduleId, submoduleId, {
        tasks: updatedTasks,
      });
      if (res && res.success) {
        if (isGroupTask) {
          toast.success(`Task "${task.name}" completed! Group completion link will be required on the final task.`);
        } else {
          toast.success(`Task "${task.name}" marked as Completed.`);
        }
        fetchSubmoduleDetails();
      } else {
        toast.error(res?.message || "Failed to update task");
      }
    } catch (err) {
      console.error(err);
      toast.error("Failed to mark task as completed");
    }
  };

  // Start time log directly from a Task item in Tasks modal
  const handleStartTaskLog = async (targetTask) => {
    if (!targetTask || isSubmittingLog || startingTaskId) return;

    if (logs.some((l) => !l.endTime)) {
      toast.error("An active time log is already running. Please stop the active time log before starting a new task.");
      return;
    }

    const targetTaskIdVal = targetTask.id || targetTask._id || null;
    const hasAnotherInProgressTask = (tasks || []).some(
      (t) => t.status === "In Progress" && String(t.id || t._id) !== String(targetTaskIdVal)
    );
    if (hasAnotherInProgressTask) {
      toast.error("Another task is already in progress. Please complete or stop the active task before starting a new one.");
      return;
    }

    const taskNameStr = (targetTask.name || targetTask.taskName || "").replace(/<[^>]*>/g, '').trim() || "Untitled Task";
    let taskLogDesc = targetTask.description && targetTask.description.trim()
      ? targetTask.description.trim()
      : taskNameStr;
    // Strip HTML and img tags for timesheet description so it's clean text only
    if (/<[a-z][\s\S]*>/i.test(taskLogDesc)) {
      taskLogDesc = taskLogDesc
        .replace(/<img[^>]*>/gi, '')
        .replace(/<p>\s*(<br\s*\/?>)?\s*<\/p>/gi, '')
        .replace(/<[^>]*>/g, ' ')
        .replace(/\s+/g, ' ')
        .trim() || taskNameStr;
    }

    if (hasManualTimesheetAccess) {
      setLogDescription(taskLogDesc);
      setTargetTaskId(targetTaskIdVal);
      const now = new Date();
      let hours = now.getHours();
      const ampm = hours >= 12 ? "PM" : "AM";
      hours = hours % 12;
      if (hours === 0) hours = 12;
      const minutes = String(now.getMinutes()).padStart(2, "0");
      const hhStr = String(hours).padStart(2, "0");
      setStartLogTime(`${hhStr}:${minutes}`);
      setStartLogAmPm(ampm);
      setIsTasksModalOpen(false);
      setIsLogModalOpen(true);
      return;
    }

    const now = new Date();
    const targetEmpId = currentEmpId || employeeId;
    const targetEmpName = loggedInUser?.name || employeeName;

    // Auto-extract embedded images if taskImages is empty
    let taskImgsList = targetTask.taskImages && targetTask.taskImages.length > 0
      ? [...targetTask.taskImages]
      : (targetTask.taskImage ? [targetTask.taskImage] : []);
    if (taskImgsList.length === 0 && targetTask.description && typeof targetTask.description === "string") {
      const imgRegex = /<img[^>]+src=["']([^"']+)["']/gi;
      let match;
      while ((match = imgRegex.exec(targetTask.description)) !== null) {
        if (match[1] && !taskImgsList.includes(match[1])) {
          taskImgsList.push(match[1]);
        }
      }
    }

    const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
    const newLog = {
      id: String(Date.now()),
      date: todayStr,
      workDate: todayStr,
      description: taskLogDesc,
      startTime: now.toISOString(),
      endTime: null,
      employeeId: targetEmpId,
      employeeName: targetEmpName,
      developer: targetEmpName,
      status: "Pending",
      taskId: targetTaskIdVal,
      taskImage: taskImgsList[0] || "",
      taskImages: taskImgsList,
    };

    // Mark previous logs for this task/description as restarted so Start Again button will not be displayed on them again
    const updatedLogs = logs.map((l) => {
      const matchById = targetTaskIdVal && l.taskId && String(l.taskId) === String(targetTaskIdVal);
      const matchByDesc = (l.description && taskLogDesc && l.description.trim().toLowerCase() === taskLogDesc.trim().toLowerCase()) ||
        (l.description && targetTask.name && l.description.trim().toLowerCase() === targetTask.name.trim().toLowerCase());
      if (matchById || matchByDesc) {
        return { ...l, isRestarted: true };
      }
      return l;
    });
    updatedLogs.push(newLog);

    // Update target task status to "In Progress"
    const updatedTasks = tasks.map((t) =>
      String(t.id || t._id) === String(targetTaskIdVal) ? { ...t, status: "In Progress" } : t
    );

    const newSubmoduleStatus = submodule.status === "Not Started" ? "In Progress" : submodule.status;

    try {
      setStartingTaskId(targetTaskIdVal);
      setIsSubmittingLog(true);
      const res = await updateSubmoduleWork(projectId, moduleId, submoduleId, {
        logs: updatedLogs,
        tasks: updatedTasks,
        status: newSubmoduleStatus,
      });
      if (res && res.success) {
        const timeStr = now.toLocaleTimeString("en-US", {
          hour: "numeric",
          minute: "2-digit",
          hour12: true,
        });
        toast.success(`Started time log for task "${taskNameStr}" at ${timeStr}`);
        setIsTasksModalOpen(false);
        setIsAddTaskFormOpen(false);
        shouldScrollToBottom.current = true;
        fetchSubmoduleDetails();
      }
    } catch (err) {
      console.error(err);
      toast.error("Failed to start time log for task");
    } finally {
      setIsSubmittingLog(false);
      setStartingTaskId(null);
    }
  };

  // Start again (creates a new time log with same work description and click time as startTime)
  const handleStartAgain = async (log) => {
    if (isSubmittingLog || startingAgainLogId) return;
    const now = new Date();
    const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
    if (logs.some((l) => !l.endTime && (!l.date || l.date === todayStr || (l.startTime && l.startTime.startsWith(todayStr))))) {
      toast.error("An active time log is already running. Please stop the active time log before starting a new one.");
      return;
    }
    const logIdVal = log.id || log._id;
    const targetTaskId = log.taskId || null;
    if ((tasks || []).some(t => t.status === "In Progress" && (!targetTaskId || String(t.id || t._id) !== String(targetTaskId)))) {
      toast.error("Another task is already in progress. Please complete or stop the active task before starting a new one.");
      return;
    }
    const logDesc = log.description || log.taskDetails || "";
    const targetTask = targetTaskId ? (tasks || []).find(t => String(t.id || t._id) === String(targetTaskId)) : null;
    const targetEmpId = currentEmpId || employeeId;
    const targetEmpName = loggedInUser?.name || employeeName;
    const newLog = {
      id: String(Date.now()),
      date: todayStr,
      workDate: todayStr,
      description: logDesc,
      startTime: now.toISOString(),
      endTime: null,
      employeeId: targetEmpId,
      employeeName: targetEmpName,
      developer: targetEmpName,
      status: "Pending",
      isRestarted: false,
      taskId: targetTaskId,
      taskImage: log.taskImage || targetTask?.taskImage || "",
      taskImages: (log.taskImages && log.taskImages.length > 0) ? log.taskImages : (targetTask?.taskImages || (log.taskImage ? [log.taskImage] : [])),
    };

    // Mark previous logs for this task/description as restarted so Start Again button will not be displayed on them again
    const updatedLogs = logs.map((l) => {
      const matchById = targetTaskId && l.taskId && String(l.taskId) === String(targetTaskId);
      const matchByDesc = l.description && logDesc && l.description.trim().toLowerCase() === logDesc.trim().toLowerCase();
      if (matchById || matchByDesc || String(l.id || l._id) === String(log.id || log._id)) {
        return { ...l, isRestarted: true };
      }
      return l;
    });
    updatedLogs.push(newLog);

    // If tied to a task, update target task status to "In Progress"
    let updatedTasks = tasks;
    if (targetTaskId) {
      const matchedTaskIndex = tasks.findIndex(
        (t) => String(t.id || t._id) === String(targetTaskId)
      );
      if (matchedTaskIndex !== -1) {
        updatedTasks = tasks.map((t, idx) =>
          idx === matchedTaskIndex ? { ...t, status: "In Progress" } : t
        );
      }
    }

    const newStatus = submodule.status === "Not Started" ? "In Progress" : submodule.status;

    try {
      setStartingAgainLogId(logIdVal);
      setIsSubmittingLog(true);
      const res = await updateSubmoduleWork(projectId, moduleId, submoduleId, {
        logs: updatedLogs,
        tasks: updatedTasks,
        status: newStatus
      });
      if (res && res.success) {
        const timeStr = now.toLocaleTimeString("en-US", {
          hour: "numeric",
          minute: "2-digit",
          hour12: true,
        });
        const matchedIdx = findMatchingTaskIndex(log);
        const matchedTask = matchedIdx !== -1 ? tasks[matchedIdx] : targetTask;
        const taskName = (matchedTask?.name || matchedTask?.taskName || log.taskName || "").replace(/<[^>]*>/g, '').trim();

        if (taskName) {
          toast.success(`Started time log for task "${taskName}" at ${timeStr}`);
        } else {
          toast.success(`Started time log at ${timeStr}`);
        }
        shouldScrollToBottom.current = true;
        fetchSubmoduleDetails();
      }
    } catch (err) {
      console.error(err);
      toast.error("Failed to start new time log");
    } finally {
      setIsSubmittingLog(false);
      setStartingAgainLogId(null);
    }
  };



  // Delete a Time Log Entry
  const handleDeleteLog = async (logId) => {
    const isConfirmed = await confirm({
      title: "Delete Time Log",
      message: "Are you sure you want to delete this time log entry? This action cannot be undone.",
      confirmText: "Delete",
      cancelText: "Cancel",
      type: "danger"
    });
    if (!isConfirmed) return;

    const updatedLogs = logs.filter((log) => String(log.id || log._id) !== String(logId));

    try {
      const res = await updateSubmoduleWork(projectId, moduleId, submoduleId, {
        logs: updatedLogs
      });
      if (res && res.success) {
        toast.success("Time log entry deleted successfully");
        fetchSubmoduleDetails();
      }
    } catch (err) {
      console.error(err);
      toast.error("Failed to delete time log entry");
    }
  };

  // Helper to determine if "Start Again" button should be displayed for a time log entry
  const shouldShowStartAgain = (log, index, logsList) => {
    if (!log.endTime) return false;
    if (log.status === "Completed") return false;
    if (log.isRestarted) return false;

    const logTaskId = log.taskId ? String(log.taskId) : null;
    const logDesc = log.description ? log.description.trim().toLowerCase() : "";

    // Check if there is another log for the same task/description (either active, or created later in the list)
    const hasSubsequentOrActiveLog = logsList.some((otherLog, otherIdx) => {
      if (otherIdx === index) return false;

      const otherTaskId = otherLog.taskId ? String(otherLog.taskId) : null;
      const otherDesc = otherLog.description ? otherLog.description.trim().toLowerCase() : "";

      const sameTask = (logTaskId && otherTaskId && logTaskId === otherTaskId) ||
        (logDesc && otherDesc && logDesc === otherDesc);

      if (!sameTask) return false;

      return !otherLog.endTime || otherIdx > index;
    });

    return !hasSubsequentOrActiveLog;
  };

  if (!submodule) return <div className="p-6 text-center text-on-surface">Loading submodule details...</div>;

  // Used by the Stop Log modal to warn the user upfront whether a completion
  // link will be required next, before they even click "Save & Stop Log".
  const stopModalMatchedTask =
    stoppingLog && isStopModalOpen ? tasks[findMatchingTaskIndex(stoppingLog)] : null;
  const stopModalMatchedTaskId = stopModalMatchedTask ? (stopModalMatchedTask.id || stopModalMatchedTask._id || stopModalMatchedTask.taskId) : null;
  const isStopModalGroupTask = stopModalMatchedTask?.requireCompletionLink === "Grouped" || Boolean(stopModalMatchedTask?.taskGroupId);
  const stopModalRequiresLinkNotice =
    stopStatus === "Completed" &&
    taskRequiresLink(stopModalMatchedTask) &&
    (!isStopModalGroupTask || isLastRemainingTaskInGroup(stopModalMatchedTask)) &&
    !stopModalMatchedTask?.linkAdded &&
    !submittedLinkTaskIds.has(String(stopModalMatchedTaskId));

  const stopModalIsIntermediateGroupTaskNotice =
    stopStatus === "Completed" &&
    isStopModalGroupTask &&
    !isLastRemainingTaskInGroup(stopModalMatchedTask) &&
    !stopModalMatchedTask?.linkAdded &&
    !submittedLinkTaskIds.has(String(stopModalMatchedTaskId));

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Header section */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <div className="flex items-center gap-1.5 text-xs font-semibold text-on-surface-variant/70 mb-1">
            <span className="cursor-pointer hover:text-primary transition-colors" onClick={() => navigate("/employees/my-project")}>Projects</span>
            <Icon name="chevron_right" size={12} className="pointer-events-none" />
            <span className="cursor-pointer hover:text-primary transition-colors" onClick={() => navigate(`/employees/my-project/${projectId}/my-work`)}>My Work</span>
            <Icon name="chevron_right" size={12} className="pointer-events-none" />
            <span className="cursor-pointer hover:text-primary transition-colors" onClick={() => navigate(`/employees/my-project/${projectId}/my-work/${moduleId}/submodules`)}>Sub-Modules</span>
            <Icon name="chevron_right" size={12} className="pointer-events-none" />
            <span className="text-on-surface-variant font-bold">Start Work</span>
          </div>
          <h2 className="text-headline-lg font-headline-lg text-on-surface">
            Sub-Module Work
          </h2>
          <p className="text-body-md text-on-surface-variant mt-1">
            Log time sheets and complete checklist tasks for <span className="font-bold text-primary">"{submodule.name}"</span>
          </p>
        </div>

        <button
          onClick={() => navigate(`/employees/my-project/${projectId}/my-work/${moduleId}/submodules`)}
          className="px-5 py-2 border border-outline-variant/30 text-on-surface hover:text-primary hover:border-primary/50 hover:bg-primary/5 rounded-lg font-bold text-label-md transition-colors cursor-pointer flex items-center gap-1.5"
        >
          <Icon name="arrow_back" size={18} />
          Back to Sub-Modules
        </button>
      </div>

      {/* Submodule Metadata Details Card */}
      <div className="bg-white rounded-xl p-5 border border-outline-variant/30 shadow-sm grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-5">
        <div>
          <span className="text-[10px] font-bold text-on-surface-variant/60 uppercase tracking-wider block">Submodule Name</span>
          <span className="text-sm font-bold text-on-surface">{submodule.name}</span>
        </div>
        <div>
          <span className="text-[10px] font-bold text-on-surface-variant/60 uppercase tracking-wider block">Status</span>
          <div className="mt-1">
            <span className={`inline-block px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${getStatusColor(submodule.status || "Not Started")}`}>
              {submodule.status || "Not Started"}
            </span>
          </div>
        </div>
        <div>
          <span className="text-[10px] font-bold text-on-surface-variant/60 uppercase tracking-wider block">
            Estimated Duration
          </span>

          <span className="text-sm font-bold text-primary block mt-1">
            {calculateEstimatedDuration(submodule)}
          </span>
        </div>

        <div>
          <span className="text-[10px] font-bold text-on-surface-variant/60 uppercase tracking-wider block">
            Actual Logged Time
          </span>

          <span className="text-sm font-bold text-primary block mt-1">
            {calculateTotalLoggedTime(logs)}
          </span>
        </div>

        {(submodule.linkUrl || submodule.linkId) && (
          <div>
            <span className="text-[10px] font-bold text-on-surface-variant/60 uppercase tracking-wider block">Reference Link</span>
            {(() => {
              const link = submodule.linkUrl || submodule.linkId;
              const href = link.startsWith('http://') || link.startsWith('https://') ? link : `https://${link}`;
              return (
                <a
                  href={href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-xs text-primary hover:underline font-bold mt-1"
                  title={link}
                >
                  <Icon name="link" size={14} />
                  <span className="truncate max-w-[200px]">{link}</span>
                </a>
              );
            })()}
          </div>
        )}

        {submodule.completionLink && (
          <div>
            <span className="text-[10px] font-bold text-emerald-700/80 uppercase tracking-wider block">Submitted Link(s)</span>
            {renderParsedLinks(submodule.completionLink, "text-emerald-600")}
          </div>
        )}

        {submodule.description && (
          <div className="col-span-1 sm:col-span-2 md:col-span-4 pt-3 border-t border-outline-variant/10">
            <span className="text-[10px] font-bold text-on-surface-variant/60 uppercase tracking-wider block mb-1">Description</span>
            {(() => {
              if (/<[a-z][\s\S]*>/i.test(submodule.description)) {
                const textOnly = submodule.description
                  .replace(/<img[^>]*>/gi, '')
                  .replace(/<p>\s*(<br\s*\/?>)?\s*<\/p>/gi, '')
                  .trim();
                const plain = textOnly.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
                if (plain) {
                  return (
                    <div
                      className="prose prose-sm max-w-none text-xs text-on-surface-variant leading-relaxed [&_p]:my-1"
                      dangerouslySetInnerHTML={{ __html: textOnly }}
                    />
                  );
                }
                return null;
              }
              return (
                <p className="text-xs text-on-surface-variant leading-relaxed whitespace-pre-wrap">{submodule.description}</p>
              );
            })()}
          </div>
        )}

        {/* View Task Images & Details Button in Metadata Card (Always Visible) */}
        <div className="col-span-1 sm:col-span-2 md:col-span-4 pt-3 border-t border-outline-variant/10 flex items-center justify-between flex-wrap gap-2">
          {(() => {
            let allSubImgs = submodule.taskImages?.length ? submodule.taskImages : (submodule.taskImage ? [submodule.taskImage] : []);
            if (allSubImgs.length === 0 && tasks.length > 0) {
              const tWithImg = tasks.find(t => t.taskImage || (t.taskImages && t.taskImages.length > 0));
              if (tWithImg) {
                allSubImgs = tWithImg.taskImages?.length ? tWithImg.taskImages : (tWithImg.taskImage ? [tWithImg.taskImage] : []);
              }
            }
            return (
              <button
                type="button"
                onClick={() => handleOpenImageViewModal(
                  allSubImgs,
                  submodule.name,
                  submodule.description
                )}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 rounded-lg text-xs font-bold transition-all cursor-pointer shadow-2xs"
                title="View Submodule & Task Images (Always Available)"
              >
                <Icon name="visibility" size={16} />
                <span>View {allSubImgs.length > 0 ? `Images (${allSubImgs.length}) & Details` : "Description & Details"}</span>
              </button>
            );
          })()}
        </div>
      </div>

      {/* Task management and time logs buttons */}
      <div className="flex flex-col sm:flex-row justify-between items-center gap-4 mt-6">
        <div className="flex flex-wrap items-center gap-2.5 w-full sm:w-auto">
          <button
            onClick={() => setIsTasksModalOpen(true)}
            className="flex-1 sm:flex-initial h-11 inline-flex items-center justify-center gap-1.5 px-5 border border-outline-variant/30 bg-white text-on-surface hover:text-primary hover:border-primary/50 hover:bg-primary/5 rounded-lg font-bold text-sm transition-all cursor-pointer shadow-sm whitespace-nowrap"
          >
            <Icon name="task" size={20} className="text-on-surface-variant" />
            Tasks Checklist ({tasks.length})
          </button>

          {submodule.status !== "Completed" && tasks.length > 0 && tasks.every(t => t.status === "Completed") && (
            <button
              onClick={async () => {
                if (logs.some((l) => !l.endTime)) {
                  toast.error("Please stop the active running time log before completing this sub-module.");
                  return;
                }
                try {
                  const res = await updateSubmoduleWork(projectId, moduleId, submoduleId, {
                    status: "Completed"
                  });
                  if (res && res.success) {
                    broadcastProjectUpdate({
                      projectId,
                      moduleId,
                      type: 'SUBMODULE_UPDATED'
                    });
                    toast.success(`Sub-module "${submodule.name}" marked as Completed!`);
                    navigate(`/employees/my-project/${projectId}/my-work/${moduleId}/submodules`);
                  } else {
                    toast.error(res?.message || "Failed to complete sub-module");
                  }
                } catch (err) {
                  console.error(err);
                  toast.error("Failed to complete sub-module");
                }
              }}
              className="flex-1 sm:flex-initial h-11 inline-flex items-center justify-center gap-1.5 px-5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg font-bold text-sm transition-all cursor-pointer shadow-md shadow-emerald-600/20 whitespace-nowrap"
            >
              <Icon name="check_circle" size={20} />
              Complete Sub-Module
            </button>
          )}

          {submodule.status !== "Completed" && (
            <button
              onClick={handleOpenStartModal}
              disabled={logs.some((l) => !l.endTime) || (tasks || []).some((t) => t.status === "In Progress")}
              className="flex-1 sm:flex-initial h-11 inline-flex items-center justify-center gap-1.5 px-5 bg-primary text-white rounded-lg font-bold text-sm hover:brightness-110 active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed transition-all cursor-pointer shadow-md shadow-primary/10 whitespace-nowrap"
              title={
                logs.some((l) => !l.endTime) || (tasks || []).some((t) => t.status === "In Progress")
                  ? "Another task is already in progress. Please stop or complete it before starting a new time log."
                  : "Start New Time Log"
              }
            >
              <Icon name="add" size={20} />
              Start New Time Log
            </button>
          )}
        </div>
      </div>

      {/* Time Logs Table */}
      <div className="bg-white rounded-xl shadow-sm border border-outline-variant/30 overflow-hidden">
        <div className="p-4 border-b border-outline-variant/20 bg-surface-container/10">
          <h3 className="text-title-md font-bold text-on-surface">Sub-Module Time Logs</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[750px]">
            <thead>
              <tr className="bg-surface-container/30 border-b border-outline-variant/20">
                <th className="py-3 px-4 text-xs font-bold text-on-surface-variant uppercase tracking-wider w-[60px]">
                  S.No.
                </th>
                <th className="py-3 px-4 text-xs font-bold text-on-surface-variant uppercase tracking-wider">
                  Description / Work Logged
                </th>
                <th className="py-3 px-4 text-xs font-bold text-on-surface-variant uppercase tracking-wider w-[140px]">
                  Date
                </th>
                <th className="py-3 px-4 text-xs font-bold text-on-surface-variant uppercase tracking-wider w-[100px] text-center">
                  Start Time
                </th>
                <th className="py-3 px-4 text-xs font-bold text-on-surface-variant uppercase tracking-wider w-[100px] text-center">
                  End Time
                </th>
                <th className="py-3 px-4 text-xs font-bold text-on-surface-variant uppercase tracking-wider w-[110px] text-center">
                  Duration
                </th>
                <th className="py-3 px-4 text-xs font-bold text-on-surface-variant uppercase tracking-wider w-[120px] text-center">
                  Status
                </th>
                <th className="py-3 px-4 text-xs font-bold text-on-surface-variant uppercase tracking-wider w-[160px] text-center">
                  Action
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-outline-variant/20">
              {isLoading ? (
                <TableLoader
                  colSpan={8}
                  message="Loading time logs..."
                  subMessage="Fetching submodule activity entries."
                  icon="timer"
                />
              ) : logs.length > 0 ? (
                logs.map((log, index) => {
                  const logDateFormatted = log.startTime
                    ? formatDisplayDate(log.startTime.split("T")[0])
                    : formatDisplayDate(new Date().toISOString().split("T")[0]);

                  const startTimeFormatted = log.startTime
                    ? new Date(log.startTime).toLocaleTimeString("en-US", {
                      hour: "numeric",
                      minute: "2-digit",
                      hour12: true,
                    })
                    : "—";

                  const endTimeFormatted = log.endTime
                    ? new Date(log.endTime).toLocaleTimeString("en-US", {
                      hour: "numeric",
                      minute: "2-digit",
                      hour12: true,
                    })
                    : "In Progress";

                  return (
                    <tr key={log.id} className="hover:bg-surface-container-lowest/50 transition-colors">
                      <td className="py-3 px-4 text-sm font-semibold text-on-surface-variant">
                        {index + 1}
                      </td>
                      <td className="py-3 px-4 text-sm font-semibold text-on-surface leading-relaxed">
                        {(() => {
                          const matchedTaskIndex = findMatchingTaskIndex(log);
                          const matchedTask = matchedTaskIndex !== -1 ? tasks[matchedTaskIndex] : null;

                          // 1. Resolve images: strictly for THIS log / matched task
                          let allTaskImgs = log.taskImages?.length
                            ? [...log.taskImages]
                            : (log.taskImage ? [log.taskImage] : []);

                          if (allTaskImgs.length === 0 && matchedTask) {
                            allTaskImgs = matchedTask.taskImages?.length
                              ? [...matchedTask.taskImages]
                              : (matchedTask.taskImage ? [matchedTask.taskImage] : []);
                          }

                          // Auto-extract embedded image from description if any
                          if (allTaskImgs.length === 0 && (matchedTask?.description || log.description)) {
                            const descToCheck = matchedTask?.description || log.description;
                            if (typeof descToCheck === "string") {
                              const imgRegex = /<img[^>]+src=["']([^"']+)["']/gi;
                              let match;
                              while ((match = imgRegex.exec(descToCheck)) !== null) {
                                if (match[1] && !allTaskImgs.includes(match[1])) {
                                  allTaskImgs.push(match[1]);
                                }
                              }
                            }
                          }

                          const taskDesc = matchedTask?.description || submodule?.description || "";
                          const fullDescToView = taskDesc && taskDesc.trim().toLowerCase() !== (log.description || "").trim().toLowerCase()
                            ? `${log.description}\n\nTask Details: ${taskDesc}`
                            : (taskDesc || log.description);

                          const raw = log.description || "";
                          let cleanText = raw;
                          if (typeof raw === "string" && /<[a-z][\s\S]*>/i.test(raw)) {
                            cleanText = raw
                              .replace(/<img[^>]*>/gi, '')
                              .replace(/<p>\s*(<br\s*\/?>)?\s*<\/p>/gi, '')
                              .replace(/<[^>]*>/g, ' ')
                              .replace(/\s+/g, ' ')
                              .trim();
                          }

                          const logKey = log.id || log._id || index;
                          const isExpanded = Boolean(expandedDescLogs[logKey]);
                          // Check if description is long (approx > 140 chars or has newlines)
                          const isLongDesc = typeof cleanText === "string" && (cleanText.length > 130 || cleanText.includes('\n'));
                          const hasImages = allTaskImgs && allTaskImgs.length > 0;
                          const modalTitle = matchedTask?.name || submodule?.name || "Task Description & Details";

                          return (
                            <div className="space-y-1.5 max-w-xl">
                              {/* 4-line clamped description (or expanded) */}
                              <div
                                className={`text-sm font-semibold text-on-surface leading-relaxed whitespace-pre-wrap ${!isExpanded ? "line-clamp-4" : ""
                                  }`}
                                style={
                                  !isExpanded
                                    ? {
                                      display: "-webkit-box",
                                      WebkitLineClamp: 4,
                                      WebkitBoxOrient: "vertical",
                                      overflow: "hidden",
                                    }
                                    : {}
                                }
                              >
                                {cleanText || <span className="text-slate-400 italic font-normal">No description provided</span>}
                              </div>

                              {/* Action row: "... View Details" (Eye Icon) + Inline Show More/Less */}
                              <div className="flex items-center gap-2 pt-0.5 flex-wrap">
                                <button
                                  type="button"
                                  onClick={() => handleOpenImageViewModal(
                                    allTaskImgs,
                                    modalTitle,
                                    fullDescToView
                                  )}
                                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-bold text-blue-700 bg-blue-50 hover:bg-blue-100 border border-blue-200 shadow-2xs transition-all cursor-pointer group"
                                  title="Click to view all description & details in popup"
                                >
                                  {isLongDesc && <span className="font-bold tracking-wider text-blue-500">...</span>}
                                  <Icon name="visibility" size={15} className="text-blue-600 group-hover:scale-110 transition-transform" />
                                  <span>View Details</span>
                                </button>

                                {isLongDesc && (
                                  <button
                                    type="button"
                                    onClick={() => toggleExpandDesc(logKey)}
                                    className="text-xs font-semibold text-slate-500 hover:text-slate-800 hover:underline cursor-pointer transition-colors"
                                  >
                                    {isExpanded ? "Show Less" : "Show More"}
                                  </button>
                                )}

                                {hasImages && (
                                  <span className="text-[10px] font-bold px-1.5 py-0.2 rounded bg-blue-50 text-blue-700 border border-blue-200">
                                    Image ({allTaskImgs.length})
                                  </span>
                                )}
                              </div>
                            </div>
                          );
                        })()}
                      </td>
                      <td className="py-3 px-4 text-xs text-on-surface-variant font-medium">
                        {logDateFormatted}
                      </td>
                      <td className="py-3 px-4 text-xs text-on-surface-variant font-medium text-center">
                        {startTimeFormatted}
                      </td>
                      <td className="py-3 px-4 text-xs text-on-surface-variant font-medium text-center">
                        <span className={log.endTime ? "" : "text-amber-600 font-bold italic"}>
                          {endTimeFormatted}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-xs text-primary font-bold text-center">
                        {calculateDuration(log.startTime, log.endTime)}
                      </td>
                      <td className="py-3 px-4 text-center">
                        <span
                          className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${log.status === "Completed"
                            ? "bg-emerald-50 border-emerald-200 text-emerald-700"
                            : "bg-amber-50 border-amber-200 text-amber-700"
                            }`}
                        >
                          <Icon name={log.status === "Completed" ? "check_circle" : "pending"} size={12} />
                          {log.status === "Completed" ? "Completed" : "Pending"}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-center">
                        <div className="flex items-center justify-center">
                          {!log.endTime ? (
                            <button
                              onClick={() => handleOpenStopModal(log)}
                              className="px-3 py-1.5 bg-error text-white hover:bg-error/90 rounded-lg text-xs font-bold transition-all cursor-pointer inline-flex items-center gap-1.5 shadow-sm active:scale-95"
                              title="Stop this time log and specify end time & status"
                            >
                              <Icon name="stop" size={16} />
                              <span>Stop</span>
                            </button>
                          ) : shouldShowStartAgain(log, index, logs) ? (
                            <button
                              onClick={() => handleStartAgain(log)}
                              disabled={isSubmittingLog || Boolean(startingAgainLogId) || logs.some((l) => !l.endTime) || (tasks || []).some((t) => t.status === "In Progress" && (!log.taskId || String(t.id || t._id) !== String(log.taskId)))}
                              className="px-3 py-1.5 bg-emerald-600 text-white hover:bg-emerald-700 disabled:opacity-50 disabled:cursor-not-allowed rounded-lg text-xs font-bold transition-all cursor-pointer inline-flex items-center gap-1.5 shadow-sm active:scale-95"
                              title={
                                logs.some((l) => !l.endTime) || (tasks || []).some((t) => t.status === "In Progress" && (!log.taskId || String(t.id || t._id) !== String(log.taskId)))
                                  ? "Another task is already in progress. Please stop or complete it first."
                                  : "Start new log with same work description"
                              }
                            >
                              <Icon
                                name={startingAgainLogId === (log.id || log._id) ? "refresh" : "play_arrow"}
                                className={startingAgainLogId === (log.id || log._id) ? "animate-spin" : ""}
                                size={16}
                              />
                              <span>{startingAgainLogId === (log.id || log._id) ? "Starting..." : "Start Again"}</span>
                            </button>
                          ) : (
                            <span className="text-xs text-on-surface-variant/40 italic font-medium">—</span>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td colSpan="8" className="py-12 text-center text-sm text-on-surface-variant font-medium">
                    No time logs recorded for this submodule. Click "Add Log Entry" to start recording your time.
                  </td>
                </tr>
              )}
            </tbody>
            {logs.length > 0 && (
              <tfoot>
                <tr className="bg-surface-container/20 border-t border-outline-variant/30 font-bold">
                  <td colSpan="5" className="py-3.5 px-4 text-sm text-on-surface text-right">
                    Total Time Logged:
                  </td>
                  <td className="py-3.5 px-4 text-xs text-primary font-bold text-center">
                    {calculateTotalLoggedTime(logs)}
                  </td>
                  <td colSpan="2" className="py-3.5 px-4"></td>
                </tr>
              </tfoot>
            )}
          </table>
          <div ref={logsEndRef} />
        </div>
      </div>

      {/* 1. Tasks Pop list of tasks Modal */}
      {isTasksModalOpen && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-slate-900/60 backdrop-blur-md transition-opacity" onClick={() => { setIsTasksModalOpen(false); setIsAddTaskFormOpen(false); }} />
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-[850px] overflow-hidden relative z-10 animate-toast-in border border-slate-100 flex flex-col max-h-[90vh]">
            <div className="px-6 py-4 border-b border-slate-100 flex justify-between items-center bg-slate-50/80 flex-shrink-0">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-primary/10 text-primary flex items-center justify-center font-bold">
                  <Icon name="task" size={20} />
                </div>
                <h3 className="text-title-md font-bold text-slate-800">
                  Assigned Sub-module Tasks
                </h3>
              </div>

              <div className="flex items-center gap-3">
                <button
                  onClick={() => { setIsTasksModalOpen(false); setIsAddTaskFormOpen(false); }}
                  className="p-1.5 rounded-full text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 transition-colors cursor-pointer flex items-center justify-center"
                >
                  <Icon name="close" size={18} />
                </button>
              </div>
            </div>

            {/* Tasks list header button */}

            <div className="p-6 overflow-y-auto flex-1 min-h-0">
              <div className="space-y-3">
                {tasks.length > 0 ? (
                  tasks.map((t) => {
                    const currentTaskId = t.id || t._id;
                    const hasActiveLog = logs.some(
                      (l) => !l.endTime && String(l.taskId) === String(currentTaskId)
                    );
                    const taskMinutes = getTaskLoggedMinutes(currentTaskId);
                    const taskLogs = logs.filter((l) => String(l.taskId) === String(currentTaskId));
                    const requiresLinkForTask = taskRequiresLink(t);

                    const taskLink = t.linkId
                      ? (projectLinks.find((l) => String(l.id || l._id) === String(t.linkId)) || (typeof t.linkId === "object" ? t.linkId : null))
                      : (t.linkUrl || t.url ? { url: t.linkUrl || t.url, name: t.linkName || t.name } : null);

                    const isTaskDone = t.status === "Completed" || t.linkAdded || submittedLinkTaskIds.has(String(currentTaskId));

                    return (
                      <div
                        key={currentTaskId}
                        className="p-4 rounded-xl border border-slate-200/80 bg-white hover:border-primary/30 hover:shadow-sm transition-all space-y-3"
                      >
                        {/* Top: Task Details & Actions */}
                        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
                          <div className="flex items-center gap-2 flex-wrap min-w-0 flex-1">
                            <span className="font-bold text-slate-800 text-sm break-words">{t.name}</span>
                            {t.latestReviewLabel && (
                              <button
                                type="button"
                                onClick={() => setReviewPopupTask(t)}
                                className={`px-2 py-0.5 rounded-md text-[10px] font-bold border flex-shrink-0 cursor-pointer hover:brightness-95 ${
                                  t.adminReviewStatus === "Fixed"
                                    ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                                    : t.adminReviewStatus === "Correction"
                                      ? "bg-amber-50 text-amber-700 border-amber-200"
                                      : "bg-indigo-50 text-indigo-700 border-indigo-200"
                                }`}
                                title="Click to view Admin Correction / Update details"
                              >
                                {t.latestReviewLabel}
                              </button>
                            )}
                            <span className="px-2 py-0.5 bg-slate-100 text-slate-600 rounded-md text-[10px] font-bold border border-slate-200/70 flex-shrink-0">
                              {t.type || "Feature"}
                            </span>
                            <span className="px-2 py-0.5 bg-slate-50 text-slate-500 rounded-md text-[10px] font-medium border border-slate-200/60 flex-shrink-0 inline-flex items-center gap-1">
                              <Icon name="schedule" size={12} className="text-slate-400" />
                              <span>Added: {formatTaskDateTime(t.creationDate || t.createdAt || currentTaskId)}</span>
                            </span>
                            {requiresLinkForTask && !isTaskDone && (
                              (t.requireCompletionLink === "Grouped" || t.taskGroupId) ? (
                                <span className="px-2 py-0.5 bg-indigo-50 text-indigo-700 rounded-md text-[10px] font-bold border border-indigo-200 flex-shrink-0 inline-flex items-center gap-1" title={t.groupTitle || 'Grouped Task'}>
                                  <Icon name="link" size={11} />
                                  {t.groupTitle ? `${t.groupTitle} (Shared Link)` : 'Shared Link'}
                                </span>
                              ) : (
                                <span className="px-2 py-0.5 bg-purple-50 text-purple-700 rounded-md text-[10px] font-bold border border-purple-200 flex-shrink-0">
                                  Link Required
                                </span>
                              )
                            )}
                            {taskLink && taskLink.url && (
                              <a
                                href={taskLink.url.startsWith("http") ? taskLink.url : `https://${taskLink.url}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="px-2.5 py-0.5 bg-blue-50 text-blue-700 hover:bg-blue-100 rounded-md text-[10px] font-bold border border-blue-200 flex-shrink-0 inline-flex items-center gap-1 max-w-[280px] sm:max-w-[360px]"
                                title={`${taskLink.name ? taskLink.name + ': ' : ''}${taskLink.url}`}
                              >
                                <Icon name="link" size={13} className="flex-shrink-0" />
                                <span className="truncate">
                                  {taskLink.name ? `${taskLink.name} (${taskLink.url})` : taskLink.url}
                                </span>
                                <Icon name="open_in_new" size={11} className="flex-shrink-0" />
                              </a>
                            )}
                          </div>

                          <div className="flex items-center gap-2.5 w-full sm:w-auto justify-between sm:justify-end pt-2 sm:pt-0 border-t sm:border-t-0 border-slate-100 flex-shrink-0 flex-wrap">
                            {(() => {
                              const displayTaskSt = isTaskDone ? "Completed" : (t.status || "Not Started");
                              let badgeColor = "bg-slate-100 border-slate-200 text-slate-700";
                              if (displayTaskSt === "Completed") badgeColor = "bg-emerald-50 border-emerald-200 text-emerald-700";
                              else if (displayTaskSt === "In Progress") badgeColor = "bg-blue-50 border-blue-200 text-blue-700";
                              else if (displayTaskSt === "Pause" || displayTaskSt === "Pending") badgeColor = "bg-orange-50 border-orange-200 text-orange-700";
                              return (
                                <span className={`inline-block px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${badgeColor}`}>
                                  {displayTaskSt}
                                </span>
                              );
                            })()}

                            {isTaskDone ? (
                              <span className="text-xs text-emerald-600 font-bold inline-flex items-center gap-1">
                                <Icon name="check_circle" size={15} /> Completed
                              </span>
                            ) : hasActiveLog ? (
                              <span className="px-3 py-1 bg-blue-50 text-blue-700 border border-blue-200 text-xs font-bold rounded-lg inline-flex items-center gap-1">
                                <Icon name="schedule" size={13} className="animate-spin" /> Logging...
                              </span>
                            ) : (
                              <div className="flex items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() => handleStartTaskLog(t)}
                                  disabled={isSubmittingLog || Boolean(startingTaskId) || logs.some((l) => !l.endTime) || (tasks || []).some((task) => task.status === "In Progress" && String(task.id || task._id) !== String(t.id || t._id))}
                                  className="px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 disabled:cursor-not-allowed text-white rounded-xl text-xs font-bold transition-all cursor-pointer inline-flex items-center gap-1.5 shadow-sm shadow-emerald-600/20 active:scale-95"
                                  title={
                                    logs.some((l) => !l.endTime) || (tasks || []).some((task) => task.status === "In Progress" && String(task.id || task._id) !== String(t.id || t._id))
                                      ? "Another task is already in progress. Please stop or complete it first."
                                      : "Start time log for this task"
                                  }
                                >
                                  <Icon
                                    name={startingTaskId === (t.id || t._id) ? "refresh" : "play_arrow"}
                                    className={startingTaskId === (t.id || t._id) ? "animate-spin" : ""}
                                    size={15}
                                  />
                                  <span>{startingTaskId === (t.id || t._id) ? "Starting..." : "Start Log"}</span>
                                </button>
                                {(() => {
                                  const isGrp = t.requireCompletionLink === "Grouped" || Boolean(t.taskGroupId);
                                  const needsLinkNow = requiresLinkForTask && (!isGrp || isLastRemainingTaskInGroup(t));
                                  return (
                                    <button
                                      type="button"
                                      onClick={() => handleCompleteTaskDirectly(t)}
                                      className="px-3.5 py-1.5 bg-white border border-emerald-300 text-emerald-700 hover:bg-emerald-50 rounded-xl text-xs font-bold transition-all cursor-pointer inline-flex items-center gap-1.5 active:scale-95"
                                      title={needsLinkNow ? "Provide a completion link to mark this task done" : (isGrp ? "Mark completed (link will be required on the final task)" : "Mark this task as completed")}
                                    >
                                      <Icon name={needsLinkNow ? "link" : "check_circle"} size={15} />
                                      <span>Mark Complete</span>
                                    </button>
                                  );
                                })()}
                              </div>
                            )}

                            {taskCanEdit && (
                              <button
                                onClick={async () => {
                                  const ok = await confirm({
                                    title: "Delete Task",
                                    message: `Delete task "${t.name}"? This cannot be undone.`,
                                    confirmText: "Delete",
                                    cancelText: "Cancel",
                                    type: "danger"
                                  });
                                  if (!ok) return;
                                  try {
                                    const res = await deleteTaskByEmployee(projectId, moduleId, submoduleId, currentTaskId);
                                    if (res && res.success) {
                                      toast.success(`Task "${t.name}" deleted.`);
                                      fetchSubmoduleDetails();
                                    } else {
                                      toast.error(res?.message || "Failed to delete task");
                                    }
                                  } catch (err) {
                                    toast.error("Failed to delete task");
                                  }
                                }}
                                className="p-1.5 text-red-500 hover:bg-red-50 rounded-lg transition-colors cursor-pointer inline-flex items-center justify-center"
                                title="Delete Task"
                              >
                                <Icon name="delete" size={16} />
                              </button>
                            )}
                          </div>
                        </div>

                        {/* Middle: Description */}
                        {t.description && (
                          <div className="mt-2.5 pt-3 border-t border-slate-100 flex items-start gap-2.5 text-sm leading-relaxed bg-slate-50 border border-slate-200/70 p-3 rounded-xl overflow-hidden shadow-xs">
                            <div className="min-w-0 flex-1 break-words">
                              <span className="font-bold text-slate-800 mr-1.5 text-sm block mb-1">Description:</span>
                              {(() => {
                                if (/<[a-z][\s\S]*>/i.test(t.description)) {
                                  // Strip <img> tags so images are not rendered directly inside the card
                                  const textOnlyHtml = t.description
                                    .replace(/<img[^>]*>/gi, '')
                                    .replace(/<p>\s*(<br\s*\/?>)?\s*<\/p>/gi, '')
                                    .trim();
                                  const plainText = textOnlyHtml.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();

                                  if (plainText) {
                                    return (
                                      <div
                                        className="prose prose-sm max-w-none text-sm text-slate-700 leading-relaxed [&_p]:my-1"
                                        dangerouslySetInnerHTML={{ __html: textOnlyHtml }}
                                      />
                                    );
                                  }
                                  return (
                                    <span className="inline-flex items-center gap-1 text-xs text-blue-600 bg-blue-50 px-2 py-0.5 rounded-md font-medium border border-blue-200">
                                      <Icon name="image" size={14} /> Image Attached (view details below)
                                    </span>
                                  );
                                }
                                return (
                                  <span className="text-slate-700 font-medium text-sm whitespace-pre-wrap">{t.description}</span>
                                );
                              })()}
                            </div>
                          </div>
                        )}

                        {/* Attached Task Image / Details View Button (Available in All States: Completed, In Progress, Pending) */}
                        <div className="mt-2 flex items-center gap-2 flex-wrap">
                          {(t.latestReviewLabel || (Array.isArray(t.reviewHistory) && t.reviewHistory.length > 0)) && (
                            <button
                              type="button"
                              onClick={() => setReviewPopupTask(t)}
                              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold border shadow-2xs transition-all cursor-pointer ${
                                t.adminReviewStatus === "Fixed"
                                  ? "bg-emerald-50 text-emerald-700 hover:bg-emerald-100 border-emerald-200"
                                  : t.adminReviewStatus === "Correction"
                                    ? "bg-amber-50 text-amber-700 hover:bg-amber-100 border-amber-200"
                                    : "bg-indigo-50 text-indigo-700 hover:bg-indigo-100 border-indigo-200"
                              }`}
                              title="View Admin Correction / Update details"
                            >
                              <Icon name="visibility" size={15} />
                              <span>View {t.latestReviewLabel || "Review"}</span>
                            </button>
                          )}
                          {(() => {
                            let imgs = t.taskImages?.length ? [...t.taskImages] : (t.taskImage ? [t.taskImage] : []);
                            // Auto-extract embedded image from description if any
                            if (imgs.length === 0 && t.description && typeof t.description === "string") {
                              const imgRegex = /<img[^>]+src=["']([^"']+)["']/gi;
                              let match;
                              while ((match = imgRegex.exec(t.description)) !== null) {
                                if (match[1] && !imgs.includes(match[1])) {
                                  imgs.push(match[1]);
                                }
                              }
                            }
                            const hasDesc = Boolean(t.description && t.description.trim());
                            if (imgs.length === 0 && !hasDesc) return null;
                            return (
                              <button
                                type="button"
                                onClick={() => handleOpenImageViewModal(imgs, t.name, t.description)}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold bg-blue-50 text-blue-700 hover:bg-blue-100 border border-blue-200 shadow-2xs transition-all cursor-pointer"
                                title="View Task Image & Description"
                              >
                                <Icon name="visibility" size={15} />
                                <span>View {imgs.length > 0 ? `Image (${imgs.length}) & Details` : "Description & Details"}</span>
                              </button>
                            );
                          })()}
                        </div>

                        {/* Submitted Completion Links */}
                        {t.completionLink && (
                          <div className="mt-2 pt-2 border-t border-slate-100 text-xs">
                            <span className="font-bold text-emerald-700 block text-[11px] uppercase tracking-wider">Submitted Completion Link(s):</span>
                            {renderParsedLinks(t.completionLink, "text-emerald-600")}
                          </div>
                        )}
                      </div>
                    );
                  })
                ) : (
                  <div className="p-8 text-center text-xs text-slate-400 italic bg-slate-50 rounded-xl border border-dashed border-slate-200">
                    No tasks created under this submodule.
                  </div>
                )}
              </div>
            </div>
            <div className="px-6 py-4 bg-slate-50/80 border-t border-slate-100 flex justify-end flex-shrink-0">
              <button
                onClick={() => { setIsTasksModalOpen(false); setIsAddTaskFormOpen(false); }}
                className="px-5 py-2 border border-slate-300 rounded-xl font-bold text-xs text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer shadow-sm"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Add Task Modal Pop-up (Admin Style) */}
      {isAddTaskFormOpen && (
        <div className="fixed inset-0 z-[110] flex items-center justify-center p-4">
          <div
            className="absolute inset-0 bg-black/50 backdrop-blur-sm"
            onClick={() => {
              if (!isAddingTask) {
                setIsAddTaskFormOpen(false);
                setNewTaskName("");
                setNewTaskDesc("");
                setTaskDescMode("text");
                setTaskImages([]);
              }
            }}
          />

          <div className="relative z-10 w-full max-w-[900px] max-h-[90vh] bg-white rounded-2xl shadow-2xl overflow-hidden border border-slate-200 flex flex-col animate-toast-in">
            {/* ================= HEADER ================= */}
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-white shrink-0">
              <h3 className="text-lg font-bold text-slate-800 flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-emerald-600 flex items-center justify-center text-white shadow-sm">
                  <Icon name="add" size={18} />
                </div>
                Add New Task
              </h3>

              <button
                type="button"
                onClick={() => {
                  if (!isAddingTask) {
                    setIsAddTaskFormOpen(false);
                    setNewTaskName("");
                    setNewTaskDesc("");
                    setTaskDescMode("text");
                    setTaskImages([]);
                  }
                }}
                disabled={isAddingTask}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors cursor-pointer"
              >
                <Icon name="close" size={20} />
              </button>
            </div>

            {/* ================= FORM ================= */}
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!newTaskName.trim()) {
                  toast.error("Task name is required");
                  return;
                }
                setIsAddingTask(true);
                try {
                  let finalImages = [...taskImages];
                  if (finalImages.length === 0 && newTaskDesc) {
                    const regex = /(?:data-relative-url="([^"]+)"|src="([^"]+)")/g;
                    let m;
                    while ((m = regex.exec(newTaskDesc)) !== null) {
                      const u = m[1] || m[2];
                      if (u && (u.includes('/uploads/') || u.startsWith('http') || u.startsWith('data:image/'))) {
                        if (!finalImages.includes(u)) {
                          finalImages.push(u);
                        }
                      }
                    }
                  }

                  const res = await addTaskByEmployee(projectId, moduleId, submoduleId, {
                    taskName: newTaskName.trim(),
                    description: newTaskDesc.trim(),
                    type: newTaskType,
                    linkId: newTaskLinkId,
                    taskImage: finalImages[0] || "",
                    taskImages: finalImages,
                    creationDate: new Date().toISOString()
                  });
                  if (res && res.success) {
                    toast.success(`Task "${newTaskName.trim()}" added!`);
                    setIsAddTaskFormOpen(false);
                    setNewTaskName("");
                    setNewTaskDesc("");
                    setTaskDescMode("text");
                    setTaskImages([]);
                    fetchSubmoduleDetails();
                  } else {
                    toast.error(res?.message || "Failed to add task");
                  }
                } catch (err) {
                  console.error("Add task error:", err);
                  toast.error("Failed to add task. Please try again.");
                } finally {
                  setIsAddingTask(false);
                }
              }}
              className="flex flex-col min-h-0"
            >
              {/* ================= CONTENT ================= */}
              <div className="p-6 overflow-y-auto">
                <div className="grid grid-cols-1 md:grid-cols-[0.9fr_1.1fr] gap-6">
                  {/* LEFT SIDE - TASK DETAILS */}
                  <div className="space-y-3 md:pr-6 md:border-r md:border-slate-200">
                    <div className="space-y-1">
                      <label className="font-bold text-sm text-slate-700" htmlFor="newTaskNameInput">
                        Task Name <span className="text-red-500">*</span>
                      </label>
                      <input
                        id="newTaskNameInput"
                        type="text"
                        value={newTaskName}
                        onChange={(e) => setNewTaskName(e.target.value)}
                        placeholder="e.g. Design login form"
                        required
                        autoFocus
                        maxLength={100}
                        className="w-full px-3 py-2 bg-surface-container-low border border-outline-variant/30 rounded-lg text-on-surface font-medium focus:outline-none focus:ring-2 focus:ring-primary text-sm"
                      />
                    </div>

                    <div className="space-y-1">
                      <label className="font-bold text-sm text-slate-700" htmlFor="newTaskTypeInput">
                        Task Type
                      </label>
                      <select
                        id="newTaskTypeInput"
                        value={newTaskType}
                        onChange={(e) => setNewTaskType(e.target.value)}
                        className="w-full px-3 py-2 bg-surface-container-low border border-outline-variant/30 rounded-lg text-on-surface font-medium focus:outline-none focus:ring-2 focus:ring-primary text-sm cursor-pointer"
                      >
                        <option value="Feature">Feature</option>
                        <option value="Updates">Updates</option>
                        <option value="Bug">Bug</option>
                        <option value="New Feature">New Feature</option>
                        <option value="Correction">Correction</option>
                      </select>
                    </div>

                    <div className="space-y-1">
                      <label className="font-bold text-sm text-slate-700" htmlFor="newTaskLinkInput">
                        Reference Link
                      </label>
                      <select
                        id="newTaskLinkInput"
                        value={newTaskLinkId}
                        onChange={(e) => setNewTaskLinkId(e.target.value)}
                        className="w-full px-3 py-2 bg-surface-container-low border border-outline-variant/30 rounded-lg text-on-surface font-medium focus:outline-none focus:ring-2 focus:ring-primary text-sm cursor-pointer"
                      >
                        <option value="">-- Select Reference Link (Optional) --</option>
                        {projectLinks.map((link, idx) => (
                          <option key={link.id || idx} value={link.id || link._id}>
                            {link.name} ({link.url})
                          </option>
                        ))}
                      </select>
                    </div>

                    {/* Custom Reference Links with Descriptions */}
                    <div className="space-y-2 pt-2 border-t border-slate-100">
                      <div className="flex items-center justify-between">
                        <label className="font-bold text-xs text-slate-700 uppercase tracking-wider">
                          Custom Reference Links
                        </label>
                        <button
                          type="button"
                          onClick={handleAddTaskCustomLinkRow}
                          className="text-xs font-bold text-primary hover:underline flex items-center gap-1 cursor-pointer"
                        >
                          <Icon name="add" size={14} />
                          Add Link
                        </button>
                      </div>

                      {newTaskCustomLinks.map((row, idx) => (
                        <div key={idx} className="p-2.5 bg-surface-container-low border border-outline-variant/30 rounded-lg space-y-2 relative">
                          <div className="flex items-center justify-between">
                            <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                              Link #{idx + 1}
                            </span>
                            <button
                              type="button"
                              onClick={() => handleRemoveTaskCustomLinkRow(idx)}
                              className="text-red-500 hover:text-red-700 p-0.5 rounded hover:bg-red-50 transition-colors cursor-pointer"
                              title="Remove link"
                            >
                              <Icon name="close" size={14} />
                            </button>
                          </div>
                          <div className="space-y-1.5">
                            <input
                              type="url"
                              value={row.url}
                              onChange={(e) => handleTaskCustomLinkRowChange(idx, "url", e.target.value)}
                              placeholder="URL: https://..."
                              className="w-full px-2.5 py-1.5 bg-white border border-outline-variant/30 rounded-lg text-xs font-medium"
                            />
                            <input
                              type="text"
                              value={row.description}
                              onChange={(e) => handleTaskCustomLinkRowChange(idx, "description", e.target.value)}
                              placeholder="Description e.g. Figma, Doc Link"
                              className="w-full px-2.5 py-1.5 bg-white border border-outline-variant/30 rounded-lg text-xs font-medium"
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* RIGHT SIDE - DESCRIPTION */}
                  <div className="md:pl-6 mt-4 md:mt-0 flex flex-col" onPaste={handlePasteImage}>
                    <div className="flex items-center justify-between mb-1.5">
                      <div className="flex items-center gap-2">
                        <label className="font-bold text-sm text-slate-700" htmlFor="newTaskDescInput">
                          {taskDescMode === "text" ? (
                            <>Description <span className="text-xs font-normal text-slate-400">(Optional)</span></>
                          ) : (
                            <>Upload Image <span className="text-xs font-normal text-slate-400">(Ctrl+V or + Add)</span></>
                          )}
                        </label>
                        {isUploadingImage && (
                          <span className="text-xs text-primary flex items-center gap-1 font-semibold animate-pulse">
                            <Icon name="sync" size={14} className="animate-spin" />
                            Uploading...
                          </span>
                        )}
                      </div>

                      {/* Toggle Button: Text [=] / Image [🖼️] */}
                      <div className="flex items-center gap-1 bg-slate-100 p-0.5 rounded-lg border border-slate-200">
                        <button
                          type="button"
                          onClick={() => {
                            setNewTaskDesc((prev) => stripHtmlToText(prev));
                            setTaskDescMode("text");
                          }}
                          className={`px-2 py-0.5 rounded-md text-xs font-bold transition-all flex items-center gap-1 cursor-pointer ${taskDescMode === "text"
                            ? "bg-white text-primary shadow-xs"
                            : "text-slate-500 hover:text-slate-800"
                            }`}
                          title="Text Description"
                        >
                          <Icon name="notes" size={14} />
                          <span>Text</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setNewTaskDesc((prev) => textToHtml(prev, taskImages));
                            setTaskDescMode("image");
                          }}
                          className={`px-2 py-0.5 rounded-md text-xs font-bold transition-all flex items-center gap-1 cursor-pointer ${taskDescMode === "image"
                            ? "bg-white text-primary shadow-xs"
                            : "text-slate-500 hover:text-slate-800"
                            }`}
                          title="Image Upload"
                        >
                          <Icon name="image" size={14} />
                          <span>Image {taskImages.length > 0 && `(${taskImages.length})`}</span>
                        </button>
                      </div>
                    </div>

                    {taskDescMode === "text" ? (
                      <textarea
                        id="newTaskDescInput"
                        value={newTaskDesc}
                        onChange={(e) => setNewTaskDesc(e.target.value)}
                        rows={8}
                        className="w-full h-[220px] p-4 bg-surface-container-low border border-outline-variant/30 rounded-lg text-on-surface font-medium focus:outline-none focus:ring-2 focus:ring-primary text-sm leading-6 resize-none overflow-y-auto transition-all"
                        placeholder="Provide task description... (Ctrl+V to paste images)"
                      />
                    ) : (
                      <div className="w-full flex-1 min-h-[220px] flex flex-col">
                        <RechtextEditor
                          value={newTaskDesc}
                          onChange={setNewTaskDesc}
                          placeholder="Add task description with images... (Click Image tool icon or press Ctrl+V to insert images)"
                          minHeight={220}
                          allowFullscreen={true}
                          onImageUploaded={(url) => setTaskImages((prev) => (prev.includes(url) ? prev : [...prev, url]))}
                        />
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* ================= FOOTER ================= */}
              <div className="px-6 py-4 border-t border-outline-variant/20 flex justify-end items-center gap-3 bg-white shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    setIsAddTaskFormOpen(false);
                    setNewTaskName("");
                    setNewTaskDesc("");
                    setTaskDescMode("text");
                    setTaskImages([]);
                  }}
                  disabled={isAddingTask}
                  className="px-5 py-2 border border-outline-variant/30 rounded-lg font-bold text-label-md hover:bg-surface-container-low transition-colors cursor-pointer text-sm disabled:opacity-50"
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  disabled={isAddingTask || !newTaskName.trim()}
                  className="px-6 py-2 bg-primary text-white rounded-lg font-bold text-label-md hover:brightness-110 active:scale-[0.98] transition-all cursor-pointer shadow-md shadow-primary/10 flex items-center gap-1.5 text-sm disabled:opacity-60"
                >
                  {isAddingTask ? (
                    <><Icon name="sync" size={16} className="animate-spin" /> Adding...</>
                  ) : (
                    <><Icon name="add" size={18} /> Add Task</>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 2. Add Log Modal */}
      {isLogModalOpen && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-slate-900/60 backdrop-blur-md transition-opacity" onClick={() => setIsLogModalOpen(false)} />
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-[460px] overflow-hidden relative z-10 animate-toast-in border border-slate-100">
            <div className="px-6 py-4 border-b border-slate-100 flex justify-between items-center bg-slate-50/80">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-primary/10 text-primary flex items-center justify-center font-bold">
                  <Icon name="schedule" size={20} />
                </div>
                <h3 className="text-title-md font-bold text-slate-800">
                  {targetTaskId ? "Start Task Time Log" : "Start New Time Log"}
                </h3>
              </div>
              <button
                onClick={() => setIsLogModalOpen(false)}
                className="p-1.5 rounded-full text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 transition-colors cursor-pointer flex items-center justify-center"
              >
                <Icon name="close" size={18} />
              </button>
            </div>
            <form onSubmit={handleStartLog}>
              <div className="p-6 space-y-4">
                {/* Description: when starting a task, display task as read-only preview; no description input */}
                {targetTaskId ? (
                  <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-200/80 space-y-1">
                    <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                      Task
                    </span>
                    <p className="text-xs font-bold text-slate-800 leading-snug break-words">
                      {logDescription?.replace(/<img[^>]*>/gi, '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim() || logDescription || "Task Work"}
                    </p>
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    <label className="font-semibold text-xs text-slate-600" htmlFor="logDescInput">
                      Work Description / Tasks Logged <span className="text-error">*</span>
                    </label>
                    <textarea
                      id="logDescInput"
                      rows="3"
                      value={logDescription}
                      onChange={(e) => setLogDescription(e.target.value)}
                      className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 font-medium focus:outline-none focus:ring-2 focus:ring-primary/40 focus:border-primary transition-all text-sm leading-relaxed"
                      placeholder="Describe what work / task you are starting..."
                      required
                      autoFocus
                    />
                  </div>
                )}

                {/* Start Time Input (Manual Entry if granted access, else Automatic notice) */}
                {hasManualTimesheetAccess ? (
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <label className="font-semibold text-xs text-slate-600" htmlFor="startLogTimeInput">
                        Start Time <span className="text-error">*</span>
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
                          setStartLogTime(`${hhStr}:${minutes}`);
                          setStartLogAmPm(ampm);
                        }}
                        className="text-[11px] text-primary hover:underline font-bold cursor-pointer flex items-center gap-1"
                      >
                        <Icon name="schedule" size={13} />
                        Set Current Time
                      </button>
                    </div>
                    <TimePickerInput
                      id="startLogTimeInput"
                      value={startLogTime}
                      amPm={startLogAmPm}
                      onChangeTime={(t) => setStartLogTime(t)}
                      onChangeAmPm={(a) => setStartLogAmPm(a)}
                      className="w-full justify-between"
                    />
                  </div>
                ) : (
                  <div className="p-3.5 bg-blue-50/60 border border-blue-100 rounded-xl flex items-center gap-2.5 text-xs text-blue-800 font-medium">
                    <Icon name="info" size={18} className="text-blue-600 flex-shrink-0" />
                    <span>Start time will be recorded automatically upon clicking <strong>Start Log</strong>. Status defaults to <strong>Pause</strong>.</span>
                  </div>
                )}
              </div>

              {/* Submit Buttons */}
              <div className="px-6 py-4 border-t border-slate-100 flex justify-end gap-3 bg-slate-50/80">
                <button
                  type="button"
                  onClick={() => setIsLogModalOpen(false)}
                  className="px-5 py-2 border border-slate-300 rounded-xl font-bold text-xs text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer shadow-sm"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingLog}
                  className="px-6 py-2 bg-gradient-to-r from-emerald-600 to-emerald-500 hover:from-emerald-500 hover:to-emerald-400 disabled:opacity-50 disabled:cursor-not-allowed text-white rounded-xl font-bold text-xs active:scale-[0.98] transition-all cursor-pointer shadow-md shadow-emerald-600/20 flex items-center gap-1.5"
                >
                  <Icon
                    name={isSubmittingLog ? "refresh" : "play_arrow"}
                    size={16}
                    className={isSubmittingLog ? "animate-spin" : ""}
                  />
                  <span>
                    {isSubmittingLog
                      ? "Starting..."
                      : targetTaskId
                        ? "Save & Start Log"
                        : "Start Log"}
                  </span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 3. Stop Time Log Modal */}
      {isStopModalOpen && stoppingLog && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-slate-900/60 backdrop-blur-md transition-opacity" onClick={() => setIsStopModalOpen(false)} />
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-[440px] overflow-hidden relative z-10 animate-toast-in border border-slate-100">
            <div className="px-6 py-4 border-b border-slate-100 flex justify-between items-center bg-slate-50/80">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-red-100 text-red-600 flex items-center justify-center font-bold">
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

            <form onSubmit={handleConfirmStopLog}>
              <div className="p-6 space-y-4">
                <div className="bg-slate-50 p-4 rounded-xl border border-slate-200/70 space-y-1">
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                    Work Description
                  </span>
                  <div className="max-h-32 overflow-y-auto scrollbar-thin pr-1">
                    <p className="text-xs font-semibold text-slate-800 leading-snug break-words whitespace-pre-wrap">
                      {stoppingLog.description?.replace(/<img[^>]*>/gi, '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim() || stoppingLog.description}
                    </p>
                  </div>
                  <div className="pt-2 text-xs text-slate-500 flex items-center justify-between">
                    <span>Start Time: <strong>{new Date(stoppingLog.startTime).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", hour12: true })}</strong></span>
                  </div>
                </div>

                {/* End Time Input (Manual Entry if access granted, else locked automatic time) */}
                {hasManualTimesheetAccess ? (
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <label className="font-semibold text-xs text-slate-600" htmlFor="stopEndTimeInput">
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

                {/* Status Selection */}
                <div className="space-y-1.5">
                  <label className="font-semibold text-xs text-slate-600" htmlFor="stopStatusInput">
                    Update Status <span className="text-error">*</span>
                  </label>
                  <select
                    id="stopStatusInput"
                    value={stopStatus}
                    onChange={(e) => setStopStatus(e.target.value)}
                    className="w-full h-11 px-3.5 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 font-medium focus:outline-none focus:ring-2 focus:ring-primary/40 focus:border-primary transition-all text-sm cursor-pointer shadow-sm"
                    required
                  >
                    <option value="" disabled>Select Status...</option>
                    <option value="Completed">Completed (Task Finished)</option>
                    <option value="Pause">Pending (Still Pending / Allows Start Again)</option>
                  </select>
                </div>

                {/* Heads-up notice: a completion link will be required next */}
                {stopModalRequiresLinkNotice && (
                  <div className="p-3.5 bg-purple-50 border border-purple-200/80 rounded-xl flex items-center gap-2.5 text-xs text-purple-800 font-medium">
                    <Icon name="link" size={18} className="text-purple-600 flex-shrink-0" />
                    <span>This task requires a completion link. You'll be asked to provide it right after this step.</span>
                  </div>
                )}

                {/* Info notice: intermediate task in a shared group */}
                {stopModalIsIntermediateGroupTaskNotice && (
                  <div className="p-3 bg-blue-50 border border-blue-200/80 rounded-xl flex items-center gap-2.5 text-xs text-blue-800 font-medium">
                    <Icon name="info" size={18} className="text-blue-600 flex-shrink-0" />
                    <span>This task is part of a shared group. Completion link will be required on the final task.</span>
                  </div>
                )}
              </div>

              {/* Submit Buttons */}
              <div className="px-6 py-4 border-t border-slate-100 flex justify-end gap-3 bg-slate-50/80">
                <button
                  type="button"
                  onClick={() => setIsStopModalOpen(false)}
                  className="px-5 py-2 border border-slate-300 rounded-xl font-bold text-xs text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer shadow-sm"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-6 py-2 bg-gradient-to-r from-red-600 to-red-500 hover:from-red-500 hover:to-red-400 text-white rounded-xl font-bold text-xs active:scale-[0.98] transition-all cursor-pointer shadow-md shadow-red-600/20 flex items-center gap-1.5"
                >
                  <Icon name="stop" size={16} />
                  Save & Stop Log
                </button>
              </div>
            </form>
          </div>
        </div >
      )}

      {/* Completed Link Modal Pop-up */}
      {
        isCompletionLinkModalOpen && (
          <div className="fixed inset-0 z-[120] flex items-center justify-center p-4">
            <div
              className="absolute inset-0 bg-black/50 backdrop-blur-sm"
              onClick={() => {
                if (!isSubmittingCompletionLink) {
                  setIsCompletionLinkModalOpen(false);
                  setPendingTaskForCompletion(null);
                  setPendingStopLogPayload(null);
                }
              }}
            />

            <div className="relative z-10 w-full max-w-[550px] bg-white rounded-2xl shadow-2xl overflow-hidden border border-slate-200 flex flex-col animate-toast-in">
              <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-white shrink-0">
                <h3 className="text-base font-bold text-slate-800 flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-lg bg-primary/10 text-primary flex items-center justify-center font-bold shadow-sm">
                    <Icon name="link" size={18} />
                  </div>
                  {isCompletionLinkRequired ? "Completed Link Required" : "Completed Link (Optional)"}
                </h3>

                <button
                  type="button"
                  onClick={() => {
                    if (!isSubmittingCompletionLink) {
                      setIsCompletionLinkModalOpen(false);
                      setPendingTaskForCompletion(null);
                      setPendingStopLogPayload(null);
                    }
                  }}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors cursor-pointer"
                >
                  <Icon name="close" size={20} />
                </button>
              </div>

              {pendingStopLogPayload && (
                <div className="px-6 pt-4">
                  <div className="p-3 bg-blue-50/70 border border-blue-100 rounded-xl flex items-center gap-2.5 text-xs text-blue-800 font-medium">
                    <Icon name="info" size={16} className="text-blue-600 flex-shrink-0" />
                    <span>Your time log will be saved as soon as you submit this link.</span>
                  </div>
                </div>
              )}

              <form onSubmit={handleSubmitCompletionLink} className="p-6 space-y-4">
                <div className="p-3.5 bg-surface-container-low/60 border border-outline-variant/20 rounded-xl space-y-1">
                  <span className="text-[11px] font-bold text-primary uppercase tracking-wider block">
                    {pendingSubmoduleForCompletion ? "Submodule Details" : (
                      (pendingTaskForCompletion?.taskGroupId || pendingTaskForCompletion?.requireCompletionLink === "Grouped") ? "Grouped Tasks (1 Shared Link)" : "Task Details"
                    )}
                  </span>
                  <h4 className="text-sm font-bold text-slate-800">
                    {pendingSubmoduleForCompletion ? submodule?.name : (pendingTaskForCompletion?.name || pendingTaskForCompletion?.taskName)}
                  </h4>
                  {(pendingTaskForCompletion?.taskGroupId || pendingTaskForCompletion?.requireCompletionLink === "Grouped") && (() => {
                    let groupTasks = [];
                    if (pendingTaskForCompletion.taskGroupId) {
                      groupTasks = tasks.filter((t) => t.taskGroupId && t.taskGroupId === pendingTaskForCompletion.taskGroupId);
                    } else if (pendingTaskForCompletion.groupTitle) {
                      groupTasks = tasks.filter((t) => t.groupTitle && t.groupTitle === pendingTaskForCompletion.groupTitle);
                    } else if (pendingTaskForCompletion.requireCompletionLink === "Grouped") {
                      groupTasks = tasks.filter((t) => t.requireCompletionLink === "Grouped");
                    }
                    if (groupTasks.length <= 1) {
                      const allGrouped = tasks.filter((t) => t.requireCompletionLink === "Grouped" || t.taskGroupId);
                      if (allGrouped.length > 1) groupTasks = allGrouped;
                    }
                    if (groupTasks.length > 1) {
                      return (
                        <div className="mt-2 pt-2 border-t border-outline-variant/20 text-xs">
                          <p className="font-semibold text-slate-600 mb-1">
                            This updated link applies to all {groupTasks.length} linked tasks:
                          </p>
                          <ul className="list-disc pl-5 space-y-0.5 text-slate-700">
                            {groupTasks.map((gt, idx) => (
                              <li key={idx} className="font-medium">
                                {gt.name || gt.taskName}
                              </li>
                            ))}
                          </ul>
                        </div>
                      );
                    }
                    return null;
                  })()}
                  {(pendingSubmoduleForCompletion ? submodule?.description : pendingTaskForCompletion?.description) && (
                    <p className="text-xs text-slate-600 line-clamp-2">
                      {(pendingSubmoduleForCompletion ? submodule?.description : pendingTaskForCompletion?.description)?.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim()}
                    </p>
                  )}
                </div>

                <div className="space-y-4">
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <label className="font-bold text-xs text-slate-700">
                          Completed Link(s){" "}
                          {isCompletionLinkRequired ? (
                            <span className="text-red-500">*</span>
                          ) : (
                            <span className="text-slate-400 font-normal text-[11px]">(Optional)</span>
                          )}
                        </label>
                        {isCompletionLinkRequired ? (
                          <span className="text-[10px] font-bold text-purple-700 bg-purple-100 px-2 py-0.5 rounded-full border border-purple-200">
                            Link Required by Admin
                          </span>
                        ) : (
                          <span className="text-[10px] font-medium text-slate-500 bg-slate-100 px-2 py-0.5 rounded-full border border-slate-200">
                            Optional
                          </span>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={handleAddCompletionUrlRow}
                        className="text-xs font-bold text-emerald-600 hover:text-emerald-700 hover:underline flex items-center gap-1 cursor-pointer transition-colors"
                      >
                        <Icon name="add" size={15} />
                        Add Another Link
                      </button>
                    </div>

                    <div className="space-y-2.5 max-h-[220px] overflow-y-auto p-1.5 custom-scrollbar">
                      {completionUrls.map((urlVal, idx) => {
                        const trimmedVal = (urlVal || "").trim();
                        const isInvalid = trimmedVal.length > 0 && !isValidHttpUrl(trimmedVal);
                        return (
                          <div key={idx} className="space-y-1">
                            <div className="flex items-center gap-2">
                              <div className="flex-1">
                                <input
                                  type="url"
                                  value={urlVal}
                                  onChange={(e) => handleCompletionUrlChange(idx, e.target.value)}
                                  placeholder={idx === 0 ? "https://github.com/..." : "https://..."}
                                  required={isCompletionLinkRequired && idx === 0}
                                  autoFocus={idx === 0}
                                  className={`w-full px-3.5 py-2.5 bg-slate-50/60 border ${isInvalid
                                      ? "border-red-500 focus:border-red-500 focus:ring-red-500/15"
                                      : "border-slate-200/90 focus:border-emerald-500 focus:ring-emerald-500/15"
                                    } focus:bg-white focus:ring-4 rounded-xl text-slate-800 font-medium focus:outline-none text-xs transition-all shadow-xs`}
                                />
                              </div>
                              {completionUrls.length > 1 && (
                                <button
                                  type="button"
                                  onClick={() => handleRemoveCompletionUrlRow(idx)}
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
                    <p className="text-[11px] text-slate-500 font-medium px-0.5">
                      Links must start with <span className="font-semibold text-slate-700">http://</span> or <span className="font-semibold text-slate-700">https://</span> (e.g. GitHub PR, Live Demo, Figma link, Drive document).
                    </p>
                  </div>

                  {/* Single Link Description input */}
                  <div className="space-y-1.5 pt-3 border-t border-slate-100">
                    <label className="font-bold text-xs text-slate-700 block">
                      Link Description <span className="text-slate-400 font-normal text-[11px]">(Optional)</span>
                    </label>
                    <textarea
                      rows={2}
                      value={completionLinkDesc}
                      onChange={(e) => setCompletionLinkDesc(e.target.value)}
                      placeholder="Enter description for your submitted link(s)..."
                      className="w-full p-3 bg-slate-50/60 border border-slate-200/90 focus:border-emerald-500 focus:bg-white focus:ring-4 focus:ring-emerald-500/15 rounded-xl text-slate-800 font-medium focus:outline-none text-xs resize-none transition-all shadow-xs"
                    />
                  </div>
                </div>

                <div className="pt-3 border-t border-slate-100 flex justify-end gap-3">
                  <button
                    type="button"
                    disabled={isSubmittingCompletionLink}
                    onClick={() => {
                      setIsCompletionLinkModalOpen(false);
                      setPendingTaskForCompletion(null);
                      setPendingStopLogPayload(null);
                    }}
                    className="px-5 py-2 border border-outline-variant/30 rounded-lg font-bold text-xs text-slate-700 hover:bg-surface-container-low transition-colors cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isSubmittingCompletionLink}
                    className="px-6 py-2 bg-primary hover:brightness-110 text-white rounded-lg font-bold text-xs shadow-md shadow-primary/10 active:scale-[0.98] transition-all cursor-pointer inline-flex items-center gap-1.5 disabled:opacity-60"
                  >
                    <Icon name="send" size={15} />
                    <span>
                      {isSubmittingCompletionLink
                        ? "Submitting..."
                        : isCompletionLinkRequired
                        ? "Submit & Mark Completed"
                        : completionUrls.some((u) => (u || "").trim().length > 0)
                        ? "Submit Link & Mark Completed"
                        : "Complete Without Link"}
                    </span>
                  </button>
                </div>
              </form>
            </div>
          </div>
        )
      }

      {/* Description & Task Image Modal (Local UI Colors + Download Button) */}
      {isImageViewModalOpen && (
        <div className="fixed inset-0 z-[150] flex items-center justify-center p-3 sm:p-4">
          {/* Backdrop */}
          <div
            className="absolute inset-0 bg-slate-900/50 backdrop-blur-xs transition-opacity"
            onClick={() => setIsImageViewModalOpen(false)}
          />

          <div className="relative z-10 w-full max-w-5xl h-[88vh] max-h-[780px] bg-white text-slate-800 rounded-2xl shadow-2xl overflow-hidden border border-slate-200 flex flex-col animate-toast-in">
            {/* Header */}
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between bg-gradient-to-r from-sky-500/10 via-primary/5 to-white shrink-0">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center border border-primary/20 shadow-xs">
                  <Icon name="visibility" size={20} />
                </div>
                <div className="truncate">
                  <h3 className="font-bold text-base text-slate-800 truncate">
                    {viewingImageTitle || "Task Details"}
                  </h3>
                  <div className="flex items-center gap-2 mt-0.5">
                    {viewingImages.length > 0 && (
                      <span className="text-[11px] font-bold text-primary bg-primary/10 px-2 py-0.5 rounded-full border border-primary/20">
                        {viewingImages.length} {viewingImages.length === 1 ? "Image" : "Images"}
                      </span>
                    )}
                    <span className="text-[11px] font-medium text-slate-500">
                      Task Preview & Description
                    </span>
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setIsImageViewModalOpen(false)}
                  className="p-2 rounded-xl text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors cursor-pointer"
                  title="Close (Esc)"
                >
                  <Icon name="close" size={20} />
                </button>
              </div>
            </div>

            {/* Content Area - 2-Column Split Layout matching the wireframe */}
            <div className="flex-1 flex flex-col md:flex-row min-h-0 overflow-hidden">
              {/* Left Column: Vertically stacked images (matching the user's sketch) */}
              {viewingImages.length > 0 && (
                <div
                  className={`flex flex-col min-h-0 overflow-y-auto p-4 space-y-4 bg-slate-50/70 border-b md:border-b-0 md:border-r border-slate-200/80 ${viewingDescription ? "w-full md:w-[45%] lg:w-[42%]" : "w-full"
                    }`}
                >
                  <div className="text-[11px] font-bold text-slate-500 uppercase tracking-wider flex items-center justify-between pb-1 shrink-0">
                    <span className="flex items-center gap-1.5 text-slate-700">
                      <Icon name="image" size={15} className="text-primary" />
                      Task Images ({viewingImages.length})
                    </span>
                    <span className="text-[10px] text-slate-400 font-medium">Click image to enlarge</span>
                  </div>

                  <div className="space-y-4 flex-1">
                    {viewingImages.map((img, idx) => {
                      const src = img.startsWith("http")
                        ? img
                        : `${import.meta.env.VITE_IMAGE_URL || "http://localhost:5000"}${img}`;
                      return (
                        <div
                          key={idx}
                          className="rounded-xl overflow-hidden border border-slate-200 bg-white shadow-xs hover:shadow-md hover:border-primary/40 flex flex-col select-none group relative transition-all"
                        >
                          <div className="px-3.5 py-2 bg-slate-50/90 border-b border-slate-100 flex items-center justify-between text-xs text-slate-700">
                            <span className="font-bold flex items-center gap-1.5 text-slate-800">
                              <span className="w-2 h-2 rounded-full bg-primary"></span>
                              Image {idx + 1}
                            </span>
                            <div className="flex items-center gap-1">
                              {/* Download Button */}
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleDownloadImage(src, `${viewingImageTitle || 'task'}_image_${idx + 1}`);
                                }}
                                className="px-2 py-1 rounded-lg text-slate-600 hover:text-primary hover:bg-primary/10 transition-colors flex items-center gap-1 font-semibold text-[11px] cursor-pointer"
                                title="Download Image"
                              >
                                <Icon name="download" size={15} />
                                <span>Download</span>
                              </button>

                              {/* Enlarge Button */}
                              <button
                                type="button"
                                onClick={() => setPreviewZoomImage(src)}
                                className="p-1 rounded-lg text-slate-400 hover:text-primary hover:bg-primary/10 transition-colors cursor-pointer"
                                title="Enlarge View"
                              >
                                <Icon name="zoom_in" size={16} />
                              </button>
                            </div>
                          </div>
                          <div
                            className="p-3 flex items-center justify-center bg-slate-50/40 min-h-[160px] max-h-[300px] overflow-hidden cursor-pointer"
                            onClick={() => setPreviewZoomImage(src)}
                            title="Click to enlarge"
                          >
                            <img
                              src={src}
                              alt={`Task Image ${idx + 1}`}
                              className="w-full h-auto max-h-[280px] object-contain rounded-lg border border-slate-100 shadow-xs transition-transform duration-200 group-hover:scale-[1.01]"
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Right Column: Description text (matching the user's sketch) */}
              <div
                className={`flex-1 flex flex-col min-h-0 overflow-y-auto p-6 bg-white ${viewingImages.length === 0 ? "w-full" : ""
                  }`}
              >
                <div className="flex items-center justify-between pb-3 mb-3 border-b border-slate-100 shrink-0">
                  <div className="flex items-center gap-2">
                    <Icon name="description" size={18} className="text-primary" />
                    <span className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                      Description & Details
                    </span>
                  </div>
                  {viewingDescription && (
                    <button
                      type="button"
                      onClick={() => {
                        const plain = viewingDescription.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
                        navigator.clipboard.writeText(plain || viewingDescription);
                        toast.success("Description copied to clipboard!");
                      }}
                      className="px-2.5 py-1 text-xs font-bold text-slate-600 hover:text-primary hover:bg-primary/10 rounded-lg transition-colors flex items-center gap-1 cursor-pointer"
                      title="Copy description text"
                    >
                      <Icon name="content_copy" size={14} />
                      <span>Copy</span>
                    </button>
                  )}
                </div>

                {viewingDescription ? (
                  <div className="text-sm font-medium text-slate-700 leading-relaxed flex-1">
                    {/<[a-z][\s\S]*>/i.test(viewingDescription) ? (
                      (() => {
                        const cleanHtml = viewingImages.length > 0
                          ? viewingDescription.replace(/<img[^>]*>/gi, '').replace(/<p>\s*(<br\s*\/?>)?\s*<\/p>/gi, '').trim()
                          : viewingDescription;
                        const hasText = cleanHtml.replace(/<[^>]*>/g, '').trim().length > 0;
                        if (!hasText && viewingImages.length > 0) {
                          return (
                            <p className="text-xs italic text-slate-400">Attached image is displayed in the preview on the left.</p>
                          );
                        }
                        return (
                          <div
                            className="prose prose-sm max-w-none text-sm text-slate-700 leading-relaxed [&_img]:max-w-full [&_img]:max-h-[350px] [&_img]:object-contain [&_img]:rounded-lg [&_img]:my-2 [&_img]:cursor-pointer [&_img]:hover:opacity-90 [&_img]:border [&_img]:border-slate-200 [&_p]:my-1.5"
                            dangerouslySetInnerHTML={{ __html: cleanHtml }}
                            onClick={(e) => {
                              if (e.target.tagName === "IMG" && e.target.src) {
                                setPreviewZoomImage(e.target.src);
                              }
                            }}
                          />
                        );
                      })()
                    ) : (
                      <div className="whitespace-pre-wrap">{viewingDescription}</div>
                    )}
                  </div>
                ) : (
                  <div className="flex-1 flex flex-col items-center justify-center text-slate-400 py-12">
                    <Icon name="description" size={40} className="text-slate-300 mb-2" />
                    <p className="text-xs italic">No text description provided for this task.</p>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Admin Correction / Update Details Popup */}
      {reviewPopupTask && (
        <div className="fixed inset-0 z-[130] flex items-center justify-center p-4">
          <div
            className="fixed inset-0 bg-black/50 backdrop-blur-xs"
            onClick={() => setReviewPopupTask(null)}
          />
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-[520px] relative z-10 border border-slate-200 flex flex-col max-h-[85vh] overflow-hidden animate-toast-in">
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between bg-gradient-to-r from-amber-500/10 via-primary/5 to-transparent">
              <div>
                <h3 className="text-base font-bold text-slate-800">Admin Review Details</h3>
                <p className="text-xs text-slate-500 mt-0.5 font-medium truncate max-w-[360px]">
                  {reviewPopupTask.name || reviewPopupTask.taskName}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setReviewPopupTask(null)}
                className="p-2 rounded-xl text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors cursor-pointer"
              >
                <Icon name="close" size={20} />
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-4">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="px-2.5 py-1 rounded-lg text-xs font-bold bg-amber-50 text-amber-700 border border-amber-200">
                  Corrections: {reviewPopupTask.correctionCount || 0}
                </span>
                <span className="px-2.5 py-1 rounded-lg text-xs font-bold bg-indigo-50 text-indigo-700 border border-indigo-200">
                  Updates: {reviewPopupTask.updateCount || 0}
                </span>
                {reviewPopupTask.latestReviewLabel && (
                  <span className="px-2.5 py-1 rounded-lg text-xs font-bold bg-slate-100 text-slate-700 border border-slate-200">
                    Latest: {reviewPopupTask.latestReviewLabel}
                  </span>
                )}
              </div>

              {Array.isArray(reviewPopupTask.reviewHistory) && reviewPopupTask.reviewHistory.length > 0 ? (
                <div className="space-y-2.5">
                  {[...reviewPopupTask.reviewHistory].reverse().map((item, idx) => {
                    const isCorr = item.category === "Correction";
                    const isFixed = item.category === "Fixed";
                    return (
                      <div
                        key={item._id || idx}
                        className={`p-3 rounded-xl border text-xs ${
                          idx === 0
                            ? isFixed
                              ? "bg-emerald-50/80 border-emerald-200"
                              : isCorr
                                ? "bg-amber-50/90 border-amber-200"
                                : "bg-indigo-50/90 border-indigo-200"
                            : "bg-slate-50 border-slate-200/80"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 mb-1">
                          <span className="font-bold text-slate-800">
                            {item.label} {idx === 0 && "(Latest)"}
                          </span>
                          <span className="text-[11px] text-slate-500">
                            {item.updatedBy || "Admin"}
                            {item.updatedAt ? ` • ${formatTaskDateTime(item.updatedAt)}` : ""}
                          </span>
                        </div>
                        <p className="text-slate-700 whitespace-pre-wrap font-medium">
                          {item.details || "No additional details provided."}
                        </p>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-600 text-center">
                  No review details available.
                </div>
              )}
            </div>

            <div className="px-6 py-3.5 border-t border-slate-100 flex justify-end bg-slate-50/60">
              <button
                type="button"
                onClick={() => setReviewPopupTask(null)}
                className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Enlarged Image Lightbox Preview (with Download Logo / Button) */}
      {previewZoomImage && (
        <div
          className="fixed inset-0 z-[160] flex items-center justify-center bg-slate-950/80 backdrop-blur-md p-4 animate-fade-in"
          onClick={() => setPreviewZoomImage(null)}
        >
          {/* Top action bar */}
          <div className="absolute top-5 right-5 flex items-center gap-2.5 z-20">
            {/* Download Button in enlarged view */}
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                handleDownloadImage(previewZoomImage, `${viewingImageTitle || 'task'}_preview`);
              }}
              className="px-4 py-2 rounded-xl bg-white/20 hover:bg-white/30 text-white backdrop-blur-md border border-white/30 flex items-center gap-1.5 text-xs font-bold transition-all shadow-lg cursor-pointer"
              title="Download Image"
            >
              <Icon name="download" size={18} />
              <span>Download</span>
            </button>

            {/* Close Button */}
            <button
              type="button"
              onClick={() => setPreviewZoomImage(null)}
              className="p-2 rounded-xl bg-white/20 hover:bg-white/30 text-white backdrop-blur-md border border-white/30 transition-all cursor-pointer shadow-lg"
              title="Close Preview (Esc)"
            >
              <Icon name="close" size={20} />
            </button>
          </div>

          <div
            className="relative max-h-[90vh] max-w-[92vw] overflow-hidden rounded-2xl shadow-2xl border border-white/10 bg-black/40 flex items-center justify-center p-2"
            onClick={(e) => e.stopPropagation()}
          >
            <img
              src={previewZoomImage}
              alt="Enlarged Task Preview"
              className="max-h-[86vh] max-w-[88vw] object-contain rounded-xl select-none"
            />
          </div>
        </div>
      )}
    </div >
  );
};

export default MySubModuleWork;