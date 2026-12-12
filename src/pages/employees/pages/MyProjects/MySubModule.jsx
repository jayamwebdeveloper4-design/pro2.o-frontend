import Icon from '../../../../components/Icon';
import { TableLoader } from '../../../../components/Loader';
import React, { useEffect, useRef, useState } from "react";

import { useParams, useNavigate, useLocation } from "react-router-dom";

import { useSelector } from "react-redux";

import { useToast } from "../../../../context/ToastContext";

import { formatDateOnly } from "../../../../utils/dateFormatter";

import { getProjectById, updateProject, updateProjectModule, getModuleSubmodules, updateSubmoduleWork, addSubmoduleByEmployee, addTaskByEmployee, deleteSubmoduleByEmployee, importSubmodulesExcel, exportSubmodulesExcel, validateSubmoduleDates, validateSubmoduleHours, validateTaskHours, calculateTotalHoursFromDates, calculateExtendedEndDate, calculateRemainingModuleHours, calculateRemainingSubmoduleHours, formatDecimalHoursToHHMM, calculateSubmoduleTimeFromTasks, formatDisplayHours, startSubmoduleWork, getCreationTime, formatTaskDateTime, uploadTaskImage, getSubmoduleHoursVal } from "../../../../api/projectService";

import { broadcastProjectUpdate, subscribeProjectUpdate } from "../../../../utils/projectSync";

import { getEditAccesses } from "../../../../api/editAccessService";

import { useConfirmation } from "../../../../context/ConfirmationContext";

import { getTodos } from "../../../../api/todoService";

import { getHolidays } from "../../../../api/holidayService";
import RechtextEditor from "../../../admin/pages/PrepareModule/Rechtext";
import TimeEstimationPopUp from "../../../../components/TimeEstimationPopUp";
import {
  validateTimeInput,
  parseTimeToMinutes,
  formatMinutesToDisplay,
  formatDisplayTime
} from "../../../../utils/TimeValidation";


