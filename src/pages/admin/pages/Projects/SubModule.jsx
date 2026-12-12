import Icon from '../../../../components/Icon';
import { TableLoader } from '../../../../components/Loader';
import React, { useState, useEffect, useMemo } from "react";
import EmployeeName from '../../../../components/EmployeeName';

import { useLocation, useNavigate, useParams } from "react-router-dom";

import { useToast } from "../../../../context/ToastContext";

import { useConfirmation } from "../../../../context/ConfirmationContext";

import DateRangePicker from "../../../../components/DateRangePicker";

import { formatDisplayDate, formatDateOnly } from "../../../../utils/dateFormatter";
import { getProjectById, updateProject, updateProjectModule, getProjectModuleDetails, updateProjectModuleSubmodules, mapProjectToFrontend, mapProjectToBackend, calculateTotalHoursFromDates, calculateExtendedEndDate, calculateRemainingModuleHours, validateSubmoduleDates, validateSubmoduleHours, calculateRemainingSubmoduleHours, formatDecimalHoursToHHMM, calculateSubmoduleTimeFromTasks, formatDisplayHours, getCreationTime, uploadTaskImage } from "../../../../api/projectService";
import { broadcastProjectUpdate, subscribeProjectUpdate } from "../../../../utils/projectSync";

import { getHolidays } from "../../../../api/holidayService";

