import React, { useEffect, useState } from 'react';
import Icon from './Icon.jsx';
import { formatDisplayTime, formatMinutesToDisplay } from '../utils/TimeValidation';

/**
 * TimeEstimationPopUp
 * 
 * Unified Time Increase & Extension Popup component used across Task, Module, and Project pages.
 * Supports:
 * - Case 1: Automatic increase when module has available time (No popup)
 * - Case 2: Module time is insufficient (Module Time Increase only)
 * - Case 3: Module time and Project time are insufficient (Module + Project Time Increase)
 * - Module Page: Module -> needs Project Time (Project Time Increase)
 * - Project Page: Project Time Increase (Project Time Increase)
 */
const TimeEstimationPopUp = ({
  isOpen,
  onClose,
  title,
  subtitle,

  // Visibility flags
  showModuleIncrease = false,
  showProjectIncrease = false,

  // Module data & handlers (hours-based)
  moduleName = "",
  currentModuleHours = 0,
  moduleRemainingHours = 0,
  newModuleHours = "",
  onNewModuleHoursChange,
  moduleTimeUnit = "Hours",
  maxAvailableForModule,

  // Project data & handlers (hours-based)
  projectName = "",
  projectTotalHours = 0,
  projectRemainingHours = 0,
  projectRemainingHoursNum = 0,
  projectStartDate = "",
  projectEndDate = "",
  projectAddHours = "",
  onProjectAddHoursChange,
  projectReason = "",
  onProjectReasonChange,
  projectCustomReason = "",
  onProjectCustomReasonChange,
  quickAddPresets = [8, 16, 24, 40],

  // Extra context & warnings
  contextInfo,
  warningMessage,
  isProjectOver = false,
  isEmployee = typeof window !== 'undefined' && window.location.pathname.startsWith('/employees'),

  // Submission & Permissions
  onSubmit,
  isSubmitting = false,
  canEdit = true,
  submitText,
  cancelText = "Cancel",
  onGoToProject,
}) => {
  const [projectTimeUnit, setProjectTimeUnit] = useState("Hours");
  const [internalModuleTimeUnit, setInternalModuleTimeUnit] = useState(moduleTimeUnit || "Hours");
  const [moduleInputVal, setModuleInputVal] = useState("");
  const [projectInputVal, setProjectInputVal] = useState("");

  // Sync internal unit with prop
  useEffect(() => {
    if (moduleTimeUnit) {
      setInternalModuleTimeUnit(moduleTimeUnit);
    }
  }, [moduleTimeUnit]);

  // Sync module and project local inputs when modal opens or parent hours / unit changes
  useEffect(() => {
    if (!isOpen) return;
    const rawNewH = parseFloat(String(newModuleHours || 0).replace(/[^0-9.]/g, '')) || 0;
    const curH = parseFloat(String(currentModuleHours || 0).replace(/[^0-9.]/g, '')) || 0;
    const diffH = rawNewH > curH ? Math.round((rawNewH - curH) * 100) / 100 : 0;
    const projRem = typeof projectRemainingHoursNum === 'number'
      ? projectRemainingHoursNum
      : (parseFloat(String(projectRemainingHours || 0).replace(/[^0-9.]/g, '')) || 0);

    if (diffH > 0) {
      if (internalModuleTimeUnit === "Minutes") {
        setModuleInputVal(String(Math.round(diffH * 60)));
      } else {
        setModuleInputVal(String(diffH));
      }

      // Auto-calculate project extension if needed: diffH - projectRemaining
      const effectiveProjRem = isProjectOver ? 0 : Math.max(0, projRem);
      const autoDeficit = Math.max(0, Math.round((diffH - effectiveProjRem) * 100) / 100);

      const rawProjProp = parseFloat(String(projectAddHours || 0).replace(/[^0-9.]/g, '')) || 0;
      const targetProjH = rawProjProp > 0 ? rawProjProp : autoDeficit;

      if (targetProjH > 0) {
        setProjectInputVal(
          projectTimeUnit === "Minutes" ? String(Math.round(targetProjH * 60)) : String(targetProjH)
        );
        if (!rawProjProp && autoDeficit > 0) {
          onProjectAddHoursChange?.(String(autoDeficit));
        }
      } else {
        setProjectInputVal("");
      }
    } else {
      setModuleInputVal("");
      const rawProjH = parseFloat(String(projectAddHours || 0).replace(/[^0-9.]/g, '')) || 0;
      if (rawProjH > 0) {
        setProjectInputVal(projectTimeUnit === "Minutes" ? String(Math.round(rawProjH * 60)) : String(rawProjH));
      } else {
        setProjectInputVal("");
      }
    }
  }, [isOpen, newModuleHours, currentModuleHours, internalModuleTimeUnit, projectAddHours, projectTimeUnit, projectRemainingHoursNum, projectRemainingHours, isProjectOver]);

  // Close on Escape key
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e) => {
      if (e.key === "Escape") {
        onClose?.();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  // Numerical calculations (in Hours)
  const curModHNum = parseFloat(String(currentModuleHours || 0).replace(/[^0-9.]/g, "")) || 0;
  const rawModInput = parseFloat(String(moduleInputVal || 0).replace(/[^0-9.]/g, "")) || 0;
  const addedModHNum = rawModInput > 0
    ? (internalModuleTimeUnit === "Minutes" ? Math.round((rawModInput / 60) * 100) / 100 : rawModInput)
    : 0;
  const newModHNum = Math.round((curModHNum + addedModHNum) * 100) / 100;
  const modDiffH = addedModHNum;

  const modRemHNum = parseFloat(String(moduleRemainingHours || 0).replace(/[^0-9.]/g, "")) || 0;

  const curProjHNum = parseFloat(String(projectTotalHours || 0).replace(/[^0-9.]/g, "")) || 0;
  const projRemHNum = typeof projectRemainingHoursNum === 'number'
    ? projectRemainingHoursNum
    : (parseFloat(String(projectRemainingHours || 0).replace(/[^0-9.]/g, "")) || 0);

  const addProjHNum = parseFloat(String(projectAddHours || 0).replace(/[^0-9.]/g, "")) || 0;
  const effectiveProjRem = isProjectOver ? 0 : Math.max(0, projRemHNum);
  const autoCalculatedDeficit = showModuleIncrease
    ? Math.max(0, Math.round((addedModHNum - effectiveProjRem) * 100) / 100)
    : 0;
  const effectiveAddProjH = showModuleIncrease
    ? (autoCalculatedDeficit > 0 ? autoCalculatedDeficit : addProjHNum)
    : addProjHNum;
  const newProjTotalH = Math.round((curProjHNum + effectiveAddProjH) * 100) / 100;
  const newProjDays = Math.round((newProjTotalH / 8) * 100) / 100;
  const displayAddProjH = internalModuleTimeUnit === "Minutes"
    ? `${Math.round(effectiveAddProjH * 60)} mins`
    : `${effectiveAddProjH} hrs`;

  // Handlers for Module unit toggle & input
  const handleModuleTimeUnitChange = (newUnit) => {
    if (newUnit === internalModuleTimeUnit) return;
    setInternalModuleTimeUnit(newUnit);
    const curVal = parseFloat(moduleInputVal) || 0;
    if (newUnit === "Minutes") {
      setModuleInputVal(curVal > 0 ? String(Math.round(curVal * 60)) : "");
    } else {
      const inHours = curVal > 0 ? String(Math.round((curVal / 60) * 100) / 100) : "";
      setModuleInputVal(inHours);
    }
  };

  const handleModuleInputChange = (val) => {
    const cleanVal = val.replace(/[^0-9.]/g, '');
    setModuleInputVal(cleanVal);
    const num = parseFloat(cleanVal);
    if (!cleanVal || isNaN(num) || num <= 0) {
      onNewModuleHoursChange?.("");
      if (showProjectIncrease || isProjectOver) {
        setProjectInputVal("");
        onProjectAddHoursChange?.("");
      }
      return;
    }
    const addInHours = internalModuleTimeUnit === "Minutes"
      ? Math.round((num / 60) * 100) / 100
      : num;
    
    const finalTotalH = Math.round((curModHNum + addInHours) * 100) / 100;
    onNewModuleHoursChange?.(String(finalTotalH));

    // Auto-calculate required project addition:
    // Formula: project deficit = addInHours - projectRemainingHours
    // If project is already over (isProjectOver), whole addition + overrun is needed
    const effectiveProjRem = isProjectOver ? 0 : Math.max(0, projRemHNum);
    const deficit = Math.max(0, Math.round((addInHours - effectiveProjRem) * 100) / 100);
    
    if (deficit > 0 || isProjectOver) {
      const autoProjH = deficit;
      const displayVal = projectTimeUnit === "Minutes"
        ? (autoProjH > 0 ? String(Math.round(autoProjH * 60)) : "")
        : (autoProjH > 0 ? String(autoProjH) : "");
      setProjectInputVal(displayVal);
      onProjectAddHoursChange?.(autoProjH > 0 ? String(autoProjH) : "");
    } else {
      setProjectInputVal("");
      onProjectAddHoursChange?.("");
    }
  };

  // Handlers for Project unit toggle & input
  const handleProjectTimeUnitChange = (newUnit) => {
    if (newUnit === projectTimeUnit) return;
    setProjectTimeUnit(newUnit);
    const curVal = parseFloat(projectInputVal) || 0;
    if (newUnit === "Minutes") {
      setProjectInputVal(curVal > 0 ? String(Math.round(curVal * 60)) : "");
    } else {
      const inHours = curVal > 0 ? String(Math.round((curVal / 60) * 100) / 100) : "";
      setProjectInputVal(inHours);
    }
  };

  const handleProjectInputChange = (val) => {
    const cleanVal = val.replace(/[^0-9.]/g, '');
    setProjectInputVal(cleanVal);
    const num = parseFloat(cleanVal);
    if (!cleanVal || isNaN(num) || num <= 0) {
      onProjectAddHoursChange?.("");
      return;
    }
    if (projectTimeUnit === "Minutes") {
      const inHours = Math.round((num / 60) * 100) / 100;
      onProjectAddHoursChange?.(String(inHours));
    } else {
      onProjectAddHoursChange?.(cleanVal);
    }
  };

  const handleProjectQuickAdd = (presetVal) => {
    if (projectTimeUnit === "Minutes") {
      setProjectInputVal(String(presetVal));
      const inHours = Math.round((presetVal / 60) * 100) / 100;
      onProjectAddHoursChange?.(String(inHours));
    } else {
      setProjectInputVal(String(presetVal));
      onProjectAddHoursChange?.(String(presetVal));
    }
  };

  // Dynamic Dialog Title & Subtitle
  const dialogTitle = title || (
    showModuleIncrease && showProjectIncrease
      ? "Increase Module & Project Time"
      : showModuleIncrease
      ? "Increase Module Time"
      : "Increase Project Time / Extension"
  );

  const defaultSubmitText = submitText || (
    showModuleIncrease && showProjectIncrease
      ? "Confirm & Increase Time"
      : showModuleIncrease
      ? "Save Module Hours"
      : "Confirm & Save Extension"
  );

  return (
    <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4 overflow-y-auto animate-fade-in">
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs transition-opacity"
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Modal Card */}
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-[520px] max-h-[90vh] flex flex-col overflow-hidden relative z-10 border border-slate-200/80 animate-scale-in my-auto">
        
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between bg-gradient-to-r from-primary/10 via-slate-50/60 to-transparent flex-shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-primary/15 text-primary flex items-center justify-center flex-shrink-0 shadow-xs">
              <Icon name="more_time" size={22} />
            </div>
            <div className="min-w-0">
              <h3 className="text-base font-bold text-slate-800 truncate">
                {dialogTitle}
              </h3>
              {subtitle ? (
                <p className="text-xs text-slate-500 truncate mt-0.5">{subtitle}</p>
              ) : (
                <div className="flex items-center gap-2 text-xs text-slate-500 truncate mt-0.5">
                  {moduleName && (
                    <span className="truncate">
                      Module: <strong className="text-slate-700 font-semibold">{moduleName}</strong>
                    </span>
                  )}
                  {moduleName && projectName && <span className="text-slate-300">•</span>}
                  {projectName && (
                    <span className="truncate">
                      Project: <strong className="text-slate-700 font-semibold">{projectName}</strong>
                    </span>
                  )}
                </div>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer flex-shrink-0 ml-2"
            title="Close"
          >
            <Icon name="close" size={18} />
          </button>
        </div>

        {/* Scrollable Form Body */}
        <form onSubmit={onSubmit} className="p-6 space-y-4 overflow-y-auto flex-1">
          
          {/* Permission Warning if not allowed */}
          {!canEdit && (
            <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-800 flex items-center gap-2">
              <Icon name="warning" size={18} className="text-amber-600 flex-shrink-0" />
              <span>You do not have permission to modify time estimation.</span>
            </div>
          )}

          {/* Context Info Banner */}
          {contextInfo && (
            <div className="bg-slate-50 border border-slate-200/80 rounded-xl p-3 text-xs flex items-center justify-between">
              {contextInfo}
            </div>
          )}

          {/* Overview Info Cards */}
          <div className="grid grid-cols-2 gap-2.5">
            {showModuleIncrease && (
              <>
                <div className="p-3 bg-slate-50 border border-slate-200/70 rounded-xl">
                  <span className="text-[10px] uppercase font-bold text-slate-400 block mb-0.5 tracking-wider">
                    Current Module Time
                  </span>
                  <span className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                    <Icon name="schedule" size={14} className="text-primary" />
                    {formatDisplayTime(curModHNum, 'Hours')}
                  </span>
                </div>
                <div className="p-3 bg-slate-50 border border-slate-200/70 rounded-xl">
                  <span className="text-[10px] uppercase font-bold text-slate-400 block mb-0.5 tracking-wider">
                    Module Remaining Time
                  </span>
                  <span className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                    <Icon name="timer" size={14} className="text-slate-500" />
                    {formatDisplayTime(modRemHNum, 'Hours')}
                  </span>
                </div>
              </>
            )}

            {/* Project Overview Cards */}
            <div className="p-3 bg-slate-50 border border-slate-200/70 rounded-xl">
              <span className="text-[10px] uppercase font-bold text-slate-400 block mb-0.5 tracking-wider">
                Project Total Time
              </span>
              <span className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                <Icon name="work" size={14} className="text-primary" />
                {formatDisplayTime(curProjHNum, 'Hours')}
              </span>
            </div>

            <div className="p-3 bg-slate-50 border border-slate-200/70 rounded-xl">
              <span className="text-[10px] uppercase font-bold text-slate-400 block mb-0.5 tracking-wider">
                Project Remaining
              </span>
              <span className={`text-xs font-bold flex items-center gap-1.5 ${projRemHNum > 0 ? "text-emerald-600" : "text-rose-600"}`}>
                <Icon name={projRemHNum > 0 ? "check_circle" : "warning"} size={14} />
                {formatDisplayTime(projRemHNum, 'Hours')}
              </span>
            </div>
          </div>

          {/* Combined notice for Case 3 (both module and project need increase) */}
          {showModuleIncrease && showProjectIncrease && (
            <div className="p-3 bg-amber-50/80 border border-amber-200 rounded-xl text-xs text-amber-900 flex items-start gap-2.5">
              <Icon name="info" size={18} className="text-amber-600 flex-shrink-0 mt-0.5" />
              <div className="leading-relaxed">
                <strong className="font-bold">Project Extension Required:</strong> Available project time is insufficient for this module increase. Additional project hours will be added to accommodate the new module time.
              </div>
            </div>
          )}

          {/* Warning Message if Project is Over and only module was requested */}
          {warningMessage && (
            <div className="p-3.5 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-800 flex items-start gap-2.5">
              <Icon name="warning" size={18} className="text-rose-600 flex-shrink-0 mt-0.5" />
              <div className="flex-1">
                <p className="font-medium leading-relaxed">{warningMessage}</p>
                {onGoToProject && (
                  <button
                    type="button"
                    onClick={onGoToProject}
                    className="mt-2.5 px-3 py-1.5 bg-rose-600 hover:bg-rose-700 text-white rounded-lg font-bold text-xs transition-colors flex items-center gap-1.5 cursor-pointer shadow-xs"
                  >
                    <Icon name="arrow_forward" size={14} />
                    <span>Go to Project</span>
                  </button>
                )}
              </div>
            </div>
          )}

          {/* ========================================================================= */}
          {/* 1. MODULE TIME INCREASE SECTION                                            */}
          {/* ========================================================================= */}
          {showModuleIncrease && (
            <div className="p-4 bg-slate-50/80 rounded-xl border border-slate-200/80 space-y-3">
              <div className="flex items-center justify-between">
                <label className="text-xs font-bold uppercase tracking-wider text-slate-700 flex items-center gap-1.5" htmlFor="popupNewModuleHours">
                  <Icon name="more_time" size={16} className="text-primary" />
                  <span>Additional {internalModuleTimeUnit === "Minutes" ? "Minutes" : "Hours"} to Add to Module <span className="text-rose-500">*</span></span>
                </label>
                <div className="flex items-center gap-2">
                  {/* h/m toggle */}
                  <div className="flex items-center gap-0.5 bg-slate-200/70 p-0.5 rounded text-[10px]">
                    <button
                      type="button"
                      onClick={() => handleModuleTimeUnitChange("Hours")}
                      className={`px-1.5 py-0.5 font-bold rounded cursor-pointer transition-all ${internalModuleTimeUnit !== "Minutes"
                        ? "bg-white text-primary shadow-xs"
                        : "text-slate-600 hover:text-slate-900"
                        }`}
                      title="Hours (h)"
                    >
                      h
                    </button>
                    <span className="text-slate-400 text-[9px] font-bold">/</span>
                    <button
                      type="button"
                      onClick={() => handleModuleTimeUnitChange("Minutes")}
                      className={`px-1.5 py-0.5 font-bold rounded cursor-pointer transition-all ${internalModuleTimeUnit === "Minutes"
                        ? "bg-white text-primary shadow-xs"
                        : "text-slate-600 hover:text-slate-900"
                        }`}
                      title="Minutes (m)"
                    >
                      m
                    </button>
                  </div>
                </div>
              </div>

              <div className="relative">
                <input
                  id="popupNewModuleHours"
                  type="text"
                  value={moduleInputVal}
                  onChange={(e) => handleModuleInputChange(e.target.value)}
                  placeholder={internalModuleTimeUnit === "Minutes" ? "e.g. 120" : "e.g. 2"}
                  className="w-full h-11 pl-3.5 pr-14 bg-white border border-slate-200 rounded-xl text-slate-800 font-bold focus:outline-none focus:ring-2 focus:ring-primary/40 focus:border-primary text-sm transition-all"
                  required
                />
                <span className="absolute right-3.5 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400 pointer-events-none uppercase">
                  {internalModuleTimeUnit === "Minutes" ? "MIN" : "HRS"}
                </span>
              </div>

              {/* Module Comparison helper */}
              <div className="text-[11px] text-slate-500 flex items-center justify-between pt-0.5">
                <span>
                  Current: <strong className="text-slate-700">
                    {internalModuleTimeUnit === "Minutes" ? `${Math.round(curModHNum * 60)} mins` : `${curModHNum} hrs`}
                  </strong>
                  {addedModHNum > 0 && (
                    <> + <strong className="text-emerald-600 font-bold">
                      {internalModuleTimeUnit === "Minutes" ? `${Math.round(addedModHNum * 60)} mins` : `${addedModHNum} hrs`}
                    </strong> ➔ New Total: <strong className="text-primary font-bold">
                      {internalModuleTimeUnit === "Minutes" ? `${Math.round(newModHNum * 60)} mins` : `${newModHNum} hrs`}
                    </strong></>
                  )}
                </span>
                {maxAvailableForModule !== undefined && !showProjectIncrease && (
                  <span>Max without extension: <strong>{maxAvailableForModule}</strong></span>
                )}
              </div>
            </div>
          )}

          {/* ========================================================================= */}
          {/* 2. PROJECT TIME INCREASE SECTION                                           */}
          {/* ========================================================================= */}
          {showProjectIncrease && (
            isEmployee ? (
              /* Employee Notice: Cannot extend project time */
              <div className="p-4 bg-amber-50 border border-amber-300/80 rounded-xl text-xs text-amber-950 space-y-2 shadow-xs animate-fade-in">
                <div className="flex items-start gap-3">
                  <div className="w-8 h-8 rounded-lg bg-amber-100 text-amber-700 flex items-center justify-center flex-shrink-0 mt-0.5">
                    <Icon name="lock" size={18} />
                  </div>
                  <div className="space-y-1">
                    <h4 className="font-bold text-slate-800 text-xs">Project Time Extension Not Permitted</h4>
                    <p className="text-slate-600 leading-relaxed">
                      Available project remaining time ({formatDisplayTime(projRemHNum, 'Hours')}) is insufficient for this increase. Employees do not have permission to extend project deadlines or total project hours.
                    </p>
                    <p className="font-bold text-amber-900 pt-1 flex items-center gap-1.5">
                      <Icon name="info" size={15} className="text-amber-700 flex-shrink-0" />
                      <span>Please inform the Admin / Project Manager to extend the project time.</span>
                    </p>
                  </div>
                </div>
              </div>
            ) : showModuleIncrease ? (
              /* Case 2: Module Increase requires Project Extension -> Automatically calculated; user only provides Reason */
              <div className="p-4 bg-slate-50/80 rounded-xl border border-slate-200/80 space-y-3.5 animate-fade-in">
                {/* Auto-Calculated Project Extension Banner */}
                {/* <div className="p-3.5 bg-blue-50/70 border border-blue-200/80 rounded-xl space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-blue-950 flex items-center gap-1.5">
                      <Icon name="more_time" size={16} className="text-blue-600" />
                      <span>Project Time Extension (Automatically Calculated)</span>
                    </span>
                    <span className="text-xs font-bold px-2 py-0.5 rounded-md bg-blue-100 text-blue-800">
                      +{displayAddProjH}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-slate-600 pt-0.5">
                    <span>
                      New Project Total: <strong className="text-blue-950 font-bold">{newProjTotalH} hrs</strong> ({newProjDays} Days)
                    </span>
                    <span className="text-slate-500 italic">
                      # Automatically increased based on module deficit
                    </span>
                  </div>
                </div> */}

                {/* Reason for Extension */}
                <div className="space-y-1.5 pt-1">
                  <label className="text-xs font-bold uppercase tracking-wider text-slate-700 flex items-center justify-between" htmlFor="popupExtensionReason">
                    <span className="flex items-center gap-1.5">
                      <Icon name="edit_note" size={16} className="text-primary" />
                      <span>Reason for Project Extension <span className="text-rose-500">*</span></span>
                    </span>
                    <span className="text-[10px] font-bold text-primary bg-primary/10 px-2 py-0.5 rounded-full">
                      Required to Fill
                    </span>
                  </label>
                  <div className="relative">
                    <select
                      id="popupExtensionReason"
                      value={projectReason}
                      onChange={(e) => onProjectReasonChange?.(e.target.value)}
                      required
                      className="w-full h-11 pl-3.5 pr-10 bg-white border-2 border-primary/50 ring-2 ring-primary/10 rounded-xl text-slate-800 text-sm focus:outline-none focus:ring-2 focus:ring-primary focus:border-primary font-medium appearance-none cursor-pointer transition-all shadow-xs"
                    >
                      <option value="" disabled>Select a reason for extension</option>
                      <option value="New Features">New Features</option>
                      <option value="Corrections">Corrections</option>
                      <option value="Bugs">Bugs</option>
                      <option value="Client Request">Client Request</option>
                      <option value="Scope Change">Scope Change</option>
                      <option value="Additional Requirements">Additional Requirements</option>
                      <option value="Other">Other</option>
                    </select>
                    <Icon
                      name="keyboard_arrow_down"
                      size={20}
                      className="absolute right-3.5 top-1/2 -translate-y-1/2 text-primary pointer-events-none"
                    />
                  </div>
                </div>

                {/* Custom Reason Text Input if 'Other' selected */}
                {projectReason === "Other" && (
                  <div className="space-y-1.5 animate-fade-in">
                    <label className="text-xs font-bold uppercase tracking-wider text-slate-700 block" htmlFor="popupCustomReason">
                      Specify Reason <span className="text-rose-500">*</span>
                    </label>
                    <input
                      id="popupCustomReason"
                      type="text"
                      value={projectCustomReason}
                      onChange={(e) => onProjectCustomReasonChange?.(e.target.value)}
                      placeholder="Enter custom extension reason..."
                      className="w-full h-11 px-3.5 bg-white border border-slate-200 rounded-xl text-slate-800 text-sm focus:outline-none focus:ring-2 focus:ring-primary/40 focus:border-primary font-medium transition-all"
                      required
                    />
                  </div>
                )}
              </div>
            ) : (
              /* Case 3: Pure Project Extension (Direct Project Increase) */
              <div className="p-4 bg-slate-50/80 rounded-xl border border-slate-200/80 space-y-3.5">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold uppercase tracking-wider text-slate-700 flex items-center gap-1.5" htmlFor="popupProjectAddHours">
                    <Icon name="more_time" size={16} className="text-primary" />
                    <span>Additional {projectTimeUnit === "Minutes" ? "Minutes" : "Hours"} to Add to Project <span className="text-rose-500">*</span></span>
                  </label>

                  {/* h/m toggle */}
                  <div className="flex items-center gap-0.5 bg-slate-200/70 p-0.5 rounded text-[10px]">
                    <button
                      type="button"
                      onClick={() => handleProjectTimeUnitChange("Hours")}
                      className={`px-1.5 py-0.5 font-bold rounded cursor-pointer transition-all ${projectTimeUnit !== "Minutes"
                        ? "bg-white text-primary shadow-xs"
                        : "text-slate-600 hover:text-slate-900"
                        }`}
                      title="Hours (h)"
                    >
                      h
                    </button>
                    <span className="text-slate-400 text-[9px] font-bold">/</span>
                    <button
                      type="button"
                      onClick={() => handleProjectTimeUnitChange("Minutes")}
                      className={`px-1.5 py-0.5 font-bold rounded cursor-pointer transition-all ${projectTimeUnit === "Minutes"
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
                    id="popupProjectAddHours"
                    type="text"
                    value={projectInputVal}
                    onChange={(e) => handleProjectInputChange(e.target.value)}
                    placeholder={projectTimeUnit === "Minutes" ? "e.g. 480" : "e.g. 8"}
                    className="w-full h-11 pl-3.5 pr-14 bg-white border border-slate-200 rounded-xl text-slate-800 font-bold focus:outline-none focus:ring-2 focus:ring-primary/40 focus:border-primary text-sm transition-all"
                    required
                  />
                  <span className="absolute right-3.5 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400 pointer-events-none uppercase">
                    {projectTimeUnit === "Minutes" ? "MIN" : "HRS"}
                  </span>
                </div>

                {/* Quick Add Presets */}
                <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                  <span className="text-[11px] text-slate-500 font-medium mr-1">Quick Add:</span>
                  {(projectTimeUnit === "Minutes" ? [15, 30, 60, 120] : (quickAddPresets && quickAddPresets.length > 0 ? quickAddPresets : [8, 16, 24, 40])).map((presetVal) => (
                    <button
                      key={presetVal}
                      type="button"
                      onClick={() => handleProjectQuickAdd(presetVal)}
                      className="px-2.5 py-1 rounded-lg text-xs font-semibold bg-white hover:bg-primary/10 hover:text-primary hover:border-primary/30 border border-slate-200 text-slate-700 transition-colors cursor-pointer shadow-2xs"
                    >
                      +{presetVal} {projectTimeUnit === "Minutes" ? "mins" : "hrs"}
                    </button>
                  ))}
                </div>

                {/* Live Calculation Preview Card */}
                {addProjHNum > 0 && (
                  <div className="flex items-center justify-between text-xs px-3.5 py-2.5 bg-emerald-50 border border-emerald-200/80 rounded-xl text-emerald-900 font-medium shadow-2xs animate-fade-in">
                    <div className="flex items-center gap-1.5">
                      <Icon name="check_circle" size={15} className="text-emerald-600 flex-shrink-0" />
                      <span>
                        New Project Total: <strong className="text-emerald-950 font-bold">{newProjTotalH} hrs</strong> ({newProjDays} Days)
                      </span>
                    </div>
                    <span className="text-emerald-800 bg-emerald-200/70 px-2 py-0.5 rounded-md font-bold text-[11px]">
                      +{projectTimeUnit === "Minutes" ? `${Math.round(addProjHNum * 60)} mins` : `${addProjHNum} hrs`}
                    </span>
                  </div>
                )}

                {/* Reason for Extension */}
                <div className="space-y-1.5 pt-1">
                  <label className="text-xs font-bold uppercase tracking-wider text-slate-700 flex items-center justify-between" htmlFor="popupExtensionReason">
                    <span className="flex items-center gap-1.5">
                      <Icon name="edit_note" size={16} className="text-primary" />
                      <span>Reason for Extension <span className="text-rose-500">*</span></span>
                    </span>
                    <span className="text-[10px] font-bold text-primary bg-primary/10 px-2 py-0.5 rounded-full">
                      Required to Fill
                    </span>
                  </label>
                  <div className="relative">
                    <select
                      id="popupExtensionReason"
                      value={projectReason}
                      onChange={(e) => onProjectReasonChange?.(e.target.value)}
                      required
                      className="w-full h-11 pl-3.5 pr-10 bg-white border-2 border-primary/50 ring-2 ring-primary/10 rounded-xl text-slate-800 text-sm focus:outline-none focus:ring-2 focus:ring-primary focus:border-primary font-medium appearance-none cursor-pointer transition-all shadow-xs"
                    >
                      <option value="" disabled>Select a reason for extension</option>
                      <option value="New Features">New Features</option>
                      <option value="Corrections">Corrections</option>
                      <option value="Bugs">Bugs</option>
                      <option value="Client Request">Client Request</option>
                      <option value="Scope Change">Scope Change</option>
                      <option value="Additional Requirements">Additional Requirements</option>
                      <option value="Other">Other</option>
                    </select>
                    <Icon
                      name="keyboard_arrow_down"
                      size={20}
                      className="absolute right-3.5 top-1/2 -translate-y-1/2 text-primary pointer-events-none"
                    />
                  </div>
                </div>

                {/* Custom Reason Text Input if 'Other' selected */}
                {projectReason === "Other" && (
                  <div className="space-y-1.5 animate-fade-in">
                    <label className="text-xs font-bold uppercase tracking-wider text-slate-700 block" htmlFor="popupCustomReason">
                      Specify Reason <span className="text-rose-500">*</span>
                    </label>
                    <input
                      id="popupCustomReason"
                      type="text"
                      value={projectCustomReason}
                      onChange={(e) => onProjectCustomReasonChange?.(e.target.value)}
                      placeholder="Enter custom extension reason..."
                      className="w-full h-11 px-3.5 bg-white border border-slate-200 rounded-xl text-slate-800 text-sm focus:outline-none focus:ring-2 focus:ring-primary/40 focus:border-primary font-medium transition-all"
                      required
                    />
                  </div>
                )}
              </div>
            )
          )}

          {/* Footer Actions */}
          <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2.5 flex-shrink-0">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 border border-slate-200 text-slate-600 hover:bg-slate-100 rounded-xl font-bold text-xs transition-colors cursor-pointer"
            >
              {cancelText}
            </button>
            <button
              type="submit"
              disabled={isSubmitting || !canEdit || (isEmployee && showProjectIncrease)}
              className="px-5 py-2.5 bg-primary text-white rounded-xl font-bold text-xs hover:brightness-110 active:scale-[0.98] transition-all cursor-pointer shadow-md shadow-primary/20 flex items-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isSubmitting ? (
                <>
                  <Icon name="sync" size={16} className="animate-spin" />
                  <span>Saving...</span>
                </>
              ) : isEmployee && showProjectIncrease ? (
                <>
                  <Icon name="lock" size={16} />
                  <span>Inform Admin to Extend Project</span>
                </>
              ) : (
                <>
                  <Icon name="check" size={16} />
                  <span>{defaultSubmitText}</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default TimeEstimationPopUp;
