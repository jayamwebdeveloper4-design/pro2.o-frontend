import Icon from '../../../../components/Icon';
import { TableLoader } from '../../../../components/Loader';
import React, { useState, useEffect, useMemo } from 'react';

import { useParams, useNavigate } from 'react-router-dom';
import { useSelector } from 'react-redux';

import { getEmployeeById, toggleEmployeeReplyAccess, updateEmployeeStatus, createTimeSheet, updateTimeSheet, deleteTimeSheet, getEmployeeTimesheetProjects } from '../../../../api/employeeService';
import { updateLeaveRequest } from '../../../../api/leaveRequestService';
import { useToast } from '../../../../context/ToastContext';
import { useConfirmation } from '../../../../context/ConfirmationContext';
import { formatDisplayDate, formatDateOnly, formatTimeOnly } from '../../../../utils/dateFormatter';
import FormattedDateInput from '../../../../components/FormattedDateInput';
import { AdminNoticeReviewModal, NoticePeriodBanner } from '../../../../components/Notice';
import { formatDisplayTime } from '../../../../utils/TimeValidation';


// ── Helper: resolve backend file URLs ────────────────────────────────────────
const getFileURL = (pathStr) => {
    if (!pathStr) return '';
    if (pathStr.startsWith('http://') || pathStr.startsWith('https://')) return pathStr;
    const backendBase = (import.meta.env.VITE_IMAGE_URL ).replace('/projectManagement/api', '');
    return `${backendBase}${pathStr}`;  
};

// ── Helper: parse 12h or 24h time string to minutes ──────────────────────────
const parseTime12hToMinutes = (timeStr) => {
    if (!timeStr) return 0;
    const trimmed = String(timeStr).trim();
    const match = trimmed.match(/^(\d{1,2}):(\d{2})(?::\d{2})?\s*(AM|PM)?$/i);
    if (!match) return 0;
    let [_, hours, minutes, ampm] = match;
    hours = parseInt(hours, 10);
    minutes = parseInt(minutes, 10);
    if (ampm) {
        const isPm = ampm.toUpperCase() === 'PM';
        if (isPm && hours < 12) hours += 12;
        if (!isPm && hours === 12) hours = 0;
    }
    return hours * 60 + minutes;
};

// ── Helper: calculate time duration string between two times ─────────────────
const calculateTimeDuration = (start, end) => {
    if (!start || !end) return '';
    const m1 = parseTime12hToMinutes(start);
    const m2 = parseTime12hToMinutes(end);
    if (!m1 || !m2 || m2 <= m1) return '';
    const diff = m2 - m1;
    const hours = Math.floor(diff / 60);
    const mins = diff % 60;
    if (hours > 0 && mins > 0) return `${hours} hr${hours > 1 ? 's' : ''} ${mins} min${mins > 1 ? 's' : ''}`;
    if (hours > 0) return `${hours} hr${hours > 1 ? 's' : ''}`;
    return `${mins} min${mins > 1 ? 's' : ''}`;
};

// ── Helper: convert 12h or date-time string to 24h HH:MM for time input ────────
const convertTo24Hour = (timeStr) => {
    if (!timeStr) return '';
    const trimmed = String(timeStr).trim();
    if (/^\d{2}:\d{2}$/.test(trimmed)) return trimmed;
    const match = trimmed.match(/^(\d{1,2}):(\d{2})\s*(AM|PM)?$/i);
    if (!match) return '';
    let [_, hours, minutes, ampm] = match;
    let h = parseInt(hours, 10);
    const m = minutes.padStart(2, '0');
    if (ampm) {
        const isPm = ampm.toUpperCase() === 'PM';
        if (isPm && h < 12) h += 12;
        if (!isPm && h === 12) h = 0;
    }
    return `${String(h).padStart(2, '0')}:${m}`;
};

// ── Helper: calculate preview duration between two 24h HH:MM times ───────────
const calculateDurationPreview = (startTime24, endTime24) => {
    if (!startTime24 || !endTime24) return null;
    const [h1, m1] = startTime24.split(':').map(Number);
    const [h2, m2] = endTime24.split(':').map(Number);
    if (isNaN(h1) || isNaN(m1) || isNaN(h2) || isNaN(m2)) return null;
    let totalMinutes = (h2 * 60 + m2) - (h1 * 60 + m1);
    if (totalMinutes <= 0) return { error: 'End time must be after start time (cannot be the same)', minutes: 0 };
    const hours = Math.floor(totalMinutes / 60);
    const mins = totalMinutes % 60;
    let formatted = '';
    if (hours > 0) formatted += `${hours} hr${hours > 1 ? 's' : ''} `;
    if (mins > 0 || hours === 0) formatted += `${mins} min${mins !== 1 ? 's' : ''}`;
    return { formatted: formatted.trim(), minutes: totalMinutes };
};

// ── Calculate experience from joining date ────────────────────────────────────
const calculateExperience = (joinDateStr) => {
    if (!joinDateStr) return '0 days';
    const join = new Date(joinDateStr);
    const today = new Date();
    if (isNaN(join.getTime())) return '0 days';

    let years = today.getFullYear() - join.getFullYear();
    let months = today.getMonth() - join.getMonth();
    let days = today.getDate() - join.getDate();

    // Borrow a month if days are negative
    if (days < 0) {
        months -= 1;
        const prevMonthEnd = new Date(today.getFullYear(), today.getMonth(), 0);
        days += prevMonthEnd.getDate();
    }
    // Borrow a year if months are negative
    if (months < 0) {
        years -= 1;
        months += 12;
    }
    years = Math.max(0, years);
    months = Math.max(0, months);
    days = Math.max(0, days);

    if (years >= 1) {
        const y = `${years} yr${years !== 1 ? 's' : ''}`;
        const m = months > 0 ? ` ${months} month${months !== 1 ? 's' : ''}` : '';
        return `${y}${m}`;
    } else if (months >= 1) {
        const m = `${months} month${months !== 1 ? 's' : ''}`;
        const d = days > 0 ? ` ${days} day${days !== 1 ? 's' : ''}` : '';
        return `${m}${d}`;
    } else {
        return `${days} day${days !== 1 ? 's' : ''}`;
    }
};

const isCoordinatorEmp = (employee) => {
    if (!employee) return false;
    const dType = String(employee.designationType || employee.positionType || "").toLowerCase();
    const pos = String(employee.position || "").toLowerCase();
    return (
        dType.includes("coord") ||
        dType.includes("co-ord") ||
        pos.includes("coord") ||
        pos.includes("co-ord")
    );
};

const formatMinutes = (minutes) => {
    if (!minutes || minutes <= 0) return "0 hrs";
    const hours = Math.floor(minutes / 60);
    const mins = minutes % 60;
    if (hours === 0) return `${mins} min${mins !== 1 ? "s" : ""}`;
    if (mins === 0) return `${hours} hr${hours !== 1 ? "s" : ""}`;
    return `${hours} hr${hours !== 1 ? "s" : ""} ${mins} min${mins !== 1 ? "s" : ""}`;
};

// ── Status badge helper ───────────────────────────────────────────────────────
function StatusBadge({ status }) {
    const map = {
        Active: 'bg-emerald-50 text-emerald-700 border-emerald-200',
        'In Progress': 'bg-blue-50 text-blue-700 border-blue-200',
        Pending: 'bg-orange-50 text-orange-700 border-orange-200',
        Completed: 'bg-slate-100 text-slate-600 border-slate-200',
        'On Hold': 'bg-amber-50 text-amber-700 border-amber-200',
    };
    const cls = map[status] || 'bg-gray-100 text-gray-600 border-gray-200';
    return (
        <span className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full border ${cls}`}>
            {status}
        </span>
    );
}

// ── Timesheet status badge helper ─────────────────────────────────────────────
function TimesheetStatusBadge({ status }) {
    if (!status || status === '-') {
        return <span className="text-slate-400 font-semibold">—</span>;
    }
    const map = {
        Completed: 'bg-emerald-50 text-emerald-700 border-emerald-200',
        Pending: 'bg-amber-50 text-amber-700 border-amber-200',
        Launch: 'bg-blue-50 text-blue-700 border-blue-200',
    };
    const cls = map[status] || 'bg-gray-100 text-gray-600 border-gray-200';
    return (
        <span className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full border ${cls}`}>
            {status}
        </span>
    );
}

