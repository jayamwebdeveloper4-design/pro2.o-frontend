import Icon from '../../../components/Icon';
import FrequentlyAccessedStar from '../../../components/FrequentlyAccessedStar';
import { TableLoader } from '../../../components/Loader';
import React, { useState, useEffect, useRef, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { FiArrowUpRight } from "react-icons/fi";

import { useSelector } from "react-redux";

import { useToast } from "../../../context/ToastContext";

import { formatDisplayDate, isSameDayStr } from "../../../utils/dateFormatter";

import { createTimeSheet, getTimeSheets, deleteTimeSheet, updateTimeSheet } from "../../../api/employeeService";

import { useConfirmation } from "../../../context/ConfirmationContext";

import { getEmployeeProjectNames } from "../../../api/projectService";

import FormattedDateInput from "../../../components/FormattedDateInput";
import TimePickerInput from "../../../components/TimePickerInput";
import useSubmitGuard from "../../../hooks/useSubmitGuard";


const TimeSheet = () => {
    const navigate = useNavigate();
    const toast = useToast();
    const confirm = useConfirmation();
    const employee = useSelector((state) => state.auth.user);
    const { isSubmitting: isCreating, guard: guardCreate } = useSubmitGuard();
    const { isSubmitting: isStopping, guard: guardStop } = useSubmitGuard();

    // Stop Log Modal state for manual entries
    const [isStopModalOpen, setIsStopModalOpen] = useState(false);
    const [stoppingLog, setStoppingLog] = useState(null);
    const [stopEndTime, setStopEndTime] = useState("");

    // Reason Modal state for "not_working" entries
    const [isReasonModalOpen, setIsReasonModalOpen] = useState(false);
    const [reasonModalLog, setReasonModalLog] = useState(null);
    const [reasonText, setReasonText] = useState("");
    const [isSavingReason, setIsSavingReason] = useState(false);

    const handleOpenReasonModal = (log) => {
        setReasonModalLog(log);
        const existingReason = (log.reason && log.reason.trim().toLowerCase() !== 'not working') ? log.reason : "";
        setReasonText(existingReason);
        setIsReasonModalOpen(true);
    };

    const handleSaveReasonModal = async () => {
        if (!reasonModalLog || !reasonText.trim()) {
            toast.error("Please enter a reason for not working.");
            return;
        }

        const trimmed = reasonText.trim();
        try {
            setIsSavingReason(true);
            await updateTimeSheet(reasonModalLog.id, {
                reason: trimmed
            });
            toast.success("Reason for not working saved successfully!");
            setLogs(prevLogs => prevLogs.map(l => l.id === reasonModalLog.id ? { ...l, reason: trimmed } : l));
            setIsReasonModalOpen(false);
            setReasonModalLog(null);
            setReasonText("");
        } catch (err) {
            console.error("Failed to update reason:", err);
            toast.error(err.response?.data?.message || "Failed to save reason.");
        } finally {
            setIsSavingReason(false);
        }
    };


    // Form State
    const [date, setDate] = useState(() => {
        const today = new Date();
        return `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
    });
    const [taskDetail, setTaskDetail] = useState("");
    const [selectedProject, setSelectedProject] = useState("");
    const [customProjectName, setCustomProjectName] = useState("");
    const [selectedModule, setSelectedModule] = useState("");
    const [selectedSubModule, setSelectedSubModule] = useState("");
    const [startTime, setStartTime] = useState("09:00");
    const [startAmPm, setStartAmPm] = useState("AM");
    const [endTime, setEndTime] = useState("05:00");
    const [endAmPm, setEndAmPm] = useState("PM");
    const [taskStatus, setTaskStatus] = useState("Pending");

    const [selectValue, setSelectValue] = useState("Project")

    // Projects list for select input
    const [projectsList, setProjectsList] = useState([]);

    // Timesheet Logs State
    const [logs, setLogs] = useState([]);
    const [isLoading, setIsLoading] = useState(true);

    // Expand/collapse state for task descriptions
    const [expandedTasks, setExpandedTasks] = useState({});
    const toggleExpandTask = (id) => {
        setExpandedTasks((prev) => ({ ...prev, [id]: !prev[id] }));
    };



    // Format 24h time to 12h AM/PM
    const formatTime = (timeStr) => {
        if (!timeStr) return "";
        const [hoursStr, minutesStr] = timeStr.split(":");
        let hours = parseInt(hoursStr, 10);
        const minutes = minutesStr;
        const ampm = hours >= 12 ? "PM" : "AM";
        hours = hours % 12;
        hours = hours ? hours : 12; // 0 should be 12
        return `${String(hours).padStart(2, "0")}:${minutes} ${ampm}`;
    };

    // Helper to parse and validate time string (returns total minutes from midnight or null if invalid)
    const parseAndValidateTime = (timeStr) => {
        if (!timeStr || typeof timeStr !== "string") return null;
        const cleanStr = timeStr.trim().toUpperCase();
        if (!cleanStr) return null;

        // Check 12-hour format with AM/PM (e.g., "09:30 AM", "9:30PM", "9 AM", "12:00 PM")
        const twelveHourMatch = cleanStr.match(/^(\d{1,2})(?::(\d{1,2}))?\s*(AM|PM)$/);
        if (twelveHourMatch) {
            let hours = parseInt(twelveHourMatch[1], 10);
            let minutes = twelveHourMatch[2] !== undefined ? parseInt(twelveHourMatch[2], 10) : 0;
            const ampm = twelveHourMatch[3];

            if (hours < 1 || hours > 12) return null;
            if (minutes < 0 || minutes > 59) return null;

            if (ampm === "PM" && hours < 12) hours += 12;
            if (ampm === "AM" && hours === 12) hours = 0;

            return hours * 60 + minutes;
        }

        // Check 24-hour format (e.g., "09:30", "14:00", "23:59", "9:30")
        const twentyFourHourMatch = cleanStr.match(/^(\d{1,2}):(\d{1,2})$/);
        if (twentyFourHourMatch) {
            let hours = parseInt(twentyFourHourMatch[1], 10);
            let minutes = parseInt(twentyFourHourMatch[2], 10);

            if (hours < 0 || hours > 23) return null;
            if (minutes < 0 || minutes > 59) return null;

            return hours * 60 + minutes;
        }

        return null;
    };

    // Helper to parse time string to minutes since midnight
    const timeToMinutes = (timeStr) => {
        const validated = parseAndValidateTime(timeStr);
        return validated !== null ? validated : NaN;
    };

    // Helper to format minutes since midnight to "hh:mm AM/PM"
    const minutesToTime12 = (totalMinutes) => {
        if (isNaN(totalMinutes)) return "";
        let hours = Math.floor(totalMinutes / 60) % 24;
        const minutes = Math.floor(totalMinutes % 60);
        const ampm = hours >= 12 ? "PM" : "AM";
        hours = hours % 12;
        hours = hours ? hours : 12; // 0 should be 12
        return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")} ${ampm}`;
    };

    const formatMinutesToHours = (totalMinutes) => {
        const minsNum = parseInt(totalMinutes, 10);
        if (isNaN(minsNum) || minsNum <= 0) return "0 mins";
        const hours = Math.floor(minsNum / 60);
        const mins = minsNum % 60;
        if (hours === 0) return `${mins} min${mins !== 1 ? "s" : ""}`;
        if (mins === 0) return `${hours} hr${hours !== 1 ? "s" : ""}`;
        return `${hours} hr${hours !== 1 ? "s" : ""} ${mins} min${mins !== 1 ? "s" : ""}`;
    };

    const parseDurationToMinutes = (durationStr, fallbackMins = 0) => {
        if (!durationStr || typeof durationStr !== 'string') return Number(fallbackMins) || 0;
        let total = 0;
        const hrMatch = durationStr.match(/(\d+)\s*hr/i);
        const minMatch = durationStr.match(/(\d+)\s*min/i);
        if (hrMatch) total += parseInt(hrMatch[1], 10) * 60;
        if (minMatch) total += parseInt(minMatch[1], 10);
        return total > 0 ? total : (Number(fallbackMins) || 0);
    };

    // Filter & View Mode States: 'date' | 'month' | 'all'
    const [viewMode, setViewMode] = useState('date');
    const [filterDate, setFilterDate] = useState(() => {
        const today = new Date();
        return `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
    });
    const [filterMonth, setFilterMonth] = useState(() => {
        const today = new Date();
        return `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}`;
    });

    const loadLogs = async (targetParam, currentMode = viewMode) => {
        try {
            setIsLoading(true);
            let queryParam = '';
            if (currentMode === 'date') {
                queryParam = targetParam !== undefined ? targetParam : filterDate;
            } else {
                queryParam = ''; // Fetch all logs for month or overall calculation
            }

            const res = await getTimeSheets(queryParam);
            if (res && res.timeSheets) {
                const mapped = res.timeSheets.map(ts => ({
                    id: ts._id || ts.id,
                    date: ts.date,
                    projectId: ts.projectId?._id || ts.projectId || null,
                    moduleId: ts.moduleId?._id || ts.moduleId || null,
                    subModuleId: ts.subModuleId?._id || ts.subModuleId || null,
                    project: ts.projectName || ts.customProjectName || 'Other',
                    moduleName: ts.moduleName,
                    subModuleName: ts.subModuleName,
                    task: ts.taskDetails,
                    startTime: ts.startTime || ts.startingTime,
                    endTime: ts.endTime || ts.endingTime,
                    totalMinutes: parseDurationToMinutes(ts.totalTime, ts.totalMinutes || 0),
                    totalTime: ts.totalTime || formatMinutesToHours(ts.totalMinutes),
                    status: ts.status,
                    entryType: ts.entryType,
                    isAcceptedByAdmin: Boolean(ts.isAcceptedByAdmin),
                    reason: ts.reason || "",
                    createdAt: ts.createdAt
                }));
                setLogs(mapped);
            }
        } catch (error) {
            console.error("Failed to load timesheets:", error);
            toast.error("Failed to load timesheet logs from server.");
        } finally {
            setIsLoading(false);
        }
    };

    const isInitialMount = useRef(true);

    // Load projects and timesheets concurrently via Promise.all
    useEffect(() => {
        if (!employee) return;

        const initData = async () => {
            try {
                setIsLoading(true);
                const [projRes, tsRes] = await Promise.all([
                    getEmployeeProjectNames(),
                    getTimeSheets(filterDate)
                ]);

                if (projRes && projRes.success && projRes.projects) {
                    setProjectsList(projRes.projects);
                    if (projRes.projects.length > 0) {
                        setSelectedProject(projRes.projects[0]._id || projRes.projects[0].id);
                        setSelectedModule("");
                        setSelectedSubModule("");
                    } else {
                        setSelectedProject("");
                        setSelectedModule("");
                        setSelectedSubModule("");
                    }
                }

                if (tsRes && tsRes.timeSheets) {
                    const mapped = tsRes.timeSheets.map(ts => ({
                        id: ts._id || ts.id,
                        date: ts.date,
                        projectId: ts.projectId?._id || ts.projectId || null,
                        moduleId: ts.moduleId?._id || ts.moduleId || null,
                        subModuleId: ts.subModuleId?._id || ts.subModuleId || null,
                        project: ts.projectName || ts.customProjectName || 'Other',
                        moduleName: ts.moduleName,
                        subModuleName: ts.subModuleName,
                        task: ts.taskDetails,
                        startTime: ts.startTime || ts.startingTime,
                        endTime: ts.endTime || ts.endingTime,
                        totalMinutes: parseDurationToMinutes(ts.totalTime, ts.totalMinutes || 0),
                        totalTime: ts.totalTime || formatMinutesToHours(ts.totalMinutes),
                        status: ts.status,
                        entryType: ts.entryType,
                        isAcceptedByAdmin: Boolean(ts.isAcceptedByAdmin),
                        reason: ts.reason || "",
                        createdAt: ts.createdAt
                    }));
                    setLogs(mapped);
                }
            } catch (error) {
                console.error("Failed to load initial timesheet data:", error);
                toast.error("Failed to load timesheet data from server.");
            } finally {
                setIsLoading(false);
            }
        };

        if (isInitialMount.current) {
            isInitialMount.current = false;
            initData();
        } else {
            loadLogs(viewMode === 'date' ? filterDate : '', viewMode);
        }
    }, [employee, filterDate, viewMode]);

    const handleCreateTimesheet = guardCreate(async (e) => {
        if (e && e.preventDefault) e.preventDefault();

        if (selectValue === "Project" && (!selectedProject || selectedProject === "")) {
            toast.error("Please select a project.");
            return;
        }
        if (!taskDetail.trim()) {
            toast.error("Please enter the task detail description.");
            return;
        }
        if (!startTime || !endTime) {
            toast.error("Please specify starting and ending times.");
            return;
        }

        const startFullStr = `${startTime} ${startAmPm}`;
        const endFullStr = `${endTime} ${endAmPm}`;

        const newStartMin = parseAndValidateTime(startFullStr);
        if (newStartMin === null) {
            toast.error("Invalid Starting Time format.");
            return;
        }

        const newEndMin = parseAndValidateTime(endFullStr);
        if (newEndMin === null) {
            toast.error("Invalid Ending Time format.");
            return;
        }

        if (newStartMin >= newEndMin) {
            toast.error("Ending Time must be after Starting Time.");
            return;
        }

        const newStartMinFormatted = minutesToTime12(newStartMin);
        const newEndMinFormatted = minutesToTime12(newEndMin);

        const overlappingLog = logs.find((log) => {
            if (log.date !== date) return false;
            const logStartMin = timeToMinutes(log.startTime);
            const logEndMin = timeToMinutes(log.endTime);
            return newStartMin < logEndMin && logStartMin < newEndMin;
        });

        if (overlappingLog) {
            toast.error(
                `This time slot overlaps with an existing entry: ${overlappingLog.project} (${overlappingLog.startTime} - ${overlappingLog.endTime})`
            );
            return;
        }

        const payload = {
            date,
            projectId: selectValue === "Project" ? selectedProject : null,
            customProjectName: selectValue === "Other" ? (customProjectName.trim() || "Other") : null,
            moduleId: selectValue === "Project" ? selectedModule : null,
            subModuleId: selectValue === "Project" ? selectedSubModule : null,
            taskDetails: taskDetail.trim(),
            startingTime: newStartMinFormatted,
            endingTime: newEndMinFormatted,
            status: taskStatus,
            entryType: "working"
        };

        try {
            await createTimeSheet(payload);
            toast.success("Timesheet entry created successfully!");
            setTaskDetail("");
            setCustomProjectName("");
            setStartTime("09:00");
            setStartAmPm("AM");
            setEndTime("05:00");
            setEndAmPm("PM");
            setSelectedModule("");
            setSelectedSubModule("");
            loadLogs(filterDate);
        } catch (error) {
            console.error("Failed to create timesheet:", error);
            toast.error(error.response?.data?.message || "Failed to create timesheet log.");
        }
    });


    const handleOpenStopModal = (log) => {
        setStoppingLog(log);
        const now = new Date();
        let hours = now.getHours();
        const ampm = hours >= 12 ? "PM" : "AM";
        hours = hours % 12;
        if (hours === 0) hours = 12;
        const minutes = String(now.getMinutes()).padStart(2, "0");
        const hhStr = String(hours).padStart(2, "0");
        setStopEndTime(`${hhStr}:${minutes} ${ampm}`);
        setIsStopModalOpen(true);
    };

    const handleConfirmStopManualLog = guardStop(async (e) => {
        if (e && e.preventDefault) e.preventDefault();
        if (!stoppingLog || !stopEndTime) {
            toast.error("Please specify a valid end time.");
            return;
        }

        const startMin = timeToMinutes(stoppingLog.startTime);
        const endMin = parseAndValidateTime(stopEndTime);
        if (endMin === null) {
            toast.error("Invalid Ending Time format.");
            return;
        }
        if (endMin <= startMin) {
            toast.error("Ending Time cannot be the same as or before Starting Time. Duration must be at least 1 minute.");
            return;
        }

        try {
            await updateTimeSheet(stoppingLog.id, {
                endingTime: stopEndTime,
                status: "Completed"
            });
            toast.success("Time log completed successfully!");
            setIsStopModalOpen(false);
            setStoppingLog(null);
            loadLogs(filterDate);
        } catch (err) {
            console.error("Failed to stop timesheet:", err);
            toast.error(err.response?.data?.message || "Failed to stop time log.");
        }
    });

    const handleDeleteLog = async (id) => {

        const isConfirmed = await confirm({
            title: 'Delete Timesheet Log',
            message: 'Are you sure you want to delete this timesheet log? This action cannot be undone.',
            confirmText: 'Delete',
            cancelText: 'Cancel',
            type: 'danger'
        });
        if (!isConfirmed) return;

        try {
            await deleteTimeSheet(id);
            // ✅ Remove only deleted records from UI immediately
            setLogs(prev => prev.filter(log => String(log._id || log.id) !== String(id)));
            toast.success("Timesheet log deleted successfully.");
            loadLogs(filterDate);
        } catch (error) {
            console.error("Failed to delete timesheet:", error);
            toast.error(error.response?.data?.message || "Failed to delete timesheet log.");
        }
    };

    // Filtered Logs by Date, Month, or Overall All
    const filteredLogs = [...logs].filter((log) => {
        if (!log.date) return false;
        if (viewMode === 'date') {
            return !filterDate || isSameDayStr(log.date, filterDate);
        }
        if (viewMode === 'month') {
            if (!filterMonth) return true;
            // Compare YYYY-MM
            const logMonthStr = log.date.substring(0, 7);
            return logMonthStr === filterMonth;
        }
        // viewMode === 'all'
        return true;
    }).sort((a, b) => {
        // Priority 1: Sort by date (chronologically ascending)
        const dateA = a.date ? new Date(a.date) : new Date(0);
        const dateB = b.date ? new Date(b.date) : new Date(0);
        if (dateA.getTime() !== dateB.getTime()) {
            return dateA.getTime() - dateB.getTime();
        }

        // Priority 2: Sort by startTime (chronologically ascending)
        const startA = timeToMinutes(a.startTime);
        const startB = timeToMinutes(b.startTime);
        if (startA !== startB) {
            return startA - startB;
        }

        // Priority 3: Sort by endTime (if same start time)
        const endA = timeToMinutes(a.endTime);
        const endB = timeToMinutes(b.endTime);
        if (endA !== endB) {
            return endA - endB;
        }

        const createA = a.createdAt ? new Date(a.createdAt).getTime() : 0;
        const createB = b.createdAt ? new Date(b.createdAt).getTime() : 0;
        return createA - createB;
    });

    const getLogType = (log) => {
        if (!log) return 'working';

        // 1. If associated with a project ID, module ID, or submodule ID, it is a project work task
        if (log.projectId || log.moduleId || log.subModuleId) {
            return 'working';
        }

        const taskLower = (log.taskDetails || log.task || '').trim().toLowerCase();
        const entryType = log.entryType;

        // 2. Explicit entryType if provided
        if (entryType && ['working', 'break', 'no_task', 'not_working', 'permission'].includes(entryType)) {
            if (entryType === 'not_working' && taskLower && taskLower !== 'not working' && !taskLower.startsWith('reason:')) {
                return 'working';
            }
            if (entryType === 'no_task' && taskLower && taskLower !== 'no task') {
                return 'working';
            }
            return entryType;
        }

        // 3. Exact break keywords (do NOT match full sentences describing bugs/tasks)
        const exactBreaks = ['lunch break', 'break', 'lunch', 'tea break', 'tea', 'interval', 'coffee break', 'snack break'];
        if (exactBreaks.includes(taskLower) || taskLower.startsWith('break:') || taskLower.startsWith('break -')) {
            return 'break';
        }

        if (taskLower === 'no task') return 'no_task';
        if (taskLower === 'not working') return 'not_working';
        if (taskLower.startsWith('permission')) return 'permission';
        return 'working';
    };

    const timeStats = useMemo(() => {
        let working = 0;
        let breakTime = 0;
        let noTask = 0;
        let notWorking = 0;
        let permission = 0;

        filteredLogs.forEach(log => {
            let mins = parseDurationToMinutes(log.totalTime, log.totalMinutes || 0);
            if (mins === 0 && log.startTime && !log.endTime && (log.status === 'Pending' || log.status === 'Pause')) {
                const startObj = new Date(log.startTime);
                if (!isNaN(startObj.getTime())) {
                    const elapsed = Math.floor((Date.now() - startObj.getTime()) / 60000);
                    if (elapsed > 0) mins = elapsed;
                }
            }
            const type = getLogType(log);

            if (type === 'break') breakTime += mins;
            else if (type === 'no_task') noTask += mins;
            else if (type === 'not_working') {
                if (log.isAcceptedByAdmin) working += mins;
                else notWorking += mins;
            }
            else if (type === 'permission') permission += mins;
            else working += mins;
        });

        return {
            working,
            breakTime,
            noTask,
            notWorking,
            permission,
            total: working + breakTime + noTask + notWorking + permission
        };
    }, [filteredLogs]);

    return (
        <div className="space-y-6">
            {/* Page Header */}
            <div>
                <div className="flex items-center gap-2">
                    <h2 className="text-headline-lg font-headline-lg text-on-surface">Time Sheet Logs</h2>
                    <FrequentlyAccessedStar
                        name="Time Sheet"
                        path="/employees/time-sheet"
                        icon="receipt"
                        size={22}
                    />
                </div>
                <p className="text-body-md text-on-surface-variant mt-1">
                    Create and view daily timesheet logs for your assigned projects.
                </p>
            </div>

            {/* Timesheet Creator Form Card */}
            <form onSubmit={handleCreateTimesheet} className="bg-white rounded-xl border border-outline-variant/30 shadow-sm relative">
                {/* Form Header */}
                <div className="px-6 py-4 border-b border-outline-variant/20 flex justify-between items-center bg-surface-container/10 rounded-t-xl">
                    <h2 className="text-title-lg font-bold text-on-surface">CREATE TIMESHEET</h2>

                    <div className="flex items-center gap-2">
                        <span className="text-xs font-bold text-on-surface-variant uppercase tracking-wider whitespace-nowrap">Select Option:</span>
                        <div className="relative min-w-[140px]">
                            <select
                                value={selectValue}
                                onChange={(e) => setSelectValue(e.target.value)}
                                className="w-full h-9 pl-3 pr-8 bg-white border border-outline-variant/30 rounded-lg text-on-surface text-xs font-semibold focus:outline-none appearance-none cursor-pointer"
                            >
                                <option value="Project">Project</option>
                                <option value="Other">Other</option>
                            </select>
                            <Icon name="keyboard_arrow_down" size={16} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-on-surface-variant pointer-events-none" />
                        </div>
                    </div>
                    <button
                        type="submit"
                        disabled={isCreating}
                        className="px-6 py-2 bg-emerald-800 text-white rounded hover:brightness-110 active:scale-[0.98] transition-all cursor-pointer font-bold text-sm disabled:opacity-50 disabled:cursor-not-allowed inline-flex items-center gap-2"
                    >
                        {isCreating ? (
                            <>
                                <Icon name="sync" size={16} className="animate-spin" />
                                <span>Creating...</span>
                            </>
                        ) : (
                            "Create"
                        )}
                    </button>
                </div>

                {/* Form Grid Layout */}
                <div className="p-6">
                    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-6">

                        {/* Field 1: Date */}
                        <div>
                            <label className="block text-xs font-bold text-[#4b5563] uppercase tracking-wider mb-1.5">
                                Date
                            </label>
                            <FormattedDateInput
                                value={date}
                                onChange={(val) => setDate(val)}
                                className="h-11"
                            />
                        </div>

                        {/* Field 2: Task Detail Textarea */}
                        <div>
                            <label className="block text-xs font-bold text-[#4b5563] uppercase tracking-wider mb-1.5">
                                Task Detail
                            </label>
                            <textarea
                                value={taskDetail}
                                onChange={(e) => setTaskDetail(e.target.value)}
                                onKeyDown={(e) => {
                                    if (e.key === "Enter" && !e.shiftKey) {
                                        e.preventDefault();
                                        if (!isCreating) {
                                            handleCreateTimesheet();
                                        }
                                    }
                                }}
                                rows="1"
                                className="w-full p-3 bg-surface-container-low border border-outline-variant/30 rounded-lg text-on-surface font-semibold focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent transition-all text-sm h-11 min-h-[44px] leading-normal"
                                placeholder="Enter task description details..."
                            />
                        </div>

                        {selectValue == "Other" && (
                            <div>
                                <label className="block text-xs font-bold text-[#4b5563] uppercase tracking-wider mb-1.5">
                                    Project Name <span className="text-[11px] font-normal text-on-surface-variant lowercase">(optional)</span>
                                </label>
                                <input
                                    type="text"
                                    value={customProjectName}
                                    onChange={(e) => setCustomProjectName(e.target.value)}
                                    placeholder="Enter project name (optional)..."
                                    className="w-full h-11 px-3 bg-surface-container-low border border-outline-variant/30 rounded-lg text-on-surface font-semibold focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent transition-all text-sm"
                                />
                            </div>
                        )}

                        {selectValue == "Project" && (
                            < div >
                                <label className="block text-xs font-bold text-[#4b5563] uppercase tracking-wider mb-1.5">
                                    Project Name
                                </label>
                                <div className="relative">
                                    <select
                                        value={selectedProject}
                                        onChange={(e) => {
                                            setSelectedProject(e.target.value);
                                            setSelectedModule("");
                                            setSelectedSubModule("");
                                        }}
                                        className="w-full h-11 pl-3 pr-10 bg-surface-container-low border border-outline-variant/30 rounded-lg text-on-surface font-semibold focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent appearance-none cursor-pointer text-sm"
                                    >
                                        <option value="" disabled>Select Project</option>
                                        {projectsList.map((proj) => (
                                            <option key={proj._id || proj.id} value={proj._id || proj.id}>
                                                {proj.projectName}
                                            </option>
                                        ))}
                                    </select>
                                    <Icon name="keyboard_arrow_down" size={20} className="absolute right-3 top-1/2 -translate-y-1/2 text-on-surface-variant pointer-events-none" />
                                </div>
                            </div>
                        )}

                        {selectValue == "Project" && selectedProject && (
                            < div >
                                <label className="block text-xs font-bold text-[#4b5563] uppercase tracking-wider mb-1.5">
                                    Module Name
                                </label>
                                <div className="relative">
                                    <select
                                        value={selectedModule}
                                        onChange={(e) => {
                                            setSelectedModule(e.target.value);
                                            setSelectedSubModule("");
                                        }}
                                        className="w-full h-11 pl-3 pr-10 bg-surface-container-low border border-outline-variant/30 rounded-lg text-on-surface font-semibold focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent appearance-none cursor-pointer text-sm"
                                    >
                                        <option value="">Select Module (Optional)</option>
                                        {projectsList.find(p => (p._id || p.id) === selectedProject)?.modules?.map((mod) => (
                                            <option key={mod._id || mod.id} value={mod._id || mod.id}>
                                                {mod.moduleName}
                                            </option>
                                        ))}
                                    </select>
                                    <Icon name="keyboard_arrow_down" size={20} className="absolute right-3 top-1/2 -translate-y-1/2 text-on-surface-variant pointer-events-none" />
                                </div>
                            </div>
                        )}

                        {selectValue == "Project" && selectedModule && (
                            < div >
                                <label className="block text-xs font-bold text-[#4b5563] uppercase tracking-wider mb-1.5">
                                    Sub-Module Name
                                </label>
                                <div className="relative">
                                    <select
                                        value={selectedSubModule}
                                        onChange={(e) => setSelectedSubModule(e.target.value)}
                                        className="w-full h-11 pl-3 pr-10 bg-surface-container-low border border-outline-variant/30 rounded-lg text-on-surface font-semibold focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent appearance-none cursor-pointer text-sm"
                                    >
                                        <option value="">Select Sub-Module (Optional)</option>
                                        {projectsList.find(p => (p._id || p.id) === selectedProject)
                                            ?.modules?.find(m => (m._id || m.id) === selectedModule)
                                            ?.subModules?.map((sub) => (
                                                <option key={sub._id || sub.id} value={sub._id || sub.id}>
                                                    {sub.subModule}
                                                </option>
                                            ))}
                                    </select>
                                    <Icon name="keyboard_arrow_down" size={20} className="absolute right-3 top-1/2 -translate-y-1/2 text-on-surface-variant pointer-events-none" />
                                </div>
                            </div>
                        )}

                        {/* Field 4: Starting Time */}
                        <div>
                            <label className="block text-xs font-bold text-[#4b5563] uppercase tracking-wider mb-1.5">
                                Starting Time
                            </label>
                            <TimePickerInput
                                value={startTime}
                                amPm={startAmPm}
                                onChangeTime={(val) => setStartTime(val)}
                                onChangeAmPm={(val) => setStartAmPm(val)}
                                className="w-full justify-between"
                            />
                        </div>

                        {/* Field 5: Ending Time */}
                        <div>
                            <label className="block text-xs font-bold text-[#4b5563] uppercase tracking-wider mb-1.5">
                                Ending Time
                            </label>
                            <TimePickerInput
                                value={endTime}
                                amPm={endAmPm}
                                onChangeTime={(val) => setEndTime(val)}
                                onChangeAmPm={(val) => setEndAmPm(val)}
                                className="w-full justify-between"
                            />
                        </div>

                        {/* Field 6: Task Status Select */}
                        <div>
                            <label className="block text-xs font-bold text-[#4b5563] uppercase tracking-wider mb-1.5">
                                Task Status
                            </label>
                            <div className="relative">
                                <select
                                    value={taskStatus}
                                    onChange={(e) => setTaskStatus(e.target.value)}
                                    className="w-full h-11 pl-3 pr-10 bg-surface-container-low border border-outline-variant/30 rounded-lg text-on-surface font-semibold focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent appearance-none cursor-pointer text-sm"
                                >
                                    <option value="Pending">Pending</option>
                                    <option value="Completed">Completed</option>
                                </select>
                                <Icon name="keyboard_arrow_down" size={20} className="absolute right-3 top-1/2 -translate-y-1/2 text-on-surface-variant pointer-events-none" />
                            </div>
                        </div>

                    </div>
                </div>
            </form >

            {/* Bottom Table View */}
            < div className="bg-white rounded-xl border border-outline-variant/30 shadow-sm overflow-hidden" >
                <div className="p-4 border-b border-outline-variant/20 bg-surface-container/10">

                    {/* Title + Filter Controls (Daily Date, Monthly, Overall All) */}
                    <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">

                        {/* Title */}
                        <div className="flex items-center gap-2">
                            <h3 className="text-title-md font-bold text-on-surface">
                                Time Sheet Logs List
                            </h3>
                            {viewMode === 'month' && (
                                <span className="text-xs font-semibold text-primary bg-primary/10 px-2 py-0.5 rounded-md">
                                    Monthly View
                                </span>
                            )}
                        </div>

                        {/* Filter Mode Selector & Inputs */}
                        <div className="flex items-center gap-3 flex-wrap">

                            {/* Mode Dropdown */}
                            <div className="flex items-center gap-1.5">
                                <span className="text-xs font-bold text-on-surface-variant uppercase tracking-wider whitespace-nowrap">
                                    View Mode:
                                </span>
                                <div className="relative">
                                    <select
                                        value={viewMode}
                                        onChange={(e) => {
                                            const newMode = e.target.value;
                                            setViewMode(newMode);
                                            loadLogs(newMode === 'date' ? filterDate : '', newMode);
                                        }}
                                        className="h-9 pl-3 pr-8 bg-white border border-outline-variant/40 rounded-lg text-xs font-bold text-on-surface focus:outline-none cursor-pointer shadow-xs"
                                    >
                                        <option value="date">Daily Date</option>
                                        <option value="month">Monthly View</option>
                                    </select>
                                    <Icon name="keyboard_arrow_down" size={16} className="absolute right-2 top-1/2 -translate-y-1/2 text-on-surface-variant pointer-events-none" />
                                </div>
                            </div>

                            {/* Date Picker Input when viewMode === 'date' */}
                            {viewMode === 'date' && (
                                <div className="flex items-center gap-1.5">
                                    <span className="text-xs font-bold text-on-surface-variant uppercase tracking-wider whitespace-nowrap">
                                        Date:
                                    </span>
                                    <div className="w-36 h-9">
                                        <FormattedDateInput
                                            value={filterDate}
                                            onChange={(val) => setFilterDate(val)}
                                            className="h-9"
                                            allowClear
                                        />
                                    </div>
                                </div>
                            )}

                            {/* Month Picker Input when viewMode === 'month' */}
                            {viewMode === 'month' && (
                                <div className="flex items-center gap-1.5">
                                    <span className="text-xs font-bold text-on-surface-variant uppercase tracking-wider whitespace-nowrap">
                                        Month:
                                    </span>
                                    <input
                                        type="month"
                                        value={filterMonth}
                                        onChange={(e) => setFilterMonth(e.target.value)}
                                        className="h-9 px-3 bg-white border border-outline-variant/40 rounded-lg text-xs font-bold text-on-surface focus:outline-none cursor-pointer shadow-xs"
                                    />
                                </div>
                            )}

                        </div>
                    </div>

                    {/* Time Statistics - Next Row */}
                    {filteredLogs.length > 0 && (
                        <div className="flex items-center gap-2 flex-wrap mt-3">

                            <span
                                className="text-xs font-bold text-emerald-800 bg-emerald-50 border border-emerald-300 px-2.5 py-1 rounded-full shadow-xs flex items-center gap-1.5"
                                title="Productive Project / Task Working Time"
                            >
                                <span className="w-2 h-2 rounded-full bg-emerald-500 inline-block"></span>
                                {viewMode === 'month' ? 'Monthly Working: ' : 'Total Working: '}
                                {formatMinutesToHours(timeStats.working)}
                            </span>

                            {timeStats.breakTime > 0 && (
                                <span
                                    className="text-xs font-bold text-amber-800 bg-amber-50 border border-amber-300 px-2.5 py-1 rounded-full shadow-xs flex items-center gap-1.5"
                                    title="Lunch Break & Interval Time"
                                >
                                    <span className="w-2 h-2 rounded-full bg-amber-500 inline-block"></span>
                                    {viewMode === 'month' ? 'Monthly Break: ' : 'Break: '}
                                    {formatMinutesToHours(timeStats.breakTime)}
                                </span>
                            )}

                            {timeStats.noTask > 0 && (
                                <span
                                    className="text-xs font-bold text-sky-800 bg-sky-50 border border-sky-300 px-2.5 py-1 rounded-full shadow-xs flex items-center gap-1.5"
                                    title="No Task Assigned Time"
                                >
                                    <span className="w-2 h-2 rounded-full bg-sky-500 inline-block"></span>
                                    No Task: {formatMinutesToHours(timeStats.noTask)}
                                </span>
                            )}

                            {timeStats.notWorking > 0 && (
                                <span
                                    className="text-xs font-bold text-rose-800 bg-rose-50 border border-rose-300 px-2.5 py-1 rounded-full shadow-xs flex items-center gap-1.5"
                                    title="Idle / Not Working Time"
                                >
                                    <span className="w-2 h-2 rounded-full bg-rose-500 inline-block"></span>
                                    Not Working: {formatMinutesToHours(timeStats.notWorking)}
                                </span>
                            )}

                            {timeStats.permission > 0 && (
                                <span
                                    className="text-xs font-bold text-purple-800 bg-purple-50 border border-purple-300 px-2.5 py-1 rounded-full shadow-xs flex items-center gap-1.5"
                                    title="Approved Permission Time"
                                >
                                    <span className="w-2 h-2 rounded-full bg-purple-500 inline-block"></span>
                                    Permission: {formatMinutesToHours(timeStats.permission)}
                                </span>
                            )}

                        </div>
                    )}
                </div>
                <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse min-w-[800px]">
                        <thead>
                            <tr className="bg-surface-container/30 border-b border-outline-variant/20">
                                <th className="py-3 px-5 text-xs font-bold text-on-surface-variant uppercase tracking-wider w-[120px]">
                                    Date
                                </th>
                                <th className="py-3 px-5 text-xs font-bold text-on-surface-variant uppercase tracking-wider w-[180px]">
                                    Project Name
                                </th>
                                <th className="py-3 px-5 text-xs font-bold text-on-surface-variant uppercase tracking-wider min-w-[240px]">
                                    Task Description
                                </th>
                                <th className="py-3 px-5 text-xs font-bold text-on-surface-variant uppercase tracking-wider w-[120px] text-center">
                                    Start Time
                                </th>
                                <th className="py-3 px-5 text-xs font-bold text-on-surface-variant uppercase tracking-wider w-[120px] text-center">
                                    End Time
                                </th>
                                <th className="py-3 px-5 text-xs font-bold text-on-surface-variant uppercase tracking-wider w-[130px] text-center">
                                    Total Hours
                                </th>
                                <th className="py-3 px-5 text-xs font-bold text-on-surface-variant uppercase tracking-wider w-[120px] text-center">
                                    Status
                                </th>
                                {/* <th className="py-3 px-5 text-xs font-bold text-on-surface-variant uppercase tracking-wider w-[100px] text-center">
                                    Action
                                </th> */}
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-outline-variant/20">
                            {isLoading ? (
                                <TableLoader
                                    colSpan={7}
                                    message="Loading timesheet logs..."
                                    subMessage="Fetching tracked work hours and project activities."
                                    icon="timer"
                                />
                            ) : filteredLogs.length > 0 ? (
                                filteredLogs.map((log) => {
                                    const logType = getLogType(log);


                                    return (
                                        <tr key={log.id} className="hover:bg-surface-container-lowest/50 transition-colors">
                                            <td className="py-3 px-5 text-sm font-semibold text-on-surface whitespace-nowrap">
                                                {formatDisplayDate(log.date)}
                                            </td>
                                            <td className="py-3 px-5 text-sm font-semibold text-primary">
                                                {logType === 'permission' ? (
                                                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold bg-purple-50 text-purple-700 border border-purple-200">
                                                        <span className="w-1.5 h-1.5 rounded-full bg-purple-500"></span>
                                                        Permission
                                                    </span>
                                                ) : (log.isAcceptedByAdmin && logType === 'not_working') || (log.isAcceptedByAdmin && !log.projectId && logType !== 'break' && logType !== 'no_task') ? (
                                                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold bg-emerald-50 text-emerald-700 border border-emerald-300 shadow-2xs">
                                                        <Icon name="check_circle" size={13} className="text-emerald-500" />
                                                        Accepted Working
                                                    </span>
                                                ) : logType === 'no_task' ? (
                                                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold bg-sky-50 text-sky-700 border border-sky-200">
                                                        <span className="w-1.5 h-1.5 rounded-full bg-sky-500"></span>
                                                        No Task
                                                    </span>
                                                ) : logType === 'not_working' ? (
                                                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold bg-rose-50 text-rose-700 border border-rose-200">
                                                        <span className="w-1.5 h-1.5 rounded-full bg-rose-500"></span>
                                                        Not Working
                                                    </span>
                                                ) : logType === 'break' ? (
                                                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold bg-amber-50 text-amber-700 border border-amber-200">
                                                        <span className="w-1.5 h-1.5 rounded-full bg-amber-500"></span>
                                                        {log.project && log.project !== 'Other' ? log.project : (log.task || 'Break')}
                                                    </span>
                                                ) : (
                                                    <div>
                                                        <div>
                                                            {log.projectId ? (
                                                                <button
                                                                    type="button"
                                                                    onClick={() => {
                                                                        const path = employee?.role === 'admin'
                                                                            ? `/admin/projects/${log.projectId}`
                                                                            : `/employees/my-project/${log.projectId}`;
                                                                        navigate(path);
                                                                    }}
                                                                    className="hover:underline font-bold text-left cursor-pointer transition-colors text-primary inline-flex items-center gap-1 group"
                                                                    title="Redirect to Project"
                                                                >
                                                                    <span>{log.project ? log.project : 'Other'}</span>
                                                                    <FiArrowUpRight className="text-primary/70 group-hover:text-primary transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5 text-sm" />
                                                                </button>
                                                            ) : (
                                                                <span>{log.project ? log.project : 'Other'}</span>
                                                            )}
                                                        </div>
                                                        {log.moduleName && (
                                                            <div className="text-[11px] text-on-surface-variant/80 mt-1 font-normal flex flex-wrap items-center gap-1">
                                                                <span className="font-semibold text-on-surface-variant/60">Mod:</span>
                                                                {log.moduleId ? (
                                                                    <button
                                                                        type="button"
                                                                        onClick={() => {
                                                                            const path = employee?.role === 'admin'
                                                                                ? `/admin/projects/${log.projectId}`
                                                                                : `/employees/my-project/${log.projectId}/my-work`;
                                                                            navigate(path, { state: { projectName: log.project } });
                                                                        }}
                                                                        className="hover:underline font-semibold text-primary/90 cursor-pointer inline-flex items-center gap-0.5 group"
                                                                        title="Redirect to Module"
                                                                    >
                                                                        <span>{log.moduleName}</span>
                                                                        <FiArrowUpRight className="text-[11px] text-primary/60 group-hover:text-primary transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
                                                                    </button>
                                                                ) : (
                                                                    <span>{log.moduleName}</span>
                                                                )}
                                                                {log.subModuleName && (
                                                                    <>
                                                                        <span className="text-on-surface-variant/40">›</span>
                                                                        <span className="font-semibold text-on-surface-variant/60">Sub:</span>
                                                                        {log.projectId ? (
                                                                            <button
                                                                                type="button"
                                                                                onClick={() => {
                                                                                    const path = employee?.role === 'admin'
                                                                                        ? (log.moduleId ? `/admin/projects/${log.projectId}/modules/${log.moduleId}` : `/admin/projects/${log.projectId}`)
                                                                                        : (log.moduleId ? `/employees/my-project/${log.projectId}/my-work/${log.moduleId}/submodules` : `/employees/my-project/${log.projectId}/my-work`);
                                                                                    navigate(path, { state: { projectName: log.project } });
                                                                                }}
                                                                                className="hover:underline font-semibold text-primary/90 cursor-pointer inline-flex items-center gap-0.5 group"
                                                                                title="Redirect to Sub-Modules"
                                                                            >
                                                                                <span>{log.subModuleName}</span>
                                                                                <FiArrowUpRight className="text-[11px] text-primary/60 group-hover:text-primary transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
                                                                            </button>
                                                                        ) : (
                                                                            <span>{log.subModuleName}</span>
                                                                        )}
                                                                    </>
                                                                )}
                                                            </div>
                                                        )}
                                                    </div>
                                                )}
                                            </td>
                                            <td className="py-3 px-5 text-sm text-on-surface-variant leading-normal">
                                                {(() => {
                                                    const rawTask = (log.task || '').trim();
                                                    const rawReason = (log.reason || '').trim();
                                                    const isTaskJustReason = !rawTask ||
                                                        rawTask.toLowerCase() === 'not working' ||
                                                        (rawReason && (rawTask.toLowerCase() === rawReason.toLowerCase() || rawTask.toLowerCase() === `reason: ${rawReason.toLowerCase()}`));

                                                    return (
                                                        <>
                                                            {!isTaskJustReason && (
                                                                <div className="mb-1">
                                                                    <div
                                                                        className={`font-semibold text-on-surface leading-relaxed whitespace-pre-wrap ${!expandedTasks[log.id] && rawTask.length > 130 ? "line-clamp-4" : ""
                                                                            }`}
                                                                        style={
                                                                            !expandedTasks[log.id] && rawTask.length > 130
                                                                                ? {
                                                                                    display: "-webkit-box",
                                                                                    WebkitLineClamp: 4,
                                                                                    WebkitBoxOrient: "vertical",
                                                                                    overflow: "hidden",
                                                                                }
                                                                                : {}
                                                                        }
                                                                    >
                                                                        {rawTask}
                                                                    </div>
                                                                    {rawTask.length > 130 && (
                                                                        <button
                                                                            type="button"
                                                                            onClick={() => toggleExpandTask(log.id)}
                                                                            className="text-[11px] font-bold text-primary hover:underline mt-0.5 inline-flex items-center gap-1 cursor-pointer"
                                                                        >
                                                                            <Icon name="visibility" size={13} />
                                                                            <span>{expandedTasks[log.id] ? "Show Less" : "... View More"}</span>
                                                                        </button>
                                                                    )}
                                                                </div>
                                                            )}
                                                            {logType === 'not_working' ? (
                                                                <div className="flex items-center gap-2 flex-wrap">
                                                                    {rawReason && rawReason.toLowerCase() !== 'not working' ? (
                                                                        <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-rose-50 border border-rose-200 shadow-2xs">
                                                                            <span className="w-1.5 h-1.5 rounded-full bg-rose-500"></span>
                                                                            <span className="text-xs font-bold text-rose-800">Reason:</span>
                                                                            <span className="text-xs font-medium text-slate-800">{rawReason}</span>
                                                                            <button
                                                                                type="button"
                                                                                onClick={() => handleOpenReasonModal(log)}
                                                                                className="ml-1 text-rose-600 hover:text-rose-800 p-0.5 hover:bg-rose-100 rounded transition-colors cursor-pointer"
                                                                                title="Edit Reason"
                                                                            >
                                                                                <Icon name="edit" size={14} />
                                                                            </button>
                                                                        </div>
                                                                    ) : (
                                                                        <button
                                                                            type="button"
                                                                            onClick={() => handleOpenReasonModal(log)}
                                                                            className="inline-flex items-center gap-1.5 px-3 py-1 text-xs font-bold text-rose-700 bg-rose-50 hover:bg-rose-100 border border-dashed border-rose-300 rounded-lg transition-all cursor-pointer shadow-2xs group"
                                                                        >
                                                                            <Icon name="add_circle" size={15} className="text-rose-600 group-hover:scale-110 transition-transform" />
                                                                            <span>Add Reason for Not Working</span>
                                                                        </button>
                                                                    )}
                                                                </div>
                                                            ) : (
                                                                rawReason && (
                                                                    <div className="text-xs text-rose-600 font-medium flex items-center gap-1">
                                                                        <span className="font-semibold text-rose-700">Reason:</span> {rawReason}
                                                                    </div>
                                                                )
                                                            )}
                                                        </>
                                                    );
                                                })()}
                                            </td>
                                            <td className="py-3 px-5 text-center whitespace-nowrap">
                                                <span className="text-xs text-emerald-700 font-semibold bg-emerald-50 px-2.5 py-1 rounded border border-emerald-200 whitespace-nowrap inline-block font-mono">
                                                    {log.startTime}
                                                </span>
                                            </td>
                                            <td className="py-3 px-5 text-center whitespace-nowrap">
                                                <span className="text-xs text-rose-700 font-semibold bg-rose-50 px-2.5 py-1 rounded border border-rose-200 whitespace-nowrap inline-block font-mono">
                                                    {log.endTime || "—"}
                                                </span>
                                            </td>
                                            <td className="py-3 px-5 text-center whitespace-nowrap">
                                                <span className="text-xs text-indigo-800 font-bold bg-indigo-50 px-2.5 py-0.5 rounded border border-indigo-200">
                                                    {log.totalTime || formatMinutesToHours(log.totalMinutes)}
                                                </span>
                                            </td>
                                            <td className="py-3 px-5 text-center">
                                                {log.status === "Pending" || log.status === "Pause" ? (
                                                    <span className="inline-block px-2.5 py-0.5 rounded-full text-[11px] font-bold border bg-amber-50 text-amber-800 border-amber-200">
                                                        Pending
                                                    </span>
                                                ) : (
                                                    <span
                                                        className={`inline-block px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${log.status === "Completed"
                                                            ? "bg-green-50 text-green-800 border-green-200"
                                                            : "bg-blue-50 text-blue-800 border-blue-200"
                                                            }`}
                                                    >
                                                        {log.status}
                                                    </span>
                                                )}
                                            </td>
                                            {/* <td className="py-3 px-5 text-center">
                                            <button
                                                onClick={() => handleDeleteLog(log.id)}
                                                className="p-1.5 text-on-secondary-container hover:text-error hover:bg-surface-container rounded-lg transition-colors cursor-pointer inline-flex items-center justify-center"
                                                title="Delete Log"
                                            >
                                                <Icon name="delete" size={18} />
                                            </button>
                                        </td> */}
                                        </tr>
                                    );
                                })
                            ) : (
                                <tr>
                                    <td colSpan="7" className="py-12 text-center text-sm text-on-surface-variant font-medium">
                                        No matching timesheet logs found.
                                    </td>
                                </tr>
                            )}
                        </tbody>
                    </table>
                </div>
            </div >

            {/* Reason Modal for "Not Working" entries */}
            {isReasonModalOpen && reasonModalLog && (
                <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
                    {/* Backdrop */}
                    <div
                        className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs transition-opacity"
                        onClick={() => !isSavingReason && setIsReasonModalOpen(false)}
                    />

                    {/* Modal Card */}
                    <div className="bg-white rounded-xl shadow-xl w-full max-w-[420px] overflow-visible relative z-10 animate-toast-in border border-outline-variant/30 flex flex-col">
                        {/* Header */}
                        <div className="px-6 py-4 rounded-xl bg-surface-container flex items-center justify-between">
                            <div className="flex items-center gap-2.5">
                                <div className="w-9 h-9 rounded-xl bg-rose-100 text-rose-700 flex items-center justify-center shadow-xs">
                                    <Icon name="edit_note" size={22} />
                                </div>
                                <div>
                                    <h3 className="text-base font-bold text-slate-800">
                                        Reason for Not Working
                                    </h3>
                                    <p className="text-xs text-slate-500 font-medium">
                                        {formatDisplayDate(reasonModalLog.date)} • {reasonModalLog.startTime} - {reasonModalLog.endTime || "Active"} ({reasonModalLog.totalTime || formatMinutesToHours(reasonModalLog.totalMinutes)})
                                    </p>
                                </div>
                            </div>
                            <button
                                type="button"
                                onClick={() => setIsReasonModalOpen(false)}
                                disabled={isSavingReason}
                                className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-700 hover:bg-white/80 transition-colors cursor-pointer"
                            >
                                <Icon name="close" size={18} />
                            </button>
                        </div>

                        {/* Body */}
                        <div className="p-6 space-y-4">

                            {/* Textarea Input */}
                            <div>
                                <label className="block text-xs font-bold text-slate-600 uppercase tracking-wider mb-1.5">
                                    Detailed Reason <span className="text-rose-500">*</span>
                                </label>
                                <textarea
                                    rows="3"
                                    autoFocus
                                    autoComplete="off"
                                    value={reasonText}
                                    onChange={(e) => setReasonText(e.target.value)}
                                    onKeyDown={(e) => {
                                        if (e.key === 'Enter' && !e.shiftKey) {
                                            e.preventDefault();
                                            handleSaveReasonModal();
                                        }
                                    }}
                                    placeholder="Type your reason for not working here... (Press Enter to save)"
                                    className="w-full p-3 text-sm bg-surface-container-lowest border border-outline-variant/40 rounded-xl text-on-surface placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-rose-500/40 focus:border-rose-500 transition-all font-medium resize-none"
                                />
                                <div className="flex items-center justify-between mt-1 text-[11px] text-slate-400">
                                    <span>Press <kbd className="px-1.5 py-0.5 bg-slate-100 border border-slate-200 rounded font-semibold text-slate-600">Enter</kbd> to save, <kbd className="px-1.5 py-0.5 bg-slate-100 border border-slate-200 rounded font-semibold text-slate-600">Shift + Enter</kbd> for newline</span>
                                    <span>{reasonText.length} chars</span>
                                </div>
                            </div>
                        </div>

                        {/* Footer */}
                        <div className="px-6 py-3.5 rounded-xl bg-slate-50 border-t border-slate-100 flex items-center justify-end gap-2.5">
                            <button
                                type="button"
                                onClick={() => setIsReasonModalOpen(false)}
                                disabled={isSavingReason}
                                className="px-4 py-2 text-xs font-bold text-slate-600 hover:text-slate-800 hover:bg-slate-200/60 rounded-lg transition-colors cursor-pointer"
                            >
                                Cancel
                            </button>
                            <button
                                type="button"
                                onClick={handleSaveReasonModal}
                                disabled={isSavingReason || !reasonText.trim()}
                                className="px-5 py-2 bg-rose-600 hover:bg-rose-700 active:scale-95 disabled:opacity-50 text-white rounded-lg text-xs font-bold transition-all cursor-pointer shadow-xs inline-flex items-center gap-1.5"
                            >
                                {isSavingReason ? (
                                    <>
                                        <Icon name="sync" size={16} className="animate-spin" />
                                        <span>Saving...</span>
                                    </>
                                ) : (
                                    <>
                                        <Icon name="check" size={16} />
                                        <span>Save Reason</span>
                                    </>
                                )}
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div >
    );
};

export default TimeSheet;