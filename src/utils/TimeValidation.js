/**
 * TimeValidation.js
 * 
 * Centralized Time Validation, Parsing, and Display Formatting Utility
 * for Projects, Modules, Sub-Modules, and Tasks.
 * 
 * Rules:
 * 1. Hours ('h') mode:
 *    - Allowed: Whole numbers (1, 2, 3, 4, 8, etc.) and composite H.MM (e.g. 5.30 for 5h 30m, 1.15 for 1h 15m).
 *    - Disallowed: 0.x decimal hours (e.g., 0.3, 0.5, 0.30). Users must switch to Minutes ('m') mode for < 1 hr.
 *    - Disallowed: Minute parts >= 60 (e.g. 1.75, 5.90).
 * 2. Minutes ('m') mode:
 *    - Allowed: Positive integers (e.g., 15, 30, 45, 90).
 * 3. Display Format across all UI badges:
 *    - Under 60 mins: Strictly displayed as "X mins" (e.g. "30 mins", "45 mins"). NEVER "0.5 hrs" or "0.30 hrs".
 *    - 60 mins or more: Displayed as "H.MM hrs" (e.g. "5.30 hrs", "1.30 hrs") or "H hrs" (e.g. "8 hrs").
 */

/**
 * Validates a user input in either Hours ('Hours' / 'h') or Minutes ('Minutes' / 'm') mode.
 * @param {string|number} value - The input value string/number.
 * @param {string} unit - 'Hours' | 'Minutes' | 'h' | 'm'
 * @returns {{ isValid: boolean, error: string|null, minutes: number, formattedDisplay: string }}
 */
export const validateTimeInput = (value, unit = 'Hours') => {
  if (value === undefined || value === null || String(value).trim() === '') {
    return {
      isValid: false,
      error: 'Time value is required.',
      minutes: 0,
      formattedDisplay: ''
    };
  }

  const strVal = String(value).trim();
  const isHours = unit === 'Hours' || unit === 'h' || unit === 'Hours based';

  if (isHours) {
    // Check for leading 0.x (disallowed in Hours mode)
    if (/^0\./.test(strVal) || parseFloat(strVal) < 1) {
      const parsedNum = parseFloat(strVal);
      if (!isNaN(parsedNum) && parsedNum > 0) {
        const suggestedMins = Math.round(parsedNum * 60);
        return {
          isValid: false,
          error: `For time under 1 hour, switch to Minutes (m) mode and enter ${suggestedMins > 0 ? suggestedMins : 30} mins. Decimal values starting with 0 (like ${strVal}) are not allowed in Hours mode.`,
          minutes: 0,
          formattedDisplay: ''
        };
      }
      return {
        isValid: false,
        error: 'Please enter a valid time of 1 hour or more, or switch to Minutes (m) mode for durations under 1 hour.',
        minutes: 0,
        formattedDisplay: ''
      };
    }

    // Check if input is a valid number format
    if (!/^\d+(\.\d{1,2})?$/.test(strVal)) {
      return {
        isValid: false,
        error: 'Please enter a valid number (e.g. 2, 4, 8) or hour.minutes format (e.g. 5.30 for 5h 30m).',
        minutes: 0,
        formattedDisplay: ''
      };
    }

    if (strVal.includes('.')) {
      const parts = strVal.split('.');
      const hoursPart = parseInt(parts[0], 10);
      let minutesPartStr = parts[1];
      if (minutesPartStr.length === 1) {
        minutesPartStr = `${minutesPartStr}0`; // '5.3' -> '5.30'
      }
      const minutesPart = parseInt(minutesPartStr, 10);

      if (minutesPart >= 60) {
        return {
          isValid: false,
          error: `Minute part (.${parts[1]}) cannot be 60 or more. Use .00 to .59 for minutes (e.g. ${hoursPart}.30 for ${hoursPart} hrs 30 mins).`,
          minutes: 0,
          formattedDisplay: ''
        };
      }

      const totalMinutes = (hoursPart * 60) + minutesPart;
      if (totalMinutes <= 0) {
        return {
          isValid: false,
          error: 'Time must be greater than 0.',
          minutes: 0,
          formattedDisplay: ''
        };
      }

      return {
        isValid: true,
        error: null,
        minutes: totalMinutes,
        formattedDisplay: formatMinutesToDisplay(totalMinutes)
      };
    } else {
      const hours = parseInt(strVal, 10);
      if (isNaN(hours) || hours <= 0) {
        return {
          isValid: false,
          error: 'Hours must be a positive number greater than 0.',
          minutes: 0,
          formattedDisplay: ''
        };
      }

      const totalMinutes = hours * 60;
      return {
        isValid: true,
        error: null,
        minutes: totalMinutes,
        formattedDisplay: `${hours} hrs`
      };
    }
  } else {
    // Minutes Mode
    if (!/^\d+$/.test(strVal)) {
      return {
        isValid: false,
        error: 'Please enter a whole number for minutes (e.g., 15, 30, 45, 90).',
        minutes: 0,
        formattedDisplay: ''
      };
    }

    const mins = parseInt(strVal, 10);
    if (isNaN(mins) || mins <= 0) {
      return {
        isValid: false,
        error: 'Minutes must be greater than 0.',
        minutes: 0,
        formattedDisplay: ''
      };
    }

    return {
      isValid: true,
      error: null,
      minutes: mins,
      formattedDisplay: formatMinutesToDisplay(mins)
    };
  }
};

