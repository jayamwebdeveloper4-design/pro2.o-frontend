import Icon from '../../../../components/Icon';
import { TableLoader } from '../../../../components/Loader';
import React, { useState, useEffect } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { useSelector } from "react-redux";
import { useToast } from "../../../../context/ToastContext";
import { useConfirmation } from "../../../../context/ConfirmationContext";
import { formatDisplayDate, formatDateOnly } from "../../../../utils/dateFormatter";
import { getProjectModules, addProjectModule, updateProjectModule, deleteProjectModule, updateProject, mapProjectToBackend, calculateRemainingModuleHours, validateModuleHours, calculateTotalHoursFromDates, calculateExtendedEndDate } from "../../../../api/projectService";
import { getEmployees } from "../../../../api/employeeService";
import { broadcastProjectUpdate, subscribeProjectUpdate } from "../../../../utils/projectSync";
import TimeEstimationPopUp from "../../../../components/TimeEstimationPopUp";
import {
  validateTimeInput,
  parseTimeToMinutes,
  formatMinutesToDisplay,
  formatDisplayTime,
  calculateModuleChildAllocationMinutes,
  validateModuleTimeAgainstChildren
} from "../../../../utils/TimeValidation";

const calcHours = (start, end) => {
  if (!start || !end) return 0;
  const s = new Date(start);
  const e = new Date(end);
  if (isNaN(s.getTime()) || isNaN(e.getTime()) || e < s) return 0;
  const days = Math.ceil((e.getTime() - s.getTime()) / (1000 * 60 * 60 * 24)) + 1;
  return days * 8;
};