const MySubModule = () => {
  const { projectId, moduleId } = useParams();
  const navigate = useNavigate();
  const toast = useToast();
  const confirm = useConfirmation();
  const location = useLocation();

  const [projectName, setProjectName] = useState(location.state?.projectName || "");
  const [currentProject, setCurrentProject] = useState(null);
  const [moduleName, setModuleName] = useState("");
  const [moduleTotalHours, setModuleTotalHours] = useState("");
  const [moduleTimeType, setModuleTimeType] = useState("Hours based");
  const [moduleTotalMin, setModuleTotalMin] = useState("");
  const [submodules, setSubmodules] = useState([]);
  const [allSubmodules, setAllSubmodules] = useState([]);
  const [searchTerm, setSearchTerm] = useState("");

  // Increase Module / Project Hours Modal State
  const [isIncreaseModuleModalOpen, setIsIncreaseModuleModalOpen] = useState(false);
  const [newModuleHoursInput, setNewModuleHoursInput] = useState("");
  const [projectModalAddHours, setProjectModalAddHours] = useState("8");
  const [projectExtensionReason, setProjectExtensionReason] = useState("");
  const [projectCustomReason, setProjectCustomReason] = useState("");
  const [isSavingModuleHours, setIsSavingModuleHours] = useState(false);
  const [startingSubId, setStartingSubId] = useState(null);

  const employee = useSelector((state) => state.auth.user);
  const employeeId = employee?.id || employee?._id || "";

  const setFilteredSubmodules = (subs) => {
    const list = Array.isArray(subs) ? [...subs] : [];
    setAllSubmodules(list);
    if (!employeeId) {
      list.sort((a, b) => getCreationTime(b) - getCreationTime(a));
      setSubmodules(list);
      return;
    }
    const empNameLower = String(employee?.name || "").trim().toLowerCase();
    const hasAnyExplicitSm = list.some(sub => Boolean(
      (sub.developerId && String(sub.developerId).trim()) ||
      (sub.employeeId && String(sub.employeeId).trim()) ||
      (sub.developer && String(sub.developer).trim()) ||
      (sub.assignedEmployee && String(sub.assignedEmployee).trim())
    ));

    const filtered = list.filter(sub => {
      const matchId = (sub.developerId && String(sub.developerId).split(',').map(s => s.trim()).includes(String(employeeId))) ||
                      (sub.employeeId && String(sub.employeeId).split(',').map(s => s.trim()).includes(String(employeeId)));
      const matchName = (sub.developer && empNameLower && String(sub.developer).toLowerCase().split(',').map(s => s.trim()).includes(empNameLower)) ||
                        (sub.assignedEmployee && empNameLower && String(sub.assignedEmployee).toLowerCase().split(',').map(s => s.trim()).includes(empNameLower));
      if (sub.developerId || sub.employeeId || sub.developer || sub.assignedEmployee) {
        return matchId || matchName;
      }
      return !hasAnyExplicitSm;
    });
    filtered.sort((a, b) => getCreationTime(b) - getCreationTime(a));
    setSubmodules(filtered);
  };
  const [loading, setLoading] = useState(true);
  const [holidays, setHolidays] = useState([]);

  // Modal State for Todo popup
  const [todoModalOpen, setTodoModalOpen] = useState(false);
  const [selectedSubmodule, setSelectedSubmodule] = useState(null);
  const [updatingTodo, setUpdatingTodo] = useState(false);
  const [todos, setTodos] = useState([]);

  // Add Sub-Module Modal State
  const [isAddSubmoduleModalOpen, setIsAddSubmoduleModalOpen] = useState(false);
  const [newSubmoduleName, setNewSubmoduleName] = useState("");
  const [newSubmoduleDesc, setNewSubmoduleDesc] = useState("");
  const [newSubmoduleTimeType, setNewSubmoduleTimeType] = useState("Hours");
  const [newSubmoduleStart, setNewSubmoduleStart] = useState("");
  const [newSubmoduleEnd, setNewSubmoduleEnd] = useState("");
  const [newSubmoduleTotalHours, setNewSubmoduleTotalHours] = useState("");
  const [newFirstTaskName, setNewFirstTaskName] = useState("");
  const [newFirstTaskTime, setNewFirstTaskTime] = useState("");
  const [newFirstTaskType, setNewFirstTaskType] = useState("Feature");
  const [newFirstTaskDesc, setNewFirstTaskDesc] = useState("");
  const [newSubmoduleLinkUrl, setNewSubmoduleLinkUrl] = useState("");
  const [newSubmoduleRequireLink, setNewSubmoduleRequireLink] = useState("No");
  const [isAddingSubmodule, setIsAddingSubmodule] = useState(false);

  // Description Mode & Task Images for Add Sub-Module Modal
  const [descMode, setDescMode] = useState("text");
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
            : `${import.meta.env.VITE_IMAGE_URL || "http://localhost:5000"}${imgUrl}`;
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

        setNewSubmoduleDesc((prev) => {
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
        setDescMode("image");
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

  const resetAddSubmoduleForm = () => {
    setNewSubmoduleName("");
    setNewSubmoduleDesc("");
    setNewSubmoduleTimeType("Hours");
    setNewSubmoduleStart("");
    setNewSubmoduleEnd("");
    setNewSubmoduleTotalHours("");
    setNewFirstTaskName("");
    setNewFirstTaskTime("");
    setNewFirstTaskType("Feature");
    setNewFirstTaskDesc("");
    setNewSubmoduleLinkUrl("");
    setNewSubmoduleRequireLink("No");
    setDescMode("text");
    setTaskImages([]);
    setIsUploadingImage(false);
  };

  // Edit Sub-Module Modal State
  const [isEditSubmoduleModalOpen, setIsEditSubmoduleModalOpen] = useState(false);
  const [editingSubmodule, setEditingSubmodule] = useState(null);
  const [editSubName, setEditSubName] = useState("");
  const [editSubDesc, setEditSubDesc] = useState("");
  const [editSubTimeType, setEditSubTimeType] = useState("Hours");
  const [editSubStart, setEditSubStart] = useState("");
  const [editSubEnd, setEditSubEnd] = useState("");
  const [editSubTotalHours, setEditSubTotalHours] = useState("");
  const [editSubLinkUrl, setEditSubLinkUrl] = useState("");
  const [isUpdatingSubmodule, setIsUpdatingSubmodule] = useState(false);

  // View Time Logs Modal State
  const [isLogsModalOpen, setIsLogsModalOpen] = useState(false);
  const [selectedLogsSubmodule, setSelectedLogsSubmodule] = useState(null);

  // View Tasks Modal State
  const [isTasksModalOpen, setIsTasksModalOpen] = useState(false);
  const [selectedTasksSubmodule, setSelectedTasksSubmodule] = useState(null);
  const [isAddTaskInlineOpen, setIsAddTaskInlineOpen] = useState(false);
  const [inlineTaskName, setInlineTaskName] = useState("");
  const [inlineTaskTime, setInlineTaskTime] = useState("");
  const [inlineTaskType, setInlineTaskType] = useState("Feature");
  const [inlineTaskDesc, setInlineTaskDesc] = useState("");
  const [isAddingInlineTask, setIsAddingInlineTask] = useState(false);

  // Expandable Description State
  const [expandedDescriptions, setExpandedDescriptions] = useState(new Set());

  const toggleDescriptionExpand = (subId) => {
    setExpandedDescriptions((prev) => {
      const next = new Set(prev);
      if (next.has(subId)) {
        next.delete(subId);
      } else {
        next.add(subId);
      }
      return next;
    });
  };

  // Image View Modal state (Local UI Colors + Download Button)
  const [isImageViewModalOpen, setIsImageViewModalOpen] = useState(false);
  const [viewingImages, setViewingImages] = useState([]);
  const [viewingImageIndex, setViewingImageIndex] = useState(0);
  const [viewingImageTitle, setViewingImageTitle] = useState("");
  const [viewingDescription, setViewingDescription] = useState("");
  const [previewZoomImage, setPreviewZoomImage] = useState(null);
  const [reviewPopupTask, setReviewPopupTask] = useState(null);

  // Expand/collapse state for task descriptions in submodule logs modal
  const [expandedSubmoduleLogs, setExpandedSubmoduleLogs] = useState({});
  const toggleExpandSubmoduleLog = (id) => {
    setExpandedSubmoduleLogs((prev) => ({
      ...prev,
      [id]: !prev[id],
    }));
  };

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

  const handleOpenLogsModal = (sub) => {
    setSelectedLogsSubmodule(sub);
    setIsLogsModalOpen(true);
  };

  const handleOpenTasksModal = (sub) => {
    setSelectedTasksSubmodule(sub);
    setIsAddTaskInlineOpen(false);
    setIsTasksModalOpen(true);
  };

  const handleOpenAddTaskModal = (sub) => {
    setSelectedTasksSubmodule(sub);
    setIsAddTaskInlineOpen(true);
    setIsTasksModalOpen(true);
  };

  const handleAddInlineTask = async (e) => {
    e.preventDefault();
    if (!inlineTaskName.trim()) {
      toast.error("Please enter a task name");
      return;
    }
    if (!inlineTaskTime.trim()) {
      toast.error("Please enter task time");
      return;
    }
    const tValRes = validateTimeInput(inlineTaskTime, selectedTasksSubmodule?.timeType || "Hours");
    if (!tValRes.isValid) {
      toast.error(tValRes.error);
      return;
    }

    const subId = selectedTasksSubmodule?.id || selectedTasksSubmodule?._id;
    if (!subId) return;

    const currentSubTasks = selectedTasksSubmodule?.tasks || [];
    const updatedTasksList = [
      ...currentSubTasks,
      {
        taskName: inlineTaskName.trim(),
        taskTime: inlineTaskTime.trim(),
        totalHours: inlineTaskTime.trim(),
        estimatedHours: inlineTaskTime.trim(),
        timeType: selectedTasksSubmodule?.timeType || "Hours"
      }
    ];

    const subTimeSummary = calculateSubmoduleTimeFromTasks(updatedTasksList);

    const subHoursVal = validateSubmoduleHours(
      subTimeSummary.totalHours,
      moduleTotalHours,
      null,
      null,
      allSubmodules.length > 0 ? allSubmodules : submodules,
      subId,
      subTimeSummary.timeType,
      moduleTotalMin,
      moduleTimeType
    );
    if (!subHoursVal.valid) {
      toast.error(subHoursVal.message);
      return;
    }

    setIsAddingInlineTask(true);
    try {
      const res = await addTaskByEmployee(projectId, moduleId, subId, {
        taskName: inlineTaskName.trim(),
        taskTime: inlineTaskTime.trim(),
        totalHours: inlineTaskTime.trim(),
        estimatedHours: inlineTaskTime.trim(),
        timeType: selectedTasksSubmodule?.timeType || "Hours",
        type: inlineTaskType || "Feature",
        description: inlineTaskDesc.trim(),
        creationDate: new Date().toISOString()
      });

      if (res && res.success) {
        toast.success(`Task "${inlineTaskName.trim()}" added successfully!`);
        setInlineTaskName("");
        setInlineTaskTime("");
        setInlineTaskType("Feature");
        setInlineTaskDesc("");
        setIsAddTaskInlineOpen(false);

        // Refresh submodules list
        const resSub = await getModuleSubmodules(projectId, moduleId);
        if (resSub && resSub.success) {
          setFilteredSubmodules(resSub.submodules || []);
          const updatedSub = (resSub.submodules || []).find(
            s => String(s.id || s._id) === String(subId)
          );
          if (updatedSub) {
            setSelectedTasksSubmodule(updatedSub);
          }
        }
      } else {
        toast.error(res?.message || "Failed to add task");
      }
    } catch (err) {
      console.error("Add task error:", err);
      toast.error("Failed to add task. Please try again.");
    } finally {
      setIsAddingInlineTask(false);
    }
  };

  const handleOpenEditModal = (sub) => {
    setEditingSubmodule(sub);
    setEditSubName(sub.subModule || sub.name || "");
    setEditSubDesc(sub.description || "");
    setEditSubTimeType(sub.timeType === "Minutes" || sub.timeType === "Minutes based" ? "Minutes" : "Hours");
    setEditSubStart(sub.estimatedStartDate || sub.startDate || "");
    setEditSubEnd(sub.estimatedEndDate || sub.endDate || "");
    setEditSubTotalHours(sub.totalHours || sub.estimatedHours || "");
    setEditSubLinkUrl(sub.linkUrl || sub.linkId || "");
    setIsEditSubmoduleModalOpen(true);
  };

  const handleSaveEditSubmodule = async (e) => {
    e.preventDefault();

    if (!editSubName || !editSubName.trim()) {
      toast.error("Sub-Module Name is required");
      return;
    }

    // Prevent duplicate submodule name in the same module
    const isDuplicate = (allSubmodules.length > 0 ? allSubmodules : submodules).some(
      (s) =>
        String(s.id || s._id) !== String(editingSubmodule?.id || editingSubmodule?._id) &&
        (s.subModule || s.name || "").trim().toLowerCase() === editSubName.trim().toLowerCase()
    );
    if (isDuplicate) {
      toast.error(`A sub-module named "${editSubName.trim()}" already exists in this module.`);
      return;
    }

    // VALIDATION: Validate Sub-Module Total Hours against Module Hours
    if (!editSubTotalHours.trim()) {
      toast.error(editSubTimeType === "Minutes" ? "Est. Total Minutes is required" : "Est. Total Hours is required");
      return;
    }
    const hoursVal = validateSubmoduleHours(
      editSubTotalHours,
      moduleTotalHours,
      null,
      null,
      allSubmodules.length > 0 ? allSubmodules : submodules,
      editingSubmodule?.id || editingSubmodule?._id,
      editSubTimeType,
      moduleTotalMin,
      moduleTimeType
    );
    if (!hoursVal.valid) {
      toast.error(hoursVal.message);
      return;
    }

    // Ensure new submodule time is not less than the sum of its existing tasks
    const existingTasks = editingSubmodule?.tasks || [];
    if (existingTasks.length > 0) {
      const existingTasksMins = existingTasks.reduce((acc, t) => {
        const tVal = t.taskTime || t.totalHours || t.estimatedHours || 0;
        return acc + parseTimeToMinutes(tVal, t.timeType || "Hours");
      }, 0);
      const newSubMins = parseTimeToMinutes(editSubTotalHours, editSubTimeType || "Hours");
      if (newSubMins < existingTasksMins - 0.001) {
        const tasksDisplay = formatMinutesToDisplay(existingTasksMins);
        const subDisplay = formatMinutesToDisplay(newSubMins);
        toast.error(`Sub-module time (${subDisplay}) cannot be less than the total time of its existing tasks (${tasksDisplay}). Please reduce task times first.`);
        return;
      }
    }

    setIsUpdatingSubmodule(true);

    try {
      const computedSubHours = editSubTotalHours.trim();

      const payload = {
        name: editSubName.trim(),
        subModule: editSubName.trim(),
        description: editingSubmodule?.description || "",
        timeType: editSubTimeType || "Hours",
        totalHours: computedSubHours,
        estimatedHours: computedSubHours,
        linkUrl: editSubLinkUrl.trim(),
        linkId: editSubLinkUrl.trim(),
        startDate: null,
        endDate: null,
        estimatedStartDate: null,
        estimatedEndDate: null,
      };

      console.log("Edit sub-module payload:", payload);

      const res = await updateSubmoduleWork(
        projectId,
        moduleId,
        editingSubmodule.id,
        payload
      );

      if (res?.success) {
        toast.success(
          `Sub-module "${editSubName.trim()}" updated successfully`
        );

        setIsEditSubmoduleModalOpen(false);
        setEditingSubmodule(null);

        // Refresh submodules
        const resSub = await getModuleSubmodules(
          projectId,
          moduleId
        );

        if (resSub?.success) {
          setFilteredSubmodules(resSub.submodules || []);
        }
      } else {
        toast.error(
          res?.message || "Failed to update sub-module"
        );
      }
    } catch (err) {
      console.error("Error updating sub-module:", err);

      toast.error(
        err?.response?.data?.message ||
        "Failed to update sub-module"
      );
    } finally {
      setIsUpdatingSubmodule(false);
    }
  };

  // Access permissions
  const [submoduleCanAdd, setSubmoduleCanAdd] = useState(false);
  const [submoduleCanEdit, setSubmoduleCanEdit] = useState(false);
  const [taskCanAdd, setTaskCanAdd] = useState(false);
  const [taskCanEdit, setTaskCanEdit] = useState(false);
  const [importExcelCanAdd, setImportExcelCanAdd] = useState(false);
  const [importExcelCanEdit, setImportExcelCanEdit] = useState(false);
  const [exportExcelCanAdd, setExportExcelCanAdd] = useState(false);
  const [exportExcelCanEdit, setExportExcelCanEdit] = useState(false);

  // Import / Export Excel state
  const [isImporting, setIsImporting] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [isImportInfoOpen, setIsImportInfoOpen] = useState(false);
  const importInputRef = useRef(null);

  // Load xlsx from CDN (SheetJS)
  const loadXlsx = () => new Promise((resolve, reject) => {
    if (window.XLSX) { resolve(window.XLSX); return; }
    const script = document.createElement('script');
    script.src = 'https://cdn.sheetjs.com/xlsx-0.20.3/package/dist/xlsx.full.min.js';
    script.onload = () => resolve(window.XLSX);
    script.onerror = () => reject(new Error('Failed to load xlsx library'));
    document.head.appendChild(script);
  });

  // Handle Excel file import
  const handleImportExcel = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    // Reset input so same file can be re-selected
    e.target.value = '';

    setIsImporting(true);
    try {
      const XLSX = await loadXlsx();

      // Read file as ArrayBuffer
      const arrayBuffer = await file.arrayBuffer();
      const workbook = XLSX.read(arrayBuffer, { type: 'array', cellDates: true });
      const sheetName = workbook.SheetNames[0];
      const sheet = workbook.Sheets[sheetName];

      // Convert to array-of-arrays (raw)
      const rows = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '' });

      // Find header row (first row with recognisable column)
      let headerIdx = 0;
      for (let i = 0; i < Math.min(5, rows.length); i++) {
        const r = rows[i].map(c => String(c).toLowerCase().trim());
        if (r.some(c => c.includes('sub') || c.includes('module') || c.includes('s.no'))) {
          headerIdx = i;
          break;
        }
      }

      const headers = rows[headerIdx].map(c => String(c).toLowerCase().trim());

      const colIdx = (keywords) => {
        for (const kw of keywords) {
          const idx = headers.findIndex(h => h.includes(kw));
          if (idx !== -1) return idx;
        }
        return -1;
      };

      const iSno = colIdx(['s.no', 'sno', 'serial', 'no.', 'sl']);
      const iSub = colIdx(['sub-module', 'submodule', 'sub module', 'module']);
      // colIdx uses h.includes(kw), so 'status' would also match 'log status'.
      // Use headers.indexOf for an exact match fallback to safely pick the 'Status' column only.
      const iStatus = colIdx(['sub status', 'submodule status']) !== -1
        ? colIdx(['sub status', 'submodule status'])
        : headers.indexOf('status');
      const iDate = colIdx(['date']);
      const iDesc = colIdx(['description', 'desc', 'details', 'task']);
      const iStart = colIdx(['start time', 'starttime', 'start']);
      const iEnd = colIdx(['end time', 'endtime', 'end']);
      const iLogStatus = colIdx(['log status', 'status']); // 'log status' matched first ✓


      const dataRows = rows.slice(headerIdx + 1).filter(r => r.some(c => c !== ''));

      // Group rows by sub-module name
      const submoduleMap = {};
      dataRows.forEach((row) => {
        const subName = iSub !== -1 ? String(row[iSub] || '').trim() : '';
        if (!subName) return;

        if (!submoduleMap[subName]) {
          submoduleMap[subName] = {
            submoduleName: subName,
            status: iStatus !== -1 ? String(row[iStatus] || 'Not Started').trim() : 'Not Started',
            timeLogs: []
          };
        } else {
          // Always overwrite status — so the LAST row's Status column value is used
          if (iStatus !== -1 && String(row[iStatus] || '').trim()) {
            submoduleMap[subName].status = String(row[iStatus]).trim();
          }
        }

        // Parse date & times
        const rawDate = iDate !== -1 ? row[iDate] : '';
        const rawStart = iStart !== -1 ? row[iStart] : '';
        const rawEnd = iEnd !== -1 ? row[iEnd] : '';

        /**
         * Robustly convert a cell value to an ISO date-time string.
         * Handles:
         *  - JS Date objects (xlsx cellDates:true)
         *  - ISO strings (re-import of previously exported data)
         *  - "DD/MM/YYYY HH:MM"  ← our own export format
         *  - "DD/MM/YYYY"        ← date-only
         *  - "HH:MM AM/PM"       ← time-only (needs a base date)
         *  - "HH:MM"             ← 24-h time-only (needs a base date)
         *  - Generic string that new Date() can parse
         */
        const toISO = (dateVal, timeVal) => {
          // Helper: parse a time string "HH:MM" or "HH:MM AM/PM" into { h, m }
          const parseTimeStr = (s) => {
            if (!s && s !== 0) return null;
            const str = String(s).trim();
            // "HH:MM AM/PM" or "HH:MM:SS AM/PM"
            const ampm = str.match(/^(\d{1,2}):(\d{2})(?::\d{2})?\s*(am|pm)$/i);
            if (ampm) {
              let h = parseInt(ampm[1], 10);
              const m = parseInt(ampm[2], 10);
              const period = ampm[3].toLowerCase();
              if (period === 'pm' && h < 12) h += 12;
              if (period === 'am' && h === 12) h = 0;
              return { h, m };
            }
            // "HH:MM" or "HH:MM:SS" (24-hour)
            const hm = str.match(/^(\d{1,2}):(\d{2})(?::\d{2})?$/);
            if (hm) return { h: parseInt(hm[1], 10), m: parseInt(hm[2], 10) };
            return null;
          };

          // Helper: parse "DD/MM/YYYY" → { y, mo, d }
          const parseDMY = (s) => {
            const m = String(s).trim().match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
            if (m) return { d: parseInt(m[1], 10), mo: parseInt(m[2], 10) - 1, y: parseInt(m[3], 10) };
            return null;
          };

          try {
            // ── Case 1: timeVal is a JS Date (xlsx cellDates) ──────────────
            if (timeVal instanceof Date && !isNaN(timeVal.getTime())) {
              return timeVal.toISOString();
            }

            // ── Case 2: dateVal is a JS Date ───────────────────────────────
            if (dateVal instanceof Date && !isNaN(dateVal.getTime())) {
              const base = dateVal;
              if (timeVal) {
                const tp = parseTimeStr(timeVal);
                if (tp) {
                  return new Date(Date.UTC(
                    base.getUTCFullYear(), base.getUTCMonth(), base.getUTCDate(), tp.h, tp.m
                  )).toISOString();
                }
              }
              return base.toISOString();
            }

            const dateStr = String(dateVal || '').trim();
            const timeStr = String(timeVal || '').trim();

            // ── Case 3: timeStr is "DD/MM/YYYY HH:MM" (our export format) ──
            // This happens when Start Time column contains the full datetime
            const fullDT = timeStr.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})\s+(\d{1,2}):(\d{2})(?::\d{2})?(?:\s*(am|pm))?$/i);
            if (fullDT) {
              let h = parseInt(fullDT[4], 10);
              const m = parseInt(fullDT[5], 10);
              if (fullDT[6]) {
                const period = fullDT[6].toLowerCase();
                if (period === 'pm' && h < 12) h += 12;
                if (period === 'am' && h === 12) h = 0;
              }
              return new Date(
                parseInt(fullDT[3], 10),
                parseInt(fullDT[2], 10) - 1,
                parseInt(fullDT[1], 10),
                h, m
              ).toISOString();
            }

            // ── Case 4: dateStr is "DD/MM/YYYY HH:MM" (date column has full datetime) ──
            const fullDTd = dateStr.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})\s+(\d{1,2}):(\d{2})(?::\d{2})?(?:\s*(am|pm))?$/i);
            if (fullDTd) {
              let h = parseInt(fullDTd[4], 10);
              const m = parseInt(fullDTd[5], 10);
              if (fullDTd[6]) {
                const period = fullDTd[6].toLowerCase();
                if (period === 'pm' && h < 12) h += 12;
                if (period === 'am' && h === 12) h = 0;
              }
              return new Date(
                parseInt(fullDTd[3], 10),
                parseInt(fullDTd[2], 10) - 1,
                parseInt(fullDTd[1], 10),
                h, m
              ).toISOString();
            }

            // ── Case 5: dateStr is "DD/MM/YYYY", timeStr is "HH:MM" or "HH:MM AM/PM" ──
            const dmy = parseDMY(dateStr);
            if (dmy) {
              const tp = parseTimeStr(timeStr);
              const h = tp ? tp.h : 0;
              const m = tp ? tp.m : 0;
              return new Date(dmy.y, dmy.mo, dmy.d, h, m).toISOString();
            }

            // ── Case 6: ISO string or any generic parseable string ──────────
            const combined = timeStr ? `${dateStr} ${timeStr}` : dateStr;
            if (!combined.trim()) return null;
            const d = new Date(combined);
            return isNaN(d.getTime()) ? null : d.toISOString();
          } catch { return null; }
        };

        const startISO = toISO(rawDate, rawStart);
        const endISO = toISO(rawDate, rawEnd);
        const desc = iDesc !== -1 ? String(row[iDesc] || '').trim() : '';
        const logSt = iLogStatus !== -1 ? String(row[iLogStatus] || 'Pending').trim() : 'Pending';

        // Only add the time-log if we have at least one valid timestamp
        // (rows with no time data would fail backend validation)
        if (startISO || endISO) {
          submoduleMap[subName].timeLogs.push({
            date: rawDate instanceof Date ? rawDate.toISOString().split('T')[0] : String(rawDate),
            description: desc,
            startTime: startISO,
            endTime: endISO,
            status: logSt
          });
        }

      });

      const payload = Object.values(submoduleMap);
      if (payload.length === 0) {
        toast.error('No valid data found in the Excel file. Please check the column headers.');
        return;
      }

      const res = await importSubmodulesExcel(projectId, moduleId, payload);
      if (res && res.success) {
        toast.success(res.message || 'Excel imported successfully!');
        // Refresh submodule list
        const resSub = await getModuleSubmodules(projectId, moduleId);
        if (resSub && resSub.success) setFilteredSubmodules(resSub.submodules || []);
      } else {
        toast.error(res?.message || 'Import failed. Please check the file and try again.');
      }
    } catch (err) {
      console.error('Excel import error:', err);
      toast.error('Failed to import Excel: ' + (err.message || 'Unknown error'));
    } finally {
      setIsImporting(false);
    }
  };

  // Handle Excel export — data comes from the backend (source of truth)
  const handleExportExcel = async () => {
    setIsExporting(true);
    try {
      const XLSX = await loadXlsx();

      // Fetch structured data from backend (includes all TimeSheets from DB)
      const res = await exportSubmodulesExcel(projectId, moduleId);
      if (!res || !res.success) {
        toast.error(res?.message || 'Failed to fetch export data from server.');
        return;
      }

      const backendRows = res.rows || [];
      if (backendRows.length === 0) {
        toast.error('No sub-modules to export.');
        return;
      }

      const fmtDateTime = (isoStr) => {
        if (!isoStr) return '';
        try {
          const d = new Date(isoStr);
          if (isNaN(d.getTime())) return '';
          const pad = n => String(n).padStart(2, '0');
          const day = pad(d.getDate());
          const month = pad(d.getMonth() + 1);
          const year = d.getFullYear();
          let hours = d.getHours();
          const mins = pad(d.getMinutes());
          const ampm = hours >= 12 ? 'PM' : 'AM';
          hours = hours % 12 || 12;          // convert 0 → 12, 13 → 1, etc.
          return `${day}/${month}/${year} ${pad(hours)}:${mins} ${ampm}`;
        } catch { return ''; }
      };

      // Map backend rows → Excel rows
      const excelRows = backendRows.map(r => ({
        'S.No': r.sno,
        'Sub-Module': r.submoduleName,
        'Status': r.submoduleStatus,
        'Estimated Time': r.estimatedTime || '',
        'Date': r.date,
        'Description': r.description,
        'Start Time': fmtDateTime(r.startTime),
        'End Time': fmtDateTime(r.endTime),
        'Log Status': r.logStatus
      }));

      // Build worksheet
      const ws = XLSX.utils.json_to_sheet(excelRows);
      ws['!cols'] = [
        { wch: 6 },   // S.No
        { wch: 28 },  // Sub-Module
        { wch: 14 },  // Status
        { wch: 20 },  // Estimated Time
        { wch: 14 },  // Date
        { wch: 36 },  // Description
        { wch: 22 },  // Start Time
        { wch: 22 },  // End Time
        { wch: 14 }   // Log Status
      ];


      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, 'Sub-Modules');

      const exportModuleName = res.moduleName || moduleName || 'submodules';
      const fileName = `${exportModuleName}_export_${new Date().toISOString().split('T')[0]}.xlsx`;
      XLSX.writeFile(wb, fileName);
      toast.success(`Exported ${excelRows.length} row(s) to "${fileName}"`);
    } catch (err) {
      console.error('Excel export error:', err);
      toast.error('Failed to export Excel: ' + (err.message || 'Unknown error'));
    } finally {
      setIsExporting(false);
    }
  };

  useEffect(() => {
    const fetchSubmodulesAndTodos = async () => {
      try {
        setLoading(true);
        const resSub = await getModuleSubmodules(projectId, moduleId);

        if (resSub && resSub.success) {
          setProjectName(resSub.projectName || resSub.project?.name || resSub.project?.projectName || location.state?.projectName || "");
          setModuleName(resSub.moduleName || "");
          const modH = resSub.totalHours || (resSub.startDate && resSub.endDate ? calculateTotalHoursFromDates(resSub.startDate, resSub.endDate) : "");
          setModuleTotalHours(modH);
          setModuleTimeType(resSub.timeType || (resSub.totalMin ? "Minutes based" : "Hours based"));
          setModuleTotalMin(resSub.totalMin || "");
          setFilteredSubmodules(resSub.submodules || []);
        } else {
          toast.error(resSub?.message || "No submodules could be loaded");
        }

        try {
          const resProj = await getProjectById(projectId);
          if (resProj && (resProj.project || resProj.success)) {
            setCurrentProject(resProj.project || resProj);
          }
        } catch (projErr) {
          console.warn("Could not load project details:", projErr?.message);
        }

        try {
          const resTodo = await getTodos();
          if (resTodo && resTodo.success) {
            setTodos(resTodo.todos || []);
          }
        } catch (todoErr) {
          console.warn("Could not load todos:", todoErr?.message);
        }

        try {
          const resHolidays = await getHolidays();
          if (resHolidays && resHolidays.success && resHolidays.holidays) {
            const holidayStrings = resHolidays.holidays.map(h => {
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
        } catch (holErr) {
          console.warn("Could not load holidays:", holErr?.message);
        }
      } catch (err) {
        console.error("Error loading details:", err);
        toast.error("Failed to load details");
      } finally {
        setLoading(false);
      }
    };

    fetchSubmodulesAndTodos();
  }, [projectId, moduleId, navigate, toast, location.state]);

  // Real-time cross-tab synchronization listener for MySubModule
  useEffect(() => {
    if (!projectId) return;

    const handleSync = (data) => {
      if (String(data.projectId) === String(projectId)) {
        if (data.type === 'MODULE_UPDATED' || data.type === 'MODULE_HOURS_CHANGING') {
          if (String(data.moduleId) === String(moduleId)) {
            if (data.totalHours !== undefined && data.totalHours !== null) {
              setModuleTotalHours(String(data.totalHours));
            }
          }
          if (data.type === 'MODULE_UPDATED') {
            getModuleSubmodules(projectId, moduleId).then(resSub => {
              if (resSub && resSub.success) {
                setFilteredSubmodules(resSub.submodules || []);
              }
            }).catch(e => console.error("Sync error in MySubModule:", e));
            getProjectById(projectId).then(resProj => {
              if (resProj && (resProj.project || resProj.success)) {
                setCurrentProject(resProj.project || resProj);
              }
            }).catch(() => {});
          }
        } else if (data.type === 'PROJECT_UPDATED' || data.type === 'MODULE_DELETED' || data.type === 'SUBMODULE_UPDATED') {
          getModuleSubmodules(projectId, moduleId).then(resSub => {
            if (resSub && resSub.success) {
              setFilteredSubmodules(resSub.submodules || []);
            }
          }).catch(e => console.error("Sync error in MySubModule:", e));
          getProjectById(projectId).then(resProj => {
            if (resProj && (resProj.project || resProj.success)) {
              setCurrentProject(resProj.project || resProj);
            }
          }).catch(() => {});
        }
      }
    };

    const unsubscribe = subscribeProjectUpdate(handleSync);
    const handleFocus = () => {
      getModuleSubmodules(projectId, moduleId).then(resSub => {
        if (resSub && resSub.success) {
          setFilteredSubmodules(resSub.submodules || []);
        }
      }).catch(e => console.error("Focus sync error in MySubModule:", e));
      getProjectById(projectId).then(resProj => {
        if (resProj && (resProj.project || resProj.success)) {
          setCurrentProject(resProj.project || resProj);
        }
      }).catch(() => {});
    };
    window.addEventListener('focus', handleFocus);

    return () => {
      unsubscribe();
      window.removeEventListener('focus', handleFocus);
    };
  }, [projectId, moduleId]);

  // If any submodule has all tasks completed but status is not "Completed", sync it to backend
  useEffect(() => {
    const uncompletedWithAllTasksDone = (submodules || []).filter(
      s => s.status !== "Completed" && (s.tasks || []).length > 0 && (s.tasks || []).every(t => t.status === "Completed")
    );
    if (uncompletedWithAllTasksDone.length > 0 && projectId && moduleId) {
      uncompletedWithAllTasksDone.forEach(s => {
        const sId = s.id || s._id;
        if (sId) {
          updateSubmoduleWork(projectId, moduleId, sId, { status: "Completed" }).catch(() => {});
        }
      });
    }
  }, [submodules, projectId, moduleId]);

  // Fetch access permissions for current project
  useEffect(() => {
    const fetchAccess = async () => {
      try {
        const res = await getEditAccesses(projectId);
        if (res && res.success && res.editAccesses) {
          const norm = (s) => String(s || "").trim().toLowerCase().replace(/[-_\s]/g, "");

          const subAccess = res.editAccesses.find((a) => norm(a.name) === "submodule");
          setSubmoduleCanAdd(Boolean(subAccess?.canAdd));
          setSubmoduleCanEdit(Boolean(subAccess?.canEdit));

          const taskAccess = res.editAccesses.find((a) => norm(a.name) === "task");
          setTaskCanAdd(Boolean(taskAccess?.canAdd));
          setTaskCanEdit(Boolean(taskAccess?.canEdit));

          const impAccess = res.editAccesses.find((a) => norm(a.name) === "importexcel");
          setImportExcelCanAdd(Boolean(impAccess?.canAdd));
          setImportExcelCanEdit(Boolean(impAccess?.canEdit));

          const expAccess = res.editAccesses.find((a) => norm(a.name) === "exportexcel");
          setExportExcelCanAdd(Boolean(expAccess?.canAdd));
          setExportExcelCanEdit(Boolean(expAccess?.canEdit));
        }
      } catch (e) {
        // silent fail
      }
    };
    if (projectId) fetchAccess();
  }, [projectId]);

  // Helper to format actual time
  const formatTime12h = (timeStr) => {
    if (!timeStr) return "—";
    const d = new Date(timeStr);
    if (isNaN(d.getTime())) return "—";
    return d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", hour12: true });
  };

  const formatDateShort = (timeStr) => {
    if (!timeStr) return "—";
    const d = new Date(timeStr);
    if (isNaN(d.getTime())) return "—";
    const day = String(d.getDate()).padStart(2, "0");
    const month = String(d.getMonth() + 1).padStart(2, "0");
    const year = d.getFullYear();
    return `${day}-${month}-${year}`;
  };

  const getSubmoduleActualTime = (sub) => {
    if (!sub.logs || sub.logs.length === 0) return "0 hrs";
    let totalMins = 0;
    sub.logs.forEach((log) => {
      if (log.startTime && log.endTime) {
        const s = new Date(log.startTime);
        const e = new Date(log.endTime);
        const diffMs = e - s;
        if (diffMs > 0) {
          s.setSeconds(0, 0);
          e.setSeconds(0, 0);
          totalMins += Math.max(1, Math.round((e - s) / 60000));
        }
      }
    });

    if (totalMins === 0) return "0 hrs";

    const hours = Math.floor(totalMins / 60);
    const mins = totalMins % 60;
    const hoursFormatted = mins > 0 ? `${hours}.${String(mins).padStart(2, "0")}` : `${hours}`;

    return `${hoursFormatted} hr${hoursFormatted !== "1" ? "s" : ""}`;
  };

  const getModuleTotalHoursVal = () => {
    if (moduleTimeType === "Minutes" || moduleTimeType === "Minutes based" || moduleTotalMin) {
      const parsedM = parseFloat(String(moduleTotalMin || moduleTotalHours || "0").replace(/[^0-9.]/g, ""));
      if (!isNaN(parsedM) && parsedM > 0) {
        return Math.round((parsedM / 60) * 100) / 100;
      }
    }
    const num = parseFloat(String(moduleTotalHours || "0").replace(/[^0-9.]/g, ""));
    return isNaN(num) ? 0 : num;
  };

  const getProjectAvailableHoursForModule = () => {
    const pModules = currentProject?.modules || [];
    const curModId = moduleId;
    const currentModH = getModuleTotalHoursVal();

    const curModIdStr = String(curModId || "");
    let foundCur = false;
    const modulesWithLatest = (pModules || []).map(m => {
      const mId = String(m.id || m._id || "");
      if (curModIdStr && mId === curModIdStr) {
        foundCur = true;
        return { ...m, totalHours: currentModH };
      }
      return m;
    });
    if (!foundCur && curModIdStr && currentModH > 0) {
      modulesWithLatest.push({ id: curModId, totalHours: currentModH });
    }

    const { projTotalHours, remainingHours } = calculateRemainingModuleHours(
      currentProject?.startDate,
      currentProject?.endDate,
      modulesWithLatest,
      null,
      currentProject?.totalHours
    );

    const projectTotalHours = currentProject?.totalHours || "0 hrs";
    const projectRemainingHoursNum = parseFloat(String(remainingHours).replace(/[^0-9.]/g, "")) || 0;
    const isProjectOver = String(remainingHours).includes("Over by");
    const projectRemainingHours = isProjectOver
      ? `Over by ${formatDecimalHoursToHHMM(projectRemainingHoursNum)} hrs`
      : `${formatDecimalHoursToHHMM(projectRemainingHoursNum)} hrs`;

    const maxAvailH = Math.max(0, currentModH + (isProjectOver ? 0 : projectRemainingHoursNum));
    const maxAvailableForModule = `${formatDecimalHoursToHHMM(maxAvailH)} hrs`;

    const { displayRemaining: moduleRemainingTime } = calculateRemainingSubmoduleHours(
      moduleTotalHours,
      currentProject?.startDate,
      currentProject?.endDate,
      allSubmodules.length > 0 ? allSubmodules : submodules,
      null,
      moduleTotalMin,
      moduleTimeType
    );

    return {
      projectTotalHours,
      projectRemainingHours,
      projectRemainingHoursNum,
      moduleRemainingTime,
      maxAvailableForModule,
      maxAvailableForModuleNum: maxAvailH,
      currentModuleHours: currentModH,
      isProjectOver
    };
  };

  const handleOpenIncreaseModuleModal = (suggestedHours = null) => {
    const { currentModuleHours, isProjectOver, projectRemainingHoursNum } = getProjectAvailableHoursForModule();
    const { remainingMinutes: moduleRemMins } = calculateRemainingSubmoduleHours(
      moduleTotalHours,
      currentProject?.startDate,
      currentProject?.endDate,
      allSubmodules.length > 0 ? allSubmodules : submodules,
      null,
      moduleTotalMin,
      moduleTimeType
    );
    const moduleRemainingHoursNum = Math.round((moduleRemMins / 60) * 100) / 100;

    const isNum = typeof suggestedHours === "number" && !isNaN(suggestedHours);
    const isNumStr = typeof suggestedHours === "string" && !isNaN(parseFloat(suggestedHours)) && suggestedHours.trim() !== "" && !suggestedHours.includes("object");
    const validSuggested = isNum ? suggestedHours : (isNumStr ? parseFloat(suggestedHours) : null);

    if (validSuggested !== null && validSuggested > 0) {
      let extraMod = 0;
      let targetModuleTotal = 0;
      if (validSuggested <= currentModuleHours) {
        extraMod = Math.max(0, Math.round((validSuggested - Math.max(0, moduleRemainingHoursNum || 0)) * 100) / 100);
        targetModuleTotal = Math.round((currentModuleHours + extraMod) * 100) / 100;
      } else {
        targetModuleTotal = validSuggested;
        extraMod = Math.max(0, Math.round((targetModuleTotal - currentModuleHours) * 100) / 100);
      }

      setNewModuleHoursInput(extraMod > 0 ? String(targetModuleTotal) : "");

      const effectiveProjRem = isProjectOver ? 0 : Math.max(0, projectRemainingHoursNum);
      const deficit = Math.max(0, Math.round((extraMod - effectiveProjRem) * 100) / 100);
      if (deficit > 0 || isProjectOver) {
        setProjectModalAddHours(String(deficit));
      } else {
        setProjectModalAddHours("");
      }
    } else {
      setNewModuleHoursInput("");
      setProjectModalAddHours("");
    }

    setProjectExtensionReason("");
    setProjectCustomReason("");
    setIsIncreaseModuleModalOpen(true);
  };

  const handleGoToProject = () => {
    setIsIncreaseModuleModalOpen(false);
    navigate(`/employees/my-project/${projectId}`);
  };

  const handleSaveIncreaseModuleHours = async (e) => {
    if (e && e.preventDefault) e.preventDefault();

    if (!submoduleCanEdit) {
      toast.error("You do not have permission to modify module hours");
      return;
    }

    const {
      maxAvailableForModuleNum,
      currentModuleHours,
      isProjectOver,
      projectRemainingHoursNum
    } = getProjectAvailableHoursForModule();

    const newH = parseFloat(newModuleHoursInput);
    if (isNaN(newH) || newH <= 0) {
      toast.error("Please enter a valid module total hours (greater than 0)");
      return;
    }

    if (newH <= currentModuleHours) {
      toast.error(`New module hours must be greater than current module time (${currentModuleHours} hrs).`);
      return;
    }

    const isProjectDeficit = isProjectOver || (maxAvailableForModuleNum > 0 && newH > maxAvailableForModuleNum + 0.001);

    if (isProjectDeficit) {
      const neededFromProject = Math.round((newH - currentModuleHours) * 100) / 100;
      const minRequiredProjectAdd = Math.max(0, Math.round((neededFromProject - Math.max(0, projectRemainingHoursNum)) * 100) / 100);
      let addH = parseFloat(projectModalAddHours) || 0;
      if (addH < minRequiredProjectAdd) {
        addH = minRequiredProjectAdd;
      }
      if (addH <= 0 && isProjectOver) {
        addH = Math.max(1, minRequiredProjectAdd || 1);
      }

      const finalReason = projectExtensionReason === "Other" ? projectCustomReason.trim() : projectExtensionReason.trim();
      if (!finalReason) {
        toast.error(projectExtensionReason === "Other" ? "Please specify the custom extension reason." : "Please select a reason for the extension.");
        return;
      }

      try {
        setIsSavingModuleHours(true);

        const curModIdStr = String(moduleId || "");
        const otherModulesSum = (currentProject?.modules || []).reduce((acc, m) => {
          const mId = String(m.id || m._id || "");
          if (curModIdStr && mId === curModIdStr) return acc;
          const h = parseFloat(String(m.totalHours || m.estimatedHours || 0).replace(/[^0-9.]/g, ""));
          return acc + (isNaN(h) ? 0 : h);
        }, 0);

        const totalAllModulesNeeded = Math.round((otherModulesSum + newH) * 100) / 100;
        const currentProjH = parseFloat(String(currentProject?.totalHours || 0).replace(/[^0-9.]/g, "")) || 0;
        const finalTotalProjH = Math.max(Math.round((currentProjH + addH) * 100) / 100, totalAllModulesNeeded);
        const effectiveAddedHours = Math.max(addH, Math.round((finalTotalProjH - currentProjH) * 100) / 100);
        const newTotalProjHoursStr = `${finalTotalProjH} hrs`;

        const extraDays = Math.ceil(effectiveAddedHours / 8);
        let calculatedEndDate = currentProject?.endDate || "";
        if (currentProject?.endDate) {
          calculatedEndDate = calculateExtendedEndDate(currentProject.endDate, extraDays);
        }

        const newExtensionObj = {
          extendedFrom: currentProject?.endDate || currentProject?.startDate || new Date().toISOString().split('T')[0],
          extendedTo: calculatedEndDate || currentProject?.endDate || "",
          reason: finalReason,
          extendedAt: new Date().toISOString(),
          addedHours: effectiveAddedHours
        };

        const updatedExtensions = [...(currentProject?.deadlineExtensions || []), newExtensionObj];

        // 1. Update Project First
        const projRes = await updateProject(projectId, {
          endDate: calculatedEndDate || currentProject?.endDate,
          totalHours: newTotalProjHoursStr,
          deadlineExtensions: updatedExtensions
        });

        if (!projRes || !projRes.success) {
          toast.error(projRes?.message || "Failed to extend project time");
          setIsSavingModuleHours(false);
          return;
        }

        broadcastProjectUpdate({
          type: 'PROJECT_UPDATED',
          projectId: projectId,
          totalHours: newTotalProjHoursStr,
          endDate: calculatedEndDate
        });
      } catch (err) {
        console.error("Error extending project time:", err);
        toast.error(err?.response?.data?.message || "Failed to extend project time");
        setIsSavingModuleHours(false);
        return;
      }
    }

    try {
      setIsSavingModuleHours(true);
      const isMin = moduleTimeType === "Minutes" || moduleTimeType === "Minutes based";
      const newModuleHoursStr = isMin ? `${Math.round(newH * 60)} mins` : `${newH} hrs`;
      const newTotalMinStr = isMin ? `${Math.round(newH * 60)}` : "";

      const modPayload = {
        totalHours: newModuleHoursStr,
        ...(isMin ? { totalMin: newTotalMinStr } : {})
      };

      const modRes = await updateProjectModule(projectId, moduleId, modPayload);
      if (modRes && modRes.success) {
        toast.success("Module time increased successfully!");
        setIsIncreaseModuleModalOpen(false);
        setModuleTotalHours(newModuleHoursStr);
        if (isMin) setModuleTotalMin(newTotalMinStr);
        broadcastProjectUpdate({
          type: 'MODULE_UPDATED',
          projectId: projectId,
          moduleId: moduleId,
          totalHours: newModuleHoursStr
        });
        const resSub = await getModuleSubmodules(projectId, moduleId);
        if (resSub && resSub.success) {
          setFilteredSubmodules(resSub.submodules || []);
        }
      } else {
        toast.error(modRes?.message || "Failed to update module hours");
      }
    } catch (err) {
      console.error("Error updating module hours:", err);
      toast.error(err?.response?.data?.message || "Failed to update module hours");
    } finally {
      setIsSavingModuleHours(false);
    }
  };

  // Get status color helper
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



  const statusOrder = { "Not Started": 1, "In Progress": 2, "On Hold": 3, "Completed": 4 };
  const filteredSubmodules = submodules
    .filter((sub) => sub.name.toLowerCase().includes(searchTerm.toLowerCase()))
    .sort((a, b) => {
      const orderA = statusOrder[a.status] || 1;
      const orderB = statusOrder[b.status] || 1;
      return orderA - orderB;
    });

  const hasDates = filteredSubmodules.some(
    (s) => (s.estimatedStartDate || s.startDate) && (s.estimatedEndDate || s.endDate)
  );
  const hasHours = filteredSubmodules.some(
    (s) => s.totalHours || s.estimatedHours || s.timeType === "Hours based" || (s.tasks && s.tasks.length > 0)
  );
  const showDatesColumn = hasDates;
  const showHoursColumn = hasHours || !hasDates;

  const handleStartWorkClick = async (sub) => {
    if (startingSubId) return;
    const subId = sub.id || sub._id;

    // If submodule is already In Progress, navigate to work page directly
    if (sub.status === "In Progress") {
      navigate(
        `/employees/my-project/${projectId}/my-work/${moduleId}/submodules/${subId}/work`
      );
      return;
    }

    // Condition: If another task / submodule is already In Progress, cannot start this task
    const activeSub = submodules.find(
      (s) => s.status === "In Progress" && String(s.id || s._id) !== String(subId)
    );
    if (activeSub) {
      const activeName = activeSub.subModule || activeSub.name || "another Sub-Module";
      toast.error(
        `Another task is already in progress: "${activeName}". Please pause or complete it before starting this task.`
      );
      return;
    }

    // If submodule was already marked as read, OR if there are 0 checklist items configured
    if (sub.todoIsRead || !todos || todos.length === 0) {
      try {
        setStartingSubId(subId);
        const res = await startSubmoduleWork(projectId, moduleId, subId);
        if (res && res.success) {
          broadcastProjectUpdate({
            projectId,
            moduleId,
            type: 'SUBMODULE_UPDATED'
          });
          navigate(
            `/employees/my-project/${projectId}/my-work/${moduleId}/submodules/${subId}/work`
          );
        } else {
          if (res?.activeLogFound && res?.activeProjectId && res?.activeModuleId && res?.activeSubmoduleId) {
            const destUrl = `/employees/my-project/${res.activeProjectId}/my-work/${res.activeModuleId}/submodules/${res.activeSubmoduleId}/work`;
            const subName = res.activeSubmoduleName ? `"${res.activeSubmoduleName}"` : "active Sub-Module";
            toast.error(
              `Another task is already in progress in Sub-Module: ${subName}.`,
              10000,
              {
                onClick: () => navigate(destUrl),
                actionText: `Click here to open ${subName} & stop active task`,
              }
            );
          } else {
            toast.error(res?.message || "Please complete/stop your active time log before starting work on another sub-module.");
          }
        }
      } catch (err) {
        toast.error("Failed to start sub-module work");
      } finally {
        setStartingSubId(null);
      }
    } else {
      setSelectedSubmodule(sub);
      setTodoModalOpen(true);
    }
  };

  const handleConfirmTodo = async () => {
    if (!selectedSubmodule || startingSubId) return;
    const subId = selectedSubmodule.id || selectedSubmodule._id;

    // Condition: Check if another task / submodule is already In Progress
    const activeSub = submodules.find(
      (s) => s.status === "In Progress" && String(s.id || s._id) !== String(subId)
    );
    if (activeSub) {
      const activeName = activeSub.subModule || activeSub.name || "another Sub-Module";
      toast.error(
        `Another task is already in progress: "${activeName}". Please pause or complete it before starting this task.`
      );
      setTodoModalOpen(false);
      return;
    }
    try {
      setStartingSubId(subId);
      setUpdatingTodo(true);
      const res = await startSubmoduleWork(projectId, moduleId, subId);
      if (res && res.success) {
        setTodoModalOpen(false);
        broadcastProjectUpdate({
          projectId,
          moduleId,
          type: 'SUBMODULE_UPDATED'
        });
        navigate(
          `/employees/my-project/${projectId}/my-work/${moduleId}/submodules/${subId}/work`
        );
      } else {
        if (res?.activeLogFound && res?.activeProjectId && res?.activeModuleId && res?.activeSubmoduleId) {
          const destUrl = `/employees/my-project/${res.activeProjectId}/my-work/${res.activeModuleId}/submodules/${res.activeSubmoduleId}/work`;
          const subName = res.activeSubmoduleName ? `"${res.activeSubmoduleName}"` : "active Sub-Module";
          toast.error(
            `Another task is already in progress in Sub-Module: ${subName}.`,
            10000,
            {
              onClick: () => navigate(destUrl),
              actionText: `Click here to open ${subName} & stop active task`,
            }
          );
        } else {
          toast.error(res?.message || "Please complete/stop your active time log before starting work on another sub-module.");
        }
      }
    } catch (err) {
      console.error("Error starting submodule work:", err);
      toast.error("Failed to start submodule work");
    } finally {
      setUpdatingTodo(false);
      setStartingSubId(null);
    }
  };

  if (loading) {
    return (
      <div className="space-y-6 animate-fade-in">
        <div className="flex justify-center items-center py-12">
          <div className="text-center">
            <div className="animate-spin inline-block w-8 h-8 border-4 border-primary/20 border-t-primary rounded-full mb-4"></div>
            <p className="text-on-surface-variant">Loading submodules...</p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Header / Breadcrumbs */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <div className="flex items-center gap-1.5 text-xs font-semibold text-on-surface-variant/70 mb-1">
            <span
              className="cursor-pointer hover:text-primary transition-colors"
              onClick={() => navigate("/employees/my-project")}
            >
              Projects
            </span>
            <Icon name="chevron_right" size={12} className="pointer-events-none" />
            <span
              className="cursor-pointer hover:text-primary transition-colors"
              onClick={() => navigate(`/employees/my-project/${projectId}/my-work`)}
            >
              My Work
            </span>
            <Icon name="chevron_right" size={12} className="pointer-events-none" />
            <span className="text-on-surface-variant font-bold">Sub-Modules</span>
          </div>
          <h2 className="text-headline-lg font-headline-lg text-on-surface">Sub-Modules</h2>
          <p className="text-body-md text-on-surface-variant mt-1">
            {projectName && (
              <>
                Project: <span className="font-semibold text-on-surface">{projectName}</span> |{" "}
              </>
            )}
            Module: <span className="font-bold text-primary">"{moduleName}"</span>
          </p>
        </div>

        <div className="flex gap-2 flex-wrap">
          {/* Hidden file input for Excel import */}
          <input
            ref={importInputRef}
            type="file"
            accept=".xlsx,.xls,.csv"
            className="hidden"
            onChange={handleImportExcel}
          />

          {/* Import Excel button */}
          {importExcelCanAdd && (
            <>
              <button
                onClick={() => importInputRef.current?.click()}
                disabled={isImporting}
                className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg font-bold text-sm active:scale-[0.98] transition-all cursor-pointer shadow-sm shadow-emerald-500/20 flex items-center gap-1.5 disabled:opacity-60 disabled:cursor-not-allowed"
                title="Import sub-modules and time-sheet logs from Excel (.xlsx / .csv)"
              >
                {isImporting ? (
                  <>
                    <Icon name="sync" size={16} className="animate-spin" />
                    Importing...
                  </>
                ) : (
                  <>
                    <Icon name="download" size={16} />
                    Import Excel
                  </>
                )}
              </button>

              {/* Import format info button */}
              <button
                onClick={() => setIsImportInfoOpen(true)}
                className="w-9 h-9 flex items-center justify-center rounded-lg border border-emerald-300 text-emerald-700 hover:bg-emerald-50 transition-colors cursor-pointer"
                title="How to format the Excel file for import"
              >
                <Icon name="info" size={20} />
              </button>
            </>
          )}

          {/* Export Excel button */}
          {exportExcelCanAdd && (
            <button
              onClick={handleExportExcel}
              disabled={isExporting}
              className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg font-bold text-sm active:scale-[0.98] transition-all cursor-pointer shadow-sm shadow-indigo-500/20 flex items-center gap-1.5 disabled:opacity-60 disabled:cursor-not-allowed"
              title="Export sub-modules and time-sheet logs to Excel (.xlsx)"
            >
              {isExporting ? (
                <>
                  <Icon name="sync" size={16} className="animate-spin" />
                  Exporting...
                </>
              ) : (
                <>
                  <Icon name="upload_file" size={16} />
                  Export Excel
                </>
              )}
            </button>
          )}

          <button
            onClick={() =>
              navigate(`/employees/my-project/${projectId}/my-work`)
            }
            className="px-5 py-2 border border-outline-variant/30 text-on-surface hover:text-primary hover:border-primary/50 hover:bg-primary/5 rounded-lg font-bold text-label-md transition-colors cursor-pointer flex items-center gap-1.5"
          >
            <Icon name="arrow_back" size={18} />
            Back to Work
          </button>
        </div>
      </div>

      {/* Toolbar: Search bar + Add Sub-Module on left, Hours Badge + Increase Time on right */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        {/* Left: Search bar + Add Sub-Module */}
        <div className="flex items-center gap-3 flex-wrap">
          {/* Search bar */}
          <div className="relative w-full sm:w-[280px]">
            <Icon name="search" size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-on-surface-variant pointer-events-none" />
            <input
              type="text"
              placeholder="Search submodules..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full h-10 bg-surface-container-low border border-outline-variant/30 rounded-lg pl-9 pr-9 text-xs sm:text-sm text-on-surface placeholder:text-on-surface-variant/70 focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent transition-all"
            />
            {searchTerm && (
              <button
                type="button"
                onClick={() => setSearchTerm("")}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-on-surface-variant hover:text-on-surface cursor-pointer"
              >
                <Icon name="close" size={16} />
              </button>
            )}
          </div>

          {submoduleCanAdd && (
            <button
              type="button"
              onClick={() => {
                setNewSubmoduleName("");
                setNewSubmoduleDesc("");
                const isMinMod = moduleTimeType === "Minutes based" || Boolean(moduleTotalMin);
                setNewSubmoduleTimeType(isMinMod ? "Minutes" : "Hours");
                setNewSubmoduleStart("");
                setNewSubmoduleEnd("");
                setNewSubmoduleTotalHours("");
                setIsAddSubmoduleModalOpen(true);
              }}
              className="h-10 px-3.5 bg-primary text-white rounded-lg font-bold text-xs sm:text-sm hover:brightness-110 active:scale-[0.98] transition-all cursor-pointer shadow-sm shadow-primary/20 flex items-center gap-1.5 flex-shrink-0 whitespace-nowrap"
            >
              <Icon name="add" size={16} />
              Add Sub-Module
            </button>
          )}
        </div>

        {/* Right: Hours Badge + Increase Time Button */}
        <div className="flex items-center gap-2.5 flex-wrap sm:flex-nowrap flex-shrink-0">
          {(() => {
            const subsForModuleRemaining = allSubmodules.length > 0 ? allSubmodules : submodules;
            const { displayTotal, displayRemaining } = calculateRemainingSubmoduleHours(
              moduleTotalHours,
              null,
              null,
              subsForModuleRemaining,
              null,
              moduleTotalMin,
              moduleTimeType
            );

            const empTotalMinutes = (submodules || []).reduce((acc, s) => {
              const timeSummary = calculateSubmoduleTimeFromTasks(s.tasks, s.totalHours, s.timeType);
              const mins = timeSummary.hoursVal ? Math.round(timeSummary.hoursVal * 60) : Math.round(getSubmoduleHoursVal(s) * 60);
              return acc + mins;
            }, 0);
            const employeeDisplayTime = empTotalMinutes > 0 ? formatMinutesToDisplay(empTotalMinutes) : "0 hrs";

            return (
              <div
                className="h-10 px-3 bg-surface-container-low border border-outline-variant/30 rounded-lg text-xs font-semibold text-slate-700 flex items-center gap-1.5 whitespace-nowrap shadow-xs flex-shrink-0"
                title={`Total Time: ${displayTotal} | Your Time: ${employeeDisplayTime} | Remaining Time: ${displayRemaining}`}
              >
                <Icon name="schedule" size={15} className="text-primary flex-shrink-0" />
                <span>
                  Total: <strong className="text-slate-900 font-bold">{displayTotal}</strong>
                </span>
                <span className="text-slate-300 font-bold mx-0.5">/</span>
                <span>
                  Your: <strong className="text-blue-600 font-bold">{employeeDisplayTime}</strong>
                </span>
                <span className="text-slate-300 font-bold mx-0.5">/</span>
                <span className="text-emerald-600 font-bold">
                  Rem: {displayRemaining}
                </span>
              </div>
            );
          })()}
          {submoduleCanEdit && (
            <button
              type="button"
              onClick={() => handleOpenIncreaseModuleModal()}
              className="h-10 px-3.5 bg-primary/10 hover:bg-primary text-primary hover:text-white rounded-lg font-bold text-xs border border-primary/30 transition-all cursor-pointer shadow-xs flex items-center gap-1.5 active:scale-95 whitespace-nowrap flex-shrink-0"
              title="Increase module time"
            >
              <Icon name="more_time" size={15} />
              <span>Increase Time</span>
            </button>
          )}
        </div>
      </div>

      {/* Submodules Listing Table */}
      <div className="bg-white rounded-xl shadow-sm border border-outline-variant/30 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[800px]">
            <thead>
              <tr className="bg-surface-container/30 border-b border-outline-variant/20">
                <th className="py-3 px-4 text-xs font-bold text-on-surface-variant uppercase tracking-wider w-[60px]">
                  S.NO.
                </th>
                <th className="py-3 px-4 text-xs font-bold text-on-surface-variant uppercase tracking-wider w-[240px]">
                  SUB-MODULE NAME
                </th>
                <th className="py-3 px-4 text-xs font-bold text-on-surface-variant uppercase tracking-wider w-[140px]">
                  CREATION DATE
                </th>
                <th className="py-3 px-4 text-xs font-bold text-on-surface-variant uppercase tracking-wider w-[140px] text-center">
                  STATUS
                </th>
                <th className="py-3 px-4 text-xs font-bold text-on-surface-variant uppercase tracking-wider w-[120px]">
                  EST. TIME
                </th>
                <th className="py-3 px-4 text-xs font-bold text-on-surface-variant uppercase tracking-wider w-[160px] text-center">
                  ACTUAL TIMELINE
                </th>
                <th className="py-3 px-4 text-xs font-bold text-on-surface-variant uppercase tracking-wider min-w-[180px] text-center">
                  ACTION
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-outline-variant/20">
              {loading ? (
                <TableLoader
                  colSpan={7}
                  message="Loading sub-modules..."
                  subMessage="Fetching your assigned tasks and work timeline."
                  icon="account_tree"
                />
              ) : filteredSubmodules.length > 0 ? (
                filteredSubmodules.map((sub, index) => {
                  const pendingTasks = (sub.tasks || []).filter((t) => t.status !== "Completed");
                  const pendingCount = pendingTasks.length;
                  const hasPendingTasks = pendingCount > 0;
                  const allTasksCompleted = (sub.tasks || []).length > 0 && !hasPendingTasks;
                  const isCompleted = sub.status === "Completed" || allTasksCompleted;
                  const displayStatus = isCompleted ? "Completed" : (sub.status || "Not Started");

                  return (
                    <React.Fragment key={sub.id}>
                      <tr className="hover:bg-surface-container-lowest/50 transition-colors">
                        <td className="py-3 px-4 text-sm font-semibold text-on-surface-variant w-[60px]">
                          {index + 1}
                        </td>
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-1.5">
                            <span className="font-semibold text-on-surface text-sm">
                              {sub.name}
                            </span>
                            {sub.description && sub.description.trim() && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  toggleDescriptionExpand(sub.id || sub._id);
                                }}
                                className={`p-1 rounded transition-colors cursor-pointer inline-flex items-center justify-center ${
                                  expandedDescriptions.has(sub.id || sub._id)
                                    ? "text-primary bg-primary/10"
                                    : "text-slate-500 hover:text-primary hover:bg-primary/10"
                                }`}
                                title={expandedDescriptions.has(sub.id || sub._id) ? "Hide Description" : "View Description"}
                              >
                                <Icon
                                  name={expandedDescriptions.has(sub.id || sub._id) ? "keyboard_arrow_up" : "keyboard_arrow_down"}
                                  size={18}
                                />
                              </button>
                            )}
                          </div>
                          {(() => {
                            const link = sub.linkUrl || sub.linkId;
                            if (!link) return null;
                            const href = link.startsWith('http://') || link.startsWith('https://') ? link : `https://${link}`;
                            return (
                              <a
                                href={href}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 text-xs text-primary hover:underline font-medium mt-0.5"
                                title={link}
                                onClick={(e) => e.stopPropagation()}
                              >
                                <Icon name="link" size={13} />
                                <span className="truncate max-w-[200px]">{link}</span>
                              </a>
                            );
                          })()}
                        </td>
                        <td className="py-3 px-4 text-xs font-medium text-on-surface-variant w-[140px]">
                          {(sub.createdAt || sub.creationDate || sub.startDate) ? formatDateOnly(sub.createdAt || sub.creationDate || sub.startDate) : <span className="text-on-surface-variant/40 italic">Not set</span>}
                        </td>
                        <td className="py-3 px-4 text-center">
                          <span
                            className={`inline-block px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${getStatusColor(
                              displayStatus
                            )}`}
                          >
                            {displayStatus}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-xs font-bold text-primary w-[120px]">
                          {(() => {
                            const timeSummary = calculateSubmoduleTimeFromTasks(sub.tasks, sub.totalHours, sub.timeType);
                            if (!timeSummary.displayStr || timeSummary.displayStr === "—") {
                              return <span className="text-on-surface-variant/40 font-normal italic">—</span>;
                            }
                            return <span>{timeSummary.displayStr}</span>;
                          })()}
                        </td>
                        <td className="py-3 px-4 text-center text-sm font-bold text-primary">
                          {getSubmoduleActualTime(sub)}
                        </td>
                        <td className="py-3 px-4 text-center">
                          <div className="flex items-center justify-center gap-1.5">
                            {(taskCanAdd || taskCanEdit) && (
                              <button
                                type="button"
                                onClick={() => navigate(`/employees/my-project/${projectId}/my-work/${moduleId}/submodules/${sub.id || sub._id}/tasks`)}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg font-bold text-xs hover:brightness-110 active:scale-[0.98] transition-all cursor-pointer shadow-sm shadow-emerald-600/10 whitespace-nowrap"
                                title="Manage Checklist Tasks"
                              >
                                <Icon name="task" size={14} />
                                <span>Manage Task</span>
                              </button>
                            )}
                            {isCompleted ? (
                              <button
                                type="button"
                                onClick={() => navigate(`/employees/my-project/${projectId}/my-work/${moduleId}/submodules/${sub.id || sub._id}/work`)}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 rounded-lg font-bold text-xs cursor-pointer transition-colors shadow-sm whitespace-nowrap"
                                title="View Completed Sub-module Work"
                              >
                                <Icon name="check_circle" size={16} />
                                Completed
                              </button>
                            ) : (
                              (() => {
                                const hasOtherInProgress = submodules.some(
                                  (s) => s.status === "In Progress" && String(s.id || s._id) !== String(sub.id || sub._id)
                                );
                                const isStartDisabled = Boolean(startingSubId) || (hasOtherInProgress && sub.status !== "In Progress");

                                return (
                                  <button
                                    onClick={() => handleStartWorkClick(sub)}
                                    disabled={isStartDisabled}
                                    className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg font-bold text-xs hover:brightness-110 active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed transition-all cursor-pointer shadow-sm whitespace-nowrap ${
                                      hasOtherInProgress && sub.status !== "In Progress"
                                        ? "bg-slate-300 text-slate-500 shadow-none hover:brightness-100"
                                        : sub.status === "In Progress"
                                          ? "bg-blue-600 text-white shadow-blue-500/20"
                                          : sub.status === "Pending"
                                            ? "bg-orange-500 text-white shadow-orange-500/20"
                                            : sub.status === "On Hold"
                                              ? "bg-amber-600 text-white shadow-amber-500/20"
                                              : "bg-primary text-white shadow-primary/20"
                                    }`}
                                    title={
                                      hasOtherInProgress && sub.status !== "In Progress"
                                        ? "Another task is already in progress. Please pause or complete it before starting this task."
                                        : sub.status === "In Progress"
                                          ? "Continue Work (In Progress)"
                                          : sub.status === "Pending"
                                            ? "Continue Work (Pending)"
                                            : sub.status === "On Hold"
                                              ? "Sub-module On Hold"
                                              : "Start Sub-module Work"
                                    }
                                  >
                                    <Icon
                                      name={startingSubId === (sub.id || sub._id) ? "refresh" : "play_arrow"}
                                      className={startingSubId === (sub.id || sub._id) ? "animate-spin" : ""}
                                      size={16}
                                    />
                                    <span>
                                      {startingSubId === (sub.id || sub._id)
                                        ? "Starting..."
                                        : sub.status === "In Progress"
                                          ? "In Progress"
                                          : sub.status === "Pending"
                                            ? "Continue"
                                            : sub.status === "On Hold"
                                              ? "On Hold"
                                              : "Start"}
                                    </span>
                                  </button>
                                );
                              })()
                            )}

                            {/* View Task Button with count */}
                            <button
                              type="button"
                              onClick={() => handleOpenTasksModal(sub)}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 rounded-lg font-bold text-xs cursor-pointer transition-colors shadow-xs whitespace-nowrap"
                              title="View Assigned Tasks"
                            >
                              <span>View Task ({(sub.tasks || []).length})</span>
                            </button>

                            {submoduleCanEdit && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => handleOpenEditModal(sub)}
                                  className="p-1.5 text-on-secondary-container hover:text-primary hover:bg-surface-container rounded-lg transition-colors cursor-pointer flex items-center justify-center"
                                  title="Edit Sub-Module"
                                >
                                  <Icon name="edit" size={16} />
                                </button>
                                <button
                                  type="button"
                                  onClick={async () => {
                                    const ok = await confirm({
                                      title: "Delete Sub-module",
                                      message: `Are you sure you want to delete sub-module "${sub.name}"? This cannot be undone.`,
                                      confirmText: "Delete",
                                      cancelText: "Cancel",
                                      type: "danger"
                                    });
                                    if (!ok) return;
                                    try {
                                      const res = await deleteSubmoduleByEmployee(projectId, moduleId, sub.id || sub._id);
                                      if (res && res.success) {
                                        toast.success(`Sub-module "${sub.name}" deleted.`);
                                        const resSub = await getModuleSubmodules(projectId, moduleId);
                                        if (resSub && resSub.success) {
                                          setFilteredSubmodules(resSub.submodules || []);
                                        }
                                      } else {
                                        toast.error(res?.message || "Failed to delete sub-module");
                                      }
                                    } catch (err) {
                                      toast.error("Failed to delete sub-module");
                                    }
                                  }}
                                  className="p-1.5 text-error hover:bg-error/10 rounded-lg transition-colors cursor-pointer flex items-center justify-center"
                                  title="Delete Sub-module"
                                >
                                  <Icon name="delete" size={16} />
                                </button>
                              </>
                            )}
                          </div>
                        </td>
                      </tr>

                      {sub.description && sub.description.trim() && expandedDescriptions.has(sub.id || sub._id) && (
                        <tr className="bg-slate-50/70 border-t border-slate-100">
                          <td
                            colSpan={7}
                            className="px-4 pb-3.5 pt-2 border-t border-slate-100"
                          >
                            <div className="space-y-1">
                              <span className="text-xs font-bold text-slate-500 uppercase tracking-wider block">
                                {sub.name} - Description
                              </span>
                              {/<[a-z][\s\S]*>/i.test(sub.description) ? (
                                <div
                                  className="prose prose-sm max-w-none text-sm text-slate-700 leading-relaxed [&_img]:max-w-full [&_img]:max-h-[300px] [&_img]:object-contain [&_img]:rounded-lg [&_img]:my-2 [&_p]:my-1"
                                  dangerouslySetInnerHTML={{ __html: sub.description }}
                                />
                              ) : (
                                <p className="text-sm text-slate-700 font-medium whitespace-pre-line leading-relaxed break-words">
                                  {sub.description}
                                </p>
                              )}
                            </div>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })
              ) : (
                <tr>
                  <td
                    colSpan={7}
                    className="py-12 text-center text-sm text-on-surface-variant font-medium"
                  >
                    No submodules defined for this module.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* To-Do Checklist Popup Modal */}
      {todoModalOpen && selectedSubmodule && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
          <div
            className="absolute inset-0 bg-black/50 backdrop-blur-sm"
            onClick={() => !updatingTodo && setTodoModalOpen(false)}
          />
          <div className="bg-white rounded-xl shadow-xl w-full max-w-[600px] overflow-hidden relative z-10 animate-toast-in border border-outline-variant/30">
            {/* Modal Header */}
            <div className="px-6 py-4 border-b border-outline-variant/20 flex justify-between items-center bg-gradient-to-r from-primary/5 to-transparent">
              <h3 className="text-title-md font-bold text-on-surface flex items-center gap-2">
                <Icon name="playlist_add_check" size={22} className="text-primary" />
                Sub-module To-Do Checklist
              </h3>
              <button
                disabled={updatingTodo}
                onClick={() => setTodoModalOpen(false)}
                className="text-on-surface-variant hover:text-on-surface p-1 rounded-lg hover:bg-surface-container transition-colors cursor-pointer flex items-center justify-center disabled:opacity-50"
              >
                <Icon name="close" size={20} />
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-6 overflow-y-auto max-h-[350px] space-y-4">
              <div className="bg-primary/5 border border-primary/15 rounded-lg p-4">
                <p className="text-sm font-semibold text-primary">
                  Please review the to-do checklist before starting:
                </p>
              </div>

              <div className="border border-outline-variant/30 rounded-lg p-5 bg-surface-container-low/20">
                {todos && todos.length > 0 ? (
                  <ul className="list-disc pl-5 space-y-2.5">
                    {todos.map((t, idx) => (
                      <li key={t._id || idx} className="text-sm font-medium text-on-surface leading-relaxed">
                        {t.todoDescription}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-center text-xs text-on-surface-variant/60 italic font-semibold py-4">
                    No to-do items configured.
                  </p>
                )}
              </div>
            </div>

            {/* Modal Footer */}
            <div className="px-6 py-4 border-t border-outline-variant/20 flex justify-end gap-3 bg-surface-container-low/40">
              <button
                type="button"
                disabled={updatingTodo}
                onClick={() => setTodoModalOpen(false)}
                className="px-5 py-2 border border-outline-variant/30 rounded-lg font-bold text-label-md hover:bg-surface-container-low transition-colors cursor-pointer text-sm disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={updatingTodo}
                onClick={handleConfirmTodo}
                className="px-6 py-2 bg-primary text-white rounded-lg font-bold text-label-md hover:brightness-110 active:scale-[0.98] transition-all cursor-pointer shadow-md shadow-primary/10 flex items-center gap-1.5 text-sm disabled:opacity-50"
              >
                {updatingTodo ? (
                  <>
                    <div className="animate-spin inline-block w-4 h-4 border-2 border-white/20 border-t-white rounded-full"></div>
                    Starting...
                  </>
                ) : (
                  <>
                    <Icon name="check_circle" size={18} />
                    OK
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Add Sub-Module Modal */}
      {isAddSubmoduleModalOpen && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
          <div
            className="absolute inset-0 bg-black/50 backdrop-blur-sm"
            onClick={() => { if (!isAddingSubmodule) { setIsAddSubmoduleModalOpen(false); resetAddSubmoduleForm(); } }}
          />
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-[1000px] overflow-hidden relative z-10 animate-toast-in border border-slate-200 flex flex-col max-h-[95vh]">
            {/* Header */}
            <div className="px-6 py-4 border-b border-outline-variant/20 flex justify-between items-center bg-white flex-shrink-0">
              <div className="flex items-center gap-3 flex-wrap">
                <h3 className="text-lg font-bold text-slate-800 flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-lg bg-emerald-600 flex items-center justify-center text-white shadow-sm">
                    <Icon name="add" size={18} />
                  </div>
                  Add New Sub-Module
                </h3>
                {(() => {
                  const subsForModuleRemaining = allSubmodules.length > 0 ? allSubmodules : submodules;
                  const { displayTotal, displayRemaining } = calculateRemainingSubmoduleHours(
                    moduleTotalHours,
                    null,
                    null,
                    subsForModuleRemaining,
                    null,
                    moduleTotalMin,
                    moduleTimeType
                  );
                  if (!displayTotal || displayTotal === "0 hrs" || displayTotal === "0 mins") return null;

                  const empTotalMinutes = (submodules || []).reduce((acc, s) => {
                    const timeSummary = calculateSubmoduleTimeFromTasks(s.tasks, s.totalHours, s.timeType);
                    const mins = timeSummary.hoursVal ? Math.round(timeSummary.hoursVal * 60) : Math.round(getSubmoduleHoursVal(s) * 60);
                    return acc + mins;
                  }, 0);
                  const employeeDisplayTime = empTotalMinutes > 0 ? formatMinutesToDisplay(empTotalMinutes) : "0 hrs";

                  return (
                    <div className="flex items-center gap-2">
                      <div
                        className="px-3 py-1 bg-emerald-50 border border-emerald-200/80 rounded-lg text-xs font-semibold text-emerald-700 flex items-center gap-1.5 whitespace-nowrap shadow-xs"
                        title={`Total: ${displayTotal} | Your Time: ${employeeDisplayTime} | Remaining: ${displayRemaining}`}
                      >
                        <Icon name="schedule" size={15} className="text-emerald-600" />
                        <span>
                          Total: <strong>{displayTotal}</strong> / Your: <strong>{employeeDisplayTime}</strong> / Rem: <strong>{displayRemaining}</strong>
                        </span>
                      </div>
                      {submoduleCanEdit && (
                        <button
                          type="button"
                          onClick={() => handleOpenIncreaseModuleModal()}
                          className="px-2.5 py-1 bg-primary/10 hover:bg-primary text-primary hover:text-white rounded-lg font-bold text-xs border border-primary/30 transition-all cursor-pointer shadow-xs flex items-center gap-1 active:scale-95 whitespace-nowrap"
                          title="Increase module time"
                        >
                          <Icon name="more_time" size={14} />
                          <span>Increase Time</span>
                        </button>
                      )}
                    </div>
                  );
                })()}
              </div>
              <button
                type="button"
                onClick={() => { setIsAddSubmoduleModalOpen(false); resetAddSubmoduleForm(); }}
                disabled={isAddingSubmodule}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors cursor-pointer disabled:opacity-40"
              >
                <Icon name="close" size={20} />
              </button>
            </div>

            {/* Form */}
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!newSubmoduleName.trim()) {
                  toast.error("Please enter a sub-module name");
                  return;
                }

                // Prevent duplicate submodule name in the same module
                const isDuplicate = (allSubmodules.length > 0 ? allSubmodules : submodules).some(
                  (s) => (s.subModule || s.name || "").trim().toLowerCase() === newSubmoduleName.trim().toLowerCase()
                );
                if (isDuplicate) {
                  toast.error(`A sub-module named "${newSubmoduleName.trim()}" already exists in this module.`);
                  return;
                }

                if (!newFirstTaskTime.trim()) {
                  toast.error(`Please enter the task time (${newSubmoduleTimeType === "Minutes" ? "Minutes" : "Hours"})`);
                  return;
                }

                const timeValRes = validateTimeInput(newFirstTaskTime, newSubmoduleTimeType || "Hours");
                if (!timeValRes.isValid) {
                  toast.error(timeValRes.error);
                  return;
                }
                const taskTimeNum = parseFloat(newFirstTaskTime);

                const hoursVal = validateSubmoduleHours(
                  newFirstTaskTime,
                  moduleTotalHours,
                  null,
                  null,
                  allSubmodules.length > 0 ? allSubmodules : submodules,
                  null,
                  newSubmoduleTimeType,
                  moduleTotalMin,
                  moduleTimeType
                );
                if (!hoursVal.valid) {
                  toast.error(hoursVal.message);
                  return;
                }

                setIsAddingSubmodule(true);
                try {
                  const computedSubHours = String(taskTimeNum);

                  let finalImages = [...taskImages];
                  if (finalImages.length === 0 && newSubmoduleDesc) {
                    const regex = /(?:data-relative-url="([^"]+)"|src="([^"]+)")/g;
                    let m;
                    while ((m = regex.exec(newSubmoduleDesc)) !== null) {
                      const u = m[1] || m[2];
                      if (u && (u.includes('/uploads/') || u.startsWith('http') || u.startsWith('data:image/'))) {
                        if (!finalImages.includes(u)) {
                          finalImages.push(u);
                        }
                      }
                    }
                  }

                  const res = await addSubmoduleByEmployee(projectId, moduleId, {
                    submoduleName: newSubmoduleName.trim(),
                    description: "",
                    timeType: newSubmoduleTimeType || "Hours",
                    totalHours: computedSubHours,
                    estimatedHours: computedSubHours,
                    firstTaskName: newFirstTaskName.trim(),
                    firstTaskTime: computedSubHours,
                    firstTaskType: newFirstTaskType || "Feature",
                    firstTaskDesc: newSubmoduleDesc.trim(),
                    taskName: newFirstTaskName.trim(),
                    taskTime: computedSubHours,
                    taskType: newFirstTaskType || "Feature",
                    taskDesc: newSubmoduleDesc.trim(),
                    linkUrl: newSubmoduleLinkUrl.trim(),
                    requireCompletionLink: newSubmoduleRequireLink || "No",
                    taskImage: finalImages[0] || "",
                    taskImages: finalImages,
                    startDate: null,
                    endDate: null,
                    estimatedStartDate: null,
                    estimatedEndDate: null
                  });
                  if (res && res.success) {
                    toast.success(`Sub-module "${newSubmoduleName.trim()}" and task added successfully!`);
                    setIsAddSubmoduleModalOpen(false);
                    resetAddSubmoduleForm();
                    // Refresh list
                    const resSub = await getModuleSubmodules(projectId, moduleId);
                    if (resSub && resSub.success) {
                      setFilteredSubmodules(resSub.submodules || []);
                    }
                  } else {
                    toast.error(res?.message || "Failed to add sub-module");
                  }
                } catch (err) {
                  console.error("Add sub-module error:", err);
                  toast.error("Failed to add sub-module. Please try again.");
                } finally {
                  setIsAddingSubmodule(false);
                }
              }}
              className="flex-1 flex flex-col min-h-0 overflow-hidden"
            >
              <div className="p-6 overflow-y-auto flex-1 space-y-5">
                {/* 1. Sub-Module Header (Sub-Module Name & Assign to) */}
                <div className="p-4 bg-slate-50/80 border border-slate-200/80 rounded-xl">
                  <div className="grid grid-cols-1 md:grid-cols-[1.4fr_1fr] gap-4 items-start">
                    {/* Sub Module Name */}
                    <div className="space-y-1.5">
                      <label className="font-bold text-sm text-slate-700 block" htmlFor="newSubmoduleNameInput">
                        Sub-Module Name <span className="text-red-500">*</span>
                      </label>
                      <input
                        id="newSubmoduleNameInput"
                        type="text"
                        value={newSubmoduleName}
                        onChange={(e) => setNewSubmoduleName(e.target.value)}
                        placeholder="e.g. Login UI"
                        required
                        autoFocus
                        maxLength={100}
                        className="w-full px-3 py-2 bg-surface-container-low border border-outline-variant/30 rounded-lg text-on-surface font-medium focus:outline-none focus:ring-2 focus:ring-primary text-sm h-10"
                      />
                    </div>

                    {/* Assign to */}
                    <div className="space-y-1.5">
                      <label className="font-bold text-sm text-slate-700 block" htmlFor="empAssignedTo">
                        Assign to
                      </label>
                      <div className="w-full h-10 px-3 bg-slate-100/80 border border-slate-200 rounded-lg text-slate-700 text-sm font-semibold flex items-center gap-2">
                        <Icon name="person" size={16} className="text-primary" />
                        <span className="truncate">{employee?.name || "Assigned Developer"}</span>
                      </div>
                    </div>
                  </div>
                </div>

                {/* 2. Task Details & Description Grid */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-5 items-start">
                  {/* LEFT COLUMN: Task Name + Type, Est. Time + Reference Link */}
                  <div className="space-y-2.5">
                    {/* Row 1: Task Name * & Task Type */}
                    <div className="grid grid-cols-1 sm:grid-cols-[1.5fr_1fr] gap-2.5">
                      <div className="space-y-1">
                        <label className="font-bold text-sm text-slate-700 block" htmlFor="newFirstTaskNameInput">
                          Task Name <span className="text-red-500">*</span>
                        </label>
                        <input
                          id="newFirstTaskNameInput"
                          type="text"
                          value={newFirstTaskName}
                          onChange={(e) => setNewFirstTaskName(e.target.value)}
                          placeholder="e.g. Design UI Layout or API Integration"
                          required
                          maxLength={100}
                          className="w-full h-10 px-3 bg-surface-container-low border border-outline-variant/30 rounded-lg text-on-surface font-medium focus:outline-none focus:ring-2 focus:ring-primary text-sm"
                        />
                      </div>

                      <div className="space-y-1">
                        <label className="font-bold text-sm text-slate-700 block" htmlFor="newFirstTaskTypeInput">
                          Task Type
                        </label>
                        <select
                          id="newFirstTaskTypeInput"
                          value={newFirstTaskType}
                          onChange={(e) => setNewFirstTaskType(e.target.value)}
                          className="w-full h-10 px-3 bg-surface-container-low border border-outline-variant/30 rounded-lg text-on-surface font-medium focus:outline-none focus:ring-2 focus:ring-primary text-sm cursor-pointer"
                        >
                          <option value="Feature">Feature</option>
                          <option value="Updates">Updates</option>
                          <option value="Bug">Bug</option>
                          <option value="New Feature">New Feature</option>
                          <option value="Correction">Correction</option>
                        </select>
                      </div>
                    </div>

                    {/* Row 2: Est. Time & Reference Link (Optional) */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <div className="space-y-1">
                        <div className="flex items-center justify-between">
                          <label className="font-bold text-sm text-slate-700 block" htmlFor="newFirstTaskTimeInput">
                            est time ({newSubmoduleTimeType === "Minutes" ? "mins" : "hrs"}) <span className="text-red-500">*</span>
                          </label>
                          <div className="flex items-center gap-0.5 bg-slate-100 p-0.5 rounded text-[10px]">
                            <button
                              type="button"
                              onClick={() => setNewSubmoduleTimeType("Hours")}
                              className={`px-1.5 py-0.5 font-bold rounded cursor-pointer transition-all ${newSubmoduleTimeType !== "Minutes"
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
                              onClick={() => setNewSubmoduleTimeType("Minutes")}
                              className={`px-1.5 py-0.5 font-bold rounded cursor-pointer transition-all ${newSubmoduleTimeType === "Minutes"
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
                            id="newFirstTaskTimeInput"
                            type="text"
                            value={newFirstTaskTime}
                            onChange={(e) => {
                              const val = e.target.value.replace(/[^0-9.]/g, '');
                              setNewFirstTaskTime(val);
                              setNewSubmoduleTotalHours(val);
                            }}
                            placeholder={newSubmoduleTimeType === "Minutes" ? "e.g. 30" : "e.g. 2"}
                            className="w-full h-10 pl-3 pr-10 bg-surface-container-low border border-outline-variant/30 rounded-lg text-on-surface font-medium focus:outline-none focus:ring-2 focus:ring-primary text-sm"
                            required
                          />
                          <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[11px] font-bold text-slate-400 pointer-events-none uppercase">
                            {newSubmoduleTimeType === "Minutes" ? "min" : "hr"}
                          </span>
                        </div>
                      </div>

                      <div className="space-y-1">
                        <label className="font-bold text-sm text-slate-700 block" htmlFor="empReferenceLink">
                          Reference Link <span className="text-xs font-normal text-slate-400">(Optional)</span>
                        </label>
                        <input
                          id="empReferenceLink"
                          type="text"
                          value={newSubmoduleLinkUrl}
                          onChange={(e) => setNewSubmoduleLinkUrl(e.target.value)}
                          className="w-full px-3 py-2 bg-surface-container-low border border-outline-variant/30 rounded-lg text-on-surface font-medium focus:outline-none focus:ring-2 focus:ring-primary text-sm h-10"
                          placeholder="Paste reference link URL"
                        />
                      </div>
                    </div>

                    {/* Row 3: Require Completion Link? * */}
                    <div className="space-y-1">
                      <label className="font-bold text-sm text-slate-700 block">
                        Require Completion Link? <span className="text-red-500">*</span>
                      </label>
                      <div className="flex items-center gap-4 h-9 px-1">
                        <label className="flex items-center gap-2 text-xs font-bold text-slate-700 cursor-pointer">
                          <input
                            type="radio"
                            name="empRequireCompletionLink"
                            value="Yes"
                            checked={newSubmoduleRequireLink === "Yes"}
                            onChange={(e) => setNewSubmoduleRequireLink(e.target.value)}
                            className="accent-primary w-4 h-4 cursor-pointer"
                          />
                          <span>Yes</span>
                        </label>
                        <label className="flex items-center gap-2 text-xs font-bold text-slate-700 cursor-pointer ml-4">
                          <input
                            type="radio"
                            name="empRequireCompletionLink"
                            value="No"
                            checked={newSubmoduleRequireLink === "No"}
                            onChange={(e) => setNewSubmoduleRequireLink(e.target.value)}
                            className="accent-primary w-4 h-4 cursor-pointer"
                          />
                          <span>No</span>
                        </label>
                      </div>
                    </div>
                  </div>

                  {/* RIGHT COLUMN: Description taking full height */}
                  <div className="flex flex-col h-full space-y-1.5" onPaste={handlePasteImage}>
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <label
                          className="font-bold text-sm text-slate-700"
                          htmlFor="newSubmoduleDescInput"
                        >
                          {descMode === "text" ? (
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
                            setNewSubmoduleDesc((prev) => stripHtmlToText(prev));
                            setDescMode("text");
                          }}
                          className={`px-2 py-1 rounded-md text-xs font-bold transition-all flex items-center gap-1 cursor-pointer ${descMode === "text"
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
                            setNewSubmoduleDesc((prev) => textToHtml(prev, taskImages));
                            setDescMode("image");
                          }}
                          className={`px-2 py-1 rounded-md text-xs font-bold transition-all flex items-center gap-1 cursor-pointer ${descMode === "image"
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

                    {descMode === "text" ? (
                      <textarea
                        id="newSubmoduleDescInput"
                        value={newSubmoduleDesc}
                        onChange={(e) => setNewSubmoduleDesc(e.target.value)}
                        placeholder="Describe what this task does, its functionality, requirements, and expected behavior... (Ctrl+V to paste images)"
                        className="w-full flex-1 min-h-[220px] p-3.5 bg-surface-container-low border border-outline-variant/30 rounded-xl text-on-surface font-medium focus:outline-none focus:ring-2 focus:ring-primary text-sm leading-6 resize-none overflow-y-auto transition-all"
                      />
                    ) : (
                      <div className="flex-1 min-h-[220px] flex flex-col">
                        <RechtextEditor
                          value={newSubmoduleDesc}
                          onChange={setNewSubmoduleDesc}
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

              {/* Buttons */}
              <div className="px-6 py-4 border-t border-outline-variant/20 flex justify-end gap-3 bg-white flex-shrink-0">
                <button
                  type="button"
                  onClick={() => { setIsAddSubmoduleModalOpen(false); resetAddSubmoduleForm(); }}
                  disabled={isAddingSubmodule}
                  className="px-5 py-2 border border-outline-variant/30 rounded-lg font-bold text-label-md hover:bg-surface-container-low transition-colors cursor-pointer text-sm disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isAddingSubmodule || !newSubmoduleName.trim()}
                  className="px-6 py-2 bg-primary text-white rounded-lg font-bold text-label-md hover:brightness-110 active:scale-[0.98] transition-all cursor-pointer shadow-md shadow-primary/10 flex items-center gap-1.5 text-sm disabled:opacity-60 disabled:cursor-not-allowed"
                >
                  {isAddingSubmodule ? (
                    <>
                      <Icon name="sync" size={16} className="animate-spin" />
                      Adding...
                    </>
                  ) : (
                    <>
                      <Icon name="add" size={16} />
                      Add Sub-Module
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {/* ── Import Format Info Modal ─────────────────────────────────── */}
      {isImportInfoOpen && (
        <div className="fixed inset-0 z-[110] flex items-center justify-center p-4">
          <div
            className="absolute inset-0 bg-black/50 backdrop-blur-sm"
            onClick={() => setIsImportInfoOpen(false)}
          />
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-[680px] overflow-hidden relative z-10 border border-outline-variant/30 animate-toast-in flex flex-col max-h-[90vh]">

            {/* Header */}
            <div className="px-6 py-4 border-b border-outline-variant/20 flex justify-between items-center bg-gradient-to-r from-emerald-50 to-transparent flex-shrink-0">
              <h3 className="text-title-md font-bold text-on-surface flex items-center gap-2">
                <Icon name="description" size={22} className="text-emerald-600" />
                Excel Import Format Guide
              </h3>
              <button
                onClick={() => setIsImportInfoOpen(false)}
                className="text-on-surface-variant hover:text-on-surface p-1 rounded-lg hover:bg-surface-container transition-colors cursor-pointer flex items-center justify-center"
              >
                <Icon name="close" size={20} />
              </button>
            </div>

            {/* Body */}
            <div className="p-6 overflow-y-auto space-y-5 flex-1">

              {/* Intro */}
              <div className="bg-emerald-50 border border-emerald-200 rounded-lg p-4 flex gap-3">
                <Icon name="tips_and_updates" size={22} className="text-emerald-600  flex-shrink-0 mt-0.5" />
                <p className="text-sm text-emerald-800 font-medium leading-relaxed">
                  Your Excel file must have a <strong>header row</strong> with the column names listed below.
                  The import will skip rows where both Start Time and End Time are empty.
                  Re-importing a previously exported file is safe — duplicates are automatically skipped.
                </p>
              </div>

              {/* Column reference table */}
              <div>
                <h4 className="text-sm font-bold text-on-surface mb-2 flex items-center gap-1.5">
                  <Icon name="table_chart" size={16} className="text-primary" />
                  Required &amp; Optional Columns
                </h4>
                <div className="overflow-x-auto rounded-lg border border-outline-variant/30">
                  <table className="w-full text-left text-sm border-collapse">
                    <thead>
                      <tr className="bg-surface-container/50 border-b border-outline-variant/20">
                        <th className="py-2 px-3 font-bold text-on-surface-variant text-xs uppercase tracking-wider">Column Header</th>
                        <th className="py-2 px-3 font-bold text-on-surface-variant text-xs uppercase tracking-wider">Required?</th>
                        <th className="py-2 px-3 font-bold text-on-surface-variant text-xs uppercase tracking-wider">Format / Notes</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-outline-variant/20">
                      {[
                        { col: 'S.No', req: false, note: 'Serial number — ignored during import' },
                        { col: 'Sub-Module', req: true, note: 'Name of the sub-module (case-insensitive match)' },
                        { col: 'Status', req: false, note: 'Last row\'s Status value is applied to the submodule. Accepted: Not Started, In Progress, Completed, On Hold' },
                        { col: 'Estimated Time', req: false, note: 'Read-only in export — not used during import' },
                        { col: 'Date', req: false, note: 'DD/MM/YYYY — e.g. 17/06/2026' },
                        { col: 'Description', req: false, note: 'Task description / timesheet detail' },
                        { col: 'Start Time', req: true, note: 'See accepted formats below' },
                        { col: 'End Time', req: true, note: 'See accepted formats below' },
                        { col: 'Log Status', req: false, note: 'Pending  or  Completed (defaults to Pending)' },
                      ].map(({ col, req, note }) => (
                        <tr key={col} className="hover:bg-surface-container-lowest/40">
                          <td className="py-2 px-3 font-mono font-bold text-primary text-xs">{col}</td>
                          <td className="py-2 px-3">
                            {req
                              ? <span className="px-1.5 py-0.5 bg-rose-50 border border-rose-200 text-rose-700 rounded text-[10px] font-bold">Required</span>
                              : <span className="px-1.5 py-0.5 bg-surface-container border border-outline-variant/30 text-on-surface-variant rounded text-[10px] font-semibold">Optional</span>
                            }
                          </td>
                          <td className="py-2 px-3 text-on-surface-variant text-xs leading-relaxed">{note}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Time format section */}
              <div>
                <h4 className="text-sm font-bold text-on-surface mb-2 flex items-center gap-1.5">
                  <Icon name="schedule" size={16} className="text-primary" />
                  Accepted Start Time &amp; End Time Formats
                </h4>
                <div className="space-y-2">
                  {[
                    { fmt: 'DD/MM/YYYY HH:MM AM/PM', eg: '17/06/2026 01:10 PM', note: 'Full date + 12-hour time (exported format)' },
                    { fmt: 'DD/MM/YYYY HH:MM', eg: '17/06/2026 13:10', note: 'Full date + 24-hour time' },
                    { fmt: 'HH:MM AM/PM', eg: '01:10 PM', note: 'Time only — use Date column for the date' },
                    { fmt: 'HH:MM', eg: '13:10', note: '24-hour time only — use Date column for the date' },
                  ].map(({ fmt, eg, note }) => (
                    <div key={fmt} className="flex items-start gap-3 bg-surface-container-low/40 border border-outline-variant/20 rounded-lg px-4 py-2.5">
                      <span className="font-mono text-xs font-bold text-indigo-700 bg-indigo-50 border border-indigo-200 rounded px-2 py-0.5 flex-shrink-0 mt-0.5">{fmt}</span>
                      <div>
                        <p className="text-xs text-on-surface-variant">{note}</p>
                        <p className="text-xs font-semibold text-on-surface mt-0.5">e.g. <span className="text-emerald-700">{eg}</span></p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Sample row */}
              <div>
                <h4 className="text-sm font-bold text-on-surface mb-2 flex items-center gap-1.5">
                  <Icon name="view_list" size={16} className="text-primary" />
                  Sample Row
                </h4>
                <div className="overflow-x-auto rounded-lg border border-outline-variant/30">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead>
                      <tr className="bg-emerald-50 border-b border-emerald-200">
                        {['S.No', 'Sub-Module', 'Status', 'Est. Time', 'Date', 'Description', 'Start Time', 'End Time', 'Log Status'].map(h => (
                          <th key={h} className="py-1.5 px-2 font-bold text-emerald-800 whitespace-nowrap">{h}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      <tr className="bg-white">
                        {['1', 'Login API', 'In Progress', '', '17/06/2026', 'Fix login bug', '17/06/2026 09:30 AM', '17/06/2026 01:10 PM', 'Completed'].map((v, i) => (
                          <td key={i} className="py-1.5 px-2 text-on-surface whitespace-nowrap font-medium">{v}</td>
                        ))}
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Tips */}
              <div className="bg-amber-50 border border-amber-200 rounded-lg p-3 flex gap-2">
                <Icon name="warning" size={18} className="text-amber-600  flex-shrink-0 mt-0.5" />
                <ul className="text-xs text-amber-800 font-medium space-y-1 list-disc pl-2">
                  <li>Rows without a valid <strong>Start Time</strong> and <strong>End Time</strong> are skipped (they cannot be saved as timesheet logs).</li>
                  <li>If a sub-module with the same name already exists it will be matched; otherwise a new one is created.</li>
                  <li>Duplicate logs (same sub-module + same start + end time) are automatically skipped on re-import.</li>
                </ul>
              </div>

            </div>

            {/* Footer */}
            <div className="px-6 py-3 border-t border-outline-variant/20 flex justify-end bg-surface-container-low/30 flex-shrink-0">
              <button
                onClick={() => setIsImportInfoOpen(false)}
                className="px-6 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg font-bold text-sm active:scale-[0.98] transition-all cursor-pointer shadow-sm"
              >
                Got it
              </button>
            </div>

          </div>
        </div>
      )}

      {/* ── Edit Sub-Module Modal ───────────────────────────────────── */}
      {isEditSubmoduleModalOpen && editingSubmodule && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
          <div
            className="absolute inset-0 bg-black/50 backdrop-blur-sm"
            onClick={() => {
              if (!isUpdatingSubmodule) setIsEditSubmoduleModalOpen(false);
            }}
          />
          <div className="bg-white rounded-xl shadow-xl w-full max-w-[480px] overflow-hidden relative z-10 animate-toast-in border border-outline-variant/30 flex flex-col max-h-[90vh]">
            {/* Header */}
            <div className="px-6 py-4 border-b border-outline-variant/20 flex justify-between items-center bg-gradient-to-r from-primary/5 to-transparent flex-shrink-0">
              <h3 className="text-title-md font-bold text-on-surface flex items-center gap-2">
                <Icon name="edit_note" size={22} className="text-primary" />
                Edit Sub-Module
              </h3>
              <button
                type="button"
                onClick={() => setIsEditSubmoduleModalOpen(false)}
                disabled={isUpdatingSubmodule}
                className="text-on-surface-variant hover:text-on-surface p-1 rounded-lg hover:bg-surface-container transition-colors cursor-pointer flex items-center justify-center disabled:opacity-40"
              >
                <Icon name="close" size={20} />
              </button>
            </div>

            {/* Form */}
            <form onSubmit={handleSaveEditSubmodule} className="flex flex-col flex-1 min-h-0">
              <div className="p-6 space-y-4 overflow-y-auto custom-scrollbar flex-1">
                {/* Submodule Name Input */}
                <div className="space-y-1">
                  <label className="font-semibold text-sm text-[#4b5563]" htmlFor="editSubNameInput">
                    Sub-Module Name <span className="text-error">*</span>
                  </label>
                  <input
                    id="editSubNameInput"
                    type="text"
                    value={editSubName}
                    onChange={(e) => setEditSubName(e.target.value)}
                    placeholder="e.g. Login Screen API"
                    required
                    maxLength={100}
                    className="w-full px-3 py-2.5 bg-surface-container-low border border-outline-variant/30 rounded-lg text-on-surface font-medium focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent transition-all text-sm h-11"
                  />
                </div>


                {/* Est Type */}
                {/* <div className="space-y-1.5">
                  <label className="font-semibold text-sm text-[#4b5563]" htmlFor="editSubTimeTypeInput">
                    Est. Type <span className="text-error">*</span>
                  </label>
                  <select
                    id="editSubTimeTypeInput"
                    value={editSubTimeType === "Minutes" || editSubTimeType === "Minutes based" ? "Minutes" : "Hours"}
                    onChange={(e) => setEditSubTimeType(e.target.value)}
                    className="w-full px-3 py-2 bg-surface-container-low border border-outline-variant/30 rounded-lg text-on-surface font-medium focus:outline-none focus:ring-2 focus:ring-primary text-sm cursor-pointer"
                  >
                    <option value="Hours">Hours</option>
                    <option value="Minutes">Minutes</option>
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="font-semibold text-sm text-[#4b5563]" htmlFor="editSubTotalHoursInput">
                    {editSubTimeType === "Minutes" ? "Est. Total Minutes" : "Est. Total Hours"} <span className="text-error">*</span>
                  </label>
                  <input
                    id="editSubTotalHoursInput"
                    type="text"
                    value={editSubTotalHours}
                    onChange={(e) => setEditSubTotalHours(e.target.value.replace(/[^0-9.]/g, ''))}
                    className="w-full px-3 py-2 bg-surface-container-low border border-outline-variant/30 rounded-lg text-on-surface font-medium focus:outline-none focus:ring-2 focus:ring-primary text-sm"
                    placeholder={editSubTimeType === "Minutes" ? "e.g. 30" : "e.g. 24"}
                    required
                  />
                </div> */}

                {/* Reference Link Input */}
                <div className="space-y-1">
                  <label className="font-semibold text-sm text-[#4b5563]" htmlFor="editSubLinkUrlInput">
                    Reference Link <span className="text-xs font-normal text-slate-400">(Optional)</span>
                  </label>
                  <input
                    id="editSubLinkUrlInput"
                    type="text"
                    value={editSubLinkUrl}
                    onChange={(e) => setEditSubLinkUrl(e.target.value)}
                    placeholder="e.g. https://..."
                    className="w-full px-3 py-2 bg-surface-container-low border border-outline-variant/30 rounded-lg text-on-surface font-medium focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent transition-all text-sm h-11"
                  />
                </div>
              </div>

              {/* Buttons */}
              <div className="px-6 py-4 border-t border-outline-variant/20 flex justify-end gap-3 bg-surface-container-low/40 flex-shrink-0">
                <button
                  type="button"
                  onClick={() => setIsEditSubmoduleModalOpen(false)}
                  disabled={isUpdatingSubmodule}
                  className="px-5 py-2 border border-outline-variant/30 rounded-lg font-bold text-label-md hover:bg-surface-container-low transition-colors cursor-pointer text-sm disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isUpdatingSubmodule || !editSubName.trim()}
                  className="px-6 py-2 bg-primary text-white rounded-lg font-bold text-label-md hover:brightness-110 active:scale-[0.98] transition-all cursor-pointer shadow-md shadow-primary/10 flex items-center gap-1.5 text-sm disabled:opacity-60 disabled:cursor-not-allowed"
                >
                  {isUpdatingSubmodule ? (
                    <>
                      <Icon name="sync" size={16} className="animate-spin" />
                      Saving...
                    </>
                  ) : (
                    <>
                      <Icon name="save" size={16} />
                      Save Changes
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* View Time Logs Modal */}
      {isLogsModalOpen && selectedLogsSubmodule && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
          <div
            className="absolute inset-0 bg-black/50 backdrop-blur-sm"
            onClick={() => {
              setIsLogsModalOpen(false);
              setSelectedLogsSubmodule(null);
            }}
          />
          <div className="bg-white rounded-xl shadow-xl w-full max-w-[700px] overflow-hidden relative z-10 animate-toast-in border border-outline-variant/30 flex flex-col max-h-[85vh]">
            <div className="px-6 py-4 border-b border-outline-variant/20 flex justify-between items-center bg-gradient-to-r from-primary/5 to-transparent flex-shrink-0">
              <div>
                <h3 className="text-title-md font-bold text-on-surface flex items-center gap-2">
                  <Icon name="history" size={20} className="text-primary" />
                  Time Logs — {selectedLogsSubmodule.name}
                </h3>
                <p className="text-xs text-on-surface-variant mt-0.5">
                  Actual Logged Time: <span className="font-bold text-primary">{getSubmoduleActualTime(selectedLogsSubmodule)}</span>
                </p>
              </div>
              <button
                onClick={() => {
                  setIsLogsModalOpen(false);
                  setSelectedLogsSubmodule(null);
                }}
                className="text-on-surface-variant hover:text-on-surface p-1 rounded-lg hover:bg-surface-container transition-colors cursor-pointer"
              >
                <Icon name="close" size={20} />
              </button>
            </div>

            <div className="p-6 overflow-y-auto flex-1">
              <div className="border border-outline-variant/30 rounded-lg overflow-hidden">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-surface-container/40 border-b border-outline-variant/20">
                      {/* <th className="py-2.5 px-3 text-xs font-bold text-on-surface-variant uppercase tracking-wider w-[60px]">S.No.</th> */}
                      <th className="py-2.5 px-3 text-xs font-bold text-on-surface-variant uppercase tracking-wider">Description of Activity</th>
                      <th className="py-2.5 px-3 text-xs font-bold text-on-surface-variant uppercase tracking-wider w-[120px] text-center">Status</th>
                      <th className="py-2.5 px-3 text-xs font-bold text-on-surface-variant uppercase tracking-wider w-[140px] text-center">Start Time</th>
                      <th className="py-2.5 px-3 text-xs font-bold text-on-surface-variant uppercase tracking-wider w-[140px] text-center">End Time</th>
                      <th className="py-2.5 px-3 text-xs font-bold text-on-surface-variant uppercase tracking-wider w-[100px] text-center">Duration</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-outline-variant/20">
                    {(() => {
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
                      const rawLogs = selectedLogsSubmodule.logs || selectedLogsSubmodule.timeLogs || [];
                      const sortedSubLogs = [...rawLogs].sort((a, b) => {
                        const timeA = getLogSortTime(a);
                        const timeB = getLogSortTime(b);
                        if (timeA !== timeB) return timeA - timeB;
                        return 0;
                      });

                      if (sortedSubLogs.length === 0) {
                        return (
                          <tr>
                            <td colSpan={6} className="py-6 text-center text-xs text-on-surface-variant/60 italic">
                              No time logs recorded for this sub-module.
                            </td>
                          </tr>
                        );
                      }

                      return sortedSubLogs.map((log, idx) => {
                        const startFormatted = log.startTime ? `${formatDateShort(log.startTime)} ${formatTime12h(log.startTime)}` : "—";
                        const endFormatted = log.endTime ? `${formatDateShort(log.endTime)} ${formatTime12h(log.endTime)}` : (log.startTime ? "Active" : "—");
                        const logStatus = log.status || (log.endTime ? "Completed" : log.startTime ? "In Progress" : "Pending");

                        let durationStr = "—";
                        if (log.startTime && log.endTime) {
                          const s = new Date(log.startTime);
                          const e = new Date(log.endTime);
                          const diffMs = e - s;
                          if (diffMs > 0) {
                            s.setSeconds(0, 0);
                            e.setSeconds(0, 0);
                            const diffMins = Math.max(1, Math.round((e - s) / 60000));
                            const hours = Math.floor(diffMins / 60);
                            const mins = diffMins % 60;
                            durationStr = hours > 0 ? `${hours}h ${mins}m` : `${mins} mins`;
                          }
                        }

                        return (
                          <tr key={log.id || idx} className="hover:bg-surface-container-lowest/50 transition-colors">
                            {/* <td className="py-2.5 px-3 text-xs font-semibold text-on-surface-variant w-[60px]">{idx + 1}</td> */}
                            <td className="py-2.5 px-3 text-xs text-on-surface font-medium max-w-md">
                              {(() => {
                                const raw = log.description || log.taskDetails || "";
                                let clean = raw;
                                if (typeof raw === "string" && /<[a-z][\s\S]*>/i.test(raw)) {
                                  clean = raw.replace(/<img[^>]*>/gi, '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
                                }
                                const logKey = log.id || log._id || idx;
                                const isExp = Boolean(expandedSubmoduleLogs[logKey]);
                                const isLong = typeof clean === "string" && (clean.length > 130 || clean.includes('\n'));
                                const modalTitle = selectedLogsSubmodule?.name || "Sub-Module Log Details";

                                return (
                                  <div className="space-y-1">
                                    <div
                                      className={`leading-relaxed whitespace-pre-wrap ${!isExp ? "line-clamp-4" : ""}`}
                                      style={
                                        !isExp
                                          ? {
                                              display: "-webkit-box",
                                              WebkitLineClamp: 4,
                                              WebkitBoxOrient: "vertical",
                                              overflow: "hidden",
                                            }
                                          : {}
                                      }
                                    >
                                      {clean || <span className="text-slate-400 italic font-normal">—</span>}
                                    </div>
                                    {isLong && (
                                      <div className="flex items-center gap-2 pt-0.5 flex-wrap">
                                        <button
                                          type="button"
                                          onClick={() => handleOpenImageViewModal([], modalTitle, clean)}
                                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-bold text-blue-700 bg-blue-50 hover:bg-blue-100 border border-blue-200 transition-all cursor-pointer"
                                          title="View full description in popup"
                                        >
                                          <span className="font-bold text-blue-500">...</span>
                                          <Icon name="visibility" size={13} />
                                          <span>View</span>
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => toggleExpandSubmoduleLog(logKey)}
                                          className="text-[11px] font-semibold text-slate-500 hover:text-slate-800 hover:underline cursor-pointer"
                                        >
                                          {isExp ? "Show Less" : "Show More"}
                                        </button>
                                      </div>
                                    )}
                                  </div>
                                );
                              })()}
                            </td>
                            <td className="py-2.5 px-3 text-xs text-center whitespace-nowrap">
                              <span className={`inline-block px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${getStatusColor(logStatus)}`}>
                                {logStatus}
                              </span>
                            </td>
                            <td className="py-2.5 px-3 text-xs text-on-surface-variant text-center whitespace-nowrap">{startFormatted}</td>
                            <td className="py-2.5 px-3 text-xs text-on-surface-variant text-center whitespace-nowrap">{endFormatted}</td>
                            <td className="py-2.5 px-3 text-xs font-bold text-primary text-center whitespace-nowrap">{durationStr}</td>
                          </tr>
                        );
                      });
                    })()}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="px-6 py-3 bg-surface-container/20 border-t border-outline-variant/20 flex justify-end flex-shrink-0">
              <button
                onClick={() => {
                  setIsLogsModalOpen(false);
                  setSelectedLogsSubmodule(null);
                }}
                className="px-4 py-1.5 border border-outline-variant/30 rounded-lg font-bold text-xs hover:bg-surface-container-low transition-colors cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* View Tasks Details Popup Modal */}
      {isTasksModalOpen && selectedTasksSubmodule && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
          <div
            className="absolute inset-0 bg-black/50 backdrop-blur-sm"
            onClick={() => {
              setIsTasksModalOpen(false);
              setSelectedTasksSubmodule(null);
              setIsAddTaskInlineOpen(false);
            }}
          />
          <div className="bg-white rounded-xl shadow-xl w-full max-w-205 overflow-hidden relative z-10 animate-toast-in border border-outline-variant/30 flex flex-col max-h-[85vh]">
            <div className="px-6 py-4 border-b border-outline-variant/20 flex justify-between items-center bg-gradient-to-r from-primary/5 to-transparent flex-shrink-0">
              <div>
                <h3 className="text-title-md font-bold text-on-surface flex items-center gap-2">
                  <Icon name="task" size={20} className="text-primary" />
                  Assigned Tasks — {selectedTasksSubmodule.name}
                </h3>
                <p className="text-xs text-on-surface-variant mt-0.5">
                  Total Tasks: <span className="font-bold text-primary">{(selectedTasksSubmodule.tasks || []).length}</span>
                  {" | "}
                  Completed: <span className="font-bold text-emerald-600">{(selectedTasksSubmodule.tasks || []).filter(t => t.status === "Completed").length}</span>
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => {
                    setIsTasksModalOpen(false);
                    setSelectedTasksSubmodule(null);
                    setIsAddTaskInlineOpen(false);
                  }}
                  className="text-on-surface-variant hover:text-on-surface p-1 rounded-lg hover:bg-surface-container transition-colors cursor-pointer"
                >
                  <Icon name="close" size={20} />
                </button>
              </div>
            </div>

            {/* Inline Add Task Form */}
            {isAddTaskInlineOpen && (
              <form
                onSubmit={handleAddInlineTask}
                className="p-4 bg-primary/3 border-b border-outline-variant/20 space-y-3 flex-shrink-0 animate-fadeIn"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-primary flex items-center gap-1.5">
                    <Icon name="add_task" size={16} />
                    New Task Details
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                  <div className="sm:col-span-5 space-y-1">
                    <label className="text-xs font-bold text-on-surface-variant" htmlFor="inlineTaskNameInput">
                      Task Name <span className="text-error">*</span>
                    </label>
                    <input
                      id="inlineTaskNameInput"
                      type="text"
                      value={inlineTaskName}
                      onChange={(e) => setInlineTaskName(e.target.value)}
                      placeholder="e.g. Design header component"
                      required
                      autoFocus
                      className="w-full px-3 py-1.5 bg-white border border-outline-variant/30 rounded-lg text-on-surface font-medium focus:outline-none focus:ring-2 focus:ring-primary text-xs h-9"
                    />
                  </div>
                  <div className="sm:col-span-3 space-y-1">
                    <label className="text-xs font-bold text-on-surface-variant" htmlFor="inlineTaskTypeInput">
                      Type
                    </label>
                    <select
                      id="inlineTaskTypeInput"
                      value={inlineTaskType}
                      onChange={(e) => setInlineTaskType(e.target.value)}
                      className="w-full px-2 py-1.5 bg-white border border-outline-variant/30 rounded-lg text-on-surface font-medium focus:outline-none focus:ring-2 focus:ring-primary text-xs cursor-pointer h-9"
                    >
                      <option value="Feature">Feature</option>
                      <option value="Updates">Updates</option>
                      <option value="Bug">Bug</option>
                      <option value="New Feature">New Feature</option>
                      <option value="Correction">Correction</option>
                    </select>
                  </div>
                  <div className="sm:col-span-4 space-y-1">
                    <label className="text-xs font-bold text-on-surface-variant" htmlFor="inlineTaskTimeInput">
                      Task Time ({selectedTasksSubmodule.timeType || "Hours"}) <span className="text-error">*</span>
                    </label>
                    <input
                      id="inlineTaskTimeInput"
                      type="text"
                      value={inlineTaskTime}
                      onChange={(e) => setInlineTaskTime(e.target.value.replace(/[^0-9.]/g, ''))}
                      placeholder={selectedTasksSubmodule.timeType === "Minutes" ? "e.g. 30" : "e.g. 4"}
                      required
                      className="w-full px-3 py-1.5 bg-white border border-outline-variant/30 rounded-lg text-on-surface font-medium focus:outline-none focus:ring-2 focus:ring-primary text-xs h-9"
                    />
                  </div>
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-bold text-on-surface-variant" htmlFor="inlineTaskDescInput">
                    Description <span className="text-on-surface-variant/60 font-normal text-[11px]">(Optional)</span>
                  </label>
                  <input
                    id="inlineTaskDescInput"
                    type="text"
                    value={inlineTaskDesc}
                    onChange={(e) => setInlineTaskDesc(e.target.value)}
                    placeholder="Brief details about what needs to be done..."
                    className="w-full px-3 py-1.5 bg-white border border-outline-variant/30 rounded-lg text-on-surface font-medium focus:outline-none focus:ring-2 focus:ring-primary text-xs h-9"
                  />
                </div>
                <div className="flex justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setIsAddTaskInlineOpen(false);
                      setInlineTaskName("");
                      setInlineTaskTime("");
                    }}
                    className="px-3 py-1 border border-outline-variant/30 rounded-lg text-xs font-bold hover:bg-surface-container cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isAddingInlineTask || !inlineTaskName.trim()}
                    className="px-4 py-1 bg-primary text-white rounded-lg text-xs font-bold hover:brightness-110 flex items-center gap-1 cursor-pointer disabled:opacity-50 shadow-sm"
                  >
                    {isAddingInlineTask ? (
                      <>
                        <Icon name="sync" size={14} className="animate-spin" />
                        Adding...
                      </>
                    ) : (
                      <>
                        <Icon name="check" size={14} />
                        Add Task
                      </>
                    )}
                  </button>
                </div>
              </form>
            )}

            <div className="p-6 overflow-y-auto flex-1">
              <div className="border border-outline-variant/30 rounded-lg overflow-hidden">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-surface-container/40 border-b border-outline-variant/20">
                      <th className="py-2.5 px-3 text-xs font-bold text-on-surface-variant uppercase tracking-wider w-[50px]">S.No.</th>
                      <th className="py-2.5 px-3 text-xs font-bold text-on-surface-variant uppercase tracking-wider">Task Details</th>
                      <th className="py-2.5 px-3 text-xs font-bold text-on-surface-variant uppercase tracking-wider w-[100px] text-center">Type</th>
                      <th className="py-2.5 px-3 text-xs font-bold text-on-surface-variant uppercase tracking-wider w-[110px] text-center">Task Time</th>
                      <th className="py-2.5 px-3 text-xs font-bold text-on-surface-variant uppercase tracking-wider w-[140px] text-center">Added Time</th>
                      <th className="py-2.5 px-3 text-xs font-bold text-on-surface-variant uppercase tracking-wider w-[110px] text-center">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-outline-variant/20">
                    {(() => {
                      const sortedSubTasks = [...(selectedTasksSubmodule.tasks || [])].sort(
                        (a, b) => getCreationTime(b) - getCreationTime(a)
                      );
                      return sortedSubTasks.length > 0 ? (
                        sortedSubTasks.map((t, idx) => {
                          const displaySt = t.status || "Not Started";
                          let badgeColor = "bg-slate-100 border-slate-200 text-slate-700";
                          if (displaySt === "Completed") badgeColor = "bg-emerald-50 border-emerald-200 text-emerald-700";
                          else if (displaySt === "In Progress") badgeColor = "bg-blue-50 border-blue-200 text-blue-700";
                          else if (displaySt === "Pending") badgeColor = "bg-orange-50 border-orange-200 text-orange-700";

                          let typeColor = "bg-slate-100 text-slate-700 border-slate-200";
                          if (t.type === "Feature") typeColor = "bg-emerald-50 text-emerald-700 border-emerald-200";
                          else if (t.type === "Bug") typeColor = "bg-rose-50 text-rose-700 border-rose-200";
                          else if (t.type === "New Feature") typeColor = "bg-purple-50 text-purple-700 border-purple-200";
                          else if (t.type === "Correction") typeColor = "bg-amber-50 text-amber-700 border-amber-200";

                          return (
                            <tr key={t.id || t._id || idx} className="hover:bg-surface-container-lowest/50 transition-colors">
                              <td className="py-3 px-3 text-xs font-semibold text-on-surface-variant w-[50px]">{idx + 1}</td>
                              <td className="py-3 px-3">
                                <div className="flex items-center gap-2 flex-wrap">
                                  <span className="font-bold text-on-surface text-xs">{t.name || t.taskName}</span>
                                  {t.latestReviewLabel && (
                                    <button
                                      type="button"
                                      onClick={() => setReviewPopupTask(t)}
                                      className={`px-2 py-0.5 rounded-md text-[10px] font-bold border cursor-pointer hover:brightness-95 ${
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
                                  {(t.requireCompletionLink === "Yes" || t.requireCompletionLink === "yes") && (
                                    <span className="px-2 py-0.5 bg-purple-50 text-purple-700 rounded-md text-[10px] font-bold border border-purple-200">
                                      Link Required
                                    </span>
                                  )}
                                </div>
                                {(t.description || t.taskDescription) && (
                                  (() => {
                                    const rawDesc = t.description || t.taskDescription;
                                    if (/<[a-z][\s\S]*>/i.test(rawDesc)) {
                                      const textOnlyHtml = rawDesc
                                        .replace(/<img[^>]*>/gi, '')
                                        .replace(/<p>\s*(<br\s*\/?>)?\s*<\/p>/gi, '')
                                        .trim();
                                      const plainText = textOnlyHtml.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();

                                      if (plainText) {
                                        return (
                                          <div
                                            className="prose prose-sm max-w-none text-xs text-on-surface-variant/80 mt-1 [&_p]:my-0.5"
                                            dangerouslySetInnerHTML={{ __html: textOnlyHtml }}
                                          />
                                        );
                                      }
                                      return (
                                        <span className="inline-flex items-center gap-1 text-[11px] text-blue-600 bg-blue-50 px-2 py-0.5 rounded-md font-medium border border-blue-200 mt-1">
                                          <Icon name="image" size={13} /> Image Attached
                                        </span>
                                      );
                                    }
                                    return (
                                      <p className="text-[11px] text-on-surface-variant/80 mt-1 whitespace-pre-wrap">
                                        {rawDesc}
                                      </p>
                                    );
                                  })()
                                )}
                                {t.linkUrl && (
                                  <a
                                    href={t.linkUrl.startsWith("http") ? t.linkUrl : `https://${t.linkUrl}`}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-1 text-[11px] text-primary hover:underline font-medium mt-1"
                                  >
                                    <Icon name="link" size={12} />
                                    <span className="truncate max-w-[250px]">{t.linkUrl}</span>
                                  </a>
                                )}

                                {/* View Image & Details Button (Available in All States: Completed, In Progress, Pending) */}
                                <div className="mt-2 flex items-center gap-2 flex-wrap">
                                  {(t.latestReviewLabel || (Array.isArray(t.reviewHistory) && t.reviewHistory.length > 0)) && (
                                    <button
                                      type="button"
                                      onClick={() => setReviewPopupTask(t)}
                                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold border transition-all cursor-pointer shadow-2xs ${
                                        t.adminReviewStatus === "Fixed"
                                          ? "bg-emerald-50 text-emerald-700 hover:bg-emerald-100 border-emerald-200"
                                          : t.adminReviewStatus === "Correction"
                                            ? "bg-amber-50 text-amber-700 hover:bg-amber-100 border-amber-200"
                                            : "bg-indigo-50 text-indigo-700 hover:bg-indigo-100 border-indigo-200"
                                      }`}
                                      title="View Admin Correction / Update details"
                                    >
                                      <Icon name="visibility" size={14} />
                                      <span>View {t.latestReviewLabel || "Review"}</span>
                                    </button>
                                  )}
                                  {(() => {
                                    let imgs = t.taskImages?.length ? [...t.taskImages] : (t.taskImage ? [t.taskImage] : []);
                                    const rawDesc = t.description || t.taskDescription;
                                    if (imgs.length === 0 && rawDesc && typeof rawDesc === "string") {
                                      const imgRegex = /<img[^>]+src=["']([^"']+)["']/gi;
                                      let match;
                                      while ((match = imgRegex.exec(rawDesc)) !== null) {
                                        if (match[1] && !imgs.includes(match[1])) {
                                          imgs.push(match[1]);
                                        }
                                      }
                                    }
                                    const hasDesc = Boolean(rawDesc && rawDesc.trim());
                                    if (imgs.length === 0 && !hasDesc) return null;
                                    return (
                                      <button
                                        type="button"
                                        onClick={() => handleOpenImageViewModal(imgs, t.name || t.taskName, t.description || t.taskDescription)}
                                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold bg-blue-50 text-blue-700 hover:bg-blue-100 border border-blue-200 transition-all cursor-pointer shadow-2xs"
                                        title="View Task Image & Description"
                                      >
                                        <Icon name="visibility" size={14} />
                                        <span>View {imgs.length > 0 ? `Image (${imgs.length}) & Details` : "Description & Details"}</span>
                                      </button>
                                    );
                                  })()}
                                </div>
                              </td>
                              <td className="py-3 px-3 text-center whitespace-nowrap">
                                <span className={`inline-block px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${typeColor}`}>
                                  {t.type || "Feature"}
                                </span>
                              </td>
                              <td className="py-3 px-3 text-center whitespace-nowrap">
                                {t.taskTime || t.totalHours || t.estimatedHours ? (
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-primary/10 text-primary border border-primary/20 text-[11px] font-bold">
                                    <Icon name="schedule" size={12} />
                                    <span>
                                      {formatDisplayTime(
                                        t.taskTime || t.totalHours || t.estimatedHours,
                                        t.timeType || selectedTasksSubmodule?.timeType || "Hours"
                                      )}
                                    </span>
                                  </span>
                                ) : (
                                  <span className="text-on-surface-variant/40 text-xs italic">—</span>
                                )}
                              </td>
                              <td className="py-3 px-3 text-center whitespace-nowrap">
                                <div className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-surface-container-low border border-outline-variant/30 text-[10px] font-medium text-on-surface-variant">
                                  <Icon name="schedule" size={12} className="text-on-surface-variant/70" />
                                  <span>{formatTaskDateTime(t.creationDate || t.createdAt || (t.id || t._id))}</span>
                                </div>
                              </td>
                              <td className="py-3 px-3 text-center whitespace-nowrap">
                                <span className={`inline-block px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${badgeColor}`}>
                                  {displaySt}
                                </span>
                              </td>
                            </tr>
                          );
                        })
                      ) : (
                        <tr>
                          <td colSpan={6} className="py-8 text-center text-xs text-on-surface-variant/60">
                            <div className="flex flex-col items-center justify-center gap-2">
                              <Icon name="task" size={28} className="text-on-surface-variant/40" />
                              <p className="font-medium">No tasks assigned to this sub-module yet.</p>
                            </div>
                          </td>
                        </tr>
                      );
                    })()}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="px-6 py-3 bg-surface-container/20 border-t border-outline-variant/20 flex justify-end items-center gap-2 flex-shrink-0">
              <button
                type="button"
                onClick={() => {
                  setIsTasksModalOpen(false);
                  setSelectedTasksSubmodule(null);
                  setIsAddTaskInlineOpen(false);
                }}
                className="px-4 py-1.5 border border-outline-variant/30 rounded-lg font-bold text-xs hover:bg-surface-container-low transition-colors cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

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
              {/* Left Column: Vertically stacked images */}
              {viewingImages.length > 0 && (
                <div
                  className={`flex flex-col min-h-0 overflow-y-auto p-4 space-y-4 bg-slate-50/70 border-b md:border-b-0 md:border-r border-slate-200/80 ${
                    viewingDescription ? "w-full md:w-[45%] lg:w-[42%]" : "w-full"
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

              {/* Right Column: Description text */}
              <div
                className={`flex-1 flex flex-col min-h-0 overflow-y-auto p-6 bg-white ${
                  viewingImages.length === 0 ? "w-full" : ""
                }`}
              >
                <div className="flex items-center gap-2 pb-3 mb-3 border-b border-slate-100 shrink-0">
                  <Icon name="description" size={18} className="text-primary" />
                  <span className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                    Description & Details
                  </span>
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

      {/* Enlarged Image Lightbox Preview */}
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
                            {item.updatedAt ? ` • ${formatDateShort(item.updatedAt)} ${formatTime12h(item.updatedAt)}` : ""}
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

      {/* Time Increase / Estimation Popup */}
      {(() => {
        const {
          projectTotalHours,
          projectRemainingHours,
          projectRemainingHoursNum,
          moduleRemainingTime,
          maxAvailableForModule,
          maxAvailableForModuleNum,
          currentModuleHours,
          isProjectOver
        } = getProjectAvailableHoursForModule();

        const enteredH = parseFloat(newModuleHoursInput) || 0;
        const isProjectDeficit = isProjectOver || (maxAvailableForModuleNum > 0 && enteredH > maxAvailableForModuleNum + 0.001);

        return (
          <TimeEstimationPopUp
            isOpen={isIncreaseModuleModalOpen}
            onClose={() => setIsIncreaseModuleModalOpen(false)}
            showModuleIncrease={true}
            showProjectIncrease={isProjectDeficit}
            isEmployee={true}
            moduleName={moduleName || "Module"}
            currentModuleHours={currentModuleHours}
            moduleRemainingHours={moduleRemainingTime}
            newModuleHours={newModuleHoursInput}
            onNewModuleHoursChange={setNewModuleHoursInput}
            maxAvailableForModule={maxAvailableForModule}
            projectName={currentProject?.projectName || currentProject?.name || projectName || "Project"}
            projectTotalHours={projectTotalHours}
            projectRemainingHours={projectRemainingHours}
            projectRemainingHoursNum={projectRemainingHoursNum}
            projectStartDate={currentProject?.startDate}
            projectEndDate={currentProject?.endDate}
            projectAddHours={projectModalAddHours}
            onProjectAddHoursChange={setProjectModalAddHours}
            projectReason={projectExtensionReason}
            onProjectReasonChange={setProjectExtensionReason}
            projectCustomReason={projectCustomReason}
            onProjectCustomReasonChange={setProjectCustomReason}
            isProjectOver={isProjectOver}
            onSubmit={handleSaveIncreaseModuleHours}
            isSubmitting={isSavingModuleHours}
            canEdit={submoduleCanEdit}
            onGoToProject={handleGoToProject}
          />
        );
      })()}

    </div>
  );
};

export default MySubModule;