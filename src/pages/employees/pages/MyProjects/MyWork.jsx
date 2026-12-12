import Icon from '../../../../components/Icon';
import { TableLoader } from '../../../../components/Loader';
import React, { useState, useEffect } from "react";

import { useParams, useNavigate } from "react-router-dom";

import { useToast } from "../../../../context/ToastContext";

import { formatDateOnly } from "../../../../utils/dateFormatter";
import {
  getMyWork,
  addModuleByEmployee,
  deleteModuleByEmployee,
  updateMyModuleDetails,
  calculateTotalHoursFromDates,
  calculateExtendedEndDate,
  updateProject,
  validateModuleHours,
  calculateRemainingModuleHours,
  getCreationTime
} from "../../../../api/projectService";
import {
  validateTimeInput,
  formatDisplayTime,
  parseTimeToMinutes,
  formatMinutesToDisplay,
  calculateModuleChildAllocationMinutes,
  validateModuleTimeAgainstChildren
} from "../../../../utils/TimeValidation";
import TimeEstimationPopUp from "../../../../components/TimeEstimationPopUp";
import { broadcastProjectUpdate, subscribeProjectUpdate } from "../../../../utils/projectSync";

import { getProjectTypes } from "../../../../api/projectTypeService";

import { getPrepareModule } from "../../../../api/prepareModuleService";

import { getEditAccesses } from "../../../../api/editAccessService";

