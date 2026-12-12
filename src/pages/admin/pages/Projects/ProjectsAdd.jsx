import Icon from '../../../../components/Icon';
import React, { useState, useEffect } from "react";

import { useNavigate, useParams, useSearchParams } from "react-router-dom";

import { useToast } from "../../../../context/ToastContext";

import { useConfirmation } from "../../../../context/ConfirmationContext";
import { useSubmitGuard } from "../../../../hooks/useSubmitGuard";

import DateRangePicker from "../../../../components/DateRangePicker";

import { getProjectTypes } from "../../../../api/projectTypeService";

import { getPrepareModule } from "../../../../api/prepareModuleService";

import { getProjects, getProjectById, createProject, updateProject, mapProjectToFrontend, mapProjectToBackend, calculateTotalHoursFromDates, calculateExtendedEndDate, validateModuleDates, validateModuleHours, calculateRemainingModuleHours } from "../../../../api/projectService";

import { getClients, addClient } from "../../../../api/clientService";

import { getTechnologies } from "../../../../api/technologyService";

import { getEmployees } from "../../../../api/employeeService";

import { formatDateOnly } from "../../../../utils/dateFormatter";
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


const PROJECT_STATUSES = ["Not Started", "In Progress", "Pending", "On Hold", "Completed"];
const PROJECT_PRIORITIES = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];

