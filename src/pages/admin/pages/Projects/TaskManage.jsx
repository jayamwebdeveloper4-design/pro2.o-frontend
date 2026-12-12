import Icon from '../../../../components/Icon';
import { TableLoader } from '../../../../components/Loader';
import React, { useState, useEffect, useRef } from "react";

import { useLocation, useNavigate, useParams } from "react-router-dom";
import { useSelector } from "react-redux";

import { useToast } from "../../../../context/ToastContext";

import { useConfirmation } from "../../../../context/ConfirmationContext";

import {
  getProjectSubmoduleDetails,
  updateSubmoduleTasks,
  getCreationTime,
  formatTaskDateTime,
  validateSubmoduleHours,
  uploadTaskImage,
  calculateTotalHoursFromDates,
  formatDecimalHoursToHHMM,
  getSubmoduleHoursVal,
  updateProjectModule,
  updateProject,
  calculateExtendedEndDate,
  calculateRemainingModuleHours,
  updateTaskAdminReview
} from "../../../../api/projectService";

import { broadcastProjectUpdate } from "../../../../utils/projectSync";
import { getTasks as getTasksList } from "../../../../api/taskListService";
import { getEditAccesses } from "../../../../api/editAccessService";
import RechtextEditor from "../PrepareModule/Rechtext";
import TimeEstimationPopUp from "../../../../components/TimeEstimationPopUp";
import {
  validateTimeInput,
  parseTimeToMinutes,
  formatMinutesToDisplay,
  formatDisplayTime
} from "../../../../utils/TimeValidation";



