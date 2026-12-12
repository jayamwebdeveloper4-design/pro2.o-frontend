import api from "./api";

/**
 * Fetch Today's Attendance overview and filtered employee list
 * @param {Object|string} params - { date, search, status, role } or date string
 */
export const getTodayAttendance = async (params = {}) => {
  try {
    const query = new URLSearchParams();
    if (typeof params === "string") {
      if (params) query.append("date", params);
    } else if (params && typeof params === "object") {
      if (params.date) query.append("date", params.date);
      if (params.search) query.append("search", params.search);
      if (params.status && params.status !== "all") query.append("status", params.status);
      if (params.role && params.role !== "all") query.append("role", params.role);
      if (params.employeeStatus && params.employeeStatus !== "all") query.append("employeeStatus", params.employeeStatus);
    }
    const queryString = query.toString();
    const url = queryString ? `/attendance/today?${queryString}` : "/attendance/today";
    const response = await api.get(url);
    return response.data;
  } catch (error) {
    console.error("getTodayAttendance API error:", error);
    throw error;
  }
};

/**
 * Fetch Monthly Attendance summary and filtered employee list
 * @param {Object|number} params - { month, year, search, role, employeeStatus } or month number
 * @param {number} [legacyYear] - Year number if using legacy (month, year) signature
 */
export const getMonthlyAttendance = async (params = {}, legacyYear) => {
  try {
    const query = new URLSearchParams();
    if (typeof params === "number" || typeof params === "string") {
      if (params) query.append("month", params);
      if (legacyYear) query.append("year", legacyYear);
    } else if (params && typeof params === "object") {
      if (params.month) query.append("month", params.month);
      if (params.year) query.append("year", params.year);
      if (params.search) query.append("search", params.search);
      if (params.role && params.role !== "all") query.append("role", params.role);
      if (params.employeeStatus && params.employeeStatus !== "all") query.append("employeeStatus", params.employeeStatus);
    }
    const queryString = query.toString();
    const url = queryString ? `/attendance/monthly?${queryString}` : "/attendance/monthly";
    const response = await api.get(url);
    return response.data;
  } catch (error) {
    console.error("getMonthlyAttendance API error:", error);
    throw error;
  }
};

/**
 * Fetch Logged-in Employee's Attendance for a given month/year
 * @param {Object} params - { month, year, employeeId }
 */
export const getMyAttendance = async (params = {}) => {
  try {
    const query = new URLSearchParams();
    if (params.month) query.append("month", params.month);
    if (params.year) query.append("year", params.year);
    if (params.employeeId) query.append("employeeId", params.employeeId);
    const queryString = query.toString();
    const url = queryString ? `/attendance/my?${queryString}` : "/attendance/my";
    const response = await api.get(url);
    return response.data;
  } catch (error) {
    console.error("getMyAttendance API error:", error);
    throw error;
  }
};

/**
 * Apply Global TimeSheet across all active employees under project 'Others'
 * @param {Object} data - { date, startTime, endTime, taskDetails, customProjectName, status, targetEmployeeIds, markAttendancePresent }
 */
export const applyGlobalTimeSheet = async (data = {}) => {
  try {
    const response = await api.post("/attendance/global-timesheet", data);
    return response.data;
  } catch (error) {
    console.error("applyGlobalTimeSheet API error:", error);
    throw error;
  }
};