const SearchableSelect = ({
  id,
  value,
  onChange,
  options,
  placeholder,
  className = "",
  allowCustom = false,
  onCustomAdd = null,
  customAddLabel = "",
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

  const exactMatch = filteredOptions.some(opt => {
    const text = typeof opt === 'object' ? opt.name : opt;
    return text.toLowerCase() === (search || "").trim().toLowerCase();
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
        const exact = filteredOptions.find(opt => {
          const text = typeof opt === 'object' ? opt.name : opt;
          return text.toLowerCase() === search.toLowerCase();
        });
        if (exact) {
          handleSelect(exact);
          return;
        }
      }
      if (allowCustom && search.trim()) {
        if (onCustomAdd) {
          onCustomAdd(search.trim());
        } else {
          onChange(search.trim());
        }
        setIsOpen(false);
      } else if (filteredOptions.length > 0) {
        handleSelect(filteredOptions[0]);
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
                  <span className="truncate">Add New "{search.trim()}" {customAddLabel ? `as ${customAddLabel}` : ''}</span>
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
                <span className="truncate">Add New "{search.trim()}" {customAddLabel ? `as ${customAddLabel}` : ''}</span>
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

const ProjectsAdd = () => {
  const navigate = useNavigate();
  const { projectId } = useParams();
  const [searchParams] = useSearchParams();
  const toast = useToast();
  const confirm = useConfirmation();
  const { isSubmitting, isSubmittingKey, guardSubmit } = useSubmitGuard(400);
  const isEditMode = !!projectId;
  const [originalEndDate, setOriginalEndDate] = useState("");
  const [originalEstimatedHours, setOriginalEstimatedHours] = useState("");
  const [deadlineExtensions, setDeadlineExtensions] = useState([]);
  const [isExtensionModalOpen, setIsExtensionModalOpen] = useState(false);
  const [extensionReason, setExtensionReason] = useState("");
  const [customReason, setCustomReason] = useState("");
  const [modalAddHours, setModalAddHours] = useState("8");
  const [pendingProjectData, setPendingProjectData] = useState(null);

  const handleModalHoursChange = (val) => {
    const clean = val.replace(/[^0-9.]/g, '');
    setModalAddHours(clean);
  };

  const handleOpenExtensionModal = (defaultExtraHours = null) => {
    let defaultHours = 8;
    if (typeof defaultExtraHours === "number" && defaultExtraHours > 0) {
      defaultHours = defaultExtraHours;
    } else {
      const { remainingHours } = calculateRemainingModuleHours(
        startDate,
        endDate,
        modules,
        editingModule?.id,
        estimatedHours
      );
      const remainingNum = parseFloat(remainingHours) || 0;
      const enteredHoursNum = parseFloat(modTotalHours) || 0;
      const neededExtraH = Math.max(0, enteredHoursNum - remainingNum);

      if (neededExtraH > 0) {
        defaultHours = Math.ceil(neededExtraH);
      }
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
      toast.error("Please enter valid additional hours to increase.");
      return;
    }
    const finalReason = extensionReason === "Other" ? customReason.trim() : extensionReason.trim();
    if (!finalReason) {
      toast.error(extensionReason === "Other" ? "Please specify the custom extension reason." : "Please enter a reason for the extension.");
      return;
    }

    try {
      const baseH = parseFloat(String(originalEstimatedHours || estimatedHours || actualHours || "").replace(/[^0-9.]/g, "")) || 0;
      let newTotalH = baseH + addH;
      if (pendingProjectData && parseFloat(String(estimatedHours || "").replace(/[^0-9.]/g, "")) > baseH) {
        newTotalH = parseFloat(String(estimatedHours || "").replace(/[^0-9.]/g, ""));
      }
      const newTotalHoursStr = `${newTotalH} hrs`;

      const extraDays = Math.ceil(addH / 8);
      let calculatedEndDate = endDate || originalEndDate || "";
      if (calculatedEndDate) {
        calculatedEndDate = calculateExtendedEndDate(calculatedEndDate, extraDays);
      }

      const newExtensionObj = {
        extendedFrom: originalEndDate || endDate || startDate || new Date().toISOString().split('T')[0],
        extendedTo: calculatedEndDate || endDate || "",
        reason: finalReason,
        extendedAt: new Date().toISOString(),
        addedHours: addH
      };

      const updatedExtensions = [...(deadlineExtensions || []), newExtensionObj];

      setEstimatedHours(String(newTotalH));
      setEstimatedDays(String(Math.round((newTotalH / 8) * 100) / 100));
      setActualHours(newTotalHoursStr);
      setOriginalEstimatedHours(String(newTotalH));
      if (calculatedEndDate) {
        setEndDate(calculatedEndDate);
        setOriginalEndDate(calculatedEndDate);
      }
      setDeadlineExtensions(updatedExtensions);

      if (pendingProjectData) {
        const updatedData = {
          ...pendingProjectData,
          totalHours: newTotalHoursStr,
          actualHours: newTotalHoursStr,
          endDate: calculatedEndDate || endDate,
          deadlineExtensions: updatedExtensions
        };
        setIsExtensionModalOpen(false);
        setPendingProjectData(null);
        await saveProjectDetails(updatedData);
      } else if (isEditMode && projectId) {
        const updatePayload = {
          totalHours: newTotalHoursStr,
          actualHours: newTotalHoursStr,
          endDate: calculatedEndDate || endDate,
          deadlineExtensions: updatedExtensions
        };
        const res = await updateProject(projectId, updatePayload);
        if (res && res.success) {
          broadcastProjectUpdate({
            type: 'PROJECT_UPDATED',
            projectId: projectId,
            totalHours: newTotalHoursStr,
            endDate: calculatedEndDate || endDate
          });
          toast.success(`Project time increased by +${addH} hrs successfully!`);
        } else {
          toast.error(res?.message || "Failed to save extension to database");
        }
        setIsExtensionModalOpen(false);
      } else {
        toast.success(`Project time increased by +${addH} hrs!`);
        setIsExtensionModalOpen(false);
      }
    } catch (err) {
      console.error("Error extending project time:", err);
      toast.error("Failed to extend project time");
    }
  };

  const [activeTab, setActiveTab] = useState(searchParams.get("tab") || "details"); // "details" | "modules" | "employees" | "documents" | "urls"
  const [moduleSearchTerm, setModuleSearchTerm] = useState("");
  const [rawProjectTypes, setRawProjectTypes] = useState([]);
  const [projectTypes, setProjectTypes] = useState([]);
  const [type, setType] = useState("");
  const [prepareModules, setPrepareModules] = useState([]);
  const [clientsList, setClientsList] = useState([]);
  const [clientsRawList, setClientsRawList] = useState([]);
  const [client, setClient] = useState("");
  const [clientIdState, setClientIdState] = useState(null);

  // Quick Add Client modal state
  const [isAddClientModalOpen, setIsAddClientModalOpen] = useState(false);
  const [newClientName, setNewClientName] = useState("");
  const [newClientPhone, setNewClientPhone] = useState("");
  const [newClientEmail, setNewClientEmail] = useState("");
  const [isSavingClient, setIsSavingClient] = useState(false);

  const handleOpenAddClient = (initialName = "") => {
    setNewClientName(initialName);
    setNewClientPhone("");
    setNewClientEmail("");
    setIsAddClientModalOpen(true);
  };

  const handleCloseAddClient = () => {
    setIsAddClientModalOpen(false);
    setNewClientName("");
    setNewClientPhone("");
    setNewClientEmail("");
  };

  const handleSaveNewClient = async (e) => {
    e.preventDefault();
    if (!newClientName.trim() || !newClientPhone.trim() || !newClientEmail.trim()) {
      toast.error("Please fill in all client fields");
      return;
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    const emailsList = newClientEmail.split(',').map(em => em.trim()).filter(Boolean);
    if (emailsList.length === 0) {
      toast.error("Please enter at least one email address");
      return;
    }
    for (const em of emailsList) {
      if (!emailRegex.test(em)) {
        toast.error(`Please enter a valid email address: "${em}"`);
        return;
      }
    }

    const phonesList = newClientPhone.split(',').map(p => p.trim()).filter(Boolean);
    if (phonesList.length === 0) {
      toast.error("Please enter at least one phone number");
      return;
    }

    const formattedEmail = emailsList.join(', ');
    const formattedPhone = phonesList.join(', ');

    try {
      setIsSavingClient(true);
      const payload = {
        clientName: newClientName.trim(),
        phone: formattedPhone,
        email: formattedEmail
      };
      const res = await addClient(payload);
      if (res.success && res.client) {
        const savedName = res.client.clientName;
        const savedId = res.client._id || res.client.id;
        setClientsRawList(prev => [{ _id: savedId, clientName: savedName }, ...prev]);
        setClientsList(prev => prev.includes(savedName) ? prev : [savedName, ...prev]);
        setClient(savedName);
        setClientIdState(savedId);
        toast.success(`Client "${savedName}" added and selected!`);
        handleCloseAddClient();
      }
    } catch (error) {
      console.error("Save client error:", error);
      toast.error(error.response?.data?.message || "Failed to add client");
    } finally {
      setIsSavingClient(false);
    }
  };

  useEffect(() => {
    const fetchTypes = async () => {
      try {
        const res = await getProjectTypes();
        if (res.success && res.data && res.data.length > 0) {
          setRawProjectTypes(res.data);
          const names = res.data.map(item => item.name);
          setProjectTypes(names);
        }
      } catch (err) {
        console.error("Error loading project types:", err);
      }
    };
    fetchTypes();
  }, [isEditMode, type]);

  useEffect(() => {
    const fetchPrepModules = async () => {
      if (!type || rawProjectTypes.length === 0) return;
      const matched = rawProjectTypes.find(
        pt => pt.name && pt.name.trim().toLowerCase() === type.trim().toLowerCase()
      );
      if (matched) {
        const typeId = matched._id || matched.id;
        try {
          const res = await getPrepareModule(typeId);
          if (res.success && res.data) {
            const mods = (res.data.modules || []).map(m => ({
              name: m.name || m.moduleName || "",
              submodules: (m.submodules || m.subModules || []).map(s => ({
                name: s.name || s.subModule || "",
                description: s.description || ""
              }))
            }));
            setPrepareModules(mods);
          } else {
            setPrepareModules([]);
          }
        } catch (err) {
          console.error("Error fetching prepare modules for type:", err);
          setPrepareModules([]);
        }
      } else {
        setPrepareModules([]);
      }
    };
    fetchPrepModules();
  }, [type, rawProjectTypes]);

  useEffect(() => {
    const fetchClients = async () => {
      try {
        const res = await getClients();
        if (res.success && res.clients && res.clients.length > 0) {
          setClientsRawList(res.clients);
          const names = res.clients.map(item => item.clientName);
          setClientsList(names);
        }
      } catch (err) {
        console.error("Error loading clients:", err);
      }
    };
    fetchClients();
  }, [isEditMode, client]);

  useEffect(() => {
    const tabParam = searchParams.get("tab");
    if (tabParam && ["details", "employees", "modules", "documents", "urls"].includes(tabParam)) {
      setActiveTab(tabParam);
    }
  }, [searchParams]);

  const [allEmployees, setAllEmployees] = useState([]);
  const [selectedEmpName, setSelectedEmpName] = useState("");
  const [empRoleInput, setEmpRoleInput] = useState("");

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

  const [name, setName] = useState("");
  const [budget, setBudget] = useState("");
  const [budgetWithoutGst, setBudgetWithoutGst] = useState("");
  const [budgetWithGst, setBudgetWithGst] = useState("");
  const [budgetGstType, setBudgetGstType] = useState("");
  const [isBudgetNotApplicable, setIsBudgetNotApplicable] = useState(false);

  const handleNotApplicableToggle = (checked) => {
    setIsBudgetNotApplicable(checked);
    if (checked) {
      setBudget("Not Applicable");
      setBudgetWithoutGst("Not Applicable");
      setBudgetWithGst("Not Applicable");
      setBudgetGstType("");
    } else {
      setBudget("");
      setBudgetWithoutGst("");
      setBudgetWithGst("");
      setBudgetGstType("");
    }
  };

  const handleBudgetChange = (amountStr, gstType) => {
    setBudget(amountStr);
    const amount = parseFloat(amountStr) || 0;
    if (gstType === "Without GST") {
      setBudgetWithoutGst(amountStr);
      setBudgetWithGst(amount > 0 ? (amount * 1.18).toFixed(2) : "");
    } else if (gstType === "With GST") {
      setBudgetWithGst(amountStr);
      setBudgetWithoutGst(amount > 0 ? (amount / 1.18).toFixed(2) : "");
    } else {
      setBudgetWithoutGst("");
      setBudgetWithGst("");
    }
  };

  const handleGstTypeChange = (newType) => {
    setBudgetGstType(newType);
    const amount = parseFloat(budget) || 0;
    if (amount > 0) {
      if (newType === "Without GST") {
        setBudgetWithoutGst(budget);
        setBudgetWithGst((amount * 1.18).toFixed(2));
      } else if (newType === "With GST") {
        setBudgetWithGst(budget);
        setBudgetWithoutGst((amount / 1.18).toFixed(2));
      } else {
        setBudgetWithoutGst("");
        setBudgetWithGst("");
      }
    } else {
      setBudgetWithoutGst("");
      setBudgetWithGst("");
    }
  };
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [estimatedDays, setEstimatedDays] = useState("");
  const [estimatedHours, setEstimatedHours] = useState("");
  const [estimatedMinutes, setEstimatedMinutes] = useState("");
  const [estimateUnit, setEstimateUnit] = useState("D"); // "D" (Days) or "H" (Hours), default is "D"
  const [estimateHourUnit, setEstimateHourUnit] = useState("h"); // "h" (Hours) or "m" (Minutes), default is "h"
  const [estimateError, setEstimateError] = useState(null);

  const handleDaysChange = (val) => {
    const clean = val.replace(/[^0-9.]/g, '');
    setEstimatedDays(clean);
    setEstimateError(null);
    const num = parseFloat(clean);
    if (!isNaN(num) && num > 0) {
      const calcHours = Math.round(num * 8 * 100) / 100;
      setEstimatedHours(String(calcHours));
      setEstimatedMinutes(String(Math.round(calcHours * 60)));
      setActualHours(formatMinutesToDisplay(calcHours * 60));
    } else {
      setEstimatedHours("");
      setEstimatedMinutes("");
      setActualHours("");
    }
  };

  const handleHoursChange = (val) => {
    const clean = val.replace(/[^0-9.]/g, '');
    setEstimatedHours(clean);
    if (!clean) {
      setEstimatedMinutes("");
      setEstimatedDays("");
      setActualHours("");
      setEstimateError(null);
      return;
    }
    const valResult = validateTimeInput(clean, 'Hours');
    if (valResult.isValid) {
      setEstimateError(null);
      const mins = valResult.minutes;
      setEstimatedMinutes(String(mins));
      const calcDays = Math.round((mins / (8 * 60)) * 100) / 100;
      setEstimatedDays(String(calcDays));
      setActualHours(valResult.formattedDisplay);
    } else {
      setEstimateError(valResult.error);
      const num = parseFloat(clean);
      if (!isNaN(num) && num > 0) {
        const calcDays = Math.round((num / 8) * 100) / 100;
        setEstimatedDays(String(calcDays));
      }
    }
  };

  const handleMinutesChange = (val) => {
    const clean = val.replace(/[^0-9]/g, '');
    setEstimatedMinutes(clean);
    if (!clean) {
      setEstimatedHours("");
      setEstimatedDays("");
      setActualHours("");
      setEstimateError(null);
      return;
    }
    const valResult = validateTimeInput(clean, 'Minutes');
    if (valResult.isValid) {
      setEstimateError(null);
      const mins = valResult.minutes;
      const calcHours = Math.round((mins / 60) * 100) / 100;
      setEstimatedHours(String(calcHours));
      const calcDays = Math.round((mins / (8 * 60)) * 100) / 100;
      setEstimatedDays(String(calcDays));
      setActualHours(valResult.formattedDisplay);
    } else {
      setEstimateError(valResult.error);
    }
  };

  const handleHourUnitToggle = (subUnit) => {
    setEstimateHourUnit(subUnit);
    if (subUnit === "m") {
      if (estimatedHours) {
        const mins = parseTimeToMinutes(estimatedHours, "Hours");
        if (mins > 0) {
          setEstimatedMinutes(String(mins));
          const calcDays = Math.round((mins / (8 * 60)) * 100) / 100;
          setEstimatedDays(String(calcDays));
          setActualHours(formatMinutesToDisplay(mins));
        }
      }
      setEstimateError(null);
    } else {
      if (estimatedMinutes) {
        const numMins = parseInt(estimatedMinutes, 10);
        if (!isNaN(numMins) && numMins > 0) {
          if (numMins >= 60) {
            const h = Math.floor(numMins / 60);
            const rm = numMins % 60;
            const hStr = rm === 0 ? `${h}` : `${h}.${String(rm).padStart(2, '0')}`;
            setEstimatedHours(hStr);
            setEstimateError(null);
          } else {
            const hDec = Math.round((numMins / 60) * 100) / 100;
            setEstimatedHours(String(hDec));
            const valRes = validateTimeInput(String(hDec), "Hours");
            if (!valRes.isValid) {
              setEstimateError(valRes.error);
            }
          }
        }
      } else if (estimatedHours) {
        const valRes = validateTimeInput(estimatedHours, "Hours");
        if (!valRes.isValid) {
          setEstimateError(valRes.error);
        } else {
          setEstimateError(null);
        }
      }
    }
  };
  const [status, setStatus] = useState(searchParams.get("status") || "");
  const [projectCategory, setProjectCategory] = useState("New Project");
  const [actualHours, setActualHours] = useState("");
  const [isDirectCompleted, setIsDirectCompleted] = useState(searchParams.get("from") === "completed");
  const [image, setImage] = useState("");
  const [totalProjectsCount, setTotalProjectsCount] = useState(0);
  const fileInputRef = React.useRef(null);

  useEffect(() => {
    const fetchProjectsCount = async () => {
      try {
        const res = await getProjects();
        if (res && res.success && res.projects) {
          const count = res.projects.length;
          const maxCount = isEditMode ? Math.max(count, 1) : count + 1;
          setTotalProjectsCount(maxCount);
        }
      } catch (err) {
        console.error("Error fetching projects count:", err);
      }
    };
    fetchProjectsCount();
  }, [isEditMode, projectId]);

  const handleImageChange = (e) => {
    const file = e.target.files[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      toast.error("Please upload an image file (JPEG, PNG, WebP)");
      e.target.value = '';
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      toast.error("Cover image size exceeds 5MB limit. Please upload an image smaller than 5MB.");
      e.target.value = '';
      return;
    }
    const reader = new FileReader();
    reader.onloadend = () => {
      setImage(reader.result);
      toast.success("Image uploaded successfully");
    };
    reader.readAsDataURL(file);
  };
  const [description, setDescription] = useState("");
  const [technologies, setTechnologies] = useState([]);
  const [techInput, setTechInput] = useState("");
  const [allAvailableTechs, setAllAvailableTechs] = useState([]);

  const techOptions = allAvailableTechs.filter(t => !technologies.includes(t.name));

  // Tab 2: Modules State
  const [modules, setModules] = useState([]);
  const [newModuleName, setNewModuleName] = useState("");
  const [alertNotificationsEnabled, setAlertNotificationsEnabled] = useState(true);

  // Toggle Web Push Alerts (ON/OFF) for project modules/submodules
  const handleToggleAlert = async () => {
    const newStatus = !alertNotificationsEnabled;
    setAlertNotificationsEnabled(newStatus);

    if (isEditMode && projectId) {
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
              `Push alerts ENABLED for "${name || 'Project'}". Summary update notification sent to team!`
            );
          } else {
            toast.info(
              `Push alerts MUTED for "${name || 'Project'}". No notifications will be sent while adding modules/submodules.`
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
    } else {
      if (newStatus) {
        toast.success("Push alerts enabled for this project.");
      } else {
        toast.info("Push alerts muted for this project.");
      }
    }
  };

  // Module Modal State
  const [isModuleModalOpen, setIsModuleModalOpen] = useState(false);
  const [editingModule, setEditingModule] = useState(null);
  const [modName, setModName] = useState("");
  const [modDeveloper, setModDeveloper] = useState("");
  const [modDeveloperId, setModDeveloperId] = useState("");
  const [modStatus, setModStatus] = useState("Not Started");
  const [modTimeType, setModTimeType] = useState("Hours based");
  const [modStartDate, setModStartDate] = useState("");
  const [modEndDate, setModEndDate] = useState("");
  const [modTotalHours, setModTotalHours] = useState("");
  const [modHourUnit, setModHourUnit] = useState("h"); // "h" or "m"
  const [modMinutes, setModMinutes] = useState("");
  const [modTimeError, setModTimeError] = useState(null);

  // Assign to Modal State
  const [isAssignDevModalOpen, setIsAssignDevModalOpen] = useState(false);
  const [assigningModId, setAssigningModId] = useState(null);
  const [selectedAssignDev, setSelectedAssignDev] = useState("");

  // Tab 3: Assigned Employees State
  const [assignedEmployees, setAssignedEmployees] = useState([]);

  const saveProjectFieldsSilently = async (updatedFields) => {
    if (!isEditMode) return;
    try {
      const finalHoursStr = actualHours || (estimatedHours ? `${estimatedHours} hrs` : "");
      const currentProjectData = {
        id: projectId,
        name: name.trim(),
        type,
        projectCategory: projectCategory || "New Project",
        budget: isBudgetNotApplicable ? "Not Applicable" : (parseFloat(budget) || 0),
        budgetWithoutGst: isBudgetNotApplicable ? "Not Applicable" : (parseFloat(budgetWithoutGst) || 0),
        budgetWithGst: isBudgetNotApplicable ? "Not Applicable" : (parseFloat(budgetWithGst) || 0),
        client,
        startDate,
        endDate,
        status,
        baseEstimatedHours: originalEstimatedHours ? `${originalEstimatedHours} hrs` : finalHoursStr,
        actualHours: actualHours || finalHoursStr,
        totalHours: finalHoursStr,
        isDirectCompleted: isDirectCompleted || searchParams.get("from") === "completed",
        alertNotificationsEnabled,
        image: image.trim() || "",
        description: description.trim(),
        technologies,
        modules,
        employees: assignedEmployees,
        documents,
        urls,
        deadlineExtensions: [...deadlineExtensions],
        ...updatedFields
      };
      const res = await updateProject(projectId, mapProjectToBackend(currentProjectData));
      if (res.success && res.project) {
        const newProj = mapProjectToFrontend(res.project);
        setModules(newProj.modules || []);
        setAssignedEmployees(newProj.employees || []);
        setDocuments(newProj.documents || []);
        setUrls(newProj.urls || []);
        try {
          localStorage.removeItem("add_project_draft");
          localStorage.removeItem("project_module_sync_event");
        } catch (e) { }
      }
    } catch (err) {
      console.error("Error silently updating project:", err);
      toast.error("Failed to sync changes with server database");
    }
  };

  const handleEmployeeSelect = (empName) => {
    setSelectedEmpName(empName);
    const foundEmp = allEmployees.find(emp => emp.name === empName);
    if (foundEmp && foundEmp.position) {
      setEmpRoleInput(foundEmp.position);
    }
  };

  const handleAddEmployee = async (e) => {
    e.preventDefault();
    if (!selectedEmpName) {
      toast.error("Please select an employee");
      return;
    }

    const foundEmp = allEmployees.find(emp => emp.name === selectedEmpName);
    if (!foundEmp) {
      toast.error("Invalid employee selected");
      return;
    }

    if (assignedEmployees.some(ae => ae.id === foundEmp.id)) {
      toast.error("Employee is already assigned to this project");
      return;
    }

    const newAssignment = {
      id: foundEmp.id,
      name: foundEmp.name,
      role: empRoleInput.trim() || foundEmp.position || "Developer",
      TotalTiming: 0,
      module: [{ "Total Modules": 0, "Completed Modules": 0, "On Hold Modules": 0, "In Progress Modules": 0, "Not Started Modules": 0 }],
    };

    const updatedEmployees = [...assignedEmployees, newAssignment];
    setAssignedEmployees(updatedEmployees);
    setSelectedEmpName("");
    setEmpRoleInput("");

    if (isEditMode) {
      await saveProjectFieldsSilently({ employees: updatedEmployees });
      toast.success(`${foundEmp.name} assigned and saved to database`);
    } else {
      toast.success(`${foundEmp.name} added to team list`);
    }
  };

  const handleDeleteEmployee = (empId) => {
    const emp = assignedEmployees.find(e => e.id === empId);
    confirm({
      title: "Remove Employee",
      message: `Are you sure you want to remove "${emp?.name || 'this employee'}" from the project team?`,
      confirmText: "Remove",
      type: "danger",
      onConfirm: async () => {
        const updatedEmployees = assignedEmployees.filter(e => e.id !== empId);
        setAssignedEmployees(updatedEmployees);
        if (isEditMode) {
          await saveProjectFieldsSilently({ employees: updatedEmployees });
          toast.success("Employee removed and database updated");
        } else {
          toast.success("Employee removed from team list");
        }
      }
    });
  };

  const handleToggleLead = async (empId) => {
    const updatedEmployees = assignedEmployees.map(emp => ({
      ...emp,
      isLead: emp.id === empId ? !emp.isLead : false
    }));
    setAssignedEmployees(updatedEmployees);
    if (isEditMode) {
      await saveProjectFieldsSilently({ employees: updatedEmployees });
      toast.success("Project lead status updated and saved");
    } else {
      toast.success("Project lead status updated");
    }
  };

  // Tab 4: Documents State
  const [documents, setDocuments] = useState([]);
  const [docName, setDocName] = useState("");
  const [selectedDocFile, setSelectedDocFile] = useState(null);
  const fileInputDocRef = React.useRef(null);

  // Tab 5: Project URLs State
  const [urls, setUrls] = useState([]);
  const [urlName, setUrlName] = useState("");
  const [urlLink, setUrlLink] = useState("");
  const [editingLink, setEditingLink] = useState(null);

  // Load project draft from localStorage on mount (only for adding new project)
  useEffect(() => {
    if (isEditMode) return;
    try {
      const cached = localStorage.getItem("add_project_draft");
      if (cached) {
        const parsed = JSON.parse(cached);
        if (parsed.projectCategory) setProjectCategory(parsed.projectCategory);
        if (parsed.name) setName(parsed.name);
        if (parsed.type) setType(parsed.type);
        if (parsed.isBudgetNotApplicable) {
          setIsBudgetNotApplicable(true);
          setBudget("Not Applicable");
          setBudgetWithoutGst("Not Applicable");
          setBudgetWithGst("Not Applicable");
          setBudgetGstType("");
        } else {
          if (parsed.budget) setBudget(parsed.budget);
          if (parsed.budgetWithoutGst) setBudgetWithoutGst(parsed.budgetWithoutGst);
          if (parsed.budgetWithGst) setBudgetWithGst(parsed.budgetWithGst);
          if (parsed.budgetGstType) setBudgetGstType(parsed.budgetGstType);
        }
        if (parsed.client) setClient(parsed.client);
        if (parsed.startDate) setStartDate(parsed.startDate);
        if (parsed.endDate) setEndDate(parsed.endDate);
        if (parsed.estimatedDays) setEstimatedDays(parsed.estimatedDays);
        if (parsed.estimatedHours) {
          setEstimatedHours(parsed.estimatedHours);
        } else if (parsed.actualHours) {
          const h = parseFloat(String(parsed.actualHours).replace(/[^0-9.]/g, ''));
          if (h > 0) {
            setEstimatedHours(String(h));
            if (!parsed.estimatedDays) setEstimatedDays(String(Math.round((h / 8) * 100) / 100));
          }
        } else if (parsed.startDate && parsed.endDate) {
          const h = parseFloat(calculateTotalHoursFromDates(parsed.startDate, parsed.endDate)) || 0;
          if (h > 0) {
            setEstimatedHours(String(h));
            setEstimatedDays(String(Math.round((h / 8) * 100) / 100));
          }
        }
        if (parsed.status) setStatus(parsed.status);
        if (parsed.image) setImage(parsed.image);
        if (parsed.description) setDescription(parsed.description);
        if (parsed.technologies) setTechnologies(parsed.technologies);
        if (parsed.modules) setModules(parsed.modules);
        if (parsed.alertNotificationsEnabled !== undefined) setAlertNotificationsEnabled(Boolean(parsed.alertNotificationsEnabled));
        if (parsed.assignedEmployees) setAssignedEmployees(parsed.assignedEmployees);
        if (parsed.documents) setDocuments(parsed.documents);
        if (parsed.urls) setUrls(parsed.urls);
      }
    } catch (err) {
      console.error("Error loading project draft:", err);
    }
  }, [isEditMode]);

  // Save project draft to localStorage whenever any field changes (only for adding new project)
  useEffect(() => {
    if (isEditMode) return;
    const draft = {
      name,
      type,
      projectCategory,
      isBudgetNotApplicable,
      budget,
      budgetWithoutGst,
      budgetWithGst,
      budgetGstType,
      client,
      startDate,
      endDate,
      estimatedDays,
      estimatedHours,
      status,
      image,
      description,
      technologies,
      modules,
      alertNotificationsEnabled,
      assignedEmployees,
      documents,
      urls
    };
    localStorage.setItem("add_project_draft", JSON.stringify(draft));
  }, [
    isEditMode, name, type, projectCategory, isBudgetNotApplicable, budget, budgetWithoutGst, budgetWithGst, budgetGstType,
    client, startDate, endDate, status, image, description,
    technologies, modules, alertNotificationsEnabled, assignedEmployees, documents, urls
  ]);

  const handleClearDraft = () => {
    confirm({
      title: "Clear Form",
      message: "Are you sure you want to clear all entered details and start fresh?",
      confirmText: "Clear All",
      type: "danger",
      onConfirm: () => {
        setProjectCategory("New Project");
        setName("");
        setType("");
        setIsBudgetNotApplicable(false);
        setBudget("");
        setBudgetWithoutGst("");
        setBudgetWithGst("");
        setBudgetGstType("");
        setClient("");
        setStartDate("");
        setEndDate("");
        setStatus("");
        setImage("");
        setDescription("");
        setTechnologies([]);
        setTechInput("");
        setModules([]);
        setAlertNotificationsEnabled(true);
        setAssignedEmployees([]);
        setDocuments([]);
        setUrls([]);
        if (fileInputRef.current) {
          fileInputRef.current.value = "";
        }
        localStorage.removeItem("add_project_draft");
        toast.success("Form details cleared");
      }
    });
  };

  // Load project details if in Edit Mode
  useEffect(() => {
    const fetchProjectDetails = async () => {
      if (isEditMode) {
        try {
          const res = await getProjectById(projectId);
          if (res.success && res.project) {
            const project = mapProjectToFrontend(res.project);
            setName(project.name || "");
            setType(project.type || "");
            const bgWithout = project.budgetWithoutGst ? parseFloat(project.budgetWithoutGst) : 0;
            const bgWith = project.budgetWithGst ? parseFloat(project.budgetWithGst) : 0;
            if (
              project.budget === "Not Applicable" ||
              (typeof project.budget === "string" && project.budget.toLowerCase() === "not applicable") ||
              project.budgetWithoutGst === "Not Applicable" ||
              (typeof project.budgetWithoutGst === "string" && project.budgetWithoutGst.toLowerCase() === "not applicable")
            ) {
              setIsBudgetNotApplicable(true);
              setBudget("Not Applicable");
              setBudgetWithoutGst("Not Applicable");
              setBudgetWithGst("Not Applicable");
              setBudgetGstType("");
            } else {
              setIsBudgetNotApplicable(false);
              if (bgWithout > 0) {
                setBudgetGstType("Without GST");
                setBudget(bgWithout.toString());
                setBudgetWithoutGst(bgWithout.toString());
                setBudgetWithGst(bgWith.toString());
              } else if (bgWith > 0) {
                setBudgetGstType("With GST");
                setBudget(bgWith.toString());
                setBudgetWithoutGst(bgWithout.toString());
                setBudgetWithGst(bgWith.toString());
              } else {
                setBudgetGstType("");
                setBudget(project.budget ? project.budget.toString() : "");
                setBudgetWithoutGst("");
                setBudgetWithGst("");
              }
            }
            setClient(project.client || "");
            setClientIdState(project.clientId || null);
            setStartDate(project.startDate || "");
            setEndDate(project.endDate || "");
            setOriginalEndDate(project.endDate || "");
            const rawTimeStr = project.totalHours || project.actualHours || "";
            const existingH = parseFloat(String(rawTimeStr).replace(/[^0-9.]/g, ''));
            if (!isNaN(existingH) && existingH > 0) {
              const totMins = parseTimeToMinutes(rawTimeStr, 'Hours');
              setEstimatedHours(String(existingH));
              setEstimatedMinutes(String(totMins));
              const calcDays = Math.round((totMins / (8 * 60)) * 100) / 100;
              setEstimatedDays(String(calcDays));
              setOriginalEstimatedHours(String(existingH));
              setActualHours(formatMinutesToDisplay(totMins));

              // Smart unit detection: if not exact whole days, or under 8h, or explicitly stored as minutes/hours
              if (/mins?|minutes?/i.test(String(rawTimeStr)) || totMins < 60) {
                setEstimateUnit("H");
                setEstimateHourUnit("m");
              } else if (existingH % 8 !== 0 || String(rawTimeStr).includes('.') || existingH < 8) {
                setEstimateUnit("H");
                setEstimateHourUnit("h");
              } else {
                setEstimateUnit("D");
              }
            } else if (project.startDate && project.endDate) {
              const h = parseFloat(calculateTotalHoursFromDates(project.startDate, project.endDate)) || 0;
              if (h > 0) {
                setEstimatedHours(String(h));
                setEstimatedMinutes(String(Math.round(h * 60)));
                setEstimatedDays(String(Math.round((h / 8) * 100) / 100));
                setOriginalEstimatedHours(String(h));
                setActualHours(formatMinutesToDisplay(h * 60));
                if (h % 8 !== 0 || h < 8) {
                  setEstimateUnit("H");
                  setEstimateHourUnit("h");
                } else {
                  setEstimateUnit("D");
                }
              }
            }
            setDeadlineExtensions(project.deadlineExtensions || []);
            setStatus(project.status || PROJECT_STATUSES[0]);
            setProjectCategory(project.projectCategory || "New Project");
            setActualHours(project.actualHours || project.totalHours || "");
            setIsDirectCompleted(Boolean(project.isDirectCompleted));
            setImage(project.image || "");
            setDescription(project.description || "");
            setTechnologies(project.technologies || []);
            setModules(project.modules || []);
            setAlertNotificationsEnabled(project.alertNotificationsEnabled !== false);
            setAssignedEmployees(project.employees || []);

            const docsWithUploadBy = (project.documents || []).map(doc => ({
              ...doc,
              uploadedBy: doc.uploadedBy || "Manager"
            }));
            const urlsWithUploadBy = (project.urls || []).map(u => ({
              ...u,
              uploadedBy: u.uploadedBy || "Manager"
            }));
            setDocuments(docsWithUploadBy);
            setUrls(urlsWithUploadBy);
          } else {
            toast.error("Project not found");
            navigate("/admin/projects");
          }
        } catch (e) {
          console.error("Error loading project details:", e);
          toast.error("Failed to load project details");
        }
      }
    };
    fetchProjectDetails();
  }, [projectId, isEditMode, navigate, toast]);

  // Cross-tab synchronization effect for ProjectsAdd
  useEffect(() => {
    if (!isEditMode || !projectId) return;

    const handleSync = (data) => {
      if (String(data.projectId) === String(projectId)) {
        if (data.type === 'SUBMODULE_UPDATED' || data.type === 'SUBMODULE_DELETED' || data.type === 'PROJECT_UPDATED') {
          getProjectById(projectId).then(res => {
            if (res && res.success && res.project) {
              const proj = mapProjectToFrontend(res.project);
              setModules(proj.modules || []);
              setAssignedEmployees(proj.employees || []);
              if (proj.alertNotificationsEnabled !== undefined) {
                setAlertNotificationsEnabled(proj.alertNotificationsEnabled !== false);
              }
            }
          }).catch(err => console.error("Sync error in ProjectsAdd:", err));
        }
      }
    };

    const unsubscribe = subscribeProjectUpdate(handleSync);
    const handleFocus = () => {
      if (isEditMode && projectId) {
        getProjectById(projectId).then(res => {
          if (res && res.success && res.project) {
            const proj = mapProjectToFrontend(res.project);
            setModules(proj.modules || []);
            setAssignedEmployees(proj.employees || []);
            if (proj.alertNotificationsEnabled !== undefined) {
              setAlertNotificationsEnabled(proj.alertNotificationsEnabled !== false);
            }
          }
        }).catch(err => console.error("Focus sync error in ProjectsAdd:", err));
      }
    };
    window.addEventListener('focus', handleFocus);

    return () => {
      unsubscribe();
      window.removeEventListener('focus', handleFocus);
    };
  }, [isEditMode, projectId]);

  // Load technologies on component mount
  useEffect(() => {
    const fetchTechs = async () => {
      try {
        const res = await getTechnologies();
        if (res.success && res.technologies) {
          setAllAvailableTechs(res.technologies);
        }
      } catch (err) {
        console.error("Error loading technologies:", err);
      }
    };
    fetchTechs();
  }, []);

  const handleAddTech = (techName) => {
    const tech = (techName || techInput).trim();
    if (!tech) return;
    if (technologies.includes(tech)) {
      toast.error("Technology already added");
      return;
    }
    setTechnologies([...technologies, tech]);
    setTechInput("");
    toast.success(`Added ${tech}`);
  };

  // Tab 2: Modules Handlers
  const handleModHourUnitToggle = (unit) => {
    setModHourUnit(unit);
    if (unit === "m") {
      if (modTotalHours) {
        const mins = parseTimeToMinutes(modTotalHours, 'Hours');
        if (mins > 0) {
          setModMinutes(String(mins));
        }
      }
      setModTimeError(null);
    } else {
      if (modMinutes) {
        const numMins = parseInt(modMinutes, 10);
        if (!isNaN(numMins) && numMins > 0) {
          if (numMins >= 60) {
            const h = Math.floor(numMins / 60);
            const rm = numMins % 60;
            const hStr = rm === 0 ? `${h}` : `${h}.${String(rm).padStart(2, '0')}`;
            setModTotalHours(hStr);
            setModTimeError(null);
          } else {
            const hDec = Math.round((numMins / 60) * 100) / 100;
            setModTotalHours(String(hDec));
            const valRes = validateTimeInput(String(hDec), 'Hours');
            if (!valRes.isValid) {
              setModTimeError(valRes.error);
            }
          }
        }
      } else if (modTotalHours) {
        const valRes = validateTimeInput(modTotalHours, 'Hours');
        if (!valRes.isValid) {
          setModTimeError(valRes.error);
        } else {
          setModTimeError(null);
        }
      }
    }
  };

  const handleModHoursChange = (val) => {
    const clean = val.replace(/[^0-9.]/g, '');
    setModTotalHours(clean);
    if (!clean) {
      setModMinutes("");
      setModTimeError(null);
      return;
    }
    const valResult = validateTimeInput(clean, 'Hours');
    if (valResult.isValid) {
      setModTimeError(null);
      setModMinutes(String(valResult.minutes));
    } else {
      setModTimeError(valResult.error);
    }
    if (editingModule && projectId) {
      broadcastProjectUpdate({
        type: 'MODULE_HOURS_CHANGING',
        projectId,
        moduleId: editingModule.id,
        totalHours: clean
      });
    }
  };

  const handleModMinutesChange = (val) => {
    const clean = val.replace(/[^0-9]/g, '');
    setModMinutes(clean);
    if (!clean) {
      setModTotalHours("");
      setModTimeError(null);
      return;
    }
    const valResult = validateTimeInput(clean, 'Minutes');
    if (valResult.isValid) {
      setModTimeError(null);
      const mins = valResult.minutes;
      const calcHours = Math.round((mins / 60) * 100) / 100;
      setModTotalHours(String(calcHours));
    } else {
      setModTimeError(valResult.error);
    }
    if (editingModule && projectId) {
      broadcastProjectUpdate({
        type: 'MODULE_HOURS_CHANGING',
        projectId,
        moduleId: editingModule.id,
        totalHours: clean
      });
    }
  };

  const openAddModuleModal = () => {
    setEditingModule(null);
    setModName("");
    setModDeveloper("");
    setModDeveloperId("");
    setModStatus("Not Started");
    setModTimeType("Hours based");
    setModStartDate("");
    setModEndDate("");
    setModTotalHours("");
    setModMinutes("");
    setModHourUnit("h");
    setModTimeError(null);
    setIsModuleModalOpen(true);
  };

  const openEditModuleModal = (mod) => {
    setEditingModule(mod);
    setModName(mod.name || "");
    setModDeveloper(mod.developer || "");
    setModDeveloperId(mod.developerId || "");
    setModStatus(mod.status || "Not Started");
    setModTimeType("Hours based");
    setModStartDate(mod.startDate || "");
    setModEndDate(mod.endDate || "");
    const rawH = mod.totalHours || "";
    const isMins = /mins?|minutes?/i.test(String(rawH));
    const minsVal = parseTimeToMinutes(rawH, 'Hours');
    if (isMins || (minsVal < 60 && minsVal > 0)) {
      setModHourUnit("m");
      setModMinutes(String(minsVal));
      setModTotalHours(String(Math.round((minsVal / 60) * 100) / 100));
    } else {
      setModHourUnit("h");
      const hClean = String(rawH).replace(/[^0-9.]/g, '');
      setModTotalHours(hClean);
      setModMinutes(String(minsVal));
    }
    setModTimeError(null);
    setIsModuleModalOpen(true);
  };

  const closeModuleModal = () => {
    setIsModuleModalOpen(false);
    setEditingModule(null);
    setModName("");
    setModDeveloper("");
    setModDeveloperId("");
    setModStatus("Not Started");
    setModTimeType("Hours based");
    setModStartDate("");
    setModEndDate("");
    setModTotalHours("");
    setModMinutes("");
    setModHourUnit("h");
    setModTimeError(null);
  };

  const handleSaveModule = async (e) => {
    if (e && e.preventDefault) e.preventDefault();
    if (!modName.trim()) {
      toast.error("Please enter or select a module name");
      return;
    }

    const selectedName = modName.trim();

    // Prevent duplicate modules
    const duplicate = modules.some(
      m => m.name && m.name.trim().toLowerCase() === selectedName.toLowerCase() &&
        (!editingModule || String(m.id) !== String(editingModule.id))
    );
    if (duplicate) {
      toast.error("This module is already added to the project");
      return;
    }

    // VALIDATION: Validate Module Total Hours/Minutes against Project Working Hours
    const targetVal = modHourUnit === 'm' ? modMinutes : modTotalHours;
    const targetUnit = modHourUnit === 'm' ? 'Minutes' : 'Hours';
    if (!targetVal || !targetVal.trim()) {
      toast.error(`Est. Total ${modHourUnit === 'm' ? 'Minutes' : 'Hours'} is required`);
      return;
    }
    const timeValResult = validateTimeInput(targetVal, targetUnit);
    if (!timeValResult.isValid) {
      toast.error(timeValResult.error);
      return;
    }

    if (editingModule) {
      const childValidation = validateModuleTimeAgainstChildren(targetVal, targetUnit, editingModule);
      if (!childValidation.isValid) {
        toast.error(childValidation.error);
        return;
      }
    }

    const hoursVal = validateModuleHours(
      modHourUnit === 'm' ? `${modMinutes} mins` : modTotalHours,
      startDate,
      endDate,
      modules,
      editingModule?.id,
      estimatedHours
    );
    if (!hoursVal.valid) {
      toast.error(hoursVal.message);
      return;
    }

    const selectedNames = modDeveloper ? modDeveloper.split(',').map(s => s.trim()).filter(Boolean) : [];
    const devIds = selectedNames.map(name => {
      const found = allEmployees.find(emp => emp.name === name);
      return found?.id || "";
    }).filter(Boolean);
    const devId = devIds.join(', ');

    const computedModHours = modTimeType === "Hours based"
      ? (modHourUnit === 'm' ? `${modMinutes} mins` : `${modTotalHours}`)
      : (modStartDate && modEndDate ? calculateTotalHoursFromDates(modStartDate, modEndDate) : "");

    let updatedModules = [];
    if (editingModule) {
      updatedModules = modules.map((m) => {
        if (String(m.id) === String(editingModule.id)) {
          return {
            ...m,
            name: selectedName,
            developer: modDeveloper,
            developerId: devId,
            status: modStatus,
            timeType: modTimeType,
            startDate: modTimeType === "Date based" ? modStartDate : "",
            endDate: modTimeType === "Date based" ? modEndDate : "",
            totalHours: computedModHours,
          };
        }
        return m;
      });
    } else {
      // Check if selected module exists in Prepare Modules template for this project type
      const foundPrepMod = prepareModules.find(
        pm => pm.name && pm.name.trim().toLowerCase() === selectedName.toLowerCase()
      );

      let initialSubmodules = [];
      if (foundPrepMod && foundPrepMod.submodules && foundPrepMod.submodules.length > 0) {
        initialSubmodules = foundPrepMod.submodules.map((sub, idx) => ({
          id: Date.now() + idx + Math.floor(Math.random() * 1000),
          name: sub.name,
          description: sub.description || "",
          timeType: modTimeType,
          startDate: "",
          endDate: "",
          totalHours: "",
          status: "Not Started",
          tasks: [],
          createdAt: new Date().toISOString(),
          creationDate: new Date().toISOString()
        }));
      }

      const newModule = {
        id: Date.now(),
        name: selectedName,
        developer: modDeveloper,
        developerId: devId,
        status: modStatus,
        timeType: modTimeType,
        startDate: modTimeType === "Date based" ? modStartDate : "",
        endDate: modTimeType === "Date based" ? modEndDate : "",
        totalHours: computedModHours,
        submodules: initialSubmodules,
        createdAt: new Date().toISOString(),
        creationDate: new Date().toISOString()
      };

      updatedModules = [...modules, newModule];
    }

    // Sync developer with project employees list
    let updatedEmployees = [...assignedEmployees];
    selectedNames.forEach(name => {
      const foundEmp = allEmployees.find(emp => emp.name === name);
      if (foundEmp) {
        if (!updatedEmployees.some(emp => String(emp.id) === String(foundEmp.id))) {
          updatedEmployees.push({
            id: foundEmp.id,
            name: foundEmp.name,
            role: foundEmp.position || "Developer",
            TotalTiming: 0,
            module: [{ "Total Modules": 0, "Completed Modules": 0, "On Hold Modules": 0, "In Progress Modules": 0, "Not Started Modules": 0 }],
          });
        }
      }
    });
    setAssignedEmployees(updatedEmployees);

    setModules(updatedModules);
    closeModuleModal();

    const targetModId = editingModule ? editingModule.id : (updatedModules[updatedModules.length - 1]?.id);
    broadcastProjectUpdate({
      type: 'MODULE_UPDATED',
      projectId: projectId || Date.now(),
      moduleId: targetModId,
      totalHours: computedModHours,
      modules: updatedModules
    });

    if (isEditMode) {
      await saveProjectFieldsSilently({ modules: updatedModules, employees: updatedEmployees });
      toast.success(editingModule ? "Module updated successfully" : "Module added and saved to database");
    } else {
      toast.success(editingModule ? "Module updated" : "Module added to project");
    }
  };

  const handleDeleteModule = (modId) => {
    const mod = modules.find((m) => m.id === modId);
    confirm({
      title: "Delete Module",
      message: `Are you sure you want to delete the module "${mod?.name || 'this module'}"?`,
      confirmText: "Delete",
      type: "danger",
      onConfirm: async () => {
        const updatedModules = modules.filter((m) => m.id !== modId);
        setModules(updatedModules);
        broadcastProjectUpdate({
          type: 'MODULE_DELETED',
          projectId: projectId,
          moduleId: modId,
          modules: updatedModules
        });
        if (isEditMode) {
          await saveProjectFieldsSilently({ modules: updatedModules });
          toast.success("Module removed and database updated");
        } else {
          toast.success("Module removed");
        }
      }
    });
  };

  const handleOpenAssignModal = (mod) => {
    setAssigningModId(mod.id);
    setSelectedAssignDev(mod.developer || "");
    setIsAssignDevModalOpen(true);
  };

  const handleAssignDeveloper = async (e) => {
    e.preventDefault();
    const selectedNames = selectedAssignDev ? selectedAssignDev.split(',').map(s => s.trim()).filter(Boolean) : [];
    const devIds = selectedNames.map(name => {
      const found = allEmployees.find(emp => emp.name === name);
      return found?.id || "";
    }).filter(Boolean);
    const devId = devIds.join(', ');

    const updatedModules = modules.map((mod) => {
      if (mod.id === assigningModId) {
        return {
          ...mod,
          developer: selectedAssignDev,
          developerId: devId,
        };
      }
      return mod;
    });
    setModules(updatedModules);

    // Automatically sync assignedEmployees list with the newly assigned developers (if not already present)
    let updatedEmployees = [...assignedEmployees];
    selectedNames.forEach(name => {
      const foundEmp = allEmployees.find(emp => emp.name === name);
      if (foundEmp && !updatedEmployees.some(emp => emp.id === foundEmp.id)) {
        const newAssignment = {
          id: foundEmp.id,
          name: foundEmp.name,
          role: foundEmp.position || "Developer",
          TotalTiming: 0,
          module: [{ "Total Modules": 0, "Completed Modules": 0, "On Hold Modules": 0, "In Progress Modules": 0, "Not Started Modules": 0 }],
        };
        updatedEmployees.push(newAssignment);
      }
    });
    setAssignedEmployees(updatedEmployees);

    setIsAssignDevModalOpen(false);
    setAssigningModId(null);

    if (isEditMode) {
      await saveProjectFieldsSilently({
        modules: updatedModules,
        employees: updatedEmployees
      });
      toast.success("Developer assigned and saved to database");
    } else {
      toast.success("Developer assigned successfully");
    }
  };



  const handleFileChange = (e) => {
    const file = e.target.files[0];
    if (file) {
      if (file.size > 10 * 1024 * 1024) {
        toast.error("Document size exceeds 10MB limit. Please upload a file smaller than 10MB.");
        e.target.value = '';
        setSelectedDocFile(null);
        return;
      }
      setSelectedDocFile(file);
      setDocName(file.name);
    }
  };

  // Tab 4: Documents Handlers
  const handleAddDocument = (e) => {
    e.preventDefault();
    if (!selectedDocFile) {
      toast.error("Please select a file first");
      return;
    }

    const displayName = docName.trim() || selectedDocFile.name;
    const reader = new FileReader();
    reader.onloadend = () => {
      const base64String = reader.result;
      const sizeMB = (selectedDocFile.size / (1024 * 1024)).toFixed(1);

      const newDoc = {
        id: Date.now(),
        name: displayName,
        size: `${sizeMB} MB`,
        date: new Date().toISOString().split("T")[0],
        uploadedBy: "Manager",
        fileData: base64String,
        url: ""
      };

      setDocuments([...documents, newDoc]);
      setDocName("");
      setSelectedDocFile(null);
      if (fileInputDocRef.current) {
        fileInputDocRef.current.value = "";
      }
      toast.success("Document attached. Click save project to persist upload.");
    };
    reader.readAsDataURL(selectedDocFile);
  };

  const handleDeleteDocument = (docId) => {
    const doc = documents.find((d) => d.id === docId);
    confirm({
      title: "Delete Document",
      message: `Are you sure you want to delete the document "${doc?.name || 'this document'}"?`,
      confirmText: "Delete",
      type: "danger",
      onConfirm: () => {
        setDocuments(documents.filter((d) => d.id !== docId));
        toast.success("Document deleted");
      }
    });
  };


  const handleAddUrl = async (e) => {
    e.preventDefault();
    if (!urlName.trim() || !urlLink.trim()) {
      toast.error("Please enter both link name and URL");
      return;
    }
    const now = new Date();
    const yyyy = now.getFullYear();
    const mm = String(now.getMonth() + 1).padStart(2, '0');
    const dd = String(now.getDate()).padStart(2, '0');
    const hh = String(now.getHours()).padStart(2, '0');
    const min = String(now.getMinutes()).padStart(2, '0');
    const formattedDate = `${yyyy}-${mm}-${dd} ${hh}:${min}`;

    let updatedUrls = [];
    const isEditing = Boolean(editingLink);

    if (editingLink) {
      updatedUrls = urls.map((link) => {
        if (link.id === editingLink.id) {
          return {
            ...link,
            name: urlName.trim(),
            url: urlLink.trim(),
          };
        }
        return link;
      });
      setUrls(updatedUrls);
      setEditingLink(null);
      setUrlName("");
      setUrlLink("");
    } else {
      const newUrl = {
        id: Date.now(),
        name: urlName.trim(),
        url: urlLink.trim(),
        date: formattedDate,
        uploadedBy: "Manager"
      };
      updatedUrls = [...urls, newUrl];
      setUrls(updatedUrls);
      setUrlName("");
      setUrlLink("");
    }

    if (isEditMode || (name.trim() && startDate && endDate)) {
      await saveProjectFieldsSilently({ urls: updatedUrls });
      toast.success(isEditing ? "Link updated and saved to DB" : "Link added and saved to database successfully!");
    } else {
      toast.success(isEditing ? "Link updated" : "Link added to project");
    }
  };

  const handleStartEditUrl = (link) => {
    setEditingLink(link);
    setUrlName(link.name);
    setUrlLink(link.url);
  };

  const handleDeleteUrl = (urlId) => {
    const link = urls.find((u) => u.id === urlId);
    confirm({
      title: "Delete Link",
      message: `Are you sure you want to delete the link "${link?.name || 'this link'}"?`,
      confirmText: "Delete",
      type: "danger",
      onConfirm: async () => {
        const updatedUrls = urls.filter((u) => u.id !== urlId);
        setUrls(updatedUrls);
        if (isEditMode || (name.trim() && startDate && endDate)) {
          await saveProjectFieldsSilently({ urls: updatedUrls });
          toast.success("Link deleted and database updated");
        } else {
          toast.success("Link deleted");
        }
      }
    });
  };


  // Save the entire tabbed project state
  const saveProjectDetails = async (projectData) => {
    try {
      let savedProject = null;
      if (isEditMode) {
        const res = await updateProject(projectId, mapProjectToBackend(projectData));
        if (res.success && res.project) {
          savedProject = mapProjectToFrontend(res.project);
          toast.success("Project details updated successfully");
        }
      } else {
        const res = await createProject(mapProjectToBackend(projectData));
        if (res.success && res.project) {
          savedProject = mapProjectToFrontend(res.project);
          toast.success("Project created successfully");
          try {
            localStorage.removeItem("add_project_draft"); // Clear draft on successful creation
            localStorage.removeItem("project_module_sync_event");
          } catch (e) { }
        }
      }

      if (savedProject) {
        const nextId = savedProject.id;

        // Sync local state with saved project data
        setProjectCategory(savedProject.projectCategory || "New Project");
        setName(savedProject.name || "");
        setType(savedProject.type || "");
        setBudget(savedProject.budget ? savedProject.budget.toString() : "");
        setClient(savedProject.client || "");
        setClientIdState(savedProject.clientId || null);
        setStartDate(savedProject.startDate || "");
        setEndDate(savedProject.endDate || "");
        setOriginalEndDate(savedProject.endDate || "");
        const savedRaw = savedProject.totalHours || savedProject.actualHours || "";
        const savedH = parseFloat(String(savedRaw).replace(/[^0-9.]/g, ''));
        if (!isNaN(savedH) && savedH > 0) {
          const totMins = parseTimeToMinutes(savedRaw, 'Hours');
          setEstimatedHours(String(savedH));
          setEstimatedMinutes(String(totMins));
          const calcDays = Math.round((totMins / (8 * 60)) * 100) / 100;
          setEstimatedDays(String(calcDays));
          setOriginalEstimatedHours(String(savedH));
          setActualHours(formatMinutesToDisplay(totMins));

          if (/mins?|minutes?/i.test(String(savedRaw)) || totMins < 60) {
            setEstimateUnit("H");
            setEstimateHourUnit("m");
          } else if (savedH % 8 !== 0 || String(savedRaw).includes('.') || savedH < 8) {
            setEstimateUnit("H");
            setEstimateHourUnit("h");
          } else {
            setEstimateUnit("D");
          }
        }
        setDeadlineExtensions(savedProject.deadlineExtensions || []);
        setStatus(savedProject.status || PROJECT_STATUSES[0]);
        setImage(savedProject.image || "");
        setDescription(savedProject.description || "");
        setTechnologies(savedProject.technologies || []);
        setModules(savedProject.modules || []);
        setAssignedEmployees(savedProject.employees || []);
        setDocuments(savedProject.documents || []);
        setUrls(savedProject.urls || []);

        if (activeTab === "details") {
          setActiveTab("modules");
          if (!isEditMode) {
            navigate(`/admin/projects/${nextId}/edit?tab=modules${searchParams.get("from") === "completed" ? "&from=completed" : ""}`, { replace: true });
          }
        } else if (activeTab === "modules") {
          setActiveTab("urls");
        } else {
          if (searchParams.get("from") === "completed" || isDirectCompleted || status === "Completed") {
            navigate("/admin/completed-projects");
          } else {
            navigate("/admin/projects"); // Last tab
          }
        }
      }
    } catch (err) {
      console.error("Error saving project:", err);
      toast.error(err.response?.data?.message || "Failed to save project");
    }
  };

  // Save the entire tabbed project state
  const handleSaveProject = async () => {
    return guardSubmit(async () => {
      console.log("handleSaveProject clicked. isEditMode:", isEditMode);
      console.log("endDate:", endDate, "originalEndDate:", originalEndDate);
      if (!name.trim()) {
        toast.error("Project Name is required");
        setActiveTab("details");
        return;
      }

      const isNotApp = isBudgetNotApplicable || budget === "Not Applicable" || (typeof budget === "string" && budget.toLowerCase() === "not applicable");
      const parsedBudget = isNotApp ? "Not Applicable" : (parseFloat(budgetWithoutGst) || parseFloat(budget) || 0);


      if (!estimatedHours || parseFloat(estimatedHours) <= 0) {
        toast.error("Project Estimate (Number of Days or Hours) is required");
        setActiveTab("details");
        return;
      }

      if (estimateUnit === "H") {
        const valRes = validateTimeInput(
          estimateHourUnit === "m" ? estimatedMinutes : estimatedHours,
          estimateHourUnit === "m" ? "Minutes" : "Hours"
        );
        if (!valRes.isValid) {
          toast.error(valRes.error);
          setEstimateError(valRes.error);
          setActiveTab("details");
          return;
        }
      }

      const finalHoursStr = actualHours || `${estimatedHours} hrs`;
      const matchedClientObj = clientsRawList.find(c =>
        (c.clientName || "").trim().toLowerCase() === (client || "").trim().toLowerCase()
      );
      const effectiveClientId = clientIdState || matchedClientObj?._id || matchedClientObj?.id || null;

      const projectData = {
        id: projectId,
        name: name.trim(),
        type,
        projectCategory: projectCategory || "New Project",
        budget: parsedBudget,
        budgetWithoutGst: isNotApp ? "Not Applicable" : (parseFloat(budgetWithoutGst) || 0),
        budgetWithGst: isNotApp ? "Not Applicable" : (parseFloat(budgetWithGst) || 0),
        clientId: effectiveClientId,
        client,
        startDate: startDate || "",
        endDate: endDate || "",
        status,
        baseEstimatedHours: isEditMode ? undefined : finalHoursStr,
        actualHours: actualHours || finalHoursStr,
        totalHours: finalHoursStr,
        isDirectCompleted: isDirectCompleted || searchParams.get("from") === "completed",
        image: image.trim() || "",
        description: description.trim(),
        technologies,
        modules,
        alertNotificationsEnabled,
        employees: assignedEmployees,
        documents,
        urls,
        deadlineExtensions: [...deadlineExtensions],
      };

      const curHNum = parseFloat(estimatedHours) || 0;
      const origHNum = parseFloat(originalEstimatedHours) || 0;
      const isHoursIncreased = isEditMode && origHNum > 0 && curHNum > origHNum;
      const isDateExtended = isEditMode && endDate && originalEndDate && endDate !== originalEndDate && new Date(endDate) > new Date(originalEndDate);
      const shouldShowModal = isHoursIncreased || isDateExtended;
      console.log("shouldShowModal check:", shouldShowModal, "isHoursIncreased:", isHoursIncreased, "isDateExtended:", isDateExtended);

      if (shouldShowModal) {
        console.log("Opening Extension Reason Modal...");
        const defaultAddH = isHoursIncreased ? Math.round((curHNum - origHNum) * 100) / 100 : 8;
        setModalAddHours(String(defaultAddH));
        setPendingProjectData(projectData);
        setExtensionReason("");
        setCustomReason("");
        setIsExtensionModalOpen(true);
      } else {
        console.log("Saving project directly without modal...");
        await saveProjectDetails(projectData);
      }
    }, 'saveProject');
  };

  const tabClass = (tabId) => {
    const isActive = activeTab === tabId;
    return `px-5 py-2.5 rounded-lg font-bold text-sm transition-all cursor-pointer whitespace-nowrap flex items-center gap-2 border ${isActive
      ? "bg-primary text-white border-primary shadow-md shadow-primary/20"
      : "bg-white text-on-surface border-outline-variant/30 hover:border-primary/40 hover:text-primary hover:bg-surface-container-lowest shadow-xs"
      }`;
  };

  return (
    <div className="space-y-6">
      {/* Header section */}
      <div className="flex justify-between items-center">
        <div>
          <div className="flex items-center gap-1.5 text-xs font-semibold text-on-surface-variant/70 mb-1">
            <span
              className="cursor-pointer hover:text-primary transition-colors"
              onClick={() => navigate(searchParams.get("from") === "completed" ? "/admin/completed-projects" : "/admin/projects")}
            >
              {searchParams.get("from") === "completed" ? "Completed Projects" : "Projects"}
            </span>
            <Icon name="chevron_right" size={12} className="pointer-events-none" />
            <span className="text-on-surface-variant font-bold">{isEditMode ? "Edit Project" : "Add Project"}</span>
          </div>
          <h2 className="text-headline-lg font-headline-lg text-on-surface">
            {isEditMode ? "Edit Project" : "Add Project"}
          </h2>
          <p className="text-body-md text-on-surface-variant mt-1">
            {isEditMode ? "Modify project tabs, modules, team assignments, and documents." : "Fill in the tabs to create a new project workflow."}
          </p>
        </div>
        <div className="flex gap-2">
          {!isEditMode && (
            <button
              onClick={handleClearDraft}
              className="px-5 py-2 bg-error text-white hover:bg-error/90 rounded-lg font-bold text-label-md transition-colors cursor-pointer flex items-center gap-1.5 shadow-md shadow-error/10"
            >
              <Icon name="clear_all" size={18} />
              Clear Form
            </button>
          )}
          <button
            onClick={() => navigate("/admin/projects")}
            className="px-5 py-2 border border-outline-variant/30 text-on-surface hover:text-primary hover:border-primary/50 hover:bg-primary/5 rounded-lg font-bold text-label-md transition-colors cursor-pointer flex items-center gap-1.5"
          >
            <Icon name="arrow_back" size={18} />
            Back to List
          </button>
        </div>
      </div>

      {/* Tabs selector */}
      <div className="bg-white rounded-lg shadow-sm border border-outline-variant/30 relative">
        <div className="p-3 flex items-center justify-between gap-3 border-b border-outline-variant/20 overflow-x-auto scrollbar-thin bg-surface-container-low/30">
          <div className="flex items-center gap-3">
            <button onClick={() => setActiveTab("details")} className={tabClass("details")}>
              <Icon name="info" size={18} />
              Project Details
            </button>
            {/* Removed Assign Employees tab link */}

            <button onClick={() => setActiveTab("modules")} className={tabClass("modules")}>
              <Icon name="view_module" size={18} />
              Modules
            </button>

            <button onClick={() => setActiveTab("urls")} className={tabClass("urls")}>
              <Icon name="link" size={18} />
              Project Links
            </button>
          </div>
        </div>

        {/* Tab Contents */}
        <div className="p-3">
          {/* TAB 1: DETAILS */}
          {activeTab === "details" && (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              {/* Form fields */}
              <div className="lg:col-span-2 space-y-4">
                {/* Project Category / Nature Selection */}
                <div className="bg-surface-container-low/70 border border-outline-variant/30 rounded-xl p-3.5 space-y-2">
                  <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1">
                    <label className="font-semibold text-sm text-[#4b5563]">
                      Project Classification <span className="text-error">*</span>
                    </label>
                    <span className="text-xs text-on-surface-variant font-medium">
                      {projectCategory === "New Project"
                        ? "Live launch checklist will be enabled"
                        : "Existing project (Live launch button hidden)"}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-6 pt-0.5">
                    <label className="flex items-center gap-2 cursor-pointer text-sm font-semibold text-on-surface select-none">
                      <input
                        type="radio"
                        name="projectCategory"
                        value="New Project"
                        checked={projectCategory === "New Project"}
                        onChange={(e) => setProjectCategory(e.target.value)}
                        className="w-4 h-4 text-primary focus:ring-primary accent-primary cursor-pointer"
                      />
                      <span>New Project</span>
                    </label>
                    <label className="flex items-center gap-2 cursor-pointer text-sm font-semibold text-on-surface select-none">
                      <input
                        type="radio"
                        name="projectCategory"
                        value="Existing Project"
                        checked={projectCategory === "Existing Project"}
                        onChange={(e) => setProjectCategory(e.target.value)}
                        className="w-4 h-4 text-primary focus:ring-primary accent-primary cursor-pointer"
                      />
                      <span>Existing Project</span>
                    </label>
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {/* Project Name */}
                  <div className="space-y-1">
                    <label className="font-semibold text-sm text-[#4b5563]" htmlFor="pName">
                      Project Name <span className="text-error">*</span>
                    </label>
                    <input
                      id="pName"
                      type="text"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      className="w-full px-3 py-2 bg-surface-container-low border border-outline-variant/30 rounded-lg text-on-surface font-medium focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent transition-all text-sm"
                      placeholder="e.g. Client Mobile Dashboard"
                      required
                    />
                  </div>

                  {/* Project Type */}
                  <div className="space-y-1">
                    <label className="font-semibold text-sm text-[#4b5563]" htmlFor="pType">
                      Project Type
                    </label>
                    <SearchableSelect
                      id="pType"
                      value={type}
                      onChange={setType}
                      options={projectTypes}
                      placeholder="Search or select type"
                      allowCustom={true}
                      onCustomAdd={(newVal) => {
                        if (!projectTypes.includes(newVal)) {
                          setProjectTypes((prev) => [...prev, newVal]);
                        }
                        setType(newVal);
                      }}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {/* Budget Input & GST Dropdown */}
                  <div className="space-y-1 sm:col-span-2">
                    <div className="flex items-center justify-between">
                      <label className="font-semibold text-sm text-[#4b5563]" htmlFor="pBudget">
                        Budget (INR)
                      </label>
                      <label htmlFor="budgetNotApplicable" className="flex items-center gap-1.5 text-xs font-semibold text-gray-600 cursor-pointer select-none">
                        <input
                          id="budgetNotApplicable"
                          type="checkbox"
                          checked={isBudgetNotApplicable}
                          onChange={(e) => handleNotApplicableToggle(e.target.checked)}
                          className="rounded text-primary focus:ring-primary h-4 w-4 cursor-pointer"
                        />
                        Not Applicable
                      </label>
                    </div>
                    <div className="flex gap-2">
                      <input
                        id="pBudget"
                        type={isBudgetNotApplicable ? "text" : "number"}
                        value={isBudgetNotApplicable ? "Not Applicable" : budget}
                        onChange={(e) => handleBudgetChange(e.target.value, budgetGstType)}
                        className={`flex-1 px-3 py-2 bg-surface-container-low border border-outline-variant/30 rounded-lg text-on-surface font-medium focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent transition-all text-sm ${isBudgetNotApplicable ? "bg-gray-100 text-gray-400 cursor-not-allowed" : ""
                          }`}
                        placeholder={isBudgetNotApplicable ? "Not Applicable" : "e.g. 500000"}
                        min="0"
                        disabled={isBudgetNotApplicable}
                        required={!isBudgetNotApplicable}
                      />
                      <select
                        value={budgetGstType}
                        onChange={(e) => handleGstTypeChange(e.target.value)}
                        disabled={isBudgetNotApplicable}
                        className={`w-48 px-3 py-2 bg-surface-container-low border border-outline-variant/30 rounded-lg text-on-surface font-semibold focus:outline-none focus:ring-2 focus:ring-primary text-sm cursor-pointer ${isBudgetNotApplicable ? "bg-gray-100 text-gray-400 cursor-not-allowed opacity-60" : ""
                          }`}
                      >
                        <option value="" disabled>Choose GST Type...</option>
                        <option value="Without GST">Without GST</option>
                        <option value="With GST">With GST</option>
                      </select>
                    </div>
                    {isBudgetNotApplicable ? (
                      <p className="text-xs font-semibold text-gray-500 mt-1">
                        Budget is marked as Not Applicable
                      </p>
                    ) : budget && (
                      <p className="text-xs font-semibold text-gray-500 mt-1">
                        {budgetGstType === "Without GST"
                          ? `Calculated With GST (18%): ${budgetWithGst} INR`
                          : `Calculated Without GST: ${budgetWithoutGst} INR`
                        }
                      </p>
                    )}
                  </div>

                  {/* Client */}
                  <div className="space-y-1">
                    <div className="flex items-center justify-between">
                      <label className="font-semibold text-sm text-[#4b5563]" htmlFor="pClient">
                        Company Name
                      </label>
                      <button
                        type="button"
                        onClick={() => handleOpenAddClient("")}
                        className="text-xs text-primary font-bold hover:underline flex items-center gap-1 cursor-pointer"
                      >
                        <Icon name="add_circle" size={14} />
                        Add Company Details
                      </button>
                    </div>
                    <SearchableSelect
                      id="pClient"
                      value={client}
                      onChange={(selectedClientName) => {
                        setClient(selectedClientName);
                        const found = clientsRawList.find(c =>
                          (c.clientName || "").trim().toLowerCase() === (selectedClientName || "").trim().toLowerCase()
                        );
                        setClientIdState(found?._id || found?.id || null);
                      }}
                      options={clientsList}
                      placeholder="Search or select client"
                      allowCustom={true}
                      onCustomAdd={(typedName) => handleOpenAddClient(typedName)}
                      customAddLabel="Client"
                    />
                  </div>

                  {/* Project Estimate (Days / Hours) */}
                  <div className="space-y-1">
                    <div className="flex items-center justify-between">
                      <label className="font-semibold text-sm text-[#4b5563]" htmlFor="pProjectEstimate">
                        Project Estimate <span className="text-error">*</span>
                      </label>
                      <div className="flex items-center gap-2">
                        {/* Sub-toggle [ h | m ] - ONLY visible when 'H' is selected */}
                        {estimateUnit === "H" && (
                          <div className={`inline-flex items-center bg-slate-100 p-0.5 rounded-lg border border-slate-200 shadow-2xs animate-fadeIn ${
                            isEditMode ? "opacity-60 cursor-not-allowed" : ""
                          }`}>
                            <button
                              type="button"
                              onClick={() => !isEditMode && handleHourUnitToggle("h")}
                              disabled={isEditMode}
                              className={`px-2 py-0.5 text-xs font-bold rounded-md transition-all select-none ${
                                isEditMode ? "cursor-not-allowed" : "cursor-pointer"
                              } ${
                                estimateHourUnit === "h"
                                  ? "bg-primary text-white shadow-xs"
                                  : "text-slate-600 hover:text-slate-900 hover:bg-slate-200/50"
                              }`}
                              title={isEditMode ? "Unit locked in edit mode" : "Hours mode (e.g. 1, 2, 4, 5.30)"}
                            >
                              h
                            </button>
                            <button
                              type="button"
                              onClick={() => !isEditMode && handleHourUnitToggle("m")}
                              disabled={isEditMode}
                              className={`px-2 py-0.5 text-xs font-bold rounded-md transition-all select-none ${
                                isEditMode ? "cursor-not-allowed" : "cursor-pointer"
                              } ${
                                estimateHourUnit === "m"
                                  ? "bg-primary text-white shadow-xs"
                                  : "text-slate-600 hover:text-slate-900 hover:bg-slate-200/50"
                              }`}
                              title={isEditMode ? "Unit locked in edit mode" : "Minutes mode (e.g. 15, 30, 45, 90)"}
                            >
                              m
                            </button>
                          </div>
                        )}

                        {/* D / H Main Toggle Switch */}
                        <div className={`inline-flex items-center bg-slate-100 p-0.5 rounded-lg border border-slate-200 shadow-2xs ${
                          isEditMode ? "opacity-60 cursor-not-allowed" : ""
                        }`}>
                          <button
                            type="button"
                            disabled={isEditMode}
                            onClick={() => {
                              if (isEditMode) return;
                              setEstimateUnit("D");
                              setEstimateError(null);
                            }}
                            className={`px-2.5 py-0.5 text-xs font-bold rounded-md transition-all select-none ${
                              isEditMode ? "cursor-not-allowed" : "cursor-pointer"
                            } ${
                              estimateUnit === "D"
                                ? "bg-primary text-white shadow-xs"
                                : "text-slate-600 hover:text-slate-900 hover:bg-slate-200/50"
                            }`}
                            title={isEditMode ? "Unit locked in edit mode" : "Estimate in Working Days (1 Day = 8 Hours)"}
                          >
                            D
                          </button>
                          <button
                            type="button"
                            disabled={isEditMode}
                            onClick={() => {
                              if (isEditMode) return;
                              setEstimateUnit("H");
                              if (estimateHourUnit === "h" && estimatedHours) {
                                const res = validateTimeInput(estimatedHours, 'Hours');
                                if (!res.isValid) setEstimateError(res.error);
                              } else if (estimateHourUnit === "m" && estimatedMinutes) {
                                const res = validateTimeInput(estimatedMinutes, 'Minutes');
                                if (!res.isValid) setEstimateError(res.error);
                              }
                            }}
                            className={`px-2.5 py-0.5 text-xs font-bold rounded-md transition-all select-none ${
                              isEditMode ? "cursor-not-allowed" : "cursor-pointer"
                            } ${
                              estimateUnit === "H"
                                ? "bg-primary text-white shadow-xs"
                                : "text-slate-600 hover:text-slate-900 hover:bg-slate-200/50"
                            }`}
                            title={isEditMode ? "Unit locked in edit mode" : "Estimate in Total Working Hours"}
                          >
                            H
                          </button>
                        </div>

                        {isEditMode && (
                          <button
                            type="button"
                            onClick={() => handleOpenExtensionModal()}
                            className="px-2.5 py-0.5 bg-primary/10 hover:bg-primary text-primary hover:text-white rounded-md font-bold text-xs border border-primary/30 transition-all cursor-pointer shadow-xs flex items-center gap-1 active:scale-95"
                            title="Increase project estimate time and record extension reason"
                          >
                            <Icon name="more_time" size={14} />
                            Increase Time
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="relative">
                      <input
                        type="text"
                        id="pProjectEstimate"
                        disabled={isEditMode}
                        readOnly={isEditMode}
                        value={
                          estimateUnit === "D"
                            ? estimatedDays
                            : estimateHourUnit === "m"
                            ? estimatedMinutes
                            : estimatedHours
                        }
                        onChange={(e) => {
                          if (isEditMode) return;
                          if (estimateUnit === "D") {
                            handleDaysChange(e.target.value);
                          } else if (estimateHourUnit === "m") {
                            handleMinutesChange(e.target.value);
                          } else {
                            handleHoursChange(e.target.value);
                          }
                        }}
                        placeholder={
                          estimateUnit === "D"
                            ? "e.g. 5"
                            : estimateHourUnit === "m"
                            ? "e.g. 30"
                            : "e.g. 40"
                        }
                        title={isEditMode ? "Project estimate cannot be edited directly in edit mode. Use 'Increase Time' to extend time." : undefined}
                        className={`w-full px-3.5 py-2.5 ${
                          isEditMode
                            ? "bg-slate-100 text-slate-500 cursor-not-allowed border-outline-variant/30 select-none"
                            : "bg-white text-on-surface"
                        } border ${
                          estimateError && estimateUnit === "H"
                            ? "border-red-400 focus:border-red-500"
                            : "border-outline-variant/40 focus:border-primary"
                        } rounded-lg text-sm font-semibold focus:outline-none pr-16 transition-colors`}
                      />
                      <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-bold text-on-surface-variant/70 uppercase select-none">
                        {estimateUnit === "D" ? "Days" : estimateHourUnit === "m" ? "Mins" : "Hours"}
                      </span>
                    </div>

                    {/* Inline Validation Error Message */}
                    {estimateError && estimateUnit === "H" && (
                      <div className="flex items-start gap-1.5 text-xs text-red-600 font-medium mt-1 bg-red-50 p-2 rounded border border-red-200">
                        <Icon name="error_outline" size={14} className="mt-0.5 shrink-0 text-red-500" />
                        <span>{estimateError}</span>
                      </div>
                    )}

                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 text-[11px] text-on-surface-variant/70 font-medium mt-1">
                      <span>1 Day = 8 Working Hours. Timeline auto-activates on first time log.</span>
                      {(estimatedDays || estimatedHours || estimatedMinutes) && (
                        <span className="text-primary font-bold whitespace-nowrap self-end sm:self-auto">
                          {estimateUnit === "D"
                            ? `≈ ${formatDisplayTime(estimatedHours, 'Hours')}`
                            : estimateHourUnit === "m"
                            ? `≈ ${estimatedDays || 0} Days (${Math.round(((parseFloat(estimatedMinutes) || 0) / 60) * 100) / 100} hrs)`
                            : `≈ ${estimatedDays || 0} Days`}
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {/* Technologies / Tech Stack - Multi-Select Dropdown */}
                <div className="space-y-1">
                  <label className="font-semibold text-sm text-[#4b5563]" htmlFor="techInput">
                    Technologies / Tech Stack {technologies.length > 0 && <span className="text-primary font-bold">({technologies.length})</span>}
                  </label>
                  <SearchableSelect
                    id="techInput"
                    value={technologies.join(', ')}
                    onChange={(val) => {
                      const newTechs = val ? val.split(',').map(s => s.trim()).filter(Boolean) : [];
                      setTechnologies(newTechs);
                    }}
                    options={allAvailableTechs}
                    placeholder="Click to select technologies..."
                    allowCustom={true}
                    onCustomAdd={(newTech) => {
                      if (!technologies.includes(newTech)) {
                        setTechnologies([...technologies, newTech]);
                        toast.success(`Added ${newTech}`);
                      } else {
                        toast.error("Technology already added");
                      }
                    }}
                    isMulti={true}
                  />
                </div>

                {/* Description */}
                <div className="space-y-1">
                  <label className="font-semibold text-sm text-[#4b5563]" htmlFor="pDesc">
                    Project Description
                  </label>
                  <textarea
                    id="pDesc"
                    rows="4"
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    className="w-full px-3 py-2 bg-surface-container-low border border-outline-variant/30 rounded-lg text-on-surface font-medium focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent transition-all text-sm leading-relaxed"
                    placeholder="Enter detailed scopes, constraints, or features..."
                  />
                </div>
              </div>

              {/* Cover Image & Preview */}
              <div className="space-y-4 bg-surface-container-lowest p-5 rounded-xl border border-outline-variant/20">
                <h4 className="font-bold text-sm text-on-surface">Project Image</h4>

                {/* Image Preview Box (Clickable) */}
                <div
                  onClick={() => fileInputRef.current.click()}
                  className="aspect-[4/3] w-full rounded-lg bg-surface-container flex items-center justify-center overflow-hidden border border-outline-variant/20 relative shadow-sm cursor-pointer group hover:border-primary/50 transition-all"
                  title="Click to Upload/Change Cover Image"
                >
                  {image ? (
                    <>
                      <img
                        src={
                          image.startsWith("data:") || image.startsWith("http")
                            ? image
                            : `${import.meta.env.VITE_IMAGE_URL || "http://localhost:5000"}${image}`
                        }
                        alt="Project Preview"
                        className="w-full h-full object-cover"
                        onError={(e) => {
                          e.target.onerror = null;
                          e.target.src = "https://images.unsplash.com/photo-1460925895917-afdab827c52f?w=300&auto=format&fit=crop&q=60";
                        }}
                      />
                      <div className="absolute inset-0 bg-black/45 opacity-0 group-hover:opacity-100 transition-opacity duration-200 flex flex-col items-center justify-center text-white">
                        <Icon name="photo_camera" size={32} />
                        <span className="text-xs font-bold mt-1">Change Image</span>
                      </div>
                    </>
                  ) : (
                    <div className="text-center p-4 flex flex-col items-center justify-center text-on-surface-variant group-hover:text-primary transition-colors duration-200">
                      <Icon name="cloud_upload" size={48} className="animate-pulse" />
                      <p className="text-xs font-bold mt-1">Click to upload cover image</p>
                    </div>
                  )}
                </div>

                <input
                  type="file"
                  ref={fileInputRef}
                  onChange={handleImageChange}
                  accept="image/*"
                  className="hidden"
                />
              </div>
            </div>
          )}

          {/* TAB 2: MODULES */}
          {activeTab === "modules" && (() => {
            const hasModuleHours = modules.some(m => m.totalHours || m.timeType === "Hours based");
            const showModuleHoursColumn = true;

            const formatDisplayHours = (val) => {
              if (!val && val !== 0) return "—";
              const str = String(val).trim();
              const clean = str.replace(/\s*(hours?|hrs?)\s*$/i, "").trim();
              return clean ? `${clean} hrs` : "—";
            };

            const filteredModules = modules.filter((mod) => {
              if (!moduleSearchTerm.trim()) return true;
              const term = moduleSearchTerm.toLowerCase();
              return (
                (mod.name && mod.name.toLowerCase().includes(term)) ||
                (mod.developer && mod.developer.toLowerCase().includes(term)) ||
                (mod.status && mod.status.toLowerCase().includes(term))
              );
            });

            return (
              <div className="space-y-6 animate-fade-in">
                {/* Toolbar: Search bar on left, Hours + Alert Toggle in center, Add Module on right */}
                <div className="flex flex-col md:flex-row justify-between items-stretch md:items-center gap-4 flex-wrap">
                  {/* Search bar on left */}
                  <div className="relative w-full sm:w-[280px] lg:w-[320px] flex-shrink-0">
                    <Icon name="search" size={20} className="absolute left-3 top-1/2 -translate-y-1/2 text-on-surface-variant pointer-events-none" />
                    <input
                      type="text"
                      placeholder="Search by Module Name..."
                      value={moduleSearchTerm}
                      onChange={(e) => setModuleSearchTerm(e.target.value)}
                      className="w-full h-11 bg-surface-container-low border border-outline-variant/30 rounded-lg pl-11 pr-10 text-sm text-on-surface placeholder:text-on-surface-variant/70 focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent transition-all"
                    />
                    {moduleSearchTerm && (
                      <button
                        type="button"
                        onClick={() => setModuleSearchTerm("")}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-on-surface-variant hover:text-on-surface cursor-pointer"
                      >
                        <Icon name="close" size={18} />
                      </button>
                    )}
                  </div>

                  {/* Center: Hours Badge + Alert Toggle */}
                  <div className="flex flex-wrap items-center gap-3">
                    {(() => {
                      const { projTotalHours, remainingHours } = calculateRemainingModuleHours(
                        startDate,
                        endDate,
                        modules,
                        null,
                        estimatedHours
                      );
                      return (
                        <div className="h-10 px-3.5 bg-surface-container-low border border-outline-variant/30 rounded-lg text-xs font-semibold text-slate-700 flex items-center gap-1.5 whitespace-nowrap shadow-xs">
                          <Icon name="schedule" size={16} className="text-primary" />
                          <span>
                            Total Hrs: <strong className="text-slate-900 font-bold">{projTotalHours} hrs</strong>
                          </span>
                          <span className="text-slate-300 font-bold mx-0.5">/</span>
                          <span className="text-emerald-600 font-bold">
                            Remaining Hrs: {remainingHours} hrs
                          </span>
                        </div>
                      );
                    })()}

                    {/* Alert Notifications Toggle for Developers */}
                    <button
                      type="button"
                      onClick={handleToggleAlert}
                      className="inline-flex items-center gap-2 h-10 px-3.5 bg-surface-container-low hover:bg-surface-container rounded-lg border border-outline-variant/30 cursor-pointer group focus:outline-none transition-all shadow-xs"
                      title={
                        alertNotificationsEnabled
                          ? "Push Alerts Active (Click to mute notifications while adding modules/submodules)"
                          : "Push Alerts Muted (Click to enable & send summary notification to team)"
                      }
                    >
                      <div
                        className={`w-8 h-4 flex items-center rounded-full p-0.5 transition-colors duration-300 ${alertNotificationsEnabled
                          ? "bg-emerald-500 justify-end"
                          : "bg-slate-300 justify-start"
                          }`}
                      >
                        <div className="w-3 h-3 rounded-full bg-white shadow-md transform transition-transform duration-300" />
                      </div>
                      <span
                        className={`text-xs font-bold ${alertNotificationsEnabled ? "text-emerald-700" : "text-slate-500"
                          }`}
                      >
                        {alertNotificationsEnabled ? "Alert ON" : "Alert OFF"}
                      </span>
                    </button>
                  </div>

                  {/* Right: Add Module Button */}
                  <div>
                    <button
                      type="button"
                      onClick={openAddModuleModal}
                      className="h-10 px-5 bg-primary text-white rounded-lg font-bold text-sm hover:brightness-110 active:scale-[0.98] transition-all cursor-pointer shadow-md shadow-primary/20 flex items-center gap-1.5 whitespace-nowrap"
                    >
                      <Icon name="add" size={18} />
                      Add Module
                    </button>
                  </div>
                </div>

                {/* Modules list table */}
                <div className="border border-outline-variant/30 rounded-lg overflow-hidden">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse min-w-[900px]">
                      <thead>
                        <tr className="bg-surface-container/40 border-b border-outline-variant/20">
                          <th className="py-2.5 px-4 text-xs font-bold text-on-surface-variant uppercase tracking-wider w-[60px]">
                            S.No.
                          </th>
                          <th className="py-2.5 px-4 text-xs font-bold text-on-surface-variant uppercase tracking-wider">
                            Module Name
                          </th>
                          <th className="py-2.5 px-4 text-xs font-bold text-on-surface-variant uppercase tracking-wider w-[140px]">
                            Creation Date
                          </th>
                          <th className="py-2.5 px-3 text-xs font-bold text-on-surface-variant uppercase tracking-wider text-center w-[120px] whitespace-nowrap">
                            <div className="leading-tight">Manage</div>
                            <div className="leading-tight">Submodule</div>
                          </th>
                          <th className="py-2.5 px-4 text-xs font-bold text-on-surface-variant uppercase tracking-wider">
                            Assigned Developer
                          </th>
                          <th className="py-2.5 px-4 text-xs font-bold text-on-surface-variant uppercase tracking-wider">
                            Est. Time
                          </th>
                          <th className="py-2.5 px-4 text-xs font-bold text-on-surface-variant uppercase tracking-wider w-[130px] text-center">
                            Action
                          </th>
                          <th className="py-2.5 px-4 text-xs font-bold text-on-surface-variant uppercase tracking-wider text-center">
                            Status
                          </th>
                        </tr>
                      </thead>

                      <tbody className="divide-y divide-outline-variant/20">
                        {filteredModules.length > 0 ? (
                          filteredModules.map((mod, index) => {
                            return (
                              <tr key={mod.id} className="hover:bg-surface-container-lowest/50 transition-colors">
                                <td className="py-2.5 px-4 text-sm font-semibold text-on-surface-variant w-[60px]">
                                  {index + 1}
                                </td>
                                <td className="py-2.5 px-4">
                                  <span className="font-semibold text-on-surface text-sm">{mod.name}</span>
                                </td>
                                <td className="py-2.5 px-4 text-xs font-medium text-on-surface-variant w-[140px]">
                                  {mod.createdAt ? formatDateOnly(mod.createdAt) : <span className="text-on-surface-variant/40 italic">Not set</span>}
                                </td>
                                <td className="py-2.5 px-3 text-center w-[120px]">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      if (!isEditMode) {
                                        toast.error("Please save the project first before preparing tasks.");
                                        return;
                                      }
                                      navigate(`/admin/projects/${projectId}/modules/${mod.id}`);
                                    }}
                                    className="px-3 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg font-bold text-xs hover:brightness-110 active:scale-[0.98] transition-all cursor-pointer shadow-sm shadow-emerald-600/10 flex flex-col items-center justify-center leading-tight mx-auto whitespace-nowrap"
                                    title="Manage Sub-Modules"
                                  >
                                    <span>Manage</span>
                                    <span>Submodule</span>
                                  </button>
                                </td>
                                <td className="py-2.5 px-4 text-sm text-on-surface-variant font-medium">
                                  {mod.developer || <span className="text-on-surface-variant/40 italic">Unassigned</span>}
                                </td>
                                {showModuleHoursColumn && (
                                  <td className="py-2.5 px-4 text-xs font-bold text-primary">
                                    {mod.totalHours ? (
                                      <span>{formatDisplayHours(mod.totalHours)}</span>
                                    ) : mod.startDate && mod.endDate ? (
                                      <span>{calculateTotalHoursFromDates(mod.startDate, mod.endDate)} hrs</span>
                                    ) : (
                                      <span className="text-on-surface-variant/40 font-normal italic">—</span>
                                    )}
                                  </td>
                                )}
                                <td className="py-2.5 px-4 text-center w-[130px]">
                                  <div className="flex justify-center items-center gap-1.5">
                                    <button
                                      type="button"
                                      onClick={() => openEditModuleModal(mod)}
                                      className="p-1.5 text-on-secondary-container hover:text-primary hover:bg-surface-container rounded-lg transition-colors cursor-pointer inline-flex items-center justify-center"
                                      title="Edit Module"
                                    >
                                      <Icon name="edit" size={18} />
                                    </button>

                                    <button
                                      type="button"
                                      onClick={() => handleDeleteModule(mod.id)}
                                      className="p-1.5 text-on-secondary-container hover:text-error hover:bg-surface-container rounded-lg transition-colors cursor-pointer inline-flex items-center justify-center"
                                      title="Remove Module"
                                    >
                                      <Icon name="delete" size={18} />
                                    </button>
                                  </div>
                                </td>
                                <td className="py-2.5 px-4 text-center">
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
                              </tr>
                            );
                          })
                        ) : (
                          <tr>
                            <td colSpan={6 + (showModuleHoursColumn ? 1 : 0)} className="py-8 text-center text-sm text-on-surface-variant">
                              {moduleSearchTerm ? "No modules match your search." : "No modules added yet. Click \"Add Module\" to create one."}
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            );
          })()}



          {/* TAB 4: PROJECT URLS / LINKS */}
          {activeTab === "urls" && (
            <div className="space-y-6">
              {/* URL add form */}
              <form onSubmit={handleAddUrl} className="flex flex-col md:flex-row gap-4 items-end">
                <div className="flex-1 space-y-1 w-full">
                  <label className="font-semibold text-xs text-[#4b5563]" htmlFor="uName">
                    Link Name / Title <span className="text-error">*</span>
                  </label>
                  <input
                    id="uName"
                    type="text"
                    value={urlName}
                    onChange={(e) => setUrlName(e.target.value)}
                    className="w-full px-3 py-2 bg-surface-container-low border border-outline-variant/30 rounded-lg text-on-surface font-medium focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent transition-all text-sm"
                    placeholder="e.g. Figma Design"
                  />
                </div>
                <div className="flex-1 space-y-1 w-full">
                  <label className="font-semibold text-xs text-[#4b5563]" htmlFor="uLink">
                    URL Link <span className="text-error">*</span>
                  </label>
                  <input
                    id="uLink"
                    type="url"
                    value={urlLink}
                    onChange={(e) => setUrlLink(e.target.value)}
                    className="w-full px-3 py-2 bg-surface-container-low border border-outline-variant/30 rounded-lg text-on-surface font-medium focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent transition-all text-sm"
                    placeholder="e.g. https://figma.com/..."
                  />
                </div>

                <div className="flex gap-2 w-full md:w-auto">
                  {editingLink && (
                    <button
                      type="button"
                      onClick={() => {
                        setEditingLink(null);
                        setUrlName("");
                        setUrlLink("");
                      }}
                      className="w-full md:w-auto px-5 py-2 border border-outline-variant/30 rounded-lg font-bold text-label-md hover:bg-surface-container-low transition-colors cursor-pointer h-10 whitespace-nowrap"
                    >
                      Cancel
                    </button>
                  )}
                  <button
                    type="submit"
                    className="w-full md:w-auto px-6 py-2 bg-primary text-white rounded-lg font-bold text-label-md hover:brightness-110 active:scale-[0.98] transition-all cursor-pointer shadow-md shadow-primary/10 flex items-center justify-center gap-1.5 h-10 whitespace-nowrap"
                  >
                    <Icon name={editingLink ? "save" : "add"} size={18} />
                    {editingLink ? "Update Link" : "Add Link"}
                  </button>
                </div>
              </form>

              {/* URLs List */}
              <div className="border border-outline-variant/30 rounded-lg overflow-hidden">
                <table className="w-full text-left border-collapse">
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
                      <th className="py-2.5 px-4 text-xs font-bold text-on-surface-variant uppercase tracking-wider w-[150px]">
                        Added On
                      </th>
                      <th className="py-2.5 px-4 text-xs font-bold text-on-surface-variant uppercase tracking-wider w-[120px]">
                        Uploaded By
                      </th>
                      <th className="py-2.5 px-4 text-xs font-bold text-on-surface-variant uppercase tracking-wider w-[120px] text-center">
                        Action
                      </th>
                    </tr>
                  </thead>

                  <tbody className="divide-y divide-outline-variant/20">
                    {urls.length > 0 ? (
                      urls.map((link, index) => (
                        <tr key={link.id} className="hover:bg-surface-container-lowest/50 transition-colors">
                          <td className="py-2.5 px-4 text-sm font-semibold text-on-surface-variant w-[80px]">
                            {index + 1}
                          </td>
                          <td className="py-2.5 px-4">
                            <span className="font-semibold text-on-surface text-sm">{link.name}</span>
                          </td>
                          <td className="py-2.5 px-4 text-sm text-primary font-medium max-w-[260px]">
                            <a
                              href={link.url.startsWith("http") ? link.url : `https://${link.url}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              title={link.url}
                              className="hover:underline flex items-center gap-1 truncate"
                            >
                              <span className="truncate">{link.url}</span>
                              <Icon name="open_in_new" size={14} className="flex-shrink-0" />
                            </a>
                          </td>
                          <td className="py-2.5 px-4 text-sm text-on-surface-variant font-medium w-[150px]">
                            {link.date ? formatDateOnly(link.date) : <span className="text-on-surface-variant/30 italic">Not set</span>}
                          </td>
                          <td className="py-2.5 px-4">
                            <span className={`inline-block px-2.5 py-0.5 rounded text-[10px] font-bold border ${link.uploadedBy === "Manager"
                              ? "bg-purple-50 border-purple-200 text-purple-700"
                              : "bg-blue-50 border-blue-200 text-blue-700"
                              }`}>
                              {link.uploadedBy || "Manager"}
                            </span>
                          </td>
                          <td className="py-2.5 px-4 text-center w-[120px]">
                            <div className="flex justify-center gap-1">
                              <button
                                type="button"
                                onClick={() => handleStartEditUrl(link)}
                                disabled={link.uploadedBy === "Employee"}
                                className={`p-1.5 rounded-lg transition-colors inline-flex items-center justify-center ${link.uploadedBy === "Employee"
                                  ? "text-on-surface-variant/30 cursor-not-allowed opacity-50"
                                  : "text-on-secondary-container hover:text-primary hover:bg-surface-container cursor-pointer"
                                  }`}
                                title={link.uploadedBy === "Employee" ? "Only manager uploads can be edited" : "Edit Link"}
                              >
                                <Icon name="edit" size={18} />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteUrl(link.id)}
                                disabled={link.uploadedBy === "Employee"}
                                className={`p-1.5 rounded-lg transition-colors inline-flex items-center justify-center ${link.uploadedBy === "Employee"
                                  ? "text-on-surface-variant/30 cursor-not-allowed opacity-50"
                                  : "text-on-secondary-container hover:text-error hover:bg-surface-container cursor-pointer"
                                  }`}
                                title={link.uploadedBy === "Employee" ? "Only manager uploads can be deleted" : "Delete Link"}
                              >
                                <Icon name="delete" size={18} />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))
                    ) : (
                      <tr>
                        <td colSpan="6" className="py-6 text-center text-sm text-on-surface-variant font-medium">
                          No links added yet for this project.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>

        {/* Wizard Navigation / Action Footer */}
        <div className="px-6 py-4 bg-surface-container/20 border-t border-outline-variant/20 flex justify-between items-center">
          <div className="flex gap-2">
            <button
              onClick={() => {
                if (activeTab === "urls") setActiveTab("modules");
                else if (activeTab === "modules") {
                  setActiveTab("details");
                }
              }}
              disabled={activeTab === "details"}
              className="px-4 py-2 border border-outline-variant/30 rounded-lg text-xs font-bold text-on-surface-variant hover:bg-surface-container-low transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-1"
            >
              <Icon name="chevron_left" size={14} />
              Previous Tab
            </button>
            <button
              onClick={() => {
                if (activeTab === "details") {
                  setActiveTab("modules");
                } else if (activeTab === "modules") {
                  setActiveTab("urls");
                }
              }}
              disabled={activeTab === "urls"}
              className="px-4 py-2 border border-outline-variant/30 rounded-lg text-xs font-bold text-on-surface-variant hover:bg-surface-container-low transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-1"
            >
              Next Tab
              <Icon name="chevron_right" size={14} />
            </button>
          </div>

          <div className="flex gap-3">
            <button
              onClick={() => navigate("/admin/projects")}
              className="px-5 py-2 border border-outline-variant/30 rounded-lg font-bold text-label-md hover:bg-surface-container-low transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              onClick={handleSaveProject}
              disabled={isSubmitting || isSubmittingKey('saveProject')}
              className="px-6 py-2 bg-primary text-white rounded-lg font-bold text-label-md hover:brightness-110 active:scale-[0.98] transition-all cursor-pointer shadow-md shadow-primary/10 flex items-center gap-1.5 disabled:opacity-60 disabled:cursor-not-allowed"
            >
              {isSubmittingKey('saveProject') ? <Icon name="sync" size={18} className="animate-spin" /> : <Icon name="save" size={18} />}
              {isSubmittingKey('saveProject') ? "Saving..." : (activeTab === "urls" ? "Save & Finish" : "Save & Next")}
            </button>
          </div>
        </div>
      </div>

      {/* Assign to Modal */}
      {isAssignDevModalOpen && (
        <div className="fixed inset-0 z-[9990] flex items-center justify-center p-4 overflow-y-auto">
          <div className="fixed inset-0 bg-black/60 backdrop-blur-sm" onClick={() => setIsAssignDevModalOpen(false)} />
          <div className="bg-white rounded-lg shadow-xl w-full max-w-[500px] flex flex-col relative z-10 border border-outline-variant/30 animate-scale-in">
            <div className="px-6 py-4 border-b border-outline-variant/20 flex justify-between items-center bg-gradient-to-r from-primary/5 to-transparent">
              <h3 className="text-title-md font-bold text-on-surface flex items-center gap-2">
                <Icon name="person_add" size={22} className="text-primary" />
                Assign to
              </h3>
              <button type="button" onClick={() => setIsAssignDevModalOpen(false)} className="text-on-surface-variant hover:text-on-surface p-1 rounded-lg hover:bg-surface-container transition-colors cursor-pointer flex items-center justify-center">
                <Icon name="close" size={20} />
              </button>
            </div>

            <form onSubmit={handleAssignDeveloper} className="p-6 space-y-4">
              <div className="space-y-1">
                <label className="font-semibold text-sm text-[#4b5563]" htmlFor="selectDev">
                  Select Developer
                </label>
                <SearchableSelect
                  id="selectDev"
                  value={selectedAssignDev}
                  onChange={setSelectedAssignDev}
                  options={allEmployees}
                  placeholder="Search developer..."
                  dropdownClassName="max-h-[350px]"
                  isMulti={true}
                />
              </div>

              <div className="pt-4 flex justify-end gap-3 border-t border-outline-variant/20">
                <button
                  type="button"
                  onClick={() => setIsAssignDevModalOpen(false)}
                  className="px-5 py-2 border border-outline-variant/30 rounded-lg font-bold text-label-md hover:bg-surface-container-low transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-6 py-2 bg-primary text-white rounded-lg font-bold text-label-md hover:brightness-110 active:scale-[0.98] transition-all cursor-pointer shadow-md shadow-primary/10 flex items-center gap-1.5"
                >
                  <Icon name="check" size={18} />
                  Assign
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Increase Project Time / Extension Modal */}
      {(() => {
        const { remainingHours } = calculateRemainingModuleHours(
          startDate,
          endDate,
          modules,
          editingModule?.id,
          estimatedHours
        );
        const remHNum = parseFloat(remainingHours) || 0;

        return (
          <TimeEstimationPopUp
            isOpen={isExtensionModalOpen}
            onClose={() => setIsExtensionModalOpen(false)}
            showProjectIncrease={true}
            showModuleIncrease={false}
            title="Increase Project Time / Extension"
            projectName={name || "Project"}
            projectTotalHours={originalEstimatedHours ? `${originalEstimatedHours} hrs` : (estimatedHours ? `${estimatedHours} hrs` : (actualHours || "0 hrs"))}
            projectRemainingHours={`${remHNum} hrs`}
            projectRemainingHoursNum={remHNum}
            projectStartDate={startDate}
            projectEndDate={originalEndDate || endDate}
            projectAddHours={modalAddHours}
            onProjectAddHoursChange={handleModalHoursChange}
            projectReason={extensionReason}
            onProjectReasonChange={setExtensionReason}
            projectCustomReason={customReason}
            onProjectCustomReasonChange={setCustomReason}
            onSubmit={handleConfirmExtension}
            isSubmitting={isSubmittingKey('confirmExtension')}
            submitText="Confirm & Save Extension"
          />
        );
      })()}

      {/* Add / Edit Module Modal */}
      {isModuleModalOpen && (
        <div className="fixed inset-0 z-[9980] flex items-center justify-center p-4 overflow-y-auto">
          <div className="fixed inset-0 bg-black/60 backdrop-blur-sm" onClick={closeModuleModal} />
          <div className="bg-white rounded-lg shadow-xl w-full max-w-[500px] max-h-[90vh] flex flex-col overflow-hidden relative z-10 border border-outline-variant/30">
            <div className="px-6 py-4 border-b border-outline-variant/20 flex justify-between items-center bg-gradient-to-r from-primary/5 to-transparent flex-shrink-0">
              <div className="flex items-center gap-3 flex-wrap">
                <h3 className="text-title-md font-bold text-on-surface flex items-center gap-2">
                  <Icon name={editingModule ? "edit_document" : "playlist_add"} size={22} className="text-primary" />
                  {editingModule ? "Edit Module" : "Add Module"}
                </h3>
                {(estimatedHours || (startDate && endDate)) && (() => {
                  const { projTotalHours, remainingHours } = calculateRemainingModuleHours(
                    startDate,
                    endDate,
                    modules,
                    editingModule?.id,
                    estimatedHours
                  );
                  if (!projTotalHours || projTotalHours === "0") return null;
                  return (
                    <div className="px-2.5 py-1 bg-primary/10 border border-primary/20 rounded-lg text-xs font-semibold text-primary flex items-center gap-1 whitespace-nowrap shadow-xs">
                      <Icon name="schedule" size={15} className="text-primary" />
                      <span>
                        Total: <strong>{formatDisplayTime(projTotalHours)}</strong> / Remaining: <strong>{formatDisplayTime(remainingHours)}</strong>
                      </span>
                    </div>
                  );
                })()}
              </div>
              <button onClick={closeModuleModal} className="text-on-surface-variant hover:text-on-surface p-1 rounded-lg hover:bg-surface-container transition-colors cursor-pointer flex items-center justify-center">
                <Icon name="close" size={20} />
              </button>
            </div>

            <form onSubmit={handleSaveModule} className="p-6 space-y-4 overflow-y-auto">
              <div className="space-y-1">
                <div className="flex items-center justify-between">
                  <label className="font-semibold text-sm text-[#4b5563]" htmlFor="modModalName">
                    Module / Feature Name <span className="text-error">*</span>
                  </label>
                  {prepareModules.length > 0 && (
                    <span className="text-[11px] text-primary font-semibold">
                      ({prepareModules.length} template modules)
                    </span>
                  )}
                </div>
                <SearchableSelect
                  id="modModalName"
                  value={modName}
                  onChange={(val) => setModName(val)}
                  options={prepareModules.map(pm => pm.name)}
                  placeholder="Select module or type custom module"
                  allowCustom={true}
                />
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="font-semibold text-sm text-[#4b5563]" htmlFor="modTotalHours">
                    Module Estimation Time <span className="text-error">*</span>
                  </label>
                  <div className="flex items-center gap-2">
                    {/* [ h | m ] Sub-Toggle Switch */}
                    <div className="inline-flex items-center bg-slate-100 p-0.5 rounded-lg border border-slate-200 shadow-2xs">
                      <button
                        type="button"
                        onClick={() => handleModHourUnitToggle("h")}
                        className={`px-2.5 py-0.5 text-xs font-bold rounded-md transition-all cursor-pointer select-none ${
                          modHourUnit === "h"
                            ? "bg-primary text-white shadow-xs"
                            : "text-slate-600 hover:text-slate-900 hover:bg-slate-200/50"
                        }`}
                        title="Hours mode (e.g. 1, 2, 4, 5.30)"
                      >
                        h
                      </button>
                      <button
                        type="button"
                        onClick={() => handleModHourUnitToggle("m")}
                        className={`px-2.5 py-0.5 text-xs font-bold rounded-md transition-all cursor-pointer select-none ${
                          modHourUnit === "m"
                            ? "bg-primary text-white shadow-xs"
                            : "text-slate-600 hover:text-slate-900 hover:bg-slate-200/50"
                        }`}
                        title="Minutes mode (e.g. 15, 30, 45, 90)"
                      >
                        m
                      </button>
                    </div>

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
                </div>

                <div className="relative">
                  <input
                    id="modTotalHours"
                    type="text"
                    value={modHourUnit === "m" ? modMinutes : modTotalHours}
                    onChange={(e) => {
                      if (modHourUnit === "m") {
                        handleModMinutesChange(e.target.value);
                      } else {
                        handleModHoursChange(e.target.value);
                      }
                    }}
                    className={`w-full px-3 py-2 bg-surface-container-low border ${
                      modTimeError
                        ? "border-amber-400 focus:ring-amber-500"
                        : "border-outline-variant/30 focus:ring-primary"
                    } rounded-lg text-on-surface font-semibold focus:outline-none focus:ring-2 text-sm transition-colors`}
                    placeholder={modHourUnit === "m" ? "e.g. 30 or 45" : "e.g. 40 or 5.30"}
                    required
                  />
                  <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-semibold text-slate-400 select-none">
                    {modHourUnit === "m" ? "mins" : "hrs"}
                  </span>
                </div>

                {/* Validation Feedback */}
                {(() => {
                  const currentVal = modHourUnit === 'm' ? modMinutes : modTotalHours;
                  if (!currentVal || !currentVal.trim()) return null;
                  const timeVal = validateTimeInput(currentVal, modHourUnit === 'm' ? 'Minutes' : 'Hours');
                  if (!timeVal.isValid) {
                    return (
                      <div className="flex items-start gap-1.5 text-xs text-amber-700 font-medium mt-1 bg-amber-50 border border-amber-200 rounded-lg p-2.5">
                        <Icon name="info" size={16} className="text-amber-600 flex-shrink-0 mt-0.5" />
                        <div className="flex-1">
                          <span>{timeVal.error}</span>
                        </div>
                      </div>
                    );
                  }

                  const { remainingHours } = calculateRemainingModuleHours(
                    startDate,
                    endDate,
                    modules,
                    editingModule?.id,
                    estimatedHours
                  );
                  const remainingNum = parseFloat(remainingHours) || 0;
                  const enteredMinutes = timeVal.minutes;
                  const remainingMinutes = Math.round(remainingNum * 60);
                  const childAllocMinutes = calculateModuleChildAllocationMinutes(editingModule);
                  const isBelowChildAlloc = Boolean(editingModule && childAllocMinutes > 0 && enteredMinutes < childAllocMinutes);
                  if (isBelowChildAlloc) {
                    return (
                      <div className="flex items-start gap-1.5 text-xs text-rose-600 font-semibold mt-1 bg-rose-50 border border-rose-200 rounded-lg p-2.5">
                        <Icon name="error_outline" size={16} className="text-rose-500 flex-shrink-0 mt-0.5" />
                        <div className="flex-1">
                          <span>
                            Module time cannot be less than the existing child allocation of <strong>{formatMinutesToDisplay(childAllocMinutes)}</strong>.
                          </span>
                        </div>
                      </div>
                    );
                  }

                  const isHoursOver = enteredMinutes > remainingMinutes;
                  if (!isHoursOver) return null;
                  return (
                    <div className="flex items-start gap-1.5 text-xs text-rose-600 font-semibold mt-1 bg-rose-50 border border-rose-200 rounded-lg p-2.5">
                      <Icon name="warning" size={16} className="text-rose-500 flex-shrink-0 mt-0.5" />
                      <div className="flex-1">
                        <span>
                          Entered time (<strong>{formatMinutesToDisplay(enteredMinutes)}</strong>) exceeds available project time (<strong>{formatMinutesToDisplay(remainingMinutes)}</strong>). Click{" "}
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
                  );
                })()}
              </div>

              <div className="pt-4 flex justify-end gap-3 border-t border-outline-variant/20">
                <button type="button" onClick={closeModuleModal} className="px-5 py-2 border border-outline-variant/30 rounded-lg font-bold text-label-md hover:bg-surface-container-low transition-colors cursor-pointer">Cancel</button>
                <button type="submit" className="px-6 py-2 bg-primary text-white rounded-lg font-bold text-label-md hover:brightness-110 active:scale-[0.98] transition-all cursor-pointer shadow-md shadow-primary/10 flex items-center gap-1.5">
                  <Icon name="save" size={18} />
                  {editingModule ? "Update" : "Save"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Quick Add Client Modal */}
      {isAddClientModalOpen && (
        <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4 overflow-y-auto">
          <div className="fixed inset-0 bg-black/60 backdrop-blur-sm" onClick={handleCloseAddClient} />

          <div className="bg-white rounded-xl shadow-2xl w-full max-w-[480px] overflow-hidden relative z-10 animate-toast-in border border-outline-variant/30">
            <div className="px-6 py-4 border-b border-outline-variant/20 flex justify-between items-center bg-gradient-to-r from-primary/5 to-transparent">
              <h3 className="text-title-md font-bold text-on-surface flex items-center gap-2">
                <Icon name="person_add" size={22} className="text-primary" />
                Add New Company
              </h3>
              <button
                type="button"
                onClick={handleCloseAddClient}
                className="text-on-surface-variant hover:text-on-surface p-1 rounded-lg hover:bg-surface-container transition-colors cursor-pointer flex items-center justify-center"
              >
                <Icon name="close" size={20} />
              </button>
            </div>

            <form onSubmit={handleSaveNewClient} className="p-6 space-y-4">
              <div className="space-y-1">
                <label className="font-semibold text-sm text-[#4b5563]" htmlFor="quickClientName">
                  Company Name <span className="text-primary">*</span>
                </label>
                <input
                  id="quickClientName"
                  type="text"
                  value={newClientName}
                  onChange={(e) => setNewClientName(e.target.value)}
                  className="w-full px-3 py-2 bg-surface-container-low border border-outline-variant/30 rounded-lg text-on-surface font-medium focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent transition-all text-sm"
                  placeholder="e.g. Acme Corp"
                  required
                />
              </div>

              <div className="space-y-1">
                <label className="font-semibold text-sm text-[#4b5563]" htmlFor="quickClientPhone">
                  Phone Number <span className="text-primary">*</span>
                </label>
                <input
                  id="quickClientPhone"
                  type="text"
                  value={newClientPhone}
                  onChange={(e) => setNewClientPhone(e.target.value)}
                  className="w-full px-3 py-2 bg-surface-container-low border border-outline-variant/30 rounded-lg text-on-surface font-medium focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent transition-all text-sm"
                  placeholder="e.g. +91 98765 43210, +91 91234 56789"
                  required
                />
                <p className="text-[11px] text-on-surface-variant/70">
                  You can enter multiple phone numbers separated by commas.
                </p>
              </div>

              <div className="space-y-1">
                <label className="font-semibold text-sm text-[#4b5563]" htmlFor="quickClientEmail">
                  Email Address <span className="text-primary">*</span>
                </label>
                <input
                  id="quickClientEmail"
                  type="text"
                  value={newClientEmail}
                  onChange={(e) => setNewClientEmail(e.target.value)}
                  className="w-full px-3 py-2 bg-surface-container-low border border-outline-variant/30 rounded-lg text-on-surface font-medium focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent transition-all text-sm"
                  placeholder="e.g. contact@acme.com, info@acme.com"
                  required
                />
                <p className="text-[11px] text-on-surface-variant/70">
                  You can enter multiple email addresses separated by commas.
                </p>
              </div>

              <div className="pt-4 flex justify-end gap-3 border-t border-outline-variant/20">
                <button
                  type="button"
                  onClick={handleCloseAddClient}
                  className="px-5 py-2 border border-outline-variant/30 rounded-lg font-bold text-label-md hover:bg-surface-container-low transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSavingClient}
                  className="px-6 py-2 bg-primary text-white rounded-lg font-bold text-label-md hover:brightness-110 active:scale-[0.98] transition-all cursor-pointer shadow-md shadow-primary/10 flex items-center gap-1.5 disabled:opacity-50"
                >
                  <Icon name="save" size={18} />
                  {isSavingClient ? "Saving..." : "Save Client"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default ProjectsAdd;
