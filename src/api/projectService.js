import api from "./api";

// Helper to get creation timestamp for modules/submodules
export const getCreationTime = (item) => {
  if (!item) return 0;
  const dateVal = item.creationDate || item.createdAt || item.startDate;
  if (dateVal) {
    const time = new Date(dateVal).getTime();
    if (!isNaN(time) && time > 0) return time;
  }
  const idVal = item._id || item.id;
  if (idVal) {
    try {
      const idStr = String(idVal);
      if (idStr.length === 24) {
        const hex = idStr.substring(0, 8);
        const time = parseInt(hex, 16) * 1000;
        if (!isNaN(time) && time > 0) return time;
      }
    } catch (_) { }
  }
  return 0;
};

// Format timestamp to user-friendly Date and Time (e.g. 16 Sep 2026, 12:05 PM)
export const formatTaskDateTime = (dateStrOrItem) => {
  if (!dateStrOrItem) return "—";
  let timeMs = 0;
  if (typeof dateStrOrItem === "object") {
    timeMs = getCreationTime(dateStrOrItem);
  } else {
    timeMs = new Date(dateStrOrItem).getTime();
    if (isNaN(timeMs) || timeMs <= 0) {
      if (String(dateStrOrItem).length === 24) {
        try {
          timeMs = parseInt(String(dateStrOrItem).substring(0, 8), 16) * 1000;
        } catch (_) { }
      }
    }
  }
  if (!timeMs || isNaN(timeMs) || timeMs <= 0) return "—";
  const d = new Date(timeMs);
  const dateFormatted = d.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric"
  });
  const timeFormatted = d.toLocaleTimeString("en-IN", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: true
  });
  return `${dateFormatted}, ${timeFormatted}`;
};

// Map backend project object to frontend format
export const mapProjectToFrontend = (p) => {
  if (!p) return null;

  let resolvedImage = p.projectImage || "";
  if (resolvedImage && !resolvedImage.startsWith('http://') && !resolvedImage.startsWith('https://') && !resolvedImage.startsWith('data:image/')) {
    const backendBase = import.meta.env.VITE_IMAGE_URL || "http://localhost:5000";
    resolvedImage = `${backendBase}${resolvedImage}`;
  }

  const rawModules = p.modules || [];
  const sortedModules = [...rawModules].sort((a, b) => getCreationTime(b) - getCreationTime(a));

  return {
    id: p._id,
    name: p.projectName || "",
    type: p.projectType || p.type || "",
    projectType: p.projectType || p.type || "",
    projectCategory: p.projectCategory || "New Project",
    budget: p.budget || 0,
    budgetWithoutGst: p.budgetWithoutGst || 0,
    budgetWithGst: p.budgetWithGst || 0,
    clientId: p.clientId?._id || p.clientId || null,
    client: p.clientName || "",
    clientName: p.clientName || "",
    startDate: p.startDate ? new Date(p.startDate).toISOString().split('T')[0] : "",
    endDate: p.endDate ? new Date(p.endDate).toISOString().split('T')[0] : "",
    status: p.projectStatus || "Not Started",
    alertNotificationsEnabled: p.alertNotificationsEnabled !== false,
    image: resolvedImage,
    description: p.projectDescription || "",
    technologies: p.techStack || [],
    employees: p.assignEmployee || [],
    employeeAccess: p.employeeAccess || [],
    documents: p.uploadFiles || [],
    urls: p.links || [],
    credentials: p.credentials || [],
    credentialsCount: Array.isArray(p.credentials) ? p.credentials.length : (p.credentialsCount || 0),
    liveChecklist: p.liveChecklist || [],
    isLiveLaunched: Boolean(p.isLiveLaunched),
    liveLaunchedAt: p.liveLaunchedAt || null,
    liveLaunchedBy: p.liveLaunchedBy || "",
    assignedLiveEmployeeId: p.assignedLiveEmployeeId || "",
    assignedLiveEmployeeName: p.assignedLiveEmployeeName || "",
    liveLaunchStatus: p.liveLaunchStatus || "Not Started",
    liveLaunchLogs: p.liveLaunchLogs || [],
    reviewLogs: p.reviewLogs || [],
    totalHours: p.totalHours || "",
    actualHours: p.actualHours || p.totalHours || "",
    baseEstimatedHours: p.baseEstimatedHours || "",
    isDirectCompleted: Boolean(p.isDirectCompleted),
    totalEstimatedHours: p.totalEstimatedHours || 0,
    totalActualHours: p.totalActualHours || 0,
    totalProjectMinutes: p.totalProjectMinutes || 0,
    totalActualMinutes: p.totalActualMinutes || 0,
    isOverdue: Boolean(p.isOverdue || p.isOverTime),
    isOverTime: Boolean(p.isOverdue || p.isOverTime),
    modules: sortedModules.map(m => {
      const rawSubs = m.subModules || m.submodules || [];
      const sortedSubs = [...rawSubs].sort((a, b) => getCreationTime(b) - getCreationTime(a));
      return {
        id: m._id || m.id,
        name: m.moduleName || m.name || "",
        developer: m.assignedEmployee || m.developer || "",
        developerId: m.employeeId || m.developerId || "",
        status: m.status || "Not Started",
        timeType: m.timeType || "Hours based",
        startDate: m.startDate ? new Date(m.startDate).toISOString().split('T')[0] : "",
        endDate: m.endDate ? new Date(m.endDate).toISOString().split('T')[0] : "",
        totalHours: m.totalHours ? String(m.totalHours).replace(/[^0-9.]/g, '').trim() : "",
        totalMin: m.totalMin ? String(m.totalMin).replace(/[^0-9]/g, '').trim() : "",
        createdAt: m.creationDate ? new Date(m.creationDate).toISOString() : (m.createdAt ? new Date(m.createdAt).toISOString() : ""),
        creationDate: m.creationDate ? new Date(m.creationDate).toISOString() : (m.createdAt ? new Date(m.createdAt).toISOString() : ""),
        childAllocationMinutes: calculateModuleChildAllocationMinutes(m),
        submodules: sortedSubs.map(sm => ({
          id: sm._id || sm.id,
          name: sm.subModule || sm.name || "",
          description: sm.description || "",
          developer: sm.assignedEmployee || sm.developer || "",
          developerId: sm.employeeId || sm.developerId || "",
          timeType: sm.timeType || "Hours",
          startDate: sm.startDate ? new Date(sm.startDate).toISOString().split('T')[0] : "",
          endDate: sm.endDate ? new Date(sm.endDate).toISOString().split('T')[0] : "",
          estimatedStartDate: sm.startDate ? new Date(sm.startDate).toISOString().split('T')[0] : "",
          estimatedEndDate: sm.endDate ? new Date(sm.endDate).toISOString().split('T')[0] : "",
          totalHours: sm.totalHours || "",
          status: sm.status || "Not Started",
          linkId: sm.linkId || "",
          linkUrl: sm.linkUrl || "",
          createdAt: sm.creationDate ? new Date(sm.creationDate).toISOString() : (sm.createdAt ? new Date(sm.createdAt).toISOString() : ""),
          creationDate: sm.creationDate ? new Date(sm.creationDate).toISOString() : (sm.createdAt ? new Date(sm.createdAt).toISOString() : ""),
          requireCompletionLink: sm.requireCompletionLink || "No",
          linkAdded: Boolean(sm.linkAdded),
          todoIsRead: sm.todoIsRead !== undefined ? sm.todoIsRead : false,
          taskImage: sm.taskImage || (sm.taskImages && sm.taskImages[0]) || "",
          taskImages: sm.taskImages || (sm.taskImage ? [sm.taskImage] : []),
          tasks: [...(sm.tasks || [])]
            .sort((a, b) => getCreationTime(b) - getCreationTime(a))
            .map(t => {
              const cTime = getCreationTime(t);
              const isoStr = cTime > 0 ? new Date(cTime).toISOString() : "";
              return {
                id: t._id || t.id,
                name: t.taskName || t.name || "",
                description: t.description || sm.description || "",
                type: t.type || "Feature",
                status: t.status || "Pending",
                linkId: t.linkId || "",
                taskTime: t.taskTime || t.totalHours || t.estimatedHours || "",
                totalHours: t.totalHours || t.taskTime || "",
                estimatedHours: t.estimatedHours || t.taskTime || "",
                timeType: t.timeType || sm.timeType || "Hours",
                requireCompletionLink: t.requireCompletionLink || "No",
                taskGroupId: t.taskGroupId || "",
                groupTitle: t.groupTitle || "",
                linkAdded: Boolean(t.linkAdded),
                taskImage: t.taskImage || (t.taskImages && t.taskImages[0]) || "",
                taskImages: t.taskImages || (t.taskImage ? [t.taskImage] : []),
                createdAt: t.createdAt ? new Date(t.createdAt).toISOString() : isoStr,
                creationDate: t.creationDate ? new Date(t.creationDate).toISOString() : isoStr,
                completionLink: t.completionLink || "",
                linkDescription: t.linkDescription || "",
                adminReviewStatus: t.adminReviewStatus || "",
                latestReviewLabel: t.latestReviewLabel || "",
                correctionCount: Number(t.correctionCount) || 0,
                updateCount: Number(t.updateCount) || 0,
                assignedToName: t.assignedToName || "",
                assignedToEmployeeId: t.assignedToEmployeeId || "",
                reviewHistory: Array.isArray(t.reviewHistory) ? t.reviewHistory : []
              };
            }),
          ...(() => {
            const mappedLogs = (sm.timeLogs || sm.logs || []).map(tl => ({
              id: tl._id || tl.id,
              developer: tl.employeeName || tl.developer || "",
              description: tl.description || tl.taskDetails || "",
              status: tl.status || "Pending",
              startTime: tl.startTime || tl.startingTime || "",
              endTime: tl.endTime || tl.endingTime || "",
              isRestarted: Boolean(tl.isRestarted),
              employeeId: tl.employeeId || "",
              employeeEmail: tl.employeeEmail || ""
            }));
            return { timeLogs: mappedLogs, logs: mappedLogs };
          })()
        }))
      };
    }),
    deadlineExtensions: (p.deadlineExtensions || []).map(ext => ({
      extendedFrom: ext.extendedFrom ? new Date(ext.extendedFrom).toISOString().split('T')[0] : "",
      extendedTo: ext.extendedTo ? new Date(ext.extendedTo).toISOString().split('T')[0] : "",
      reason: ext.reason || "",
      extendedAt: ext.extendedAt ? new Date(ext.extendedAt).toISOString() : "",
      addedHours: Number(ext.addedHours) || 0
    }))
  };
};

