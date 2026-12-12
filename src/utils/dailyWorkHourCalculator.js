/**
 * Daily Task Work-Hour Calculation Utility
 *
 * Implements the standard daily task work-hour and break-hour calculation flow.
 * - Extracts Start Time and End Time for each task
 * - Derives Duration = End Time - Start Time in minutes
 * - Identifies WORK vs. BREAK tasks
 * - Excludes BREAK duration from Work Hours and from task counts
 * - Calculates Total Work Hours, Break Hours, Completed Hours, Pending Hours
 * - Calculates Completed Task Count, Pending Task Count, and Total Work Task Count
 * - Formats results as "X Hr Y Min" (e.g., "3 Hr 15 Min", "8 Hrs", "1 Hr", "15 Min")
 */

/**
 * Parse any time representation (12-hour AM/PM string, 24-hour HH:MM string, ISO string, or Date)
 * into the total number of minutes from midnight (0 to 1439).
 * Returns null if the string cannot be parsed or is invalid.
 *
 * @param {string|Date|null|undefined} timeInput
 * @returns {number|null}
 */
export const parseTimeToMinutes = (timeInput) => {
    if (!timeInput) return null;

    if (timeInput instanceof Date) {
        if (isNaN(timeInput.getTime())) return null;
        return timeInput.getHours() * 60 + timeInput.getMinutes();
    }

    if (typeof timeInput !== 'string') return null;
    const cleanStr = timeInput.trim();
    if (!cleanStr) return null;

    // Check for ISO Date string or string with 'T' or YYYY-MM-DD
    if (cleanStr.includes('T') || /^\d{4}-\d{2}-\d{2}/.test(cleanStr)) {
        try {
            const d = new Date(cleanStr);
            if (!isNaN(d.getTime())) {
                const istStr = d.toLocaleTimeString('en-GB', {
                    hour: '2-digit',
                    minute: '2-digit',
                    hour12: false,
                    timeZone: 'Asia/Kolkata'
                });
                const [h, m] = istStr.split(':').map(Number);
                if (!isNaN(h) && !isNaN(m)) {
                    return h * 60 + m;
                }
            }
        } catch (_) {
            // Fall through to regex matching
        }
    }

    // Check 12-hour format: "09:30 AM", "9:30am", "12:00 PM", "9 AM"
    const match12 = cleanStr.match(/^(\d{1,2})(?::(\d{1,2}))?(?::(\d{1,2}))?\s*(AM|PM)$/i);
    if (match12) {
        let hours = parseInt(match12[1], 10);
        let minutes = match12[2] !== undefined ? parseInt(match12[2], 10) : 0;
        const ampm = match12[4].toUpperCase();

        if (hours < 1 || hours > 12) return null;
        if (minutes < 0 || minutes > 59) return null;

        if (ampm === 'PM' && hours < 12) hours += 12;
        if (ampm === 'AM' && hours === 12) hours = 0;

        return hours * 60 + minutes;
    }

    // Check 24-hour format: "09:30", "14:15", "9:30", "09:30:00"
    const match24 = cleanStr.match(/^(\d{1,2}):(\d{1,2})(?::\d{1,2})?$/);
    if (match24) {
        let hours = parseInt(match24[1], 10);
        let minutes = parseInt(match24[2], 10);

        if (hours < 0 || hours > 23) return null;
        if (minutes < 0 || minutes > 59) return null;

        return hours * 60 + minutes;
    }

    return null;
};

/**
 * Calculate task duration in minutes from Start Time and End Time.
 * Validation:
 * - Start Time and End Time are both required.
 * - End Time cannot be before Start Time.
 * - Returns integer duration in minutes (>= 0).
 *
 * @param {string|Date} startTime
 * @param {string|Date} endTime
 * @returns {number} duration in minutes
 */
export const calculateTaskDurationMinutes = (startTime, endTime) => {
    if (!startTime || !endTime) return 0;

    const startMin = parseTimeToMinutes(startTime);
    const endMin = parseTimeToMinutes(endTime);

    if (startMin === null || endMin === null) return 0;
    if (endMin < startMin) return 0; // End time cannot be before start time

    return endMin - startMin;
};

/**
 * Identify if a task entry is a BREAK task.
 * Supports explicit types, project names, and common break keywords (Lunch Break, Tea Break, Personal Break, etc.)
 *
 * @param {object} task
 * @returns {boolean}
 */
export const isBreakTask = (task) => {
    if (!task) return false;

    // 0. If it has a projectId, moduleId, or subModuleId, it is a project work task
    if (task.projectId || task.project_id || task.moduleId || task.subModuleId) {
        return false;
    }

    // 1. Explicit type / taskType / isBreak property
    const typeStr = String(task.taskType || task.type || task.entryType || '').trim().toUpperCase();
    if (typeStr === 'WORKING' || typeStr === 'NO_TASK' || typeStr === 'NOT_WORKING' || typeStr === 'PERMISSION') {
        return false;
    }
    if (typeStr === 'BREAK') return true;
    if (task.isBreak === true || task.isBreakTask === true) return true;

    // 2. Project name or custom project indicates break
    const proj = String(task.project || task.projectName || task.customProjectName || '').trim().toLowerCase();
    if (proj === 'break' || proj === 'lunch break' || proj === 'tea break') {
        return true;
    }

    // 3. Task description / task details / task name (exact matches, not substrings of full sentences)
    const desc = String(task.task || task.taskDetails || task.taskName || task.workDone || task.description || '').trim().toLowerCase();
    const exactBreakWords = [
        'break',
        'lunch',
        'lunch break',
        'tea break',
        'tea',
        'personal break',
        'coffee break',
        'snack break',
        'break time',
        'interval'
    ];
    if (exactBreakWords.includes(desc)) {
        return true;
    }
    if (desc.startsWith('break:') || desc.startsWith('break -')) {
        return true;
    }

    return false;
};