import { getEmployees } from "../../../../api/employeeService";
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
  dropdownClassName = "max-h-60",
  isMulti = false,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [search, setSearch] = useState("");
  const containerRef = React.useRef(null);

  const selectedItems = isMulti && value
    ? value.split(',').map(s => s.trim()).filter(Boolean)
    : [];

  // Sync search input with value when dropdown is closed (only for single select)
  useEffect(() => {
    if (!isOpen) {
      setSearch(isMulti ? "" : (value || ""));
    }
  }, [value, isOpen, isMulti]);

  // Click outside listener
  useEffect(() => {
    const handleClickOutside = (event) => {
      if (containerRef.current && !containerRef.current.contains(event.target)) {
        setIsOpen(false);
        setSearch(isMulti ? "" : (value || ""));
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [value, isMulti]);

  const filteredOptions = (Array.isArray(options) ? options : []).filter(option => {
    const text = typeof option === 'object' ? option.name : option;
    if (!search || search === value) return true;
    return text.toLowerCase().includes(search.toLowerCase());
  });

  const handleSelect = (option) => {
    const val = typeof option === 'object' ? option.name : option;
    if (isMulti) {
      let currentValues = value ? value.split(',').map(s => s.trim()).filter(Boolean) : [];
      if (currentValues.includes(val)) {
        currentValues = currentValues.filter(v => v !== val);
      } else {
        currentValues.push(val);
      }
      const newVal = currentValues.join(', ');
      onChange(newVal);
      setSearch("");
      setIsOpen(false);
    } else {
      onChange(val);
      setSearch(val);
      setIsOpen(false);
    }
  };

  const handleInputChange = (e) => {
    const val = e.target.value;
    setSearch(val);
    setIsOpen(true);
  };

  const handleFocus = () => {
    setIsOpen(true);
    setSearch("");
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
          const text = typeof opt === 'object' ? opt.name : opt;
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
      setSearch(isMulti ? "" : (value || ""));
      setHighlightedIndex(-1);
    }
  };

  return (
    <div ref={containerRef} className={`relative ${className}`}>
      {isMulti && selectedItems.length > 0 && (
        <div className="flex flex-wrap gap-1.5 mb-2 p-1 border border-outline-variant/10 rounded-lg bg-surface-container-lowest">
          {selectedItems.map((item, index) => (
            <span key={index} className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-bold bg-primary/10 text-primary border border-primary/20">
              {item}
              <button
                type="button"
                onClick={() => {
                  const newVal = selectedItems.filter(i => i !== item).join(', ');
                  onChange(newVal);
                }}
                className="hover:bg-primary/20 rounded-full p-0.5 inline-flex items-center justify-center cursor-pointer transition-colors"
              >
                <Icon name="close" size={12} className="text-primary font-bold" />
              </button>
            </span>
          ))}
        </div>
      )}
      <div className="relative">
        <input
          id={id}
          type="text"
          value={search}
          onChange={handleInputChange}
          onFocus={handleFocus}
          onKeyDown={handleKeyDown}
          placeholder={placeholder}
          className="w-full px-3 py-2 bg-surface-container-low border border-outline-variant/30 rounded-lg text-on-surface font-medium focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent transition-all text-sm pr-10 cursor-text"
          autoComplete="off"
        />
        <button
          type="button"
          onClick={() => setIsOpen(!isOpen)}
          className="absolute right-2 top-1/2 -translate-y-1/2 text-on-surface-variant hover:text-on-surface cursor-pointer flex items-center justify-center p-1 rounded-full hover:bg-surface-container transition-colors"
        >
          <Icon name="keyboard_arrow_down" size={20} className="transition-transform duration-200" style={{ transform: isOpen ? 'rotate(180deg)' : 'none' }} />
        </button>
      </div>

      {isOpen && (
        <div className={`absolute z-50 w-full mt-1 bg-white border border-outline-variant/30 rounded-lg shadow-lg overflow-y-auto scrollbar-thin py-1 ${dropdownClassName}`}>
          {filteredOptions.length > 0 ? (
            <>
              {filteredOptions.map((option, idx) => {
                const text = typeof option === 'object' ? option.name : option;
                const isSelected = isMulti
                  ? (value ? value.split(',').map(s => s.trim()).includes(text) : false)
                  : text === value;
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

const SubModule = () => {
  const toast = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const confirm = useConfirmation();
  const { projectId, moduleId } = useParams();

  // Data lists
  const [projects, setProjects] = useState([]);
  const [submodules, setSubmodules] = useState([]);
  const [currentModule, setCurrentModule] = useState(null);
  const [currentProject, setCurrentProject] = useState(null);
  const [isLoading, setIsLoading] = useState(true);

  // Modals State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingSubModule, setEditingSubModule] = useState(null);

  // Increase Module / Project Hours Modal State
  const [isIncreaseModuleModalOpen, setIsIncreaseModuleModalOpen] = useState(false);
  const [newModuleHoursInput, setNewModuleHoursInput] = useState("");
  const [projectModalAddHours, setProjectModalAddHours] = useState("8");
  const [projectExtensionReason, setProjectExtensionReason] = useState("");
  const [projectCustomReason, setProjectCustomReason] = useState("");
  const [isSavingModuleHours, setIsSavingModuleHours] = useState(false);

  // Expandable Description State
  const [expandedSubmodules, setExpandedSubmodules] = useState({});

  const toggleExpandSubmodule = (subId) => {
    setExpandedSubmodules((prev) => ({
      ...prev,
      [subId]: !prev[subId],
    }));
  };



  // Form State for Submodule
  const [subName, setSubName] = useState("");
  const [description, setDescription] = useState("");
  const [status, setStatus] = useState("Not Started");
  const [timeType, setTimeType] = useState("Hours");
  const [estimatedStartDate, setEstimatedStartDate] = useState("");
  const [estimatedEndDate, setEstimatedEndDate] = useState("");
  const [totalHours, setTotalHours] = useState("");
  const [allEmployees, setAllEmployees] = useState([]);
  const [selectedDev, setSelectedDev] = useState("");
  const [selectedLinkId, setSelectedLinkId] = useState("");
  const [linkUrl, setLinkUrl] = useState("");
  const [requireCompletionLink, setRequireCompletionLink] = useState("No");

  // Dynamic tasks state for Sub-Module creation & editing
  const createDefaultModalTask = () => ({
    id: Date.now() + Math.floor(Math.random() * 1000),
    taskName: "",
    taskTime: "",
    timeType: "Hours",
    type: "Feature",
    description: "",
    taskImage: "",
    taskImages: [],
  });

  const [modalTasks, setModalTasks] = useState([createDefaultModalTask()]);

  // Description Mode State: 'text' or 'image'
  const [descMode, setDescMode] = useState("text");
  const [taskImages, setTaskImages] = useState([]);
  const [isUploadingImage, setIsUploadingImage] = useState(false);
  const fileInputRef = React.useRef(null);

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

        setDescription((prev) => {
          let nextVal;
          if (!prev || !prev.trim()) {
            nextVal = imgTag;
          } else if (/<[a-z][\s\S]*>/i.test(prev)) {
            nextVal = prev + imgTag;
          } else {
            const prevHtml = prev
              .split(/\n\n+/)
              .map((p) => `<p>${p.replace(/\n/g, "<br>")}</p>`)
              .join("");
            nextVal = (prevHtml || `<p>${prev}</p>`) + imgTag;
          }

          if (modalTasks[0]) {
            handleModalTaskChange(modalTasks[0].id, 'description', nextVal);
          }
          return nextVal;
        });

        setTaskImages((prev) => {
          const newImages = prev.includes(res.url) ? prev : [...prev, res.url];
          setModalTasks((current) => {
            if (current && current[0]) {
              return current.map((t, idx) =>
                idx === 0
                  ? {
                    ...t,
                    taskImages: newImages,
                    taskImage: newImages[0] || "",
                  }
                  : t
              );
            }
            return current;
          });
          return newImages;
        });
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

  const handleFileSelect = async (e) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;
    for (const file of files) {
      await uploadAndAddImage(file);
    }
    e.target.value = "";
  };

  const handleRemoveImage = (indexToRemove) => {
    setTaskImages((prev) => {
      const newImages = prev.filter((_, idx) => idx !== indexToRemove);
      setModalTasks((current) => {
        if (current && current[0]) {
          return current.map((t, idx) =>
            idx === 0
              ? {
                ...t,
                taskImages: newImages,
                taskImage: newImages[0] || "",
              }
              : t
          );
        }
        return current;
      });
      return newImages;
    });
  };

  // Autocomplete & Existing Submodule State
  const [selectedExistingSubmodule, setSelectedExistingSubmodule] = useState(null);
  const [showSubSuggestions, setShowSubSuggestions] = useState(false);
  const suggestionsRef = React.useRef(null);

  // Helper to calculate tasks summary from any list of tasks
  const calculateTasksSummaryFromList = (tasksList) => {
    let totalMinutes = 0;
    let validCount = 0;

    (tasksList || []).forEach((t) => {
      const rawTime = t.taskTime || t.totalHours || t.estimatedHours || "0";
      const mins = parseTimeToMinutes(rawTime, t.timeType || 'Hours');
      if (mins > 0) {
        validCount++;
        totalMinutes += mins;
      }
    });

    if (totalMinutes <= 0) {
      return {
        totalHoursStr: "0",
        timeType: "Hours",
        displayStr: "0 mins",
        hoursVal: 0,
        validCount: 0,
      };
    }

    if (totalMinutes < 60) {
      return {
        totalHoursStr: String(totalMinutes),
        timeType: "Minutes",
        displayStr: formatMinutesToDisplay(totalMinutes),
        hoursVal: totalMinutes / 60,
        validCount,
      };
    } else {
      const decHours = Math.round((totalMinutes / 60) * 100) / 100;
      return {
        totalHoursStr: String(decHours),
        timeType: "Hours",
        displayStr: formatMinutesToDisplay(totalMinutes),
        hoursVal: decHours,
        validCount,
      };
    }
  };

  // Click outside to close submodule suggestions
  useEffect(() => {
    const handleClickOutside = (event) => {
      if (
        suggestionsRef.current &&
        !suggestionsRef.current.contains(event.target) &&
        !event.target.closest('#subName')
      ) {
        setShowSubSuggestions(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  // Compute all available submodules across this project
  const allAvailableSubmodules = React.useMemo(() => {
    const list = [];
    const seenNamesInCurrent = new Set();

    // 1. First submodules in current module
    (submodules || []).forEach((s) => {
      if (!s || !s.name) return;
      const cleanName = s.name.trim();
      list.push({
        id: s.id,
        name: cleanName,
        developer: s.developer || "",
        developerId: s.developerId || "",
        description: s.description || "",
        linkUrl: s.linkUrl || "",
        requireCompletionLink: s.requireCompletionLink || "No",
        tasks: s.tasks || [],
        sourceType: "currentModule",
        sourceModuleName: currentModule?.name || "Current Module",
        raw: s,
      });
      seenNamesInCurrent.add(cleanName.toLowerCase());
    });

    // 2. Submodules in other modules of the same project
    (currentProject?.modules || []).forEach((m) => {
      if (String(m.id) === String(moduleId)) return;
      (m.submodules || []).forEach((s) => {
        if (!s || !s.name) return;
        const cleanName = s.name.trim();
        list.push({
          id: s.id,
          name: cleanName,
          developer: s.developer || "",
          developerId: s.developerId || "",
          description: s.description || "",
          linkUrl: s.linkUrl || "",
          requireCompletionLink: s.requireCompletionLink || "No",
          tasks: s.tasks || [],
          sourceType: "otherModule",
          sourceModuleName: m.name || "Other Module",
          raw: s,
        });
      });
    });

    return list;
  }, [submodules, currentModule, currentProject, moduleId]);

  // Detect if typed/selected name matches an existing submodule in this current module
  const existingInCurrentModule = React.useMemo(() => {
    const trimmed = subName.trim().toLowerCase();
    if (!trimmed) return null;
    return (submodules || []).find((s) => s.name && s.name.trim().toLowerCase() === trimmed) || null;
  }, [subName, submodules]);

  // Active existing submodule (either explicitly selected from dropdown or matched by name in current module)
  const activeExistingSub = selectedExistingSubmodule || existingInCurrentModule;

  // Filter submodules when subName is 4 or more characters
  const matchingSubmodules = React.useMemo(() => {
    const query = subName.trim().toLowerCase();
    if (query.length < 4) return [];
    return allAvailableSubmodules.filter((s) =>
      s.name.toLowerCase().includes(query)
    );
  }, [subName, allAvailableSubmodules]);

  const handleSelectExistingSubmodule = (item) => {
    setSelectedExistingSubmodule(item);
    setSubName(item.name);
    if (item.developer) {
      setSelectedDev(item.developer);
    }
    if (item.linkUrl && !linkUrl) {
      setLinkUrl(item.linkUrl);
    }
    if (item.requireCompletionLink) {
      setRequireCompletionLink(item.requireCompletionLink);
    }
    setShowSubSuggestions(false);
  };

  const handleAddModalTaskRow = () => {
    setModalTasks((prev) => [...prev, createDefaultModalTask()]);
  };

  const handleRemoveModalTaskRow = (taskIdToRemove) => {
    if (modalTasks.length <= 1) {
      setModalTasks([createDefaultModalTask()]);
      return;
    }
    setModalTasks((prev) => prev.filter((t) => t.id !== taskIdToRemove));
  };

  const handleModalTaskChange = (id, field, val) => {
    setModalTasks((prev) =>
      prev.map((t) => (t.id === id ? { ...t, [field]: val } : t))
    );
  };

  const calculateModalTasksSummary = () => {
    let totalMinutes = 0;
    let validCount = 0;

    modalTasks.forEach((t) => {
      const mins = parseTimeToMinutes(t.taskTime, t.timeType || 'Hours');
      if (mins > 0) {
        validCount++;
        totalMinutes += mins;
      }
    });

    if (totalMinutes <= 0) {
      return {
        totalHoursStr: "0",
        timeType: "Hours",
        displayStr: "0 mins",
        hoursVal: 0,
        validCount: 0
      };
    }

    if (totalMinutes < 60) {
      return {
        totalHoursStr: String(totalMinutes),
        timeType: "Minutes",
        displayStr: formatMinutesToDisplay(totalMinutes),
        hoursVal: totalMinutes / 60,
        validCount
      };
    } else {
      const decHours = Math.round((totalMinutes / 60) * 100) / 100;
      return {
        totalHoursStr: String(decHours),
        timeType: "Hours",
        displayStr: formatMinutesToDisplay(totalMinutes),
        hoursVal: decHours,
        validCount
      };
    }
  };

  const calculateTotaledTaskTime = () => {
    return calculateModalTasksSummary().hoursVal;
  };

  useEffect(() => {
    const fetchEmployeesData = async () => {
      try {
        const res = await getEmployees({ activeOnly: true });
        if (res.success && res.employees) {
          const formatted = res.employees.map(emp => ({
            id: emp._id,
            name: emp.name,
            position: emp.position || "Developer"
          }));
          setAllEmployees(formatted);
        }
      } catch (err) {
        console.error("Error loading employees:", err);
      }
    };
    fetchEmployeesData();
  }, []);

  // Search/Filter State
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedEmployeeFilter, setSelectedEmployeeFilter] = useState("all");

  // Load parent project/module and submodules from backend using dedicated module details API
  const fetchProjectAndSubmodules = React.useCallback(async () => {
    if (!projectId || !moduleId) return;
    try {
      setIsLoading(true);
      const [res, projRes] = await Promise.all([
        getProjectModuleDetails(projectId, moduleId),
        getProjectById(projectId)
      ]);
      if (res && res.success && res.module) {
        if (projRes && projRes.success && projRes.project) {
          setCurrentProject(projRes.project);
        } else {
          setCurrentProject({
            id: res.module.projectId || projectId,
            name: res.module.projectName || "",
            projectName: res.module.projectName || "",
            urls: res.module.urls || []
          });
        }
        setCurrentModule(res.module);
        setSubmodules(res.module.submodules || []);
      }
    } catch (err) {
      console.error("Error loading module details:", err);
    } finally {
      setIsLoading(false);
    }
  }, [projectId, moduleId]);

  useEffect(() => {
    fetchProjectAndSubmodules();
  }, [fetchProjectAndSubmodules]);

  // Real-time cross-tab synchronization listener
  useEffect(() => {
    if (!projectId) return;

    const handleSync = (data) => {
      if (String(data.projectId) === String(projectId)) {
        if (data.type === 'MODULE_UPDATED' || data.type === 'MODULE_HOURS_CHANGING') {
          if (String(data.moduleId) === String(moduleId)) {
            if (data.totalHours !== undefined && data.totalHours !== null) {
              setCurrentModule((prev) => prev ? { ...prev, totalHours: String(data.totalHours) } : prev);
            }
          }
          if (data.type === 'MODULE_UPDATED') {
            fetchProjectAndSubmodules();
          }
        } else if (data.type === 'PROJECT_UPDATED' || data.type === 'MODULE_DELETED' || data.type === 'SUBMODULE_UPDATED') {
          fetchProjectAndSubmodules();
        }
      }
    };

    const unsubscribe = subscribeProjectUpdate(handleSync);
    const handleFocus = () => fetchProjectAndSubmodules();
    window.addEventListener('focus', handleFocus);

    return () => {
      unsubscribe();
      window.removeEventListener('focus', handleFocus);
    };
  }, [projectId, moduleId, fetchProjectAndSubmodules]);

  // Extract all unique employees assigned to or working on submodules in this module
  const moduleEmployees = useMemo(() => {
    const names = new Set();
    (submodules || []).forEach((s) => {
      const dev = (s.developer || s.assignedEmployee || "").trim();
      if (dev) {
        dev.split(",").forEach((d) => {
          const trimmed = d.trim();
          if (trimmed) names.add(trimmed);
        });
      }
      (s.timeLogs || s.logs || []).forEach((tl) => {
        const lName = (tl.employeeName || tl.developer || "").trim();
        if (lName) names.add(lName);
      });
      (s.tasks || []).forEach((t) => {
        const tDev = (t.developer || t.assignedEmployee || "").trim();
        if (tDev) names.add(tDev);
      });
    });
    return Array.from(names).sort((a, b) => a.localeCompare(b));
  }, [submodules]);

  // Filtered by employee and search term, and sorted date-based (recently created showing first)
  const filteredSubmodules = useMemo(() => {
    return submodules
      .filter((sub) => {
        // Employee filter
        if (selectedEmployeeFilter !== "all") {
          const empLower = selectedEmployeeFilter.toLowerCase().trim();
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
          if (!isAssigned && !hasLoggedTime && !hasTaskMatch) {
            return false;
          }
        }

        // Search term filter
        if (searchTerm.trim() && !sub.name.toLowerCase().includes(searchTerm.toLowerCase())) {
          return false;
        }
        return true;
      })
      .sort((a, b) => {
        const getStatusPriority = (st) => {
          const s = (st || "").toLowerCase().trim().replace(/[-_]/g, " ");
          if (s === "in progress" || s === "inprogress") return 1;
          if (s === "pending") return 2;
          if (s === "not started" || s === "notstarted") return 3;
          if (s === "completed") return 4;
          return 5;
        };
        const pA = getStatusPriority(a.status);
        const pB = getStatusPriority(b.status);
        if (pA !== pB) return pA - pB;
        return getCreationTime(b) - getCreationTime(a);
      });
  }, [submodules, selectedEmployeeFilter, searchTerm]);

  // Total Estimated & Actual Time for selected employee (or all submodules)
  const employeeTimeSummary = useMemo(() => {
    const empLower = selectedEmployeeFilter !== "all"
      ? selectedEmployeeFilter.toLowerCase().trim()
      : null;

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
        estMins += Math.round(calculateTotalHoursFromDates(s, e) * 60);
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

    let actMins = 0;
    (filteredSubmodules || []).forEach((sub) => {
      (sub.timeLogs || sub.logs || []).forEach((log) => {
        if (empLower) {
          const lName = (log.employeeName || log.developer || "").toLowerCase().trim();
          if (lName === empLower || lName.includes(empLower)) {
            if (log.startTime && log.endTime) {
              const diffMs = new Date(log.endTime) - new Date(log.startTime);
              if (!isNaN(diffMs) && diffMs > 0) {
                actMins += Math.round(diffMs / 60000);
              }
            }
          }
        } else {
          if (log.startTime && log.endTime) {
            const diffMs = new Date(log.endTime) - new Date(log.startTime);
            if (!isNaN(diffMs) && diffMs > 0) {
              actMins += Math.round(diffMs / 60000);
            }
          }
        }
      });
    });

    const formatMins = (totalMins) => {
      if (!totalMins || totalMins <= 0) return "00:00 hrs";
      const hours = Math.floor(totalMins / 60);
      const mins = Math.round(totalMins % 60);
      const hh = String(hours).padStart(2, "0");
      const mm = String(mins).padStart(2, "0");
      return `${hh}:${mm} hrs`;
    };

    return {
      estimatedFormatted: formatMins(estMins),
      actualFormatted: formatMins(actMins),
    };
  }, [filteredSubmodules, selectedEmployeeFilter]);

  const hasDates = filteredSubmodules.some(
    (s) => (s.estimatedStartDate || s.startDate) && (s.estimatedEndDate || s.endDate)
  );
  const hasHours = filteredSubmodules.some(
    (s) => s.totalHours || s.estimatedHours || s.timeType === "Hours based" || (s.tasks && s.tasks.length > 0)
  );
  const showDatesColumn = hasDates;
  const showHoursColumn = hasHours || !hasDates;

  const formatDisplayHours = (val, type) => {
    if (!val && val !== 0) return "—";
    const str = String(val).trim();
    const clean = str.replace(/\s*(hours?|hrs?|mins?|minutes?)\s*$/i, "").trim();
    if (!clean) return "—";
    const num = parseFloat(clean);
    if (type === "Minutes" || type === "Minutes based") {
      return `${clean} mins`;
    }
    if (!isNaN(num) && num > 0 && num < 1) {
      const mins = Math.round(num * 60);
      return `${mins} mins`;
    }
    return `${formatDecimalHoursToHHMM(clean)} hrs`;
  };

  const getModuleTotalHoursVal = () => {
    if (currentModule?.timeType === "Minutes" || currentModule?.timeType === "Minutes based" || currentModule?.totalMin) {
      const parsedM = parseFloat(String(currentModule?.totalMin || currentModule?.totalHours || "0").replace(/[^0-9.]/g, ""));
      if (!isNaN(parsedM) && parsedM > 0) {
        return Math.round((parsedM / 60) * 100) / 100;
      }
    }
    const rawMod = currentModule?.totalHours || "0";
    const num = parseFloat(String(rawMod).replace(/[^0-9.]/g, ""));
    return isNaN(num) ? 0 : num;
  };

  const getProjectAvailableHoursForModule = () => {
    const pModules = currentProject?.modules || [];
    const curModId = currentModule?.id || moduleId;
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
      currentModule?.totalHours,
      currentModule?.startDate || currentProject?.startDate,
      currentModule?.endDate || currentProject?.endDate,
      submodules,
      null,
      currentModule?.totalMin,
      currentModule?.timeType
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
      currentModule?.totalHours,
      currentModule?.startDate || currentProject?.startDate,
      currentModule?.endDate || currentProject?.endDate,
      submodules,
      null,
      currentModule?.totalMin,
      currentModule?.timeType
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
    navigate(`/admin/projects/${projectId}/edit`);
  };

  const handleSaveIncreaseModuleHours = async (e) => {
    if (e && e.preventDefault) e.preventDefault();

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
      } catch (err) {
        console.error("Error extending project time:", err);
        toast.error(err?.response?.data?.message || "Failed to extend project time");
        setIsSavingModuleHours(false);
        return;
      }
    }

    try {
      setIsSavingModuleHours(true);
      const isMin = currentModule?.timeType === "Minutes" || currentModule?.timeType === "Minutes based";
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
        broadcastProjectUpdate({
          type: 'MODULE_UPDATED',
          projectId: projectId,
          moduleId: moduleId,
          totalHours: newModuleHoursStr
        });
        fetchProjectAndSubmodules();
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

  // Add/Edit modal controls
  const openAddModal = () => {
    setEditingSubModule(null);
    setSelectedExistingSubmodule(null);
    setShowSubSuggestions(false);
    setSubName("");
    setDescription("");
    setStatus("Not Started");
    const isMinMod = currentModule?.timeType === "Minutes based" || Boolean(currentModule?.totalMin);
    setTimeType(isMinMod ? "Minutes" : "Hours");
    setEstimatedStartDate("");
    setEstimatedEndDate("");
    setTotalHours("");
    setSelectedDev("");
    setSelectedLinkId("");
    setLinkUrl("");
    setRequireCompletionLink("No");
    setDescMode("text");
    setTaskImages([]);
    const defTask = createDefaultModalTask();
    if (isMinMod) defTask.timeType = "Minutes";
    setModalTasks([defTask]);
    setIsModalOpen(true);
  };

  const openEditModal = (sub) => {
    setEditingSubModule(sub);
    setSelectedExistingSubmodule(null);
    setShowSubSuggestions(false);
    setSubName(sub.name || "");
    setDescription(sub.description || "");
    setSelectedDev(sub.developer || "");
    setDescMode("text");
    setTaskImages(sub.tasks?.[0]?.taskImages || (sub.tasks?.[0]?.taskImage ? [sub.tasks[0].taskImage] : []));
    setIsModalOpen(true);
  };

  const closeModal = () => {
    setIsModalOpen(false);
    setEditingSubModule(null);
    setSelectedExistingSubmodule(null);
    setShowSubSuggestions(false);
    setSubName("");
    setDescription("");
    setStatus("Not Started");
    setTimeType("Hours");
    setEstimatedStartDate("");
    setEstimatedEndDate("");
    setTotalHours("");
    setSelectedDev("");
    setSelectedLinkId("");
    setLinkUrl("");
    setRequireCompletionLink("No");
    setDescMode("text");
    setTaskImages([]);
    setModalTasks([createDefaultModalTask()]);
  };

  // Submit Submodule Handler
  const handleSubmit = async (e) => {
    e.preventDefault();

    if (!subName || !subName.trim()) {
      toast.error("Sub-Module Name is required");
      return;
    }

    const foundEmp = allEmployees.find(e => e.name === selectedDev);
    const devId = foundEmp?.id || "";

    let updatedSubs = [];
    let isAddedToExisting = false;

    if (editingSubModule) {
      // EDIT MODE: ONLY change Sub-Module Name and Assign Person (developer). NO MORE CHANGE THAT.
      // Prevent duplicate submodule name in the same module
      const isDuplicate = (submodules || []).some(
        (s) =>
          String(s.id) !== String(editingSubModule.id) &&
          s.name &&
          s.name.trim().toLowerCase() === subName.trim().toLowerCase()
      );
      if (isDuplicate) {
        toast.error(`A sub-module named "${subName.trim()}" already exists in this module.`);
        return;
      }

      updatedSubs = (submodules || []).map((sub) =>
        String(sub.id) === String(editingSubModule.id)
          ? {
            ...sub,
            name: subName.trim(),
            description: sub.description || "",
            developer: selectedDev,
            developerId: devId,
          }
          : sub
      );
    } else {
      // ADD MODE: Requires valid tasks and totals time from tasks
      for (let i = 0; i < modalTasks.length; i++) {
        const t = modalTasks[i];
        if ((t.taskName && t.taskName.trim()) || t.taskTime) {
          const tValidation = validateTimeInput(t.taskTime, t.timeType || 'Hours');
          if (!tValidation.isValid) {
            toast.error(`Task #${i + 1} (${t.taskName || 'Untitled'}): ${tValidation.error}`);
            return;
          }
        }
      }

      const taskSummary = calculateModalTasksSummary();
      if (taskSummary.hoursVal <= 0) {
        toast.error("Please enter at least one task with a valid task time (greater than 0)");
        return;
      }

      const computedSubHours = taskSummary.totalHoursStr;
      const computedTimeType = taskSummary.timeType;

      // Format tasks to be stored with submodule
      const formattedTasks = modalTasks
        .filter((t) => (t.taskName && t.taskName.trim()) || t.taskTime)
        .map((t, idx) => {
          const rawTime = String(t.taskTime || "").trim();
          const tTime = rawTime ? String(parseFloat(rawTime) || 0) : "0";
          const tType = t.timeType === "Minutes" ? "Minutes" : "Hours";
          const taskDesc = idx === 0
            ? (description.trim() || (t.description || "").trim())
            : (t.description || "").trim();
          let tImages = idx === 0 ? [...(taskImages || [])] : [...(t.taskImages || [])];
          if (idx === 0 && tImages.length === 0 && taskDesc) {
            const regex = /(?:data-relative-url="([^"]+)"|src="([^"]+)")/g;
            let m;
            while ((m = regex.exec(taskDesc)) !== null) {
              const u = m[1] || m[2];
              if (u && (u.includes('/uploads/') || u.startsWith('http') || u.startsWith('data:image/'))) {
                if (!tImages.includes(u)) {
                  tImages.push(u);
                }
              }
            }
          }
          const tImg = tImages && tImages.length > 0 ? tImages[0] : (t.taskImage || "");
          return {
            id: t.id && String(t.id).length === 24 ? t.id : Date.now() + idx + Math.floor(Math.random() * 1000),
            taskId: t.id && String(t.id).length === 24 ? t.id : undefined,
            name: (t.taskName || "").trim() || `Task ${idx + 1}`,
            taskName: (t.taskName || "").trim() || `Task ${idx + 1}`,
            description: taskDesc,
            type: t.type || "Feature",
            status: t.status || "Not Started",
            taskTime: tTime,
            totalHours: tTime,
            estimatedHours: tTime,
            timeType: tType,
            requireCompletionLink: requireCompletionLink || "No",
            taskImage: tImg,
            taskImages: tImages,
            createdAt: t.createdAt || new Date().toISOString(),
            creationDate: t.creationDate || new Date().toISOString(),
          };
        });

      // Check if this submodule already exists in this module (either selected or typed exact matching name)
      const targetExistingSub =
        existingInCurrentModule ||
        (selectedExistingSubmodule && selectedExistingSubmodule.sourceType === "currentModule"
          ? submodules.find((s) => String(s.id) === String(selectedExistingSubmodule.id))
          : submodules.find((s) => s.name && s.name.trim().toLowerCase() === subName.trim().toLowerCase()));

      if (targetExistingSub) {
        isAddedToExisting = true;
        const combinedTasks = [...(targetExistingSub.tasks || []), ...formattedTasks];
        const combinedSummary = calculateTasksSummaryFromList(combinedTasks);

        const hoursVal = validateSubmoduleHours(
          combinedSummary.totalHoursStr,
          currentModule?.totalHours,
          currentModule?.startDate || currentProject?.startDate,
          currentModule?.endDate || currentProject?.endDate,
          submodules,
          targetExistingSub.id,
          combinedSummary.timeType,
          currentModule?.totalMin,
          currentModule?.timeType
        );
        if (!hoursVal.valid) {
          toast.error(hoursVal.message);
          return;
        }

        updatedSubs = (submodules || []).map((s) => {
          if (String(s.id) === String(targetExistingSub.id)) {
            return {
              ...s,
              name: subName.trim(),
              description: s.description || "",
              developer: selectedDev || s.developer,
              developerId: devId || s.developerId,
              timeType: combinedSummary.timeType,
              totalHours: combinedSummary.totalHoursStr,
              estimatedHours: combinedSummary.totalHoursStr,
              requireCompletionLink: "No",
              linkUrl: linkUrl || s.linkUrl,
              linkId: selectedLinkId || s.linkId,
              taskImage: s.taskImage || "",
              taskImages: s.taskImages || [],
              tasks: combinedTasks,
            };
          }
          return s;
        });
      } else {
        // VALIDATION: Validate Sub-Module Total Hours against Module Remaining Hours
        const hoursVal = validateSubmoduleHours(
          computedSubHours,
          currentModule?.totalHours,
          currentModule?.startDate || currentProject?.startDate,
          currentModule?.endDate || currentProject?.endDate,
          submodules,
          null,
          computedTimeType,
          currentModule?.totalMin,
          currentModule?.timeType
        );
        if (!hoursVal.valid) {
          toast.error(hoursVal.message);
          return;
        }

        const newSub = {
          id: Date.now(),
          name: subName.trim(),
          description: "",
          status,
          timeType: computedTimeType,
          startDate: timeType === "Date based" ? estimatedStartDate : "",
          endDate: timeType === "Date based" ? estimatedEndDate : "",
          estimatedStartDate: timeType === "Date based" ? estimatedStartDate : "",
          estimatedEndDate: timeType === "Date based" ? estimatedEndDate : "",
          totalHours: computedSubHours,
          estimatedHours: computedSubHours,
          developer: selectedDev,
          developerId: devId,
          linkId: selectedLinkId,
          linkUrl: linkUrl,
          requireCompletionLink: "No",
          taskImage: "",
          taskImages: [],
          tasks: formattedTasks,
          timeLogs: []
        };
        updatedSubs = [...(submodules || []), newSub];
      }
    }

    // Recalculate module assigned developers strictly from active submodules
    const subDevNames = updatedSubs.map(s => s.developer).filter(Boolean);
    const subDevIds = updatedSubs.map(s => s.developerId).filter(Boolean);
    const allDevNames = [...new Set(subDevNames.flatMap(n => n.split(',').map(s => s.trim()).filter(Boolean)))];
    const allDevIds = [...new Set(subDevIds.flatMap(i => i.split(',').map(s => s.trim()).filter(Boolean)))];

    // Automatically sync assignedEmployee list with project employees
    let updatedEmployees = [];
    updatedSubs.forEach(sub => {
      if (sub.developerId && sub.developer) {
        updatedEmployees.push({
          id: sub.developerId,
          name: sub.developer,
          role: "Developer",
          TotalTiming: 0,
          module: [{ "Total Modules": 0, "Completed Modules": 0, "On Hold Modules": 0, "In Progress Modules": 0, "Not Started Modules": 0 }],
        });
      }
    });

    try {
      const res = await updateProjectModuleSubmodules(projectId, moduleId, {
        submodules: updatedSubs,
        updatedEmployees,
        developer: allDevNames.join(", "),
        developerId: allDevIds.join(", "),
      });
      if (res && res.success) {
        await fetchProjectAndSubmodules();
        toast.success(
          editingSubModule
            ? "Sub-Module updated successfully"
            : isAddedToExisting
              ? `Tasks added to existing submodule "${subName.trim()}" successfully!`
              : "Submodule created successfully"
        );
        closeModal();
        broadcastProjectUpdate({
          type: 'SUBMODULE_UPDATED',
          projectId,
          moduleId,
          submodules: updatedSubs
        });
      }
    } catch (err) {
      console.error("Error saving submodule:", err);
      toast.error("Failed to save submodule");
    }
  };

  // Delete Submodule Handler
  const handleDelete = (subId, name) => {
    confirm({
      title: "Delete Sub-Module",
      message: `Are you sure you want to delete the submodule "${name}"? This will permanently remove it.`,
      confirmText: "Delete",
      type: "danger",
      onConfirm: async () => {
        const updatedSubs = (submodules || []).filter((sub) => String(sub.id) !== String(subId));
        const subDevNames = updatedSubs.map(s => s.developer).filter(Boolean);
        const subDevIds = updatedSubs.map(s => s.developerId).filter(Boolean);
        const allDevNames = [...new Set(subDevNames.flatMap(n => n.split(',').map(s => s.trim()).filter(Boolean)))];
        const allDevIds = [...new Set(subDevIds.flatMap(i => i.split(',').map(s => s.trim()).filter(Boolean)))];

        try {
          const res = await updateProjectModuleSubmodules(projectId, moduleId, {
            submodules: updatedSubs,
            developer: allDevNames.join(", "),
            developerId: allDevIds.join(", ")
          });
          if (res && res.success) {
            await fetchProjectAndSubmodules();
            toast.success("Sub-Module deleted successfully");
            broadcastProjectUpdate({
              type: 'SUBMODULE_DELETED',
              projectId,
              moduleId,
              subId
            });
          }
        } catch (err) {
          console.error("Error deleting submodule:", err);
          toast.error("Failed to delete submodule");
        }
      },
    });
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

  return (
    <div className="space-y-6">
      {/* Header section */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
        <div>
          <div className="flex items-center gap-1.5 text-xs font-semibold text-on-surface-variant/70 mb-1 flex-wrap">
            <span className="cursor-pointer hover:text-primary transition-colors" onClick={() => navigate("/admin/projects")}>Projects</span>
            <Icon name="chevron_right" size={12} className="pointer-events-none" />
            <span className="cursor-pointer hover:text-primary transition-colors" onClick={() => navigate(`/admin/projects/${projectId}/modules`)}>
              Modules
            </span>
            <Icon name="chevron_right" size={12} className="pointer-events-none" />
            <span className="text-on-surface-variant font-bold">
              Sub-Modules
            </span>
          </div>
          <h2 className="text-headline-lg font-headline-lg text-on-surface">
            Sub-Modules
          </h2>
          <p className="text-body-md text-on-surface-variant mt-1">
            {(currentModule?.projectName || currentProject?.name) && currentModule ? (
              <>
                Project: <span className="font-semibold text-on-surface">{currentModule?.projectName || currentProject?.name}</span> | Module: <span className="font-bold text-primary">"{currentModule.name}"</span>
              </>
            ) : (
              "Manage Sub-Modules and track detailed checklist steps."
            )}
          </p>
        </div>
        <div className="flex items-center gap-2.5 self-stretch sm:self-auto">
          <button
            onClick={() => {
              navigate(`/admin/projects/${projectId}/modules`);
            }}
            className="h-9 px-3.5 border border-outline-variant/30 text-on-surface hover:text-primary hover:border-primary/50 hover:bg-primary/5 rounded-lg font-bold text-xs transition-colors cursor-pointer flex items-center gap-1.5 flex-shrink-0 whitespace-nowrap"
          >
            <Icon name="arrow_back" size={16} />
            Back to Module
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
              placeholder="Search by Submodule Name..."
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
          <button
            onClick={openAddModal}
            className="h-9 px-3.5 bg-primary text-white rounded-lg font-bold text-xs shadow-md shadow-primary/20 hover:scale-[1.02] active:scale-[0.98] transition-all cursor-pointer flex items-center gap-1.5 flex-shrink-0 whitespace-nowrap"
          >
            <Icon name="add_circle" size={16} />
            <span>Add Sub-Module</span>
          </button>

          {/* 3. reminder time */}
          {(() => {
            const { displayTotal, displayRemaining } = calculateRemainingSubmoduleHours(
              currentModule?.totalHours,
              currentModule?.startDate || currentProject?.startDate,
              currentModule?.endDate || currentProject?.endDate,
              submodules,
              null,
              currentModule?.totalMin,
              currentModule?.timeType
            );
            return (
              <div
                className="h-9 px-2.5 bg-surface-container-low border border-outline-variant/30 rounded-lg text-xs font-semibold text-slate-700 flex items-center gap-1.5 whitespace-nowrap shadow-xs flex-shrink-0"
                title={`Total Time: ${displayTotal} | Remaining Time: ${displayRemaining}`}
              >
                <Icon name="schedule" size={14} className="text-primary" />
                <span className="text-slate-900 font-bold">{displayTotal}</span>
                <span className="text-slate-300 font-bold mx-0.5">/</span>
                <span className="text-emerald-600 font-bold">
                  {displayRemaining}
                </span>
              </div>
            );
          })()}

          <button
            type="button"
            onClick={() => handleOpenIncreaseModuleModal()}
            className="h-9 px-3 bg-primary/10 hover:bg-primary text-primary hover:text-white rounded-lg font-bold text-xs border border-primary/30 transition-all cursor-pointer shadow-xs flex items-center gap-1.5 active:scale-95 whitespace-nowrap"
            title="Increase module time"
          >
            <Icon name="more_time" size={15} />
            <span>Increase Time</span>
          </button>
        </div>

        {/* 4. other filter */}
        <div className="flex items-center gap-2 flex-wrap">
          {/* Employee Filter */}
          <div className="flex items-center gap-2">
            <select
              value={selectedEmployeeFilter}
              onChange={(e) => setSelectedEmployeeFilter(e.target.value)}
              className="h-9 bg-surface-container-low border border-outline-variant/30 rounded-lg px-2.5 text-xs text-on-surface font-semibold focus:outline-none focus:ring-2 focus:ring-primary cursor-pointer"
            >
              <option value="all">All Employees ({submodules.length})</option>
              {moduleEmployees.map((emp) => {
                const empLower = emp.toLowerCase().trim();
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
                  <option key={emp} value={emp}>
                    {emp} ({count})
                  </option>
                );
              })}
            </select>
          </div>

          {(selectedEmployeeFilter !== "all" || searchTerm) && (
            <button
              onClick={() => {
                setSelectedEmployeeFilter("all");
                setSearchTerm("");
              }}
              className="text-xs text-primary font-bold hover:underline cursor-pointer flex items-center gap-1 px-2.5 py-1 bg-primary/10 rounded-lg transition-colors h-9 whitespace-nowrap"
            >
              <Icon name="close" size={14} />
              Reset Filter
            </button>
          )}
        </div>
      </div>

      {/* Submodules Table */}
      <div className="bg-white rounded-xl shadow-sm border border-outline-variant/30 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[1000px]">
            <thead>
              <tr className="bg-surface-container/30 border-b border-outline-variant/20 text-xs font-bold text-on-surface-variant uppercase tracking-wider">
                <th className="py-3.5 px-4 text-xs font-bold text-on-surface-variant uppercase tracking-wider w-[60px]">
                  S.NO.
                </th>
                <th className="py-3.5 px-4 text-xs font-bold text-on-surface-variant uppercase tracking-wider w-[200px]">
                  SUB-MODULE NAME
                </th>
                <th className="py-3.5 px-4 text-xs font-bold text-on-surface-variant uppercase tracking-wider w-[140px]">
                  CREATION DATE
                </th>
                <th className="py-3.5 px-3 text-center text-xs font-bold text-on-surface-variant uppercase tracking-wider w-[130px] whitespace-nowrap">
                  MANAGE TASK
                </th>
                <th className="py-3.5 px-4 text-xs font-bold text-on-surface-variant uppercase tracking-wider w-[110px]">
                  EST. TIME
                </th>
                <th className="py-3.5 px-4 text-xs font-bold text-on-surface-variant uppercase tracking-wider w-[180px]">
                  ACTUAL TIMELINE
                </th>
                <th className="py-3.5 px-4 text-xs font-bold text-on-surface-variant uppercase tracking-wider w-[150px]">
                  DEVELOPER
                </th>

                <th className="py-3.5 px-4 text-xs font-bold text-on-surface-variant uppercase tracking-wider text-center w-[160px]">
                  ACTIONS
                </th>
                <th className="py-3.5 px-4 text-xs font-bold text-on-surface-variant uppercase tracking-wider text-center w-[120px]">
                  STATUS
                </th>
              </tr>
            </thead>

            <tbody className="divide-y divide-outline-variant/20">
              {isLoading ? (
                <TableLoader
                  colSpan={8}
                  message="Loading sub-modules..."
                  subMessage="Fetching submodule structure, assigned developers, and milestone timelines."
                  icon="view_module"
                />
              ) : filteredSubmodules.length > 0 ? (
                filteredSubmodules.map((sub, index) => {
                  let statusColor = "bg-slate-50 text-slate-600 border-slate-200";
                  if (sub.status === "Completed") {
                    statusColor = "bg-emerald-50 text-emerald-700 border-emerald-200";
                  } else if (sub.status === "In Progress") {
                    statusColor = "bg-blue-50 text-blue-700 border-blue-200";
                  } else if (sub.status === "Pending") {
                    statusColor = "bg-orange-50 text-orange-700 border-orange-200";
                  } else if (sub.status === "On Hold") {
                    statusColor = "bg-amber-50 text-amber-700 border-amber-200";
                  }

                  const hasDescription = sub.description && sub.description.trim();
                  const isExpanded = Boolean(expandedSubmodules[sub.id]);

                  return (
                    <React.Fragment key={sub.id}>
                      <tr className="hover:bg-surface-container-lowest/60 transition-colors">
                        <td className="py-3.5 px-4 text-sm font-semibold text-slate-700 w-[60px]">
                          {index + 1}
                        </td>
                        <td className="py-3.5 px-4 text-sm font-semibold text-on-surface w-[200px]">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="font-bold text-slate-800">{sub.name}</span>
                            {hasDescription && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  toggleExpandSubmodule(sub.id);
                                }}
                                className={`p-1 rounded transition-colors cursor-pointer inline-flex items-center justify-center ${isExpanded
                                    ? "text-primary bg-primary/10"
                                    : "text-slate-500 hover:text-primary hover:bg-primary/10"
                                  }`}
                                title={isExpanded ? "Hide Description" : "View Description"}
                              >
                                <Icon
                                  name={isExpanded ? "keyboard_arrow_up" : "keyboard_arrow_down"}
                                  size={18}
                                />
                              </button>
                            )}
                          </div>
                          {(() => {
                            const subCorrections = sub.totalCorrections !== undefined
                              ? Number(sub.totalCorrections) || 0
                              : (sub.tasks || []).reduce((acc, t) => acc + (Number(t.correctionCount) || 0), 0);
                            const subUpdates = sub.totalUpdates !== undefined
                              ? Number(sub.totalUpdates) || 0
                              : (sub.tasks || []).reduce((acc, t) => acc + (Number(t.updateCount) || 0), 0);
                            if (subCorrections === 0 && subUpdates === 0) return null;
                            return (
                              <div className="flex items-center gap-1.5 mt-1 flex-wrap">
                                {subCorrections > 0 && (
                                  <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-amber-50 text-amber-700 border border-amber-200">
                                    Corrections: {subCorrections}
                                  </span>
                                )}
                                {subUpdates > 0 && (
                                  <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-200">
                                    Updates: {subUpdates}
                                  </span>
                                )}
                              </div>
                            );
                          })()}
                          {(() => {
                            const subLink = sub.linkId
                              ? (currentProject?.urls || []).find((l) => String(l.id || l._id) === String(sub.linkId)) || { name: sub.linkUrl || sub.linkId, url: sub.linkUrl || sub.linkId }
                              : (sub.linkUrl ? { name: sub.linkUrl, url: sub.linkUrl } : null);
                            if (!subLink || !subLink.url) return null;
                            return (
                              <a
                                href={subLink.url.startsWith('http://') || subLink.url.startsWith('https://') ? subLink.url : `https://${subLink.url}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 text-xs text-primary hover:underline font-medium mt-0.5"
                                title={subLink.url}
                                onClick={(e) => e.stopPropagation()}
                              >
                                <Icon name="link" size={13} />
                                <span className="truncate max-w-[180px]">{subLink.name || subLink.url}</span>
                              </a>
                            );
                          })()}
                        </td>
                        <td className="py-3.5 px-4 text-sm font-medium text-slate-700 whitespace-nowrap w-[140px]">
                          {sub.createdAt ? formatDateOnly(sub.createdAt) : <span className="text-on-surface-variant/40 italic">Not set</span>}
                        </td>
                        <td className="py-3.5 px-3 text-center w-[130px]">
                          <button
                            onClick={() =>
                              navigate(`/admin/projects/${projectId}/modules/${moduleId}/submodules/${sub.id}/tasks`)
                            }
                            className="px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg font-bold text-xs hover:brightness-110 active:scale-[0.98] transition-all cursor-pointer shadow-sm shadow-emerald-600/10 inline-flex items-center justify-center gap-1.5 leading-tight mx-auto whitespace-nowrap"
                            title="Manage Tasks"
                          >
                            <Icon name="task" size={14} />
                            <span>Manage Task</span>
                          </button>
                        </td>
                        {showDatesColumn && (
                          <td className="py-3.5 px-4 text-xs font-medium text-on-surface-variant w-[180px]">
                            {(sub.estimatedStartDate || sub.startDate) && (sub.estimatedEndDate || sub.endDate) ? (
                              <span>{(sub.estimatedStartDate || sub.startDate)} to {(sub.estimatedEndDate || sub.endDate)}</span>
                            ) : (
                              <span className="text-on-surface-variant/40 italic">Dates not set</span>
                            )}
                          </td>
                        )}
                        {showHoursColumn && (
                          <td className="py-3.5 px-4 text-sm font-bold text-primary w-[110px]">
                            {(() => {
                              const timeSummary = calculateSubmoduleTimeFromTasks(sub.tasks, sub.totalHours, sub.timeType);
                              if (!timeSummary.displayStr || timeSummary.displayStr === "—") {
                                return <span className="text-on-surface-variant/40 font-normal italic">—</span>;
                              }
                              return <span>{timeSummary.displayStr}</span>;
                            })()}
                          </td>
                        )}
                        <td className="py-3.5 px-4 text-sm font-semibold text-on-surface-variant w-[180px]">
                          <span className="text-sm font-bold text-primary whitespace-nowrap">
                            {getSubmoduleActualTime(sub)}
                          </span>
                        </td>
                        <td className="py-3.5 px-4 text-sm font-semibold text-on-surface-variant w-[150px]">
                          <EmployeeName name={sub.developer} />
                        </td>

                        <td className="py-3.5 px-4 text-center w-[160px]">
                          <div className="flex justify-center items-center gap-1.5">
                            {hasDescription && (
                              <button
                                type="button"
                                onClick={() => toggleExpandSubmodule(sub.id)}
                                className={`p-1.5 rounded-lg transition-colors cursor-pointer flex items-center justify-center ${isExpanded
                                    ? "text-primary bg-primary/10 shadow-2xs"
                                    : "text-on-secondary-container hover:text-primary hover:bg-surface-container"
                                  }`}
                                title={isExpanded ? "Hide Description" : "View Description"}
                              >
                                <Icon
                                  name={isExpanded ? "keyboard_arrow_up" : "keyboard_arrow_down"}
                                  size={18}
                                />
                              </button>
                            )}
                            <button
                              onClick={() =>
                                navigate(`/admin/projects/${projectId}/modules/${moduleId}/submodules/${sub.id}/logs`)
                              }
                              className="p-1.5 text-on-secondary-container hover:text-primary hover:bg-surface-container rounded-lg transition-colors cursor-pointer flex items-center justify-center"
                              title="Time Logs"
                            >
                              <Icon name="history" size={16} />
                            </button>
                            <button
                              onClick={() => openEditModal(sub)}
                              className="p-1.5 text-on-secondary-container hover:text-primary hover:bg-surface-container rounded-lg transition-colors cursor-pointer flex items-center justify-center"
                              title="Edit Sub-Module"
                            >
                              <Icon name="edit" size={16} />
                            </button>
                            <button
                              onClick={() => handleDelete(sub.id, sub.name)}
                              className="p-1.5 text-error hover:bg-error/10 rounded-lg transition-colors cursor-pointer flex items-center justify-center"
                              title="Delete Sub-Module"
                            >
                              <Icon name="delete" size={16} />
                            </button>
                          </div>
                        </td>
                        <td className="py-3.5 px-4 text-center w-[130px]">
                          <span className={`inline-block px-3 py-1 rounded-full text-xs font-bold border ${statusColor}`}>
                            {sub.status || "Not Started"}
                          </span>
                        </td>
                      </tr>

                      {/* Expandable Collapsible Description Row */}
                      {isExpanded && hasDescription && (
                        <tr className="bg-slate-50/80 border-b border-outline-variant/20 transition-all">
                          <td colSpan={7 + (showDatesColumn ? 1 : 0) + (showHoursColumn ? 1 : 0)} className="py-3.5 px-6">
                            <div className="space-y-1">
                              <div className="text-[11px] font-bold tracking-wider text-slate-500 uppercase flex items-center gap-1.5">
                                <span>{sub.name.toUpperCase()} - DESCRIPTION</span>
                              </div>
                              <div className="text-xs font-semibold text-slate-700 leading-relaxed whitespace-pre-wrap">
                                {/<[a-z][\s\S]*>/i.test(sub.description) ? (
                                  <div className="prose max-w-none text-xs text-slate-700 leading-relaxed" dangerouslySetInnerHTML={{ __html: sub.description }} />
                                ) : (
                                  sub.description
                                )}
                              </div>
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
                    colSpan={7 + (showDatesColumn ? 1 : 0) + (showHoursColumn ? 1 : 0)}
                    className="py-12 text-center text-sm text-on-surface-variant font-medium"
                  >
                    No sub-modules found. Click "Add Sub-Module" to start.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add / Edit Submodule Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
          {/* Overlay */}
          <div
            className="absolute inset-0 bg-black/50 backdrop-blur-sm"
            onClick={closeModal}
          />

          {/* Modal */}
          <div
            className={`
        relative z-10
        w-full ${editingSubModule ? 'max-w-[500px]' : 'max-w-[1000px]'}
        max-h-[95vh]
        bg-white
        rounded-2xl
        shadow-2xl
        overflow-hidden
        border border-slate-200
        flex flex-col
      `}
          >
            {/* ================= HEADER ================= */}
            <div
              className="
          px-6 py-4
          border-b border-slate-200
          flex items-center justify-between
          bg-white
          shrink-0
        "
            >
              <div className="flex items-center gap-3 flex-wrap">
                <h3 className="text-lg font-bold text-slate-800 flex items-center gap-2.5">
                  <div
                    className="
                w-8 h-8
                rounded-lg
                bg-emerald-600
                flex items-center justify-center
                text-white
                shadow-sm
              "
                  >
                    <Icon
                      name={editingSubModule ? "edit" : "add"}
                      size={18}
                    />
                  </div>

                  {editingSubModule
                    ? "Edit Sub-Module"
                    : "Add New Sub-Module"}
                </h3>

                {!editingSubModule && (() => {
                  const { displayTotal, displayRemaining } = calculateRemainingSubmoduleHours(
                    currentModule?.totalHours,
                    currentModule?.startDate || currentProject?.startDate,
                    currentModule?.endDate || currentProject?.endDate,
                    submodules,
                    null,
                    currentModule?.totalMin,
                    currentModule?.timeType
                  );
                  if (!displayTotal || displayTotal === "0 hrs" || displayTotal === "0 mins") return null;
                  return (
                    <div className="flex items-center gap-2">
                      <div className="px-3 py-1 bg-emerald-50 border border-emerald-200/80 rounded-lg text-xs font-semibold text-emerald-700 flex items-center gap-1.5 whitespace-nowrap shadow-xs">
                        <Icon name="schedule" size={15} className="text-emerald-600" />
                        <span>
                          Total: <strong>{displayTotal}</strong> / Remaining: <strong>{displayRemaining}</strong>
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleOpenIncreaseModuleModal()}
                        className="px-2.5 py-1 bg-primary/10 hover:bg-primary text-primary hover:text-white rounded-lg font-bold text-xs border border-primary/30 transition-all cursor-pointer shadow-xs flex items-center gap-1 active:scale-95 whitespace-nowrap"
                        title="Increase module time"
                      >
                        <Icon name="more_time" size={14} />
                        <span>Increase Time</span>
                      </button>
                    </div>
                  );
                })()}
              </div>

              <button
                type="button"
                onClick={closeModal}
                className="
            p-1.5
            rounded-lg
            text-slate-400
            hover:text-slate-600
            hover:bg-slate-100
            transition-colors
            cursor-pointer
          "
              >
                <Icon name="close" size={20} />
              </button>
            </div>

            {/* ================= FORM ================= */}
            <form
              onSubmit={handleSubmit}
              className="flex flex-col min-h-0 flex-1 overflow-hidden"
            >
              {editingSubModule ? (
                /* ================= EDIT MODE: ONLY SUB-MODULE NAME AND ASSIGN PERSON ================= */
                <div className="p-6 space-y-4">
                  {/* Sub Module Name */}
                  <div className="space-y-1.5">
                    <label
                      className="font-bold text-sm text-slate-700"
                      htmlFor="subName"
                    >
                      Sub-Module Name{" "}
                      <span className="text-red-500">*</span>
                    </label>

                    <input
                      id="subName"
                      type="text"
                      value={subName}
                      onChange={(e) => setSubName(e.target.value)}
                      className="w-full px-3 py-2 bg-surface-container-low border border-outline-variant/30 rounded-lg text-on-surface font-medium focus:outline-none focus:ring-2 focus:ring-primary text-sm"
                      placeholder="e.g. Login UI"
                      required
                      autoFocus
                    />
                  </div>

                  {/* Assign to */}
                  <div className="space-y-1.5">
                    <label
                      className="font-bold text-sm text-slate-700"
                      htmlFor="subDev"
                    >
                      Assign to
                    </label>

                    <SearchableSelect
                      id="subDev"
                      value={selectedDev}
                      onChange={setSelectedDev}
                      options={allEmployees}
                      placeholder="Search developer..."
                      dropdownClassName="max-h-[200px]"
                    />
                  </div>
                </div>
              ) : (
                /* ================= ADD MODE: FULL FORM WITH TASKS & TIME ================= */
                <div className="p-6 overflow-y-auto flex-1 space-y-6">
                  {/* 1. Sub-Module Header (Sub-Module Name & Assign to) */}
                  <div className="p-4 bg-slate-50/80 border border-slate-200/80 rounded-xl">
                    <div className="grid grid-cols-1 md:grid-cols-[1.4fr_1fr] gap-4 items-start">
                      {/* Sub Module Name with Autocomplete */}
                      <div className="space-y-1.5 relative">
                        <div className="flex items-center justify-between">
                          <label
                            className="font-bold text-sm text-slate-700"
                            htmlFor="subName"
                          >
                            Sub-Module Name{" "}
                            <span className="text-red-500">*</span>
                          </label>
                          {activeExistingSub && (
                            <span className="text-[11px] font-bold text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                              Existing Sub-Module Linked
                            </span>
                          )}
                        </div>

                        <div className="relative">
                          <input
                            id="subName"
                            type="text"
                            value={subName}
                            onChange={(e) => {
                              const val = e.target.value;
                              setSubName(val);
                              if (val.trim().length >= 4) {
                                setShowSubSuggestions(true);
                              } else {
                                setShowSubSuggestions(false);
                              }
                              if (
                                selectedExistingSubmodule &&
                                selectedExistingSubmodule.name.toLowerCase() !== val.trim().toLowerCase()
                              ) {
                                setSelectedExistingSubmodule(null);
                              }
                            }}
                            onFocus={() => {
                              if (subName.trim().length >= 4) {
                                setShowSubSuggestions(true);
                              }
                            }}
                            className={`w-full px-3 py-2 bg-surface-container-low border rounded-lg text-on-surface font-medium focus:outline-none focus:ring-2 focus:ring-primary text-sm ${activeExistingSub
                              ? "border-emerald-400 bg-emerald-50/20 ring-1 ring-emerald-400"
                              : "border-outline-variant/30"
                              }`}
                            placeholder="e.g. Login UI"
                            required
                            autoComplete="off"
                          />

                          {/* Dropdown Suggestions when 4+ characters match */}
                          {showSubSuggestions && matchingSubmodules.length > 0 && !editingSubModule && (
                            <div
                              ref={suggestionsRef}
                              className="absolute left-0 right-0 top-full mt-1 bg-white border border-slate-200 rounded-xl shadow-2xl z-[150] overflow-hidden max-h-60 overflow-y-auto"
                            >
                              <div className="px-3 py-2 bg-slate-50 border-b border-slate-100 flex items-center justify-between text-[11px] font-bold text-slate-600">
                                <span className="flex items-center gap-1.5">
                                  <Icon name="task" size={14} className="text-emerald-600" />
                                  Matching Sub-Modules ({matchingSubmodules.length})
                                </span>
                                <span className="text-[10px] text-slate-400 font-normal">
                                  Click to select & add tasks
                                </span>
                              </div>
                              <div className="divide-y divide-slate-100">
                                {matchingSubmodules.map((item, idx) => (
                                  <button
                                    key={`${item.id}-${idx}`}
                                    type="button"
                                    onClick={() => handleSelectExistingSubmodule(item)}
                                    className="w-full text-left p-3 hover:bg-emerald-50/60 transition-colors flex items-center justify-between gap-3 group cursor-pointer"
                                  >
                                    <div className="min-w-0 flex-1">
                                      <div className="flex items-center gap-2">
                                        <span className="font-bold text-sm text-slate-800 group-hover:text-emerald-700">
                                          {item.name}
                                        </span>
                                        <span
                                          className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${item.sourceType === "currentModule"
                                            ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                                            : "bg-blue-50 text-blue-700 border-blue-200"
                                            }`}
                                        >
                                          {item.sourceType === "currentModule" ? "Current Module" : item.sourceModuleName}
                                        </span>
                                      </div>
                                      <div className="flex items-center gap-3 text-xs text-slate-500 mt-1">
                                        <span>Dev: <strong>{item.developer || "Unassigned"}</strong></span>
                                        <span>•</span>
                                        <span>{item.tasks?.length || 0} existing task(s)</span>
                                      </div>
                                    </div>
                                    <div className="flex-shrink-0 flex items-center gap-1 text-xs font-bold text-emerald-600 opacity-0 group-hover:opacity-100 transition-opacity">
                                      <span>Select</span>
                                      <Icon name="arrow_forward" size={14} />
                                    </div>
                                  </button>
                                ))}
                              </div>
                            </div>
                          )}
                        </div>

                        {/* Linked Existing Sub-Module Banner */}
                        {activeExistingSub && (
                          <div className="flex items-center justify-between p-2.5 bg-emerald-50 border border-emerald-200 rounded-lg text-xs text-emerald-800 mt-2">
                            <div className="flex items-center gap-2 min-w-0">
                              <Icon name="task_alt" size={16} className="text-emerald-600 flex-shrink-0" />
                              <div className="truncate">
                                <span>
                                  Adding task(s) to existing Sub-Module: <strong>{activeExistingSub.name}</strong>
                                </span>
                                <span className="text-[11px] text-emerald-600 block">
                                  {existingInCurrentModule || activeExistingSub.sourceType === "currentModule"
                                    ? `(Existing in this module • ${activeExistingSub.tasks?.length || 0} existing task(s))`
                                    : `(From module: "${activeExistingSub.sourceModuleName}")`}
                                </span>
                              </div>
                            </div>
                            {!existingInCurrentModule && activeExistingSub.sourceType !== "currentModule" && (
                              <button
                                type="button"
                                onClick={() => setSelectedExistingSubmodule(null)}
                                className="px-2 py-1 bg-white hover:bg-emerald-100 text-emerald-700 border border-emerald-300 rounded font-bold text-[11px] cursor-pointer transition-colors shadow-xs whitespace-nowrap ml-2 flex-shrink-0"
                                title="Click to clear template link"
                              >
                                ✕ Clear Link
                              </button>
                            )}
                          </div>
                        )}
                      </div>

                      {/* Assign to */}
                      <div className="space-y-1.5">
                        <label
                          className="font-bold text-sm text-slate-700 block"
                          htmlFor="subDev"
                        >
                          Assign to
                        </label>

                        <SearchableSelect
                          id="subDev"
                          value={selectedDev}
                          onChange={setSelectedDev}
                          options={allEmployees}
                          placeholder="Search developer..."
                          dropdownClassName="max-h-[200px]"
                        />
                      </div>
                    </div>
                  </div>

                  {/* 2. Task Details & Description Grid */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-5 items-start">
                    {/* LEFT COLUMN: Task Name + Type, Est. Time + Reference Link, Require Completion Link */}
                    <div className="space-y-2.5">
                      {/* Row 1: Task Name * & Task Type */}
                      <div className="grid grid-cols-1 sm:grid-cols-[1.5fr_1fr] gap-2.5">
                        <div className="space-y-1">
                          <label className="font-bold text-sm text-slate-700 block" htmlFor="firstTaskName">
                            Task Name <span className="text-red-500">*</span>
                          </label>
                          <input
                            id="firstTaskName"
                            type="text"
                            value={modalTasks[0]?.taskName || ""}
                            onChange={(e) => handleModalTaskChange(modalTasks[0]?.id, 'taskName', e.target.value)}
                            placeholder="e.g. Design UI Layout or API Integration"
                            className="w-full h-10 px-3 bg-surface-container-low border border-outline-variant/30 rounded-lg text-on-surface font-medium focus:outline-none focus:ring-2 focus:ring-primary text-sm"
                            required
                          />
                        </div>

                        <div className="space-y-1">
                          <label className="font-bold text-sm text-slate-700 block" htmlFor="firstTaskType">
                            Task Type
                          </label>
                          <select
                            id="firstTaskType"
                            value={modalTasks[0]?.type || "Feature"}
                            onChange={(e) => handleModalTaskChange(modalTasks[0]?.id, 'type', e.target.value)}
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
                            <label className="font-bold text-sm text-slate-700 block" htmlFor="firstTaskTime">
                              est time ({modalTasks[0]?.timeType === "Minutes" ? "mins" : "hrs"}) <span className="text-red-500">*</span>
                            </label>
                            <div className="flex items-center gap-0.5 bg-slate-100 p-0.5 rounded text-[10px]">
                              <button
                                type="button"
                                onClick={() => handleModalTaskChange(modalTasks[0]?.id, 'timeType', 'Hours')}
                                className={`px-1.5 py-0.5 font-bold rounded cursor-pointer transition-all ${modalTasks[0]?.timeType !== "Minutes"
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
                                onClick={() => handleModalTaskChange(modalTasks[0]?.id, 'timeType', 'Minutes')}
                                className={`px-1.5 py-0.5 font-bold rounded cursor-pointer transition-all ${modalTasks[0]?.timeType === "Minutes"
                                  ? "bg-white text-primary shadow-xs"
                                  : "text-slate-600 hover:text-slate-900"
                                  }`}
                                title="Minutes (m)"
                              >
                                m
                              </button>
                            </div>
                          </div>
                          {(() => {
                            const taskVal = modalTasks[0]?.taskTime ? validateTimeInput(modalTasks[0]?.taskTime, modalTasks[0]?.timeType || 'Hours') : { isValid: true, error: null };
                            return (
                              <>
                                <div className="relative">
                                  <input
                                    id="firstTaskTime"
                                    type="text"
                                    value={modalTasks[0]?.taskTime || ""}
                                    onChange={(e) => handleModalTaskChange(modalTasks[0]?.id, 'taskTime', e.target.value.replace(/[^0-9.]/g, ''))}
                                    placeholder={modalTasks[0]?.timeType === "Minutes" ? "e.g. 30" : "e.g. 2 or 1.30"}
                                    className={`w-full h-10 pl-3 pr-10 bg-surface-container-low border rounded-lg text-on-surface font-medium focus:outline-none text-sm ${
                                      !taskVal.isValid
                                        ? "border-rose-500 focus:ring-2 focus:ring-rose-500 bg-rose-50/20"
                                        : "border-outline-variant/30 focus:ring-2 focus:ring-primary"
                                    }`}
                                    required
                                  />
                                  <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[11px] font-bold text-slate-400 pointer-events-none uppercase">
                                    {modalTasks[0]?.timeType === "Minutes" ? "min" : "hr"}
                                  </span>
                                </div>
                                {!taskVal.isValid && (
                                  <div className="text-[11px] text-rose-600 font-semibold mt-1">
                                    {taskVal.error}
                                  </div>
                                )}
                              </>
                            );
                          })()}
                        </div>

                        <div className="space-y-1">
                          <label
                            className="font-bold text-sm text-slate-700 block"
                            htmlFor="subLinkUrl"
                          >
                            Reference Link <span className="text-xs font-normal text-slate-400">(Optional)</span>
                          </label>
                          <input
                            id="subLinkUrl"
                            type="text"
                            value={linkUrl}
                            onChange={(e) => setLinkUrl(e.target.value)}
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
                              name="requireCompletionLinkSub"
                              value="Yes"
                              checked={requireCompletionLink === "Yes"}
                              onChange={(e) => setRequireCompletionLink(e.target.value)}
                              className="accent-primary w-4 h-4 cursor-pointer"
                            />
                            <span>Yes</span>
                          </label>
                          <label className="flex items-center gap-2 text-xs font-bold text-slate-700 cursor-pointer ml-4">
                            <input
                              type="radio"
                              name="requireCompletionLinkSub"
                              value="No"
                              checked={requireCompletionLink === "No"}
                              onChange={(e) => setRequireCompletionLink(e.target.value)}
                              className="accent-primary w-4 h-4 cursor-pointer"
                            />
                            <span>No</span>
                          </label>
                        </div>
                      </div>
                    </div>

                    {/* RIGHT COLUMN: Task Description taking full height */}
                    <div className="flex flex-col h-full space-y-1.5" onPaste={handlePasteImage}>
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <label
                            className="font-bold text-sm text-slate-700"
                            htmlFor="description"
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
                              setDescription((prev) => {
                                const clean = stripHtmlToText(prev);
                                if (modalTasks[0]) {
                                  handleModalTaskChange(modalTasks[0].id, 'description', clean);
                                }
                                return clean;
                              });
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
                              setDescription((prev) => {
                                const formatted = textToHtml(prev, taskImages);
                                if (modalTasks[0]) {
                                  handleModalTaskChange(modalTasks[0].id, 'description', formatted);
                                }
                                return formatted;
                              });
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
                          id="description"
                          value={description}
                          onChange={(e) => {
                            const val = e.target.value;
                            setDescription(val);
                            if (modalTasks[0]) {
                              handleModalTaskChange(modalTasks[0].id, 'description', val);
                            }
                          }}
                          className="w-full flex-1 min-h-[220px] p-3.5 bg-surface-container-low border border-outline-variant/30 rounded-xl text-on-surface font-medium focus:outline-none focus:ring-2 focus:ring-primary text-sm leading-6 resize-none overflow-y-auto transition-all"
                          placeholder="Describe what this task does, its functionality, requirements, and expected behavior... (Ctrl+V to paste images)"
                        />
                      ) : (
                        <div className="flex-1 min-h-[220px] flex flex-col">
                          <RechtextEditor
                            value={description}
                            onChange={(val) => {
                              setDescription(val);
                              if (modalTasks[0]) {
                                handleModalTaskChange(modalTasks[0].id, 'description', val);
                              }
                            }}
                            placeholder="Add task description with images... (Click Image tool icon or press Ctrl+V to insert images)"
                            minHeight={220}
                            onImageUploaded={(url) => {
                              setTaskImages((prev) => {
                                const newImages = prev.includes(url) ? prev : [...prev, url];
                                setModalTasks((current) => {
                                  if (current && current[0]) {
                                    return current.map((t, idx) =>
                                      idx === 0
                                        ? {
                                          ...t,
                                          taskImages: newImages,
                                          taskImage: newImages[0] || "",
                                        }
                                        : t
                                    );
                                  }
                                  return current;
                                });
                                return newImages;
                              });
                            }}
                          />
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Additional tasks (Task #2 onwards) if any */}
                  {modalTasks.length > 1 && (
                    <div className="pt-4 border-t border-slate-200 space-y-3">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
                          <Icon name="assignment" size={16} className="text-primary" />
                          Additional Tasks ({modalTasks.length - 1})
                        </span>
                        <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-50 border border-emerald-200 text-xs font-bold text-emerald-800">
                          <Icon name="schedule" size={14} className="text-emerald-600" />
                          <span>Sub-Module Time:</span>
                          <span className="text-emerald-700 font-black">{calculateModalTasksSummary().displayStr}</span>
                        </div>
                      </div>
                      <div className="space-y-3">
                        {modalTasks.slice(1).map((t, sliceIdx) => {
                          const idx = sliceIdx + 1;
                          return (
                            <div
                              key={t.id}
                              className="bg-white rounded-xl border border-slate-200/80 p-3.5 shadow-xs hover:border-slate-300 transition-colors space-y-3"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-slate-100 text-slate-700 text-xs font-bold">
                                  <Icon name="task" size={13} />
                                  Task #{idx + 1}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => handleRemoveModalTaskRow(t.id)}
                                  className="text-slate-400 hover:text-red-600 hover:bg-red-50 p-1 rounded-md text-xs font-bold inline-flex items-center gap-1 transition-colors cursor-pointer"
                                  title="Remove Task"
                                >
                                  <Icon name="delete" size={15} />
                                  <span>Remove</span>
                                </button>
                              </div>

                              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                                <div className="sm:col-span-6 space-y-1">
                                  <input
                                    type="text"
                                    value={t.taskName}
                                    onChange={(e) => handleModalTaskChange(t.id, 'taskName', e.target.value)}
                                    placeholder="e.g. Additional task"
                                    className="w-full h-10 px-3 bg-surface-container-low border border-outline-variant/30 rounded-lg text-on-surface font-medium focus:outline-none focus:ring-2 focus:ring-primary text-sm"
                                    required
                                  />
                                </div>

                                <div className="sm:col-span-3 space-y-1">
                                  <select
                                    value={t.type || "Feature"}
                                    onChange={(e) => handleModalTaskChange(t.id, 'type', e.target.value)}
                                    className="w-full h-10 px-3 bg-surface-container-low border border-outline-variant/30 rounded-lg text-on-surface font-medium focus:outline-none focus:ring-2 focus:ring-primary text-sm cursor-pointer"
                                  >
                                    <option value="Feature">Feature</option>
                                    <option value="Updates">Updates</option>
                                    <option value="Bug">Bug</option>
                                    <option value="New Feature">New Feature</option>
                                    <option value="Correction">Correction</option>
                                  </select>
                                </div>

                                <div className="sm:col-span-3 space-y-1">
                                  {(() => {
                                    const rowVal = t.taskTime ? validateTimeInput(t.taskTime, t.timeType || 'Hours') : { isValid: true, error: null };
                                    return (
                                      <>
                                        <div className="relative">
                                          <input
                                            type="text"
                                            value={t.taskTime}
                                            onChange={(e) => handleModalTaskChange(t.id, 'taskTime', e.target.value.replace(/[^0-9.]/g, ''))}
                                            placeholder={t.timeType === "Minutes" ? "e.g. 30" : "e.g. 2 or 1.30"}
                                            className={`w-full h-10 pl-3 pr-10 bg-surface-container-low border rounded-lg text-on-surface font-medium focus:outline-none text-sm ${
                                              !rowVal.isValid
                                                ? "border-rose-500 focus:ring-2 focus:ring-rose-500 bg-rose-50/20"
                                                : "border-outline-variant/30 focus:ring-2 focus:ring-primary"
                                            }`}
                                            required
                                          />
                                          <button
                                            type="button"
                                            onClick={() => handleModalTaskChange(t.id, 'timeType', t.timeType === "Minutes" ? "Hours" : "Minutes")}
                                            className="absolute right-2 top-1/2 -translate-y-1/2 text-[11px] font-bold text-primary hover:underline uppercase bg-white px-1 py-0.5 rounded border border-slate-200 cursor-pointer"
                                            title="Click to toggle hours / mins"
                                          >
                                            {t.timeType === "Minutes" ? "min" : "hr"}
                                          </button>
                                        </div>
                                        {!rowVal.isValid && (
                                          <div className="text-[10px] text-rose-600 font-semibold mt-0.5">
                                            {rowVal.error}
                                          </div>
                                        )}
                                      </>
                                    );
                                  })()}
                                </div>

                                <div className="sm:col-span-12 space-y-1">
                                  <input
                                    type="text"
                                    value={t.description || ""}
                                    onChange={(e) => handleModalTaskChange(t.id, 'description', e.target.value)}
                                    placeholder="Task description (optional)..."
                                    className="w-full h-9 px-3 bg-surface-container-low border border-outline-variant/30 rounded-lg text-on-surface text-xs focus:outline-none focus:ring-2 focus:ring-primary"
                                  />
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}

                </div>
              )}

              {/* ================= FOOTER ================= */}
              <div className="px-6 py-4 border-t border-outline-variant/20 flex justify-end items-center gap-3 bg-white shrink-0">
                <button
                  type="button"
                  onClick={closeModal}
                  className="px-5 py-2 border border-outline-variant/30 rounded-lg font-bold text-label-md hover:bg-surface-container-low transition-colors cursor-pointer"
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  className="px-6 py-2 bg-primary text-white rounded-lg font-bold text-label-md hover:brightness-110 active:scale-[0.98] transition-all cursor-pointer shadow-md shadow-primary/10 flex items-center gap-1.5"
                >
                  <Icon
                    name={editingSubModule ? "save" : (activeExistingSub ? "task_alt" : "add")}
                    size={18}
                  />
                  {editingSubModule
                    ? "Update Sub-Module"
                    : (activeExistingSub ? "Add Task to Sub-Module" : "Add Sub-Module")}
                </button>
              </div>
            </form>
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
            canEdit={true}
            onGoToProject={handleGoToProject}
          />
        );
      })()}
    </div>
  );
};

export default SubModule;
