import React, { useState, useEffect, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import Icon from "../../../../components/Icon";
import FrequentlyAccessedStar from "../../../../components/FrequentlyAccessedStar";
import { TableLoader } from "../../../../components/Loader";
import { useToast } from "../../../../context/ToastContext";
import { getTodayAttendance, getMonthlyAttendance, applyGlobalTimeSheet } from "../../../../api/attendanceService";
import { getEmployees } from "../../../../api/employeeService";
import { getHolidays } from "../../../../api/holidayService";import TimePickerInput from "../../../../components/TimePickerInput";

const MONTH_NAMES = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December"
];
const DAY_NAMES = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

// Helper for backend image URLs
const getFileURL = (pathStr) => {
  if (!pathStr) return "";
  if (pathStr.startsWith("http://") || pathStr.startsWith("https://")) return pathStr;
  const backendBase = (import.meta.env.VITE_IMAGE_URL).replace("/projectManagement-backend", "");
  return `${backendBase}${pathStr.startsWith("/") ? "" : "/"}${pathStr}`;
};

// Format Date YYYY-MM-DD
const formatYYYYMMDD = (d) => {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
};

const AdminAttendance = () => {
  const navigate = useNavigate();
  const toast = useToast();
  const today = useMemo(() => new Date(), []);

  // Active Tab: 'today' | 'monthly'
  const [activeTab, setActiveTab] = useState("today");

  // Server response states from AttendanceController
  const [todayData, setTodayData] = useState(null);
  const [monthlyData, setMonthlyData] = useState(null);
  const [isLoading, setIsLoading] = useState(true);


  // ── Today's Attendance Filter State ─────────────────────────────────────────
  const [selectedDate, setSelectedDate] = useState(formatYYYYMMDD(today));
  const [todaySearch, setTodaySearch] = useState("");
  const [todayStatusFilter, setTodayStatusFilter] = useState("all");

  // ── Monthly Attendance Filter State ─────────────────────────────────────────
  const [selectedMonth, setSelectedMonth] = useState(today.getMonth() + 1); // 1-12
  const [selectedYear, setSelectedYear] = useState(today.getFullYear());
  const [monthlySearch, setMonthlySearch] = useState("");

  // ── Modal for Employee Calendar Breakdown ──────────────────────────────────
  const [selectedEmployeeForModal, setSelectedEmployeeForModal] = useState(null);

  // ── Global Timesheet Modal State ──────────────────────────────────────────
  const [isGlobalModalOpen, setIsGlobalModalOpen] = useState(false);
  const [globalDate, setGlobalDate] = useState(formatYYYYMMDD(today));
  const [globalStartTime, setGlobalStartTime] = useState("10:00");
  const [globalStartAmPm, setGlobalStartAmPm] = useState("AM");
  const [globalEndTime, setGlobalEndTime] = useState("12:00");
  const [globalEndAmPm, setGlobalEndAmPm] = useState("PM");
  const [globalTaskDetails, setGlobalTaskDetails] = useState("");
  const [globalStatus, setGlobalStatus] = useState("Completed");
  const [globalTargetScope, setGlobalTargetScope] = useState("all"); // 'all' | 'selected'
  const [globalSelectedEmpIds, setGlobalSelectedEmpIds] = useState([]);
  const [globalModalPresentEmployees, setGlobalModalPresentEmployees] = useState([]);
  const [isLoadingModalEmps, setIsLoadingModalEmps] = useState(false);
  const [isSubmittingGlobal, setIsSubmittingGlobal] = useState(false);

  // Dynamically load attendance for globalDate whenever modal is open or date changes
  useEffect(() => {
    if (!isGlobalModalOpen || !globalDate) return;
    let isCancelled = false;

    const loadModalAttendance = async () => {
      setIsLoadingModalEmps(true);
      try {
        const res = await getTodayAttendance({ date: globalDate, role: "all", employeeStatus: "Active" });
        if (isCancelled) return;
        if (res && res.success && Array.isArray(res.employees)) {
          // Strictly ONLY Active Present employees — Absent or Inactive employees are completely excluded
          const presentOnly = res.employees.filter((e) => e.status === "Present" && !e.isInactive);
          setGlobalModalPresentEmployees(presentOnly);
          setGlobalSelectedEmpIds(presentOnly.map((e) => e.id || e._id || e.employeeId).filter(Boolean));
        } else {
          const fallbackPresent = (todayData?.employees || []).filter((e) => e.status === "Present" && !e.isInactive);
          setGlobalModalPresentEmployees(fallbackPresent);
          setGlobalSelectedEmpIds(fallbackPresent.map((e) => e.id || e._id || e.employeeId).filter(Boolean));
        }
      } catch (err) {
        if (!isCancelled) {
          const fallbackPresent = (todayData?.employees || []).filter((e) => e.status === "Present" && !e.isInactive);
          setGlobalModalPresentEmployees(fallbackPresent);
          setGlobalSelectedEmpIds(fallbackPresent.map((e) => e.id || e._id || e.employeeId).filter(Boolean));
        }
      } finally {
        if (!isCancelled) setIsLoadingModalEmps(false);
      }
    };

    loadModalAttendance();
    return () => {
      isCancelled = true;
    };
  }, [isGlobalModalOpen, globalDate]);

  // Calculate duration in minutes between 2 times
  const calculateGlobalDurationMinutes = (timeStr, amPmStr, endTimeStr, endAmPmStr) => {
    if (!timeStr || !endTimeStr) return 0;
    const parse = (t, ap) => {
      const parts = String(t || "").split(":");
      let h = parseInt(parts[0], 10) || 0;
      const m = parseInt(parts[1], 10) || 0;
      if (ap === "PM" && h < 12) h += 12;
      if (ap === "AM" && h === 12) h = 0;
      return h * 60 + m;
    };
    const sMins = parse(timeStr, amPmStr);
    const eMins = parse(endTimeStr, endAmPmStr);
    return eMins > sMins ? eMins - sMins : 0;
  };

  const handleOpenGlobalModal = () => {
    const defaultDate = selectedDate || formatYYYYMMDD(today);
    setGlobalDate(defaultDate);
    setGlobalStartTime("10:00");
    setGlobalStartAmPm("AM");
    setGlobalEndTime("12:00");
    setGlobalEndAmPm("PM");
    setGlobalTaskDetails("");
    setGlobalStatus("Completed");
    setGlobalTargetScope("all");
    const presentOnly = (todayData?.employees || []).filter((e) => e.status === "Present");
    setGlobalModalPresentEmployees(presentOnly);
    setGlobalSelectedEmpIds(presentOnly.map((e) => e.id || e._id || e.employeeId).filter(Boolean));
    setIsGlobalModalOpen(true);
  };

  const handleToggleSelectEmployee = (empId) => {
    setGlobalSelectedEmpIds((prev) =>
      prev.includes(empId) ? prev.filter((id) => id !== empId) : [...prev, empId]
    );
  };

  const handleSelectAllEmployees = () => {
    const presentIds = globalModalPresentEmployees
      .map((e) => e.id || e._id || e.employeeId)
      .filter(Boolean);
    setGlobalSelectedEmpIds(presentIds);
  };

  const handleDeselectAllEmployees = () => {
    setGlobalSelectedEmpIds([]);
  };

  const handleSubmitGlobalTimesheet = async (e) => {
    e.preventDefault();
    if (!globalDate) {
      toast.error("Please select a date");
      return;
    }
    if (!globalStartTime || !globalEndTime) {
      toast.error("Please enter Starting Time and Ending Time");
      return;
    }
    const dur = calculateGlobalDurationMinutes(globalStartTime, globalStartAmPm, globalEndTime, globalEndAmPm);
    if (dur <= 0) {
      toast.error("Ending Time must be after Starting Time");
      return;
    }
    if (!globalTaskDetails.trim()) {
      toast.error("Please enter a description for the global timesheet");
      return;
    }

    // STRICT REQUIREMENT: Only target Present employees — Absent employees are strictly excluded and never stored
    const presentEmployees = globalModalPresentEmployees;
    const targetIds =
      globalTargetScope === "selected"
        ? globalSelectedEmpIds.filter((id) =>
            presentEmployees.some((pe) => (pe.id || pe._id || pe.employeeId) === id)
          )
        : presentEmployees.map((pe) => pe.id || pe._id || pe.employeeId).filter(Boolean);

    if (targetIds.length === 0) {
      toast.error("No present employees available on this date. Global timesheet is not stored for absent employees.");
      return;
    }

    try {
      setIsSubmittingGlobal(true);
      const payload = {
        date: globalDate,
        startTime: `${globalStartTime} ${globalStartAmPm}`,
        endTime: `${globalEndTime} ${globalEndAmPm}`,
        taskDetails: globalTaskDetails.trim(),
        customProjectName: "Others",
        status: globalStatus,
        targetEmployeeIds: targetIds
      };

      const res = await applyGlobalTimeSheet(payload);
      if (res && res.success) {
        toast.success(res.message || "Global Timesheet successfully applied to present employees!");
        setIsGlobalModalOpen(false);
        if (activeTab === "today") {
          await fetchTodayData({ date: globalDate });
        } else {
          await fetchMonthlyData();
        }
      } else {
        toast.error(res?.message || "Failed to apply global timesheet");
      }
    } catch (err) {
      console.error("Error applying global timesheet:", err);
      toast.error(err.response?.data?.message || err.message || "Failed to apply global timesheet");
    } finally {
      setIsSubmittingGlobal(false);
    }
  };

  // Available Years options (starting from 2025 up to at least 2028, and automatically advancing with future years)
  const availableYears = useMemo(() => {
    const list = [];
    const curr = today.getFullYear();
    const startYear = 2025;
    const endYear = Math.max(curr + 1);
    for (let y = startYear; y <= endYear; y++) {
      list.push(y);
    }
    return list;
  }, [today]);

  // ── Fetch Today's Attendance from Backend API with Filters ──────────────────
  const fetchTodayData = async (customParams) => {
    const params = {
      date: selectedDate,
      search: todaySearch,
      status: todayStatusFilter,
      role: "all",
      employeeStatus: "Active",
      ...customParams
    };

    try {
      setIsLoading(true);
      // 1. Primary: Call AttendanceController GET /attendance/today with backend filters
      try {
        const res = await getTodayAttendance(params);
        if (res && res.success && Array.isArray(res.employees)) {
          setTodayData(res);
          return;
        }
      } catch (controllerErr) {
        console.warn("AttendanceController /attendance/today endpoint error, running fallback:", controllerErr);
      }

      // 2. Fallback: Query live employee & holiday endpoints if controller not yet deployed on server
      const [empRes, holRes] = await Promise.all([
        getEmployees(),
        getHolidays().catch(() => ({ success: false, holidays: [] }))
      ]);

      const emps = empRes?.employees || empRes?.data || (Array.isArray(empRes) ? empRes : []);
      const hols = holRes?.holidays || holRes?.data || (Array.isArray(holRes) ? holRes : []);

      const qDate = new Date(`${params.date}T00:00:00`);
      const isSunday = qDate.getDay() === 0;
      const matchedHoliday = hols.find((h) => {
        if (!h.holidayDate) return false;
        const hStr = typeof h.holidayDate === "string" ? h.holidayDate.split("T")[0] : formatYYYYMMDD(new Date(h.holidayDate));
        return hStr === params.date;
      });
      const isHoliday = Boolean(matchedHoliday);
      const holidayName = matchedHoliday ? matchedHoliday.holidayName : "";

      let presentCount = 0;
      let absentCount = 0;
      const roleSet = new Set();

      const employeeList = emps.map((emp) => {
        const attList = Array.isArray(emp.attendance) ? emp.attendance : [];
        const attRecord = attList.find((a) => a.date === params.date);
        const pos = emp.position || emp.designation || "Team Member";
        if (pos) roleSet.add(pos);

        const empStatus = emp.status || "Active";
        const isInactive = empStatus === "Inactive" || empStatus === "Relieved";

        let status = "Absent";
        let loginTime = "";
        let logoutTime = "";
        let autoLoggedOut = false;

        if (attRecord) {
          loginTime = attRecord.loginTime || "";
          logoutTime = attRecord.logoutTime || "";
          autoLoggedOut = Boolean(attRecord.autoLoggedOut);

          if (attRecord.status === "Present" || loginTime) {
            status = "Present";
          }
        }

        return {
          id: emp._id || emp.id,
          name: emp.name || emp.fullName || "Unknown",
          email: emp.email || "",
          phone: emp.phone || "",
          position: pos,
          joiningDate: emp.joiningDate || "",
          photo: emp.photo || "",
          employeeStatus: empStatus,
          isInactive,
          status,
          loginTime,
          logoutTime,
          autoLoggedOut
        };
      });

      const activeCount = employeeList.filter((e) => !e.isInactive).length;
      const inactiveCount = employeeList.filter((e) => e.isInactive).length;

      // Filter on client only if fallback is triggered
      const sTerm = (params.search || "").toLowerCase().trim();
      const stFilter = (params.status || "all").toLowerCase().trim();
      const rFilter = (params.role || "all").toLowerCase().trim();
      const empStFilter = (params.employeeStatus || "all").toLowerCase().trim();

      const filteredList = employeeList.filter((emp) => {
        const matchSearch =
          !sTerm ||
          (emp.name || "").toLowerCase().includes(sTerm) ||
          (emp.email || "").toLowerCase().includes(sTerm) ||
          (emp.phone || "").toLowerCase().includes(sTerm);

        const matchStatus =
          stFilter === "all" ||
          (emp.status || "").toLowerCase() === stFilter;

        const matchRole =
          rFilter === "all" ||
          (emp.position || "").toLowerCase() === rFilter;

        const matchEmpStatus = !emp.isInactive;

        return matchSearch && matchStatus && matchRole && matchEmpStatus;
      });

      filteredList.forEach((emp) => {
        if (emp.status === "Present") presentCount++;
        else absentCount++;
      });

      setTodayData({
        success: true,
        date: params.date,
        isSunday,
        isHoliday,
        holidayName,
        roles: Array.from(roleSet).sort(),
        summary: {
          totalEmployees: filteredList.length,
          totalActiveEmployees: activeCount,
          totalInactiveEmployees: inactiveCount,
          presentCount,
          absentCount,
          isSunday,
          isHoliday,
          holidayName
        },
        employees: filteredList
      });
    } catch (err) {
      console.error("Failed to load today's attendance data:", err);
      toast.error("Failed to load today's attendance data");
    } finally {
      setIsLoading(false);
    }
  };

  // ── Fetch Monthly Attendance from Backend API with Filters ────────────────
  const fetchMonthlyData = async (customParams) => {
    const params = {
      month: selectedMonth,
      year: selectedYear,
      search: monthlySearch,
      role: "all",
      employeeStatus: "Active",
      ...customParams
    };

    try {
      setIsLoading(true);
      // 1. Primary: Call AttendanceController GET /attendance/monthly with backend filters
      try {
        const res = await getMonthlyAttendance(params);
        if (res && res.success && Array.isArray(res.employees)) {
          setMonthlyData(res);
          return;
        }
      } catch (controllerErr) {
        console.warn("AttendanceController /attendance/monthly endpoint error, running fallback:", controllerErr);
      }

      // 2. Fallback: Query live employee & holiday endpoints if controller not yet deployed on server
      const [empRes, holRes] = await Promise.all([
        getEmployees(),
        getHolidays().catch(() => ({ success: false, holidays: [] }))
      ]);

      const emps = empRes?.employees || empRes?.data || (Array.isArray(empRes) ? empRes : []);
      const hols = holRes?.holidays || holRes?.data || (Array.isArray(holRes) ? holRes : []);

      const monthIndex = params.month - 1;
      const daysInMonth = new Date(params.year, params.month, 0).getDate();
      const todayMidnight = new Date(today.getFullYear(), today.getMonth(), today.getDate());

      const holidayMap = new Map();
      hols.forEach((h) => {
        if (h.holidayDate) {
          const hStr = typeof h.holidayDate === "string" ? h.holidayDate.split("T")[0] : formatYYYYMMDD(new Date(h.holidayDate));
          const [hY, hM] = hStr.split("-").map(Number);
          if (hY === params.year && hM === params.month) {
            holidayMap.set(hStr, h.holidayName || "Holiday");
          }
        }
      });

      let monthTotalSundays = 0;
      let monthTotalHolidays = 0;
      let monthTotalWorkingDays = 0;

      for (let d = 1; d <= daysInMonth; d++) {
        const date = new Date(params.year, monthIndex, d);
        const dateStr = `${params.year}-${String(params.month).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
        const dayOfWeek = date.getDay();

        if (dayOfWeek === 0) {
          monthTotalSundays++;
        } else if (holidayMap.has(dateStr)) {
          monthTotalHolidays++;
        } else {
          monthTotalWorkingDays++;
        }
      }

      let orgPresentSum = 0;
      let orgAbsentSum = 0;
      const roleSet = new Set();

      const employeeList = emps.map((emp) => {
        const attList = Array.isArray(emp.attendance) ? emp.attendance : [];
        const empJoiningDate = emp.joiningDate ? new Date(emp.joiningDate) : null;
        if (empJoiningDate) empJoiningDate.setHours(0, 0, 0, 0);

        const pos = emp.position || emp.designation || "Team Member";
        if (pos) roleSet.add(pos);

        const empStatus = emp.status || "Active";
        const isInactive = empStatus === "Inactive" || empStatus === "Relieved";

        let empWorkingDays = 0;
        let empPresentDays = 0;
        let empAbsentDays = 0;
        let empSundays = 0;
        let empHolidays = 0;

        const dailyBreakdown = {};

        for (let d = 1; d <= daysInMonth; d++) {
          const date = new Date(params.year, monthIndex, d);
          date.setHours(0, 0, 0, 0);
          const dateStr = `${params.year}-${String(params.month).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
          const dayOfWeek = date.getDay();

          const isBeforeJoin = empJoiningDate && date < empJoiningDate;
          const isFuture = date > todayMidnight;
          const isHoliday = holidayMap.has(dateStr);
          const isSunday = dayOfWeek === 0;

          const attRecord = attList.find((a) => a.date === dateStr);

          if (isBeforeJoin) {
            dailyBreakdown[d] = { status: "not_joined", label: "Not Joined" };
          } else if (isHoliday) {
            empHolidays++;
            dailyBreakdown[d] = { status: "holiday", label: holidayMap.get(dateStr) || "Holiday" };
          } else if (isSunday) {
            empSundays++;
            empWorkingDays++;
            empPresentDays++;
            dailyBreakdown[d] = { status: "sunday", label: "Sunday (8h Working)" };
          } else if (attRecord && (attRecord.status === "Present" || attRecord.loginTime)) {
            empWorkingDays++;
            empPresentDays++;
            dailyBreakdown[d] = {
              status: "present",
              label: "Present",
              loginTime: attRecord.loginTime || "",
              logoutTime: attRecord.logoutTime || ""
            };
          } else if (isFuture) {
            dailyBreakdown[d] = { status: "future", label: "Future" };
          } else {
            empWorkingDays++;
            empAbsentDays++;
            dailyBreakdown[d] = { status: "absent", label: "Absent" };
          }
        }

        const attendancePercentage = empWorkingDays > 0
          ? Math.round((empPresentDays / empWorkingDays) * 100)
          : 0;

        return {
          id: emp._id || emp.id,
          name: emp.name || emp.fullName || "Unknown",
          email: emp.email || "",
          phone: emp.phone || "",
          position: pos,
          joiningDate: emp.joiningDate || "",
          photo: emp.photo || "",
          employeeStatus: empStatus,
          isInactive,
          totalWorkingDays: empWorkingDays,
          totalPresentDays: empPresentDays,
          totalAbsentDays: empAbsentDays,
          totalSundays: empSundays,
          totalHolidays: empHolidays,
          attendancePercentage,
          dailyBreakdown
        };
      });

      const activeCount = employeeList.filter((e) => !e.isInactive).length;
      const inactiveCount = employeeList.filter((e) => e.isInactive).length;

      // Filter on client only if fallback is triggered
      const sTerm = (params.search || "").toLowerCase().trim();
      const rFilter = (params.role || "all").toLowerCase().trim();
      const empStFilter = (params.employeeStatus || "all").toLowerCase().trim();

      const filteredList = employeeList.filter((emp) => {
        const matchSearch =
          !sTerm ||
          (emp.name || "").toLowerCase().includes(sTerm) ||
          (emp.email || "").toLowerCase().includes(sTerm) ||
          (emp.phone || "").toLowerCase().includes(sTerm);

        const matchRole =
          rFilter === "all" ||
          (emp.position || "").toLowerCase() === rFilter;

        const matchEmpStatus = !emp.isInactive;

        return matchSearch && matchRole && matchEmpStatus;
      });

      filteredList.forEach((emp) => {
        orgPresentSum += emp.totalPresentDays;
        orgAbsentSum += emp.totalAbsentDays;
      });

      const totalWorkingDaysAll = filteredList.reduce((sum, e) => sum + e.totalWorkingDays, 0);
      const overallOrgPercentage = totalWorkingDaysAll > 0
        ? Math.round((orgPresentSum / totalWorkingDaysAll) * 100)
        : 0;

      setMonthlyData({
        success: true,
        year: params.year,
        month: params.month,
        daysInMonth,
        roles: Array.from(roleSet).sort(),
        summary: {
          totalSundays: monthTotalSundays,
          totalHolidays: monthTotalHolidays,
          totalWorkingDays: monthTotalWorkingDays,
          totalEmployees: filteredList.length,
          totalActiveEmployees: activeCount,
          totalInactiveEmployees: inactiveCount,
          totalPresentDays: orgPresentSum,
          totalAbsentDays: orgAbsentSum,
          overallAttendancePercentage: overallOrgPercentage
        },
        employees: filteredList
      });
    } catch (err) {
      console.error("Failed to load monthly attendance data:", err);
      toast.error("Failed to load monthly attendance data");
    } finally {
      setIsLoading(false);
    }
  };

  // ── Sync with Today Filters & Tab ───────────────────────────────────────────
  useEffect(() => {
    if (activeTab === "today") {
      const timer = setTimeout(() => {
        fetchTodayData({
          date: selectedDate,
          search: todaySearch,
          status: todayStatusFilter,
          role: "all",
          employeeStatus: "Active"
        });
      }, 250);
      return () => clearTimeout(timer);
    }
  }, [activeTab, selectedDate, todaySearch, todayStatusFilter]);

  // ── Sync with Monthly Filters & Tab ─────────────────────────────────────────
  useEffect(() => {
    if (activeTab === "monthly") {
      const timer = setTimeout(() => {
        fetchMonthlyData({
          month: selectedMonth,
          year: selectedYear,
          search: monthlySearch,
          role: "all",
          employeeStatus: "Active"
        });
      }, 250);
      return () => clearTimeout(timer);
    }
  }, [activeTab, selectedMonth, selectedYear, monthlySearch]);

  // ── Employees returned directly from Backend ────────────────────────────────
  const todayEmployees = todayData?.employees || [];
  const monthlyEmployees = monthlyData?.employees || [];

  // ── Load xlsx dynamically from CDN (SheetJS) ──────────────────────────────
  const loadXlsx = () =>
    new Promise((resolve, reject) => {
      if (window.XLSX) {
        resolve(window.XLSX);
        return;
      }
      const existing = document.querySelector('script[data-xlsx="sheetjs"]');
      if (existing) {
        existing.addEventListener("load", () => resolve(window.XLSX));
        existing.addEventListener("error", () => reject(new Error("Failed to load xlsx library")));
        return;
      }
      const script = document.createElement("script");
      script.setAttribute("data-xlsx", "sheetjs");
      script.src = "https://cdn.sheetjs.com/xlsx-0.20.3/package/dist/xlsx.full.min.js";
      script.onload = () => resolve(window.XLSX);
      script.onerror = () => reject(new Error("Failed to load xlsx library"));
      document.head.appendChild(script);
    });

  // ── Export Monthly Report to Excel (.xlsx) ──────────────────────────────────
  const exportMonthlyExcel = async () => {
    if (!monthlyEmployees || monthlyEmployees.length === 0) {
      toast.error("No attendance data to export");
      return;
    }

    try {
      const XLSX = await loadXlsx();
      const monthName = MONTH_NAMES[selectedMonth - 1];
      const daysInMonth =
        monthlyData?.daysInMonth ||
        new Date(selectedYear, selectedMonth, 0).getDate();

      // Build worksheet data rows
      const excelRows = monthlyEmployees.map((emp, idx) => {
        const row = {
          "S.No": idx + 1,
          "Employee Name": emp.name || "",
          "Email": emp.email || "",
          "Designation": emp.position || "",
          "Total Working Days": emp.totalWorkingDays,
          "Present Days": emp.totalPresentDays,
          "Absent Days": emp.totalAbsentDays,
          "Attendance Rate": `${emp.attendancePercentage}%`
        };

        // Day by day details
        for (let d = 1; d <= daysInMonth; d++) {
          const info = emp.dailyBreakdown?.[d];
          let statusText = "—";
          if (info) {
            if (info.status === "present") {
              statusText = info.loginTime ? `Present (${info.loginTime})` : "Present";
            } else if (info.status === "absent") {
              statusText = "Absent";
            } else if (info.status === "holiday") {
              statusText = `Holiday (${info.label || "Holiday"})`;
            } else if (info.status === "sunday") {
              statusText = "Sunday";
            } else if (info.status === "not_joined") {
              statusText = "Not Joined";
            } else if (info.status === "future") {
              statusText = "Future";
            }
          }
          row[`Day ${d}`] = statusText;
        }

        return row;
      });

      const ws = XLSX.utils.json_to_sheet(excelRows);

      // Auto column widths
      const colWidths = [
        { wch: 6 },   // S.No
        { wch: 22 },  // Employee Name
        { wch: 26 },  // Email
        { wch: 22 },  // Designation
        { wch: 18 },  // Total Working Days
        { wch: 14 },  // Present Days
        { wch: 14 },  // Absent Days
        { wch: 16 }   // Attendance Rate
      ];
      for (let d = 1; d <= daysInMonth; d++) {
        colWidths.push({ wch: 18 });
      }
      ws["!cols"] = colWidths;

      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, `${monthName}_${selectedYear}`);

      const fileName = `Attendance_Report_${monthName}_${selectedYear}.xlsx`;
      XLSX.writeFile(wb, fileName);
      toast.success("Excel sheet downloaded successfully");
    } catch (err) {
      console.error("Excel export error:", err);
      toast.error("Failed to export Excel sheet");
    }
  };

  return (
    <div className="space-y-6">
      {/* ── Page Header & Tab Navigation ──────────────────────────────────── */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-headline-lg font-headline-lg text-on-surface">Attendance Module</h2>
            <FrequentlyAccessedStar
              name="Attendance"
              path="/admin/attendance"
              icon="event_available"
              size={22}
            />
          </div>
          <p className="text-body-md text-on-surface-variant mt-1">
            Monitor real-time daily employee attendance and comprehensive monthly reports.
          </p>
        </div>

      
      </div>

      {/* ── TAB 1: TODAY'S ATTENDANCE ────────────────────────────────────────── */}
      {activeTab === "today" && (
        <div className="space-y-6">
          {/* Special Day Banner (Sunday / Holiday) */}
          {todayData?.isSunday && (
            <div className="p-4 bg-slate-100 border border-slate-200 rounded-lg flex items-center gap-3 text-slate-700 font-semibold text-xs animate-fade-in">
              <div className="w-8 h-8 rounded-lg bg-slate-200 flex items-center justify-center flex-shrink-0">
                <Icon name="event_busy" size={18} />
              </div>
              <div>
                <p className="font-bold text-sm">Sunday — Weekend Off</p>
                <p className="text-[11px] text-slate-500">Regular office operations are closed today.</p>
              </div>
            </div>
          )}

          {todayData?.isHoliday && (
            <div className="p-4 bg-amber-50 border border-amber-200 rounded-lg flex items-center gap-3 text-amber-800 font-semibold text-xs animate-fade-in">
              <div className="w-8 h-8 rounded-lg bg-amber-200 flex items-center justify-center flex-shrink-0 text-amber-900">
                <Icon name="stars" size={18} />
              </div>
              <div>
                <p className="font-bold text-sm">
                  Official Public Holiday: {todayData.holidayName || todayData.summary?.holidayName || "Holiday"}
                </p>
                <p className="text-[11px] text-amber-700">Company holiday observed on this date.</p>
              </div>
            </div>
          )}

          {/* Today KPI Summary Cards (3 Cards: Total, Present, Absent) */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            {/* Total Employees */}
            <div className="p-4 sm:p-5 bg-white rounded-lg shadow-sm border border-outline-variant/30 flex items-center justify-between">
              <div className="space-y-1">
                <p className="text-[10px] sm:text-xs font-bold text-on-surface-variant uppercase tracking-wider">
                  Total Active Employees
                </p>
                <p className="text-title-lg sm:text-display-sm font-bold text-on-surface leading-none">
                  {todayData?.summary?.totalActiveEmployees ?? todayData?.summary?.totalEmployees ?? 0}
                </p>
                <span className="text-[11px] font-semibold text-slate-500">
                  Active Staff
                </span>
              </div>
              <div className="w-9 h-9 sm:w-12 sm:h-12 rounded-lg bg-surface-container flex items-center justify-center text-on-surface-variant flex-shrink-0">
                <Icon name="groups" size={20} />
              </div>
            </div>

            {/* Present Today */}
            <div className="p-4 sm:p-5 bg-white rounded-lg shadow-sm border border-outline-variant/30 flex items-center justify-between">
              <div className="space-y-1">
                <p className="text-[10px] sm:text-xs font-bold text-on-surface-variant uppercase tracking-wider">
                  Present Today
                </p>
                <p className="text-title-lg sm:text-display-sm font-bold text-green-600 leading-none">
                  {todayData?.summary?.presentCount ?? 0}
                </p>
                <span className="text-[11px] font-bold text-green-600 flex items-center gap-1">
                  <span className="w-2 h-2 rounded-full bg-green-500 animate-pulse"></span>
                  Active / Logged In
                </span>
              </div>
              <div className="w-9 h-9 sm:w-12 sm:h-12 rounded-lg bg-green-50 flex items-center justify-center text-green-600 flex-shrink-0">
                <Icon name="check_circle" size={20} />
              </div>
            </div>

            {/* Absent Today */}
            <div className="p-4 sm:p-5 bg-white rounded-lg shadow-sm border border-outline-variant/30 flex items-center justify-between">
              <div className="space-y-1">
                <p className="text-[10px] sm:text-xs font-bold text-on-surface-variant uppercase tracking-wider">
                  Absent Today
                </p>
                <p className="text-title-lg sm:text-display-sm font-bold text-red-600 leading-none">
                  {todayData?.summary?.absentCount ?? 0}
                </p>
                <span className="text-[11px] font-bold text-red-600">Not Logged In</span>
              </div>
              <div className="w-9 h-9 sm:w-12 sm:h-12 rounded-lg bg-red-50 flex items-center justify-center text-red-600 flex-shrink-0">
                <Icon name="cancel" size={20} />
              </div>
            </div>
          </div>

          {/* Today Employees List Table */}
          <div className="bg-white rounded-lg border border-outline-variant/30 shadow-sm overflow-hidden space-y-4 p-5">
            {/* Search, Date Selector & Filters in Single Row */}
            <div className="flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3">
              {/* Search Bar */}
              <div className="relative flex-1 min-w-[200px]">
                <Icon
                  name="search"
                  size={18}
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-on-surface-variant pointer-events-none"
                />
                <input
                  type="text"
                  placeholder="Search employee by name, email, or phone..."
                  value={todaySearch}
                  onChange={(e) => setTodaySearch(e.target.value)}
                  className="w-full pl-9 pr-4 py-2 bg-surface-container-low border border-outline-variant/30 rounded-lg text-xs font-medium focus:outline-none focus:ring-2 focus:ring-primary"
                />
              </div>



              {/* Tab Switcher Pills */}
              <div className="flex bg-surface-container-low p-1 rounded-lg border border-outline-variant/20 self-start sm:self-auto h-11">
                <button
                  type="button"
                  onClick={() => setActiveTab("today")}
                  className={`px-4 h-full flex items-center gap-2 rounded-md font-bold text-xs transition-all cursor-pointer ${
                    activeTab === "today"
                      ? "bg-primary text-white shadow-sm"
                      : "text-on-surface-variant hover:text-on-surface hover:bg-surface-container"
                  }`}
                >
                  <Icon name="event_available" size={16} />
                  <span>Today's Attendance</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab("monthly")}
                  className={`px-4 h-full flex items-center gap-2 rounded-md font-bold text-xs transition-all cursor-pointer ${
                    activeTab === "monthly"
                      ? "bg-primary text-white shadow-sm"
                      : "text-on-surface-variant hover:text-on-surface hover:bg-surface-container"
                  }`}
                >
                  <Icon name="calendar_month" size={16} />
                  <span>Monthly Attendance</span>
                </button>
              </div>

              {/* Date Selector, Filters, Refresh */}
              <div className="flex items-center gap-2 flex-wrap">
                {/* Date Picker */}
                <div className="flex items-center gap-1.5 bg-surface-container-low border border-outline-variant/30 px-3 py-1.5 rounded-lg">
                  <Icon name="calendar_today" size={14} className="text-primary" />
                  <input
                    type="date"
                    value={selectedDate}
                    onChange={(e) => setSelectedDate(e.target.value)}
                    className="bg-transparent text-xs font-bold text-on-surface focus:outline-none cursor-pointer"
                  />
                  {selectedDate !== formatYYYYMMDD(today) && (
                    <button
                      type="button"
                      onClick={() => setSelectedDate(formatYYYYMMDD(today))}
                      className="text-[10px] font-bold text-primary hover:underline ml-1 cursor-pointer"
                      title="Reset to today"
                    >
                      Today
                    </button>
                  )}
                </div>

                {/* Status Filter */}
                <select
                  value={todayStatusFilter}
                  onChange={(e) => setTodayStatusFilter(e.target.value)}
                  className="px-3 py-2 bg-surface-container-low border border-outline-variant/30 rounded-lg text-xs font-bold text-on-surface focus:outline-none focus:ring-2 focus:ring-primary cursor-pointer"
                >
                  <option value="all">All Statuses</option>
                  <option value="Present">Present Only</option>
                  <option value="Absent">Absent Only</option>
                </select>

                {/* Global Timesheet Button */}
                <button
                  type="button"
                  onClick={handleOpenGlobalModal}
                  className="h-10 px-4 bg-primary hover:brightness-110 active:scale-95 text-white rounded-lg font-bold text-xs flex items-center gap-1.5 shadow-sm transition-all cursor-pointer whitespace-nowrap"
                  title="Apply a global timesheet entry across all active present employees under project 'Others'"
                >
                  <Icon name="more_time" size={17} />
                  <span>Global Timesheet</span>
                </button>
              </div>
            </div>

            {/* Table */}
            <div className="overflow-x-auto custom-scrollbar">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-outline-variant/20 text-[11px] font-extrabold uppercase tracking-wider text-on-surface-variant bg-surface-container-low/50">
                    <th className="py-3 px-4">#</th>
                    <th className="py-3 px-4">Employee</th>
                    <th className="py-3 px-4">Role / Designation</th>
                    <th className="py-3 px-4 text-center">Status</th>
                    <th className="py-3 px-4 text-center whitespace-nowrap">Login Time</th>
                    <th className="py-3 px-4 text-center whitespace-nowrap">Logout Time</th>
                 
                    <th className="py-3 px-4 text-center whitespace-nowrap">Attendance</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-outline-variant/15 text-xs font-medium">
                  {isLoading ? (
                    <TableLoader
                      colSpan={8}
                      message="Loading today's attendance records..."
                      subMessage="Fetching real-time login and logout data."
                      icon="event_available"
                    />
                  ) : todayEmployees.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="py-12 text-center text-on-surface-variant font-medium">
                        <div className="flex flex-col items-center justify-center gap-1.5">
                          <Icon name="search" size={24} className="text-slate-400" />
                          <p className="font-bold text-sm">No employee records found</p>
                          <p className="text-[11px] text-slate-500">Try adjusting your search or filters.</p>
                        </div>
                      </td>
                    </tr>
                  ) : (
                    todayEmployees.map((emp, idx) => {
                      const isPresent = emp.status === "Present";

                      return (
                        <tr
                          key={emp.id}
                          className="hover:bg-surface-container-lowest transition-colors group"
                        >
                          <td className="py-3 px-4 text-slate-400 font-bold">{idx + 1}</td>
                          <td className="py-3 px-4">
                            <div
                              onClick={() => {
                                const empId = emp.id || emp._id || emp.employeeId;
                                if (empId) navigate(`/admin/employees/${empId}`);
                              }}
                              className="flex items-center gap-3 cursor-pointer group/emp w-fit"
                              title={`View ${emp.name}'s profile`}
                            >
                              {emp.photo ? (
                                <img
                                  src={getFileURL(emp.photo)}
                                  alt={emp.name}
                                  className="w-9 h-9 rounded-full object-cover border border-outline-variant/30 flex-shrink-0 group-hover/emp:ring-2 group-hover/emp:ring-primary/40 transition-all"
                                  onError={(e) => {
                                    e.target.style.display = "none";
                                    e.target.nextSibling.style.display = "flex";
                                  }}
                                />
                              ) : null}
                              <div
                                className="w-9 h-9 rounded-full bg-primary/10 text-primary font-bold text-xs flex items-center justify-center flex-shrink-0 group-hover/emp:bg-primary group-hover/emp:text-white transition-all"
                                style={{ display: emp.photo ? "none" : "flex" }}
                              >
                                {emp.name?.charAt(0)?.toUpperCase() || "E"}
                              </div>
                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5">
                                  <p className="font-bold text-on-surface text-xs truncate group-hover/emp:text-primary group-hover/emp:underline transition-colors">
                                    {emp.name}
                                  </p>
                                  {emp.isInactive && (
                                    <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-rose-50 text-rose-700 border border-rose-200 flex-shrink-0">
                                      {emp.employeeStatus || "Inactive"}
                                    </span>
                                  )}
                                </div>
                                <p className="text-[11px] text-on-surface-variant truncate">
                                  {emp.email || emp.phone || "No contact"}
                                </p>
                              </div>
                            </div>
                          </td>
                          <td className="py-3 px-4 text-on-surface-variant font-medium">
                            <span className="inline-block bg-slate-100 text-slate-700 px-2 py-0.5 rounded text-[11px]">
                              {emp.position || "General Staff"}
                            </span>
                          </td>
                          <td className="py-3 px-4 text-center">
                            {isPresent ? (
                              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></span>
                                Present
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold bg-rose-50 text-rose-700 border border-rose-200">
                                <span className="w-1.5 h-1.5 rounded-full bg-rose-500"></span>
                                Absent
                              </span>
                            )}
                          </td>
                          <td className="py-3 px-4 text-center whitespace-nowrap">
                            <span
                              className={`font-semibold text-xs whitespace-nowrap ${isPresent ? "text-emerald-700" : "text-slate-400"
                                }`}
                            >
                              {emp.loginTime || "—"}
                            </span>
                          </td>
                          <td className="py-3 px-4 text-center whitespace-nowrap">
                            <span
                              className={`font-semibold text-xs whitespace-nowrap ${emp.logoutTime ? "text-slate-700" : "text-slate-400"
                                }`}
                            >
                              {emp.logoutTime || "—"}
                            </span>
                          </td>
                          
                          <td className="py-3 px-4 text-center whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => {
                                const empId = emp.id || emp._id || emp.employeeId;
                                if (empId) navigate(`/admin/employees/${empId}/attendance`);
                              }}
                              className="p-1.5 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-600 border border-blue-200 transition-colors inline-flex items-center justify-center cursor-pointer shadow-2xs hover:shadow-xs active:scale-95"
                              title={emp.isInactive ? `View ${emp.name}'s Attendance History (Read-Only)` : `View ${emp.name}'s Attendance Records`}
                            >
                              <Icon name="calendar_month" size={17} />
                            </button>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ── TAB 2: MONTHLY ATTENDANCE ──────────────────────────────────────── */}
      {activeTab === "monthly" && (
        <div className="space-y-6">
          {/* Month Summary KPI Metrics (3 Cards: Working Days, Holidays, Sundays) */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            {/* Total Working Days */}
            <div className="p-4 sm:p-5 bg-white rounded-lg shadow-sm border border-outline-variant/30 flex items-center justify-between">
              <div className="space-y-1">
                <p className="text-[10px] sm:text-xs font-bold text-on-surface-variant uppercase tracking-wider">
                  Total Working Days
                </p>
                <p className="text-title-lg sm:text-display-sm font-bold text-on-surface leading-none">
                  {monthlyData?.summary?.totalWorkingDays ?? 0}
                </p>
                <span className="text-[11px] font-semibold text-slate-500">Sundays Included &amp; Holidays Excluded</span>
              </div>
              <div className="w-9 h-9 sm:w-12 sm:h-12 rounded-lg bg-surface-container flex items-center justify-center text-on-surface-variant flex-shrink-0">
                <Icon name="work_history" size={20} />
              </div>
            </div>

            {/* Total Holidays */}
            <div className="p-4 sm:p-5 bg-white rounded-lg shadow-sm border border-outline-variant/30 flex items-center justify-between">
              <div className="space-y-1">
                <p className="text-[10px] sm:text-xs font-bold text-on-surface-variant uppercase tracking-wider">
                  Total Holidays
                </p>
                <p className="text-title-lg sm:text-display-sm font-bold text-amber-500 leading-none">
                  {monthlyData?.summary?.totalHolidays ?? 0}
                </p>
                <span className="text-[11px] font-semibold text-amber-600">Official Public Holidays</span>
              </div>
              <div className="w-9 h-9 sm:w-12 sm:h-12 rounded-lg bg-amber-50 flex items-center justify-center text-amber-500 flex-shrink-0">
                <Icon name="stars" size={20} />
              </div>
            </div>

            {/* Total Sundays */}
            <div className="p-4 sm:p-5 bg-white rounded-lg shadow-sm border border-outline-variant/30 flex items-center justify-between">
              <div className="space-y-1">
                <p className="text-[10px] sm:text-xs font-bold text-on-surface-variant uppercase tracking-wider">
                  Total Sundays
                </p>
                <p className="text-title-lg sm:text-display-sm font-bold text-slate-700 leading-none">
                  {monthlyData?.summary?.totalSundays ?? 0}
                </p>
                <span className="text-[11px] font-semibold text-slate-500">Weekend Days</span>
              </div>
              <div className="w-9 h-9 sm:w-12 sm:h-12 rounded-lg bg-surface-container flex items-center justify-center text-on-surface-variant flex-shrink-0">
                <Icon name="date_range" size={20} />
              </div>
            </div>
          </div>

          {/* Monthly Employees Summary Table */}
          <div className="bg-white rounded-lg border border-outline-variant/30 shadow-sm overflow-hidden space-y-4 p-5">
            {/* Search, Month/Year Selectors, Filters, Export & Refresh in Single Row */}
            <div className="flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3">
              {/* Search Bar */}
              <div className="relative flex-1 min-w-[200px]">
                <Icon
                  name="search"
                  size={18}
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-on-surface-variant pointer-events-none"
                />
                <input
                  type="text"
                  placeholder="Search employee by name, email, or role..."
                  value={monthlySearch}
                  onChange={(e) => setMonthlySearch(e.target.value)}
                  className="w-full pl-9 pr-4 py-2 bg-surface-container-low border border-outline-variant/30 rounded-lg text-xs font-medium focus:outline-none focus:ring-2 focus:ring-primary"
                />
              </div>



              {/* Tab Switcher Pills */}
              <div className="flex bg-surface-container-low p-1 rounded-lg border border-outline-variant/20 self-start sm:self-auto h-11">
                <button
                  type="button"
                  onClick={() => setActiveTab("today")}
                  className={`px-4 h-full flex items-center gap-2 rounded-md font-bold text-xs transition-all cursor-pointer ${
                    activeTab === "today"
                      ? "bg-primary text-white shadow-sm"
                      : "text-on-surface-variant hover:text-on-surface hover:bg-surface-container"
                  }`}
                >
                  <Icon name="event_available" size={16} />
                  <span>Today's Attendance</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab("monthly")}
                  className={`px-4 h-full flex items-center gap-2 rounded-md font-bold text-xs transition-all cursor-pointer ${
                    activeTab === "monthly"
                      ? "bg-primary text-white shadow-sm"
                      : "text-on-surface-variant hover:text-on-surface hover:bg-surface-container"
                  }`}
                >
                  <Icon name="calendar_month" size={16} />
                  <span>Monthly Attendance</span>
                </button>
              </div>

              {/* Controls Group */}
              <div className="flex items-center gap-2 flex-wrap">
                {/* Month selector */}
                <select
                  value={selectedMonth}
                  onChange={(e) => setSelectedMonth(Number(e.target.value))}
                  className="px-3 py-2 bg-surface-container-low border border-outline-variant/30 rounded-lg text-xs font-bold text-on-surface focus:outline-none focus:ring-2 focus:ring-primary cursor-pointer"
                >
                  {MONTH_NAMES.map((mName, idx) => (
                    <option key={mName} value={idx + 1}>
                      {mName}
                    </option>
                  ))}
                </select>

                {/* Year selector */}
                <select
                  value={selectedYear}
                  onChange={(e) => setSelectedYear(Number(e.target.value))}
                  className="px-3 py-2 bg-surface-container-low border border-outline-variant/30 rounded-lg text-xs font-bold text-on-surface focus:outline-none focus:ring-2 focus:ring-primary cursor-pointer"
                >
                  {availableYears.map((y) => (
                    <option key={y} value={y}>
                      {y}
                    </option>
                  ))}
                </select>

                {/* Export Excel */}
                <button
                  type="button"
                  onClick={exportMonthlyExcel}
                  className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-lg transition-colors flex items-center gap-1.5 shadow-sm cursor-pointer"
                  title="Export Attendance Report to Excel (.xlsx)"
                >
                  <Icon name="description" size={14} />
                  <span>Export Excel</span>
                </button>
              </div>
            </div>

            {/* Table */}
            <div className="overflow-x-auto custom-scrollbar">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-outline-variant/20 text-[11px] font-extrabold uppercase tracking-wider text-on-surface-variant bg-surface-container-low/50">
                    <th className="py-3 px-3">#</th>
                    <th className="py-3 px-4">Employee</th>
                    <th className="py-3 px-3 text-center">Working Days</th>
                    <th className="py-3 px-3 text-center">Present</th>
                    <th className="py-3 px-3 text-center">Absent</th>
                    <th className="py-3 px-4 text-center">Attendance %</th>
                    <th className="py-3 px-3 text-center">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-outline-variant/15 text-xs font-medium">
                  {isLoading ? (
                    <TableLoader
                      colSpan={7}
                      message="Loading monthly attendance summaries..."
                      subMessage="Calculating monthly working days, presents, and rates."
                      icon="calendar_month"
                    />
                  ) : monthlyEmployees.length === 0 ? (
                    <tr>
                      <td colSpan="7" className="py-12 text-center text-on-surface-variant font-medium">
                        <div className="flex flex-col items-center justify-center gap-1.5">
                          <Icon name="search" size={24} className="text-slate-400" />
                          <p className="font-bold text-sm">No employee summaries found</p>
                          <p className="text-[11px] text-slate-500">Try adjusting your search or filters.</p>
                        </div>
                      </td>
                    </tr>
                  ) : (
                    monthlyEmployees.map((emp, idx) => {
                      const rate = emp.attendancePercentage || 0;
                      const rateColor =
                        rate >= 90
                          ? "text-emerald-700 bg-emerald-50 border-emerald-200"
                          : rate >= 75
                            ? "text-blue-700 bg-blue-50 border-blue-200"
                            : "text-rose-700 bg-rose-50 border-rose-200";

                      const barBg =
                        rate >= 90 ? "bg-emerald-500" : rate >= 75 ? "bg-blue-500" : "bg-rose-500";

                      return (
                        <tr
                          key={emp.id || idx}
                          className="hover:bg-surface-container-low/40 transition-colors"
                        >
                          <td className="py-3.5 px-3 font-bold text-on-surface-variant">
                            {idx + 1}
                          </td>
                          <td className="py-3.5 px-4">
                            <div
                              onClick={() => {
                                const empId = emp.id || emp._id || emp.employeeId;
                                if (empId) navigate(`/admin/employees/${empId}`);
                              }}
                              className="flex items-center gap-3 cursor-pointer group/emp w-fit"
                              title={`View ${emp.name}'s profile`}
                            >
                              {emp.photo ? (
                                <img
                                  src={getFileURL(emp.photo)}
                                  alt={emp.name}
                                  className="w-9 h-9 rounded-full object-cover border border-outline-variant/30 flex-shrink-0 group-hover/emp:ring-2 group-hover/emp:ring-primary/40 transition-all"
                                  onError={(e) => {
                                    e.target.style.display = "none";
                                  }}
                                />
                              ) : (
                                <div className="w-9 h-9 rounded-full bg-primary/10 text-primary font-black flex items-center justify-center text-xs flex-shrink-0 group-hover/emp:bg-primary group-hover/emp:text-white transition-all">
                                  {(emp.name || "E").charAt(0).toUpperCase()}
                                </div>
                              )}
                              <div>
                                <div className="flex items-center gap-1.5">
                                  <span className="font-bold text-on-surface block leading-tight group-hover/emp:text-primary group-hover/emp:underline transition-colors">
                                    {emp.name}
                                  </span>
                                  {emp.isInactive && (
                                    <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-rose-50 text-rose-700 border border-rose-200 flex-shrink-0">
                                      {emp.employeeStatus || "Inactive"}
                                    </span>
                                  )}
                                </div>
                                <span className="text-[11px] text-on-surface-variant/70 font-semibold block">
                                  {emp.position}
                                </span>
                              </div>
                            </div>
                          </td>
                          {/* Working Days */}
                          <td className="py-3.5 px-3 text-center">
                            <span className="font-extrabold text-slate-800 bg-slate-100 px-2.5 py-1 rounded-md border border-slate-200">
                              {emp.totalWorkingDays}
                            </span>
                          </td>
                          {/* Present Days */}
                          <td className="py-3.5 px-3 text-center">
                            <span className="font-extrabold text-emerald-800 bg-emerald-100 px-2.5 py-1 rounded-md border border-emerald-300">
                              {emp.totalPresentDays}
                            </span>
                          </td>
                          {/* Absent Days */}
                          <td className="py-3.5 px-3 text-center">
                            <span className="font-extrabold text-rose-800 bg-rose-100 px-2.5 py-1 rounded-md border border-rose-300">
                              {emp.totalAbsentDays}
                            </span>
                          </td>
                          {/* Attendance % */}
                          <td className="py-3.5 px-4 text-center">
                            <div className="flex flex-col items-center gap-1 min-w-[90px]">
                              <span
                                className={`text-[11px] font-extrabold px-2 py-0.5 rounded-full border ${rateColor}`}
                              >
                                {rate}%
                              </span>
                              <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
                                <div
                                  className={`h-full ${barBg} transition-all duration-500`}
                                  style={{ width: `${rate}%` }}
                                />
                              </div>
                            </div>
                          </td>
                          {/* Actions */}
                          <td className="py-3.5 px-3 text-center">
                            <button
                              type="button"
                              onClick={() => setSelectedEmployeeForModal(emp)}
                              className="px-3 py-1.5 bg-primary/10 hover:bg-primary/20 text-primary text-xs font-bold rounded-lg transition-colors flex items-center justify-center gap-1 mx-auto cursor-pointer"
                              title="View Calendar Breakdown"
                            >
                              <Icon name="calendar_month" size={14} />
                              <span>View Calendar</span>
                            </button>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ── EMPLOYEE MONTHLY CALENDAR BREAKDOWN MODAL ───────────────────────── */}
      {selectedEmployeeForModal && (
        <div className="fixed inset-0 z-[110] flex items-center justify-center p-4">
          {/* Backdrop */}
          <div
            className="absolute inset-0 bg-black/60 backdrop-blur-sm animate-fade-in"
            onClick={() => setSelectedEmployeeForModal(null)}
          />

          {/* Modal Content */}
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-[650px] max-h-[90vh] flex flex-col overflow-hidden relative z-10 animate-toast-in border border-outline-variant/30">
            {/* Header */}
            <div className="px-6 py-4 border-b border-outline-variant/20 flex justify-between items-center bg-white">
              <div
                className="flex items-center gap-3 cursor-pointer group/modalemp"
                onClick={() => {
                  const empId = selectedEmployeeForModal.id || selectedEmployeeForModal._id || selectedEmployeeForModal.employeeId;
                  if (empId) navigate(`/admin/employees/${empId}`);
                }}
                title={`View ${selectedEmployeeForModal.name}'s profile`}
              >
                <div className="w-10 h-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center flex-shrink-0 font-black text-sm group-hover/modalemp:bg-primary group-hover/modalemp:text-white transition-colors">
                  {(selectedEmployeeForModal.name || "E").charAt(0).toUpperCase()}
                </div>
                <div>
                  <h3 className="text-base font-black text-on-surface group-hover/modalemp:text-primary group-hover/modalemp:underline transition-colors flex items-center gap-1.5">
                    {selectedEmployeeForModal.name} — Attendance Breakdown
                    <Icon name="open_in_new" size={15} className="text-on-surface-variant group-hover/modalemp:text-primary" />
                  </h3>
                  <p className="text-xs text-on-surface-variant font-medium">
                    {MONTH_NAMES[selectedMonth - 1]} {selectedYear} • {selectedEmployeeForModal.position}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedEmployeeForModal(null)}
                className="p-1.5 rounded-lg hover:bg-surface-container text-on-surface-variant hover:text-on-surface transition-colors cursor-pointer"
              >
                <Icon name="close" size={20} />
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-6 overflow-y-auto space-y-4 custom-scrollbar">
              {/* Quick Summary Pill Bar (5 items) */}
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-center text-xs">
                <div className="p-2 rounded-lg bg-slate-100 border border-slate-200">
                  <span className="text-[10px] text-slate-500 font-bold block uppercase">Working</span>
                  <span className="text-sm font-black text-slate-800">
                    {selectedEmployeeForModal.totalWorkingDays}
                  </span>
                </div>
                <div className="p-2 rounded-lg bg-emerald-50 border border-emerald-200">
                  <span className="text-[10px] text-emerald-700 font-bold block uppercase">Present</span>
                  <span className="text-sm font-black text-emerald-800">
                    {selectedEmployeeForModal.totalPresentDays}
                  </span>
                </div>
                <div className="p-2 rounded-lg bg-rose-50 border border-rose-200">
                  <span className="text-[10px] text-rose-700 font-bold block uppercase">Absent</span>
                  <span className="text-sm font-black text-rose-800">
                    {selectedEmployeeForModal.totalAbsentDays}
                  </span>
                </div>
                <div className="p-2 rounded-lg bg-teal-50 border border-teal-200">
                  <span className="text-[10px] text-teal-700 font-bold block uppercase">Holidays</span>
                  <span className="text-sm font-black text-teal-800">
                    {selectedEmployeeForModal.totalHolidays}
                  </span>
                </div>
                <div className="p-2 rounded-lg bg-slate-100 border border-slate-200">
                  <span className="text-[10px] text-slate-500 font-bold block uppercase">Sundays</span>
                  <span className="text-sm font-black text-slate-700">
                    {selectedEmployeeForModal.totalSundays}
                  </span>
                </div>
              </div>

              {/* Month Calendar Grid */}
              <div className="bg-surface-container-low/40 p-3 rounded-xl border border-outline-variant/20">
                <div className="grid grid-cols-7 gap-1 text-center font-bold text-[11px] text-on-surface-variant pb-2 border-b border-outline-variant/20 mb-2">
                  {DAY_NAMES.map((d) => (
                    <div key={d} className={d === "Sun" ? "text-rose-500" : ""}>
                      {d}
                    </div>
                  ))}
                </div>

                {/* Day Blocks */}
                {(() => {
                  const daysInMonth = monthlyData?.daysInMonth || new Date(selectedYear, selectedMonth, 0).getDate();
                  const firstDayOfWeek = new Date(selectedYear, selectedMonth - 1, 1).getDay();
                  const cells = [];

                  // Empty offset cells before 1st day of month
                  for (let i = 0; i < firstDayOfWeek; i++) {
                    cells.push(<div key={`empty_${i}`} className="h-14 rounded-lg bg-transparent" />);
                  }

                  // Month day cells
                  for (let d = 1; d <= daysInMonth; d++) {
                    const info = selectedEmployeeForModal.dailyBreakdown?.[d] || {
                      status: "future",
                      label: "Future"
                    };

                    let cellStyle = "bg-white border-outline-variant/20 text-slate-700";
                    let badge = null;

                    switch (info.status) {
                      case "present":
                        cellStyle = "bg-emerald-100/70 border-emerald-300 text-emerald-900";
                        badge = (
                          <div className="flex flex-col items-center leading-none gap-0.5">
                            <span className="text-[9px] font-bold text-emerald-800 block truncate">
                              {info.loginTime || "Present"}
                            </span>
                            {info.timingDiff && info.logoutTime && (
                              <span
                                className={`px-1 py-0.2 rounded text-[7.5px] font-black leading-tight ${
                                  info.timingDiff.status === 'surplus'
                                    ? 'bg-emerald-200 text-emerald-900 border border-emerald-400'
                                    : info.timingDiff.status === 'deficit'
                                    ? 'bg-rose-200 text-rose-900 border border-rose-400'
                                    : 'bg-slate-200 text-slate-800 border border-slate-300'
                                }`}
                                title={
                                  info.timingDiff.isCompensated
                                    ? `Fulfilled with ${info.timingDiff.permissionMinutes}m permission`
                                    : `Shift Diff: ${info.timingDiff.diffText}`
                                }
                              >
                                {info.timingDiff.diffText}
                              </span>
                            )}
                          </div>
                        );
                        break;
                      case "absent":
                        cellStyle = "bg-rose-100/70 border-rose-300 text-rose-900";
                        badge = <span className="text-[9px] font-bold text-rose-800 block">Absent</span>;
                        break;
                      case "holiday":
                        cellStyle = "bg-teal-100/70 border-teal-300 text-teal-900";
                        badge = (
                          <span className="text-[9px] font-bold text-teal-800 block truncate" title={info.label}>
                            {info.label}
                          </span>
                        );
                        break;
                      case "sunday":
                        cellStyle = "bg-slate-100 border-slate-200 text-slate-500";
                        badge = <span className="text-[9px] font-semibold text-slate-500 block">Sun</span>;
                        break;
                      case "not_joined":
                        cellStyle = "bg-slate-50 border-slate-200/50 text-slate-400 opacity-60";
                        badge = <span className="text-[9px] text-slate-400 block">—</span>;
                        break;
                      default:
                        cellStyle = "bg-slate-50 border-slate-200/40 text-slate-400";
                        badge = null;
                        break;
                    }

                    cells.push(
                      <div
                        key={`day_${d}`}
                        className={`h-14 p-1 rounded-lg border flex flex-col justify-between transition-all ${cellStyle}`}
                      >
                        <span className="text-xs font-black text-left">{d}</span>
                        {badge}
                      </div>
                    );
                  }

                  return <div className="grid grid-cols-7 gap-1">{cells}</div>;
                })()}
              </div>

              {/* Color Legend */}
              <div className="flex items-center justify-center gap-4 flex-wrap text-[11px] pt-1 font-semibold text-slate-600">
                <div className="flex items-center gap-1.5">
                  <span className="w-3 h-3 rounded-full bg-emerald-500" />
                  <span>Present</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="w-3 h-3 rounded-full bg-rose-500" />
                  <span>Absent</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="w-3 h-3 rounded-full bg-teal-500" />
                  <span>Holiday</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="w-3 h-3 rounded-full bg-slate-400" />
                  <span>Sunday</span>
                </div>
              </div>
            </div>

            {/* Footer */}
            <div className="px-6 py-3 border-t border-outline-variant/20 flex justify-end bg-surface-container-low/40">
              <button
                type="button"
                onClick={() => setSelectedEmployeeForModal(null)}
                className="px-4 py-1.5 bg-primary text-white text-xs font-bold rounded-lg hover:brightness-110 cursor-pointer shadow-sm"
              >
                Close Breakdown
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── GLOBAL TIMESHEET MODAL ────────────────────────────────────────── */}
      {isGlobalModalOpen && (
        <div className="fixed inset-0 z-[120] flex items-center justify-center p-3 sm:p-4 bg-slate-900/60 backdrop-blur-xs animate-fade-in">
          <div
            className="fixed inset-0"
            onClick={() => !isSubmittingGlobal && setIsGlobalModalOpen(false)}
          />

          <div className="relative z-10 bg-white rounded-2xl shadow-2xl max-w-xl w-full border border-slate-200 overflow-hidden flex flex-col max-h-[92vh] animate-toast-in">
            {/* Header */}
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between bg-gradient-to-r from-primary/10 via-slate-50 to-transparent shrink-0">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center flex-shrink-0 shadow-xs">
                  <Icon name="more_time" size={22} />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-800 flex items-center gap-2">
                    <span>Global Timesheet</span>
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-primary/10 text-primary uppercase tracking-wide">
                      Project: Others
                    </span>
                  </h3>
                  <p className="text-xs text-slate-500">
                    Store and synchronize work time across all employees automatically
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={isSubmittingGlobal}
                onClick={() => setIsGlobalModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors cursor-pointer"
              >
                <Icon name="close" size={20} />
              </button>
            </div>

            {/* Form */}
            <form onSubmit={handleSubmitGlobalTimesheet} className="flex-1 overflow-y-auto p-6 space-y-4 text-xs">
              {/* Informative Overlap Protection Banner */}
              <div className="bg-amber-50/90 border border-amber-200 rounded-xl p-3.5 flex items-start gap-3">
                <div className="w-7 h-7 rounded-lg bg-amber-100 text-amber-800 flex items-center justify-center flex-shrink-0 mt-0.5">
                  <Icon name="swap_horiz" size={17} />
                </div>
                <div className="text-[11px] text-amber-900 leading-relaxed">
                  <p className="font-bold text-amber-950 mb-0.5">Smart Overlap Trimming & Auto-Calculation</p>
                  <p>
                    If an employee has an overlapping pending log (e.g. <strong>9:30 AM to 12:00 PM Pending</strong>), it will be automatically converted to <strong>9:30 AM to 10:00 AM Pending</strong>. The <strong>10:00 AM to 12:00 PM</strong> Global Timesheet will calculate under project <strong>Others</strong> without double counting hours.
                  </p>
                </div>
              </div>

              {/* Date & Project Row */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block font-bold text-slate-700 uppercase tracking-wider mb-1.5 text-[11px]">
                    Date <span className="text-rose-500">*</span>
                  </label>
                  <div className="relative">
                    <input
                      type="date"
                      value={globalDate}
                      onChange={(e) => setGlobalDate(e.target.value)}
                      className="w-full h-10 px-3 bg-slate-50 border border-slate-200 rounded-lg text-xs font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-primary focus:bg-white"
                      required
                    />
                  </div>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 uppercase tracking-wider mb-1.5 text-[11px]">
                    Project Name
                  </label>
                  <div className="h-10 px-3 bg-slate-100/80 border border-slate-200 rounded-lg flex items-center justify-between text-slate-600 font-bold">
                    <span className="flex items-center gap-1.5 text-slate-800">
                      <Icon name="folder_shared" size={16} className="text-primary" />
                      Others
                    </span>
                    <span className="text-[10px] text-slate-400 font-medium">Global Work</span>
                  </div>
                </div>
              </div>

              {/* Time Range Inputs */}
              <div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-[#4b5563] uppercase tracking-wider mb-1.5">
                      Starting Time <span className="text-rose-500">*</span>
                    </label>
                    <TimePickerInput
                      value={globalStartTime}
                      amPm={globalStartAmPm}
                      onChangeTime={(val) => setGlobalStartTime(val)}
                      onChangeAmPm={(val) => setGlobalStartAmPm(val)}
                      className="w-full justify-between"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-[#4b5563] uppercase tracking-wider mb-1.5">
                      Ending Time <span className="text-rose-500">*</span>
                    </label>
                    <TimePickerInput
                      value={globalEndTime}
                      amPm={globalEndAmPm}
                      onChangeTime={(val) => setGlobalEndTime(val)}
                      onChangeAmPm={(val) => setGlobalEndAmPm(val)}
                      className="w-full justify-between"
                    />
                  </div>
                </div>

                {/* Quick Presets & Duration Badge */}
                <div className="mt-2.5 flex items-center justify-between flex-wrap gap-2">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="text-[10px] font-bold text-slate-400 uppercase">Presets:</span>
                    {[
                      { label: "10 AM – 12 PM", sH: "10:00", sAp: "AM", eH: "12:00", eAp: "PM" },
                      { label: "11 AM – 1 PM", sH: "11:00", sAp: "AM", eH: "01:00", eAp: "PM" },
                      { label: "2:30 PM – 4:30 PM", sH: "02:30", sAp: "PM", eH: "04:30", eAp: "PM" },
                      { label: "Full Day (9:30 – 6:30)", sH: "09:30", sAp: "AM", eH: "06:30", eAp: "PM" },
                    ].map((p, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => {
                          setGlobalStartTime(p.sH);
                          setGlobalStartAmPm(p.sAp);
                          setGlobalEndTime(p.eH);
                          setGlobalEndAmPm(p.eAp);
                        }}
                        className="px-2 py-0.5 rounded bg-slate-100 hover:bg-primary/10 hover:text-primary text-[10px] font-semibold text-slate-600 border border-slate-200 transition-colors cursor-pointer"
                      >
                        {p.label}
                      </button>
                    ))}
                  </div>

                  {(() => {
                    const dur = calculateGlobalDurationMinutes(globalStartTime, globalStartAmPm, globalEndTime, globalEndAmPm);
                    if (dur <= 0) return null;
                    const h = Math.floor(dur / 60);
                    const m = dur % 60;
                    return (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-800 text-[11px] font-bold border border-emerald-200">
                        <Icon name="schedule" size={13} className="text-emerald-600" />
                        <span>Duration: {h > 0 ? `${h}h ` : ""}{m > 0 ? `${m}m` : (h === 0 ? "0m" : "")} ({dur} mins)</span>
                      </span>
                    );
                  })()}
                </div>
              </div>

              {/* Task Details / Description */}
              <div>
                <label className="block font-bold text-slate-700 uppercase tracking-wider mb-1.5 text-[11px]">
                  Description / Task Details <span className="text-rose-500">*</span>
                </label>
                <textarea
                  rows={2}
                  value={globalTaskDetails}
                  onChange={(e) => setGlobalTaskDetails(e.target.value)}
                  placeholder="e.g. Company All-Hands Meeting / Team Training / Office Session"
                  className="w-full p-3 bg-slate-50 border border-slate-200 rounded-lg text-xs font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-primary focus:bg-white resize-none"
                  required
                />
              </div>

              {/* Status & Attendance Present Notice */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 pt-1">
                <div>
                  <label className="block font-bold text-slate-700 uppercase tracking-wider mb-1.5 text-[11px]">
                    Entry Status
                  </label>
                  <select
                    value={globalStatus}
                    onChange={(e) => setGlobalStatus(e.target.value)}
                    className="w-full h-10 px-3 bg-slate-50 border border-slate-200 rounded-lg text-xs font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-primary cursor-pointer"
                  >
                    <option value="Completed">Completed (Calculates Worked Hours)</option>
                    <option value="Approved">Approved</option>
                    <option value="Pending">Pending</option>
                  </select>
                </div>

                <div className="flex flex-col justify-end">
                  <div className="flex items-center gap-2 p-2.5 bg-emerald-50/80 border border-emerald-200 rounded-lg">
                    <Icon name="verified_user" size={17} className="text-emerald-600 flex-shrink-0" />
                    <span className="text-[11px] font-bold text-emerald-900 leading-tight">
                      Present Only: Absent staff are excluded and will not have this timesheet stored.
                    </span>
                  </div>
                </div>
              </div>

              {/* Employee Scope Selector */}
              <div className="pt-2 border-t border-slate-100">
                <div className="flex items-center justify-between mb-2">
                  <span className="font-bold text-slate-700 uppercase tracking-wider text-[11px]">
                    Target Employees (Present Only)
                  </span>
                  {globalModalPresentEmployees.length > 0 && (
                    <div className="flex items-center gap-3">
                      <label className="inline-flex items-center gap-1.5 cursor-pointer">
                        <input
                          type="radio"
                          name="scope"
                          checked={globalTargetScope === "all"}
                          onChange={() => setGlobalTargetScope("all")}
                          className="text-primary focus:ring-primary cursor-pointer"
                        />
                        <span className="text-[11px] font-bold text-slate-700">
                          All Present Employees ({globalModalPresentEmployees.length})
                        </span>
                      </label>

                      <label className="inline-flex items-center gap-1.5 cursor-pointer">
                        <input
                          type="radio"
                          name="scope"
                          checked={globalTargetScope === "selected"}
                          onChange={() => setGlobalTargetScope("selected")}
                          className="text-primary focus:ring-primary cursor-pointer"
                        />
                        <span className="text-[11px] font-bold text-slate-700">Select Specific</span>
                      </label>
                    </div>
                  )}
                </div>

                {isLoadingModalEmps ? (
                  <div className="p-4 text-center text-slate-500 text-xs bg-slate-50 border border-slate-200 rounded-xl flex items-center justify-center gap-2">
                    <span className="w-4 h-4 border-2 border-primary border-t-transparent rounded-full animate-spin"></span>
                    <span>Checking attendance for {globalDate}...</span>
                  </div>
                ) : globalModalPresentEmployees.length === 0 ? (
                  <div className="p-3.5 bg-amber-50 border border-amber-200 rounded-xl flex items-start gap-2.5 text-amber-900 text-xs">
                    <Icon name="warning" size={18} className="text-amber-600 flex-shrink-0 mt-0.5" />
                    <div>
                      <p className="font-bold">No Present Employees Found on {globalDate}</p>
                      <p className="text-[11px] text-amber-700 mt-0.5">
                        Global timesheet is strictly applied only to Present employees. Absent employees are excluded and will not have this timesheet stored or shown.
                      </p>
                    </div>
                  </div>
                ) : globalTargetScope === "selected" ? (
                  <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 space-y-2 max-h-48 overflow-y-auto">
                    <div className="flex items-center justify-between pb-1.5 border-b border-slate-200 text-[10px] text-slate-500 font-semibold">
                      <span>{globalSelectedEmpIds.length} of {globalModalPresentEmployees.length} present staff selected</span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={handleSelectAllEmployees}
                          className="text-primary hover:underline font-bold cursor-pointer"
                        >
                          Select All
                        </button>
                        <span>•</span>
                        <button
                          type="button"
                          onClick={handleDeselectAllEmployees}
                          className="text-slate-500 hover:underline cursor-pointer"
                        >
                          Clear
                        </button>
                      </div>
                    </div>

                    <div className="space-y-1">
                      {globalModalPresentEmployees.map((emp) => {
                        const empId = emp.id || emp._id || emp.employeeId;
                        const isChecked = globalSelectedEmpIds.includes(empId);
                        return (
                          <label
                            key={empId}
                            className={`flex items-center justify-between p-2 rounded-lg border transition-colors cursor-pointer ${
                              isChecked
                                ? "bg-white border-primary/40 shadow-2xs"
                                : "bg-transparent border-transparent hover:bg-slate-100"
                            }`}
                          >
                            <div className="flex items-center gap-2">
                              <input
                                type="checkbox"
                                checked={isChecked}
                                onChange={() => handleToggleSelectEmployee(empId)}
                                className="rounded border-slate-300 text-primary focus:ring-primary w-4 h-4 cursor-pointer"
                              />
                              <span className="font-bold text-slate-800 text-xs">{emp.name}</span>
                              <span className="text-[10px] text-slate-400">({emp.position || "Staff"})</span>
                            </div>
                            <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                              Present
                            </span>
                          </label>
                        );
                      })}
                    </div>
                  </div>
                ) : null}
              </div>

              {/* Actions */}
              <div className="pt-4 border-t border-slate-100 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  disabled={isSubmittingGlobal}
                  onClick={() => setIsGlobalModalOpen(false)}
                  className="px-4 py-2 border border-slate-200 text-slate-600 hover:bg-slate-100 rounded-xl font-bold text-xs transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingGlobal || globalModalPresentEmployees.length === 0}
                  className="px-5 py-2 bg-primary hover:brightness-110 active:scale-95 text-white rounded-xl font-bold text-xs shadow-md shadow-primary/20 transition-all flex items-center gap-1.5 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <Icon name="check" size={16} />
                  <span>{isSubmittingGlobal ? "Applying..." : "Apply Global Timesheet"}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default AdminAttendance;