/**
 * Parses any time string or number into clean total minutes.
 * Handles composite formats (5.30 -> 330m), legacy decimals (0.5 -> 30m), and minutes strings ("45 mins").
 * @param {string|number} val - Time value.
 * @param {string} unit - 'Hours' | 'Minutes' | 'h' | 'm'
 * @returns {number} Total minutes.
 */
export const parseTimeToMinutes = (val, unit = 'Hours') => {
  if (val === undefined || val === null || String(val).trim() === '') return 0;
  const str = String(val).trim();

  // If string explicitly indicates "min" or "mins"
  if (/mins?|minutes?/i.test(str)) {
    const num = parseFloat(str.replace(/[^0-9.]/g, ''));
    return isNaN(num) || num <= 0 ? 0 : Math.round(num);
  }

  const isExplicitHours = /hrs?|hours?/i.test(str);
  const cleanStr = str.replace(/[^0-9.]/g, '');
  if (!cleanStr) return 0;

  const isMinutes = (unit === 'Minutes' || unit === 'm' || unit === 'Minutes based') && !isExplicitHours;

  if (isMinutes) {
    const mins = parseFloat(cleanStr);
    return isNaN(mins) || mins <= 0 ? 0 : Math.round(mins);
  }

  // Hours mode parsing
  if (cleanStr.includes('.')) {
    const parts = cleanStr.split('.');
    const integerPart = parseInt(parts[0], 10) || 0;
    const decimalPartStr = parts[1] || '';

    // If integerPart is 0 (legacy decimal like 0.5 or 0.30)
    if (integerPart === 0) {
      const decVal = parseFloat(cleanStr);
      return isNaN(decVal) || decVal <= 0 ? 0 : Math.round(decVal * 60);
    }

    // Composite format H.MM (e.g. 5.30 -> 5h 30m)
    let minPart = 0;
    if (decimalPartStr.length === 1) {
      if (decimalPartStr === '5') {
        minPart = 30; // 0.5, 1.5, 2.5 etc. universally means half an hour (30 mins), not 50 mins
      } else {
        minPart = parseInt(decimalPartStr, 10) * 10;
      }
     } else {
      minPart = parseInt(decimalPartStr.substring(0, 2), 10);
    }

    // If minPart is 60 or more (e.g. 1.75 legacy decimal), convert as decimal ratio
    if (minPart >= 60) {
      const rawDec = parseFloat(cleanStr);
      return Math.round(rawDec * 60);
    }

    return (integerPart * 60) + minPart;
  }

  const hours = parseFloat(cleanStr);
  return isNaN(hours) || hours <= 0 ? 0 : Math.round(hours * 60);
};