import { useConfirmation } from "../../../../context/ConfirmationContext";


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
  const containerRef = React.useRef(null);

  useEffect(() => {
    if (!isOpen) {
      setSearch(value || "");
    }
  }, [value, isOpen]);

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
    const text = typeof option === 'object' ? option.name : option;
    if (search === value) return true;
    return text.toLowerCase().includes(search.toLowerCase());
  });

  const handleSelect = (option) => {
    const val = typeof option === 'object' ? option.name : option;
    onChange(val);
    setSearch(val);
    setIsOpen(false);
  };

  const handleInputChange = (e) => {
    const val = e.target.value;
    setSearch(val);
    setIsOpen(true);
  };

  const handleKeyDown = (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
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
      setSearch(value || "");
    }
  };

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
          className="w-full px-3 py-2.5 bg-surface-container-low border border-outline-variant/30 rounded-lg text-on-surface font-medium focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent transition-all text-sm pr-10 cursor-text"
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
        <div className="absolute z-[60] w-full mt-1 bg-white border border-outline-variant/30 rounded-lg shadow-xl max-h-48 overflow-y-auto scrollbar-thin py-1">
          {filteredOptions.length > 0 ? (
            filteredOptions.map((option, idx) => {
              const text = typeof option === 'object' ? option.name : option;
              const isSelected = text === value;
              return (
                <button
                  key={idx}
                  type="button"
                  onClick={() => handleSelect(option)}
                  className={`w-full text-left px-4 py-2 text-sm transition-colors hover:bg-primary/5 flex items-center justify-between ${isSelected ? "text-primary font-bold bg-primary/5" : "text-on-surface font-medium"
                    }`}
                >
                  <span>{text}</span>
                  {isSelected && (
                    <Icon name="check" size={16} className="text-primary" />
                  )}
                </button>
              );
            })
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
                className="w-full text-left px-4 py-2 text-sm text-primary font-bold hover:bg-primary/5 flex items-center gap-1.5"
              >
                <Icon name="add" size={16} />
                Add "{search.trim()}"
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

const MyWork = () => {
  const { projectId } = useParams();
  const navigate = useNavigate();
  const toast = useToast();
  const confirm = useConfirmation();

  const [projectName, setProjectName] = useState("");
  const [employeeName, setEmployeeName] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [assignedModules, setAssignedModules] = useState([]);
  const [searchTerm, setSearchTerm] = useState("");

  // Requests Modal State
  const [isRequestModalOpen, setIsRequestModalOpen] = useState(false);
  const [requestModule, setRequestModule] = useState(null);
  const [requestType, setRequestType] = useState("Feature Request");
  const [requestMsg, setRequestMsg] = useState("");
  const [attachedFile, setAttachedFile] = useState(null);
  const [isSubmittingRequest, setIsSubmittingRequest] = useState(false);

  // Edit Status / Module Modal State
  const [isStatusModalOpen, setIsStatusModalOpen] = useState(false);
  const [editStatusModule, setEditStatusModule] = useState(null);
  const [editModuleNameInput, setEditModuleNameInput] = useState("");
  const [editModTimeType, setEditModTimeType] = useState("Hours based");
  const [editModuleHoursInput, setEditModuleHoursInput] = useState("");
  const [editModuleMinInput, setEditModuleMinInput] = useState("");
  const [selectedStatus, setSelectedStatus] = useState("");

  // Add Module Modal State
  const [isAddModuleModalOpen, setIsAddModuleModalOpen] = useState(false);
  const [newModuleName, setNewModuleName] = useState("");
  const [modTimeType, setModTimeType] = useState("Hours based");
  const [modStartDate, setModStartDate] = useState("");
  const [modEndDate, setModEndDate] = useState("");
  const [modTotalHours, setModTotalHours] = useState("");
  const [modTotalMin, setModTotalMin] = useState("");
  const [projectStartDate, setProjectStartDate] = useState("");
  const [projectEndDate, setProjectEndDate] = useState("");
  const [isAddingModule, setIsAddingModule] = useState(false);
  const [prepareModules, setPrepareModules] = useState([]);
  const [projectType, setProjectType] = useState("");

  const [projectTotalHours, setProjectTotalHours] = useState("");
  const [allProjectModules, setAllProjectModules] = useState([]);

  // Access permissions
  const [moduleCanAdd, setModuleCanAdd] = useState(false);
  const [moduleCanEdit, setModuleCanEdit] = useState(false);

  // Deadline Extension Modal State
  const [isExtensionModalOpen, setIsExtensionModalOpen] = useState(false);
  const [modalAddHours, setModalAddHours] = useState("8");
  const [extensionReason, setExtensionReason] = useState("");
  const [customReason, setCustomReason] = useState("");
  const [projectDeadlineExtensions, setProjectDeadlineExtensions] = useState([]);

  // Calculate current employee's total assigned module time
  const calculateEmployeeTotalTime = () => {
    const mins = (assignedModules || []).reduce((acc, mod) => {
      if (!mod) return acc;
      const isMin = mod.timeType === "Minutes based" || (mod.totalMin && !mod.totalHours);
      if (isMin && mod.totalMin) {
        return acc + parseTimeToMinutes(mod.totalMin, "Minutes");
      }
      if (mod.totalHours) {
        return acc + parseTimeToMinutes(mod.totalHours, "Hours");
      }
      if (mod.startDate && mod.endDate) {
        const calcStr = calculateTotalHoursFromDates(mod.startDate, mod.endDate);
        return acc + parseTimeToMinutes(calcStr, "Hours");
      }
      return acc;
    }, 0);
    return mins > 0 ? formatMinutesToDisplay(mins) : "0 hrs";
  };

  const handleOpenExtensionModal = () => {
    const isMinutesExt = isAddModuleModalOpen 
      ? modTimeType === "Minutes based"
      : editModTimeType === "Minutes based";
    
    const enteredHoursNum = isAddModuleModalOpen
      ? (isMinutesExt ? ((parseFloat(modTotalMin) || 0) / 60) : (parseFloat(modTotalHours) || 0))
      : (isMinutesExt ? ((parseFloat(editModuleMinInput) || 0) / 60) : (parseFloat(editModuleHoursInput) || 0));

    const { remainingHours } = calculateRemainingModuleHours(
      projectStartDate,
      projectEndDate,
      allProjectModules && allProjectModules.length > 0 ? allProjectModules : assignedModules,
      isAddModuleModalOpen ? null : editStatusModule?.id,
      projectTotalHours
    );
    const remainingNum = parseFloat(remainingHours) || 0;
    const neededExtraH = Math.max(0, enteredHoursNum - remainingNum);

    let defaultHours = 8;
    if (neededExtraH > 0) {
      defaultHours = Math.ceil(neededExtraH);
    }

    setModalAddHours(String(defaultHours));
    setExtensionReason("");
    setCustomReason("");
    setIsExtensionModalOpen(true);
  };

  const handleConfirmExtension = async (e) => {
    if (e && e.preventDefault) e.preventDefault();
    const addH = parseFloat(modalAddHours) || 0;
    if (addH <= 0) {
      toast.error("Please enter valid additional hours or days to increase.");
      return;
    }
    const finalReason = extensionReason === "Other" ? customReason.trim() : extensionReason.trim();
    if (!finalReason) {
      toast.error(extensionReason === "Other" ? "Please specify the custom extension reason." : "Please enter a reason for the extension.");
      return;
    }

    try {
      const currentH = parseFloat(String(projectTotalHours || 0).replace(/[^0-9.]/g, "")) || 0;
      const finalTotalH = currentH + addH;
      const newTotalHours = `${finalTotalH} hrs`;

      const extraDays = Math.ceil(addH / 8);
      let calculatedEndDate = projectEndDate || "";
      if (projectEndDate) {
        calculatedEndDate = calculateExtendedEndDate(projectEndDate, extraDays);
      }

      const newExtensionObj = {
        extendedFrom: projectEndDate || projectStartDate || new Date().toISOString().split('T')[0],
        extendedTo: calculatedEndDate || projectEndDate || "",
        reason: finalReason,
        extendedAt: new Date().toISOString(),
        addedHours: addH
      };

      const updatedExtensions = [...(projectDeadlineExtensions || []), newExtensionObj];

      const res = await updateProject(projectId, {
        endDate: calculatedEndDate || projectEndDate,
        totalHours: newTotalHours,
        deadlineExtensions: updatedExtensions
      });

      if (res && res.success) {
        broadcastProjectUpdate({
          type: 'PROJECT_UPDATED',
          projectId: projectId,
          totalHours: newTotalHours,
          endDate: calculatedEndDate
        });

        toast.success(`Project time increased by +${addH} hrs (${Math.round((addH / 8) * 100) / 100} days) successfully!`);
        setProjectTotalHours(newTotalHours);
        if (calculatedEndDate) setProjectEndDate(calculatedEndDate);
        setProjectDeadlineExtensions(updatedExtensions);
        setIsExtensionModalOpen(false);
        fetchMyWork();
      } else {
        toast.error(res?.message || "Failed to increase project time.");
      }
    } catch (err) {
      console.error("Error extending project time:", err);
      toast.error("Failed to extend project time.");
    }
  };

  const fetchMyWork = async () => {
    try {
      const res = await getMyWork(projectId);
      if (!res || !res.success) {
        toast.error("Project not found");
        navigate("/employees/my-project");
        return;
      }

      setProjectName(res.projectName || "");
      setEmployeeName(res.employeeName || "");
      if (res.projectType) {
        setProjectType(res.projectType);
      }
      if (res.projectTotalHours !== undefined) {
        setProjectTotalHours(res.projectTotalHours || "");
      }
      if (res.projectStartDate) {
        setProjectStartDate(new Date(res.projectStartDate).toISOString().split('T')[0]);
      }
      if (res.projectEndDate) {
        setProjectEndDate(new Date(res.projectEndDate).toISOString().split('T')[0]);
      }
      if (res.allModulesSummary) {
        setAllProjectModules(res.allModulesSummary);
      }
      if (res.deadlineExtensions) {
        setProjectDeadlineExtensions(res.deadlineExtensions);
      }

      // Map backend module format to frontend format
      const mappedModules = (res.modules || []).map(m => {
        const modDate = m.creationDate || m.createdAt || m.startDate || "";
        return {
          id: m._id || m.id,
          name: m.moduleName || m.name || "",
          developer: m.assignedEmployee || m.developer || "",
          developerId: m.employeeId || m.developerId || "",
          status: m.status || "Not Started",
          timeType: m.timeType || (m.totalMin ? "Minutes based" : "Hours based"),
          startDate: m.startDate ? new Date(m.startDate).toISOString().split('T')[0] : "",
          endDate: m.endDate ? new Date(m.endDate).toISOString().split('T')[0] : "",
          totalHours: m.totalHours || m.estimatedHours || "",
          totalMin: m.totalMin || "",
          createdAt: modDate ? new Date(modDate).toISOString() : "",
          creationDate: modDate ? new Date(modDate).toISOString() : "",
          childAllocationMinutes: m.childAllocationMinutes || 0,
          submodules: m.submodules || m.subModules || [],
          subModules: m.submodules || m.subModules || []
        };
      });

      mappedModules.sort((a, b) => getCreationTime(b) - getCreationTime(a));
      setAssignedModules(mappedModules);

    } catch (e) {
      console.error("Error loading my work:", e);
      toast.error("Failed to load project details from server");
    } finally {
      setIsLoading(false);
    }
  };


  // Fetch prepare modules when projectType is set
  useEffect(() => {
    const fetchPrep = async () => {
      if (!projectType) return;
      try {
        const typesRes = await getProjectTypes();
        if (typesRes.success && typesRes.data) {
          const matched = typesRes.data.find(
            pt => (pt.name && pt.name.trim().toLowerCase() === projectType.trim().toLowerCase()) ||
              (pt._id && String(pt._id) === String(projectType)) ||
              (pt.id && String(pt.id) === String(projectType))
          );
          const typeId = matched ? (matched._id || matched.id) : projectType;
          const prepRes = await getPrepareModule(typeId);
          if (prepRes.success && prepRes.data && prepRes.data.modules) {
            const mods = prepRes.data.modules.map(m => ({
              name: m.name || m.moduleName || "",
              submodules: (m.submodules || m.subModules || []).map(s => ({
                name: s.name || s.subModule || "",
                description: s.description || ""
              }))
            }));
            setPrepareModules(mods);
          }
        }
      } catch (err) {
        console.error("Error fetching prepare modules in employee mywork:", err);
      }
    };
    fetchPrep();
  }, [projectType]);

  // Fetch access permissions for current project
  useEffect(() => {
    const fetchAccess = async () => {
      try {
        const res = await getEditAccesses(projectId);
        if (res && res.success && res.editAccesses) {
          const moduleAccess = res.editAccesses.find(
            (a) => a.name && a.name.trim().toLowerCase() === "module"
          );
          setModuleCanAdd(moduleAccess?.canAdd || false);
          setModuleCanEdit(moduleAccess?.canEdit || false);
        }
      } catch (e) {
        // Access fetch failed silently
      }
    };
    if (projectId) fetchAccess();
  }, [projectId]);

  useEffect(() => {
    fetchMyWork();
  }, [projectId]);

  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <div className="text-center space-y-2">
          <Icon name="sync" size={48} className="text-primary animate-spin" />
          <p className="text-on-surface-variant font-medium">Loading details...</p>
        </div>
      </div>
    );
  }

  // Get status color helper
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

  // Determine Module Status
  const getModuleStatus = (moduleId) => {
    const mod = assignedModules.find((m) => m.id === moduleId);
    return mod?.status || "Not Started";
  };

  // Module status & rename edit helpers
  const handleOpenStatusModal = (mod) => {
    setEditStatusModule(mod);
    setEditModuleNameInput(mod.name || "");
    setSelectedStatus(mod.status || "Not Started");
    const rawHours = mod.totalHours || "";
    const cleanHours = String(rawHours).replace(/[^0-9.]/g, '').trim();
    const rawMin = mod.totalMin || "";
    const cleanMin = String(rawMin).replace(/[^0-9]/g, '').trim();

    const isMins = mod.timeType === "Minutes based" || (Boolean(cleanMin) && !cleanHours);
    setEditModTimeType(isMins ? "Minutes based" : "Hours based");

    let initialHours = cleanHours;
    let initialMin = cleanMin;

    if (!initialMin && initialHours) {
      const mins = parseTimeToMinutes(initialHours, 'Hours');
      if (mins > 0) initialMin = String(mins);
    }
    if (!initialHours && initialMin) {
      const numMins = parseInt(initialMin, 10);
      if (!isNaN(numMins) && numMins > 0) {
        if (numMins >= 60) {
          const h = Math.floor(numMins / 60);
          const rm = numMins % 60;
          initialHours = rm === 0 ? `${h}` : `${h}.${String(rm).padStart(2, '0')}`;
        } else {
          initialHours = `0.${String(numMins).padStart(2, '0')}`;
        }
      }
    }

    setEditModuleHoursInput(initialHours);
    setEditModuleMinInput(initialMin);
    setIsStatusModalOpen(true);
  };

  const handleSaveStatus = async (e) => {
    e.preventDefault();
    if (!editStatusModule) return;

    if (!editModuleNameInput.trim()) {
      toast.error("Module Name cannot be empty.");
      return;
    }

    const isMinutes = editModTimeType === "Minutes based";
    const timeValue = isMinutes ? editModuleMinInput.trim() : editModuleHoursInput.trim();

    if (!timeValue) {
      toast.error(isMinutes ? "Est. Total Minutes is required" : "Est. Total Hours is required");
      return;
    }

    // 1. Validate format & value
    const timeVal = validateTimeInput(timeValue, isMinutes ? 'Minutes' : 'Hours');
    if (!timeVal.isValid) {
      toast.error(timeVal.error);
      return;
    }

    // 2. Validate against existing child allocation (SUM of Submodules / Tasks)
    const childValidation = validateModuleTimeAgainstChildren(timeValue, editModTimeType, editStatusModule);
    if (!childValidation.isValid) {
      toast.error(childValidation.error);
      return;
    }

    // 3. Validate against project-level remaining time
    const hourValidation = validateModuleHours(
      timeValue,
      projectStartDate,
      projectEndDate,
      allProjectModules && allProjectModules.length > 0 ? allProjectModules : assignedModules,
      editStatusModule.id,
      projectTotalHours,
      editModTimeType
    );

    if (!hourValidation.valid) {
      toast.error(hourValidation.message);
      return;
    }

    try {
      const payload = {
        moduleName: editModuleNameInput.trim(),
        name: editModuleNameInput.trim(),
        timeType: editModTimeType,
        totalHours: isMinutes ? undefined : Number(editModuleHoursInput),
        totalMin: isMinutes ? editModuleMinInput.trim() : undefined,
      };

      const res = await updateMyModuleDetails(projectId, editStatusModule.id, payload);
      if (res && res.success) {
        toast.success(`Module updated successfully.`);
        fetchMyWork();
      } else {
        toast.error(res?.message || "Failed to update module");
      }
    } catch (err) {
      console.error("Error updating module details:", err);
      toast.error("Failed to update module");
    }

    setIsStatusModalOpen(false);
    setEditStatusModule(null);
  };

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Header section */}
      <div className="flex justify-between items-center">
        <div>
          <div className="flex items-center gap-1.5 text-xs font-semibold text-on-surface-variant/70 mb-1">
            <span className="cursor-pointer hover:text-primary transition-colors" onClick={() => navigate("/employees/my-project")}>Projects</span>
            <Icon name="chevron_right" size={12} className="pointer-events-none" />
            <span className="text-on-surface-variant font-bold">My Work</span>
          </div>
          <h2 className="text-headline-lg font-headline-lg text-on-surface">My Work</h2>
          <div className="flex items-center gap-3 flex-wrap mt-1">
            <p className="text-body-md text-on-surface-variant">
              Project: <span className="text-on-surface font-bold">{projectName}</span>
            </p>
            {projectTotalHours && (
              <span className="px-2.5 py-0.5 bg-primary/10 text-primary border border-primary/20 rounded-md text-xs font-semibold flex items-center gap-1">
                <Icon name="schedule" size={14} />
                <span>Est. Time: {formatDisplayTime(projectTotalHours, "Hours")}</span>
              </span>
            )}
          </div>
        </div>
        <button
          onClick={() => navigate("/employees/my-project")}
          className="px-5 py-2 border border-outline-variant/30 text-on-surface hover:text-primary hover:border-primary/50 hover:bg-primary/5 rounded-lg font-bold text-label-md transition-colors cursor-pointer flex items-center gap-1.5 text-sm"
        >
          <Icon name="arrow_back" size={18} />
          Back to Projects
        </button>
      </div>

      {/* Toolbar: Search bar on left, Hours & Extend Deadline & Add Module on right */}
      <div className="flex flex-col md:flex-row justify-between items-stretch md:items-center gap-4 flex-wrap">
        {/* Search bar on left */}
        <div className="relative w-full sm:w-[280px] lg:w-[350px] flex-shrink-0">
          <Icon name="search" size={20} className="absolute left-3 top-1/2 -translate-y-1/2 text-on-surface-variant pointer-events-none" />
          <input
            type="text"
            placeholder="Search modules..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full h-11 bg-surface-container-low border border-outline-variant/30 rounded-lg pl-11 pr-10 text-sm text-on-surface placeholder:text-on-surface-variant/70 focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent transition-all"
          />
          {searchTerm && (
            <button
              onClick={() => setSearchTerm("")}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-on-surface-variant hover:text-on-surface cursor-pointer"
            >
              <Icon name="close" size={18} />
            </button>
          )}
        </div>

        {/* Right Actions & Badge */}
        <div className="flex items-center gap-3 flex-wrap">
          {moduleCanAdd && (
            <button
              onClick={() => {
                setNewModuleName("");
                setModTimeType("Hours based");
                setModStartDate(projectStartDate || "");
                setModEndDate(projectEndDate || "");
                setModTotalHours("");
                setModTotalMin("");
                setIsAddModuleModalOpen(true);
              }}
              className="h-10 px-5 bg-primary text-white rounded-lg font-bold text-sm hover:brightness-110 active:scale-[0.98] transition-all cursor-pointer shadow-md shadow-primary/20 flex items-center gap-2 flex-shrink-0"
            >
              <Icon name="add" size={18} />
              Add Module
            </button>
          )}

          {/* Hours Badge in center */}
          {projectStartDate && projectEndDate && (() => {
            const { displayTotal, displayRemaining, projTotalHours, remainingHours } = calculateRemainingModuleHours(
              projectStartDate,
              projectEndDate,
              allProjectModules && allProjectModules.length > 0 ? allProjectModules : assignedModules,
              null,
              projectTotalHours
            );
            const showTotal = displayTotal || `${projTotalHours} hrs`;
            const showRemaining = displayRemaining || `${remainingHours} hrs`;
            const employeeDisplayTime = calculateEmployeeTotalTime();
            return (
              <div
                className="h-10 px-3.5 bg-surface-container-low border border-outline-variant/30 rounded-lg text-xs font-semibold text-slate-700 flex items-center gap-1.5 whitespace-nowrap shadow-xs"
                title={`Total Time: ${showTotal} | Your Time: ${employeeDisplayTime} | Remaining Time: ${showRemaining}`}
              >
                <Icon name="schedule" size={16} className="text-primary" />
                <span>
                  Total Hrs: <strong className="text-slate-900 font-bold">{showTotal}</strong>
                </span>
                <span className="text-slate-300 font-bold mx-0.5">/</span>
                <span>
                  Your Time: <strong className="text-blue-600 font-bold">{employeeDisplayTime}</strong>
                </span>
                <span className="text-slate-300 font-bold mx-0.5">/</span>
                <span className="text-emerald-600 font-bold">
                  Remaining Hrs: {showRemaining}
                </span>
              </div>
            );
          })()}
        </div>
      </div>

      {/* Modules Table */}
      <div className="bg-white rounded-xl shadow-sm border border-outline-variant/30 overflow-hidden">
        {(() => {
          const hasModuleHours = assignedModules.some(m => m.totalHours || m.timeType === "Hours based");
          const showModuleHoursColumn = true;

          const formatDisplayHours = (val) => {
            if (!val && val !== 0) return "—";
            const str = String(val).trim();
            const clean = str.replace(/\s*(hours?|hrs?)\s*$/i, "").trim();
            return clean ? `${clean} hrs` : "—";
          };

          const filteredModules = (assignedModules || []).filter((mod) => {
            if (!searchTerm.trim()) return true;
            const term = searchTerm.toLowerCase();
            return (
              (mod.name && mod.name.toLowerCase().includes(term)) ||
              (mod.status && mod.status.toLowerCase().includes(term))
            );
          });

          return (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse min-w-[700px]">
                <thead>
                  <tr className="bg-surface-container/30 border-b border-outline-variant/20">
                    <th className="py-3 px-4 text-xs font-bold text-on-surface-variant uppercase tracking-wider w-[60px]">
                      S.No.
                    </th>
                    <th className="py-3 px-4 text-xs font-bold text-on-surface-variant uppercase tracking-wider w-[180px]">
                      Module Name
                    </th>
                    <th className="py-3 px-4 text-xs font-bold text-on-surface-variant uppercase tracking-wider w-[140px]">
                      Creation Date
                    </th>
                    <th className="py-3 px-4 text-xs font-bold text-on-surface-variant uppercase tracking-wider w-[120px]">
                      Est. Time
                    </th>
                    <th className="py-3 px-4 text-xs font-bold text-on-surface-variant uppercase tracking-wider w-[240px] text-center">
                      Action
                    </th>
                    <th className="py-3 px-4 text-xs font-bold text-on-surface-variant uppercase tracking-wider w-[120px]">
                      Status
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-outline-variant/20">
                  {isLoading ? (
                    <TableLoader
                      colSpan={5 + (showModuleHoursColumn ? 1 : 0)}
                      message="Loading modules..."
                      subMessage="Fetching module details and timelines."
                      icon="view_module"
                    />
                  ) : filteredModules && filteredModules.length > 0 ? (
                    filteredModules.map((mod, index) => {
                      const mStatus = getModuleStatus(mod.id);

                      return (
                        <tr key={mod.id} className="hover:bg-surface-container-lowest/50 transition-colors">
                          <td className="py-3 px-4 text-sm font-semibold text-on-surface-variant w-[60px]">
                            {index + 1}
                          </td>
                          <td className="py-3 px-4">
                            <span className="font-semibold text-on-surface text-sm">{mod.name}</span>
                          </td>
                          <td className="py-3 px-4 text-xs font-medium text-on-surface-variant w-[140px]">
                            {(mod.createdAt || mod.creationDate || mod.startDate) ? formatDateOnly(mod.createdAt || mod.creationDate || mod.startDate) : <span className="text-on-surface-variant/40 italic">Not set</span>}
                          </td>
                          {showModuleHoursColumn && (
                            <td className="py-3 px-4 text-xs font-bold text-primary w-[120px]">
                              {(() => {
                                if (mod.timeType === "Minutes based" && mod.totalMin) {
                                  return <span>{formatDisplayTime(mod.totalMin, "Minutes")}</span>;
                                }
                                if (mod.totalHours) {
                                  return <span>{formatDisplayTime(mod.totalHours, "Hours")}</span>;
                                }
                                if (mod.startDate && mod.endDate) {
                                  return <span>{formatDisplayTime(calculateTotalHoursFromDates(mod.startDate, mod.endDate), "Hours")}</span>;
                                }
                                return <span className="text-on-surface-variant/40 font-normal italic">—</span>;
                              })()}
                            </td>
                          )}

                          <td className="py-3 px-4 text-center w-[240px]">
                            <div className="flex justify-center items-center gap-1.5">
                              {moduleCanEdit && (
                                <button
                                  onClick={() => handleOpenStatusModal(mod)}
                                  className="p-1.5 text-on-secondary-container hover:text-primary hover:bg-surface-container rounded-lg transition-colors cursor-pointer flex items-center justify-center"
                                  title="Edit Module"
                                >
                                  <Icon name="edit" size={18} />
                                </button>
                              )}
                              <button
                                onClick={() => navigate(`/employees/my-project/${projectId}/my-work/${mod.id}/submodules`)}
                                className="px-3 py-1.5 bg-primary text-white rounded-lg font-bold text-xs hover:brightness-110 active:scale-[0.98] transition-all cursor-pointer shadow-md shadow-primary/10 flex items-center justify-center"
                                title="Sub-Modules"
                              >
                                Manage Submodule
                              </button>
                              {moduleCanEdit && mod.status !== "Completed" && (
                                <button
                                  onClick={async () => {
                                    const ok = await confirm({
                                      title: "Delete Module",
                                      message: `Are you sure you want to delete module "${mod.name}"? All sub-modules inside will also be deleted. This cannot be undone.`,
                                      confirmText: "Delete",
                                      cancelText: "Cancel",
                                      type: "danger"
                                    });
                                    if (!ok) return;
                                    try {
                                      const res = await deleteModuleByEmployee(projectId, mod.id);
                                      if (res && res.success) {
                                        toast.success(`Module "${mod.name}" deleted.`);
                                        fetchMyWork();
                                      } else {
                                        toast.error(res?.message || "Failed to delete module");
                                      }
                                    } catch (err) {
                                      toast.error("Failed to delete module");
                                    }
                                  }}
                                  className="p-1.5 text-error hover:bg-error/10 rounded-lg transition-colors cursor-pointer flex items-center justify-center"
                                  title="Delete Module"
                                >
                                  <Icon name="delete" size={18} />
                                </button>
                              )}
                            </div>
                          </td>
                          <td className="py-3 px-4 text-sm font-semibold w-[120px]">
                            <span className={`inline-block px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${getStatusColor(mod.status || "Not Started")}`}>
                              {mod.status || "Not Started"}
                            </span>
                          </td>
                        </tr>
                      );
                    })
                  ) : (
                    <tr>
                      <td colSpan={5 + (showModuleHoursColumn ? 1 : 0)} className="py-12 text-center text-sm text-on-surface-variant font-medium">
                        {searchTerm ? "No modules match your search." : "No modules assigned to you for this project."}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          );
        })()}
      </div>




      {/* Edit Module Status Modal */}
      {isStatusModalOpen && editStatusModule && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
          {/* Backdrop overlay */}
          <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={() => setIsStatusModalOpen(false)} />

          {/* Modal Container */}
          <div className="bg-white rounded-xl shadow-xl w-full max-w-[440px] overflow-hidden relative z-10 animate-toast-in border border-outline-variant/30 flex flex-col">
            <div className="px-6 py-4 border-b border-outline-variant/20 flex justify-between items-center bg-gradient-to-r from-primary/5 to-transparent flex-shrink-0">
              <div className="flex items-center gap-3 flex-wrap">
                <h3 className="text-title-md font-bold text-on-surface flex items-center gap-2">
                  <Icon name="edit_note" size={22} className="text-primary" />
                  Edit Module
                </h3>
                {(projectTotalHours || (projectStartDate && projectEndDate)) && (() => {
                  const { displayTotal, displayRemaining, projTotalHours, remainingHours } = calculateRemainingModuleHours(
                    projectStartDate,
                    projectEndDate,
                    allProjectModules && allProjectModules.length > 0 ? allProjectModules : assignedModules,
                    editStatusModule.id,
                    projectTotalHours
                  );
                  if (!projTotalHours || projTotalHours === "0") return null;
                  const showTotal = displayTotal || `${projTotalHours} hrs`;
                  const showRemaining = displayRemaining || `${remainingHours} hrs`;
                  const employeeDisplayTime = calculateEmployeeTotalTime();
                  return (
                    <div
                      className="px-2.5 py-1 bg-primary/10 border border-primary/20 rounded-lg text-xs font-semibold text-primary flex items-center gap-1 whitespace-nowrap shadow-xs"
                      title={`Total: ${showTotal} | Your Time: ${employeeDisplayTime} | Remaining: ${showRemaining}`}
                    >
                      <Icon name="schedule" size={15} className="text-primary" />
                      <span>
                        Total: <strong>{showTotal}</strong> / Your: <strong>{employeeDisplayTime}</strong> / Rem: <strong>{showRemaining}</strong>
                      </span>
                    </div>
                  );
                })()}
              </div>
              <button
                type="button"
                onClick={() => setIsStatusModalOpen(false)}
                className="text-on-surface-variant hover:text-on-surface p-1 rounded-lg hover:bg-surface-container transition-colors cursor-pointer flex items-center justify-center"
              >
                <Icon name="close" size={20} />
              </button>
            </div>

            <form onSubmit={handleSaveStatus}>
              <div className="p-6 space-y-4">
                {/* Module Name Input */}
                <div className="space-y-1">
                  <label className="font-semibold text-sm text-[#4b5563]" htmlFor="moduleNameInput">
                    Module Name <span className="text-error">*</span>
                  </label>
                  <input
                    id="moduleNameInput"
                    type="text"
                    value={editModuleNameInput}
                    onChange={(e) => setEditModuleNameInput(e.target.value)}
                    placeholder="Enter module name"
                    required
                    className="w-full h-11 px-3 bg-surface-container-low border border-outline-variant/30 rounded-lg text-on-surface font-medium focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent transition-all text-sm"
                  />
                </div>

                {/* Time Type Selector */}
                <div className="space-y-1.5">
                  <label className="font-semibold text-sm text-[#4b5563]">
                    Time Type <span className="text-error">*</span>
                  </label>
                  <div className="flex gap-2">
                    {["Hours based", "Minutes based"].map((type) => (
                      <button
                        key={type}
                        type="button"
                        onClick={() => {
                          if (type === editModTimeType) return;
                          setEditModTimeType(type);
                          if (type === "Minutes based") {
                            if (editModuleHoursInput) {
                              const cleanH = String(editModuleHoursInput).replace(/[^0-9.]/g, '').trim();
                              if (cleanH) {
                                const mins = parseTimeToMinutes(cleanH, 'Hours');
                                if (mins > 0) setEditModuleMinInput(String(mins));
                              }
                            }
                          } else {
                            if (editModuleMinInput) {
                              const cleanM = String(editModuleMinInput).replace(/[^0-9]/g, '').trim();
                              const numMins = parseInt(cleanM, 10);
                              if (!isNaN(numMins) && numMins > 0) {
                                if (numMins >= 60) {
                                  const h = Math.floor(numMins / 60);
                                  const rm = numMins % 60;
                                  setEditModuleHoursInput(rm === 0 ? `${h}` : `${h}.${String(rm).padStart(2, '0')}`);
                                } else {
                                  setEditModuleHoursInput(`0.${String(numMins).padStart(2, '0')}`);
                                }
                              }
                            }
                          }
                        }}
                        className={`flex-1 py-2 px-3 rounded-lg text-sm font-semibold border transition-all cursor-pointer ${
                          editModTimeType === type
                            ? "bg-primary text-white border-primary shadow-md shadow-primary/20"
                            : "bg-surface-container-low border-outline-variant/30 text-on-surface-variant hover:border-primary/50"
                        }`}
                      >
                        {type === "Hours based" ? "⏱ Hours" : "⏲ Minutes"}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Conditional Time Input */}
                {editModTimeType === "Hours based" ? (
                  <div className="space-y-1">
                    <div className="flex items-center justify-between">
                      <label className="font-semibold text-sm text-[#4b5563]" htmlFor="editModHours">
                        Est. Total Hours <span className="text-error">*</span>
                      </label>
                      <button
                        type="button"
                        onClick={handleOpenExtensionModal}
                        className="px-2.5 py-1 bg-primary/10 hover:bg-primary text-primary hover:text-white rounded-md font-bold text-[11px] border border-primary/30 transition-all cursor-pointer shadow-xs flex items-center gap-1 active:scale-95"
                        title="Extend project deadline to get more hours"
                      >
                        <Icon name="more_time" size={14} />
                        Increase Time
                      </button>
                    </div>
                    {(() => {
                      const { remainingHours } = calculateRemainingModuleHours(
                        projectStartDate,
                        projectEndDate,
                        allProjectModules && allProjectModules.length > 0 ? allProjectModules : assignedModules,
                        editStatusModule?.id,
                        projectTotalHours
                      );
                      const remNum = parseFloat(remainingHours) || 0;
                      const enteredHoursNum = parseFloat(editModuleHoursInput) || 0;
                      const isHoursOver = enteredHoursNum > remNum;
                      const timeValidation = editModuleHoursInput ? validateTimeInput(editModuleHoursInput, 'Hours') : { isValid: true, error: null };

                      const childAllocMinutes = calculateModuleChildAllocationMinutes(editStatusModule);
                      const enteredMinutes = parseTimeToMinutes(editModuleHoursInput, 'Hours');
                      const isBelowChildAlloc = Boolean(editModuleHoursInput && childAllocMinutes > 0 && enteredMinutes < childAllocMinutes);

                      return (
                        <>
                          <input
                            id="editModHours"
                            type="text"
                            required
                            value={editModuleHoursInput}
                            onChange={(e) => setEditModuleHoursInput(e.target.value.replace(/[^0-9.]/g, ''))}
                            className={`w-full h-11 px-3 bg-surface-container-low border rounded-lg text-on-surface font-medium focus:outline-none text-sm transition-colors ${
                              !timeValidation.isValid || isHoursOver || isBelowChildAlloc
                                ? "border-rose-500 focus:ring-2 focus:ring-rose-500 bg-rose-50/20"
                                : "border-outline-variant/30 focus:ring-2 focus:ring-primary"
                            }`}
                            placeholder="e.g. 2, 4, 5.30"
                          />
                          {!timeValidation.isValid && (
                            <div className="flex items-start gap-1.5 text-xs text-rose-600 font-semibold mt-1.5 bg-rose-50 border border-rose-200 rounded-lg p-2.5">
                              <Icon name="error_outline" size={16} className="text-rose-500 flex-shrink-0 mt-0.5" />
                              <div className="flex-1">
                                <span>{timeValidation.error}</span>
                              </div>
                            </div>
                          )}
                          {timeValidation.isValid && isBelowChildAlloc && (
                            <div className="flex items-start gap-1.5 text-xs text-rose-600 font-semibold mt-1.5 bg-rose-50 border border-rose-200 rounded-lg p-2.5">
                              <Icon name="error_outline" size={16} className="text-rose-500 flex-shrink-0 mt-0.5" />
                              <div className="flex-1">
                                <span>
                                  Module time cannot be less than the existing child allocation of <strong>{formatMinutesToDisplay(childAllocMinutes)}</strong>.
                                </span>
                              </div>
                            </div>
                          )}
                          {timeValidation.isValid && !isBelowChildAlloc && isHoursOver && (
                            <div className="flex items-start gap-1.5 text-xs text-rose-600 font-semibold mt-1.5 bg-rose-50 border border-rose-200 rounded-lg p-2.5">
                              <Icon name="warning" size={16} className="text-rose-500 flex-shrink-0 mt-0.5" />
                              <div className="flex-1">
                                <span>
                                  Entered time exceeds available project time (<strong>{formatDisplayTime(remNum, 'Hours')}</strong>). Click{" "}
                                  <button
                                    type="button"
                                    onClick={handleOpenExtensionModal}
                                    className="underline font-bold text-rose-700 hover:text-rose-900 cursor-pointer"
                                  >
                                    Increase Time
                                  </button>{" "}
                                  to extend project time.
                                </span>
                              </div>
                            </div>
                          )}
                        </>
                      );
                    })()}
                  </div>
                ) : (
                  <div className="space-y-1">
                    <div className="flex items-center justify-between">
                      <label className="font-semibold text-sm text-[#4b5563]" htmlFor="editModMin">
                        Est. Total Minutes <span className="text-error">*</span>
                      </label>
                      <button
                        type="button"
                        onClick={handleOpenExtensionModal}
                        className="px-2.5 py-1 bg-primary/10 hover:bg-primary text-primary hover:text-white rounded-md font-bold text-[11px] border border-primary/30 transition-all cursor-pointer shadow-xs flex items-center gap-1 active:scale-95"
                        title="Extend project deadline to get more hours"
                      >
                        <Icon name="more_time" size={14} />
                        Increase Time
                      </button>
                    </div>
                    {(() => {
                      const { remainingHours, remainingMinutes } = calculateRemainingModuleHours(
                        projectStartDate,
                        projectEndDate,
                        allProjectModules && allProjectModules.length > 0 ? allProjectModules : assignedModules,
                        editStatusModule?.id,
                        projectTotalHours
                      );
                      const remainingMinNum = remainingMinutes !== undefined ? remainingMinutes : Math.round((parseFloat(remainingHours) || 0) * 60);
                      const enteredMinNum = parseFloat(editModuleMinInput) || 0;
                      const isMinOver = enteredMinNum > remainingMinNum;
                      const timeValidation = editModuleMinInput ? validateTimeInput(editModuleMinInput, 'Minutes') : { isValid: true, error: null };

                      const childAllocMinutes = calculateModuleChildAllocationMinutes(editStatusModule);
                      const enteredMinutes = parseTimeToMinutes(editModuleMinInput, 'Minutes');
                      const isBelowChildAlloc = Boolean(editModuleMinInput && childAllocMinutes > 0 && enteredMinutes < childAllocMinutes);

                      return (
                        <>
                          <input
                            id="editModMin"
                            type="text"
                            required
                            value={editModuleMinInput}
                            onChange={(e) => setEditModuleMinInput(e.target.value.replace(/[^0-9.]/g, ''))}
                            className={`w-full h-11 px-3 bg-surface-container-low border rounded-lg text-on-surface font-medium focus:outline-none text-sm transition-colors ${
                              !timeValidation.isValid || isMinOver || isBelowChildAlloc
                                ? "border-rose-500 focus:ring-2 focus:ring-rose-500 bg-rose-50/20"
                                : "border-outline-variant/30 focus:ring-2 focus:ring-primary"
                            }`}
                            placeholder="e.g. 30, 45, 90"
                          />
                          {!timeValidation.isValid && (
                            <div className="flex items-start gap-1.5 text-xs text-rose-600 font-semibold mt-1.5 bg-rose-50 border border-rose-200 rounded-lg p-2.5">
                              <Icon name="error_outline" size={16} className="text-rose-500 flex-shrink-0 mt-0.5" />
                              <div className="flex-1">
                                <span>{timeValidation.error}</span>
                              </div>
                            </div>
                          )}
                          {timeValidation.isValid && isBelowChildAlloc && (
                            <div className="flex items-start gap-1.5 text-xs text-rose-600 font-semibold mt-1.5 bg-rose-50 border border-rose-200 rounded-lg p-2.5">
                              <Icon name="error_outline" size={16} className="text-rose-500 flex-shrink-0 mt-0.5" />
                              <div className="flex-1">
                                <span>
                                  Module time cannot be less than the existing child allocation of <strong>{formatMinutesToDisplay(childAllocMinutes)}</strong>.
                                </span>
                              </div>
                            </div>
                          )}
                          {timeValidation.isValid && !isBelowChildAlloc && isMinOver && (
                            <div className="flex items-start gap-1.5 text-xs text-rose-600 font-semibold mt-1.5 bg-rose-50 border border-rose-200 rounded-lg p-2.5">
                              <Icon name="warning" size={16} className="text-rose-500 flex-shrink-0 mt-0.5" />
                              <div className="flex-1">
                                <span>
                                  Entered time exceeds available project time (<strong>{remainingMinNum} mins</strong>). Click{" "}
                                  <button
                                    type="button"
                                    onClick={handleOpenExtensionModal}
                                    className="underline font-bold text-rose-700 hover:text-rose-900 cursor-pointer"
                                  >
                                    Increase Time
                                  </button>{" "}
                                  to extend project time.
                                </span>
                              </div>
                            </div>
                          )}
                        </>
                      );
                    })()}
                  </div>
                )}
              </div>

              {/* Submit / Cancel Buttons */}
              <div className="px-6 py-4 border-t border-outline-variant/20 flex justify-end gap-3 bg-surface-container-low/40">
                <button
                  type="button"
                  onClick={() => setIsStatusModalOpen(false)}
                  className="px-5 py-2 border border-outline-variant/30 rounded-lg font-bold text-label-md hover:bg-surface-container-low transition-colors cursor-pointer text-sm"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-6 py-2 bg-primary text-white rounded-lg font-bold text-label-md hover:brightness-110 active:scale-[0.98] transition-all cursor-pointer shadow-md shadow-primary/10 flex items-center gap-1.5 text-sm"
                >
                  <Icon name="save" size={18} />
                  Save Changes
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {/* Add Module Modal */}
      {isAddModuleModalOpen && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
          <div
            className="absolute inset-0 bg-black/50 backdrop-blur-sm"
            onClick={() => {
              if (!isAddingModule) setIsAddModuleModalOpen(false);
            }}
          />
          <div className="bg-white rounded-xl shadow-xl w-full max-w-[420px] overflow-visible relative z-10 animate-toast-in border border-outline-variant/30 flex flex-col">
            {/* Header */}
            <div className="px-6 py-4 border-b border-outline-variant/20 flex justify-between items-center bg-gradient-to-r from-primary/5 to-transparent flex-shrink-0 rounded-t-xl">
              <div className="flex items-center gap-3 flex-wrap">
                <h3 className="text-title-md font-bold text-on-surface flex items-center gap-2">
                  <Icon name="add_box" size={22} className="text-primary" />
                  Add New Module
                </h3>
                {projectStartDate && projectEndDate && (() => {
                  const { displayTotal, displayRemaining, projTotalHours, remainingHours } = calculateRemainingModuleHours(
                    projectStartDate,
                    projectEndDate,
                    allProjectModules && allProjectModules.length > 0 ? allProjectModules : assignedModules,
                    null,
                    projectTotalHours
                  );
                  const showTotal = displayTotal || `${projTotalHours} hrs`;
                  const showRemaining = displayRemaining || `${remainingHours} hrs`;
                  if (!projTotalHours || projTotalHours === "0") return null;
                  const employeeDisplayTime = calculateEmployeeTotalTime();
                  return (
                    <div
                      className="px-2.5 py-1 bg-primary/10 border border-primary/20 rounded-lg text-xs font-semibold text-primary flex items-center gap-1 whitespace-nowrap shadow-xs"
                      title={`Total: ${showTotal} | Your Time: ${employeeDisplayTime} | Remaining: ${showRemaining}`}
                    >
                      <Icon name="schedule" size={15} className="text-primary" />
                      <span>
                        Total: <strong>{showTotal}</strong> / Your: <strong>{employeeDisplayTime}</strong> / Rem: <strong>{showRemaining}</strong>
                      </span>
                    </div>
                  );
                })()}
              </div>
              <button
                type="button"
                onClick={() => setIsAddModuleModalOpen(false)}
                disabled={isAddingModule}
                className="text-on-surface-variant hover:text-on-surface p-1 rounded-lg hover:bg-surface-container transition-colors cursor-pointer flex items-center justify-center disabled:opacity-40"
              >
                <Icon name="close" size={20} />
              </button>
            </div>

            {/* Form */}
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!newModuleName.trim()) {
                  toast.error("Please enter or select a module name");
                  return;
                }

                const isMinutes = modTimeType === "Minutes based";
                const timeValue = isMinutes ? modTotalMin.trim() : modTotalHours.trim();

                if (!timeValue) {
                  toast.error(isMinutes ? "Est. Total Minutes is required" : "Est. Total Hours is required");
                  return;
                }

                // 1. Validate format & value
                const timeVal = validateTimeInput(timeValue, isMinutes ? 'Minutes' : 'Hours');
                if (!timeVal.isValid) {
                  toast.error(timeVal.error);
                  return;
                }

                // 2. Validate against Project total time
                const hoursVal = validateModuleHours(
                  timeValue,
                  projectStartDate,
                  projectEndDate,
                  allProjectModules && allProjectModules.length > 0 ? allProjectModules : assignedModules,
                  null,
                  projectTotalHours,
                  modTimeType
                );
                if (!hoursVal.valid) {
                  toast.error(hoursVal.message);
                  return;
                }

                setIsAddingModule(true);
                try {
                  const selectedName = newModuleName.trim();
                  const foundPrepMod = prepareModules.find(
                    pm => pm.name && pm.name.trim().toLowerCase() === selectedName.toLowerCase()
                  );
                  let subModulesToPass = [];
                  if (foundPrepMod && foundPrepMod.submodules && foundPrepMod.submodules.length > 0) {
                    subModulesToPass = foundPrepMod.submodules.map(s => ({
                      subModule: s.name,
                      description: s.description || ""
                    }));
                  }

                  const extraFields = isMinutes
                    ? { totalMin: timeValue, totalHours: undefined }
                    : { totalHours: timeValue, estimatedHours: timeValue };

                  const res = await addModuleByEmployee(projectId, selectedName, subModulesToPass, {
                    timeType: modTimeType,
                    startDate: null,
                    endDate: null,
                    ...extraFields,
                  });
                  if (res && res.success) {
                    if (subModulesToPass.length > 0) {
                      toast.success(`Module "${selectedName}" added with ${subModulesToPass.length} submodule(s) from template!`);
                    } else {
                      toast.success(`Module "${selectedName}" added successfully!`);
                    }
                    setIsAddModuleModalOpen(false);
                    setNewModuleName("");
                    setModTotalMin("");
                    fetchMyWork();
                  } else {
                    toast.error(res?.message || "Failed to add module");
                  }
                } catch (err) {
                  console.error("Add module error:", err);
                  toast.error("Failed to add module. Please try again.");
                } finally {
                  setIsAddingModule(false);
                }
              }}
              className="flex flex-col"
            >
              <div className="p-6 space-y-4">
                {/* Info banner */}
                <div className="p-3 bg-primary/5 rounded-lg border border-primary/20 text-xs text-primary font-medium flex items-start gap-2">
                  <Icon name="info" size={16} className="mt-0.5 flex-shrink-0" />
                  <span>This module will be automatically assigned to you ({employeeName || "you"}).</span>
                </div>

                {/* Module Name Input / SearchableSelect */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label className="font-semibold text-sm text-[#4b5563]" htmlFor="newModuleNameInput">
                      Module Name <span className="text-error">*</span>
                    </label>
                    {prepareModules.length > 0 && (
                      <span className="text-[11px] text-primary font-semibold">
                        ({prepareModules.length} prepare modules available)
                      </span>
                    )}
                  </div>
                  <SearchableSelect
                    id="newModuleNameInput"
                    value={newModuleName}
                    onChange={(val) => setNewModuleName(val)}
                    options={prepareModules.map(pm => pm.name)}
                    placeholder="Search/Select prepare module or type custom..."
                    allowCustom={true}
                  />
                </div>

                {/* Time Type Selector */}
                <div className="space-y-1.5">
                  <label className="font-semibold text-sm text-[#4b5563]">Time Type <span className="text-error">*</span></label>
                  <div className="flex gap-2">
                    {["Hours based", "Minutes based"].map((type) => (
                      <button
                        key={type}
                        type="button"
                        onClick={() => {
                          if (type === modTimeType) return;
                          setModTimeType(type);
                          if (type === "Minutes based") {
                            if (modTotalHours) {
                              const cleanH = String(modTotalHours).replace(/[^0-9.]/g, '').trim();
                              if (cleanH) {
                                const mins = parseTimeToMinutes(cleanH, 'Hours');
                                if (mins > 0) setModTotalMin(String(mins));
                              }
                            }
                          } else {
                            if (modTotalMin) {
                              const cleanM = String(modTotalMin).replace(/[^0-9]/g, '').trim();
                              const numMins = parseInt(cleanM, 10);
                              if (!isNaN(numMins) && numMins > 0) {
                                if (numMins >= 60) {
                                  const h = Math.floor(numMins / 60);
                                  const rm = numMins % 60;
                                  setModTotalHours(rm === 0 ? `${h}` : `${h}.${String(rm).padStart(2, '0')}`);
                                } else {
                                  setModTotalHours(`0.${String(numMins).padStart(2, '0')}`);
                                }
                              }
                            }
                          }
                        }}
                        className={`flex-1 py-2 px-3 rounded-lg text-sm font-semibold border transition-all cursor-pointer ${
                          modTimeType === type
                            ? "bg-primary text-white border-primary shadow-md shadow-primary/20"
                            : "bg-surface-container-low border-outline-variant/30 text-on-surface-variant hover:border-primary/50"
                        }`}
                      >
                        {type === "Hours based" ? "⏱ Hours" : "⏲ Minutes"}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Conditional Time Input */}
                {modTimeType === "Hours based" ? (
                  <div className="space-y-1">
                    <div className="flex items-center justify-between">
                      <label className="font-semibold text-sm text-[#4b5563]" htmlFor="empModTotalHours">
                        Est. Total Hours <span className="text-error">*</span>
                      </label>
                      <button
                        type="button"
                        onClick={handleOpenExtensionModal}
                        className="px-2.5 py-1 bg-primary/10 hover:bg-primary text-primary hover:text-white rounded-md font-bold text-[11px] border border-primary/30 transition-all cursor-pointer shadow-xs flex items-center gap-1 active:scale-95"
                        title="Extend project deadline to get more hours"
                      >
                        <Icon name="more_time" size={14} />
                        Increase Time
                      </button>
                    </div>
                    {(() => {
                      const { remainingHours } = calculateRemainingModuleHours(
                        projectStartDate,
                        projectEndDate,
                        allProjectModules && allProjectModules.length > 0 ? allProjectModules : assignedModules,
                        null,
                        projectTotalHours
                      );
                      const remNum = parseFloat(remainingHours) || 0;
                      const enteredHoursNum = parseFloat(modTotalHours) || 0;
                      const isHoursOver = enteredHoursNum > remNum;
                      const timeValidation = modTotalHours ? validateTimeInput(modTotalHours, 'Hours') : { isValid: true, error: null };

                      return (
                        <>
                          <input
                            id="empModTotalHours"
                            type="text"
                            required
                            value={modTotalHours}
                            onChange={(e) => setModTotalHours(e.target.value.replace(/[^0-9.]/g, ''))}
                            className={`w-full px-3 py-2 bg-surface-container-low border rounded-lg text-on-surface font-medium focus:outline-none text-sm transition-colors ${
                              !timeValidation.isValid || isHoursOver
                                ? "border-rose-500 focus:ring-2 focus:ring-rose-500 bg-rose-50/20"
                                : "border-outline-variant/30 focus:ring-2 focus:ring-primary"
                            }`}
                            placeholder="e.g. 40"
                          />
                          {timeValidation.isValid && isHoursOver && (
                            <div className="flex items-start gap-1.5 text-xs text-rose-600 font-semibold mt-1.5 bg-rose-50 border border-rose-200 rounded-lg p-2.5">
                              <Icon name="warning" size={16} className="text-rose-500 flex-shrink-0 mt-0.5" />
                              <div className="flex-1">
                                <span>
                                  Entered time exceeds available project time (<strong>{formatDisplayTime(remNum, 'Hours')}</strong>). Click{" "}
                                  <button
                                    type="button"
                                    onClick={handleOpenExtensionModal}
                                    className="underline font-bold text-rose-700 hover:text-rose-900 cursor-pointer"
                                  >
                                    Increase Time
                                  </button>{" "}
                                  to extend project time.
                                </span>
                              </div>
                            </div>
                          )}
                        </>
                      );
                    })()}
                  </div>
                ) : (
                  <div className="space-y-1">
                    <div className="flex items-center justify-between">
                      <label className="font-semibold text-sm text-[#4b5563]" htmlFor="empModTotalMin">
                        Est. Total Minutes <span className="text-error">*</span>
                      </label>
                      <button
                        type="button"
                        onClick={handleOpenExtensionModal}
                        className="px-2.5 py-1 bg-primary/10 hover:bg-primary text-primary hover:text-white rounded-md font-bold text-[11px] border border-primary/30 transition-all cursor-pointer shadow-xs flex items-center gap-1 active:scale-95"
                        title="Extend project deadline to get more hours"
                      >
                        <Icon name="more_time" size={14} />
                        Increase Time
                      </button>
                    </div>
                    {(() => {
                      const { remainingHours, remainingMinutes } = calculateRemainingModuleHours(
                        projectStartDate,
                        projectEndDate,
                        allProjectModules && allProjectModules.length > 0 ? allProjectModules : assignedModules,
                        null,
                        projectTotalHours
                      );
                      const remainingMinNum = remainingMinutes !== undefined ? remainingMinutes : Math.round((parseFloat(remainingHours) || 0) * 60);
                      const enteredMinNum = parseFloat(modTotalMin) || 0;
                      const isMinOver = enteredMinNum > remainingMinNum;
                      const timeValidation = modTotalMin ? validateTimeInput(modTotalMin, 'Minutes') : { isValid: true, error: null };

                      return (
                        <>
                          <input
                            id="empModTotalMin"
                            type="text"
                            required
                            value={modTotalMin}
                            onChange={(e) => setModTotalMin(e.target.value.replace(/[^0-9.]/g, ''))}
                            className={`w-full px-3 py-2 bg-surface-container-low border rounded-lg text-on-surface font-medium focus:outline-none text-sm transition-colors ${
                              !timeValidation.isValid || isMinOver
                                ? "border-rose-500 focus:ring-2 focus:ring-rose-500 bg-rose-50/20"
                                : "border-outline-variant/30 focus:ring-2 focus:ring-primary"
                            }`}
                            placeholder="e.g. 90"
                          />
                          {timeValidation.isValid && isMinOver && (
                            <div className="flex items-start gap-1.5 text-xs text-rose-600 font-semibold mt-1.5 bg-rose-50 border border-rose-200 rounded-lg p-2.5">
                              <Icon name="warning" size={16} className="text-rose-500 flex-shrink-0 mt-0.5" />
                              <div className="flex-1">
                                <span>
                                  Entered time exceeds available project time (<strong>{remainingMinNum} mins</strong>). Click{" "}
                                  <button
                                    type="button"
                                    onClick={handleOpenExtensionModal}
                                    className="underline font-bold text-rose-700 hover:text-rose-900 cursor-pointer"
                                  >
                                    Increase Time
                                  </button>{" "}
                                  to extend project time.
                                </span>
                              </div>
                            </div>
                          )}
                        </>
                      );
                    })()}
                  </div>
                )}
              </div>

              {/* Buttons */}
              <div className="px-6 py-4 border-t border-outline-variant/20 flex justify-end gap-3 bg-surface-container-low/40 rounded-b-xl">
                <button
                  type="button"
                  onClick={() => setIsAddModuleModalOpen(false)}
                  disabled={isAddingModule}
                  className="px-5 py-2 border border-outline-variant/30 rounded-lg font-bold text-label-md hover:bg-surface-container-low transition-colors cursor-pointer text-sm disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isAddingModule || !newModuleName.trim()}
                  className="px-6 py-2 bg-primary text-white rounded-lg font-bold text-label-md hover:brightness-110 active:scale-[0.98] transition-all cursor-pointer shadow-md shadow-primary/10 flex items-center gap-1.5 text-sm disabled:opacity-60 disabled:cursor-not-allowed"
                >
                  {isAddingModule ? (
                    <>
                      <Icon name="sync" size={16} className="animate-spin" />
                      Adding...
                    </>
                  ) : (
                    <>
                      <Icon name="add" size={16} />
                      Add Module
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Increase Project Time Modal / Extension Popup */}
      {(() => {
        const isMinutesExt = isAddModuleModalOpen 
          ? modTimeType === "Minutes based"
          : editModTimeType === "Minutes based";
        const activeModuleName = isAddModuleModalOpen ? newModuleName : editModuleNameInput;
        const activeTimeValue = isAddModuleModalOpen
          ? (isMinutesExt ? modTotalMin : modTotalHours)
          : (isMinutesExt ? editModuleMinInput : editModuleHoursInput);

        const { remainingHours } = calculateRemainingModuleHours(
          projectStartDate,
          projectEndDate,
          allProjectModules && allProjectModules.length > 0 ? allProjectModules : assignedModules,
          isAddModuleModalOpen ? null : editStatusModule?.id,
          projectTotalHours
        );
        const remHNum = parseFloat(remainingHours) || 0;

        const contextInfoNode = (isAddModuleModalOpen || isStatusModalOpen) && activeModuleName && activeModuleName.trim() ? (
          <>
            <div>
              <span className="text-slate-500 font-medium">{isAddModuleModalOpen ? "Adding Module: " : "Editing Module: "}</span>
              <strong className="text-slate-800">{activeModuleName}</strong>
            </div>
            <div>
              <span className="text-slate-500 font-medium">Given Time: </span>
              <strong className="text-primary font-bold">
                {isMinutesExt ? `${activeTimeValue || 0} mins` : `${activeTimeValue || 0} hrs`}
              </strong>
            </div>
          </>
        ) : null;

        return (
          <TimeEstimationPopUp
            isOpen={isExtensionModalOpen}
            onClose={() => setIsExtensionModalOpen(false)}
            showProjectIncrease={true}
            showModuleIncrease={false}
            isEmployee={true}
            title="Increase Project Time / Extension"
            subtitle={projectName ? `Project: ${projectName}` : ""}
            contextInfo={contextInfoNode}
            projectName={projectName || "Project"}
            projectTotalHours={projectTotalHours || "0 hrs"}
            projectRemainingHours={`${remHNum} hrs`}
            projectRemainingHoursNum={remHNum}
            projectStartDate={projectStartDate}
            projectEndDate={projectEndDate}
            projectAddHours={modalAddHours}
            onProjectAddHoursChange={(val) => setModalAddHours(val.replace(/[^0-9.]/g, ''))}
            projectReason={extensionReason}
            onProjectReasonChange={setExtensionReason}
            projectCustomReason={customReason}
            onProjectCustomReasonChange={setCustomReason}
            onSubmit={handleConfirmExtension}
          />
        );
      })()}
    </div>
  );
};

export default MyWork;