// ── Leave status badge helper ──────────────────────────────────────────────────
function LeaveStatusBadge({ status }) {
    const map = {
        Approved: 'bg-emerald-50 text-emerald-700 border-emerald-200',
        Pending: 'bg-amber-50 text-amber-700 border-amber-200',
        Rejected: 'bg-rose-50 text-rose-700 border-rose-200',
    };
    const cls = map[status] || 'bg-gray-100 text-gray-600 border-gray-200';
    return (
        <span className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full border ${cls}`}>
            {status}
        </span>
    );
}

// ── Info row used inside the details grid ─────────────────────────────────────
function InfoRow({ label, value }) {
    return (
        <div>
            <span className="block text-[10px] font-bold uppercase tracking-wider text-on-surface-variant/60 mb-0.5">
                {label}
            </span>
            <span className="text-sm font-semibold text-on-surface">{value || '—'}</span>
        </div>
    );
}


// ── Helper: get current date in YYYY-MM-DD format (Asia/Kolkata / local) ───────
const getTodayDateStr = () => {
    try {
        return new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
    } catch (_) {
        const today = new Date();
        const yyyy = today.getFullYear();
        const mm = String(today.getMonth() + 1).padStart(2, '0');
        const dd = String(today.getDate()).padStart(2, '0');
        return `${yyyy}-${mm}-${dd}`;
    }
};

// ── Main component ────────────────────────────────────────────────────────────
function ViewEmployee() {
    const { employeeId } = useParams();
    const navigate = useNavigate();

    const toast = useToast();
    const confirm = useConfirmation();
    const user = useSelector((state) => state.auth.user);
    const isAdmin = user?.role === 'admin';
    const canEditEmployee = isAdmin || !!user?.permissions?.employees?.edit;
    const canViewTimeLog = isAdmin || !!user?.permissions?.timeLog?.view || (user?.permissions?.timeLog === undefined && !!user?.permissions?.employees?.view);
    const canEditTimeLog = isAdmin || !!user?.permissions?.timeLog?.edit || (user?.permissions?.timeLog === undefined && !!user?.permissions?.employees?.edit);
    const canDeleteTimeLog = isAdmin || !!user?.permissions?.timeLog?.delete || !!user?.permissions?.timeLog?.edit || (user?.permissions?.timeLog === undefined && (!!user?.permissions?.employees?.delete || !!user?.permissions?.employees?.edit));
    const canViewLeave = isAdmin || !!user?.permissions?.leaveRequests?.view || !!user?.permissions?.leaveRequest?.view || (user?.permissions?.leaveRequests === undefined && !!user?.permissions?.employees?.view);
    const canEditLeave = isAdmin || !!user?.permissions?.leaveRequests?.edit || !!user?.permissions?.leaveRequest?.edit || (user?.permissions?.leaveRequests === undefined && !!user?.permissions?.employees?.edit);

    const [emp, setEmp] = useState(null);
    const [isLoading, setIsLoading] = useState(true);
    const [isUpdatingStatus, setIsUpdatingStatus] = useState(false);
    const [notFound, setNotFound] = useState(false);
    const [leaveRequests, setLeaveRequests] = useState([]);
    const [isLeaveModalOpen, setIsLeaveModalOpen] = useState(false);
    const [selectedLeaveReq, setSelectedLeaveReq] = useState(null);
    const [isNoticeModalOpen, setIsNoticeModalOpen] = useState(false);
    const [selectedNoticeReq, setSelectedNoticeReq] = useState(null);
    const [leaveDecisionStatus, setLeaveDecisionStatus] = useState('Approved');
    const [leaveReplyText, setLeaveReplyText] = useState('');
    const [isSubmittingLeave, setIsSubmittingLeave] = useState(false);
    const [activeTab, setActiveTab] = useState(canViewTimeLog ? 'timelog' : 'projects');

    const [filterDate, setFilterDate] = useState(() => getTodayDateStr());
    const [taskFilterDate, setTaskFilterDate] = useState(() => getTodayDateStr());
    const [isTasksLoading, setIsTasksLoading] = useState(false);

    const [isTimelogLoading, setIsTimelogLoading] = useState(false);

    // ── Timesheet Add / Edit Modal State ─────────────────────────────────────
    const [isTimesheetModalOpen, setIsTimesheetModalOpen] = useState(false);
    const [isEditingTimesheet, setIsEditingTimesheet] = useState(false);
    const [editingTimesheetId, setEditingTimesheetId] = useState(null);
    const [timesheetProjects, setTimesheetProjects] = useState([]);
    const [isProjectsLoading, setIsProjectsLoading] = useState(false);
    const [isSubmittingTimesheet, setIsSubmittingTimesheet] = useState(false);

    // ── Accept Not Working to Working Modal State ────────────────────────────
    const [isAcceptModalOpen, setIsAcceptModalOpen] = useState(false);
    const [acceptingLog, setAcceptingLog] = useState(null);
    const [isSubmittingAccept, setIsSubmittingAccept] = useState(false);

    // Form fields
    const [tsFormType, setTsFormType] = useState('Project'); // 'Project' | 'Other'
    const [tsFormProjectId, setTsFormProjectId] = useState('');
    const [tsFormModuleId, setTsFormModuleId] = useState('');
    const [tsFormSubModuleId, setTsFormSubModuleId] = useState('');
    const [tsFormTaskId, setTsFormTaskId] = useState('');
    const [tsFormDate, setTsFormDate] = useState('');
    const [tsFormStartTime, setTsFormStartTime] = useState('');
    const [tsFormEndTime, setTsFormEndTime] = useState('');
    const [tsFormDescription, setTsFormDescription] = useState('');
    const [tsFormStatus, setTsFormStatus] = useState('Completed');

    const loadTimesheetProjects = async () => {
        try {
            setIsProjectsLoading(true);
            const res = await getEmployeeTimesheetProjects(employeeId);
            if (res && res.success) {
                setTimesheetProjects(res.projects || []);
                return res.projects || [];
            }
        } catch (err) {
            console.error('Failed to load employee projects for timesheet:', err);
            toast?.error ? toast.error('Failed to load employee projects') : null;
        } finally {
            setIsProjectsLoading(false);
        }
        return [];
    };

    const handleOpenAddTimesheet = async () => {
        setIsEditingTimesheet(false);
        setEditingTimesheetId(null);
        setTsFormType('Project');
        setTsFormProjectId('');
        setTsFormModuleId('');
        setTsFormSubModuleId('');
        setTsFormTaskId('');
        setTsFormDate(filterDate || new Date().toISOString().split('T')[0]);
        setTsFormStartTime('');
        setTsFormEndTime('');
        setTsFormDescription('');
        setTsFormStatus('Completed');
        setIsTimesheetModalOpen(true);
        await loadTimesheetProjects();
    };

    const handleOpenEditTimesheet = async (log) => {
        setIsEditingTimesheet(true);
        setEditingTimesheetId(log._id || log.id);
        const logDate = log.date || (log.startTime && log.startTime.includes('-') ? log.startTime.split('T')[0] : filterDate);
        setTsFormDate(logDate || filterDate);
        setTsFormStartTime(convertTo24Hour(log.startTime || log.startingTime));
        setTsFormEndTime(convertTo24Hour(log.endTime || log.endingTime));
        setTsFormDescription(log.taskDetails || log.workDone || '');
        setTsFormStatus(log.status === 'Completed' ? 'Completed' : 'Pending');

        const projId = log.projectId ? String(log.projectId._id || log.projectId) : '';
        const isOther = !projId;

        setTsFormType(isOther ? 'Other' : 'Project');
        setTsFormProjectId(projId);
        setTsFormModuleId(log.moduleId ? String(log.moduleId) : '');
        setTsFormSubModuleId(log.subModuleId ? String(log.subModuleId) : '');
        setTsFormTaskId(log.taskId ? String(log.taskId) : '');

        setIsTimesheetModalOpen(true);
        await loadTimesheetProjects();
    };

    const handleCloseTimesheetModal = () => {
        setIsTimesheetModalOpen(false);
        setIsEditingTimesheet(false);
        setEditingTimesheetId(null);
        setTsFormType('Project');
    };

    const handleSubmitTimesheet = async (e) => {
        if (e) e.preventDefault();

        if (!tsFormDate) {
            toast.error('Please select a date');
            return;
        }
        if (tsFormType === 'Project' && !tsFormProjectId) {
            toast.error('Please select a project');
            return;
        }
        if (!tsFormStartTime) {
            toast.error('Please provide a start time');
            return;
        }
        if (!tsFormEndTime) {
            toast.error('Please provide an end time');
            return;
        }
        const duration = calculateDurationPreview(tsFormStartTime, tsFormEndTime);
        if (duration?.error) {
            toast.error(duration.error);
            return;
        }
        if (!tsFormDescription || !tsFormDescription.trim()) {
            toast.error('Please enter a work description');
            return;
        }

        try {
            setIsSubmittingTimesheet(true);
            const payload = {
                employeeId: employeeId,
                date: tsFormDate,
                startTime: tsFormStartTime,
                endTime: tsFormEndTime,
                status: tsFormStatus,
                projectId: tsFormType === 'Project' ? (tsFormProjectId || null) : null,
                customProjectName: tsFormType === 'Other' ? 'Other' : null,
                moduleId: tsFormType === 'Project' ? (tsFormModuleId || null) : null,
                subModuleId: tsFormType === 'Project' ? (tsFormSubModuleId || null) : null,
                taskId: tsFormType === 'Project' ? (tsFormTaskId || null) : null,
                taskDetails: tsFormDescription.trim(),
                entryType: 'working'
            };

            if (isEditingTimesheet && editingTimesheetId) {
                const res = await updateTimeSheet(editingTimesheetId, payload);
                toast.success(res.message || 'Timesheet updated successfully');
            } else {
                const res = await createTimeSheet(payload);
                toast.success(res.message || 'Timesheet created successfully');
            }

            handleCloseTimesheetModal();
            await fetchTimelogForDate(filterDate);
            await fetchEmployee(filterDate, taskFilterDate);
        } catch (err) {
            console.error('Error saving timesheet:', err);
            const msg = err.response?.data?.message || err.message || 'Failed to save timesheet entry';
            toast.error(msg);
        } finally {
            setIsSubmittingTimesheet(false);
        }
    };

    const handleOpenAcceptModal = (log) => {
        setAcceptingLog(log);
        setIsAcceptModalOpen(true);
    };

    const handleCloseAcceptModal = () => {
        setIsAcceptModalOpen(false);
        setAcceptingLog(null);
    };

    const handleConfirmAcceptNotWorking = async (e) => {
        if (e) e.preventDefault();
        if (!acceptingLog) return;

        try {
            setIsSubmittingAccept(true);
            const payload = {
                entryType: 'working',
                isAcceptedByAdmin: true,
                customProjectName: 'Other',
                taskDetails: acceptingLog.taskDetails && acceptingLog.taskDetails.toLowerCase() !== 'not working' && !acceptingLog.taskDetails.toLowerCase().startsWith('reason:') ? acceptingLog.taskDetails : 'Not Working',
                reason: acceptingLog.reason || "",
                status: 'Completed'
            };

            const logId = acceptingLog._id || acceptingLog.id;
            const res = await updateTimeSheet(logId, payload);
            toast.success(res.message || 'Time log accepted as Working successfully');
            handleCloseAcceptModal();
            await fetchTimelogForDate(filterDate);
            await fetchEmployee(filterDate, taskFilterDate);
        } catch (err) {
            console.error('Error accepting not working timelog:', err);
            const msg = err.response?.data?.message || err.message || 'Failed to accept timelog as working';
            toast.error(msg);
        } finally {
            setIsSubmittingAccept(false);
        }
    };

    const handleDeleteTimesheet = async (log) => {
        const logId = log._id || log.id;
        if (!logId) {
            toast.error('Invalid timesheet entry ID');
            return;
        }

        const taskName = (log.taskDetails || log.workDone || log.projectName || 'Timesheet Entry').trim();
        const isConfirmed = await confirm({
            title: 'Delete Timesheet Entry',
            message: `Are you sure you want to delete this timesheet entry ("${taskName}")? This action cannot be undone.`,
            confirmText: 'Delete',
            cancelText: 'Cancel',
            type: 'danger'
        });
        if (!isConfirmed) return;

        try {
            await deleteTimeSheet(logId);

            // ✅ Remove only deleted records from UI immediately
            setEmp(prev => {
                if (!prev) return prev;
                return {
                    ...prev,
                    timeSheets: (prev.timeSheets || []).filter(item => {
                        const itemId = String(item._id || item.id || '');
                        return itemId !== String(logId);
                    })
                };
            });

            toast.success('Timesheet entry deleted successfully.');
            // Sync with backend in background to keep totals and recalculations up-to-date
            fetchTimelogForDate(filterDate);
        } catch (err) {
            console.error('Failed to delete timesheet entry:', err);
            const msg = err.response?.data?.message || err.message || 'Failed to delete timesheet entry.';
            toast.error(msg);
        }
    };

    const fetchEmployee = async (dateParam = filterDate, taskDateParam = taskFilterDate) => {
        try {
            setIsLoading(true);
            const queryParams = {
                ...(dateParam ? { date: dateParam } : {}),
                ...(taskDateParam ? { taskDate: taskDateParam } : {})
            };
            const res = await getEmployeeById(employeeId, queryParams);
            if (res.success && res.employee) {
                setEmp(res.employee);
                const leaves = (res.employee.leaveRequests || []).map(r => ({ ...r, isNotice: false }));
                const notices = (res.employee.noticeRequests || []).map(r => ({
                    ...r,
                    id: r._id,
                    isNotice: true,
                    leaveType: 'Notice Request',
                    reason: r.reason,
                    startDate: r.noticeStartDate || r.startDate || r.createdAt,
                    totalDays: 60,
                    requestedAt: r.createdAt || r.requestedAt,
                    adminReply: r.rejectionReason || r.adminRemarks
                }));
                const merged = [...leaves, ...notices].sort(
                    (a, b) => new Date(b.createdAt || b.requestedAt || 0) - new Date(a.createdAt || a.requestedAt || 0)
                );
                setLeaveRequests(merged);
            } else {
                setNotFound(true);
            }
        } catch (err) {
            console.error('fetchEmployee error:', err);
            setNotFound(true);
        } finally {
            setIsLoading(false);
        }
    };

    const fetchTimelogForDate = async (selectedDate) => {
        try {
            setIsTimelogLoading(true);
            const queryParams = {
                ...(selectedDate ? { date: selectedDate } : {}),
                ...(taskFilterDate ? { taskDate: taskFilterDate } : {})
            };
            const res = await getEmployeeById(employeeId, queryParams);
            if (res.success && res.employee) {
                setEmp(prev => ({
                    ...prev,
                    timeSheets: res.employee.timeSheets || []
                }));
            }
        } catch (err) {
            console.error('fetchTimelogForDate error:', err);
        } finally {
            setIsTimelogLoading(false);
        }
    };

    const fetchTasksForDate = async (selectedTaskDate) => {
        try {
            setIsTasksLoading(true);
            const queryParams = {
                ...(filterDate ? { date: filterDate } : {}),
                ...(selectedTaskDate ? { taskDate: selectedTaskDate } : {})
            };
            const res = await getEmployeeById(employeeId, queryParams);
            if (res.success && res.employee) {
                setEmp(prev => ({
                    ...prev,
                    assignedTasks: res.employee.assignedTasks || [],
                    coordinatorTasks: res.employee.coordinatorTasks || [],
                    ongoingtask: res.employee.ongoingtask || []
                }));
            }
        } catch (err) {
            console.error('fetchTasksForDate error:', err);
        } finally {
            setIsTasksLoading(false);
        }
    };

    useEffect(() => {
        fetchEmployee(filterDate, taskFilterDate);
    }, [employeeId]);

    const handleDateChange = (newDate) => {
        setFilterDate(newDate);
        fetchTimelogForDate(newDate);
    };

    const handleTaskDateChange = (newTaskDate) => {
        setTaskFilterDate(newTaskDate);
        fetchTasksForDate(newTaskDate);
    };

    // ── Timesheet filter & mapping logic (computed before early returns to preserve hook order) ──
    const timesheetLogs = emp?.timeSheets || [];

    const sortedLogs = useMemo(() => {
        return [...timesheetLogs].sort((a, b) => {
            const dateA = a.date ? new Date(a.date) : new Date(0);
            const dateB = b.date ? new Date(b.date) : new Date(0);
            if (dateA.getTime() !== dateB.getTime()) {
                return dateB - dateA;
            }

            const startA = parseTime12hToMinutes(a.startTime || a.startingTime);
            const startB = parseTime12hToMinutes(b.startTime || b.startingTime);
            if (startA !== startB) {
                return startB - startA;
            }

            const endA = parseTime12hToMinutes(a.endTime || a.endingTime);
            const endB = parseTime12hToMinutes(b.endTime || b.endingTime);
            if (endA !== endB) {
                return endB - endA;
            }

            const createdA = a.createdAt ? new Date(a.createdAt).getTime() : 0;
            const createdB = b.createdAt ? new Date(b.createdAt).getTime() : 0;
            if (createdA !== createdB) {
                return createdB - createdA;
            }

            const idA = String(a._id || a.id || '');
            const idB = String(b._id || b.id || '');
            if (idA.length === 24 && idB.length === 24) {
                return parseInt(idB.substring(0, 8), 16) - parseInt(idA.substring(0, 8), 16);
            }
            return 0;
        });
    }, [timesheetLogs]);

    const filteredLogs = useMemo(() => {
        return sortedLogs.filter((log) => {
            if (log.startTime && log.endTime) {
                const s = parseTime12hToMinutes(log.startTime || log.startingTime);
                const e = parseTime12hToMinutes(log.endTime || log.endingTime);
                if (s > 0 && e > 0 && e <= s) return false;
            }
            if (!filterDate) return true;
            const logDateStr = log.date || (log.startTime && log.startTime.includes('-') ? log.startTime.split('T')[0] : '');
            return log.date === filterDate || logDateStr === filterDate;
        });
    }, [sortedLogs, filterDate]);

    // ── Calculate distinct category times for time logs (Working, Break, No Task, Not Working, Permission) ──
    const timeStats = useMemo(() => {
        let working = 0;
        let breakTime = 0;
        let noTask = 0;
        let notWorking = 0;
        let permission = 0;

        filteredLogs.forEach((log) => {
            let mins = 0;
            if (typeof log.totalMinutes === 'number' && log.totalMinutes > 0) {
                mins = log.totalMinutes;
            } else if (log.workedHours && !isNaN(parseFloat(log.workedHours))) {
                mins = Math.round(parseFloat(log.workedHours) * 60);
            } else if (log.startTime && log.endTime) {
                const s = parseTime12hToMinutes(log.startTime);
                const e = parseTime12hToMinutes(log.endTime);
                if (e > s) mins = e - s;
            }

            const logDetailsLower = (log.taskDetails || '').trim().toLowerCase();
            const projNameLower = (log.projectName || '').trim().toLowerCase();

            const isPermission = log.entryType === 'permission' ||
                projNameLower === 'permission' ||
                logDetailsLower.startsWith('permission');

            const isAcceptedNotWorking = Boolean(log.isAcceptedByAdmin && !isPermission);

            const baseType = isPermission ? 'permission' : (
                isAcceptedNotWorking ? 'working' : (
                    log.projectId ? 'working' : (
                        log.entryType && ['working', 'break', 'no_task', 'not_working', 'permission'].includes(log.entryType) ? (
                            (log.entryType === 'not_working' && logDetailsLower && logDetailsLower !== 'not working' && !logDetailsLower.startsWith('reason:')) ? 'working' :
                            (log.entryType === 'no_task' && logDetailsLower && logDetailsLower !== 'no task') ? 'working' :
                            log.entryType
                        ) : (
                            logDetailsLower === 'no task' ? 'no_task' :
                            logDetailsLower === 'not working' ? 'not_working' :
                            (logDetailsLower === 'lunch break' || logDetailsLower === 'break') ? 'break' :
                            'working'
                        )
                    )
                )
            );

            if (baseType === 'break') breakTime += mins;
            else if (baseType === 'no_task') noTask += mins;
            else if (baseType === 'not_working') notWorking += mins;
            else if (baseType === 'permission') permission += mins;
            else working += mins;
        });

        const formatMins = (m) => {
            const h = Math.floor(m / 60);
            const min = m % 60;
            if (h === 0) return `${min}m`;
            if (min === 0) return `${h}h`;
            return `${h}h ${min}m`;
        };

        return {
            working: formatMins(working),
            breakTime: formatMins(breakTime),
            noTask: formatMins(noTask),
            notWorking: formatMins(notWorking),
            permission: formatMins(permission),
            rawWorking: working,
            rawBreak: breakTime,
            rawNoTask: noTask,
            rawNotWorking: notWorking,
            rawPermission: permission
        };
    }, [filteredLogs]);

    // ── Loading ────────────────────────────────────────────────────────────────
    if (isLoading) {
        return (
            <div className="flex items-center justify-center min-h-[400px]">
                <div className="text-center space-y-2">
                    <Icon name="sync" size={52} className="text-primary animate-spin" />
                </div>
            </div>
        );
    }

    // ── Not found ──────────────────────────────────────────────────────────────
    if (notFound || !emp) {
        return (
            <div className="space-y-6 flex flex-col items-center justify-center py-24">
                <Icon name="person_off" size={56} className="text-on-surface-variant/40" />
                <p className="text-on-surface-variant font-semibold">Employee not found.</p>
                <button
                    onClick={() => navigate('/admin/employees')}
                    className="px-6 py-2.5 bg-primary text-white rounded-lg font-bold text-sm hover:brightness-110 transition-all cursor-pointer"
                >
                    Back to Employees
                </button>
            </div>
        );
    }

    const proofURL = emp.proof ? getFileURL(emp.proof) : null;
    const photoURL = emp.photo ? getFileURL(emp.photo) : null;
    const experience = calculateExperience(emp.joiningDate);
    const isInactiveOrRelieved = emp.status === 'Inactive' || emp.status === 'Relieved';

    // ── Ongoing assigned projects provided by getEmployeeById ────────────────
    const assignedProjects = emp?.assignedProjects || emp?.projects || [];
    const isCoordinator = isCoordinatorEmp(emp);
    const allAssignedTasks = emp?.assignedTasks || emp?.coordinatorTasks || emp?.ongoingtask || [];
    const assignedTasks = allAssignedTasks.filter((task) => {
        if (!taskFilterDate) return true;
        const taskCreatedDate = task.createdAt
            ? new Date(task.createdAt).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' })
            : '';
        if (taskCreatedDate === taskFilterDate) return true;
        if (Array.isArray(task.logs)) {
            return task.logs.some(l => {
                if (l.date === taskFilterDate) return true;
                if (l.startTime) {
                    const lDate = new Date(l.startTime).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
                    return lDate === taskFilterDate;
                }
                return false;
            });
        }
        return false;
    });

    // ── Timesheet Form Cascading Selections ─────────────────────────────────
    const selectedProject = timesheetProjects.find(p => String(p._id) === String(tsFormProjectId));
    const availableModules = selectedProject?.modules || [];
    const selectedModule = availableModules.find(m => String(m._id) === String(tsFormModuleId));
    const availableSubModules = selectedModule?.subModules || [];
    const selectedSubModule = availableSubModules.find(s => String(s._id) === String(tsFormSubModuleId));
    const availableTasks = selectedSubModule?.tasks || [];
    const selectedTask = availableTasks.find(t => String(t._id || t.taskId) === String(tsFormTaskId));

    const durationPreview = calculateDurationPreview(tsFormStartTime, tsFormEndTime);

    // ── Leave Request Modal Handlers ─────────────────────────────────────────
    const handleOpenLeaveModal = (req) => {
        if (req.isNotice) {
            setSelectedNoticeReq(req);
            setIsNoticeModalOpen(true);
            return;
        }
        setSelectedLeaveReq(req);
        setLeaveDecisionStatus(req.status === 'Pending' ? 'Approved' : req.status);
        setLeaveReplyText(req.replyMsg || '');
        setIsLeaveModalOpen(true);
    };

    const handleCloseLeaveModal = () => {
        setIsLeaveModalOpen(false);
        setSelectedLeaveReq(null);
        setLeaveReplyText('');
    };

    const handleLeaveSubmit = async (e) => {
        e.preventDefault();
        if (!selectedLeaveReq) return;
        try {
            setIsSubmittingLeave(true);
            const res = await updateLeaveRequest(selectedLeaveReq.id, {
                status: leaveDecisionStatus,
                replyMsg: leaveReplyText
            });
            if (res.success) {
                toast.success(`Leave request updated to ${leaveDecisionStatus}`);
                fetchEmployee(filterDate, taskFilterDate);
                handleCloseLeaveModal();
            }
        } catch (err) {
            console.error('Error updating leave request:', err);
            toast.error('Failed to update leave request');
        } finally {
            setIsSubmittingLeave(false);
        }
    };

    // ── Direct Employee Status Toggle Handler (Active <-> Inactive) ───────────
    const handleToggleEmployeeStatus = (targetStatus) => {
        if (!emp) return;
        const currentStatus = emp.status || 'Active';
        const nextStatus = targetStatus || (currentStatus === 'Inactive' ? 'Active' : 'Inactive');
        const isActivating = nextStatus === 'Active';

        confirm({
            title: isActivating ? 'Activate Employee' : 'Deactivate Employee',
            message: isActivating
                ? `Are you sure you want to activate "${emp.name}"? They will regain access to log into the employee portal.`
                : `Are you sure you want to mark "${emp.name}" as Inactive? They will be blocked from logging in until reactivated.`,
            confirmText: isActivating ? 'Make Active' : 'Make Inactive',
            type: isActivating ? 'primary' : 'danger',
            onConfirm: async () => {
                try {
                    setIsUpdatingStatus(true);
                    const res = await updateEmployeeStatus(emp._id || emp.id, nextStatus);
                    if (res && res.success) {
                        setEmp(prev => ({ ...prev, status: nextStatus }));
                        toast.success(`Employee "${emp.name}" status changed to ${nextStatus}`);
                    } else {
                        toast.error(res?.message || 'Failed to update employee status');
                    }
                } catch (err) {
                    console.error('Error toggling status:', err);
                    toast.error(err.response?.data?.message || 'Failed to update employee status');
                } finally {
                    setIsUpdatingStatus(false);
                }
            }
        });
    };

    return (
        <div className="space-y-6">

            {/* ── Page header ──────────────────────────────────────────────────── */}
            <div className="flex justify-between items-center gap-3">
                <div>
                    <h2 className="text-headline-lg font-headline-lg text-on-surface leading-tight">Employee Profile</h2>
                    <p className="text-body-sm text-on-surface-variant mt-0.5">Full details and assigned projects</p>
                </div>
                <button
                    onClick={() => navigate('/admin/employees')}
                    className="px-5 py-2 border border-outline-variant/30 text-on-surface hover:text-primary hover:border-primary/50 hover:bg-primary/5 rounded-lg font-bold text-label-md transition-colors cursor-pointer flex items-center gap-1.5"
                >
                    <Icon name="arrow_back" size={18} />
                    Back to List
                </button>
            </div>

            {/* ── Employee card ─────────────────────────────────────────────────── */}
            <div className="bg-white rounded-2xl border border-outline-variant/30 shadow-sm overflow-hidden">

                {/* Top banner */}
                <div className="h-16 bg-gradient-to-r from-primary/80 via-primary to-primary/60" />

                {/* Avatar + name row */}
                <div className="pt-2 px-6 pb-5">
                    <div className="flex flex-col sm:flex-row sm:items-end gap-4 -mt-10">
                        {/* Photo */}
                        <div className="flex-shrink-0">
                            {photoURL ? (
                                <img
                                    src={photoURL}
                                    alt={emp.name}
                                    className="w-20 h-20 rounded-xl object-cover border-4 border-white shadow-md"
                                />
                            ) : (
                                <div className="w-20 h-20 rounded-xl bg-primary/10 text-primary flex items-center justify-center font-extrabold text-2xl border-4 border-white shadow-md">
                                    {emp.name.charAt(0)}
                                </div>
                            )}
                        </div>

                        {/* Name + position */}
                        <div className="flex-1 min-w-0 pb-1">
                            <h3 className="text-title-lg font-extrabold text-on-surface leading-tight truncate">
                                {emp.name}
                            </h3>
                            <p className="text-sm text-on-surface-variant font-medium">{emp.position || '—'}</p>
                        </div>

                        {/* Status & Experience badges */}
                        <div className="flex items-center gap-2 pb-1 flex-wrap">
                            {emp.status === 'Notice Period' ? (() => {
                                const lastDate = emp.noticePeriod?.calculatedEndDate || emp.noticePeriod?.originalEndDate;
                                let daysRemaining = null;
                                if (lastDate) {
                                    const end = new Date(lastDate);
                                    const now = new Date();
                                    if (!isNaN(end.getTime())) {
                                        end.setHours(23, 59, 59, 999);
                                        now.setHours(0, 0, 0, 0);
                                        daysRemaining = Math.ceil((end - now) / (1000 * 60 * 60 * 24));
                                    }
                                }
                                return (
                                    <span
                                        className="bg-purple-50 text-purple-700 border border-purple-200 text-xs px-3 py-1 rounded-full font-bold flex items-center gap-1.5 shadow-2xs"
                                        title={`Notice Period active until ${formatDateOnly(lastDate)}`}
                                    >
                                        <Icon name="hourglass_top" size={14} className="text-purple-600" />
                                        Notice Period: {formatDateOnly(lastDate) || '—'}
                                        {daysRemaining !== null && daysRemaining > 0 && ` (${daysRemaining} days remaining)`}
                                        {daysRemaining === 0 && ' (Final Day Today)'}
                                    </span>
                                );
                            })() : (emp.status === 'Inactive' || emp.status === 'Relieved') ? (
                                <span className="bg-rose-50 text-rose-700 border border-rose-200 text-xs px-3 py-1 rounded-full font-bold flex items-center gap-1 shadow-2xs">
                                    <Icon name="cancel" size={14} className="text-rose-600" />
                                    Inactive
                                </span>
                            ) : (
                                <span className="bg-emerald-50 text-emerald-700 border border-emerald-200 text-xs px-3 py-1 rounded-full font-bold flex items-center gap-1 shadow-2xs">
                                    <Icon name="check_circle" size={14} className="text-emerald-600" />
                                    Active
                                </span>
                            )}

                            <span className="bg-emerald-50 text-emerald-700 border border-emerald-200 text-xs px-3 py-1 rounded-full font-bold">
                                {experience}
                            </span>
                            <button
                                type="button"
                                onClick={async () => {
                                    const newStatus = !emp.replyAccess;
                                    setEmp(prev => ({ ...prev, replyAccess: newStatus }));
                                    try {
                                        const res = await toggleEmployeeReplyAccess(emp._id || emp.id, newStatus);
                                        if (res && res.success) {
                                            toast.success(`Reply access for ${emp.name} turned ${newStatus ? 'ON' : 'OFF'}`);
                                        } else {
                                            setEmp(prev => ({ ...prev, replyAccess: !newStatus }));
                                            toast.error(res?.message || 'Failed to update reply access');
                                        }
                                    } catch (e) {
                                        setEmp(prev => ({ ...prev, replyAccess: !newStatus }));
                                        toast.error('Failed to update reply access');
                                    }
                                }}
                                className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold transition-all cursor-pointer border ${emp.replyAccess
                                    ? 'bg-emerald-50 text-emerald-700 border-emerald-300 hover:bg-emerald-100 hover:border-emerald-400'
                                    : 'bg-slate-50 text-slate-500 border-slate-200 hover:bg-slate-100 hover:text-slate-700'
                                    }`}
                                title={`Click to turn ${emp.replyAccess ? 'OFF' : 'ON'} Reply Access for ${emp.name}`}
                            >
                                <span
                                    className={`w-2 h-2 rounded-full transition-all ${emp.replyAccess ? 'bg-emerald-500 ring-2 ring-emerald-300' : 'bg-slate-400'
                                        }`}
                                />
                                <Icon name="reply" size={13} className={emp.replyAccess ? 'text-emerald-600' : 'text-slate-400'} />
                                <span>Reply Access: <strong className="uppercase">{emp.replyAccess ? 'ON' : 'OFF'}</strong></span>
                            </button>
                        </div>
                    </div>

                    {/* Inactive Account Banner */}
                    {(emp.status === 'Inactive' || emp.status === 'Relieved') && (
                        <div className="mt-4 p-4 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800 flex items-center gap-2.5 shadow-2xs">
                            <Icon name="block" size={20} className="text-rose-600 flex-shrink-0" />
                            <div>
                                <strong className="font-extrabold text-rose-900">Account Inactive:</strong> This employee's portal access is suspended. They cannot log in until reactivated.
                            </div>
                        </div>
                    )}

                    {/* Notice Period Details Banner */}
                    {emp.status === 'Notice Period' && (
                        <div className="mt-4 p-4 rounded-xl bg-purple-50 border border-purple-200 text-xs space-y-2">
                            <div className="flex items-center justify-between font-bold text-purple-900">
                                <span className="flex items-center gap-1.5">
                                    <Icon name="hourglass_top" size={16} className="text-purple-600" />
                                    Notice Period Details
                                </span>
                                <span className="text-purple-700">
                                    Last Working Date: <strong>{formatDateOnly(emp.noticePeriod?.calculatedEndDate || emp.noticePeriod?.originalEndDate) || '—'}</strong>
                                </span>
                            </div>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-purple-800">
                                <div><strong>Notice Start Date:</strong> {formatDateOnly(emp.noticePeriod?.startDate) || '—'}</div>
                                <div><strong>Last Working Date:</strong> {formatDateOnly(emp.noticePeriod?.calculatedEndDate || emp.noticePeriod?.originalEndDate) || '—'}</div>
                            </div>
                        </div>
                    )}

                    {/* ── Tab Navigation Bar ───────────────────────────────────── */}
                    <div className="mt-6 border-b border-outline-variant/20 flex items-center gap-2 overflow-x-auto pt-2">
                        {[
                            ...(canViewTimeLog ? [{ id: 'timelog', label: 'Time Log', icon: 'schedule' }] : []),
                            {
                                id: 'projects',
                                label: isCoordinator ? 'Assign Task' : 'Assign Project',
                                icon: isCoordinator ? 'assignment' : 'work'
                            },
                            ...(canViewLeave ? [{ id: 'leaverequest', label: 'Leave Request', icon: 'event_busy' }] : []),
                            { id: 'profile', label: 'Profile', icon: 'person' },
                        ].map((tab) => {
                            const isActive = activeTab === tab.id;
                            return (
                                <button
                                    key={tab.id}
                                    onClick={() => setActiveTab(tab.id)}
                                    className={`py-3 px-4 text-xs sm:text-sm font-bold transition-all border-b-2 flex items-center gap-2 whitespace-nowrap cursor-pointer rounded-t-lg ${isActive
                                        ? 'border-primary text-primary bg-primary/5 shadow-2xs'
                                        : 'border-transparent text-on-surface-variant/70 hover:text-on-surface hover:bg-surface-container-low'
                                        }`}
                                >
                                    <Icon name={tab.icon} size={18} />
                                    {tab.label}
                                </button>
                            );
                        })}
                    </div>

                    {/* ── TAB 1: Assign Project / Assign Task ──────────────────────── */}
                    {activeTab === 'projects' && (
                        isCoordinator ? (
                            <div className="mt-6 space-y-4 animate-toast-in">
                                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-surface-container-low p-4 rounded-xl border border-outline-variant/20">
                                    <div className="flex items-center gap-2">
                                        <Icon name="assignment" size={20} className="text-primary" />
                                        <h4 className="font-extrabold text-sm text-on-surface">
                                            Assigned Tasks ({assignedTasks.length})
                                        </h4>
                                    </div>
                                    <div className="flex flex-wrap items-center gap-2.5">
                                        <div className="flex items-center gap-2">
                                            <label className="text-xs font-bold text-on-surface-variant uppercase tracking-wider whitespace-nowrap">
                                                Filter Date:
                                            </label>
                                            <div className="w-36 h-9">
                                                <FormattedDateInput
                                                    value={taskFilterDate}
                                                    onChange={(val) => handleTaskDateChange(val)}
                                                    placeholder="DD/MM/YYYY"
                                                    allowClear={true}
                                                    className="h-9 text-xs"
                                                />
                                            </div>
                                        </div>
                                        <button
                                            type="button"
                                            onClick={() => navigate('/admin/coordinator-tasks')}
                                            className="text-xs font-bold text-primary hover:underline flex items-center gap-1 cursor-pointer whitespace-nowrap"
                                        >
                                            Manage in Coordinator Tasks
                                            <Icon name="arrow_forward" size={14} />
                                        </button>
                                    </div>
                                </div>
                                {isTasksLoading ? (
                                    <div className="py-10 text-center">
                                        <TableLoader message="Loading assigned tasks..." />
                                    </div>
                                ) : assignedTasks.length === 0 ? (
                                    <p className="text-xs text-on-surface-variant/60 italic py-8 text-center bg-surface-container-low rounded-xl border border-dashed border-outline-variant/30">
                                        {taskFilterDate ? `No tasks found for ${formatDateOnly(taskFilterDate) || taskFilterDate}.` : 'No tasks assigned to this coordinator.'}
                                    </p>
                                ) : (
                                    <div className="space-y-3">
                                        {assignedTasks.map((task) => {
                                            const statusColor =
                                                task.status === "In Progress"
                                                    ? "bg-blue-50 text-blue-700 border-blue-200"
                                                    : task.status === "Pending"
                                                        ? "bg-orange-50 text-orange-700 border-orange-200"
                                                        : task.status === "On Hold"
                                                            ? "bg-amber-50 text-amber-700 border-amber-200"
                                                            : task.status === "Completed"
                                                                ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                                                                : "bg-gray-100 text-gray-700 border-gray-300";

                                            const estDisplay =
                                                task.estimatedMinutes > 0
                                                    ? formatMinutes(task.estimatedMinutes)
                                                    : task.taskTime
                                                        ? formatDisplayTime(task.taskTime, task.timeType || "Hours")
                                                        : "—";

                                            const actDisplay =
                                                task.actualMinutes > 0
                                                    ? formatMinutes(task.actualMinutes)
                                                    : "—";

                                            return (
                                                <div
                                                    key={task._id || task.id}
                                                    onClick={() => navigate('/admin/coordinator-tasks')}
                                                    className="p-4 bg-surface-container-low hover:bg-primary/5 hover:border-primary/40 border border-outline-variant/20 rounded-xl cursor-pointer transition-all group shadow-2xs"
                                                >
                                                    <div className="flex items-start justify-between gap-3">
                                                        <div className="flex-1 min-w-0">
                                                            <h5 className="font-extrabold text-sm text-on-surface group-hover:text-primary transition-colors truncate">
                                                                {task.title}
                                                            </h5>
                                                            {task.description && (
                                                                <p className="text-xs text-on-surface-variant/70 mt-1 line-clamp-2">
                                                                    {task.description}
                                                                </p>
                                                            )}
                                                        </div>
                                                        <span className={`px-2.5 py-1 rounded-full text-[11px] font-bold border ${statusColor}`}>
                                                            {task.status || "Not Started"}
                                                        </span>
                                                    </div>
                                                    <div className="mt-3 pt-3 border-t border-outline-variant/20 flex flex-wrap items-center justify-between text-xs text-on-surface-variant gap-2">
                                                        <div className="flex items-center gap-3 font-medium">
                                                            <span>Est: <strong className="text-on-surface">{estDisplay}</strong></span>
                                                            {actDisplay !== "—" && (
                                                                <span>Act: <strong className="text-teal-700">{actDisplay}</strong></span>
                                                            )}
                                                            {task.createdAt && (
                                                                <span className="text-[11px] text-on-surface-variant/70">
                                                                    {formatDisplayDate(task.createdAt)}
                                                                </span>
                                                            )}
                                                        </div>
                                                        <span className="text-primary font-bold flex items-center gap-1 group-hover:underline">
                                                            View in Coordinator Tasks
                                                            <Icon name="arrow_forward" size={14} />
                                                        </span>
                                                    </div>
                                                </div>
                                            );
                                        })}
                                    </div>
                                )}
                            </div>
                        ) : (
                            <div className="mt-6 space-y-4 animate-toast-in">
                                <h4 className="text-xs font-extrabold uppercase tracking-wider text-primary">
                                    Assigned Projects ({assignedProjects.length})
                                </h4>
                                {assignedProjects.length === 0 ? (
                                    <p className="text-xs text-on-surface-variant/60 italic py-8 text-center bg-surface-container-low rounded-xl border border-dashed border-outline-variant/30">
                                        No assigned projects found for this employee.
                                    </p>
                                ) : (
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                        {assignedProjects.map(proj => {
                                            const pId = proj.id || proj._id;
                                            return (
                                                <div
                                                    key={pId}
                                                    onClick={() => {
                                                        const empName = emp?.name || '';
                                                        navigate(`/admin/projects/${pId}?tab=submodules${empName ? `&employee=${encodeURIComponent(empName)}` : ''}`, {
                                                            state: { tab: 'submodules', employee: empName }
                                                        });
                                                    }}
                                                    className="p-4 bg-surface-container-low hover:bg-primary/5 hover:border-primary/40 border border-outline-variant/20 rounded-xl cursor-pointer transition-all flex items-center justify-between group shadow-2xs"
                                                >
                                                    <div className="min-w-0 pr-2">
                                                        <h5 className="font-extrabold text-sm text-on-surface group-hover:text-primary transition-colors truncate">
                                                            {proj.name || proj.projectName}
                                                        </h5>
                                                        <p className="text-xs text-on-surface-variant/70 truncate mt-0.5">
                                                            {(proj.client || proj.clientName) ? `${proj.client || proj.clientName} • ` : ''}{proj.type || proj.projectType || 'General'}
                                                        </p>
                                                    </div>
                                                    <div className="flex items-center gap-2 flex-shrink-0">
                                                        <StatusBadge status={proj.employeeStatus || proj.status || proj.projectStatus} />
                                                        <Icon name="arrow_forward" size={16} className="text-on-surface-variant group-hover:text-primary transition-transform group-hover:translate-x-0.5" />
                                                    </div>
                                                </div>
                                            );
                                        })}
                                    </div>
                                )}
                            </div>
                        )
                    )}

                    {/* ── TAB 2: Time Log ────────────────────────────────────────── */}
                    {activeTab === 'timelog' && (
                        <div className="mt-6 space-y-4 animate-toast-in">
                            <div className="bg-surface-container-low p-4 rounded-xl border border-outline-variant/20">

                                {/* Header Row */}
                                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">

                                    {/* Title */}
                                    <div className="flex items-center gap-2">
                                        <Icon
                                            name="schedule"
                                            size={20}
                                            className="text-primary"
                                        />

                                        <h4 className="font-extrabold text-sm text-on-surface">
                                            Working Hours & Timesheet History
                                        </h4>
                                    </div>

                                    {/* Date Filter + Add Timesheet */}
                                    <div className="flex flex-wrap items-center gap-2.5">

                                        <div className="flex items-center gap-2">
                                            <label className="text-xs font-bold text-on-surface-variant uppercase tracking-wider whitespace-nowrap">
                                                Filter Date:
                                            </label>

                                            <div className="w-36 h-9">
                                                <FormattedDateInput
                                                    value={filterDate}
                                                    onChange={(val) => handleDateChange(val)}
                                                    placeholder="DD/MM/YYYY"
                                                    allowClear={true}
                                                    className="h-9 text-xs"
                                                />
                                            </div>
                                        </div>

                                        {canEditTimeLog && (
                                            isInactiveOrRelieved ? (
                                                <button
                                                    type="button"
                                                    disabled
                                                    className="flex items-center gap-1.5 px-3.5 py-2 bg-slate-200 text-slate-400 text-xs font-bold rounded-lg cursor-not-allowed whitespace-nowrap opacity-75 border border-slate-300"
                                                    title={`Cannot add timesheet because employee is ${emp.status}`}
                                                >
                                                    <Icon name="add" size={16} />
                                                    <span>Add Timesheet</span>
                                                </button>
                                            ) : (
                                                <button
                                                    type="button"
                                                    onClick={handleOpenAddTimesheet}
                                                    className="flex items-center gap-1.5 px-3.5 py-2 bg-primary text-white text-xs font-bold rounded-lg shadow-sm hover:brightness-110 active:scale-95 transition-all cursor-pointer whitespace-nowrap"
                                                >
                                                    <Icon name="add" size={16} />
                                                    <span>Add Timesheet</span>
                                                </button>
                                            )
                                        )}

                                    </div>
                                </div>

                                {/* Time Statistics */}
                                {filteredLogs.length > 0 && (
                                    <div className="flex items-center gap-2 flex-wrap mt-3 pt-3 border-t border-outline-variant/10">

                                        {/* Total Working */}
                                        <span
                                            className="text-xs font-bold text-emerald-800 bg-emerald-50 border border-emerald-300 px-2.5 py-1 rounded-full shadow-xs flex items-center gap-1.5"
                                            title="Productive Project / Task Working Time"
                                        >
                                            <span className="w-2 h-2 rounded-full bg-emerald-500 inline-block"></span>
                                            Total Working: {timeStats.working}
                                        </span>

                                        {/* Break */}
                                        {timeStats.rawBreak > 0 && (
                                            <span
                                                className="text-xs font-bold text-amber-800 bg-amber-50 border border-amber-300 px-2.5 py-1 rounded-full shadow-xs flex items-center gap-1.5"
                                                title="Lunch Break & Interval Time"
                                            >
                                                <span className="w-2 h-2 rounded-full bg-amber-500 inline-block"></span>
                                                Break: {timeStats.breakTime}
                                            </span>
                                        )}

                                        {/* No Task */}
                                        {timeStats.rawNoTask > 0 && (
                                            <span
                                                className="text-xs font-bold text-sky-800 bg-sky-50 border border-sky-300 px-2.5 py-1 rounded-full shadow-xs flex items-center gap-1.5"
                                                title="No Task Assigned Time"
                                            >
                                                <span className="w-2 h-2 rounded-full bg-sky-500 inline-block"></span>
                                                No Task: {timeStats.noTask}
                                            </span>
                                        )}

                                        {/* Not Working */}
                                        {timeStats.rawNotWorking > 0 && (
                                            <span
                                                className="text-xs font-bold text-rose-800 bg-rose-50 border border-rose-300 px-2.5 py-1 rounded-full shadow-xs flex items-center gap-1.5"
                                                title="Idle / Not Working Time"
                                            >
                                                <span className="w-2 h-2 rounded-full bg-rose-500 inline-block"></span>
                                                Not Working: {timeStats.notWorking}
                                            </span>
                                        )}

                                        {/* Permission */}
                                        {timeStats.rawPermission > 0 && (
                                            <span
                                                className="text-xs font-bold text-purple-800 bg-purple-50 border border-purple-300 px-2.5 py-1 rounded-full shadow-xs flex items-center gap-1.5"
                                                title="Approved Permission Time"
                                            >
                                                <span className="w-2 h-2 rounded-full bg-purple-500 inline-block"></span>
                                                Permission: {timeStats.permission}
                                            </span>
                                        )}

                                    </div>
                                )}
                            </div>

                            <div className="overflow-x-auto border border-outline-variant/20 rounded-xl max-w-full">
                                <table className="w-full min-w-[880px] text-left text-xs border-collapse">
                                    <thead>
                                        <tr className="bg-surface-container-low border-b border-outline-variant/20 text-on-surface-variant uppercase font-bold text-[10px]">
                                            <th className="py-2.5 px-3">Date</th>
                                            <th className="py-2.5 px-3">Project</th>
                                            <th className="py-2.5 px-3">Module / Submodule</th>
                                            <th className="py-2.5 px-3">Work Description</th>
                                            <th className="py-2.5 px-3">Time</th>
                                            <th className="py-2.5 px-3">Duration</th>
                                            <th className="py-2.5 px-3">Status</th>
                                            <th className="py-2.5 px-3 text-center min-w-[130px]">Actions</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-outline-variant/10 text-on-surface font-medium">
                                        {isTimelogLoading ? (
                                            <tr>
                                                <td colSpan={8} className="py-8 text-center">
                                                    <TableLoader message="Loading time logs..." />
                                                </td>
                                            </tr>
                                        ) : filteredLogs.length > 0 ? (
                                            filteredLogs.map((log, i) => {
                                                const modName = log.moduleName || log.module || '';
                                                const subName = log.subModuleName || log.submoduleName || log.submodule || '';
                                                const moduleDisplay = modName && subName
                                                    ? `${modName} / ${subName}`
                                                    : (modName || subName || '—');
                                                const descDisplay = log.taskDetails || log.workDone || '—';
                                                const timeRange = (log.startTime && log.endTime)
                                                    ? `${formatTimeOnly(log.startTime)} - ${formatTimeOnly(log.endTime)}`
                                                    : (log.startTime ? formatTimeOnly(log.startTime) : (log.startingTime ? formatTimeOnly(log.startingTime) : '—'));
                                                const durationDisplay = log.totalTime || (log.workedHours ? `${log.workedHours} hrs` : (log.totalMinutes ? `${log.totalMinutes} mins` : '0 mins'));

                                                const logDetailsLower = (log.taskDetails || '').trim().toLowerCase();
                                                const projNameLower = (log.projectName || '').trim().toLowerCase();

                                                const isPermission = log.entryType === 'permission' ||
                                                    projNameLower === 'permission' ||
                                                    logDetailsLower.startsWith('permission');

                                                const logType = isPermission ? 'permission' : (
                                                    log.projectId ? 'working' : (
                                                        log.entryType && ['working', 'break', 'no_task', 'not_working', 'permission'].includes(log.entryType) ? (
                                                            (log.entryType === 'not_working' && logDetailsLower && logDetailsLower !== 'not working' && !logDetailsLower.startsWith('reason:')) ? 'working' :
                                                            (log.entryType === 'no_task' && logDetailsLower && logDetailsLower !== 'no task') ? 'working' :
                                                            log.entryType
                                                        ) : (
                                                            logDetailsLower === 'no task' ? 'no_task' :
                                                            logDetailsLower === 'not working' ? 'not_working' :
                                                            (logDetailsLower === 'lunch break' || logDetailsLower === 'break') ? 'break' :
                                                            'working'
                                                        )
                                                    )
                                                );

                                                return (
                                                    <tr key={log._id || log.id || i} className="hover:bg-surface-container-low/50 transition-colors">
                                                        <td className="py-2.5 px-3 font-bold whitespace-nowrap">{formatDateOnly(log.date) || formatDisplayDate(log.date)}</td>
                                                        <td className="py-2.5 px-3 font-semibold text-primary whitespace-nowrap">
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
                                                                    {log.projectName || 'Break'}
                                                                </span>
                                                            ) : (
                                                                log.projectName || log.customProjectName || '—'
                                                            )}
                                                        </td>
                                                        <td className="py-2.5 px-3 font-semibold text-on-surface whitespace-nowrap" title={moduleDisplay}>{moduleDisplay}</td>
                                                        <td className="py-2.5 px-3 max-w-[280px]">
                                                            {(() => {
                                                                const rawTask = (log.taskDetails || log.workDone || '').trim();
                                                                const rawReason = (log.reason || '').trim();
                                                                // Check if rawTask is just the reason itself or repetitive "Not Working" / "Reason: <reason>"
                                                                const isTaskJustReason = !rawTask ||
                                                                    rawTask.toLowerCase() === 'not working' ||
                                                                    (rawReason && (rawTask.toLowerCase() === rawReason.toLowerCase() || rawTask.toLowerCase() === `reason: ${rawReason.toLowerCase()}`));

                                                                return (
                                                                    <>
                                                                        {!isTaskJustReason && (
                                                                            <div className="truncate font-medium text-on-surface" title={rawTask}>
                                                                                {rawTask}
                                                                            </div>
                                                                        )}
                                                                        {rawReason ? (
                                                                            <div className="text-[11px] text-rose-600 font-semibold whitespace-normal break-words mt-0.5" title={`Reason: ${rawReason}`}>
                                                                                <span className="font-bold text-rose-700">Reason:</span> {rawReason}
                                                                            </div>
                                                                        ) : isTaskJustReason ? (
                                                                            <span className="text-on-surface-variant/60 italic">—</span>
                                                                        ) : null}
                                                                    </>
                                                                );
                                                            })()}
                                                        </td>
                                                        <td className="py-2.5 px-3 font-mono text-[11px] text-on-surface-variant whitespace-nowrap">{timeRange}</td>
                                                        <td className="py-2.5 px-3 font-bold whitespace-nowrap text-emerald-700">{durationDisplay}</td>
                                                        <td className="py-2.5 px-3 whitespace-nowrap">
                                                            <TimesheetStatusBadge status={log.status} />
                                                        </td>
                                                        <td className="py-2.5 px-3 text-center whitespace-nowrap">
                                                            <div className="flex items-center justify-center gap-1.5">
                                                                {canEditTimeLog && logType === 'not_working' && !log.isAcceptedByAdmin && (
                                                                    <button
                                                                        type="button"
                                                                        onClick={() => handleOpenAcceptModal(log)}
                                                                        className="px-2.5 py-1 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-300 rounded-lg text-xs font-bold transition-all cursor-pointer inline-flex items-center gap-1 shadow-2xs hover:shadow-xs active:scale-95"
                                                                        title="Accept this Not Working time log as Working"
                                                                    >
                                                                        <Icon name="check_circle" size={14} className="text-emerald-600" />
                                                                        <span>Accept as Working</span>
                                                                    </button>
                                                                )}
                                                                {canEditTimeLog && (
                                                                    <button
                                                                        type="button"
                                                                        onClick={() => handleOpenEditTimesheet(log)}
                                                                        className="p-1.5 text-on-surface-variant hover:text-primary hover:bg-surface-container-high rounded-md transition-colors cursor-pointer inline-flex items-center justify-center"
                                                                        title="Edit Timesheet Entry"
                                                                    >
                                                                        <Icon name="edit" size={15} />
                                                                    </button>
                                                                )}
                                                                {canDeleteTimeLog && (
                                                                    <button
                                                                        type="button"
                                                                        onClick={() => handleDeleteTimesheet(log)}
                                                                        className="p-1.5 text-on-surface-variant hover:text-rose-600 hover:bg-rose-50 rounded-md transition-colors cursor-pointer inline-flex items-center justify-center"
                                                                        title="Delete Timesheet Entry"
                                                                    >
                                                                        <Icon name="delete" size={15} />
                                                                    </button>
                                                                )}
                                                                {!canEditTimeLog && !canDeleteTimeLog && (
                                                                    <span className="text-slate-300 text-xs italic">View Only</span>
                                                                )}
                                                            </div>
                                                        </td>
                                                    </tr>
                                                );
                                            })
                                        ) : (
                                            <tr>
                                                <td colSpan={8} className="py-8 text-center text-xs text-on-surface-variant/60 italic">
                                                    No timesheet logs found for the selected criteria.
                                                </td>
                                            </tr>
                                        )}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    )}

                    {/* ── TAB 3: Leave Request ────────────────────────────────────── */}
                    {activeTab === 'leaverequest' && (
                        <div className="mt-6 space-y-4 animate-toast-in">
                            {/* Notice Period Status Banner if applicable */}
                            <NoticePeriodBanner
                                noticeRequest={(emp?.noticeRequests && emp?.noticeRequests[0]) || null}
                                employeeStatus={emp?.status}
                                isAdmin={true}
                            />

                            <div className="flex items-center justify-between">
                                <h4 className="text-xs font-extrabold uppercase tracking-wider text-primary">
                                    Requests ({leaveRequests.length})
                                </h4>
                            </div>

                            {leaveRequests.length === 0 ? (
                                <p className="text-xs text-on-surface-variant/60 italic py-8 text-center bg-surface-container-low rounded-xl border border-dashed border-outline-variant/30">
                                    No leave requests submitted by this employee.
                                </p>
                            ) : (
                                <div className="space-y-3">
                                    {leaveRequests.map(req => (
                                        <div
                                            key={req.id}
                                            className={`p-4 rounded-xl border transition-all flex flex-col md:flex-row md:items-center justify-between gap-3 ${req.status === 'Pending'
                                                ? 'bg-amber-50/40 border-amber-200'
                                                : req.status === 'Approved'
                                                    ? 'bg-emerald-50/30 border-emerald-200'
                                                    : 'bg-red-50/30 border-red-200'
                                                }`}
                                        >
                                            <div className="space-y-1">
                                                <div className="flex items-center gap-2 flex-wrap">
                                                    <span className="font-bold text-xs text-on-surface px-2.5 py-0.5 bg-white rounded border border-outline-variant/20 shadow-2xs">
                                                        {req.leaveType}
                                                    </span>
                                                    <span className="text-xs font-bold text-on-surface">
                                                        {req.dateType === 'multiple' && req.startDate && req.endDate && req.startDate !== req.endDate
                                                            ? `${formatDateOnly(req.startDate)} → ${formatDateOnly(req.endDate)}`
                                                            : formatDateOnly(req.startDate || req.requestedAt)}
                                                    </span>
                                                    {req.leaveType === 'Permission' && req.startTime && req.endTime ? (
                                                        <span className="text-xs font-bold text-blue-700 bg-blue-50 px-2 py-0.5 rounded border border-blue-200">
                                                            {formatTimeOnly(req.startTime)} - {formatTimeOnly(req.endTime)}
                                                            {calculateTimeDuration(req.startTime, req.endTime) && (
                                                                <span className="ml-1 text-[11px] font-semibold text-blue-600">
                                                                    ({calculateTimeDuration(req.startTime, req.endTime)})
                                                                </span>
                                                            )}
                                                        </span>
                                                    ) : (
                                                        <span className="text-xs font-semibold text-on-surface-variant">
                                                            ({req.totalDays || 1} day{(req.totalDays || 1) !== 1 ? 's' : ''})
                                                        </span>
                                                    )}
                                                </div>
                                                {req.leaveType === 'Permission' && (
                                                    <div className="flex flex-wrap gap-x-3 gap-y-0.5 text-[10px] text-amber-700 font-medium">
                                                        {req.originalStartTime && req.originalStartTime !== req.startTime && (
                                                            <span>Original Permission Start Time: {formatTimeOnly(req.originalStartTime)}</span>
                                                        )}
                                                        {req.originalEndTime && req.originalEndTime !== req.endTime && (
                                                            <span>Original Permission End Time: {formatTimeOnly(req.originalEndTime)}</span>
                                                        )}
                                                    </div>
                                                )}
                                                <p className="text-xs text-on-surface-variant italic">
                                                    "{req.reason || 'No reason provided'}"
                                                </p>
                                                {req.adminReply && (
                                                    <p className="text-xs text-primary font-medium mt-1">
                                                        <span className="font-bold">Admin Reply:</span> {req.adminReply}
                                                    </p>
                                                )}
                                            </div>

                                            <div className="flex items-center gap-3 flex-shrink-0 self-end md:self-center">
                                                <span className={`text-xs font-extrabold px-3 py-1 rounded-full border ${req.status === 'Approved'
                                                    ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
                                                    : req.status === 'Rejected'
                                                        ? 'bg-red-100 text-red-800 border-red-300'
                                                        : 'bg-amber-100 text-amber-800 border-amber-300'
                                                    }`}>
                                                    {req.status}
                                                </span>
                                                {req.status === 'Pending' && (
                                                    canEditLeave ? (
                                                        <button
                                                            onClick={() => handleOpenLeaveModal(req)}
                                                            className="px-3.5 py-1.5 bg-primary text-white text-xs font-bold rounded-lg hover:brightness-110 active:scale-95 transition-all shadow-xs cursor-pointer"
                                                        >
                                                            Take Action
                                                        </button>
                                                    ) : (
                                                        <span className="text-xs text-amber-700 bg-amber-50 px-2.5 py-1 rounded-md border border-amber-200 font-bold">
                                                            Pending Review
                                                        </span>
                                                    )
                                                )}
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>
                    )}

                    {/* ── TAB 4: Profile (Personal, Bank, Salary, ID Proof all in one) ── */}
                    {activeTab === 'profile' && (
                        <div className="mt-6 space-y-6 animate-toast-in">
                            {/* Personal Details */}
                            <div className="space-y-3">
                                <h4 className="text-xs font-extrabold uppercase tracking-wider text-primary">Personal Details</h4>
                                <div className="grid grid-cols-2 sm:grid-cols-3 gap-x-6 gap-y-5 bg-surface-container-low/50 p-4 rounded-xl border border-outline-variant/20">
                                    <InfoRow label="Phone" value={emp.phone} />
                                    <InfoRow label="Gender" value={emp.gender} />
                                    <InfoRow label="Date of Birth" value={formatDisplayDate(emp.dob)} />
                                    <InfoRow label="Joining Date" value={formatDisplayDate(emp.joiningDate)} />
                                    <InfoRow label="Personal Email" value={emp.personalEmail} />
                                    <InfoRow label="Office Email" value={emp.email} />
                                    <InfoRow label="City" value={emp.city} />
                                    <InfoRow label="State" value={emp.state} />
                                    <div className="col-span-2 sm:col-span-3">
                                        <InfoRow label="Address" value={emp.address} />
                                    </div>
                                </div>
                            </div>

                            {/* Bank Details */}
                            <div className="space-y-3">
                                <h4 className="text-xs font-extrabold uppercase tracking-wider text-primary">Bank Details</h4>
                                <div className="p-5 bg-surface-container-low border border-outline-variant/30 rounded-2xl">
                                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-x-6 gap-y-4">
                                        <InfoRow label="Bank Name" value={emp.bankName} />
                                        <InfoRow label="IFSC Code" value={emp.ifscCode} />
                                        <div className="col-span-2 sm:col-span-1">
                                            <InfoRow label="Account Number" value={emp.accountNumber} />
                                        </div>
                                    </div>
                                </div>
                            </div>

                            {/* Salary & Increments */}
                            <div className="space-y-3">
                                <h4 className="text-xs font-extrabold uppercase tracking-wider text-primary">Salary & Increments</h4>
                                <div className="p-4 bg-emerald-50/60 border border-emerald-200/80 rounded-xl flex items-center justify-between shadow-2xs max-w-[360px]">
                                    <div>
                                        <span className="block text-[11px] font-extrabold text-emerald-800 uppercase tracking-wider">Current Salary</span>
                                        <span className="text-2xl font-black text-emerald-700">
                                            ₹{emp.increments && emp.increments.length > 0
                                                ? emp.increments[emp.increments.length - 1].amount
                                                : (emp.salary || '0')}
                                        </span>
                                    </div>
                                    <div className="w-12 h-12 rounded-xl bg-emerald-100/70 flex items-center justify-center text-emerald-700">
                                        <Icon name="payments" size={28} />
                                    </div>
                                </div>

                                {emp.increments && emp.increments.length > 0 && (
                                    <div className="space-y-2 pt-2">
                                        <span className="block text-[11px] font-bold text-on-surface-variant/70 uppercase">Salary Increments History</span>
                                        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                                            {emp.increments.map((inc, index) => (
                                                <div key={inc._id || index} className="flex justify-between items-center bg-surface-container-low p-3 rounded-xl border border-outline-variant/20">
                                                    <div className="flex items-center gap-2.5">
                                                        <div className="w-7 h-7 rounded-lg bg-emerald-100 text-emerald-700 flex items-center justify-center font-bold">
                                                            <Icon name="trending_up" size={16} />
                                                        </div>
                                                        <span className="font-extrabold text-emerald-800 text-sm">₹{inc.amount}</span>
                                                    </div>
                                                    <span className="text-on-surface-variant font-bold text-xs bg-white px-2.5 py-1 rounded-md border border-outline-variant/20">{inc.month} {inc.year}</span>
                                                </div>
                                            ))}
                                        </div>
                                    </div>
                                )}
                            </div>

                            {/* ID Proof & Documents */}
                            <div className="space-y-3">
                                <h4 className="text-xs font-extrabold uppercase tracking-wider text-primary">ID Proof & Verification Document</h4>
                                {proofURL ? (
                                    <div className="p-4 bg-surface-container-low border border-outline-variant/30 rounded-xl flex items-center justify-between max-w-[480px]">
                                        <div className="flex items-center gap-3 min-w-0">
                                            <div className="w-10 h-10 rounded-lg bg-surface-container flex items-center justify-center flex-shrink-0">
                                                {emp.proof.endsWith('.pdf') ? (
                                                    <Icon name="picture_as_pdf" size={24} className="text-red-500" />
                                                ) : (
                                                    <Icon name="image" size={24} className="text-blue-500" />
                                                )}
                                            </div>
                                            <span className="text-xs font-extrabold text-on-surface truncate">
                                                {emp.name}_ID_Proof
                                            </span>
                                        </div>
                                        <a
                                            href={proofURL}
                                            target="_blank"
                                            rel="noreferrer"
                                            className="px-3.5 py-2 bg-primary text-white text-xs font-bold rounded-lg hover:brightness-110 active:scale-95 transition-all flex items-center gap-1.5 cursor-pointer whitespace-nowrap shadow-xs"
                                        >
                                            <Icon name="open_in_new" size={15} />
                                            View / Download
                                        </a>
                                    </div>
                                ) : (
                                    <p className="text-xs text-on-surface-variant/60 italic py-4 text-center bg-surface-container-low rounded-xl border border-dashed border-outline-variant/30">
                                        No ID proof document uploaded.
                                    </p>
                                )}
                            </div>
                        </div>
                    )}
                </div>
            </div>

            {/* ── Leave Request Decision Modal ────────────────────────────────────── */}
            {isLeaveModalOpen && selectedLeaveReq && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
                    <div className="fixed inset-0 bg-black/50" onClick={handleCloseLeaveModal} />
                    <div className="bg-white rounded-xl shadow-xl w-full max-w-[500px] overflow-hidden relative z-10 border border-outline-variant/30 animate-toast-in">
                        <div className="px-6 py-4 border-b border-outline-variant/20 flex justify-between items-center bg-surface-container/30">
                            <h3 className="text-title-sm font-bold text-on-surface flex items-center gap-2">
                                <Icon name="rate_review" size={20} className="text-primary" />
                                Leave Request Decision
                            </h3>
                            <button
                                onClick={handleCloseLeaveModal}
                                className="text-on-surface-variant hover:text-on-surface p-1 rounded-lg hover:bg-surface-container transition-colors cursor-pointer"
                            >
                                <Icon name="close" size={20} />
                            </button>
                        </div>

                        <form onSubmit={handleLeaveSubmit} className="p-6 space-y-4">
                            {/* Request Details Summary */}
                            <div className="bg-surface-container-low p-3.5 rounded-lg border border-outline-variant/20 space-y-1.5 text-xs">
                                <div className="flex justify-between">
                                    <span className="text-on-surface-variant font-medium">Type:</span>
                                    <span className="font-bold text-on-surface">{selectedLeaveReq.requestType}</span>
                                </div>
                                <div className="flex justify-between">
                                    <span className="text-on-surface-variant font-medium">Date:</span>
                                    <span className="font-bold text-on-surface">{formatDisplayDate(selectedLeaveReq.requestedAt || selectedLeaveReq.startDate)}</span>
                                </div>
                                {selectedLeaveReq.requestType === 'Permission' && selectedLeaveReq.startTime && selectedLeaveReq.endTime && (
                                    <div className="flex justify-between">
                                        <span className="text-on-surface-variant font-medium">Timing:</span>
                                        <span className="font-bold text-blue-700">
                                            {formatTimeOnly(selectedLeaveReq.startTime)} - {formatTimeOnly(selectedLeaveReq.endTime)}
                                            {calculateTimeDuration(selectedLeaveReq.startTime, selectedLeaveReq.endTime) && ` (${calculateTimeDuration(selectedLeaveReq.startTime, selectedLeaveReq.endTime)})`}
                                        </span>
                                    </div>
                                )}
                                {selectedLeaveReq.description && (
                                    <div>
                                        <span className="text-on-surface-variant font-medium block">Reason:</span>
                                        <p className="text-on-surface mt-0.5 font-medium italic">{selectedLeaveReq.description}</p>
                                    </div>
                                )}
                            </div>

                            {/* Decision Radio Choice */}
                            <div className="space-y-1.5">
                                <label className="text-xs font-bold text-on-surface-variant uppercase tracking-wider block">
                                    Decision Status <span className="text-primary">*</span>
                                </label>
                                <div className="flex gap-4 pt-1">
                                    <label className="flex items-center gap-2 text-sm font-semibold text-emerald-700 cursor-pointer">
                                        <input
                                            type="radio"
                                            name="leaveStatus"
                                            value="Approved"
                                            checked={leaveDecisionStatus === 'Approved'}
                                            onChange={() => setLeaveDecisionStatus('Approved')}
                                            className="text-emerald-600 focus:ring-emerald-500"
                                        />
                                        Approve
                                    </label>
                                    <label className="flex items-center gap-2 text-sm font-semibold text-rose-700 cursor-pointer">
                                        <input
                                            type="radio"
                                            name="leaveStatus"
                                            value="Rejected"
                                            checked={leaveDecisionStatus === 'Rejected'}
                                            onChange={() => setLeaveDecisionStatus('Rejected')}
                                            className="text-rose-600 focus:ring-rose-500"
                                        />
                                        Reject
                                    </label>
                                </div>
                            </div>

                            {/* Remarks / Message */}
                            <div className="space-y-1.5">
                                <label className="text-xs font-bold text-on-surface-variant uppercase tracking-wider block" htmlFor="leaveReplyMsg">
                                    Remarks / Admin Note
                                </label>
                                <textarea
                                    id="leaveReplyMsg"
                                    rows="3"
                                    value={leaveReplyText}
                                    onChange={(e) => setLeaveReplyText(e.target.value)}
                                    placeholder="Add any notes or message for the employee..."
                                    className="w-full px-3 py-2 text-sm bg-surface-container-low border border-outline-variant/30 rounded-lg text-on-surface focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent"
                                />
                            </div>

                            {/* Buttons */}
                            <div className="pt-3 flex justify-end gap-3 border-t border-outline-variant/20">
                                <button
                                    type="button"
                                    onClick={handleCloseLeaveModal}
                                    className="px-4 py-2 border border-outline-variant/30 rounded-lg text-xs font-bold hover:bg-surface-container-low transition-colors cursor-pointer"
                                >
                                    Cancel
                                </button>
                                <button
                                    type="submit"
                                    disabled={isSubmittingLeave}
                                    className="px-5 py-2 bg-primary text-white rounded-lg text-xs font-bold shadow-md shadow-primary/20 hover:brightness-110 active:scale-[0.98] transition-all cursor-pointer flex items-center gap-1.5 disabled:opacity-50"
                                >
                                    {isSubmittingLeave ? 'Saving...' : 'Submit Decision'}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* ── Timesheet Add / Edit Modal ─────────────────────────────── */}
            {isTimesheetModalOpen && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
                    <div className="fixed inset-0 bg-black/50" onClick={handleCloseTimesheetModal} />
                    <div className="bg-white rounded-2xl shadow-2xl w-full max-w-[680px] max-h-[90vh] flex flex-col overflow-hidden relative z-10 border border-outline-variant/30 animate-toast-in">
                        {/* Header */}
                        <div className="flex items-center justify-between px-6 py-4 border-b border-outline-variant/20 bg-surface-container-low shrink-0">
                            <div className="flex items-center gap-3">
                                <div className="w-10 h-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center">
                                    <Icon name={isEditingTimesheet ? "edit_calendar" : "more_time"} size={22} />
                                </div>
                                <div>
                                    <h3 className="font-extrabold text-base text-on-surface">
                                        {isEditingTimesheet ? 'Edit Timesheet Entry' : 'Add Timesheet Entry'}
                                    </h3>
                                    <p className="text-xs text-on-surface-variant">
                                        For {emp?.name || 'Employee'} • <span className="font-semibold">{emp?.position || 'Team Member'}</span>
                                    </p>
                                </div>
                            </div>
                            <button
                                type="button"
                                onClick={handleCloseTimesheetModal}
                                className="p-1.5 rounded-lg text-on-surface-variant hover:text-on-surface hover:bg-surface-container-high transition-colors cursor-pointer"
                                aria-label="Close"
                            >
                                <Icon name="close" size={20} />
                            </button>
                        </div>

                        {/* Modal Body */}
                        <form onSubmit={handleSubmitTimesheet} className="flex-1 overflow-y-auto p-6 space-y-4">
                            {/* Category Selector: Project vs Other */}
                            <div className="space-y-1.5">
                                <label className="text-xs font-bold text-on-surface-variant uppercase tracking-wider block">
                                    Category <span className="text-rose-500">*</span>
                                </label>
                                <div className="grid grid-cols-2 gap-3">
                                    <button
                                        type="button"
                                        onClick={() => setTsFormType('Project')}
                                        className={`p-3 rounded-xl border text-left flex items-center gap-2.5 transition-all cursor-pointer ${tsFormType === 'Project' ? 'border-primary bg-primary/10 text-primary font-bold shadow-xs ring-1 ring-primary' : 'border-outline-variant/30 bg-surface-container-low hover:bg-surface-container text-on-surface-variant'}`}
                                    >
                                        <div className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 ${tsFormType === 'Project' ? 'bg-primary text-white' : 'border border-outline-variant/40'}`}>
                                            {tsFormType === 'Project' && <Icon name="check" size={14} />}
                                        </div>
                                        <div className="flex items-center gap-1.5">
                                            <Icon name="work" size={17} />
                                            <span className="text-xs font-extrabold">Project</span>
                                        </div>
                                    </button>

                                    <button
                                        type="button"
                                        onClick={() => setTsFormType('Other')}
                                        className={`p-3 rounded-xl border text-left flex items-center gap-2.5 transition-all cursor-pointer ${tsFormType === 'Other' ? 'border-primary bg-primary/10 text-primary font-bold shadow-xs ring-1 ring-primary' : 'border-outline-variant/30 bg-surface-container-low hover:bg-surface-container text-on-surface-variant'}`}
                                    >
                                        <div className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 ${tsFormType === 'Other' ? 'bg-primary text-white' : 'border border-outline-variant/40'}`}>
                                            {tsFormType === 'Other' && <Icon name="check" size={14} />}
                                        </div>
                                        <div className="flex items-center gap-1.5">
                                            <Icon name="category" size={17} />
                                            <span className="text-xs font-extrabold">Other</span>
                                        </div>
                                    </button>
                                </div>
                            </div>

                            {/* Project & Hierarchy Section (Only shown if Category is Project) */}
                            {tsFormType === 'Project' && (
                                <div className="bg-surface-container-low/70 rounded-xl p-4 border border-outline-variant/20 space-y-3.5 animate-toast-in">
                                    <div className="flex items-center justify-between">
                                        <span className="text-[11px] font-extrabold uppercase tracking-wider text-primary flex items-center gap-1.5">
                                            <Icon name="folder_open" size={14} />
                                            Project & Task Hierarchy
                                        </span>
                                        {isProjectsLoading && (
                                            <span className="text-xs text-on-surface-variant flex items-center gap-1">
                                                <Icon name="sync" size={12} className="animate-spin text-primary" /> Loading projects...
                                            </span>
                                        )}
                                    </div>

                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                        {/* Project Dropdown */}
                                        <div className="space-y-1.5">
                                            <label className="text-xs font-bold text-on-surface-variant uppercase tracking-wider block">
                                                Project <span className="text-rose-500">*</span>
                                            </label>
                                            <select
                                                value={tsFormProjectId}
                                                onChange={(e) => {
                                                    setTsFormProjectId(e.target.value);
                                                    setTsFormModuleId('');
                                                    setTsFormSubModuleId('');
                                                    setTsFormTaskId('');
                                                }}
                                                disabled={isProjectsLoading}
                                                className="w-full h-10 px-3 text-xs bg-surface border border-outline-variant/30 rounded-lg text-on-surface focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent font-medium"
                                            >
                                                <option value="">-- Select Active Project --</option>
                                                {timesheetProjects.map((proj) => (
                                                    <option key={proj._id} value={proj._id}>
                                                        {proj.projectName} {proj.projectStatus ? `(${proj.projectStatus})` : ''}
                                                    </option>
                                                ))}
                                            </select>
                                        </div>

                                        {/* Module Dropdown */}
                                        <div className="space-y-1.5">
                                            <label className="text-xs font-bold text-on-surface-variant uppercase tracking-wider block">
                                                Module
                                            </label>
                                            <select
                                                value={tsFormModuleId}
                                                onChange={(e) => {
                                                    setTsFormModuleId(e.target.value);
                                                    setTsFormSubModuleId('');
                                                    setTsFormTaskId('');
                                                }}
                                                disabled={!tsFormProjectId || availableModules.length === 0}
                                                className="w-full h-10 px-3 text-xs bg-surface border border-outline-variant/30 rounded-lg text-on-surface focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent font-medium disabled:opacity-50"
                                            >
                                                <option value="">
                                                    {!tsFormProjectId ? '-- Select Project First --' : (availableModules.length === 0 ? '-- No Modules Found --' : '-- Select Module --')}
                                                </option>
                                                {availableModules.map((m) => (
                                                    <option key={m._id} value={m._id}>
                                                        {m.moduleName} {m.status ? `(${m.status})` : ''}
                                                    </option>
                                                ))}
                                            </select>
                                        </div>

                                        {/* Submodule Dropdown */}
                                        <div className="space-y-1.5">
                                            <label className="text-xs font-bold text-on-surface-variant uppercase tracking-wider block">
                                                Submodule
                                            </label>
                                            <select
                                                value={tsFormSubModuleId}
                                                onChange={(e) => {
                                                    setTsFormSubModuleId(e.target.value);
                                                    setTsFormTaskId('');
                                                }}
                                                disabled={!tsFormModuleId || availableSubModules.length === 0}
                                                className="w-full h-10 px-3 text-xs bg-surface border border-outline-variant/30 rounded-lg text-on-surface focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent font-medium disabled:opacity-50"
                                            >
                                                <option value="">
                                                    {!tsFormModuleId ? '-- Select Module First --' : (availableSubModules.length === 0 ? '-- No Submodules Found --' : '-- Select Submodule --')}
                                                </option>
                                                {availableSubModules.map((s) => (
                                                    <option key={s._id} value={s._id}>
                                                        {s.subModule} {s.status ? `(${s.status})` : ''}
                                                    </option>
                                                ))}
                                            </select>
                                        </div>

                                        {/* Task Dropdown */}
                                        <div className="space-y-1.5">
                                            <label className="text-xs font-bold text-on-surface-variant uppercase tracking-wider block">
                                                Task
                                            </label>
                                            <select
                                                value={tsFormTaskId}
                                                onChange={(e) => {
                                                    const val = e.target.value;
                                                    setTsFormTaskId(val);
                                                    const found = availableTasks.find(t => String(t._id || t.taskId) === String(val));
                                                    if (found && !tsFormDescription) {
                                                        setTsFormDescription(found.taskName || '');
                                                    }
                                                }}
                                                disabled={!tsFormSubModuleId || availableTasks.length === 0}
                                                className="w-full h-10 px-3 text-xs bg-surface border border-outline-variant/30 rounded-lg text-on-surface focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent font-medium disabled:opacity-50"
                                            >
                                                <option value="">
                                                    {!tsFormSubModuleId ? '-- Select Submodule First --' : (availableTasks.length === 0 ? '-- No Tasks Found --' : '-- Select Task --')}
                                                </option>
                                                {availableTasks.map((t) => (
                                                    <option key={t._id || t.taskId} value={t._id || t.taskId}>
                                                        {t.taskName} {t.status ? `(${t.status})` : ''}
                                                    </option>
                                                ))}
                                            </select>
                                        </div>
                                    </div>

                                    {selectedTask && (
                                        <div className="flex items-center gap-2 pt-1 text-xs">
                                            <span className="text-on-surface-variant font-medium">Task Current Status:</span>
                                            <span className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${selectedTask.status === 'Completed' ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-amber-50 text-amber-700 border border-amber-200'}`}>
                                                {selectedTask.status || 'Not Started'}
                                            </span>
                                        </div>
                                    )}
                                </div>
                            )}

                            {/* Date and Time Section */}
                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                                <div className="space-y-1.5">
                                    <label className="text-xs font-bold text-on-surface-variant uppercase tracking-wider block">
                                        Work Date <span className="text-rose-500">*</span>
                                    </label>
                                    <div className="h-10">
                                        <FormattedDateInput
                                            value={tsFormDate}
                                            onChange={(val) => setTsFormDate(val)}
                                            placeholder="DD/MM/YYYY"
                                            allowClear={false}
                                            className="h-10 text-xs"
                                        />
                                    </div>
                                </div>

                                <div className="space-y-1.5">
                                    <label className="text-xs font-bold text-on-surface-variant uppercase tracking-wider block">
                                        Start Time <span className="text-rose-500">*</span>
                                    </label>
                                    <input
                                        type="time"
                                        value={tsFormStartTime}
                                        onChange={(e) => setTsFormStartTime(e.target.value)}
                                        className="w-full h-10 px-3 text-xs bg-surface-container-low border border-outline-variant/30 rounded-lg text-on-surface focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent font-mono"
                                        required
                                    />
                                </div>

                                <div className="space-y-1.5">
                                    <label className="text-xs font-bold text-on-surface-variant uppercase tracking-wider block">
                                        End Time <span className="text-rose-500">*</span>
                                    </label>
                                    <input
                                        type="time"
                                        value={tsFormEndTime}
                                        onChange={(e) => setTsFormEndTime(e.target.value)}
                                        className="w-full h-10 px-3 text-xs bg-surface-container-low border border-outline-variant/30 rounded-lg text-on-surface focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent font-mono"
                                        required
                                    />
                                </div>
                            </div>

                            {/* Duration Preview Banner */}
                            {tsFormStartTime && tsFormEndTime && durationPreview && (
                                <div className={`p-2.5 rounded-lg border text-xs flex items-center gap-2 ${durationPreview.error ? 'bg-rose-500/10 border-rose-500/30 text-rose-600' : 'bg-emerald-500/10 border-emerald-500/30 text-emerald-700'}`}>
                                    <Icon name={durationPreview.error ? 'error' : 'schedule'} size={16} />
                                    <span className="font-semibold">
                                        {durationPreview.error ? durationPreview.error : `Calculated Work Duration: ${durationPreview.formatted}`}
                                    </span>
                                </div>
                            )}

                            {/* Work Description */}
                            <div className="space-y-1.5">
                                <label className="text-xs font-bold text-on-surface-variant uppercase tracking-wider block">
                                    Work Description <span className="text-rose-500">*</span>
                                </label>
                                <textarea
                                    rows="3"
                                    value={tsFormDescription}
                                    onChange={(e) => setTsFormDescription(e.target.value)}
                                    placeholder="Provide detailed description of the tasks performed, achievements, or updates..."
                                    className="w-full px-3 py-2 text-xs bg-surface-container-low border border-outline-variant/30 rounded-lg text-on-surface focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent"
                                    required
                                />
                            </div>

                            {/* Task & Timesheet Status Selector */}
                            <div className="space-y-2">
                                <label className="text-xs font-bold text-on-surface-variant uppercase tracking-wider block">
                                    Status & Employee Synchronization <span className="text-rose-500">*</span>
                                </label>
                                <div className="grid grid-cols-2 gap-3">
                                    <button
                                        type="button"
                                        onClick={() => setTsFormStatus('Completed')}
                                        className={`p-3 rounded-xl border text-left flex items-start gap-2.5 transition-all cursor-pointer ${tsFormStatus === 'Completed' ? 'border-emerald-500 bg-emerald-500/10 text-emerald-800 shadow-sm ring-1 ring-emerald-500' : 'border-outline-variant/30 bg-surface-container-low hover:bg-surface-container text-on-surface-variant'}`}
                                    >
                                        <div className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 mt-0.5 ${tsFormStatus === 'Completed' ? 'bg-emerald-600 text-white' : 'border border-outline-variant/40'}`}>
                                            {tsFormStatus === 'Completed' && <Icon name="check" size={14} />}
                                        </div>
                                        <div>
                                            <div className="font-extrabold text-xs">Completed</div>
                                            <div className="text-[10px] opacity-80 mt-0.5">Task marked complete on employee side</div>
                                        </div>
                                    </button>

                                    <button
                                        type="button"
                                        onClick={() => setTsFormStatus('Pending')}
                                        className={`p-3 rounded-xl border text-left flex items-start gap-2.5 transition-all cursor-pointer ${tsFormStatus === 'Pending' ? 'border-amber-500 bg-amber-500/10 text-amber-800 shadow-sm ring-1 ring-amber-500' : 'border-outline-variant/30 bg-surface-container-low hover:bg-surface-container text-on-surface-variant'}`}
                                    >
                                        <div className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 mt-0.5 ${tsFormStatus === 'Pending' ? 'bg-amber-600 text-white' : 'border border-outline-variant/40'}`}>
                                            {tsFormStatus === 'Pending' && <Icon name="check" size={14} />}
                                        </div>
                                        <div>
                                            <div className="font-extrabold text-xs">Pending</div>
                                            <div className="text-[10px] opacity-80 mt-0.5">Task marked pending / in-progress</div>
                                        </div>
                                    </button>
                                </div>
                            </div>

                            {/* Auto-Sync Banner */}
                            {/* <div className="p-3 bg-primary/5 rounded-xl border border-primary/20 flex items-start gap-2.5 text-xs text-on-surface-variant">
                                <Icon name="sync_alt" size={18} className="text-primary shrink-0 mt-0.5" />
                                <div>
                                    <span className="font-bold text-on-surface">Automatic Two-Way Synchronization: </span>
                                    <span>Updating this timesheet status to <strong>Completed</strong> or <strong>Pending</strong> will immediately synchronize the corresponding task, submodule, and project status in the employee's portal.</span>
                                </div>
                            </div> */}

                            {/* Modal Footer Buttons */}
                            <div className="pt-3 flex justify-end gap-3 border-t border-outline-variant/20 shrink-0">
                                <button
                                    type="button"
                                    onClick={handleCloseTimesheetModal}
                                    className="px-4 py-2 border border-outline-variant/30 rounded-lg text-xs font-bold hover:bg-surface-container-low transition-colors cursor-pointer"
                                >
                                    Cancel
                                </button>
                                <button
                                    type="submit"
                                    disabled={isSubmittingTimesheet || (durationPreview && durationPreview.error)}
                                    className="px-5 py-2 bg-primary text-white rounded-lg text-xs font-bold shadow-md shadow-primary/20 hover:brightness-110 active:scale-[0.98] transition-all cursor-pointer flex items-center gap-1.5 disabled:opacity-50"
                                >
                                    {isSubmittingTimesheet ? (
                                        <>
                                            <Icon name="sync" size={14} className="animate-spin" />
                                            <span>Saving...</span>
                                        </>
                                    ) : (
                                        <>
                                            <Icon name={isEditingTimesheet ? "save" : "add"} size={16} />
                                            <span>{isEditingTimesheet ? 'Update Timesheet Entry' : 'Create Timesheet Entry'}</span>
                                        </>
                                    )}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* ── Accept Not Working to Working Modal ──────────────────────── */}
            {isAcceptModalOpen && acceptingLog && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
                    <div className="fixed inset-0 bg-black/50" onClick={handleCloseAcceptModal} />
                    <div className="bg-white rounded-2xl shadow-2xl w-full max-w-[540px] flex flex-col overflow-hidden relative z-10 border border-outline-variant/30 animate-toast-in">
                        {/* Header */}
                        <div className="flex items-center justify-between px-6 py-4 border-b border-outline-variant/20 bg-emerald-50/60 shrink-0">
                            <div className="flex items-center gap-3">
                                <div className="w-10 h-10 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center shadow-xs">
                                    <Icon name="check_circle" size={22} />
                                </div>
                                <div>
                                    <h3 className="font-extrabold text-base text-on-surface">
                                        Accept Not Working as Working
                                    </h3>
                                    <p className="text-xs text-on-surface-variant">
                                        For {emp?.name || 'Employee'} • Convert idle / not working gap to productive time
                                    </p>
                                </div>
                            </div>
                            <button
                                type="button"
                                onClick={handleCloseAcceptModal}
                                className="p-1.5 rounded-lg text-on-surface-variant hover:text-on-surface hover:bg-surface-container-high transition-colors cursor-pointer"
                                aria-label="Close"
                            >
                                <Icon name="close" size={20} />
                            </button>
                        </div>

                        {/* Modal Body */}
                        <form onSubmit={handleConfirmAcceptNotWorking} className="p-6 space-y-4">
                            {/* Summary Card of the Not Working Entry */}
                            <div className="bg-surface-container-low p-4 rounded-xl border border-outline-variant/20 space-y-2 text-xs">
                                <div className="flex justify-between items-center">
                                    <span className="text-on-surface-variant font-bold uppercase tracking-wider text-[10px]">Work Date:</span>
                                    <span className="font-bold text-on-surface">{formatDateOnly(acceptingLog.date) || formatDisplayDate(acceptingLog.date)}</span>
                                </div>
                                <div className="flex justify-between items-center">
                                    <span className="text-on-surface-variant font-bold uppercase tracking-wider text-[10px]">Time Range:</span>
                                    <span className="font-mono text-on-surface font-semibold">{acceptingLog.startTime} - {acceptingLog.endTime || '—'}</span>
                                </div>
                                <div className="flex justify-between items-center">
                                    <span className="text-on-surface-variant font-bold uppercase tracking-wider text-[10px]">Duration:</span>
                                    <span className="font-extrabold text-emerald-700">{acceptingLog.totalTime || (acceptingLog.totalMinutes ? `${acceptingLog.totalMinutes} mins` : '—')}</span>
                                </div>
                                {acceptingLog.reason && (
                                    <div className="pt-2 border-t border-outline-variant/10">
                                        <span className="text-rose-700 font-bold block mb-0.5">Employee Stated Reason:</span>
                                        <p className="text-on-surface bg-rose-50/70 p-2.5 rounded-lg border border-rose-200/60 font-medium italic break-words">
                                            {acceptingLog.reason}
                                        </p>
                                    </div>
                                )}
                            </div>

                            {/* Confirmation Banner */}
                            <div className="p-3.5 bg-emerald-50 rounded-xl border border-emerald-200/80 flex items-start gap-3 text-xs text-emerald-900">
                                <Icon name="verified" size={20} className="text-emerald-600 shrink-0 mt-0.5" />
                                <div className="space-y-0.5">
                                    <span className="font-extrabold block text-emerald-800">Convert to Working Time</span>
                                    <span className="text-emerald-700/90 font-medium">
                                        Accepting this time log will convert it to a <strong>Working</strong> entry and add its full duration to the employee's total productive working hours.
                                    </span>
                                </div>
                            </div>

                            {/* Footer Buttons */}
                            <div className="pt-3 flex justify-end gap-3 border-t border-outline-variant/20">
                                <button
                                    type="button"
                                    onClick={handleCloseAcceptModal}
                                    className="px-4 py-2 border border-outline-variant/30 rounded-lg text-xs font-bold hover:bg-surface-container-low transition-colors cursor-pointer"
                                >
                                    Cancel
                                </button>
                                <button
                                    type="submit"
                                    disabled={isSubmittingAccept}
                                    className="px-5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold shadow-md shadow-emerald-600/20 active:scale-[0.98] transition-all cursor-pointer flex items-center gap-1.5 disabled:opacity-50"
                                >
                                    {isSubmittingAccept ? (
                                        <>
                                            <Icon name="sync" size={14} className="animate-spin" />
                                            <span>Accepting...</span>
                                        </>
                                    ) : (
                                        <>
                                            <Icon name="check_circle" size={15} />
                                            <span>Confirm & Accept as Working</span>
                                        </>
                                    )}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* ── Admin Notice Review Modal (Just Accept / Reject) ── */}
            <AdminNoticeReviewModal
                isOpen={isNoticeModalOpen}
                onClose={() => {
                    setIsNoticeModalOpen(false);
                    setSelectedNoticeReq(null);
                }}
                request={selectedNoticeReq}
                onSuccess={() => {
                    fetchEmployee(filterDate, taskFilterDate);
                }}
            />

        </div>
    );
}

export default ViewEmployee;