const SearchableSelect = ({
  id,
  value,
  onChange,
  options,
  placeholder,
  className = "",
  dropdownClassName = "max-h-60",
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
    if (!search || search === value) return true;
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
    onChange(val);
    setIsOpen(true);
  };

  const handleFocus = () => {
    setIsOpen(true);
  };

  return (
    <div ref={containerRef} className={`relative ${className}`}>
      <div className="relative">
        <input
          id={id}
          type="text"
          value={search}
          onChange={handleInputChange}
          onFocus={handleFocus}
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

      {isOpen && filteredOptions.length > 0 && (
        <div className={`absolute z-50 w-full mt-1 bg-white border border-outline-variant/30 rounded-lg shadow-lg overflow-y-auto scrollbar-thin py-1 ${dropdownClassName}`}>
          {filteredOptions.map((option, idx) => {
            const text = typeof option === 'object' ? option.name : option;
            const isSelected = text === value;
            return (
              <button
                key={idx}
                type="button"
                onClick={() => handleSelect(option)}
                className={`w-full text-left px-4 py-2 text-sm transition-colors flex items-center justify-between ${isSelected ? "text-primary font-bold bg-primary/5" : "text-on-surface font-medium hover:bg-primary/5"
                  }`}
              >
                <span>{text}</span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};

const ModulePage = () => {
  const { projectId } = useParams();
  const navigate = useNavigate();
  const toast = useToast();
  const confirm = useConfirmation();
  const user = useSelector((state) => state.auth.user);
  const canEdit = user?.role === 'admin' || !!user?.permissions?.projects?.edit;
  const canDelete = user?.role === 'admin' || !!user?.permissions?.projects?.delete;

  const [project, setProject] = useState(null);
  const [modules, setModules] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState("All");
  const [selectedDevFilters, setSelectedDevFilters] = useState([]);
  const [isFilterDropdownOpen, setIsFilterDropdownOpen] = useState(false);
  const [filterSearchQuery, setFilterSearchQuery] = useState("");
  const filterDropdownRef = React.useRef(null);
  const [alertNotificationsEnabled, setAlertNotificationsEnabled] = useState(true);

  // Close filter dropdown on click outside
  useEffect(() => {
    const handleClickOutside = (event) => {
      if (filterDropdownRef.current && !filterDropdownRef.current.contains(event.target)) {
        setIsFilterDropdownOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  // Sync alertNotificationsEnabled when project loads
  useEffect(() => {
    if (project && project.alertNotificationsEnabled !== undefined) {
      setAlertNotificationsEnabled(project.alertNotificationsEnabled !== false);
    }
  }, [project]);

  // Toggle Web Push Alerts (ON/OFF) for project modules/submodules
  const handleToggleAlert = async () => {
    const newStatus = !alertNotificationsEnabled;
    setAlertNotificationsEnabled(newStatus);

    if (projectId) {
      try {
        const res = await updateProject(projectId, {
          alertNotificationsEnabled: newStatus,
        });
        if (res && res.success) {
          broadcastProjectUpdate({
            type: 'PROJECT_UPDATED',
            projectId: projectId,
            alertNotificationsEnabled: newStatus
          });
          if (newStatus) {
            toast.success(
              `Push alerts ENABLED for "${project?.name || 'Project'}". Summary update notification sent to team!`
            );
          } else {
            toast.info(
              `Push alerts MUTED for "${project?.name || 'Project'}". No notifications will be sent while adding modules/submodules.`
            );
          }
        } else {
          toast.error(res?.message || "Failed to update push alert setting.");
          setAlertNotificationsEnabled(!newStatus);
        }
      } catch (err) {
        console.error("Failed to toggle alert status:", err);
        toast.error("Failed to update push alert setting.");
        setAlertNotificationsEnabled(!newStatus);
      }
    }
  };

  // Add / Edit Module Modal State
  const [isModuleModalOpen, setIsModuleModalOpen] = useState(false);
  const [editingModule, setEditingModule] = useState(null);
  const [moduleForm, setModuleForm] = useState({
    name: "",
    developer: "",
    developerId: "",
    timeType: "Hours based",
    totalHours: "",
    totalMin: "",
    startDate: "",
    endDate: "",
    status: "Not Started",
  });
  const [isSavingModule, setIsSavingModule] = useState(false);

  // Deadline Extension Modal State
  const [isExtensionModalOpen, setIsExtensionModalOpen] = useState(false);
  const [modalAddHours, setModalAddHours] = useState("8");
  const [extensionReason, setExtensionReason] = useState("");
  const [customReason, setCustomReason] = useState("");

  const handleModalHoursChange = (val) => {
    const clean = val.replace(/[^0-9.]/g, '');
    setModalAddHours(clean);
  };

  const handleOpenExtensionModal = () => {
    const isMinutesExt = moduleForm.timeType === "Minutes based";
    const enteredHoursNum = isMinutesExt
      ? ((parseFloat(moduleForm.totalMin) || 0) / 60)
      : (parseFloat(moduleForm.totalHours) || 0);

    const { remainingHours } = calculateRemainingModuleHours(
      project?.startDate,
      project?.endDate,
      modules,
      editingModule?.id || editingModule?._id,
      project?.totalHours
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
    e.preventDefault();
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
      const currentH = parseFloat(String(project?.totalHours || 0).replace(/[^0-9.]/g, "")) || 0;
      const finalTotalH = currentH + addH;
      const newTotalHours = `${finalTotalH} hrs`;

      // Auto-calculate new end date in background if project has dates
      const extraDays = Math.ceil(addH / 8);
      let calculatedEndDate = project?.endDate || "";
      if (project?.endDate) {
        calculatedEndDate = calculateExtendedEndDate(project.endDate, extraDays);
      }

      const newExtensionObj = {
        extendedFrom: project?.endDate || project?.startDate || new Date().toISOString().split('T')[0],
        extendedTo: calculatedEndDate || project?.endDate || "",
        reason: finalReason,
        extendedAt: new Date().toISOString(),
        addedHours: addH
      };

      const updatedExtensions = [...(project?.deadlineExtensions || []), newExtensionObj];

      const res = await updateProject(projectId, {
        endDate: calculatedEndDate || project?.endDate,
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

        // If user was adding/editing a module, automatically save the module
        if (isModuleModalOpen && moduleForm.name.trim()) {
          const isMinutesExt = moduleForm.timeType === "Minutes based";
          const modulePayload = {
            name: moduleForm.name.trim(),
            moduleName: moduleForm.name.trim(),
            developer: moduleForm.developer,
            assignedEmployee: moduleForm.developer,
            developerId: moduleForm.developerId,
            employeeId: moduleForm.developerId,
            timeType: moduleForm.timeType,
            totalHours: isMinutesExt ? undefined : (moduleForm.totalHours ? String(moduleForm.totalHours).replace(/[^0-9.]/g, '').trim() : ""),
            totalMin: isMinutesExt ? (moduleForm.totalMin ? String(moduleForm.totalMin).replace(/[^0-9]/g, '').trim() : "") : undefined,
            startDate: moduleForm.startDate || null,
            endDate: moduleForm.endDate || null,
            status: moduleForm.status || "Not Started",
          };

          let modRes;
          if (editingModule) {
            const targetId = editingModule.id || editingModule._id;
            modRes = await updateProjectModule(projectId, targetId, modulePayload);
          } else {
            modRes = await addProjectModule(projectId, modulePayload);
          }

          if (modRes && modRes.success) {
            toast.success(
              editingModule
                ? `Project time increased by +${addH} hrs and module updated successfully!`
                : `Project time increased by +${addH} hrs and module added successfully!`
            );
            setIsModuleModalOpen(false);
            setIsExtensionModalOpen(false);
            fetchDetails();
            return;
          } else {
            toast.error(modRes?.message || "Time extension saved, but failed to save module.");
          }
        } else {
          toast.success(`Project time increased by +${addH} hrs (${Math.round((addH / 8) * 100) / 100} days) successfully!`);
        }

        setIsExtensionModalOpen(false);
        fetchDetails();
      } else {
        toast.error(res?.message || "Failed to increase project time.");
      }
    } catch (err) {
      console.error("Error extending project time:", err);
      toast.error("Failed to extend project time.");
    }
  };

  // Fetch project details & employees list
  const fetchDetails = async () => {
    try {
      setIsLoading(true);
      const res = await getProjectModules(projectId);
      if (res && res.success) {
        setProject(res.project || null);
        setModules(res.modules || []);
      } else {
        toast.error("Project not found");
        navigate("/admin/projects");
      }
    } catch (err) {
      console.error("Error fetching project module details:", err);
      toast.error("Failed to load project module details");
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchDetails();
  }, [projectId]);

  // Real-time cross-tab sync and window focus listener
  useEffect(() => {
    if (!projectId) return;

    const handleSync = (data) => {
      if (String(data.projectId) === String(projectId)) {
        if (data.type === 'PROJECT_UPDATED' || data.type === 'SUBMODULE_UPDATED' || data.type === 'SUBMODULE_DELETED') {
          fetchDetails();
        }
      }
    };

    const unsubscribe = subscribeProjectUpdate(handleSync);
    const handleFocus = () => {
      fetchDetails();
    };
    window.addEventListener('focus', handleFocus);

    return () => {
      unsubscribe();
      window.removeEventListener('focus', handleFocus);
    };
  }, [projectId]);

  // Open Add Module Modal
  const handleOpenAddModal = () => {
    setEditingModule(null);
    setModuleForm({
      name: "",
      developer: "",
      developerId: "",
      timeType: "Hours based",
      totalHours: "",
      totalMin: "",
      startDate: "",
      endDate: "",
      status: "Not Started",
    });
    setIsModuleModalOpen(true);
  };

  // Handle switching between Hours based and Minutes based with automatic time conversion
  const handleTimeTypeToggle = (newType) => {
    if (newType === moduleForm.timeType) return;

    if (newType === "Minutes based") {
      let convertedMins = moduleForm.totalMin ? String(moduleForm.totalMin).replace(/[^0-9]/g, '') : "";
      if (moduleForm.totalHours) {
        const cleanH = String(moduleForm.totalHours).replace(/[^0-9.]/g, '').trim();
        if (cleanH) {
          const mins = parseTimeToMinutes(cleanH, 'Hours');
          if (mins > 0) {
            convertedMins = String(mins);
          }
        }
      }
      setModuleForm((prev) => ({
        ...prev,
        timeType: newType,
        totalMin: convertedMins,
      }));
    } else {
      let convertedHours = moduleForm.totalHours ? String(moduleForm.totalHours).replace(/[^0-9.]/g, '').trim() : "";
      if (moduleForm.totalMin) {
        const cleanM = String(moduleForm.totalMin).replace(/[^0-9]/g, '').trim();
        const numMins = parseInt(cleanM, 10);
        if (!isNaN(numMins) && numMins > 0) {
          if (numMins >= 60) {
            const h = Math.floor(numMins / 60);
            const rm = numMins % 60;
            convertedHours = rm === 0 ? `${h}` : `${h}.${String(rm).padStart(2, '0')}`;
          } else {
            convertedHours = `0.${String(numMins).padStart(2, '0')}`;
          }
        }
      }
      setModuleForm((prev) => ({
        ...prev,
        timeType: newType,
        totalHours: convertedHours,
      }));
    }
  };

  // Open Edit Module Modal
  const handleOpenEditModal = (mod) => {
    setEditingModule(mod);
    const rawHours = mod.totalHours || "";
    const cleanHours = String(rawHours).replace(/[^0-9.]/g, '').trim();
    const rawMin = mod.totalMin || "";
    const cleanMin = String(rawMin).replace(/[^0-9]/g, '').trim();

    const isExplicitMinutes = mod.timeType === "Minutes based" || (Boolean(cleanMin) && !cleanHours);
    const initialTimeType = isExplicitMinutes ? "Minutes based" : "Hours based";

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

    setModuleForm({
      name: mod.name || mod.moduleName || "",
      developer: mod.developer || mod.assignedEmployee || "",
      developerId: mod.developerId || mod.employeeId || "",
      timeType: initialTimeType,
      totalHours: initialHours,
      totalMin: initialMin,
      startDate: mod.startDate ? new Date(mod.startDate).toISOString().split("T")[0] : "",
      endDate: mod.endDate ? new Date(mod.endDate).toISOString().split("T")[0] : "",
      status: mod.status || "Not Started",
    });
    setIsModuleModalOpen(true);
  };

  // Delete Module handler
  const handleDeleteModule = (mod) => {
    const modId = mod.id || mod._id;
    const modName = mod.name || mod.moduleName || "this module";
    confirm({
      title: "Delete Module",
      message: `Are you sure you want to delete module "${modName}"? This will also remove all its sub-modules and tasks.`,
      confirmText: "Delete",
      type: "danger",
      onConfirm: async () => {
        try {
          const res = await deleteProjectModule(projectId, modId);
          if (res && res.success) {
            toast.success(`Module "${modName}" deleted successfully`);
            fetchDetails();
          } else {
            toast.error(res?.message || "Failed to delete module");
          }
        } catch (err) {
          console.error("Error deleting module:", err);
          toast.error("Failed to delete module");
        }
      },
    });
  };

  // Save Module (Add / Edit)
  const handleSaveModule = async (e) => {
    e.preventDefault();
    if (!moduleForm.name.trim()) {
      toast.error("Module name is required");
      return;
    }

    const isMinutes = moduleForm.timeType === "Minutes based";
    const inputVal = isMinutes ? moduleForm.totalMin : moduleForm.totalHours;

    // Validate that module time input is mandatory
    if (!inputVal || !String(inputVal).trim()) {
      toast.error(isMinutes ? "Est. Total Minutes is required" : "Est. Total Hours is required");
      return;
    }

    // 1. Validate format & value
    const timeVal = validateTimeInput(inputVal, isMinutes ? 'Minutes' : 'Hours');
    if (!timeVal.isValid) {
      toast.error(timeVal.error);
      return;
    }

    // 2. Ensure edited module time is not less than the existing child allocation (submodules / tasks)
    if (editingModule) {
      const childValidation = validateModuleTimeAgainstChildren(inputVal, moduleForm.timeType, editingModule);
      if (!childValidation.isValid) {
        toast.error(childValidation.error);
        return;
      }
    }

    // 3. Validate against Project total time
    const valResult = validateModuleHours(
      inputVal,
      project?.startDate,
      project?.endDate,
      modules,
      editingModule?.id || editingModule?._id,
      project?.totalHours,
      moduleForm.timeType
    );
    if (!valResult.valid) {
      toast.error(valResult.message || `Module ${isMinutes ? 'minutes' : 'hours'} exceed remaining project time. Please increase project time.`);
      handleOpenExtensionModal();
      return;
    }

    try {
      setIsSavingModule(true);
      const modulePayload = {
        name: moduleForm.name.trim(),
        moduleName: moduleForm.name.trim(),
        developer: moduleForm.developer,
        assignedEmployee: moduleForm.developer,
        developerId: moduleForm.developerId,
        employeeId: moduleForm.developerId,
        timeType: moduleForm.timeType,
        totalHours: isMinutes ? undefined : (moduleForm.totalHours ? String(moduleForm.totalHours).replace(/[^0-9.]/g, '').trim() : ""),
        totalMin: isMinutes ? (moduleForm.totalMin ? String(moduleForm.totalMin).replace(/[^0-9]/g, '').trim() : "") : undefined,
        startDate: moduleForm.startDate || null,
        endDate: moduleForm.endDate || null,
        status: moduleForm.status || "Not Started",
      };

      let res;
      if (editingModule) {
        const targetId = editingModule.id || editingModule._id;
        res = await updateProjectModule(projectId, targetId, modulePayload);
      } else {
        res = await addProjectModule(projectId, modulePayload);
      }

      if (res && res.success) {
        toast.success(editingModule ? "Module updated successfully" : "New module created successfully");
        setIsModuleModalOpen(false);
        fetchDetails();
      } else {
        toast.error(res?.message || "Failed to save module");
      }
    } catch (err) {
      console.error("Error saving module:", err);
      toast.error("Failed to save module");
    } finally {
      setIsSavingModule(false);
    }
  };

  // Status Badge Helper
  const getStatusBadge = (status) => {
    switch (status) {
      case "Completed":
        return "bg-emerald-50 text-emerald-700 border-emerald-200";
      case "In Progress":
        return "bg-blue-50 text-blue-700 border-blue-200";
      case "Pending":
        return "bg-orange-50 text-orange-700 border-orange-200";
      case "On Hold":
        return "bg-amber-50 text-amber-700 border-amber-200";
      case "Not Started":
      default:
        return "bg-gray-100 text-gray-600 border-gray-300";
    }
  };

  // Extract distinct assigned employees from modules and submodules
  const availableEmployees = React.useMemo(() => {
    const names = new Set();
    (modules || []).forEach(m => {
      const modDevs = (m.developer || m.assignedEmployee || "").split(',').map(s => s.trim()).filter(Boolean);
      modDevs.forEach(d => {
        if (d.toLowerCase() !== 'unassigned') names.add(d);
      });
      (m.submodules || []).forEach(sm => {
        const smDevs = (sm.developer || sm.assignedEmployee || "").split(',').map(s => s.trim()).filter(Boolean);
        smDevs.forEach(d => {
          if (d.toLowerCase() !== 'unassigned') names.add(d);
        });
      });
    });
    return Array.from(names).sort((a, b) => a.localeCompare(b));
  }, [modules]);

  // Compute counts for employees and unassigned category
  const filterCounts = React.useMemo(() => {
    const counts = {
      employees: {},
      unassignedSubmodules: 0
    };

    availableEmployees.forEach(emp => {
      const empLower = emp.toLowerCase().trim();
      const matchCount = (modules || []).filter(m => {
        const modDevs = (m.developer || m.assignedEmployee || "").toLowerCase().split(',').map(s => s.trim());
        const isModAssigned = modDevs.some(d => d === empLower || d.includes(empLower));
        const isSubAssigned = (m.submodules || []).some(sm => {
          const smDevs = (sm.developer || sm.assignedEmployee || "").toLowerCase().split(',').map(s => s.trim());
          return smDevs.some(d => d === empLower || d.includes(empLower));
        });
        return isModAssigned || isSubAssigned;
      }).length;
      counts.employees[emp] = matchCount;
    });

    counts.unassignedSubmodules = (modules || []).filter(m => {
      const hasUnassignedSub = (m.submodules || []).some(sm =>
        !sm.assignedEmployee || !sm.assignedEmployee.trim() ||
        sm.assignedEmployee.toLowerCase() === 'unassigned' ||
        sm.developer?.toLowerCase() === 'unassigned'
      );
      const isUnassignedMod = !m.developer || !m.developer.trim() ||
        m.developer.toLowerCase() === 'unassigned' ||
        m.assignedEmployee?.toLowerCase() === 'unassigned';
      return hasUnassignedSub || isUnassignedMod;
    }).length;

    return counts;
  }, [modules, availableEmployees]);

  const handleToggleDevFilter = (key) => {
    setSelectedDevFilters(prev => {
      if (prev.includes(key)) {
        return prev.filter(k => k !== key);
      } else {
        return [...prev, key];
      }
    });
  };

  const handleSelectAllFilters = () => {
    const allKeys = [...availableEmployees, 'UNASSIGNED_SUBMODULES'];
    setSelectedDevFilters(allKeys);
  };

  const handleClearDevFilters = () => {
    setSelectedDevFilters([]);
  };

  // Filter modules
  const filteredModules = modules.filter(m => {
    const modName = m.name || m.moduleName || "";
    const devName = m.developer || m.assignedEmployee || "";
    const matchesSearch = !searchTerm.trim() ||
      modName.toLowerCase().includes(searchTerm.toLowerCase()) ||
      devName.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesStatus = statusFilter === "All" || (m.status || "Not Started") === statusFilter;

    let matchesDev = true;
    if (selectedDevFilters.length > 0) {
      matchesDev = selectedDevFilters.some(filterKey => {
        if (filterKey === 'UNASSIGNED_SUBMODULES') {
          const hasUnassignedSub = (m.submodules || []).some(sm =>
            !sm.assignedEmployee || !sm.assignedEmployee.trim() ||
            sm.assignedEmployee.toLowerCase() === 'unassigned' ||
            sm.developer?.toLowerCase() === 'unassigned'
          );
          const isUnassignedMod = !m.developer || !m.developer.trim() ||
            m.developer.toLowerCase() === 'unassigned' ||
            m.assignedEmployee?.toLowerCase() === 'unassigned';
          return hasUnassignedSub || isUnassignedMod;
        }
        // Specific employee name
        const empLower = filterKey.toLowerCase().trim();
        const modDevs = (m.developer || m.assignedEmployee || "").toLowerCase().split(',').map(s => s.trim());
        const isModAssigned = modDevs.some(d => d === empLower || d.includes(empLower));
        const isSubAssigned = (m.submodules || []).some(sm => {
          const smDevs = (sm.developer || sm.assignedEmployee || "").toLowerCase().split(',').map(s => s.trim());
          return smDevs.some(d => d === empLower || d.includes(empLower));
        });
        return isModAssigned || isSubAssigned;
      });
    }

    return matchesSearch && matchesStatus && matchesDev;
  });

  return (
    <div className="space-y-6">
      {/* Header section */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
        <div>
          <div className="flex items-center gap-1.5 text-xs font-semibold text-on-surface-variant/70 mb-1">
            <span className="cursor-pointer hover:text-primary transition-colors" onClick={() => navigate("/admin/projects")}>Projects</span>
            <Icon name="chevron_right" size={12} className="pointer-events-none" />
            <span className="text-on-surface-variant font-bold">Modules</span>
          </div>
          <h2 className="text-headline-lg font-headline-lg text-on-surface">
            Module Management
          </h2>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-body-md text-on-surface-variant mt-1">
            {project ? (
              <>
                <span>
                  Project: <span className="font-semibold text-on-surface">{project.name}</span>
                </span>
              </>
            ) : (
              "Manage Modules and track checklist steps."
            )}
          </div>
        </div>

        <div className="flex items-center gap-2.5 self-stretch sm:self-auto">
          <button
            onClick={() => navigate(`/admin/projects`)}
            className="h-9 px-3.5 border border-outline-variant/30 text-on-surface hover:text-primary hover:border-primary/50 hover:bg-primary/5 rounded-lg font-bold text-xs transition-colors cursor-pointer flex items-center gap-1.5 flex-shrink-0 whitespace-nowrap"
          >
            <Icon name="arrow_back" size={16} />
            Back to Project
          </button>
        </div>
      </div>

      {/* Toolbar Flow in a Single Row: [ Search ] [ ADD ] [ reminder time ] [ other filter ] */}
      <div className="flex items-center gap-2 py-0.5 relative z-30 flex-wrap">
        {/* 1. Search */}
        <div className="relative w-36 sm:w-44 md:w-48 flex-shrink-0">
          <Icon name="search" size={15} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-on-surface-variant pointer-events-none" />
          <input
            type="text"
            placeholder="Search module or dev..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full h-9 bg-surface-container-low border border-outline-variant/30 rounded-lg pl-8 pr-7 text-xs text-on-surface placeholder:text-on-surface-variant/70 focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent transition-all"
          />
          {searchTerm && (
            <button
              onClick={() => setSearchTerm("")}
              className="absolute right-2 top-1/2 -translate-y-1/2 text-on-surface-variant hover:text-on-surface cursor-pointer"
            >
              <Icon name="close" size={13} />
            </button>
          )}
        </div>

        {/* 2. ADD */}
        {canEdit && (
          <button
            onClick={handleOpenAddModal}
            className="h-9 px-3 bg-primary text-white rounded-lg font-bold text-xs shadow-md shadow-primary/20 hover:scale-[1.02] active:scale-[0.98] transition-all cursor-pointer flex items-center gap-1.5 flex-shrink-0 whitespace-nowrap"
          >
            <Icon name="add_circle" size={15} />
            <span>Add Module</span>
          </button>
        )}

        {/* 3. reminder time */}
        {project && (() => {
          const { displayTotal, displayRemaining, projTotalHours, remainingHours } = calculateRemainingModuleHours(
            project.startDate,
            project.endDate,
            modules,
            null,
            project.totalHours
          );
          const showTotal = displayTotal || `${projTotalHours} hrs`;
          const showRemaining = displayRemaining || `${remainingHours} hrs`;
          return (
            <div
              className="h-9 px-2.5 bg-surface-container-low border border-outline-variant/30 rounded-lg text-xs font-semibold text-slate-700 flex items-center gap-1.5 whitespace-nowrap shadow-xs flex-shrink-0"
              title={`Project Time: ${showTotal} | Remaining Time: ${showRemaining}`}
            >
              <Icon name="schedule" size={14} className="text-primary" />
              <span className="text-slate-900 font-bold">{showTotal}</span>
              <span className="text-slate-300 font-bold mx-0.5">/</span>
              <span className="text-emerald-600 font-bold">
                {showRemaining}
              </span>
            </div>
          );
        })()}

        <button
          type="button"
          onClick={handleOpenExtensionModal}
          className="h-9 px-2.5 bg-primary/10 hover:bg-primary text-primary hover:text-white rounded-lg font-bold text-xs border border-primary/30 transition-all cursor-pointer shadow-xs flex items-center gap-1.5 active:scale-95 whitespace-nowrap flex-shrink-0"
          title="Extend project deadline and increase available project time"
        >
          <Icon name="more_time" size={14} />
          <span>Extend Deadline</span>
        </button>

        {/* 4. other filter */}
        {/* Employee & Unassigned Submodule Filter Dropdown */}
        <div ref={filterDropdownRef} className="relative flex-shrink-0 z-40">
          <button
            type="button"
            onClick={() => setIsFilterDropdownOpen(!isFilterDropdownOpen)}
            className={`h-9 px-2.5 rounded-lg border text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 select-none shadow-xs whitespace-nowrap flex-shrink-0 ${
              selectedDevFilters.length > 0
                ? "bg-primary/10 border-primary/40 text-primary hover:bg-primary/15"
                : "bg-surface-container-low border-outline-variant/30 text-slate-700 hover:bg-surface-container"
            }`}
          >
            <Icon name="filter_alt" size={14} className={selectedDevFilters.length > 0 ? "text-primary" : "text-slate-500"} />
            <span>
              {selectedDevFilters.length === 0
                ? "Filter Employee"
                : selectedDevFilters.length === 1
                ? (selectedDevFilters[0] === 'UNASSIGNED_SUBMODULES'
                    ? "Unassigned"
                    : selectedDevFilters[0])
                : `${selectedDevFilters.length} Selected`}
            </span>
            {selectedDevFilters.length > 0 && (
              <span className="w-4 h-4 bg-primary text-white text-[10px] font-bold rounded-full flex items-center justify-center">
                {selectedDevFilters.length}
              </span>
            )}
            <Icon
              name="keyboard_arrow_down"
              size={15}
              className={`text-slate-500 transition-transform duration-200 ${isFilterDropdownOpen ? "rotate-180" : ""}`}
            />
          </button>

          {/* Dropdown Popover */}
          {isFilterDropdownOpen && (
            <div className="absolute left-0 top-full mt-1.5 w-72 sm:w-80 bg-white border border-outline-variant/30 rounded-xl shadow-2xl z-50 overflow-hidden">
              {/* Header */}
              <div className="p-3 bg-surface-container/40 border-b border-outline-variant/20 flex items-center justify-between">
                <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800">
                  <Icon name="filter_alt" size={16} className="text-primary" />
                  <span>Filter By Employee</span>
                </div>
                <div className="flex items-center gap-2">
                  {selectedDevFilters.length > 0 ? (
                    <button
                      type="button"
                      onClick={handleClearDevFilters}
                      className="text-[11px] text-rose-600 hover:text-rose-700 font-bold hover:underline cursor-pointer"
                    >
                      Clear
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={handleSelectAllFilters}
                      className="text-[11px] text-primary hover:underline font-bold cursor-pointer"
                    >
                      Select All
                    </button>
                  )}
                </div>
              </div>

              {/* Filter Search */}
              {availableEmployees.length > 4 && (
                <div className="p-2 border-b border-outline-variant/20 bg-surface-container-lowest">
                  <div className="relative">
                    <Icon name="search" size={16} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-on-surface-variant pointer-events-none" />
                    <input
                      type="text"
                      placeholder="Search employee..."
                      value={filterSearchQuery}
                      onChange={(e) => setFilterSearchQuery(e.target.value)}
                      className="w-full h-8 bg-surface-container-low border border-outline-variant/20 rounded-md pl-8 pr-7 text-xs text-on-surface placeholder:text-on-surface-variant/60 focus:outline-none focus:ring-1 focus:ring-primary"
                    />
                    {filterSearchQuery && (
                      <button
                        onClick={() => setFilterSearchQuery("")}
                        className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                      >
                        <Icon name="close" size={14} />
                      </button>
                    )}
                  </div>
                </div>
              )}

              {/* Options List */}
              <div className="max-h-72 overflow-y-auto divide-y divide-outline-variant/10 scrollbar-thin">
                {/* All Option */}
                <div
                  onClick={handleClearDevFilters}
                  className={`px-3.5 py-2.5 flex items-center justify-between cursor-pointer transition-colors ${selectedDevFilters.length === 0 ? "bg-primary/5 text-primary" : "hover:bg-surface-container-low text-slate-700"
                    }`}
                >
                  <div className="flex items-center gap-2.5">
                    <div className={`w-4 h-4 rounded border flex items-center justify-center transition-colors ${selectedDevFilters.length === 0 ? "bg-primary border-primary text-white" : "border-slate-300 bg-white"
                      }`}>
                      {selectedDevFilters.length === 0 && <Icon name="check" size={12} />}
                    </div>
                    <span className="text-xs font-bold">All Modules ({modules.length})</span>
                  </div>
                  <span className="text-[11px] font-semibold text-slate-400">Show all</span>
                </div>

                {/* Assigned Employees Section */}
                <div className="py-1">
                  <div className="px-3.5 py-1 text-[10px] font-bold text-slate-400 uppercase tracking-wider bg-surface-container-lowest">
                    Assigned Employees
                  </div>
                  {availableEmployees.length === 0 ? (
                    <div className="px-3.5 py-2 text-xs text-slate-400 italic">No assigned employees in modules</div>
                  ) : (
                    availableEmployees
                      .filter(emp => !filterSearchQuery.trim() || emp.toLowerCase().includes(filterSearchQuery.toLowerCase().trim()))
                      .map(emp => {
                        const isSelected = selectedDevFilters.includes(emp);
                        const count = filterCounts.employees[emp] || 0;
                        return (
                          <div
                            key={emp}
                            onClick={() => handleToggleDevFilter(emp)}
                            className={`px-3.5 py-2 flex items-center justify-between cursor-pointer transition-colors ${isSelected ? "bg-primary/5 text-primary" : "hover:bg-surface-container-low text-slate-700"
                              }`}
                          >
                            <div className="flex items-center gap-2.5">
                              <div className={`w-4 h-4 rounded border flex items-center justify-center transition-colors ${isSelected ? "bg-primary border-primary text-white" : "border-slate-300 bg-white"
                                }`}
                              >
                                {isSelected && <Icon name="check" size={12} />}
                              </div>
                              <div className="flex items-center gap-1.5">
                                <div className="w-5 h-5 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center text-[10px] font-bold">
                                  {emp.charAt(0).toUpperCase()}
                                </div>
                                <span className="text-xs font-medium text-slate-800">{emp}</span>
                              </div>
                            </div>
                            <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">
                              {count} {count === 1 ? 'mod' : 'mods'}
                            </span>
                          </div>
                        );
                      })
                  )}
                </div>

                {/* Unassigned Option Section */}
                <div className="py-1 bg-amber-50/20">
                  <div className="px-3.5 py-1 text-[10px] font-bold text-amber-700 uppercase tracking-wider bg-amber-50/50">
                    Unassigned Status
                  </div>

                  {/* Unassigned Submodule */}
                  <div
                    onClick={() => handleToggleDevFilter('UNASSIGNED_SUBMODULES')}
                    className={`px-3.5 py-2 flex items-center justify-between cursor-pointer transition-colors ${selectedDevFilters.includes('UNASSIGNED_SUBMODULES') ? "bg-amber-100/60 text-amber-900" : "hover:bg-amber-50/50 text-slate-700"
                      }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <div className={`w-4 h-4 rounded border flex items-center justify-center transition-colors ${selectedDevFilters.includes('UNASSIGNED_SUBMODULES') ? "bg-amber-600 border-amber-600 text-white" : "border-slate-300 bg-white"
                        }`}>
                        {selectedDevFilters.includes('UNASSIGNED_SUBMODULES') && <Icon name="check" size={12} />}
                      </div>
                      <div className="flex flex-col">
                        <span className="text-xs font-bold text-slate-800 flex items-center gap-1">
                          <Icon name="account_tree" size={14} className="text-amber-600" />
                          Unassigned Submodules
                        </span>
                        <span className="text-[10px] text-slate-500">Modules with unassigned submodules</span>
                      </div>
                    </div>
                    <span className={`text-[11px] font-bold px-2 py-0.5 rounded-full ${filterCounts.unassignedSubmodules > 0 ? "bg-amber-100 text-amber-800" : "bg-slate-100 text-slate-400"
                      }`}>
                      {filterCounts.unassignedSubmodules}
                    </span>
                  </div>
                </div>
              </div>

              {/* Footer */}
              <div className="p-2.5 bg-surface-container/40 border-t border-outline-variant/20 flex items-center justify-between text-xs">
                <span className="text-slate-500 text-[11px] font-medium">
                  Showing <strong className="text-slate-800 font-bold">{filteredModules.length}</strong> of {modules.length} modules
                </span>
                <button
                  type="button"
                  onClick={() => setIsFilterDropdownOpen(false)}
                  className="px-3 py-1 bg-primary text-white text-xs font-bold rounded-lg hover:brightness-110 transition-all cursor-pointer shadow-xs"
                >
                  Done
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Alert Notifications Toggle for Developers */}
        <button
          type="button"
          onClick={handleToggleAlert}
          className="inline-flex items-center gap-1.5 h-9 px-2.5 bg-surface-container-low hover:bg-surface-container rounded-lg border border-outline-variant/30 cursor-pointer group focus:outline-none transition-all shadow-xs flex-shrink-0 whitespace-nowrap"
          title={
            alertNotificationsEnabled
              ? "Push Alerts Active (Click to mute notifications while adding modules/submodules)"
              : "Push Alerts Muted (Click to enable & send summary notification to team)"
          }
        >
          <div
            className={`w-6 h-3 flex items-center rounded-full p-0.5 transition-colors duration-300 ${alertNotificationsEnabled
              ? "bg-emerald-500 justify-end"
              : "bg-slate-300 justify-start"
              }`}
          >
            <div className="w-2 h-2 rounded-full bg-white shadow-md transform transition-transform duration-300" />
          </div>
          <span
            className={`text-xs font-bold ${alertNotificationsEnabled ? "text-emerald-700" : "text-slate-500"
              }`}
          >
            {alertNotificationsEnabled ? "Alert ON" : "Alert OFF"}
          </span>
        </button>

        {/* Status Dropdown */}
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="h-9 bg-surface-container-low border border-outline-variant/30 rounded-lg px-2.5 text-xs text-on-surface font-semibold focus:outline-none focus:ring-2 focus:ring-primary cursor-pointer flex-shrink-0"
        >
          <option value="All">All Status</option>
          <option value="Not Started">Not Started</option>
          <option value="In Progress">In Progress</option>
          <option value="Pending">Pending</option>
          <option value="Completed">Completed</option>
        </select>
      </div>

      {/* Modules Table */}
      <div className="bg-white rounded-xl shadow-sm border border-outline-variant/30 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[800px]">
            <thead>
              <tr className="bg-surface-container/30 border-b border-outline-variant/20 text-xs font-bold text-on-surface-variant uppercase tracking-wider">
                <th className="py-3.5 px-4 text-left w-16">S.NO.</th>
                <th className="py-3.5 px-4 text-left">MODULE NAME</th>
                <th className="py-3.5 px-4 text-left">CREATION DATE</th>
                <th className="py-3.5 px-4 text-center">MANAGE SUBMODULE</th>
                <th className="py-3.5 px-4 text-left">ASSIGNED DEVELOPER</th>
                <th className="py-3.5 px-4 text-left">EST. TIME</th>
                <th className="py-3.5 px-4 text-center">ACTION</th>
                <th className="py-3.5 px-4 text-center">STATUS</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-outline-variant/20">
              {isLoading ? (
                <TableLoader
                  colSpan={8}
                  message="Loading modules..."
                  subMessage="Fetching module details and sub-module progress."
                  icon="view_module"
                />
              ) : filteredModules.length > 0 ? (
                filteredModules.map((mod, idx) => {
                  const modId = mod.id || mod._id;
                  const creationDateRaw = mod.creationDate || mod.createdAt || mod.startDate;
                  const formattedCreationDate = creationDateRaw ? formatDateOnly(creationDateRaw) : "—";
                  const devName = mod.developer || mod.assignedEmployee || "Unassigned";
                  const estTimeStr = (() => {
                    if (mod.timeType === "Minutes based" && mod.totalMin) {
                      return formatDisplayTime(mod.totalMin, "Minutes");
                    }
                    if (mod.totalHours) {
                      return formatDisplayTime(mod.totalHours, "Hours");
                    }
                    if (mod.startDate && mod.endDate) {
                      const h = calcHours(mod.startDate, mod.endDate);
                      return formatDisplayTime(h, "Hours");
                    }
                    return "—";
                  })();

                  return (
                    <tr key={modId || idx} className="hover:bg-surface-container-lowest/60 transition-colors">
                      <td className="py-3.5 px-4 text-sm font-semibold text-slate-700">{idx + 1}</td>
                      <td className="py-3.5 px-4">
                        <button
                          onClick={() => navigate(`/admin/projects/${projectId}/modules/${modId}`)}
                          className="font-bold text-slate-800 hover:text-primary text-sm text-left cursor-pointer transition-all block"
                        >
                          {mod.name || mod.moduleName}
                        </button>
                        {(() => {
                          const subs = mod.subModules || mod.submodules || [];
                          const modCorrections = mod.totalCorrections !== undefined
                            ? Number(mod.totalCorrections) || 0
                            : subs.reduce((sAcc, sm) => sAcc + (sm.tasks || []).reduce((tAcc, t) => tAcc + (Number(t.correctionCount) || 0), 0), 0);
                          const modUpdates = mod.totalUpdates !== undefined
                            ? Number(mod.totalUpdates) || 0
                            : subs.reduce((sAcc, sm) => sAcc + (sm.tasks || []).reduce((tAcc, t) => tAcc + (Number(t.updateCount) || 0), 0), 0);
                          if (modCorrections === 0 && modUpdates === 0) return null;
                          return (
                            <div className="flex items-center gap-1.5 mt-1 flex-wrap">
                              {modCorrections > 0 && (
                                <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-amber-50 text-amber-700 border border-amber-200">
                                  Corrections: {modCorrections}
                                </span>
                              )}
                              {modUpdates > 0 && (
                                <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-200">
                                  Updates: {modUpdates}
                                </span>
                              )}
                            </div>
                          );
                        })()}
                      </td>
                      <td className="py-3.5 px-4 text-sm font-medium text-slate-700 whitespace-nowrap">
                        {formattedCreationDate}
                      </td>
                      <td className="py-3.5 px-4 text-center">
                        <button
                          onClick={() => navigate(`/admin/projects/${projectId}/modules/${modId}`)}
                          className="px-3.5 py-1.5 bg-primary/10 hover:bg-primary text-primary hover:text-white border border-primary/30 rounded-lg font-bold text-xs cursor-pointer transition-all shadow-xs inline-flex items-center gap-1.5 active:scale-95 whitespace-nowrap"
                          title="Manage Submodules"
                        >
                          <Icon name="account_tree" size={15} />
                          <span>Manage Submodule</span>
                        </button>
                      </td>
                      <td className="py-3.5 px-4 text-sm text-slate-700 font-medium">
                        {devName}
                      </td>
                      <td className="py-3.5 px-4 text-sm font-bold text-primary whitespace-nowrap">
                        {estTimeStr}
                      </td>
                      <td className="py-3.5 px-4 text-center">
                        <div className="flex justify-center items-center gap-2">
                          {canEdit && (
                            <button
                              onClick={() => handleOpenEditModal(mod)}
                              className="p-1.5 text-on-secondary-container hover:text-primary hover:bg-surface-container rounded-lg transition-colors cursor-pointer flex items-center justify-center"
                              title="Edit Module"
                            >
                              <Icon name="edit" size={16} />
                            </button>
                          )}
                          {canDelete && (
                            <button
                              onClick={() => handleDeleteModule(mod)}
                              className="p-1.5 text-error hover:bg-error/10 rounded-lg transition-colors cursor-pointer flex items-center justify-center"
                              title="Delete Module"
                            >
                              <Icon name="delete" size={16} />
                            </button>
                          )}
                        </div>
                      </td>
                      <td className="py-3.5 px-4 text-center whitespace-nowrap">
                        <span className={`inline-block px-3 py-1 rounded-full text-xs font-bold border ${getStatusBadge(mod.status)}`}>
                          {mod.status || "Not Started"}
                        </span>
                      </td>
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-sm text-on-surface-variant font-medium">
                    {selectedDevFilters.length > 0 || searchTerm || statusFilter !== "All" ? (
                      <div className="flex flex-col items-center justify-center gap-2">
                        <Icon name="filter_alt" size={28} className="text-slate-400" />
                        <span className="text-slate-700 font-semibold">No modules match the selected filter criteria.</span>
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedDevFilters([]);
                            setSearchTerm("");
                            setStatusFilter("All");
                          }}
                          className="mt-1 px-3 py-1.5 bg-primary/10 hover:bg-primary/20 text-primary font-bold text-xs rounded-lg transition-colors cursor-pointer"
                        >
                          Clear All Filters
                        </button>
                      </div>
                    ) : (
                      "No modules found. Click \"Add Module\" to create one."
                    )}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add / Edit Module Modal */}
      {isModuleModalOpen && (
        <div className="fixed inset-0 z-[9980] flex items-center justify-center p-4 overflow-y-auto">
          <div className="fixed inset-0 bg-black/60 backdrop-blur-sm" onClick={() => setIsModuleModalOpen(false)} />
          <div className="bg-white rounded-lg shadow-xl w-full max-w-[500px] max-h-[90vh] flex flex-col overflow-hidden relative z-10 border border-outline-variant/30">
            <div className="px-6 py-4 border-b border-outline-variant/20 flex justify-between items-center bg-gradient-to-r from-primary/5 to-transparent flex-shrink-0">
              <div className="flex items-center gap-3 flex-wrap">
                <h3 className="text-title-md font-bold text-on-surface flex items-center gap-2">
                  <Icon name={editingModule ? "edit_document" : "playlist_add"} size={22} className="text-primary" />
                  {editingModule ? "Edit Module" : "Add Module"}
                </h3>
                {(project?.totalHours || (project?.startDate && project?.endDate)) && (() => {
                  const { displayTotal, displayRemaining, projTotalHours, remainingHours } = calculateRemainingModuleHours(
                    project.startDate,
                    project.endDate,
                    modules,
                    editingModule?.id || editingModule?._id,
                    project.totalHours
                  );
                  if (!projTotalHours || projTotalHours === "0") return null;
                  const showTotal = displayTotal || `${projTotalHours} hrs`;
                  const showRemaining = displayRemaining || `${remainingHours} hrs`;
                  return (
                    <div className="px-2.5 py-1 bg-primary/10 border border-primary/20 rounded-lg text-xs font-semibold text-primary flex items-center gap-1 whitespace-nowrap shadow-xs">
                      <Icon name="schedule" size={15} className="text-primary" />
                      <span>
                        Project Time: <strong>{showTotal}</strong> / Remaining Time: <strong>{showRemaining}</strong>
                      </span>
                    </div>
                  );
                })()}
              </div>
              <button
                type="button"
                onClick={() => setIsModuleModalOpen(false)}
                className="text-on-surface-variant hover:text-on-surface p-1 rounded-lg hover:bg-surface-container transition-colors cursor-pointer flex items-center justify-center"
              >
                <Icon name="close" size={20} />
              </button>
            </div>

            <form onSubmit={handleSaveModule} className="p-6 space-y-4 overflow-y-auto">
              <div className="space-y-1">
                <div className="flex items-center justify-between">
                  <label className="font-semibold text-sm text-[#4b5563]" htmlFor="modModalName">
                    Module / Feature Name <span className="text-error">*</span>
                  </label>
                  <span className="text-[11px] text-primary font-semibold">
                    (1 template modules)
                  </span>
                </div>
                <SearchableSelect
                  id="modModalName"
                  value={moduleForm.name}
                  onChange={(val) => setModuleForm({ ...moduleForm, name: val })}
                  options={["Default Module", "Dashboard", "User Management", "Settings"]}
                  placeholder="Select module or type custom module"
                  allowCustom={true}
                />
              </div>

              {/* Time Type Toggle */}
              <div className="space-y-1.5">
                <label className="font-semibold text-sm text-[#4b5563]">Time Type <span className="text-error">*</span></label>
                <div className="flex gap-2">
                  {["Hours based", "Minutes based"].map((type) => (
                    <button
                      key={type}
                      type="button"
                      onClick={() => handleTimeTypeToggle(type)}
                      className={`flex-1 py-2 px-3 rounded-lg text-sm font-semibold border transition-all cursor-pointer ${moduleForm.timeType === type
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
              {moduleForm.timeType === "Hours based" ? (
                <div className="space-y-1">
                  <div className="flex items-center justify-between">
                    <label className="font-semibold text-sm text-[#4b5563]" htmlFor="modTotalHours">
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
                    const { remainingHours, remainingMinutes } = calculateRemainingModuleHours(
                      project?.startDate,
                      project?.endDate,
                      modules,
                      editingModule?.id || editingModule?._id,
                      project?.totalHours
                    );
                    const remainingNum = parseFloat(remainingHours) || 0;
                    const enteredHoursNum = parseFloat(moduleForm.totalHours) || 0;
                    const isHoursOver = enteredHoursNum > remainingNum;
                    const timeValidation = moduleForm.totalHours ? validateTimeInput(moduleForm.totalHours, 'Hours') : { isValid: true, error: null };

                    const childAllocMinutes = calculateModuleChildAllocationMinutes(editingModule);
                    const enteredMinutes = parseTimeToMinutes(moduleForm.totalHours, 'Hours');
                    const isBelowChildAlloc = Boolean(editingModule && moduleForm.totalHours && childAllocMinutes > 0 && enteredMinutes < childAllocMinutes);

                    return (
                      <>
                        <input
                          id="modTotalHours"
                          type="text"
                          required
                          value={moduleForm.totalHours}
                          onChange={(e) => setModuleForm({ ...moduleForm, totalHours: e.target.value.replace(/[^0-9.]/g, '') })}
                          className={`w-full px-3 py-2 bg-surface-container-low border rounded-lg text-on-surface font-medium focus:outline-none text-sm transition-colors ${
                            !timeValidation.isValid || isHoursOver || isBelowChildAlloc
                              ? "border-rose-500 focus:ring-2 focus:ring-rose-500 bg-rose-50/20"
                              : "border-outline-variant/30 focus:ring-2 focus:ring-primary"
                          }`}
                          placeholder="e.g. 8 or 5.30 (5 hrs 30 mins)"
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
                                Entered time (<strong>{formatDisplayTime(enteredHoursNum, 'Hours')}</strong>) exceeds available project time (<strong>{formatDisplayTime(remainingHours, 'Hours')}</strong>). Click{" "}
                                <button
                                  type="button"
                                  onClick={handleOpenExtensionModal}
                                  className="underline font-bold text-rose-700 hover:text-rose-900 cursor-pointer"
                                >
                                  Increase Time
                                </button>{" "}
                                to increase project time.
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
                    <label className="font-semibold text-sm text-[#4b5563]" htmlFor="modTotalMin">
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
                      project?.startDate,
                      project?.endDate,
                      modules,
                      editingModule?.id || editingModule?._id,
                      project?.totalHours
                    );
                    const remainingMinNum = remainingMinutes !== undefined ? remainingMinutes : Math.round((parseFloat(remainingHours) || 0) * 60);
                    const enteredMinNum = parseFloat(moduleForm.totalMin) || 0;
                    const isMinOver = enteredMinNum > remainingMinNum;
                    const timeValidation = moduleForm.totalMin ? validateTimeInput(moduleForm.totalMin, 'Minutes') : { isValid: true, error: null };

                    const childAllocMinutes = calculateModuleChildAllocationMinutes(editingModule);
                    const enteredMinutes = parseTimeToMinutes(moduleForm.totalMin, 'Minutes');
                    const isBelowChildAlloc = Boolean(editingModule && moduleForm.totalMin && childAllocMinutes > 0 && enteredMinutes < childAllocMinutes);

                    return (
                      <>
                        <input
                          id="modTotalMin"
                          type="text"
                          required
                          value={moduleForm.totalMin}
                          onChange={(e) => setModuleForm({ ...moduleForm, totalMin: e.target.value.replace(/[^0-9]/g, '') })}
                          className={`w-full px-3 py-2 bg-surface-container-low border rounded-lg text-on-surface font-medium focus:outline-none text-sm transition-colors ${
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
                                Entered time (<strong>{enteredMinNum} mins</strong>) exceeds available project time (<strong>{remainingMinNum} mins</strong> / {formatDisplayTime(remainingHours, 'Hours')}). Click{" "}
                                <button
                                  type="button"
                                  onClick={handleOpenExtensionModal}
                                  className="underline font-bold text-rose-700 hover:text-rose-900 cursor-pointer"
                                >
                                  Increase Time
                                </button>{" "}
                                to increase project time.
                              </span>
                            </div>
                          </div>
                        )}
                      </>
                    );
                  })()}
                </div>
              )}

              <div className="pt-4 flex justify-end gap-3 border-t border-outline-variant/20">
                <button
                  type="button"
                  onClick={() => setIsModuleModalOpen(false)}
                  className="px-5 py-2 border border-outline-variant/30 rounded-lg font-bold text-label-md hover:bg-surface-container-low transition-colors cursor-pointer text-on-surface-variant"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSavingModule}
                  className="px-6 py-2 bg-primary text-white rounded-lg font-bold text-label-md hover:brightness-110 active:scale-[0.98] transition-all cursor-pointer shadow-md shadow-primary/10 flex items-center gap-1.5 disabled:opacity-50"
                >
                  <Icon name="save" size={18} />
                  {isSavingModule ? "Saving..." : (editingModule ? "Update" : "Save")}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Increase Project Time Modal / Extension Popup */}
      {(() => {
        const isMinutesExt = moduleForm.timeType === "Minutes based";
        const { remainingHours, remainingHoursFormatted } = calculateRemainingModuleHours(
          project?.startDate,
          project?.endDate,
          modules,
          editingModule?.id || editingModule?._id,
          project?.totalHours
        );
        const remHNum = parseFloat(remainingHours) || 0;

        const contextInfoNode = isModuleModalOpen && moduleForm.name.trim() ? (
          <>
            <div>
              <span className="text-slate-500 font-medium">Adding Module: </span>
              <strong className="text-slate-800">{moduleForm.name}</strong>
            </div>
            <div>
              <span className="text-slate-500 font-medium">Given Time: </span>
              <strong className="text-primary font-bold">
                {isMinutesExt ? `${moduleForm.totalMin || 0} mins` : `${moduleForm.totalHours || 0} hrs`}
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
            title="Increase Project Time / Extension"
            subtitle={project?.projectName ? `Project: ${project.projectName}` : ""}
            contextInfo={contextInfoNode}
            projectName={project?.projectName || project?.name || "Project"}
            projectTotalHours={project?.totalHours || "0 hrs"}
            projectRemainingHours={remainingHoursFormatted || `${remHNum} hrs`}
            projectRemainingHoursNum={remHNum}
            projectStartDate={project?.startDate}
            projectEndDate={project?.endDate}
            projectAddHours={modalAddHours}
            onProjectAddHoursChange={handleModalHoursChange}
            projectReason={extensionReason}
            onProjectReasonChange={setExtensionReason}
            projectCustomReason={customReason}
            onProjectCustomReasonChange={setCustomReason}
            onSubmit={handleConfirmExtension}
            isSubmitting={isSavingModule}
            submitText={
              isModuleModalOpen && moduleForm.name.trim()
                ? (editingModule ? "Confirm Extension & Update Module" : "Confirm Extension & Add Module")
                : "Confirm & Save Extension"
            }
          />
        );
      })()}
    </div>
  );
};

export default ModulePage;