/**
 * Formats total minutes into strict standardized display string:
 * - < 60 mins -> "X mins" (e.g., "30 mins", "45 mins")
 * - >= 60 mins -> "H.MM hrs" (e.g., "5.30 hrs", "1.30 hrs") or "H hrs" (e.g., "8 hrs")
 * @param {number} totalMinutes
 * @returns {string}
 */
export const formatMinutesToDisplay = (totalMinutes) => {
  const mins = Math.round(parseFloat(totalMinutes) || 0);
  if (mins <= 0) return '0 mins';

  if (mins < 60) {
    return `${mins} mins`;
  }

  const h = Math.floor(mins / 60);
  const remainingM = mins % 60;

  if (remainingM === 0) {
    return `${h} hrs`;
  }

  return `${h}.${String(remainingM).padStart(2, '0')} hrs`;
};

/**
 * Universal safe display formatter for any stored project/module/task time string or number.
 * Ensures that 0.x decimal hours are NEVER shown and are converted to "X mins".
 * @param {string|number} val
 * @param {string} fallbackUnit - 'Hours' | 'Minutes'
 * @returns {string} Formatted display string.
 */
export const formatDisplayTime = (val, fallbackUnit = 'Hours') => {
  if (val === undefined || val === null || String(val).trim() === '' || String(val).trim() === '—') {
    return '—';
  }
  const mins = parseTimeToMinutes(val, fallbackUnit);
  if (mins <= 0) return '0 mins';
  return formatMinutesToDisplay(mins);
};

/**
 * Formats decimal hours into clean H.MM format (>= 1 hr) or X mins (< 1 hr).
 * Drop-in replacement for legacy formatDecimalHoursToHHMM.
 * @param {string|number} decimalHours
 * @returns {string}
 */
export const formatDecimalHoursToHHMM = (decimalHours) => {
  if (!decimalHours && decimalHours !== 0) return '0';
  const str = String(decimalHours).trim();
  const clean = str.replace(/[^0-9.]/g, '');
  if (!clean) return '0';

  const mins = parseTimeToMinutes(clean, 'Hours');
  if (mins <= 0) return '0';
  if (mins < 60) {
    return `${mins} mins`;
  }
  const h = Math.floor(mins / 60);
  const remainingM = mins % 60;
  if (remainingM === 0) return `${h}`;
  return `${h}.${String(remainingM).padStart(2, '0')}`;
};

/**
 * Drop-in replacement for legacy formatDisplayHours.
 * @param {string|number} val
 * @param {string} type
 * @returns {string}
 */
export const formatDisplayHours = (val, type) => {
  return formatDisplayTime(val, type || 'Hours');
};

/**
 * Calculates remaining time given total available minutes and used minutes.
 * @param {number} totalMinutes
 * @param {number} usedMinutes
 * @returns {{ remainingMinutes: number, isDeficit: boolean, deficitMinutes: number, displayStr: string }}
 */
export const calculateRemainingTime = (totalMinutes, usedMinutes) => {
  const total = Math.max(0, Math.round(totalMinutes || 0));
  const used = Math.max(0, Math.round(usedMinutes || 0));
  const remaining = total - used;

  if (remaining < 0) {
    const deficit = Math.abs(remaining);
    return {
      remainingMinutes: 0,
      isDeficit: true,
      deficitMinutes: deficit,
      displayStr: `Over by ${formatMinutesToDisplay(deficit)}`
    };
  }

  return {
    remainingMinutes: remaining,
    isDeficit: false,
    deficitMinutes: 0,
    displayStr: formatMinutesToDisplay(remaining)
  };
};

/**
 * Calculates the total allocated child minutes for a module.
 * Takes into account all submodules and their tasks:
 * For each submodule, its allocated time is:
 *   Math.max(submoduleDeclaredMins, sumOfTaskMins)
 * Total module child allocation = SUM(effectiveSubmoduleMins)
 * @param {Object} moduleObj - The module object containing submodules/subModules.
 * @returns {number} Total allocated child time in minutes.
 */