// Calculate total hours from start and end dates (8 working hours per day, excluding Sundays)
export const calculateTotalHoursFromDates = (startStr, endStr) => {
  if (!startStr || !endStr) return "";
  const [sy, sm, sd] = startStr.split('-').map(Number);
  const [ey, em, ed] = endStr.split('-').map(Number);
  if (!sy || !sm || !sd || !ey || !em || !ed) return "";

  const start = new Date(sy, sm - 1, sd);
  const end = new Date(ey, em - 1, ed);
  if (start > end) return "";

  let workingDays = 0;
  const curr = new Date(start);
  while (curr <= end) {
    if (curr.getDay() !== 0) { // Exclude Sundays
      workingDays++;
    }
    curr.setDate(curr.getDate() + 1);
  }
  const hours = workingDays * 8;
  return `${hours}`;
};

// Calculate End Date from Start Date and working days (excluding Sundays)
export const calculateEndDateFromWorkingDays = (startStrOrDate, workingDays) => {
  if (!startStrOrDate || !workingDays || workingDays <= 0) return "";
  let curr;
  if (typeof startStrOrDate === 'string') {
    const parts = startStrOrDate.split('T')[0].split('-').map(Number);
    if (parts.length === 3) {
      curr = new Date(parts[0], parts[1] - 1, parts[2]);
    } else {
      curr = new Date(startStrOrDate);
    }
  } else {
    curr = new Date(startStrOrDate);
  }
  if (isNaN(curr.getTime())) return "";

  let added = 0;
  while (added < workingDays) {
    if (curr.getDay() !== 0) { // Exclude Sundays
      added++;
      if (added >= workingDays) break;
    }
    curr.setDate(curr.getDate() + 1);
  }
  const yyyy = curr.getFullYear();
  const mm = String(curr.getMonth() + 1).padStart(2, '0');
  const dd = String(curr.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
};

// Calculate End Date from Start Date and total hours (8 working hours per day, excluding Sundays)
export const calculateEndDateFromStartAndHours = (startStrOrDate, totalHours) => {
  if (!startStrOrDate) return "";
  const rawH = parseFloat(String(totalHours).replace(/[^0-9.]/g, ''));
  if (isNaN(rawH) || rawH <= 0) return "";
  const workingDays = Math.ceil(rawH / 8);
  return calculateEndDateFromWorkingDays(startStrOrDate, workingDays);
};

// Calculate Extended End Date by adding additional working days to an existing end date (excluding Sundays)
export const calculateExtendedEndDate = (currentEndDateStr, additionalDays) => {
  if (!currentEndDateStr) return "";
  const numDays = parseFloat(additionalDays);
  if (isNaN(numDays) || numDays <= 0) return currentEndDateStr;

  let curr;
  if (typeof currentEndDateStr === 'string') {
    const parts = currentEndDateStr.split('T')[0].split('-').map(Number);
    if (parts.length === 3) {
      curr = new Date(parts[0], parts[1] - 1, parts[2]);
    } else {
      curr = new Date(currentEndDateStr);
    }
  } else {
    curr = new Date(currentEndDateStr);
  }
  if (isNaN(curr.getTime())) return currentEndDateStr;

  const totalDaysToAdd = Math.ceil(numDays);
  let added = 0;
  while (added < totalDaysToAdd) {
    curr.setDate(curr.getDate() + 1);
    if (curr.getDay() !== 0) { // Exclude Sundays
      added++;
    }
  }

  const yyyy = curr.getFullYear();
  const mm = String(curr.getMonth() + 1).padStart(2, '0');
  const dd = String(curr.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
};
// Validate Module Dates against Project Dates
export const validateModuleDates = (modStart, modEnd, projStart, projEnd) => {
  if (modStart && modEnd && modStart > modEnd) {
    return { valid: false, message: "Module Start Date cannot be after Module End Date." };
  }
  if (projStart && modStart && modStart < projStart) {
    return { valid: false, message: `Module Start Date (${modStart}) cannot be earlier than Project Start Date (${projStart}).` };
  }
  if (projEnd && modEnd && modEnd > projEnd) {
    return { valid: false, message: `Module End Date (${modEnd}) cannot be later than Project End Date (${projEnd}).` };
  }
  return { valid: true };
};
// Validate Submodule Dates against Module Dates
export const validateSubmoduleDates = (subStart, subEnd, modStart, modEnd) => {
  if (subStart && subEnd && subStart > subEnd) {
    return { valid: false, message: "Sub-Module Start Date cannot be after Sub-Module End Date." };
  }
  if (modStart && subStart && subStart < modStart) {
    return { valid: false, message: `Sub-Module Start Date (${subStart}) cannot be earlier than Module Start Date (${modStart}).` };
  }
  if (modEnd && subEnd && subEnd > modEnd) {
    return { valid: false, message: `Sub-Module End Date (${subEnd}) cannot be later than Module End Date (${modEnd}).` };
  }
  return { valid: true };
};

// Validate Module Hours against Project Working Hours (Cumulative Sum Check: SUM(Module Hours) <= Project Total Hours)
export const validateModuleHours = (modHoursStr, projStart, projEnd, existingModules = [], editingModuleId = null, projectTotalHours = null, timeType = "Hours based") => {
  const isMinutes = timeType === "Minutes based" || timeType === "Minutes";
  const modMins = tvParseTimeToMinutes(modHoursStr, timeType);
  if (modMins <= 0) {
    return { valid: false, message: `Please enter valid module total ${isMinutes ? "minutes" : "hours"}.` };
  }

  let projMins = 0;
  if (projectTotalHours !== null && projectTotalHours !== undefined && projectTotalHours !== "") {
    projMins = tvParseTimeToMinutes(projectTotalHours, "Hours");
  }
  if (projMins <= 0 && projStart && projEnd) {
    const calcStr = calculateTotalHoursFromDates(projStart, projEnd);
    projMins = tvParseTimeToMinutes(calcStr, "Hours");
  }

  if (projMins > 0) {
    const otherModulesMins = (existingModules || []).reduce((acc, m) => {
      const mId = m.id || m._id;
      if (editingModuleId && String(mId) === String(editingModuleId)) {
        return acc;
      }
      const isMin = m.timeType === "Minutes based" || (m.totalMin && !m.totalHours);
      const val = isMin ? m.totalMin : (m.totalHours || m.estimatedHours || 0);
      return acc + tvParseTimeToMinutes(val, isMin ? "Minutes" : "Hours");
    }, 0);

    const totalModMins = otherModulesMins + modMins;
    if (totalModMins > projMins + 0.001) {
      const remainingMins = Math.max(0, projMins - otherModulesMins);
      const totalDisplay = tvFormatMinutesToDisplay(totalModMins);
      const projDisplay = tvFormatMinutesToDisplay(projMins);
      const remDisplay = tvFormatMinutesToDisplay(remainingMins);

      return {
        valid: false,
        remainingMinutes: remainingMins,
        remaining: remainingMins / 60,
        projH: projMins / 60,
        totalModSum: totalModMins / 60,
        message: `Total estimated time of all modules (${totalDisplay}) cannot exceed project total time (${projDisplay}). Remaining available: ${remDisplay}. Please increase project time first.`
      };
    }
  }
  return { valid: true };
};

export const getSubmoduleHoursVal = (s) => {
  if (!s) return 0;
  const val = s.totalHours || s.estimatedHours || 0;
  return tvParseTimeToMinutes(val, s.timeType || "Hours") / 60;
};

// Validate Submodule Hours against Parent Module Hours (Cumulative Sum Check: SUM(Submodule Hours) <= Module Total Hours)
export const validateSubmoduleHours = (
  subHoursStr,
  modHoursStr,
  projStart,
  projEnd,
  existingSubmodules = [],
  editingSubmoduleId = null,
  subTimeType = "Hours",
  parentModMinStr = null,
  parentTimeType = "Hours based"
) => {
  const isParentMinutes = parentTimeType === "Minutes based" || Boolean(parentModMinStr && !modHoursStr);
  const isSubMinutes = subTimeType === "Minutes" || subTimeType === "Minutes based";

  const subMins = tvParseTimeToMinutes(subHoursStr, subTimeType);
  if (subMins <= 0) {
    return { valid: false, message: `Please enter valid submodule total ${isSubMinutes ? "minutes" : "hours"}.` };
  }

  let parentMins = 0;
  if (isParentMinutes && parentModMinStr) {
    parentMins = tvParseTimeToMinutes(parentModMinStr, "Minutes");
  } else if (modHoursStr) {
    parentMins = tvParseTimeToMinutes(modHoursStr, "Hours");
  } else if (projStart && projEnd) {
    const calcStr = calculateTotalHoursFromDates(projStart, projEnd);
    parentMins = tvParseTimeToMinutes(calcStr, "Hours");
  }

  if (parentMins > 0) {
    const otherSubmodulesMins = (existingSubmodules || []).reduce((acc, s) => {
      const sId = s.id || s._id;
      if (editingSubmoduleId && String(sId) === String(editingSubmoduleId)) {
        return acc;
      }
      const sVal = s.totalHours || s.estimatedHours || 0;
      return acc + tvParseTimeToMinutes(sVal, s.timeType || "Hours");
    }, 0);

    const totalSubMins = otherSubmodulesMins + subMins;
    if (totalSubMins > parentMins + 0.001) {
      const remainingMins = Math.max(0, parentMins - otherSubmodulesMins);
      const totalDisplay = tvFormatMinutesToDisplay(totalSubMins);
      const parentDisplay = tvFormatMinutesToDisplay(parentMins);
      const remDisplay = tvFormatMinutesToDisplay(remainingMins);

      return {
        valid: false,
        remainingMinutes: remainingMins,
        remaining: remainingMins / 60,
        modH: parentMins / 60,
        totalSubSum: totalSubMins / 60,
        message: `Total estimated time of all submodules (${totalDisplay}) cannot exceed module total time (${parentDisplay}). Remaining available: ${remDisplay}. Please increase module time before adding/updating this submodule.`
      };
    }
  }
  return { valid: true };
};

// Validate Task Hours against Parent Submodule Hours (Cumulative Sum Check: SUM(Task Hours) <= Submodule Total Hours)
export const validateTaskHours = (
  taskTimeStr,
  subTotalHoursStr,
  existingTasks = [],
  editingTaskId = null,
  taskTimeType = "Hours",
  subTimeType = "Hours"
) => {
  const isTaskMinutes = taskTimeType === "Minutes" || taskTimeType === "Minutes based";
  const taskMins = tvParseTimeToMinutes(taskTimeStr, taskTimeType);
  if (taskMins <= 0) {
    return { valid: false, message: `Please enter valid task total ${isTaskMinutes ? "minutes" : "hours"}.` };
  }

  const subMins = tvParseTimeToMinutes(subTotalHoursStr, subTimeType);
  if (subMins > 0) {
    const otherTasksMins = (existingTasks || []).reduce((acc, t) => {
      const tId = t.id || t._id || t.taskId;
      if (editingTaskId && String(tId) === String(editingTaskId)) {
        return acc;
      }
      const tVal = t.taskTime || t.totalHours || t.estimatedHours || 0;
      return acc + tvParseTimeToMinutes(tVal, t.timeType || "Hours");
    }, 0);

    const totalTaskMins = otherTasksMins + taskMins;
    if (totalTaskMins > subMins + 0.001) {
      const remainingMins = Math.max(0, subMins - otherTasksMins);
      const totalDisplay = tvFormatMinutesToDisplay(totalTaskMins);
      const subDisplay = tvFormatMinutesToDisplay(subMins);
      const remDisplay = tvFormatMinutesToDisplay(remainingMins);

      return {
        valid: false,
        remainingMinutes: remainingMins,
        remainingHours: remainingMins / 60,
        subTotalMinutes: subMins,
        totalTasksMinutes: totalTaskMins,
        message: `Total estimated time of all tasks (${totalDisplay}) cannot exceed sub-module total time (${subDisplay}). Remaining available: ${remDisplay}. Please increase sub-module time before adding/updating this task.`
      };
    }
  }
  return { valid: true };
};

// Calculate Remaining Task Hours for a Submodule
export const calculateRemainingTaskHours = (
  subTotalHoursStr,
  tasks = [],
  editingTaskId = null,
  subTimeType = "Hours"
) => {
  const subMins = tvParseTimeToMinutes(subTotalHoursStr, subTimeType);
  const usedMins = (tasks || []).reduce((acc, t) => {
    const tId = t.id || t._id || t.taskId;
    if (editingTaskId && String(tId) === String(editingTaskId)) {
      return acc;
    }
    const tVal = t.taskTime || t.totalHours || t.estimatedHours || 0;
    return acc + tvParseTimeToMinutes(tVal, t.timeType || "Hours");
  }, 0);

  const remainingMins = Math.max(0, subMins - usedMins);
  return {
    subTotalHours: formatDecimalHoursToHHMM(subMins / 60),
    subTotalMinutes: subMins,
    usedHours: formatDecimalHoursToHHMM(usedMins / 60),
    usedMinutes: usedMins,
    remainingHours: formatDecimalHoursToHHMM(remainingMins / 60),
    remainingMinutes: remainingMins,
    displayTotal: tvFormatMinutesToDisplay(subMins),
    displayUsed: tvFormatMinutesToDisplay(usedMins),
    displayRemaining: tvFormatMinutesToDisplay(remainingMins)
  };
};

import {
  validateTimeInput as tvValidateTimeInput,
  parseTimeToMinutes as tvParseTimeToMinutes,
  formatMinutesToDisplay as tvFormatMinutesToDisplay,
  formatDisplayTime as tvFormatDisplayTime,
  calculateModuleChildAllocationMinutes as tvCalculateModuleChildAllocationMinutes,
  validateModuleTimeAgainstChildren as tvValidateModuleTimeAgainstChildren
} from "../utils/TimeValidation";

export const calculateModuleChildAllocationMinutes = tvCalculateModuleChildAllocationMinutes;
export const validateModuleTimeAgainstChildren = tvValidateModuleTimeAgainstChildren;

export const formatDecimalHoursToHHMM = (decimalHours) => {
  if (!decimalHours && decimalHours !== 0) return "0";
  const str = String(decimalHours).trim();
  const clean = str.replace(/[^0-9.]/g, '');
  if (!clean) return "0";
  const mins = tvParseTimeToMinutes(clean, 'Hours');
  if (mins <= 0) return "0";
  if (mins < 60) return `${mins} mins`;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  if (m === 0) return `${h}`;
  return `${h}.${String(m).padStart(2, '0')}`;
};

export const formatDisplayHours = (val, type) => {
  return tvFormatDisplayTime(val, type || 'Hours');
};

// Calculate Submodule Total Time from tasks seamlessly (handling Minutes and Hours)
export const calculateSubmoduleTimeFromTasks = (taskList = [], fallbackHours = "", fallbackTimeType = "Hours") => {
  if (!taskList || taskList.length === 0) {
    const raw = parseFloat(String(fallbackHours || 0).replace(/[^0-9.]/g, ''));
    if (isNaN(raw) || raw <= 0) {
      return {
        totalHours: "",
        estimatedHours: "",
        timeType: fallbackTimeType || "Hours",
        displayStr: "—",
        hoursVal: 0
      };
    }
    const isMins = fallbackTimeType === "Minutes" || fallbackTimeType === "Minutes based";
    const mins = tvParseTimeToMinutes(raw, fallbackTimeType);
    return {
      totalHours: isMins ? String(mins) : formatDecimalHoursToHHMM(mins / 60),
      estimatedHours: isMins ? String(mins) : formatDecimalHoursToHHMM(mins / 60),
      timeType: isMins ? "Minutes" : "Hours",
      displayStr: tvFormatMinutesToDisplay(mins),
      hoursVal: mins / 60
    };
  }

  let totalMinutes = 0;
  taskList.forEach((t) => {
    const raw = t.taskTime || t.totalHours || t.estimatedHours || 0;
    totalMinutes += tvParseTimeToMinutes(raw, t.timeType || "Hours");
  });

  if (totalMinutes <= 0) {
    return {
      totalHours: "0",
      estimatedHours: "0",
      timeType: "Hours",
      displayStr: "0 hrs",
      hoursVal: 0
    };
  }

  return {
    totalHours: totalMinutes < 60 ? String(totalMinutes) : formatDecimalHoursToHHMM(totalMinutes / 60),
    estimatedHours: totalMinutes < 60 ? String(totalMinutes) : formatDecimalHoursToHHMM(totalMinutes / 60),
    timeType: totalMinutes < 60 ? "Minutes" : "Hours",
    displayStr: tvFormatMinutesToDisplay(totalMinutes),
    hoursVal: totalMinutes / 60
  };
};

// Calculate Remaining Module Hours for a Project
export const calculateRemainingModuleHours = (projStartOrTotal, projEndOrStart, modulesOrEnd = [], editingModuleIdOrModules = null, projectTotalHoursOrId = null) => {
  let projStart = null;
  let projEnd = null;
  let modules = [];
  let editingModuleId = null;
  let projectTotalHours = null;

  if (Array.isArray(modulesOrEnd)) {
    // Signature: (projStart, projEnd, modules, editingModuleId, projectTotalHours)
    projStart = projStartOrTotal;
    projEnd = projEndOrStart;
    modules = modulesOrEnd;
    editingModuleId = editingModuleIdOrModules;
    projectTotalHours = projectTotalHoursOrId;
  } else if (Array.isArray(editingModuleIdOrModules)) {
    // Signature: (projectTotalHours, projStart, projEnd, modules, editingModuleId)
    projectTotalHours = projStartOrTotal;
    projStart = projEndOrStart;
    projEnd = modulesOrEnd;
    modules = editingModuleIdOrModules;
    editingModuleId = projectTotalHoursOrId;
  } else if (Array.isArray(projStartOrTotal)) {
    // Modules passed first
    modules = projStartOrTotal;
    projStart = projEndOrStart;
    projEnd = modulesOrEnd;
    editingModuleId = editingModuleIdOrModules;
    projectTotalHours = projectTotalHoursOrId;
  } else {
    modules = [];
    projStart = projStartOrTotal;
    projEnd = projEndOrStart;
    projectTotalHours = projectTotalHoursOrId;
  }

  const safeModules = Array.isArray(modules) ? modules : [];

  let projH = 0;
  if (projectTotalHours !== null && projectTotalHours !== undefined && projectTotalHours !== "") {
    projH = parseFloat(String(projectTotalHours).replace(/[^0-9.]/g, "")) || 0;
  }
  if (projH <= 0 && projStart && projEnd) {
    const calcStr = calculateTotalHoursFromDates(projStart, projEnd);
    projH = parseFloat(calcStr) || 0;
  }

  const usedHours = safeModules.reduce((acc, m) => {
    if (!m) return acc;
    const mId = m.id || m._id;
    if (editingModuleId && String(mId) === String(editingModuleId)) {
      return acc;
    }
    const isMin = m.timeType === "Minutes based" || (m.totalMin && !m.totalHours);
    if (isMin) {
      const minVal = parseFloat(String(m.totalMin || 0).replace(/[^0-9.]/g, ""));
      return acc + (isNaN(minVal) ? 0 : minVal / 60);
    }
    const h = parseFloat(String(m.totalHours || m.estimatedHours || 0).replace(/[^0-9.]/g, ""));
    return acc + (isNaN(h) ? 0 : h);
  }, 0);

  const formatTimeSnippet = (h) => {
    if (isNaN(h) || h <= 0) return "0 mins";
    const mins = Math.round(h * 60);
    return tvFormatMinutesToDisplay(mins);
  };

  const remaining = Math.max(0, projH - usedHours);

  return {
    projTotalHours: formatDecimalHoursToHHMM(projH),
    usedHours: formatDecimalHoursToHHMM(usedHours),
    remainingHours: formatDecimalHoursToHHMM(remaining),
    remainingMinutes: Math.round(remaining * 60),
    displayTotal: formatTimeSnippet(projH),
    displayRemaining: formatTimeSnippet(remaining)
  };
};

// Calculate Remaining Submodule Hours for a Module
export const calculateRemainingSubmoduleHours = (
  parentModHoursStr,
  projStart,
  projEnd,
  submodules = [],
  editingSubmoduleId = null,
  parentModMinStr = null,
  parentTimeType = "Hours based"
) => {
  const isParentMinutes = parentTimeType === "Minutes based" || Boolean(parentModMinStr && !parentModHoursStr);

  if (isParentMinutes) {
    let parentTotalMins = parseFloat(String(parentModMinStr || "").replace(/[^0-9.]/g, ""));
    if (isNaN(parentTotalMins) || parentTotalMins <= 0) {
      const h = parseFloat(String(parentModHoursStr || "").replace(/[^0-9.]/g, ""));
      if (!isNaN(h) && h > 0) parentTotalMins = h * 60;
    }

    const usedMinutes = (submodules || []).reduce((acc, s) => {
      const sId = s.id || s._id;
      if (editingSubmoduleId && String(sId) === String(editingSubmoduleId)) {
        return acc;
      }
      return acc + (getSubmoduleHoursVal(s) * 60);
    }, 0);

    const remainingMinutes = Math.max(0, parentTotalMins - usedMinutes);
    const roundedRemainingMins = Math.round(remainingMinutes);
    const roundedUsedMins = Math.round(usedMinutes);
    const roundedTotalMins = Math.round(parentTotalMins);

    return {
      moduleTotalHours: formatDecimalHoursToHHMM(parentTotalMins / 60),
      moduleTotalMinutes: roundedTotalMins,
      usedHours: formatDecimalHoursToHHMM(usedMinutes / 60),
      usedMinutes: roundedUsedMins,
      remainingHours: formatDecimalHoursToHHMM(remainingMinutes / 60),
      remainingMinutes: roundedRemainingMins,
      isMinutesBased: true,
      displayTotal: `${roundedTotalMins} mins`,
      displayRemaining: `${roundedRemainingMins} mins`
    };
  }

  let modH = parseFloat(String(parentModHoursStr || "").replace(/[^0-9.]/g, ""));
  if ((isNaN(modH) || modH <= 0) && projStart && projEnd) {
    const calcStr = calculateTotalHoursFromDates(projStart, projEnd);
    modH = parseFloat(calcStr) || 0;
  }

  const usedHours = (submodules || []).reduce((acc, s) => {
    const sId = s.id || s._id;
    if (editingSubmoduleId && String(sId) === String(editingSubmoduleId)) {
      return acc;
    }
    return acc + getSubmoduleHoursVal(s);
  }, 0);

  const remaining = Math.max(0, modH - usedHours);

  const formatSubSnippet = (h) => {
    if (isNaN(h) || h <= 0) return "0 hrs";
    if (h < 1) {
      return `${Math.round(h * 60)} mins`;
    }
    return `${formatDecimalHoursToHHMM(h)} hrs`;
  };

  return {
    moduleTotalHours: formatDecimalHoursToHHMM(modH),
    moduleTotalMinutes: Math.round(modH * 60),
    usedHours: formatDecimalHoursToHHMM(usedHours),
    usedMinutes: Math.round(usedHours * 60),
    remainingHours: formatDecimalHoursToHHMM(remaining),
    remainingMinutes: Math.round(remaining * 60),
    isMinutesBased: false,
    displayTotal: formatSubSnippet(modH),
    displayRemaining: formatSubSnippet(remaining)
  };
};

// Map frontend format to backend format
export const mapProjectToBackend = (p) => {
  if (!p) return null;

  let relativeImage = p.image || "";
  const backendBase = import.meta.env.VITE_IMAGE_URL || "http://localhost:5000";
  if (relativeImage && relativeImage.startsWith(backendBase)) {
    relativeImage = relativeImage.replace(backendBase, "");
  }

  return {
    projectName: p.name,
    projectType: p.type,
    projectCategory: p.projectCategory || "New Project",
    budget: p.budget,
    budgetWithoutGst: p.budgetWithoutGst,
    budgetWithGst: p.budgetWithGst,
    clientId: p.clientId || null,
    clientName: p.client || p.clientName || "",
    startDate: p.startDate || null,
    endDate: p.endDate || null,
    baseEstimatedHours: p.baseEstimatedHours || undefined,
    totalHours: p.totalHours || p.actualHours || "",
    actualHours: p.actualHours || p.totalHours || "",
    isDirectCompleted: Boolean(p.isDirectCompleted),
    projectStatus: p.status,
    alertNotificationsEnabled: p.alertNotificationsEnabled !== undefined ? p.alertNotificationsEnabled : true,
    projectImage: relativeImage,
    projectDescription: p.description,
    techStack: p.technologies,
    assignEmployee: p.employees,
    uploadFiles: p.documents !== undefined ? p.documents : p.uploadFiles,
    documents: p.documents !== undefined ? p.documents : p.uploadFiles,
    links: p.urls !== undefined ? p.urls : p.links,
    urls: p.urls !== undefined ? p.urls : p.links,
    deadlineExtensions: Array.isArray(p.deadlineExtensions) ? p.deadlineExtensions : undefined,
    modules: (p.modules || []).map(m => {
      const isMins = m.timeType === "Minutes based" || (Boolean(m.totalMin) && !m.totalHours) || /mins?|minutes?/i.test(String(m.totalHours || ''));
      const cleanH = isMins ? "" : String(m.totalHours || "").replace(/[^0-9.]/g, '').trim();
      const cleanM = isMins ? String(m.totalMin || m.totalHours || "").replace(/[^0-9]/g, '').trim() : undefined;
      return {
        _id: m.id && String(m.id).length === 24 ? m.id : undefined,
        moduleName: m.name,
        assignedEmployee: m.developer,
        employeeId: m.developerId || "",
        status: m.status || "Not Started",
        timeType: isMins ? "Minutes based" : (m.timeType || "Hours based"),
        startDate: m.startDate || null,
        endDate: m.endDate || null,
        totalHours: cleanH,
        totalMin: cleanM,
        createdAt: m.createdAt || undefined,
        creationDate: m.creationDate || m.createdAt || undefined,
      subModules: (m.submodules || []).map(sm => ({
        _id: sm.id && String(sm.id).length === 24 ? sm.id : undefined,
        subModule: sm.name,
        description: sm.description,
        assignedEmployee: sm.developer || "",
        employeeId: sm.developerId || "",
        timeType: sm.timeType || "Hours",
        startDate: sm.startDate || sm.estimatedStartDate || null,
        endDate: sm.endDate || sm.estimatedEndDate || null,
        totalHours: sm.totalHours || "",
        actualStartDate: sm.actualStartDate || null,
        actualEndDate: sm.actualEndDate || null,
        status: sm.status || "Not Started",
        linkId: sm.linkId || "",
        linkUrl: sm.linkUrl || "",
        requireCompletionLink: sm.requireCompletionLink || "No",
        linkAdded: Boolean(sm.linkAdded),
        taskImage: sm.taskImage || (sm.taskImages && sm.taskImages[0]) || undefined,
        taskImages: sm.taskImages && sm.taskImages.length > 0 ? sm.taskImages : (sm.taskImage ? [sm.taskImage] : undefined),
        createdAt: sm.createdAt || undefined,
        creationDate: sm.creationDate || sm.createdAt || undefined,
        tasks: (sm.tasks || []).map(t => {
          const rawId = t._id || t.id || t.taskId;
          const idStr = rawId ? String(rawId) : "";
          const tName = t.taskName || t.name || "";
          return {
            id: idStr,
            _id: idStr,
            taskId: idStr,
            name: tName,
            taskName: tName,
            description: t.description || sm.description || "",
            type: t.type || "Feature",
            status: t.status || "Pending",
            linkId: t.linkId || "",
            taskTime: t.taskTime || t.totalHours || t.estimatedHours || undefined,
            totalHours: t.totalHours || t.taskTime || undefined,
            estimatedHours: t.estimatedHours || t.taskTime || undefined,
            timeType: t.timeType || sm.timeType || "Hours",
            requireCompletionLink: t.requireCompletionLink || "No",
            taskGroupId: t.taskGroupId || "",
            groupTitle: t.groupTitle || "",
            linkAdded: Boolean(t.linkAdded),
            taskImage: t.taskImage || (t.taskImages && t.taskImages[0]) || undefined,
            taskImages: t.taskImages && t.taskImages.length > 0 ? t.taskImages : (t.taskImage ? [t.taskImage] : undefined),
            createdAt: t.createdAt || t.creationDate || undefined,
            creationDate: t.creationDate || t.createdAt || undefined,
            completionLink: t.completionLink || undefined,
            linkDescription: t.linkDescription || undefined,
            adminReviewStatus: t.adminReviewStatus || "",
            latestReviewLabel: t.latestReviewLabel || "",
            correctionCount: Number(t.correctionCount) || 0,
            updateCount: Number(t.updateCount) || 0,
            assignedToName: t.assignedToName || "",
            assignedToEmployeeId: t.assignedToEmployeeId || "",
            reviewHistory: Array.isArray(t.reviewHistory) ? t.reviewHistory : []
          };
        }),
        timeLogs: (sm.timeLogs || []).map(tl => {
          const rawId = tl._id || tl.id;
          const idStr = rawId ? String(rawId) : "";
          return {
            id: idStr,
            _id: idStr,
            employeeName: tl.developer || tl.employeeName || "",
            description: tl.description || tl.taskDetails || "",
            status: tl.status || "Pending",
            startTime: tl.startTime || tl.startingTime || null,
            endTime: tl.endTime || tl.endingTime || null,
            isRestarted: Boolean(tl.isRestarted),
            employeeId: tl.employeeId || "",
            employeeEmail: tl.employeeEmail || ""
          };
        })
      }))
    };
  }),
  deadlineExtensions: (p.deadlineExtensions || []).map(ext => ({
    extendedFrom: ext.extendedFrom || null,
    extendedTo: ext.extendedTo || null,
    reason: ext.reason || "",
    extendedAt: ext.extendedAt || new Date(),
    addedHours: Number(ext.addedHours) || 0
  })),
  baseEstimatedHours: p.baseEstimatedHours || undefined,
  employeeAccess: p.employeeAccess || undefined
  };
};

export const getProjects = async (params = {}) => {
  const response = await api.get('/projects', { params });
  return response.data;
};

export const getAdminProjectsTableList = async (params = {}) => {
  const response = await api.get('/projects/admin/table-list', { params });
  return response.data;
};

export const getCompletedProjects = async (params = {}) => {
  const response = await api.get('/projects/admin/completed-list', { params });
  return response.data;
};

export const getProjectById = async (id) => {
  const response = await api.get(`/projects/${id}`);
  return response.data;
};

// Dedicated lightweight module APIs
export const getProjectModules = async (projectId) => {
  const response = await api.get(`/projects/${projectId}/modules`);
  return response.data;
};

export const addProjectModule = async (projectId, moduleData) => {
  const response = await api.post(`/projects/${projectId}/modules`, moduleData);
  return response.data;
};

export const updateProjectModule = async (projectId, moduleId, moduleData) => {
  const response = await api.put(`/projects/${projectId}/modules/${moduleId}`, moduleData);
  return response.data;
};

export const deleteProjectModule = async (projectId, moduleId) => {
  const response = await api.delete(`/projects/${projectId}/modules/${moduleId}`);
  return response.data;
};

// Dedicated lightweight module details API (only specific module + essential project info)
export const getProjectModuleDetails = async (projectId, moduleId) => {
  const response = await api.get(`/projects/${projectId}/modules/${moduleId}/details`);
  return response.data;
};

// Dedicated module submodules update API (only updates submodules within the target module)
export const updateProjectModuleSubmodules = async (projectId, moduleId, data) => {
  const response = await api.put(`/projects/${projectId}/modules/${moduleId}/submodules`, data);
  return response.data;
};

// Dedicated lightweight submodule details API (only specific submodule, its tasks, and essential parent info)
export const getProjectSubmoduleDetails = async (projectId, moduleId, submoduleId) => {
  const response = await api.get(`/projects/${projectId}/modules/${moduleId}/submodules/${submoduleId}/details`);
  return response.data;
};

// Dedicated submodule tasks update API (only updates tasks within the target submodule)
export const updateSubmoduleTasks = async (projectId, moduleId, submoduleId, data) => {
  const response = await api.put(`/projects/${projectId}/modules/${moduleId}/submodules/${submoduleId}/tasks`, data);
  return response.data;
};

export const createProject = async (projectData) => {
  const response = await api.post('/projects', projectData);
  return response.data;
};

export const updateProject = async (id, projectData) => {
  const response = await api.put(`/projects/${id}`, projectData);
  return response.data;
};

export const deleteProject = async (id) => {
  const response = await api.delete(`/projects/${id}`);
  return response.data;
};

export const getEmployeeProjects = async (params = {}) => {
  const response = await api.get('/projects/employee/my-projects', { params });
  return response.data;
};

// Lightweight call: returns only project, module, and sub-module names + IDs for select inputs
export const getEmployeeProjectNames = async () => {
  const response = await api.get('/projects/employee/project-names');
  return response.data;
};

// Single call: returns projectName + only the employee's assigned modules
export const getMyWork = async (projectId) => {
  const response = await api.get(`/projects/${projectId}/employee/my-work`);
  return response.data;
};

// Atomic PATCH: update a single module's status only
export const updateMyModuleStatus = async (projectId, moduleId, status) => {
  const response = await api.patch(
    `/projects/${projectId}/employee/my-modules/${moduleId}/status`,
    { status }
  );
  return response.data;
};

// Atomic PATCH: update module details (e.g. moduleName / status)
export const updateMyModuleDetails = async (projectId, moduleId, payload) => {
  const response = await api.patch(
    `/projects/${projectId}/employee/my-modules/${moduleId}/status`,
    payload
  );
  return response.data;
};

export const mapSubmoduleToFrontend = (sm) => {
  if (!sm) return null;
  return {
    id: sm._id || sm.id,
    name: sm.subModule || sm.name || "",
    description: sm.description || "",
    timeType: sm.timeType || "Hours",
    totalHours: sm.totalHours || sm.estimatedHours || "",
    estimatedHours: sm.totalHours || sm.estimatedHours || "",
    startDate: sm.startDate ? new Date(sm.startDate).toISOString().split('T')[0] : "",
    endDate: sm.endDate ? new Date(sm.endDate).toISOString().split('T')[0] : "",
    estimatedStartDate: sm.startDate ? new Date(sm.startDate).toISOString().split('T')[0] : "",
    estimatedEndDate: sm.endDate ? new Date(sm.endDate).toISOString().split('T')[0] : "",
    developer: sm.assignedEmployee || sm.developer || "",
    developerId: sm.employeeId || sm.developerId || "",
    status: sm.status || "Not Started",
    linkId: sm.linkId || "",
    linkUrl: sm.linkUrl || "",
    requireCompletionLink: sm.requireCompletionLink || "No",
    linkAdded: Boolean(sm.linkAdded),
    completionLink: sm.completionLink || "",
    linkDescription: sm.linkDescription || "",
    taskImage: sm.taskImage || (sm.taskImages && sm.taskImages[0]) || "",
    taskImages: sm.taskImages || (sm.taskImage ? [sm.taskImage] : []),
    createdAt: sm.creationDate ? new Date(sm.creationDate).toISOString() : (sm.createdAt ? new Date(sm.createdAt).toISOString() : (sm.startDate ? new Date(sm.startDate).toISOString() : "")),
    creationDate: sm.creationDate ? new Date(sm.creationDate).toISOString() : (sm.createdAt ? new Date(sm.createdAt).toISOString() : (sm.startDate ? new Date(sm.startDate).toISOString() : "")),
    todoIsRead: sm.todoIsRead !== undefined ? sm.todoIsRead : false,
    tasks: (sm.tasks || []).map(t => ({
      id: t._id || t.id,
      _id: t._id || t.id,
      taskId: t.taskId || t._id || t.id,
      name: t.taskName || t.name || "",
      description: t.description || sm.description || "",
      type: t.type || "Feature",
      status: t.status || "Pending",
      linkId: t.linkId || "",
      taskTime: t.taskTime || t.totalHours || t.estimatedHours || "",
      totalHours: t.totalHours || t.taskTime || "",
      estimatedHours: t.estimatedHours || t.taskTime || "",
      timeType: t.timeType || sm.timeType || "Hours",
      requireCompletionLink: t.requireCompletionLink || "No",
      taskGroupId: t.taskGroupId || "",
      groupTitle: t.groupTitle || "",
      linkAdded: Boolean(t.linkAdded),
      taskImage: t.taskImage || (t.taskImages && t.taskImages[0]) || "",
      taskImages: t.taskImages || (t.taskImage ? [t.taskImage] : []),
      completionLink: t.completionLink || "",
      linkDescription: t.linkDescription || "",
      adminReviewStatus: t.adminReviewStatus || "",
      latestReviewLabel: t.latestReviewLabel || "",
      correctionCount: Number(t.correctionCount) || 0,
      updateCount: Number(t.updateCount) || 0,
      assignedToName: t.assignedToName || "",
      assignedToEmployeeId: t.assignedToEmployeeId || "",
      reviewHistory: Array.isArray(t.reviewHistory) ? t.reviewHistory : []
    })),
    ...(() => {
      const mappedLogs = (sm.timeLogs || sm.logs || []).map(tl => ({
        id: tl._id || tl.id,
        taskId: tl.taskId || null,
        developer: tl.employeeName || tl.developer || "",
        description: tl.description || tl.taskDetails || "",
        status: tl.status || "Pending",
        startTime: tl.startTime || tl.startingTime || "",
        endTime: tl.endTime || tl.endingTime || "",
        isRestarted: Boolean(tl.isRestarted),
        employeeId: tl.employeeId || "",
        employeeEmail: tl.employeeEmail || ""
      }));
      return { timeLogs: mappedLogs, logs: mappedLogs };
    })()
  };
};

// Fetch all submodules/details of a specific module
export const getModuleSubmodules = async (projectId, moduleId) => {
  const response = await api.get(`/projects/${projectId}/modules/${moduleId}`);
  if (response.data && response.data.success) {
    return {
      ...response.data,
      submodules: (response.data.subModules || []).map(mapSubmoduleToFrontend)
    };
  }
  return response.data;
};

// Fetch a single submodule's data directly
export const getSubmoduleWork = async (projectId, moduleId, submoduleId) => {
  const response = await api.get(`/projects/${projectId}/modules/${moduleId}/submodules/${submoduleId}`);
  if (response.data && response.data.success && response.data.submodule) {
    return {
      ...response.data,
      submodule: mapSubmoduleToFrontend(response.data.submodule)
    };
  }
  return response.data;
};

// Atomic PATCH: update specific fields on a submodule
export const updateSubmoduleWork = async (
  projectId,
  moduleId,
  submoduleId,
  updates
) => {
  const payload = {};

  // Sub-module basic details
  if (updates.name !== undefined) {
    payload.name = updates.name;
  }

  if (updates.subModule !== undefined) {
    payload.subModule = updates.subModule;
  }

  if (updates.description !== undefined) {
    payload.description = updates.description;
  }

  if (updates.startDate !== undefined) {
    payload.startDate = updates.startDate;
  }

  if (updates.endDate !== undefined) {
    payload.endDate = updates.endDate;
  }

  // Work details
  if (updates.status !== undefined) {
    payload.status = updates.status;
  }

  if (updates.actualStartDate !== undefined) {
    payload.actualStartDate = updates.actualStartDate;
  }

  if (updates.actualEndDate !== undefined) {
    payload.actualEndDate = updates.actualEndDate;
  }

  if (updates.todoIsRead !== undefined) {
    payload.todoIsRead = updates.todoIsRead;
  }

  if (updates.linkId !== undefined) {
    payload.linkId = updates.linkId;
  }

  if (updates.linkUrl !== undefined) {
    payload.linkUrl = updates.linkUrl;
  }

  if (updates.linkAdded !== undefined) {
    payload.linkAdded = updates.linkAdded;
  }

  if (updates.requireCompletionLink !== undefined) {
    payload.requireCompletionLink = updates.requireCompletionLink;
  }

  if (updates.completionLink !== undefined) {
    payload.completionLink = updates.completionLink;
  }

  if (updates.linkDescription !== undefined) {
    payload.linkDescription = updates.linkDescription;
  }

  if (updates.taskImage !== undefined) {
    payload.taskImage = updates.taskImage;
  }

  if (updates.taskImages !== undefined) {
    payload.taskImages = updates.taskImages;
  }

  // Tasks
  if (updates.tasks !== undefined) {
    payload.tasks = (updates.tasks || []).map((t) => {
      const rawId = t.id || t._id || t.taskId;
      const validId = rawId && String(rawId).length === 24 ? String(rawId) : undefined;
      return {
        _id: validId,
        taskId: validId,
        taskName: t.name || t.taskName || "",
        description: t.description || "",
        type: t.type || "Feature",
        status: t.status || "Pending",
        linkId: t.linkId || "",
        requireCompletionLink: t.requireCompletionLink || "No",
        taskGroupId: t.taskGroupId || "",
        groupTitle: t.groupTitle || "",
        linkAdded: Boolean(t.linkAdded),
        completionLink: t.completionLink || "",
        linkDescription: t.linkDescription || "",
        taskImage: t.taskImage || (t.taskImages && t.taskImages[0]) || undefined,
        taskImages: t.taskImages && t.taskImages.length > 0 ? t.taskImages : (t.taskImage ? [t.taskImage] : undefined),
        taskTime: t.taskTime || t.totalHours || t.estimatedHours || undefined,
        totalHours: t.totalHours || t.taskTime || undefined,
        estimatedHours: t.estimatedHours || t.taskTime || undefined,
        timeType: t.timeType || undefined,
        adminReviewStatus: t.adminReviewStatus || "",
        latestReviewLabel: t.latestReviewLabel || "",
        correctionCount: Number(t.correctionCount) || 0,
        updateCount: Number(t.updateCount) || 0,
        assignedToName: t.assignedToName || "",
        assignedToEmployeeId: t.assignedToEmployeeId || "",
        reviewHistory: Array.isArray(t.reviewHistory) ? t.reviewHistory : []
      };
    });
  }

  // Time logs
  if (
    updates.logs !== undefined ||
    updates.timeLogs !== undefined
  ) {
    const list = updates.logs || updates.timeLogs || [];

    payload.timeLogs = list.map((tl) => ({
      _id:
        tl._id && String(tl._id).length === 24
          ? tl._id
          : tl.id && String(tl.id).length === 24
            ? tl.id
            : undefined,

      employeeId: tl.employeeId || undefined,

      employeeName:
        tl.developer ||
        tl.employeeName ||
        "",

      description:
        tl.description ||
        tl.taskDetails ||
        "",

      status: tl.status || "Pending",

      startTime:
        tl.startTime ||
        tl.startingTime ||
        null,

      endTime:
        tl.endTime ||
        tl.endingTime ||
        null,

      isRestarted: Boolean(tl.isRestarted),

      taskId: tl.taskId || undefined,
    }));
  }

  console.log("Final PATCH payload:", payload);

  const response = await api.patch(
    `/projects/${projectId}/modules/${moduleId}/submodules/${submoduleId}`,
    payload
  );

  return response.data;
};

export const getEmployeeDashboard = async (filterType = 'My') => {
  const response = await api.get(`/projects/employee/dashboard?filterType=${filterType}`);
  return response.data;
};

export const getEmployeeDashboardCompletedProjects = async (filterType = 'My') => {
  const response = await api.get(`/projects/employee/dashboard/completed?filterType=${filterType}`);
  return response.data;
};

export const addModuleByEmployee = async (projectId, moduleName, subModules = [], moduleData = {}) => {
  const response = await api.post(`/projects/${projectId}/modules`, { moduleName, subModules, ...moduleData });
  return response.data;
};

export const addSubmoduleByEmployee = async (projectId, moduleId, data) => {
  const response = await api.post(`/projects/${projectId}/modules/${moduleId}/submodules`, data);
  return response.data;
};

export const addTaskByEmployee = async (projectId, moduleId, submoduleId, data) => {
  const response = await api.post(`/projects/${projectId}/modules/${moduleId}/submodules/${submoduleId}/tasks`, data);
  return response.data;
};

export const deleteModuleByEmployee = async (projectId, moduleId) => {
  const response = await api.delete(`/projects/${projectId}/modules/${moduleId}`);
  return response.data;
};

export const deleteSubmoduleByEmployee = async (projectId, moduleId, submoduleId) => {
  const response = await api.delete(`/projects/${projectId}/modules/${moduleId}/submodules/${submoduleId}`);
  return response.data;
};

export const deleteTaskByEmployee = async (projectId, moduleId, submoduleId, taskId) => {
  const response = await api.delete(`/projects/${projectId}/modules/${moduleId}/submodules/${submoduleId}/tasks/${taskId}`);
  return response.data;
};

/**
 * Import sub-modules + timesheet logs from a parsed Excel payload.
 * payload: Array<{ submoduleName, status, timeLogs: Array<{ date, description, startTime, endTime, status }> }>
 */
export const importSubmodulesExcel = async (projectId, moduleId, payload) => {
  const response = await api.post(
    `/projects/${projectId}/employee/modules/${moduleId}/import-excel`,
    { rows: payload }
  );
  return response.data;
};

/**
 * Export sub-modules + timesheet logs for a module.
 * Returns { success, moduleName, rows: [...] } — the caller builds the Excel file.
 */
export const exportSubmodulesExcel = async (projectId, moduleId) => {
  const response = await api.get(
    `/projects/${projectId}/employee/modules/${moduleId}/export-excel`
  );
  return response.data;
};

export const updateProjectEmployeeAccess = async (projectId, employeeAccessData) => {
  const response = await api.put(`/projects/${projectId}/employee-access`, { employeeAccess: employeeAccessData });
  return response.data;
};

export const getProjectEmployeeUpdates = async (projectId) => {
  const response = await api.get(`/projects/${projectId}/employee-updates`);
  return response.data;
};

export const markProjectUpdatesRead = async (projectId, employeeId = null) => {
  const response = await api.put(`/projects/${projectId}/mark-updates-read`, { employeeId });
  return response.data;
};

export const startSubmoduleWork = async (projectId, moduleId, submoduleId) => {
  try {
    const response = await api.post(
      `/projects/${projectId}/modules/${moduleId}/submodules/${submoduleId}/start-work`
    );
    return response.data;
  } catch (error) {
    return error.response?.data || { success: false, message: error.message };
  }
};

export const updateProjectLiveChecklist = async (projectId, data) => {
  try {
    const response = await api.put(`/projects/${projectId}/live-checklist`, data);
    return {
      success: true,
      message: response.data?.message || "Live launch checklist updated successfully",
      project: response.data?.project ? mapProjectToFrontend(response.data.project) : null
    };
  } catch (error) {
    console.error("updateProjectLiveChecklist API error:", error);
    return {
      success: false,
      message: error.response?.data?.message || "Failed to update live launch checklist"
    };
  }
};

export const startLiveLaunchWork = async (projectId) => {
  try {
    const response = await api.post(`/projects/${projectId}/live-launch/start`);
    return {
      success: true,
      message: response.data?.message || "Live launch work started successfully",
      project: response.data?.project ? mapProjectToFrontend(response.data.project) : null,
      activeLog: response.data?.activeLog
    };
  } catch (error) {
    console.error("startLiveLaunchWork API error:", error);
    return {
      success: false,
      alreadyRunning: Boolean(error.response?.data?.alreadyRunning),
      runningTaskTitle: error.response?.data?.runningTaskTitle,
      message: error.response?.data?.message || "Failed to start live launch work"
    };
  }
};

export const stopLiveLaunchWork = async (projectId, data = {}) => {
  try {
    const response = await api.post(`/projects/${projectId}/live-launch/stop`, data);
    return {
      success: true,
      message: response.data?.message || "Live launch work stopped successfully",
      project: response.data?.project ? mapProjectToFrontend(response.data.project) : null
    };
  } catch (error) {
    console.error("stopLiveLaunchWork API error:", error);
    return {
      success: false,
      message: error.response?.data?.message || "Failed to stop live launch work"
    };
  }
};

export const startProjectReview = async (projectId) => {
  try {
    const response = await api.post(`/projects/${projectId}/review/start`);
    return {
      success: true,
      message: response.data?.message || "Project review started successfully",
      project: response.data?.project ? mapProjectToFrontend(response.data.project) : null,
      activeLog: response.data?.activeLog
    };
  } catch (error) {
    console.error("startProjectReview API error:", error);
    return {
      success: false,
      alreadyRunning: Boolean(error.response?.data?.alreadyRunning),
      runningTaskTitle: error.response?.data?.runningTaskTitle,
      message: error.response?.data?.message || "Failed to start project review"
    };
  }
};

export const stopProjectReview = async (projectId, data = {}) => {
  try {
    const response = await api.post(`/projects/${projectId}/review/stop`, data);
    return {
      success: true,
      message: response.data?.message || "Project review stopped successfully",
      project: response.data?.project ? mapProjectToFrontend(response.data.project) : null
    };
  } catch (error) {
    console.error("stopProjectReview API error:", error);
    return {
      success: false,
      message: error.response?.data?.message || "Failed to stop project review"
    };
  }
};

export const uploadTaskImage = async (fileOrFormData) => {
  let data;
  let headers = {};
  if (fileOrFormData instanceof FormData) {
    data = fileOrFormData;
    headers['Content-Type'] = 'multipart/form-data';
  } else if (fileOrFormData instanceof File || fileOrFormData instanceof Blob) {
    data = new FormData();
    data.append('image', fileOrFormData);
    headers['Content-Type'] = 'multipart/form-data';
  } else if (typeof fileOrFormData === 'string') {
    data = { imageBase64: fileOrFormData };
  } else {
    data = fileOrFormData;
  }
  const response = await api.post('/projects/upload-task-image', data, { headers });
  return response.data;
};

export const getProjectCredentials = async (projectId) => {
  const response = await api.get(`/projects/${projectId}/credentials`);
  return response.data;
};

export const addProjectCredential = async (projectId, credentialData) => {
  const response = await api.post(`/projects/${projectId}/credentials`, credentialData);
  return response.data;
};

export const updateProjectCredential = async (projectId, credentialId, credentialData) => {
  const response = await api.put(`/projects/${projectId}/credentials/${credentialId}`, credentialData);
  return response.data;
};

export const deleteProjectCredential = async (projectId, credentialId) => {
  const response = await api.delete(`/projects/${projectId}/credentials/${credentialId}`);
  return response.data;
};

export const updateTaskAdminReview = async (projectId, moduleId, submoduleId, taskId, reviewData) => {
  const response = await api.patch(
    `/projects/${projectId}/modules/${moduleId}/submodules/${submoduleId}/tasks/${taskId}/admin-review`,
    reviewData
  );
  return response.data;
};

export const getProjectReviewCounts = async (projectId) => {
  const response = await api.get(`/projects/${projectId}/review-counts`);
  return response.data;
};