const SearchableSelect = ({
  id,
  value,
  onChange,
  options,
  placeholder,
  className = "",
  allowCustom = false,
  onCustomAdd = null,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [search, setSearch] = useState("");
  const containerRef = useRef(null);

  // Sync search input with value when dropdown is closed
  useEffect(() => {
    if (!isOpen) {
      setSearch(value || "");
    }
  }, [value, isOpen]);

  // Click outside listener
  useEffect(() => {
    const handleClickOutside = (event) => {
      if (containerRef.current && !containerRef.current.contains(event.target)) {
        setIsOpen(false);
        setSearch(value || "");
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [value]);

  const filteredOptions = (Array.isArray(options) ? options : []).filter(option => {
    const text = typeof option === 'object' ? (option.name || option.taskName) : option;
    if (search === value) return true;
    return text.toLowerCase().includes(search.toLowerCase());
  });

  const handleSelect = (option) => {
    const val = typeof option === 'object' ? (option.name || option.taskName) : option;
    onChange(val);
    setSearch(val);
    setIsOpen(false);
  };

  const handleInputChange = (e) => {
    const val = e.target.value;
    setSearch(val);
    setIsOpen(true);
  };

  const [highlightedIndex, setHighlightedIndex] = useState(-1);

  useEffect(() => {
    setHighlightedIndex(-1);
  }, [search, isOpen]);

  const handleKeyDown = (e) => {
    if (!isOpen) {
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        setIsOpen(true);
        setSearch("");
        setHighlightedIndex(0);
        return;
      }
    }

    if (e.key === "ArrowDown") {
      e.preventDefault();
      setHighlightedIndex((prev) => {
        const next = prev + 1;
        return next < filteredOptions.length ? next : 0;
      });
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setHighlightedIndex((prev) => {
        const next = prev - 1;
        return next >= 0 ? next : filteredOptions.length - 1;
      });
    } else if (e.key === "Enter") {
      e.preventDefault();
      if (highlightedIndex >= 0 && highlightedIndex < filteredOptions.length) {
        handleSelect(filteredOptions[highlightedIndex]);
        return;
      }
      if (filteredOptions.length > 0) {
        const exactMatch = filteredOptions.find(opt => {
          const text = typeof opt === 'object' ? (opt.name || opt.taskName) : opt;
          return text.toLowerCase() === search.toLowerCase();
        });
        handleSelect(exactMatch || filteredOptions[0]);
      } else if (allowCustom && search.trim()) {
        if (onCustomAdd) {
          onCustomAdd(search.trim());
        } else {
          onChange(search.trim());
        }
        setIsOpen(false);
      }
    } else if (e.key === "Escape") {
      setIsOpen(false);
      setSearch(value || "");
      setHighlightedIndex(-1);
    }
  };

  const exactMatch = filteredOptions.some(opt => {
    const text = typeof opt === 'object' ? (opt.name || opt.taskName) : opt;
    return text.toLowerCase() === (search || "").trim().toLowerCase();
  });

  return (
    <div ref={containerRef} className={`relative ${className}`}>
      <div className="relative">
        <input
          id={id}
          type="text"
          value={search}
          onChange={handleInputChange}
          onFocus={() => setIsOpen(true)}
          onKeyDown={handleKeyDown}
          placeholder={placeholder}
          className="w-full h-11 px-3.5 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 font-medium focus:outline-none focus:ring-2 focus:ring-primary/40 focus:border-primary transition-all text-sm pr-10 cursor-text"
          autoComplete="off"
        />
        <button
          type="button"
          onClick={() => setIsOpen(!isOpen)}
          className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer flex items-center justify-center p-1 rounded-full hover:bg-slate-100 transition-colors"
        >
          <span className="material-symbols-outlined text-[20px] transition-transform duration-200" style={{ transform: isOpen ? 'rotate(180deg)' : 'none' }}>
            keyboard_arrow_down
          </span>
        </button>
      </div>

      {isOpen && (
        <div className="absolute z-50 w-full mt-1 bg-white border border-outline-variant/30 rounded-lg shadow-lg max-h-60 overflow-y-auto scrollbar-thin py-1">
          {filteredOptions.length > 0 ? (
            <>
              {filteredOptions.map((option, idx) => {
                const text = typeof option === 'object' ? (option.name || option.taskName) : option;
                const isSelected = text === value;
                const isHighlighted = idx === highlightedIndex;
                return (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => handleSelect(option)}
                    onMouseEnter={() => setHighlightedIndex(idx)}
                    className={`w-full text-left px-4 py-2 text-sm transition-colors flex items-center justify-between ${isHighlighted
                      ? "bg-primary/10 text-primary font-bold"
                      : isSelected
                        ? "text-primary font-bold bg-primary/5"
                        : "text-on-surface font-medium hover:bg-primary/5"
                      }`}
                  >
                    <span>{text}</span>
                    {isSelected && (
                      <Icon name="check" size={16} className="text-primary" />
                    )}
                  </button>
                );
              })}
              {allowCustom && search.trim() && !exactMatch && (
                <button
                  type="button"
                  onClick={() => {
                    if (onCustomAdd) {
                      onCustomAdd(search.trim());
                    } else {
                      onChange(search.trim());
                    }
                    setIsOpen(false);
                  }}
                  className="w-full text-left px-4 py-2.5 text-sm text-primary font-bold hover:bg-primary/10 flex items-center gap-2 border-t border-outline-variant/10 bg-primary/5 transition-colors cursor-pointer"
                >
                  <div className="w-5 h-5 rounded-full bg-primary/20 flex items-center justify-center text-primary flex-shrink-0">
                    <Icon name="add" size={14} />
                  </div>
                  <span className="truncate">Add New "{search.trim()}"</span>
                </button>
              )}
            </>
          ) : (
            allowCustom && search.trim() ? (
              <button
                type="button"
                onClick={() => {
                  if (onCustomAdd) {
                    onCustomAdd(search.trim());
                  } else {
                    onChange(search.trim());
                  }
                  setIsOpen(false);
                }}
                className="w-full text-left px-4 py-2.5 text-sm text-primary font-bold hover:bg-primary/10 flex items-center gap-2 bg-primary/5 transition-colors cursor-pointer"
              >
                <div className="w-5 h-5 rounded-full bg-primary/20 flex items-center justify-center text-primary flex-shrink-0">
                  <Icon name="add" size={14} />
                </div>
                <span className="truncate">Add New "{search.trim()}"</span>
              </button>
            ) : (
              <div className="px-4 py-2 text-xs text-on-surface-variant/60 italic">
                No results found
              </div>
            )
          )}
        </div>
      )}
    </div>
  );
};

const TaskManage = () => {
  const toast = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const confirm = useConfirmation();
  const { projectId, moduleId, submoduleId, taskId } = useParams();

  const isEmployee = location.pathname.startsWith('/employees');
  const authUser = useSelector((state) => state.auth?.user);
  const employeeId = authUser?.id || authUser?._id || "";

  const getTasksRoute = (mId, sId, tId = null, isEdit = false) => {
    const base = isEmployee
      ? `/employees/my-project/${projectId}/my-work/${mId}/submodules/${sId}/tasks`
      : `/admin/projects/${projectId}/modules/${mId}/submodules/${sId}/tasks`;
    if (tId && isEdit) {
      return `${base}/${tId}/edit`;
    }
    return base;
  };

  const getSubmodulesRoute = (mId) => {
    return isEmployee
      ? `/employees/my-project/${projectId}/my-work/${mId}/submodules`
      : `/admin/projects/${projectId}/modules/${mId}`;
  };

  const getProjectsRoute = () => {
    return isEmployee ? `/employees/my-project` : `/admin/projects`;
  };

  const getWorkOrModulesRoute = () => {
    return isEmployee ? `/employees/my-project/${projectId}/my-work` : `/admin/projects/${projectId}/modules`;
  };

  // Data lists
  const [submodules, setSubmodules] = useState([]);
  const [tasks, setTasks] = useState([]);
  const [currentSubmodule, setCurrentSubmodule] = useState(null);
  const [currentModule, setCurrentModule] = useState(null);
  const [currentProject, setCurrentProject] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [hasPermission, setHasPermission] = useState(true);
  const [taskCanAdd, setTaskCanAdd] = useState(!isEmployee);
  const [taskCanEdit, setTaskCanEdit] = useState(!isEmployee);

  // Task Modal (Popup) State
  const [isTaskModalOpen, setIsTaskModalOpen] = useState(false);

  // View Task Modal State
  const [viewingTask, setViewingTask] = useState(null);

  // Admin Review Modal State (Fixed / Correction1,2... / Updates1,2...)
  const [reviewModalTask, setReviewModalTask] = useState(null);
  const [reviewCategory, setReviewCategory] = useState("Correction");
  const [reviewDetails, setReviewDetails] = useState("");
  const [isSavingReview, setIsSavingReview] = useState(false);

  const openAdminReviewModal = (task) => {
    setReviewModalTask(task);
    setReviewCategory(task?.adminReviewStatus || "Correction");
    setReviewDetails("");
  };

  const handleSaveAdminReview = async (e) => {
    e.preventDefault();
    if (!reviewModalTask) return;
    const targetModId = currentModule?.id || currentModule?._id || moduleId;
    const targetSubId = currentSubmodule?.id || currentSubmodule?._id || submoduleId;
    const targetTaskId = reviewModalTask.id || reviewModalTask._id || reviewModalTask.taskId;

    const targetAssigneeName =
      reviewModalTask.completedBy ||
      reviewModalTask.completedByName ||
      reviewModalTask.assignedToName ||
      currentSubmodule?.assignedEmployee ||
      currentSubmodule?.developer ||
      "";
    const targetAssigneeId =
      reviewModalTask.completedByEmployeeId ||
      reviewModalTask.assignedToEmployeeId ||
      currentSubmodule?.employeeId ||
      currentSubmodule?.developerId ||
      "";

    setIsSavingReview(true);
    try {
      const res = await updateTaskAdminReview(projectId, targetModId, targetSubId, targetTaskId, {
        category: reviewCategory,
        details: reviewDetails,
        updatedBy: authUser?.name || "Admin",
        assignedToName: targetAssigneeName,
        assignedToEmployeeId: targetAssigneeId
      });
      if (res?.success) {
        toast.success(res.message || "Task review updated");
        setReviewModalTask(null);
        setReviewDetails("");
        broadcastProjectUpdate(projectId);
        await fetchProjectAndTasks();
      } else {
        toast.error(res?.message || "Failed to update task review");
      }
    } catch (err) {
      console.error("Admin review update error:", err);
      toast.error(err?.response?.data?.message || "Failed to update task review");
    } finally {
      setIsSavingReview(false);
    }
  };

  // Helper to check if task is completed
  const isTaskCompleted = (t) => {
    if (!t) return false;
    const s = String(t.status || '').trim().toLowerCase();
    return s === 'completed';
  };

  // Modal / Form State
  const [editingTask, setEditingTask] = useState(null);

  // Prepared Tasks integration
  const [preparedTasks, setPreparedTasks] = useState([]);
  const [taskSelectionMode, setTaskSelectionMode] = useState("prepared");

  // Form State
  const [taskName, setTaskName] = useState("");
  const [description, setDescription] = useState("");
  const [type, setType] = useState("");
  const [taskTime, setTaskTime] = useState("");
  const [taskTimeUnit, setTaskTimeUnit] = useState("Hours"); // "Hours" | "Minutes"
  const [status, setStatus] = useState("Not Started");
  const [selectedLinkId, setSelectedLinkId] = useState("");
  const [requireCompletionLink, setRequireCompletionLink] = useState("No");

  // Multi-select tasks for Grouped Link assignment
  const [selectedTaskIds, setSelectedTaskIds] = useState([]);
  const [isBulkUpdating, setIsBulkUpdating] = useState(false);

  // Search State
  const [searchTerm, setSearchTerm] = useState("");
  const [highlightedTaskId, setHighlightedTaskId] = useState(null);

  // Task Images state & upload
  const [taskImages, setTaskImages] = useState([]);
  const [descMode, setDescMode] = useState("text"); // "text" | "image"
  const [isUploadingImage, setIsUploadingImage] = useState(false);
  const fileInputRef = useRef(null);

  // Image View Modal state (Local UI Colors + Download Button)
  const [isImageViewModalOpen, setIsImageViewModalOpen] = useState(false);
  const [viewingImages, setViewingImages] = useState([]);
  const [viewingImageIndex, setViewingImageIndex] = useState(0);
  const [viewingImageTitle, setViewingImageTitle] = useState("");
  const [viewingDescription, setViewingDescription] = useState("");
  const [viewingTaskData, setViewingTaskData] = useState(null);
  const [previewZoomImage, setPreviewZoomImage] = useState(null);

  // Increase Module & Project Time Modal state
  const [isIncreaseModuleModalOpen, setIsIncreaseModuleModalOpen] = useState(false);
  const [newModuleHoursInput, setNewModuleHoursInput] = useState("");
  const [projectModalAddHours, setProjectModalAddHours] = useState("8");
  const [projectExtensionReason, setProjectExtensionReason] = useState("");
  const [projectCustomReason, setProjectCustomReason] = useState("");
  const [isSavingModuleHours, setIsSavingModuleHours] = useState(false);
  const [isSavingTask, setIsSavingTask] = useState(false);

  const handleOpenImageViewModal = (images = [], title = "", desc = "", task = null) => {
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
    setViewingTaskData(task || null);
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

  const handleUploadFile = async (file) => {
    if (!file) return;
    try {
      setIsUploadingImage(true);
      const res = await uploadTaskImage(file);
      if (res && res.success && res.url) {
        const fullUrl = res.url.startsWith("http")
          ? res.url
          : `${import.meta.env.VITE_IMAGE_URL || "http://localhost:5000"}${res.url}`;

        const imgTag = `<p><img src="${fullUrl}" data-relative-url="${res.url}" alt="Task image" style="max-width: 100%; max-height: 400px; object-fit: contain; border-radius: 8px; margin: 8px 0; display: block;" /></p><p><br></p>`;

        setDescription((prev) => {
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
      console.error("Task image upload error:", err);
      toast.error("Failed to upload task image");
    } finally {
      setIsUploadingImage(false);
    }
  };

  const handleFileSelect = async (e) => {
    const files = Array.from(e.target.files || []);
    for (const f of files) {
      await handleUploadFile(f);
    }
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const handlePasteImage = async (e) => {
    const clipboardData = e.clipboardData || window.clipboardData;
    if (!clipboardData) return;
    const items = clipboardData.items;
    if (!items) return;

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
    await handleUploadFile(imageFile);
  };

  const handleRemoveImage = (indexToRemove) => {
    const newImages = taskImages.filter((_, idx) => idx !== indexToRemove);
    setTaskImages(newImages);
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

  // Form scroll ref
  const formRef = useRef(null);

  // Load employee permissions for current project
  useEffect(() => {
    if (isEmployee && projectId) {
      const fetchAccess = async () => {
        try {
          const res = await getEditAccesses(projectId);
          if (res && res.success && res.editAccesses) {
            const norm = (s) => String(s || "").trim().toLowerCase().replace(/[-_\s]/g, "");
            const taskAccess = res.editAccesses.find((a) => norm(a.name) === "task");
            setTaskCanAdd(Boolean(taskAccess?.canAdd));
            setTaskCanEdit(Boolean(taskAccess?.canEdit));
          }
        } catch (e) {
          console.error("Error loading task permissions:", e);
        }
      };
      fetchAccess();
    }
  }, [isEmployee, projectId]);

  // Load prepared tasks on mount
  useEffect(() => {
    const fetchPreparedTasks = async () => {
      try {
        const res = await getTasksList();
        if (res.success && res.tasks) {
          setPreparedTasks(res.tasks);
          if (res.tasks.length > 0) {
            setTaskSelectionMode("prepared");
          } else {
            setTaskSelectionMode("manual");
          }
        } else {
          setTaskSelectionMode("manual");
        }
      } catch (e) {
        console.error("Error loading prepared tasks:", e);
        setTaskSelectionMode("manual");
      }
    };
    fetchPreparedTasks();
  }, []);

  // Load parents and tasks from backend using dedicated lightweight submodule API
  const fetchProjectAndTasks = async () => {
    try {
      setIsLoading(true);
      if (!projectId || !moduleId || !submoduleId) {
        setIsLoading(false);
        return;
      }
      const res = await getProjectSubmoduleDetails(projectId, moduleId, submoduleId);
      if (res.success && res.submodule) {
        setCurrentProject(res.project || null);
        setCurrentModule(res.module || null);
        const allSubs = res.module?.submodules || [];
        const filteredSubs = (isEmployee && (employeeId || authUser?.name))
          ? allSubs.filter((s) => {
              const sDevId = s.developerId || s.employeeId;
              const sDevName = s.developer || s.assignedEmployee;
              const matchId = employeeId && sDevId && String(sDevId) === String(employeeId);
              const matchName = authUser?.name && sDevName && String(sDevName).trim().toLowerCase() === String(authUser.name).trim().toLowerCase();
              const isCurrent = String(s.id || s._id) === String(submoduleId);
              return matchId || matchName || isCurrent;
            })
          : allSubs;

        setSubmodules(filteredSubs);
        setCurrentSubmodule(res.submodule || null);
        setTasks(res.submodule?.tasks || []);
        setHasPermission(true);
      } else {
        setHasPermission(false);
        setCurrentProject(null);
        setCurrentModule(null);
        setSubmodules([]);
        setCurrentSubmodule(null);
        setTasks([]);
      }
    } catch (err) {
      console.error("Error loading submodule/tasks:", err);
      setHasPermission(false);
      toast.error("Failed to load tasks");
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchProjectAndTasks();
  }, [projectId, moduleId, submoduleId, isEmployee, employeeId, authUser?.name]);



  // Calculate Submodule Total Time from tasks (supports Hours and Minutes seamlessly)
  const calculateSubmoduleTimeFromTasks = (taskList = []) => {
    if (!taskList || taskList.length === 0) {
      return {
        totalHours: "0",
        estimatedHours: "0",
        timeType: "Hours",
        displayStr: "0 mins"
      };
    }

    let totalMinutes = 0;
    taskList.forEach((t) => {
      const raw = t.taskTime || t.totalHours || t.estimatedHours || 0;
      const mins = parseTimeToMinutes(raw, t.timeType || 'Hours');
      if (mins > 0) totalMinutes += mins;
    });

    if (totalMinutes <= 0) {
      return {
        totalHours: "0",
        estimatedHours: "0",
        timeType: "Hours",
        displayStr: "0 mins"
      };
    }

    if (totalMinutes < 60) {
      return {
        totalHours: String(totalMinutes),
        estimatedHours: String(totalMinutes),
        timeType: "Minutes",
        displayStr: formatMinutesToDisplay(totalMinutes)
      };
    } else {
      const decHours = Math.round((totalMinutes / 60) * 100) / 100;
      return {
        totalHours: String(decHours),
        estimatedHours: String(decHours),
        timeType: "Hours",
        displayStr: formatMinutesToDisplay(totalMinutes)
      };
    }
  };

  // Helper to get task time in decimal hours
  const getTaskHoursVal = (t) => {
    if (!t) return 0;
    const raw = parseFloat(String(t.taskTime || t.totalHours || t.estimatedHours || 0).replace(/[^0-9.]/g, ''));
    if (isNaN(raw) || raw <= 0) return 0;
    const isMins = t.timeType === "Minutes" || t.timeType === "Minutes based";
    return isMins ? raw / 60 : raw;
  };

  // Helper to get parent module total hours
  const getModuleTotalHoursVal = () => {
    let modH = parseFloat(String(currentModule?.totalHours || "").replace(/[^0-9.]/g, ""));
    if (isNaN(modH) || modH <= 0) {
      if (currentModule?.timeType === "Minutes based" || currentModule?.totalMin) {
        const minVal = parseFloat(String(currentModule?.totalMin || "").replace(/[^0-9.]/g, ""));
        if (!isNaN(minVal) && minVal > 0) {
          return minVal / 60;
        }
      }
      const start = currentModule?.startDate || currentProject?.startDate;
      const end = currentModule?.endDate || currentProject?.endDate;
      if (start && end) {
        const calcStr = calculateTotalHoursFromDates(start, end);
        modH = parseFloat(calcStr) || 0;
      }
    }
    return isNaN(modH) ? 0 : modH;
  };

  // Calculate remaining module time considering all other submodules and tasks in current submodule
  const getRemainingModuleTime = (excludeTaskId = null) => {
    const isMinMod = currentModule?.timeType === "Minutes based" || Boolean(currentModule?.totalMin);
    const modH = getModuleTotalHoursVal();

    // 1. Hours used by other submodules in the same module
    const curSubId = String(currentSubmodule?.id || currentSubmodule?._id || submoduleId || "");
    const curSubName = String(currentSubmodule?.name || currentSubmodule?.subModule || "").trim().toLowerCase();
    const otherSubmodulesHours = (submodules || []).reduce((acc, s) => {
      const sId = String(s.id || s._id || "");
      const sName = String(s.name || s.subModule || "").trim().toLowerCase();
      if ((curSubId && sId === curSubId) || (curSubName && sName && curSubName === sName)) {
        return acc;
      }
      const directVal = getSubmoduleHoursVal(s);
      return acc + (directVal > 0 ? directVal : 0);
    }, 0);

    // 2. Hours used by the current submodule (excluding the task currently being edited if any)
    let currentSubHours = 0;
    const taskList = tasks || [];
    if (taskList.length > 0) {
      currentSubHours = taskList.reduce((acc, t) => {
        const tId = String(t.id || t._id || t.taskId || "");
        if (excludeTaskId && tId === String(excludeTaskId)) {
          return acc;
        }
        return acc + getTaskHoursVal(t);
      }, 0);
    } else if (!excludeTaskId) {
      // When viewing remaining time and no tasks exist yet, use the submodule's own estimated hours
      const curVal = getSubmoduleHoursVal(currentSubmodule);
      if (curVal > 0) {
        currentSubHours = curVal;
      } else {
        const matchingSub = (submodules || []).find((s) => {
          const sId = String(s.id || s._id || "");
          const sName = String(s.name || s.subModule || "").trim().toLowerCase();
          return (curSubId && sId === curSubId) || (curSubName && sName && curSubName === sName);
        });
        currentSubHours = getSubmoduleHoursVal(matchingSub);
      }
    }

    const totalUsedHours = otherSubmodulesHours + currentSubHours;
    const remainingHours = Math.max(0, modH - totalUsedHours);
    const roundedRemainingHours = Math.round(remainingHours * 100) / 100;

    let moduleTotalMinutes = Math.round(modH * 60);
    if (isMinMod && currentModule?.totalMin) {
      const parsedM = parseFloat(String(currentModule.totalMin).replace(/[^0-9.]/g, ""));
      if (!isNaN(parsedM) && parsedM > 0) moduleTotalMinutes = Math.round(parsedM);
    }
    const remainingMinutes = Math.max(0, Math.round(moduleTotalMinutes - (totalUsedHours * 60)));

    return {
      moduleTotalHours: formatDecimalHoursToHHMM(modH),
      moduleTotalMinutes,
      totalUsedHours,
      remainingHours: roundedRemainingHours,
      remainingHoursFormatted: formatMinutesToDisplay(remainingMinutes),
      remainingMinutes,
      isMinutesBased: isMinMod,
      remainingTimeStr: formatMinutesToDisplay(remainingMinutes)
    };
  };

  // Calculate available project hours for current module
  const getProjectAvailableHoursForModule = () => {
    const pStart = currentProject?.startDate;
    const pEnd = currentProject?.endDate;
    const pModules = currentProject?.modules || [];
    const pTotalH = currentProject?.totalHours;
    const curModId = currentModule?.id || moduleId;

    const currentModH = getModuleTotalHoursVal();

    // Ensure current module uses latest hours in calculation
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

    // Overall project remaining hours across ALL modules
    const { projTotalHours, remainingHours } = calculateRemainingModuleHours(
      pStart,
      pEnd,
      modulesWithLatest,
      null,
      pTotalH
    );

    const projectTotalHours = projTotalHours || "0";
    const projectRemainingHours = remainingHours || "0";
    const projectRemainingHoursNum = parseFloat(projectRemainingHours) || 0;

    const { remainingHoursFormatted: moduleRemainingTime } = getRemainingModuleTime();

    // Max total hours this module can have (current module hours + unallocated overall project remaining hours)
    const maxAvailableForModuleNum = Math.round((currentModH + projectRemainingHoursNum) * 100) / 100;
    const maxAvailableForModule = formatDecimalHoursToHHMM(maxAvailableForModuleNum);

    // Project is over if projectRemainingHoursNum <= 0
    const isProjectOver = projectRemainingHoursNum <= 0;

    return {
      projectTotalHours,
      projectRemainingHours,
      projectRemainingHoursNum,
      moduleRemainingTime,
      maxAvailableForModule,
      maxAvailableForModuleNum,
      currentModuleHours: currentModH,
      isProjectOver
    };
  };

  const handleOpenIncreaseModuleModal = (suggestedHours = null) => {
    const { currentModuleHours, isProjectOver, projectRemainingHoursNum } = getProjectAvailableHoursForModule();
    const { remainingHours: moduleRemainingHoursNum } = getRemainingModuleTime();

    const isNum = typeof suggestedHours === "number" && !isNaN(suggestedHours);
    const isNumStr = typeof suggestedHours === "string" && !isNaN(parseFloat(suggestedHours)) && suggestedHours.trim() !== "" && !suggestedHours.includes("object");
    const validSuggested = isNum ? suggestedHours : (isNumStr ? parseFloat(suggestedHours) : null);

    if (validSuggested !== null && validSuggested > 0) {
      let extraMod = 0;
      let targetModuleTotal = 0;
      if (validSuggested <= currentModuleHours) {
        // Suggested hours is task requirement (e.g., 5h or 8h)
        // Module input = task need - module remain
        extraMod = Math.max(0, Math.round((validSuggested - Math.max(0, moduleRemainingHoursNum || 0)) * 100) / 100);
        targetModuleTotal = Math.round((currentModuleHours + extraMod) * 100) / 100;
      } else {
        targetModuleTotal = validSuggested;
        extraMod = Math.max(0, Math.round((targetModuleTotal - currentModuleHours) * 100) / 100);
      }

      setNewModuleHoursInput(extraMod > 0 ? String(targetModuleTotal) : "");

      // Project input = need - (module remain + project remain) = extraMod - project remain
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
    if (isTaskModalOpen) closeModal();
    if (isEmployee) {
      navigate(`/employees/my-project/${projectId}`);
    } else {
      navigate(`/admin/projects/${projectId}/edit`);
    }
  };

  const handleSaveIncreaseModuleHours = async (e) => {
    if (e && e.preventDefault) e.preventDefault();

    if (isEmployee && !taskCanEdit) {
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

    // Case 3: Module time and Project time need to be increased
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

        const curModIdStr = String(currentModule?.id || currentModule?._id || moduleId || "");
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

        // 2. Update Module Second
        const isMin = currentModule?.timeType === "Minutes" || currentModule?.timeType === "Minutes based";
        const newModuleHoursStr = isMin ? `${Math.round(newH * 60)} mins` : `${newH} hrs`;
        const newTotalMinStr = isMin ? `${Math.round(newH * 60)}` : "";

        const modPayload = {
          totalHours: newModuleHoursStr,
          ...(isMin ? { totalMin: newTotalMinStr } : {})
        };

        const targetModId = currentModule?.id || moduleId;
        const modRes = await updateProjectModule(projectId, targetModId, modPayload);

        if (modRes && modRes.success !== false) {
          toast.success(`Project time (+${effectiveAddedHours} hrs) and module time (${newModuleHoursStr}) increased successfully!`);
          setIsIncreaseModuleModalOpen(false);
          await fetchProjectAndTasks();
        } else {
          toast.error(modRes?.message || "Project time extended, but failed to increase module hours");
        }
      } catch (err) {
        console.error("Error extending project and module hours:", err);
        toast.error(err?.response?.data?.message || err?.message || "Failed to increase time");
      } finally {
        setIsSavingModuleHours(false);
      }
      return;
    }

    // Case 2: Only Module Time Increase
    try {
      setIsSavingModuleHours(true);
      const isMin = currentModule?.timeType === "Minutes" || currentModule?.timeType === "Minutes based";
      const newModuleHoursStr = isMin ? `${Math.round(newH * 60)} mins` : `${newH} hrs`;
      const newTotalMinStr = isMin ? `${Math.round(newH * 60)}` : "";

      const modPayload = {
        totalHours: newModuleHoursStr,
        ...(isMin ? { totalMin: newTotalMinStr } : {})
      };

      const targetModId = currentModule?.id || moduleId;
      const res = await updateProjectModule(projectId, targetModId, modPayload);

      if (res && res.success !== false) {
        toast.success(`Module total hours increased to ${newModuleHoursStr} successfully!`);
        setIsIncreaseModuleModalOpen(false);
        await fetchProjectAndTasks();
      } else {
        toast.error(res?.message || "Failed to increase module hours");
      }
    } catch (err) {
      console.error("Error increasing module hours:", err);
      toast.error(err?.response?.data?.message || err?.message || "Failed to increase module hours");
    } finally {
      setIsSavingModuleHours(false);
    }
  };

  // Close modal on Escape key
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === "Escape") {
        if (isIncreaseModuleModalOpen) {
          setIsIncreaseModuleModalOpen(false);
        } else if (isTaskModalOpen) {
          closeModal();
        }
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isTaskModalOpen, isIncreaseModuleModalOpen]);

  // Handle task ID route changes (Populate Edit form if ID is in URL)
  useEffect(() => {
    if (taskId && tasks.length > 0) {
      const taskToEdit = tasks.find((t) => String(t.id) === String(taskId));
      if (taskToEdit) {
        if (isTaskCompleted(taskToEdit)) {
          toast.error("Completed tasks cannot be edited");
          navigate(getTasksRoute(currentModule?.id || moduleId, currentSubmodule?.id || submoduleId), { replace: true });
          return;
        }
        setEditingTask(taskToEdit);
        setTaskName(taskToEdit.name || "");
        setDescription(taskToEdit.description || "");
        setType(taskToEdit.type || "");
        setStatus(taskToEdit.status || "Not Started");
        setSelectedLinkId(taskToEdit.linkId || "");
        setRequireCompletionLink(taskToEdit.requireCompletionLink || "");
        setTaskTime(taskToEdit.taskTime || taskToEdit.totalHours || taskToEdit.estimatedHours || "");
        const unit = taskToEdit.timeType === "Minutes" || taskToEdit.timeType === "Minutes based" ? "Minutes" : "Hours";
        setTaskTimeUnit(unit);
        setIsTaskModalOpen(true);
      } else {
        navigate(getTasksRoute(currentModule?.id || moduleId, currentSubmodule?.id || submoduleId));
      }
    } else if (!taskId && editingTask) {
      setIsTaskModalOpen(false);
      setEditingTask(null);
      setTaskName("");
      setDescription("");
      setType("");
      setTaskTime("");
      setTaskTimeUnit("Hours");
      setStatus("Not Started");
      setSelectedLinkId("");
      setRequireCompletionLink("");
    }
  }, [taskId, tasks, navigate, moduleId, submoduleId, location.state]);

  // Sort tasks descending with most recently added at the top
  const sortedTasks = [...tasks].sort((a, b) => getCreationTime(b) - getCreationTime(a));
  const filteredTasks = sortedTasks.filter((t) =>
    (t.name || "").toLowerCase().includes(searchTerm.toLowerCase()) ||
    (t.description || "").toLowerCase().includes(searchTerm.toLowerCase())
  );

  const openCreateModal = () => {
    if (isEmployee && !taskCanAdd) {
      toast.error("You do not have permission to add tasks for this project");
      return;
    }
    setEditingTask(null);
    setTaskName("");
    setDescription("");
    setType("");
    setTaskTime("");
    const isMinMod = currentModule?.timeType === "Minutes based" || Boolean(currentModule?.totalMin);
    setTaskTimeUnit(isMinMod ? "Minutes" : "Hours");
    setStatus("Not Started");
    setSelectedLinkId("");
    setRequireCompletionLink("No");
    setTaskImages([]);
    setDescMode("text");
    setIsTaskModalOpen(true);
  };

  // Auto-open create task modal if navigated from UpdatedLink with autoOpenAddTask flag
  useEffect(() => {
    if (!isLoading && location.state?.autoOpenAddTask) {
      const initName = location.state.initialTaskName || "";
      openCreateModal();
      setTaskSelectionMode("manual");
      if (initName) {
        setTaskName(initName);
      }
      navigate(location.pathname, { replace: true, state: {} });
    }
  }, [isLoading, location.state]);

  // Highlight and scroll to target task when navigated from UpdatedLink
  useEffect(() => {
    if (!isLoading && tasks.length > 0 && (location.state?.highlightTaskId || location.state?.targetTaskName)) {
      const targetId = location.state.highlightTaskId;
      const targetName = location.state.targetTaskName;

      const matchedTask = tasks.find(
        (t) =>
          (targetId && String(t.id || t._id || t.taskId) === String(targetId)) ||
          (targetName && t.name?.trim().toLowerCase() === targetName.trim().toLowerCase())
      );

      if (matchedTask) {
        setHighlightedTaskId(matchedTask.id);
        setTimeout(() => {
          const rowEl = document.getElementById(`task-row-${matchedTask.id}`);
          if (rowEl) {
            rowEl.scrollIntoView({ behavior: "smooth", block: "center" });
          }
        }, 200);

        const timer = setTimeout(() => {
          setHighlightedTaskId(null);
        }, 5000);

        return () => clearTimeout(timer);
      } else if (targetName) {
        setSearchTerm(targetName);
      }
    }
  }, [isLoading, tasks, location.state]);

  const openEditModal = (task) => {
    if (isEmployee && !taskCanEdit) {
      toast.error("You do not have permission to edit tasks for this project");
      return;
    }
    if (isTaskCompleted(task)) {
      toast.error("Completed tasks cannot be edited");
      return;
    }
    setEditingTask(task);
    setTaskName(task.name || "");
    setDescription(task.description || "");
    setType(task.type || "");
    setStatus(task.status || "Not Started");
    setSelectedLinkId(task.linkId || "");
    setRequireCompletionLink(task.requireCompletionLink || "");
    setTaskTime(task.taskTime || task.totalHours || task.estimatedHours || "");
    const unit = task.timeType === "Minutes" || task.timeType === "Minutes based" ? "Minutes" : "Hours";
    setTaskTimeUnit(unit);
    const imgs = task.taskImages?.length ? task.taskImages : (task.taskImage ? [task.taskImage] : []);
    setTaskImages(imgs);
    setDescMode(imgs.length > 0 ? "image" : "text");
    setIsTaskModalOpen(true);
    navigate(getTasksRoute(currentModule?.id || moduleId, currentSubmodule?.id || submoduleId, task.id, true));
  };

  const closeModal = () => {
    setIsTaskModalOpen(false);
    setEditingTask(null);
    setTaskName("");
    setDescription("");
    setType("");
    setTaskTime("");
    setTaskTimeUnit("Hours");
    setStatus("Not Started");
    setSelectedLinkId("");
    setRequireCompletionLink("No");
    setTaskImages([]);
    setDescMode("text");
    if (taskId) {
      navigate(getTasksRoute(currentModule?.id || moduleId, currentSubmodule?.id || submoduleId));
    }
  };

  const handlePrepTaskChange = (chosenName) => {
    const found = preparedTasks.find((t) => t.taskName === chosenName);
    if (found) {
      setTaskName(found.taskName);
      setDescription(found.taskDescription || "");
    } else {
      setTaskName("");
      setDescription("");
    }
  };

  // Submit task handler
  const handleSubmitTask = async (e) => {
    e.preventDefault();

    if (isEmployee && editingTask && !taskCanEdit) {
      toast.error("You do not have permission to edit tasks for this project");
      return;
    }
    if (isEmployee && !editingTask && !taskCanAdd) {
      toast.error("You do not have permission to add tasks for this project");
      return;
    }

    if (!taskName.trim()) {
      toast.error("Please enter a task name");
      return;
    }

    const timeVal = validateTimeInput(taskTime, taskTimeUnit);
    if (!timeVal.isValid) {
      toast.error(timeVal.error);
      return;
    }

    const tTimeMins = timeVal.minutes;
    const taskTimeInHours = tTimeMins / 60;
    const cleanTaskTime = String(taskTime).trim();
    const subAllocatedHours = currentSubmodule?.totalHours || currentSubmodule?.estimatedHours || "0";
    const subTimeType = currentSubmodule?.timeType || "Hours";
    const targetModId = currentModule?.id || moduleId;
    const targetSubId = currentSubmodule?.id || submoduleId;

    const finalRequireLink = requireCompletionLink || "No";

    // Calculate new tasks array for current submodule
    let updatedT = [];
    let finalTaskImages = [...(taskImages || [])];
    if (finalTaskImages.length === 0 && description) {
      const regex = /(?:data-relative-url="([^"]+)"|src="([^"]+)")/g;
      let m;
      while ((m = regex.exec(description)) !== null) {
        const u = m[1] || m[2];
        if (u && (u.includes('/uploads/') || u.startsWith('http') || u.startsWith('data:image/'))) {
          if (!finalTaskImages.includes(u)) {
            finalTaskImages.push(u);
          }
        }
      }
    }
    const tImg = finalTaskImages.length > 0 ? finalTaskImages[0] : "";

    if (editingTask && isTaskCompleted(editingTask)) {
      toast.error("Completed tasks cannot be edited");
      return;
    }

    if (editingTask) {
      const isCompleted = (status === "Completed" || editingTask.status === "Completed");
      updatedT = (tasks || []).map((t) =>
        String(t.id) === String(editingTask.id)
          ? {
            ...t,
            name: taskName.trim(),
            taskName: taskName.trim(),
            description: description.trim(),
            type: type || t.type || "Feature",
            status: status || t.status || "Not Started",
            completedBy: isCompleted ? (t.completedBy || t.completedByName || currentSubmodule?.assignedEmployee || currentSubmodule?.developer || authUser?.name || "") : (t.completedBy || ""),
            completedByName: isCompleted ? (t.completedByName || t.completedBy || currentSubmodule?.assignedEmployee || currentSubmodule?.developer || authUser?.name || "") : (t.completedByName || ""),
            completedByEmployeeId: t.completedByEmployeeId || (isCompleted ? (currentSubmodule?.employeeId || currentSubmodule?.developerId || "") : ""),
            completedAt: isCompleted ? (t.completedAt || new Date().toISOString()) : (t.completedAt || null),
            linkId: selectedLinkId,
            requireCompletionLink: finalRequireLink,
            taskGroupId: finalRequireLink === "No" ? "" : (editingTask.taskGroupId || t.taskGroupId || ""),
            groupTitle: finalRequireLink === "No" ? "" : (editingTask.groupTitle || t.groupTitle || ""),
            taskTime: cleanTaskTime,
            totalHours: cleanTaskTime,
            estimatedHours: cleanTaskTime,
            timeType: taskTimeUnit,
            taskImage: tImg,
            taskImages: finalTaskImages
          }
          : t
      );
    } else {
      const nowIso = new Date().toISOString();
      const isCompleted = status === "Completed";
      const newTask = {
        name: taskName.trim(),
        taskName: taskName.trim(),
        description: description.trim(),
        type: type || "Feature",
        status: status || "Not Started",
        completedBy: isCompleted ? (currentSubmodule?.assignedEmployee || currentSubmodule?.developer || authUser?.name || "") : "",
        completedByName: isCompleted ? (currentSubmodule?.assignedEmployee || currentSubmodule?.developer || authUser?.name || "") : "",
        completedByEmployeeId: isCompleted ? (currentSubmodule?.employeeId || currentSubmodule?.developerId || "") : "",
        completedAt: isCompleted ? nowIso : null,
        linkId: selectedLinkId,
        requireCompletionLink: finalRequireLink,
        taskTime: cleanTaskTime,
        totalHours: cleanTaskTime,
        estimatedHours: cleanTaskTime,
        timeType: taskTimeUnit,
        creationDate: nowIso,
        createdAt: nowIso,
        taskImage: tImg,
        taskImages: finalTaskImages
      };
      updatedT = [newTask, ...(tasks || [])];
    }

    const subTimeSummary = calculateSubmoduleTimeFromTasks(updatedT);

    // Validate updated submodule total time against Parent Module Hours
    const subHoursVal = validateSubmoduleHours(
      subTimeSummary.totalHours,
      currentModule?.totalHours,
      currentModule?.startDate || currentProject?.startDate,
      currentModule?.endDate || currentProject?.endDate,
      submodules || [],
      targetSubId,
      subTimeSummary.timeType,
      currentModule?.totalMin,
      currentModule?.timeType
    );
    if (!subHoursVal.valid) {
      toast.error(subHoursVal.message);
      return;
    }

    try {
      setIsSavingTask(true);
      const res = await updateSubmoduleTasks(projectId, targetModId, targetSubId, {
        tasks: updatedT,
        totalHours: subTimeSummary.totalHours,
        estimatedHours: subTimeSummary.estimatedHours,
        timeType: subTimeSummary.timeType
      });
      if (res && res.success) {
        if (taskId) {
          navigate(getTasksRoute(targetModId, targetSubId), { replace: true });
        }
        toast.success(editingTask ? "Task updated successfully" : "Task created successfully");
        closeModal();
        await fetchProjectAndTasks();
      } else {
        toast.error(res?.message || "Failed to save task");
      }
    } catch (err) {
      console.error("Error saving task:", err);
      toast.error(err?.response?.data?.message || "Failed to save task");
    } finally {
      setIsSavingTask(false);
    }
  };

  // Multi-select handlers for grouping tasks with 1 shared required link
  const handleSelectAllTasks = () => {
    if (selectedTaskIds.length === filteredTasks.length) {
      setSelectedTaskIds([]);
    } else {
      setSelectedTaskIds(filteredTasks.map((t) => String(t.id || t._id || t.taskId)).filter(Boolean));
    }
  };

  const handleToggleSelectTask = (taskId) => {
    if (!taskId) return;
    const tidStr = String(taskId);
    setSelectedTaskIds((prev) =>
      prev.some((id) => String(id) === tidStr)
        ? prev.filter((id) => String(id) !== tidStr)
        : [...prev, tidStr]
    );
  };

  const handleBulkSetSharedLink = async () => {
    if (selectedTaskIds.length === 0) return;
    const targetModId = currentModule?.id || moduleId;
    const targetSubId = currentSubmodule?.id || submoduleId;

    const existingGroups = new Set(
      (tasks || []).map((t) => t.taskGroupId).filter(Boolean)
    );
    const newGroupNum = existingGroups.size + 1;
    const newGroupId = `grp_${Date.now()}`;
    const groupTitle = `Group #${newGroupNum}`;

    const updatedT = (tasks || []).map((t) => {
      const tid = String(t.id || t._id || t.taskId || "");
      if (selectedTaskIds.some((id) => String(id) === tid)) {
        return {
          ...t,
          requireCompletionLink: "Grouped",
          taskGroupId: newGroupId,
          groupTitle: groupTitle
        };
      }
      return t;
    });

    const subTimeSummary = calculateSubmoduleTimeFromTasks(updatedT);

    try {
      setIsBulkUpdating(true);
      const res = await updateSubmoduleTasks(projectId, targetModId, targetSubId, {
        tasks: updatedT,
        totalHours: subTimeSummary.totalHours,
        estimatedHours: subTimeSummary.estimatedHours,
        timeType: subTimeSummary.timeType
      });
      if (res && res.success) {
        toast.success(`Set 1 Shared Required Link for ${selectedTaskIds.length} tasks (${groupTitle})`);
        setSelectedTaskIds([]);
        await fetchProjectAndTasks();
      }
    } catch (err) {
      console.error("Error setting shared link:", err);
      toast.error("Failed to update tasks with shared link");
    } finally {
      setIsBulkUpdating(false);
    }
  };

  const handleBulkSetIndividualLink = async () => {
    if (selectedTaskIds.length === 0) return;
    const targetModId = currentModule?.id || moduleId;
    const targetSubId = currentSubmodule?.id || submoduleId;

    const updatedT = (tasks || []).map((t) => {
      const tid = String(t.id || t._id || t.taskId || "");
      if (selectedTaskIds.some((id) => String(id) === tid)) {
        return {
          ...t,
          requireCompletionLink: "Yes",
          taskGroupId: "",
          groupTitle: ""
        };
      }
      return t;
    });

    const subTimeSummary = calculateSubmoduleTimeFromTasks(updatedT);

    try {
      setIsBulkUpdating(true);
      const res = await updateSubmoduleTasks(projectId, targetModId, targetSubId, {
        tasks: updatedT,
        totalHours: subTimeSummary.totalHours,
        estimatedHours: subTimeSummary.estimatedHours,
        timeType: subTimeSummary.timeType
      });
      if (res && res.success) {
        toast.success(`Set Individual Link Required for ${selectedTaskIds.length} tasks`);
        setSelectedTaskIds([]);
        await fetchProjectAndTasks();
      }
    } catch (err) {
      console.error("Error setting individual link:", err);
      toast.error("Failed to update tasks");
    } finally {
      setIsBulkUpdating(false);
    }
  };

  const handleBulkRemoveLinkRequirement = async () => {
    if (selectedTaskIds.length === 0) return;
    const targetModId = currentModule?.id || moduleId;
    const targetSubId = currentSubmodule?.id || submoduleId;

    const updatedT = (tasks || []).map((t) => {
      const tid = String(t.id || t._id || t.taskId || "");
      if (selectedTaskIds.some((id) => String(id) === tid)) {
        return {
          ...t,
          requireCompletionLink: "No",
          taskGroupId: "",
          groupTitle: ""
        };
      }
      return t;
    });

    const subTimeSummary = calculateSubmoduleTimeFromTasks(updatedT);

    try {
      setIsBulkUpdating(true);
      const res = await updateSubmoduleTasks(projectId, targetModId, targetSubId, {
        tasks: updatedT,
        totalHours: subTimeSummary.totalHours,
        estimatedHours: subTimeSummary.estimatedHours,
        timeType: subTimeSummary.timeType
      });
      if (res && res.success) {
        toast.success(`Removed Link Requirement from ${selectedTaskIds.length} tasks`);
        setSelectedTaskIds([]);
        await fetchProjectAndTasks();
      }
    } catch (err) {
      console.error("Error removing link requirement:", err);
      toast.error("Failed to update tasks");
    } finally {
      setIsBulkUpdating(false);
    }
  };

  // Delete task handler
  const handleDeleteTask = (tId, name) => {
    if (isEmployee && !taskCanEdit) {
      toast.error("You do not have permission to delete tasks for this project");
      return;
    }
    confirm({
      title: "Delete Task",
      message: `Are you sure you want to delete the task "${name}"?`,
      confirmText: "Delete",
      type: "danger",
      onConfirm: async () => {
        const targetModId = currentModule?.id || moduleId;
        const targetSubId = currentSubmodule?.id || submoduleId;

        const updatedT = (tasks || []).filter((t) => String(t.id) !== String(tId));
        const subTimeSummary = calculateSubmoduleTimeFromTasks(updatedT);

        try {
          const res = await updateSubmoduleTasks(projectId, targetModId, targetSubId, {
            tasks: updatedT,
            totalHours: subTimeSummary.totalHours,
            estimatedHours: subTimeSummary.estimatedHours,
            timeType: subTimeSummary.timeType
          });
          if (res.success) {
            toast.success("Task deleted successfully");
            await fetchProjectAndTasks();
          }
        } catch (err) {
          console.error("Error deleting task:", err);
          toast.error("Failed to delete task");
        }
      },
    });
  };

  if (!isLoading && !hasPermission) {
    return (
      <div className="min-h-[400px] flex flex-col items-center justify-center p-8 bg-white rounded-2xl border border-outline-variant/30 text-center shadow-sm my-6">
        <div className="w-16 h-16 rounded-2xl bg-amber-50 border border-amber-200 flex items-center justify-center text-amber-600 mb-4">
          <Icon name="lock" size={32} />
        </div>
        <h2 className="text-headline-sm font-bold text-on-surface mb-2">
          Access Restricted
        </h2>
        <p className="text-body-md text-on-surface-variant max-w-md mb-6">
          You do not have permission to view or manage tasks for this module or sub-module. Only tasks within your assigned modules and sub-modules are accessible.
        </p>
        <button
          type="button"
          onClick={() => navigate(getWorkOrModulesRoute())}
          className="px-6 py-2.5 bg-primary text-white rounded-xl font-bold text-sm hover:brightness-110 active:scale-[0.98] transition-all cursor-pointer shadow-md shadow-primary/20 flex items-center gap-2"
        >
          <Icon name="arrow_back" size={18} />
          {isEmployee ? "Back to My Work" : "Back to Modules"}
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-1.5 text-xs font-semibold text-on-surface-variant/70 mb-1">
            <span
              className="cursor-pointer hover:text-primary transition-colors"
              onClick={() => navigate(getProjectsRoute())}
            >
              {isEmployee ? "My Projects" : "Projects"}
            </span>
            <Icon name="chevron_right" size={12} className="pointer-events-none" />
            {isEmployee ? (
              <>
                <span
                  className="cursor-pointer hover:text-primary transition-colors"
                  onClick={() => navigate(getWorkOrModulesRoute())}
                >
                  My Work
                </span>
                <Icon name="chevron_right" size={12} className="pointer-events-none" />
              </>
            )
            : (
              <>
                <span
                  className="cursor-pointer hover:text-primary transition-colors"
                  onClick={() => navigate(getWorkOrModulesRoute())}
                >
                  Modules
                </span>
                <Icon name="chevron_right" size={12} className="pointer-events-none" />
              </>
            )}
            <span
              className="cursor-pointer hover:text-primary transition-colors"
              onClick={() => navigate(getSubmodulesRoute(currentModule?.id || moduleId))}
            >
              Submodules
            </span>
            <Icon name="chevron_right" size={12} className="pointer-events-none" />
            <span className="text-on-surface font-bold">Tasks</span>
          </div>
          <h2 className="text-headline-lg font-headline-lg text-on-surface">
            Tasks Management
          </h2>
          <p className="text-body-md text-on-surface-variant mt-1">
            {(currentProject?.name || currentProject?.projectName || currentModule?.projectName) && (
              <>
                Project: <span className="font-semibold text-on-surface">{currentProject?.name || currentProject?.projectName || currentModule?.projectName}</span> |{" "}
              </>
            )}
            {(currentModule?.name || currentModule?.moduleName) && (
              <>
                Module: <span className="font-semibold text-on-surface">{currentModule?.name || currentModule?.moduleName}</span> |{" "}
              </>
            )}
            Sub-Module: <span className="font-bold text-primary">"{currentSubmodule?.name || currentSubmodule?.subModule || "Submodule"}"</span>
          </p>
          {(() => {
            const subCorrections = (tasks || []).reduce((sum, t) => sum + (Number(t.correctionCount) || 0), 0);
            const subUpdates = (tasks || []).reduce((sum, t) => sum + (Number(t.updateCount) || 0), 0);
            return (
              <div className="flex items-center gap-2 mt-2 flex-wrap">
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-amber-50 text-amber-700 border border-amber-200">
                  Total Corrections: {subCorrections}
                </span>
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-indigo-50 text-indigo-700 border border-indigo-200">
                  Total Updates: {subUpdates}
                </span>
              </div>
            );
          })()}
        </div>

        <div className="flex items-center gap-2.5 self-stretch sm:self-auto">
          <button
            type="button"
            onClick={() => navigate(getSubmodulesRoute(currentModule?.id || moduleId))}
            className="h-9 px-3.5 border border-outline-variant/30 text-on-surface hover:text-primary hover:border-primary/50 hover:bg-primary/5 rounded-lg font-bold text-xs transition-colors cursor-pointer flex items-center gap-1.5 flex-shrink-0 whitespace-nowrap"
          >
            <Icon name="arrow_back" size={16} />
            Back to Submodules
          </button>
        </div>
      </div>

      {/* Toolbar Flow: [ Search ] [ ADD ] [ reminder time ] [ other filter ] */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2.5">
          {/* 1. Search */}
          <div className="relative w-48 sm:w-56 md:w-60 flex-shrink-0">
            <Icon name="search" size={16} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-on-surface-variant pointer-events-none" />
            <input
              type="text"
              placeholder="Search by Task Name..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full h-9 bg-surface-container-low border border-outline-variant/30 rounded-lg pl-8 pr-7 text-xs text-on-surface placeholder:text-on-surface-variant/70 focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent transition-all"
            />
            {searchTerm && (
              <button
                type="button"
                onClick={() => setSearchTerm("")}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-on-surface-variant hover:text-on-surface cursor-pointer"
              >
                <Icon name="close" size={14} />
              </button>
            )}
          </div>

          {/* 2. ADD */}
          {(!isEmployee || taskCanAdd) && (
            <button
              type="button"
              onClick={openCreateModal}
              className="h-9 px-3.5 bg-primary text-white rounded-lg font-bold text-xs shadow-md shadow-primary/20 hover:scale-[1.02] active:scale-[0.98] transition-all cursor-pointer flex items-center gap-1.5 whitespace-nowrap flex-shrink-0"
            >
              <Icon name="add_circle" size={16} />
              <span>Add Task</span>
            </button>
          )}

          {/* 3. reminder time */}
          {(() => {
            const { isMinutesBased, moduleTotalMinutes, moduleTotalHours, remainingHoursFormatted, remainingMinutes } = getRemainingModuleTime();
            if ((!moduleTotalHours || moduleTotalHours === "0") && (!moduleTotalMinutes || moduleTotalMinutes === 0)) return null;
            const totalStr = isMinutesBased ? `${moduleTotalMinutes} mins` : `${moduleTotalHours} hrs`;
            const remStr = isMinutesBased ? `${remainingMinutes} mins` : `${remainingHoursFormatted} hrs`;
            return (
              <div
                className="h-9 px-2.5 bg-surface-container-low border border-outline-variant/30 rounded-lg text-xs font-semibold text-slate-700 flex items-center gap-1.5 whitespace-nowrap shadow-xs flex-shrink-0"
                title={`Module Total: ${totalStr} | Remaining Time: ${remStr}`}
              >
                <Icon name="schedule" size={14} className="text-primary" />
                <span className="text-slate-900 font-bold">{totalStr}</span>
                <span className="text-slate-300 font-bold mx-0.5">/</span>
                <span className="text-emerald-600 font-bold">
                  {remStr}
                </span>
              </div>
            );
          })()}

          {(!isEmployee || taskCanEdit) && (
            <button
              type="button"
              onClick={() => handleOpenIncreaseModuleModal()}
              className="h-9 px-3 bg-primary/10 hover:bg-primary text-primary hover:text-white rounded-lg font-bold text-xs border border-primary/30 transition-all cursor-pointer shadow-xs flex items-center gap-1.5 active:scale-95 whitespace-nowrap"
              title="Increase module time"
            >
              <Icon name="more_time" size={15} />
              <span>Increase Time</span>
            </button>
          )}
        </div>
      </div>

      {/* Bulk Action Toolbar for Multi-Selected Tasks */}
      {selectedTaskIds.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 p-3 bg-indigo-50/80 border border-indigo-200/80 rounded-xl mb-4 transition-all shadow-xs">
          <div className="flex items-center gap-2">
            <span className="flex items-center justify-center w-6 h-6 rounded-full bg-indigo-600 text-white text-xs font-bold">
              {selectedTaskIds.length}
            </span>
            <span className="text-xs font-bold text-slate-800">
              {selectedTaskIds.length} task{selectedTaskIds.length > 1 ? 's' : ''} selected
            </span>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              disabled={isBulkUpdating}
              onClick={handleBulkSetSharedLink}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-bold shadow-xs transition-colors cursor-pointer disabled:opacity-50"
              title="Group selected tasks: employee completes all and submits 1 updated link on the last task"
            >
              <Icon name="link" size={14} />
              <span>Require 1 Shared Link</span>
            </button>
            <button
              type="button"
              disabled={isBulkUpdating}
              onClick={handleBulkSetIndividualLink}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-purple-600 hover:bg-purple-700 text-white rounded-lg text-xs font-bold shadow-xs transition-colors cursor-pointer disabled:opacity-50"
              title="Require individual completion link for each selected task"
            >
              <Icon name="link" size={14} />
              <span>Individual Link</span>
            </button>
            <button
              type="button"
              disabled={isBulkUpdating}
              onClick={handleBulkRemoveLinkRequirement}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white hover:bg-slate-100 text-slate-700 rounded-lg text-xs font-bold border border-slate-300 transition-colors cursor-pointer disabled:opacity-50"
              title="Remove completion link requirement from selected tasks"
            >
              <Icon name="close" size={14} />
              <span>No Link</span>
            </button>
            <button
              type="button"
              onClick={() => setSelectedTaskIds([])}
              className="px-2.5 py-1.5 text-xs text-slate-500 hover:text-slate-800 font-semibold cursor-pointer"
            >
              Clear
            </button>
          </div>
        </div>
      )}

      {/* Tasks Table */}
      <div className="bg-white rounded-xl shadow-sm border border-outline-variant/30 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[800px]">
            <thead>
              <tr className="bg-surface-container/30 border-b border-outline-variant/20 text-xs font-bold text-on-surface-variant uppercase tracking-wider">
                <th className="py-3.5 px-3 text-center w-[44px]">
                  <input
                    type="checkbox"
                    className="rounded border-outline-variant text-primary focus:ring-primary w-4 h-4 cursor-pointer"
                    checked={filteredTasks.length > 0 && selectedTaskIds.length === filteredTasks.length}
                    onChange={handleSelectAllTasks}
                    title="Select All"
                  />
                </th>
                <th className="py-3.5 px-3 text-xs font-bold text-on-surface-variant uppercase tracking-wider w-[50px]">
                  S.NO.
                </th>
                <th className="py-3.5 px-4 text-xs font-bold text-on-surface-variant uppercase tracking-wider">
                  TASK NAME
                </th>
                <th className="py-3.5 px-4 text-xs font-bold text-on-surface-variant uppercase tracking-wider">
                  DESCRIPTION
                </th>
                <th className="py-3.5 px-4 text-xs font-bold text-on-surface-variant uppercase tracking-wider text-center w-[130px]">
                  TYPE
                </th>
                <th className="py-3.5 px-4 text-xs font-bold text-on-surface-variant uppercase tracking-wider text-center w-[100px]">
                  TASK TIME
                </th>
                <th className="py-3.5 px-4 text-xs font-bold text-on-surface-variant uppercase tracking-wider text-center w-[160px]">
                  ADDED TIME
                </th>
                <th className="py-3.5 px-4 text-xs font-bold text-on-surface-variant uppercase tracking-wider text-center w-[120px]">
                  STATUS
                </th>
                <th className="py-3.5 px-4 text-xs font-bold text-on-surface-variant uppercase tracking-wider text-center w-[150px]">
                  COMPLETED BY
                </th>
                <th className="py-3.5 px-4 text-xs font-bold text-on-surface-variant uppercase tracking-wider text-center w-[110px]">
                  ACTIONS
                </th>
              </tr>
            </thead>

            <tbody className="divide-y divide-outline-variant/20">
              {isLoading ? (
                <TableLoader
                  colSpan={10}
                  message="Loading tasks..."
                  subMessage="Fetching tasks and requirements for this submodule."
                  icon="assignment"
                />
              ) : filteredTasks.length > 0 ? (
                filteredTasks.map((task, index) => {
                  const displayStatus = task.status || "Not Started";
                  let statusColor = "bg-slate-50 text-slate-600 border-slate-200";
                  if (displayStatus === "Completed") {
                    statusColor = "bg-emerald-50 text-emerald-700 border-emerald-200";
                  } else if (displayStatus === "In Progress") {
                    statusColor = "bg-blue-50 text-blue-700 border-blue-200";
                  } else if (displayStatus === "Pending") {
                    statusColor = "bg-orange-50 text-orange-700 border-orange-200";
                  } else if (displayStatus === "On Hold") {
                    statusColor = "bg-amber-50 text-amber-700 border-amber-200";
                  }

                  let typeColor = "bg-slate-50 text-slate-700 border-slate-200";
                  if (task.type === "Feature") {
                    typeColor = "bg-emerald-50 text-emerald-700 border-emerald-200";
                  } else if (task.type === "Bug") {
                    typeColor = "bg-rose-50 text-rose-700 border-rose-200";
                  } else if (task.type === "New Feature") {
                    typeColor = "bg-purple-50 text-purple-700 border-purple-200";
                  } else if (task.type === "Correction") {
                    typeColor = "bg-amber-50 text-amber-700 border-amber-200";
                  }

                  const taskLink = task.linkId
                    ? (currentProject?.urls || []).find((l) => String(l.id || l._id) === String(task.linkId))
                    : null;

                  return (
                    <tr
                      key={task.id}
                      id={`task-row-${task.id}`}
                      className={`transition-all duration-300 ${highlightedTaskId === task.id
                        ? "bg-primary/10 ring-2 ring-primary ring-inset"
                        : "hover:bg-surface-container-lowest/60"
                        }`}
                    >
                      <td className="py-3.5 px-3 text-center w-[44px]">
                        <input
                          type="checkbox"
                          className="rounded border-outline-variant text-primary focus:ring-primary w-4 h-4 cursor-pointer"
                          checked={selectedTaskIds.some(id => String(id) === String(task.id || task._id || task.taskId))}
                          onChange={() => handleToggleSelectTask(task.id || task._id || task.taskId)}
                        />
                      </td>
                      <td className="py-3.5 px-3 text-sm font-semibold text-slate-700 w-[50px]">
                        {index + 1}
                      </td>
                      <td className="py-3.5 px-4 text-sm font-semibold text-on-surface">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-bold text-slate-800">{task.name || task.taskName}</span>
                          {(task.requireCompletionLink === "Grouped" || task.taskGroupId) ? (() => {
                            const countInGroup = (tasks || []).filter(t => (t.taskGroupId && task.taskGroupId && t.taskGroupId === task.taskGroupId) || (!task.taskGroupId && t.requireCompletionLink === "Grouped")).length;
                            return (
                              <span className="px-2 py-0.5 bg-indigo-50 text-indigo-700 rounded-md text-[10px] font-bold border border-indigo-200 inline-flex items-center gap-1 shadow-2xs" title={task.groupTitle || 'Grouped Task'}>
                                <Icon name="link" size={12} />
                                {task.groupTitle ? `${task.groupTitle} (1 Link for ${countInGroup || 'shared'} tasks)` : `1 Shared Link (${countInGroup} tasks)`}
                              </span>
                            );
                          })() : (task.requireCompletionLink === "Yes" || task.requireCompletionLink === "yes") ? (
                            <span className="px-2 py-0.5 bg-purple-50 text-purple-700 rounded-md text-[10px] font-bold border border-purple-200 inline-flex items-center gap-1">
                              <Icon name="link" size={12} />
                              Link Required
                            </span>
                          ) : null}
                          {task.completionLink && (
                            <a
                              href={task.completionLink.startsWith('http') ? task.completionLink : `https://${task.completionLink}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="px-2 py-0.5 bg-emerald-50 text-emerald-700 rounded-md text-[10px] font-bold border border-emerald-200 inline-flex items-center gap-1 hover:underline"
                              title={task.completionLink}
                            >
                              <Icon name="check_circle" size={12} />
                              <span>Link Added</span>
                            </a>
                          )}
                          {task.latestReviewLabel && (
                            <button
                              type="button"
                              onClick={() => !isEmployee && openAdminReviewModal(task)}
                              className={`px-2 py-0.5 rounded-md text-[10px] font-bold border inline-flex items-center gap-1 ${
                                task.adminReviewStatus === "Fixed"
                                  ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                                  : task.adminReviewStatus === "Correction"
                                    ? "bg-amber-50 text-amber-700 border-amber-200"
                                    : "bg-indigo-50 text-indigo-700 border-indigo-200"
                              } ${!isEmployee ? "cursor-pointer hover:brightness-95" : "cursor-default"}`}
                              title={`Corrections: ${task.correctionCount || 0} | Updates: ${task.updateCount || 0}`}
                            >
                              <Icon name="rate_review" size={11} />
                              <span>{task.latestReviewLabel}</span>
                            </button>
                          )}
                        </div>
                        {taskLink && (
                          <a
                            href={taskLink.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-xs text-primary hover:underline font-medium mt-1"
                            title={taskLink.url}
                          >
                            <Icon name="link" size={13} />
                            <span>{taskLink.name || "Link"}</span>
                          </a>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-xs text-slate-600 break-words [word-break:break-word] max-w-[400px]">
                        {(() => {
                          if (!task.description || !task.description.trim()) {
                            return <span>—</span>;
                          }
                          // Extract pure text by stripping <img> tags and HTML tags to keep table rows clean and compact
                          if (/<[a-z][\s\S]*>/i.test(task.description)) {
                            const stripped = task.description
                              .replace(/<img[^>]*>/gi, '') // remove images
                              .replace(/<p>\s*(<br\s*\/?>)?\s*<\/p>/gi, '') // remove empty paragraphs
                              .trim();
                            const plainText = stripped.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();

                            if (plainText) {
                              return <span className="line-clamp-2" title={plainText}>{plainText}</span>;
                            }
                            // If the description only contained an image (no text)
                            return (
                              <span className="inline-flex items-center gap-1 text-[11px] text-blue-600 bg-blue-50 px-2 py-0.5 rounded-md font-medium border border-blue-200">
                                <Icon name="image" size={13} /> Image Attached
                              </span>
                            );
                          }
                          return <span className="line-clamp-2 whitespace-pre-wrap">{task.description}</span>;
                        })()}
                      </td>
                      <td className="py-3.5 px-4 text-center w-[130px]">
                        <span className={`inline-block px-2.5 py-0.5 rounded-full text-xs font-bold border ${typeColor}`}>
                          {task.type || "Feature"}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-center w-[100px]">
                        <span className="inline-flex items-center gap-1 text-xs font-bold text-primary">
                          <Icon name="schedule" size={13} />
                          {formatDisplayTime(task.taskTime || task.totalHours || task.estimatedHours, task.timeType)}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-center w-[160px]">
                        <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-50 border border-slate-200/80 text-slate-700 text-xs font-medium whitespace-nowrap">
                          <Icon name="schedule" size={14} className="text-slate-500" />
                          <span>{formatTaskDateTime(task.creationDate || task.createdAt || task.id)}</span>
                        </div>
                      </td>
                      <td className="py-3.5 px-4 text-center w-[120px]">
                        <span className={`inline-block px-3 py-1 rounded-full text-xs font-bold border ${statusColor}`}>
                          {displayStatus}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-center w-[150px]">
                        {displayStatus === "Completed" || isTaskCompleted(task) ? (
                          (() => {
                            const completedDev = task.completedBy || task.completedByName || "";
                            const devName = completedDev || currentSubmodule?.assignedEmployee || currentSubmodule?.developer || "";
                            return devName ? (
                              <div
                                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-50 border border-emerald-200/80 text-emerald-800 text-xs font-semibold max-w-[140px] mx-auto truncate"
                                title={`Completed by: ${devName}${task.completedAt ? ` on ${formatTaskDateTime(task.completedAt)}` : ''}`}
                              >
                                <Icon name="person" size={13} className="text-emerald-600 flex-shrink-0" />
                                <span className="truncate">{devName}</span>
                              </div>
                            ) : (
                              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-slate-100 text-slate-600 text-xs font-medium border border-slate-200">
                                <Icon name="check_circle" size={12} className="text-slate-400" />
                                <span>Completed</span>
                              </span>
                            );
                          })()
                        ) : task.assignedToName ? (
                          <div
                            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-amber-50 border border-amber-200/80 text-amber-800 text-xs font-semibold max-w-[140px] mx-auto truncate"
                            title={`Re-assigned to: ${task.assignedToName}`}
                          >
                            <Icon name="person" size={13} className="text-amber-600 flex-shrink-0" />
                            <span className="truncate">{task.assignedToName}</span>
                          </div>
                        ) : (
                          <span className="text-slate-400 text-xs font-medium">—</span>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-center w-[120px]">
                        <div className="flex justify-center items-center gap-1.5">
                          {(() => {
                            const taskImgs = task.taskImages?.length ? task.taskImages : (task.taskImage ? [task.taskImage] : []);
                            const hasDesc = Boolean(task.description && task.description.trim());
                            const hasEmbeddedImg = Boolean(task.description && /<img[^>]+src=/i.test(task.description));
                            const hasAnyDetails = hasDesc || taskImgs.length > 0;
                            if (!hasAnyDetails) return null;

                            return (
                              <button
                                type="button"
                                onClick={() => handleOpenImageViewModal(taskImgs, task.name, task.description, task)}
                                className="p-1.5 text-sky-600 hover:text-sky-800 hover:bg-sky-50 rounded-lg transition-colors cursor-pointer flex items-center justify-center relative group"
                                title="View Task Images & Details"
                              >
                                <Icon name="visibility" size={16} />
                                {(taskImgs.length > 0 || hasEmbeddedImg) && (
                                  <span className="absolute -top-1 -right-1 w-2 h-2 rounded-full bg-blue-500"></span>
                                )}
                              </button>
                            );
                          })()}
                          {!isEmployee && (
                            <button
                              type="button"
                              onClick={() => openAdminReviewModal(task)}
                              className="p-1.5 text-amber-600 hover:text-amber-800 hover:bg-amber-50 rounded-lg transition-colors cursor-pointer flex items-center justify-center"
                              title="Admin Review (Fixed / Correction / Updates)"
                            >
                              <Icon name="rate_review" size={16} />
                            </button>
                          )}
                          {(!isEmployee || taskCanEdit) && (
                            <>
                              {!isTaskCompleted(task) && (
                                <button
                                  onClick={() => openEditModal(task)}
                                  className="p-1.5 text-on-secondary-container hover:text-primary hover:bg-surface-container rounded-lg transition-colors cursor-pointer flex items-center justify-center"
                                  title="Edit Task"
                                >
                                  <Icon name="edit" size={16} />
                                </button>
                              )}
                              <button
                                onClick={() => handleDeleteTask(task.id, task.name)}
                                className="p-1.5 text-error hover:bg-error/10 rounded-lg transition-colors cursor-pointer flex items-center justify-center"
                                title="Delete Task"
                              >
                                <Icon name="delete" size={16} />
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td colSpan="10" className="py-12 text-center text-sm text-on-surface-variant font-medium">
                    No tasks found. Click "Add Task" to start.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Task Modal (Create / Edit Task Popup) */}
      {isTaskModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          {/* Backdrop */}
          <div
            className="fixed inset-0 bg-black/50 backdrop-blur-xs transition-opacity"
            onClick={closeModal}
          />

          {/* Modal Container */}
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-[650px] relative z-10 border border-slate-200 flex flex-col max-h-[92vh] overflow-hidden animate-toast-in">
            {/* Header */}
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between bg-gradient-to-r from-primary/5 via-slate-50 to-transparent rounded-t-2xl flex-shrink-0">
              <div className="flex items-center gap-3 flex-wrap">
                <div className="w-10 h-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center">
                  <Icon name={editingTask ? "edit" : "add_task"} size={22} />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-800">
                    {editingTask ? `Edit Task: ${editingTask.name}` : "Create New Task"}
                  </h3>
                  <div className="flex items-center gap-2 mt-1">
                    <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-primary/10 text-primary border border-primary/20">
                      Module: {currentModule?.name || "—"}
                    </span>
                    <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                      Submodule: {currentSubmodule?.name || currentSubmodule?.subModule || "—"}
                    </span>
                    {(() => {
                      const { moduleTotalHours, remainingHoursFormatted } = getRemainingModuleTime(editingTask?.id);
                      if (!moduleTotalHours || moduleTotalHours === "0") return null;
                      return (
                        <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-blue-50 text-blue-700 border border-blue-200">
                          Module Avail: {remainingHoursFormatted} hrs
                        </span>
                      );
                    })()}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={closeModal}
                className="p-2 rounded-xl text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors cursor-pointer"
                title="Close"
              >
                <Icon name="close" size={20} />
              </button>
            </div>

            {/* Modal Form */}
            <form onSubmit={handleSubmitTask} className="flex-1 flex flex-col min-h-0 overflow-hidden">
              <div className="p-6 overflow-y-auto space-y-4 flex-1">
                {/* 1. Task Name with Template / Manual toggle */}
                <div>
                  <div className="flex items-center justify-between mb-1.5 h-6">
                    <label className="text-[11px] font-bold uppercase tracking-wider text-slate-700 block" htmlFor="modalTaskName">
                      Task Name <span className="text-red-500">*</span>
                    </label>
                    {!editingTask && (
                      <div className="flex items-center gap-1 bg-slate-100 p-0.5 rounded-lg text-[10px]">
                        <button
                          type="button"
                          onClick={() => {
                            setTaskSelectionMode("prepared");
                            setTaskName("");
                            setDescription("");
                          }}
                          className={`px-2 py-0.5 font-bold rounded transition-all cursor-pointer ${taskSelectionMode === "prepared"
                            ? "bg-white text-primary shadow-xs"
                            : "text-slate-600 hover:text-slate-900"
                            }`}
                        >
                          Template
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setTaskSelectionMode("manual");
                            setTaskName("");
                            setDescription("");
                          }}
                          className={`px-2 py-0.5 font-bold rounded transition-all cursor-pointer ${taskSelectionMode === "manual"
                            ? "bg-white text-primary shadow-xs"
                            : "text-slate-600 hover:text-slate-900"
                            }`}
                        >
                          Manual
                        </button>
                      </div>
                    )}
                  </div>

                  {!editingTask && taskSelectionMode === "prepared" ? (
                    <SearchableSelect
                      id="modalPrepTaskSelect"
                      value={taskName}
                      onChange={handlePrepTaskChange}
                      options={preparedTasks}
                      placeholder="Search or select task template..."
                    />
                  ) : (
                    <input
                      id="modalTaskName"
                      type="text"
                      value={taskName}
                      onChange={(e) => setTaskName(e.target.value)}
                      className="w-full h-11 px-3.5 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 font-medium focus:outline-none focus:ring-2 focus:ring-primary/40 focus:border-primary transition-all text-sm"
                      placeholder="e.g. Integrate payment gateways"
                      required
                    />
                  )}
                </div>

                {/* 2. Task Type & Task Time in 2 columns */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {/* Task Type */}
                  <div>
                    <div className="flex items-center justify-between mb-1.5 h-6">
                      <label className="text-[11px] font-bold uppercase tracking-wider text-slate-700 block" htmlFor="modalTaskType">
                        Task Type
                      </label>
                    </div>
                    <SearchableSelect
                      id="modalTaskType"
                      value={type}
                      onChange={setType}
                      options={["Feature", "Updates", "Bug", "New Feature", "Correction"]}
                      placeholder="Select type..."
                    />
                  </div>

                  {/* Task Time */}
                  <div>
                    <div className="flex items-center justify-between mb-1.5 min-h-[26px]">
                      <div className="flex items-center gap-2">
                        <label className="text-[11px] font-bold uppercase tracking-wider text-slate-700 block" htmlFor="modalTaskTime">
                          Task Time ({taskTimeUnit === "Minutes" ? "mins" : "hrs"}) <span className="text-red-500">*</span>
                        </label>
                        {(() => {
                          const { moduleTotalHours, remainingHoursFormatted, remainingMinutes } = getRemainingModuleTime(editingTask?.id);
                          if (!moduleTotalHours || moduleTotalHours === "0") return null;
                          return (
                            <span className="text-[10px] font-bold text-blue-600 bg-blue-50 px-1.5 py-0.5 rounded border border-blue-200">
                              Max avail: {taskTimeUnit === "Minutes" ? `${remainingMinutes}m` : `${remainingHoursFormatted}h`}
                            </span>
                          );
                        })()}
                      </div>
                      <div className="flex items-center gap-2">
                        {(!isEmployee || taskCanEdit) && (
                          <button
                            type="button"
                            onClick={() => handleOpenIncreaseModuleModal()}
                            className="text-[10px] font-bold px-2 py-0.5 rounded bg-primary/10 hover:bg-primary text-primary hover:text-white border border-primary/30 transition-all cursor-pointer shadow-xs"
                            title="Increase module time"
                          >
                            Increase Time
                          </button>
                        )}
                        <div className="flex items-center gap-0.5 bg-slate-100 p-0.5 rounded-lg text-[10px]">
                          <button
                            type="button"
                            onClick={() => setTaskTimeUnit("Hours")}
                            className={`px-2 py-0.5 font-bold rounded transition-all cursor-pointer ${taskTimeUnit === "Hours"
                              ? "bg-white text-primary shadow-xs"
                              : "text-slate-600 hover:text-slate-900"
                              }`}
                            title="Hours (h)"
                          >
                            h
                          </button>
                          <span className="text-slate-300 text-[10px] font-bold">/</span>
                          <button
                            type="button"
                            onClick={() => setTaskTimeUnit("Minutes")}
                            className={`px-2 py-0.5 font-bold rounded transition-all cursor-pointer ${taskTimeUnit === "Minutes"
                              ? "bg-white text-primary shadow-xs"
                              : "text-slate-600 hover:text-slate-900"
                              }`}
                            title="Minutes (M)"
                          >
                            M
                          </button>
                        </div>
                      </div>
                    </div>
                    {(() => {
                      const inputVal = taskTime ? validateTimeInput(taskTime, taskTimeUnit) : { isValid: true, error: null };
                      return (
                        <>
                          <div className="relative">
                            <input
                              id="modalTaskTime"
                              type="text"
                              value={taskTime}
                              onChange={(e) => setTaskTime(e.target.value.replace(/[^0-9.]/g, ''))}
                              className={`w-full h-11 pl-3.5 pr-12 bg-slate-50 border rounded-xl text-slate-800 font-medium focus:outline-none transition-all text-sm ${
                                !inputVal.isValid
                                  ? "border-rose-500 focus:ring-2 focus:ring-rose-500 bg-rose-50/20"
                                  : "border-slate-200 focus:ring-2 focus:ring-primary/40 focus:border-primary"
                              }`}
                              placeholder={taskTimeUnit === "Minutes" ? "e.g. 30" : "e.g. 2 or 1.30"}
                              required
                            />
                            <span className="absolute right-3.5 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400 pointer-events-none uppercase">
                              {taskTimeUnit === "Minutes" ? "min" : "hr"}
                            </span>
                          </div>
                          {!inputVal.isValid && (
                            <div className="text-[11px] text-rose-600 font-semibold mt-1">
                              {inputVal.error}
                            </div>
                          )}
                        </>
                      );
                    })()}
                  </div>
                </div>

                {/* 3. Reference Link */}
                <div>
                  <div className="flex items-center justify-between mb-1.5 h-6">
                    <label className="text-[11px] font-bold uppercase tracking-wider text-slate-700 block" htmlFor="modalTaskLink">
                      Reference Link <span className="text-xs font-normal text-slate-400 normal-case">(Optional)</span>
                    </label>
                  </div>
                  <select
                    id="modalTaskLink"
                    value={selectedLinkId}
                    onChange={(e) => setSelectedLinkId(e.target.value)}
                    className="w-full h-11 px-3.5 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 font-medium focus:outline-none focus:ring-2 focus:ring-primary/40 focus:border-primary transition-all text-sm cursor-pointer"
                  >
                    <option value="">-- Reference Link (Optional) --</option>
                    {(currentProject?.urls || []).map((link, idx) => (
                      <option key={link.id || idx} value={link.id || link._id}>
                        {link.name} ({link.url})
                      </option>
                    ))}
                  </select>
                </div>

                {/* 4. Require Completion Link */}
                <div>
                  <div className="flex items-center justify-between mb-1.5 h-6">
                    <label className="text-[11px] font-bold uppercase tracking-wider text-slate-700 block">
                      Require Completion Link? <span className="text-red-500">*</span>
                    </label>
                  </div>
                  <div className="flex items-center gap-5 h-11 px-4 bg-slate-50 border border-slate-200 rounded-xl flex-wrap">
                    <label className="flex items-center gap-2 text-xs font-bold text-slate-700 cursor-pointer">
                      <input
                        type="radio"
                        name="modalRequireCompletionLink"
                        value="Yes"
                        checked={requireCompletionLink === "Yes"}
                        onChange={(e) => setRequireCompletionLink(e.target.value)}
                        className="accent-primary w-4 h-4 cursor-pointer"
                      />
                      <span>Yes</span>
                    </label>
                    <label className="flex items-center gap-2 text-xs font-bold text-slate-700 cursor-pointer">
                      <input
                        type="radio"
                        name="modalRequireCompletionLink"
                        value="No"
                        checked={requireCompletionLink === "No" || !requireCompletionLink}
                        onChange={(e) => setRequireCompletionLink(e.target.value)}
                        className="accent-primary w-4 h-4 cursor-pointer"
                      />
                      <span>No</span>
                    </label>
                    {requireCompletionLink === "Grouped" && (
                      <label className="flex items-center gap-2 text-xs font-bold text-indigo-700 cursor-pointer" title="Part of a multi-task group with shared link">
                        <input
                          type="radio"
                          name="modalRequireCompletionLink"
                          value="Grouped"
                          checked={true}
                          readOnly
                          className="accent-indigo-600 w-4 h-4 cursor-pointer"
                        />
                        <span>Grouped ({editingTask?.groupTitle || 'Shared Link'})</span>
                      </label>
                    )}
                  </div>
                </div>

                {/* 5. Description & Task Images (Ctrl+V paste & + Add supported) */}
                <div onPaste={handlePasteImage}>
                  <div className="flex items-center justify-between mb-1.5 h-6">
                    <div className="flex items-center gap-2">
                      <label className="text-[11px] font-bold uppercase tracking-wider text-slate-700 block" htmlFor="modalTaskDesc">
                        {descMode === "text" ? (
                          <>Description <span className="text-xs font-normal text-slate-400 normal-case">(Optional)</span></>
                        ) : (
                          <>Upload Image <span className="text-xs font-normal text-slate-400 normal-case">(Ctrl+V or + Add)</span></>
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
                          setDescription((prev) => stripHtmlToText(prev));
                          setDescMode("text");
                        }}
                        className={`px-2 py-0.5 rounded-md text-xs font-bold transition-all flex items-center gap-1 cursor-pointer ${descMode === "text"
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
                          setDescription((prev) => textToHtml(prev, taskImages));
                          setDescMode("image");
                        }}
                        className={`px-2 py-0.5 rounded-md text-xs font-bold transition-all flex items-center gap-1 cursor-pointer ${descMode === "image"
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
                      id="modalTaskDesc"
                      value={description}
                      onChange={(e) => setDescription(e.target.value)}
                      rows={5}
                      className="w-full p-3.5 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 font-medium focus:outline-none focus:ring-2 focus:ring-primary/40 focus:border-primary transition-all text-sm resize-none"
                      placeholder="Provide task description... (Ctrl+V to paste images)"
                    />
                  ) : (
                    <div className="w-full flex-1 min-h-[220px] flex flex-col">
                      <RechtextEditor
                        value={description}
                        onChange={setDescription}
                        placeholder="Add task description with images... (Click Image tool icon or press Ctrl+V to insert images)"
                        minHeight={220}
                        onImageUploaded={(url) => setTaskImages((prev) => (prev.includes(url) ? prev : [...prev, url]))}
                      />
                    </div>
                  )}
                </div>
              </div>

              {/* Modal Footer */}
              <div className="px-6 py-4 border-t border-slate-100 flex items-center justify-end gap-3 bg-slate-50/50 rounded-b-2xl flex-shrink-0">
                <button
                  type="button"
                  onClick={closeModal}
                  className="px-5 py-2.5 border border-slate-200 text-slate-600 hover:bg-slate-100 rounded-xl font-bold text-sm transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSavingTask}
                  className="px-6 py-2.5 bg-primary text-white rounded-xl font-bold text-sm hover:brightness-110 active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed transition-all cursor-pointer shadow-md shadow-primary/20 flex items-center gap-2"
                >
                  <Icon name={editingTask ? "save" : "add"} size={18} />
                  {isSavingTask ? "Saving..." : (editingTask ? "Update Task" : "Add Task")}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Task Details View-Only Modal */}
      {viewingTask && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="fixed inset-0 bg-black/50 backdrop-blur-xs transition-opacity"
            onClick={() => setViewingTask(null)}
          />
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-[600px] relative z-10 border border-slate-200 flex flex-col max-h-[90vh] overflow-hidden animate-toast-in">
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between bg-gradient-to-r from-sky-500/10 via-primary/5 to-transparent rounded-t-2xl flex-shrink-0">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-sky-50 text-sky-600 flex items-center justify-center border border-sky-100">
                  <Icon name="visibility" size={22} />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-800">Task Details</h3>
                  <div className="flex items-center gap-2 mt-0.5">
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-sky-50 text-sky-700 border border-sky-200">
                      View Only
                    </span>
                    <span className="text-[10px] font-bold text-slate-500">
                      Submodule: {currentSubmodule?.name || currentSubmodule?.subModule || "—"}
                    </span>
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setViewingTask(null)}
                className="p-2 rounded-xl text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors cursor-pointer"
                title="Close"
              >
                <Icon name="close" size={20} />
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-4 flex-1">
              <div>
                <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500 block mb-1">
                  Task Name
                </label>
                <div className="text-sm font-bold text-slate-800 p-3 bg-slate-50 border border-slate-200/80 rounded-xl">
                  {viewingTask.name || "Untitled Task"}
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                <div>
                  <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500 block mb-1">
                    Type
                  </label>
                  <div className="p-2.5 bg-slate-50 border border-slate-200/80 rounded-xl">
                    <span className="inline-block px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                      {viewingTask.type || "Feature"}
                    </span>
                  </div>
                </div>

                <div>
                  <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500 block mb-1">
                    Status
                  </label>
                  <div className="p-2.5 bg-slate-50 border border-slate-200/80 rounded-xl">
                    <span className="inline-block px-2.5 py-0.5 rounded-full text-xs font-bold bg-slate-100 text-slate-700 border border-slate-200">
                      {viewingTask.status || "Not Started"}
                    </span>
                  </div>
                </div>

                <div>
                  <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500 block mb-1">
                    Task Time
                  </label>
                  <div className="p-2.5 bg-slate-50 border border-slate-200/80 rounded-xl text-xs font-bold text-primary flex items-center gap-1">
                    <Icon name="schedule" size={14} />
                    <span>
                      {formatDisplayTime(viewingTask.taskTime || viewingTask.totalHours || viewingTask.estimatedHours, viewingTask.timeType)}
                    </span>
                  </div>
                </div>
              </div>

              <div>
                <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500 block mb-1">
                  Added Time
                </label>
                <div className="text-xs font-medium text-slate-700 p-2.5 bg-slate-50 border border-slate-200/80 rounded-xl flex items-center gap-1.5">
                  <Icon name="schedule" size={14} className="text-slate-400" />
                  <span>{formatTaskDateTime(viewingTask.creationDate || viewingTask.createdAt || viewingTask.id)}</span>
                </div>
              </div>

              {(viewingTask.status === "Completed" || isTaskCompleted(viewingTask)) && (
                <div>
                  <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500 block mb-1">
                    Completed By
                  </label>
                  <div className="text-xs font-semibold text-emerald-800 p-2.5 bg-emerald-50 border border-emerald-200/80 rounded-xl flex items-center gap-1.5">
                    <Icon name="person" size={14} className="text-emerald-600" />
                    <span>{viewingTask.completedBy || viewingTask.completedByName || currentSubmodule?.assignedEmployee || currentSubmodule?.developer || "—"}</span>
                    {viewingTask.completedAt && (
                      <span className="text-[11px] text-emerald-600 font-normal ml-auto">
                        {formatTaskDateTime(viewingTask.completedAt)}
                      </span>
                    )}
                  </div>
                </div>
              )}

              <div>
                <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500 block mb-1">
                  Description
                </label>
                <div className="text-xs text-slate-700 leading-relaxed p-3.5 bg-slate-50 border border-slate-200/80 rounded-xl whitespace-pre-wrap min-h-[70px]">
                  {/<[a-z][\s\S]*>/i.test(viewingTask.description) ? (
                    <div className="prose max-w-none text-xs text-slate-700 leading-relaxed" dangerouslySetInnerHTML={{ __html: viewingTask.description }} />
                  ) : (
                    viewingTask.description || "No description provided."
                  )}
                </div>
              </div>

              {(() => {
                const taskLink = viewingTask.linkId
                  ? (currentProject?.urls || []).find((l) => String(l.id || l._id) === String(viewingTask.linkId))
                  : null;
                if (!taskLink) return null;
                return (
                  <div>
                    <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500 block mb-1">
                      Attached Link
                    </label>
                    <a
                      href={taskLink.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 text-xs text-primary hover:underline font-semibold p-2.5 bg-primary/5 border border-primary/20 rounded-xl w-full"
                    >
                      <Icon name="link" size={14} />
                      <span className="truncate">{taskLink.name ? `${taskLink.name} (${taskLink.url})` : taskLink.url}</span>
                      <Icon name="open_in_new" size={12} className="ml-auto" />
                    </a>
                  </div>
                );
              })()}
            </div>

            <div className="px-6 py-4 bg-slate-50 border-t border-slate-100 flex justify-end">
              <button
                type="button"
                onClick={() => setViewingTask(null)}
                className="px-5 py-2 bg-slate-200 hover:bg-slate-300 text-slate-700 rounded-xl font-bold text-xs transition-colors cursor-pointer"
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
                    {viewingTaskData && (viewingTaskData.status === "Completed" || isTaskCompleted(viewingTaskData)) && (
                      <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-800 bg-emerald-50 px-2.5 py-0.5 rounded-full border border-emerald-200">
                        <Icon name="person" size={13} className="text-emerald-600" />
                        <span>Completed by: {viewingTaskData.completedBy || viewingTaskData.completedByName || currentSubmodule?.assignedEmployee || currentSubmodule?.developer || "Developer"}</span>
                        {viewingTaskData.completedAt && (
                          <span className="text-emerald-600/70 font-normal">
                            ({formatTaskDateTime(viewingTaskData.completedAt)})
                          </span>
                        )}
                      </span>
                    )}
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

              {/* Right Column: Description text */}
              <div
                className={`flex-1 flex flex-col min-h-0 overflow-y-auto p-6 bg-white ${viewingImages.length === 0 ? "w-full" : ""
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

      {/* Admin Review Modal (Fixed / Correction / Updates) */}
      {reviewModalTask && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="fixed inset-0 bg-black/50 backdrop-blur-xs transition-opacity"
            onClick={() => !isSavingReview && setReviewModalTask(null)}
          />
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-[540px] relative z-10 border border-slate-200 flex flex-col max-h-[90vh] overflow-hidden animate-toast-in">
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between bg-gradient-to-r from-amber-500/10 via-primary/5 to-transparent">
              <div>
                <h3 className="text-base font-bold text-slate-800">Admin Task Review</h3>
                <p className="text-xs text-slate-500 mt-0.5 font-medium truncate max-w-[380px]">
                  {reviewModalTask.name || reviewModalTask.taskName}
                </p>
              </div>
              <button
                type="button"
                onClick={() => !isSavingReview && setReviewModalTask(null)}
                className="p-2 rounded-xl text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors cursor-pointer"
              >
                <Icon name="close" size={20} />
              </button>
            </div>

            <form onSubmit={handleSaveAdminReview} className="p-6 overflow-y-auto space-y-4">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="px-2.5 py-1 rounded-lg text-xs font-bold bg-amber-50 text-amber-700 border border-amber-200">
                  Corrections: {reviewModalTask.correctionCount || 0}
                </span>
                <span className="px-2.5 py-1 rounded-lg text-xs font-bold bg-indigo-50 text-indigo-700 border border-indigo-200">
                  Updates: {reviewModalTask.updateCount || 0}
                </span>
                {reviewModalTask.latestReviewLabel && (
                  <span className="px-2.5 py-1 rounded-lg text-xs font-bold bg-slate-100 text-slate-700 border border-slate-200">
                    Latest: {reviewModalTask.latestReviewLabel}
                  </span>
                )}
              </div>

              <div>
                <label className="text-[11px] font-bold uppercase tracking-wider text-slate-700 block mb-2">
                  Select Status
                </label>
                <div className="grid grid-cols-3 gap-2.5">
                  {["Fixed", "Correction", "Updates"].map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setReviewCategory(cat)}
                      className={`py-2.5 px-3 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                        reviewCategory === cat
                          ? cat === "Fixed"
                            ? "bg-emerald-600 text-white border-emerald-600 shadow-sm"
                            : cat === "Correction"
                              ? "bg-amber-500 text-white border-amber-500 shadow-sm"
                              : "bg-indigo-600 text-white border-indigo-600 shadow-sm"
                          : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100"
                      }`}
                    >
                      {cat}
                    </button>
                  ))}
                </div>
                <p className="text-[11px] text-slate-500 font-medium mt-1.5">
                  Will be saved as:{" "}
                  <strong className="text-slate-800">
                    {reviewCategory === "Correction"
                      ? `Correction${(Number(reviewModalTask.correctionCount) || 0) + 1}`
                      : reviewCategory === "Updates"
                        ? `Updates${(Number(reviewModalTask.updateCount) || 0) + 1}`
                        : "Fixed"}
                  </strong>
                </p>
                {(reviewCategory === "Correction" || reviewCategory === "Updates") && (
                  <p className="text-[11px] text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1.5 mt-2 font-semibold">
                    Task will move back to <strong>Pending (Uncompleted)</strong> and be assigned to{" "}
                    <strong>
                      {reviewModalTask.completedBy ||
                        reviewModalTask.completedByName ||
                        reviewModalTask.assignedToName ||
                        currentSubmodule?.assignedEmployee ||
                        currentSubmodule?.developer ||
                        "Assigned Employee"}
                    </strong>.
                  </p>
                )}
              </div>

              <div>
                <label className="text-[11px] font-bold uppercase tracking-wider text-slate-700 block mb-1.5">
                  Details / Notes
                </label>
                <textarea
                  value={reviewDetails}
                  onChange={(e) => setReviewDetails(e.target.value)}
                  rows={3}
                  placeholder="Enter correction or update details..."
                  className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-primary/40 focus:border-primary resize-none"
                />
              </div>

              {Array.isArray(reviewModalTask.reviewHistory) && reviewModalTask.reviewHistory.length > 0 && (
                <div>
                  <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500 block mb-2">
                    Review History
                  </label>
                  <div className="space-y-2 max-h-40 overflow-y-auto pr-1">
                    {[...reviewModalTask.reviewHistory].reverse().map((item, idx) => (
                      <div key={item._id || idx} className="p-2.5 rounded-xl bg-slate-50 border border-slate-200/80 text-xs">
                        <div className="flex items-center justify-between gap-2 mb-1">
                          <span className="font-bold text-slate-800">{item.label}</span>
                          <span className="text-[10px] text-slate-500">
                            {item.updatedBy || "Admin"} • {item.updatedAt ? formatTaskDateTime(item.updatedAt) : ""}
                          </span>
                        </div>
                        {item.details && <p className="text-slate-600 whitespace-pre-wrap">{item.details}</p>}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setReviewModalTask(null)}
                  disabled={isSavingReview}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 hover:bg-slate-100 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSavingReview}
                  className="px-5 py-2 rounded-xl bg-primary text-white text-xs font-bold hover:brightness-110 disabled:opacity-50 cursor-pointer"
                >
                  {isSavingReview ? "Saving..." : "Save Review"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Time Increase / Estimation Popup (Supports Case 2 and Case 3) */}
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
            isEmployee={isEmployee}
            moduleName={currentModule?.name || currentModule?.moduleName || "Module"}
            currentModuleHours={currentModuleHours}
            moduleRemainingHours={moduleRemainingTime}
            newModuleHours={newModuleHoursInput}
            onNewModuleHoursChange={setNewModuleHoursInput}
            maxAvailableForModule={maxAvailableForModule}
            projectName={currentProject?.projectName || currentProject?.name || "Project"}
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
            canEdit={!isEmployee || taskCanEdit}
            onGoToProject={handleGoToProject}
          />
        );
      })()}
    </div>
  );
};

export default TaskManage;