/**
 * Determine if a task is Completed.
 *
 * @param {object} task
 * @returns {boolean}
 */
export const isCompletedTask = (task) => {
    if (!task) return false;
    const status = String(task.status || '').trim().toUpperCase();
    return status === 'COMPLETED' || status === 'COMPLETE' || status === 'DONE' || status === 'FINISHED';
};

/**
 * Format total minutes as "X Hr Y Min".
 * Examples:
 * - 480 mins -> "8 Hrs"
 * - 60 mins -> "1 Hr"
 * - 15 mins -> "15 Min"
 * - 90 mins -> "1 Hr 30 Min"
 * - 195 mins -> "3 Hr 15 Min"
 * - 0 mins -> "0 Hr 0 Min"
 *
 * @param {number} totalMinutes
 * @returns {string}
 */
export const formatDurationHrMin = (totalMinutes) => {
    const mins = Math.max(0, Math.round(Number(totalMinutes) || 0));
    const h = Math.floor(mins / 60);
    const m = mins % 60;

    if (h > 0 && m > 0) {
        return `${h} Hr ${m} Min`;
    }
    if (h > 0) {
        return `${h} ${h === 1 ? 'Hr' : 'Hrs'}`;
    }
    if (m > 0) {
        return `${m} Min`;
    }
    return '0 Hr 0 Min';
};

/**
 * Calculate the complete Daily Task Summary for a given list of tasks.
 *
 * Daily Summary calculates:
 * - Total Work Hours (excluding break duration)
 * - Total Break Hours (sum of all break durations)
 * - Completed Work Hours (WORK tasks with status COMPLETE)
 * - Pending Work Hours (WORK tasks with status PENDING or IN_PROGRESS)
 * - Scheduled Time (Total Work Hours + Total Break Hours)
 * - Completed Task Count (WORK tasks completed)
 * - Pending Task Count (WORK tasks pending)
 * - Total Work Task Count (WORK tasks count - breaks excluded)
 *
 * @param {Array<object>} tasks - list of task entries for a specific employee and date
 * @returns {object}
 */
export const calculateDailyTaskSummary = (tasks = []) => {
    let totalWorkMinutes = 0;
    let totalBreakMinutes = 0;
    let completedWorkMinutes = 0;
    let pendingWorkMinutes = 0;

    let completedTaskCount = 0;
    let pendingTaskCount = 0;
    let totalWorkTaskCount = 0;
    let breakTaskCount = 0;

    if (Array.isArray(tasks)) {
        for (const task of tasks) {
            if (!task) continue;

            const startTime = task.startTime || task.startingTime;
            const endTime = task.endTime || task.endingTime;
            const durationMin = calculateTaskDurationMinutes(startTime, endTime);

            if (isBreakTask(task)) {
                // Rule 4: If task is a BREAK:
                // - Add duration to Break Hours
                // - Do NOT add it to Work Hours
                // - Do NOT count it as a task
                totalBreakMinutes += durationMin;
                breakTaskCount += 1;
            } else {
                // Rule 5: If task is a WORK task:
                // - Add duration to Total Work Hours
                // - If status is COMPLETE, add duration to Completed Hours
                // - If status is PENDING or IN_PROGRESS, add duration to Pending Hours
                totalWorkMinutes += durationMin;
                totalWorkTaskCount += 1;

                if (isCompletedTask(task)) {
                    completedWorkMinutes += durationMin;
                    completedTaskCount += 1;
                } else {
                    pendingWorkMinutes += durationMin;
                    pendingTaskCount += 1;
                }
            }
        }
    }

    const scheduledMinutes = totalWorkMinutes + totalBreakMinutes;

    return {
        // Raw values in minutes (for precise arithmetic)
        totalWorkMinutes,
        totalBreakMinutes,
        completedWorkMinutes,
        pendingWorkMinutes,
        scheduledMinutes,

        // Formatted strings: "X Hr Y Min"
        totalWorkHours: formatDurationHrMin(totalWorkMinutes),
        totalBreakHours: formatDurationHrMin(totalBreakMinutes),
        completedWorkHours: formatDurationHrMin(completedWorkMinutes),
        pendingWorkHours: formatDurationHrMin(pendingWorkMinutes),
        scheduledHours: formatDurationHrMin(scheduledMinutes),

        // Task Counts
        completedTaskCount,
        pendingTaskCount,
        totalWorkTaskCount,
        breakTaskCount,
        totalEntriesCount: Array.isArray(tasks) ? tasks.length : 0
    };
};