export const calculateModuleChildAllocationMinutes = (moduleObj) => {
  if (!moduleObj) return 0;
  const submodules = moduleObj.submodules || moduleObj.subModules || [];
  if (!Array.isArray(submodules) || submodules.length === 0) {
    if (typeof moduleObj.childAllocationMinutes === 'number' && moduleObj.childAllocationMinutes > 0) {
      return moduleObj.childAllocationMinutes;
    }
    return 0;
  }

  let totalChildMins = 0;
  for (const sub of submodules) {
    if (!sub) continue;
    const isSubMin = sub.timeType === "Minutes based" || sub.timeType === "Minutes" || Boolean(sub.totalMin && !sub.totalHours);
    const subVal = isSubMin ? (sub.totalMin || sub.totalHours || sub.estimatedHours || 0) : (sub.totalHours || sub.estimatedHours || 0);
    const subDeclaredMins = parseTimeToMinutes(subVal, isSubMin ? "Minutes" : (sub.timeType || "Hours"));

    let tasksMins = 0;
    const tasks = sub.tasks || [];
    if (Array.isArray(tasks) && tasks.length > 0) {
      for (const t of tasks) {
        if (!t) continue;
        const isTaskMin = t.timeType === "Minutes based" || t.timeType === "Minutes";
        const tVal = t.taskTime || t.totalHours || t.estimatedHours || 0;
        tasksMins += parseTimeToMinutes(tVal, isTaskMin ? "Minutes" : (t.timeType || "Hours"));
      }
    }

    const effectiveSubMins = Math.max(subDeclaredMins, tasksMins);
    totalChildMins += effectiveSubMins;
  }

  return totalChildMins;
};

/**
 * Validates whether new module time is greater than or equal to existing child allocation.
 * @param {string|number} newTimeVal - New module time value.
 * @param {string} timeType - 'Hours based' | 'Minutes based' | 'Hours' | 'Minutes'
 * @param {Object} moduleObj - Module object with existing submodules/tasks.
 * @returns {{ isValid: boolean, error: string|null, childAllocationMinutes: number, moduleMinutes: number, remainingMinutes: number }}
 */
export const validateModuleTimeAgainstChildren = (newTimeVal, timeType = "Hours based", moduleObj) => {
  if (!moduleObj) {
    const modMins = parseTimeToMinutes(newTimeVal, timeType);
    return { isValid: true, error: null, childAllocationMinutes: 0, moduleMinutes: modMins, remainingMinutes: modMins };
  }

  const childAllocationMinutes = calculateModuleChildAllocationMinutes(moduleObj);
  const moduleMinutes = parseTimeToMinutes(newTimeVal, timeType);

  if (childAllocationMinutes <= 0) {
    return { isValid: true, error: null, childAllocationMinutes: 0, moduleMinutes, remainingMinutes: moduleMinutes };
  }

  if (moduleMinutes < childAllocationMinutes - 0.001) {
    const childDisplay = formatMinutesToDisplay(childAllocationMinutes);
    return {
      isValid: false,
      error: `Module time cannot be less than the existing submodule/task  allocation of ${childDisplay}.`,
      childAllocationMinutes,
      moduleMinutes,
      remainingMinutes: moduleMinutes - childAllocationMinutes
    };
  }

  return {
    isValid: true,
    error: null,
    childAllocationMinutes,
    moduleMinutes,
    remainingMinutes: moduleMinutes - childAllocationMinutes
  };
};

export default {
  validateTimeInput,
  parseTimeToMinutes,
  formatMinutesToDisplay,
  formatDisplayTime,
  formatDecimalHoursToHHMM,
  formatDisplayHours,
  calculateRemainingTime,
  calculateModuleChildAllocationMinutes,
  validateModuleTimeAgainstChildren
};
