import Icon from '../../../components/Icon';
import FrequentlyAccessedStar from '../../../components/FrequentlyAccessedStar';
import { TableLoader } from '../../../components/Loader';
import React, { useState, useEffect } from "react";
import FormattedDateInput from '../../../components/FormattedDateInput';
import { useToast } from "../../../context/ToastContext";
import { formatDisplayDate, formatDateOnly, formatTimeOnly } from "../../../utils/dateFormatter";
import { getEmployeeLeaveRequests, addLeaveRequest, updateEmployeeLeaveRequest } from "../../../api/leaveRequestService";
import { useSelector } from 'react-redux';
import useSubmitGuard from '../../../hooks/useSubmitGuard';

const REQUEST_TYPES = ["Leave", "Permission"];

const LeaveRequest = () => {
  const toast = useToast();
  const employee = useSelector((state) => state.auth.user);

  const getTodayStr = () => {
    const today = new Date();
    return `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
  };

  // Form state
  const [dateType, setDateType] = useState("single"); // 'single' | 'multiple'
  const [startDate, setStartDate] = useState(getTodayStr);
  const [endDate, setEndDate] = useState(getTodayStr);
  const [startTime, setStartTime] = useState("");
  const [endTime, setEndTime] = useState("");
  const [requestType, setRequestType] = useState("Leave");
  const [description, setDescription] = useState("");

  // Edit modal state
  const [editingRequest, setEditingRequest] = useState(null);
  const [editRequestType, setEditRequestType] = useState("Leave");
  const [editDateType, setEditDateType] = useState("single");
  const [editStartDate, setEditStartDate] = useState(getTodayStr);
  const [editEndDate, setEditEndDate] = useState(getTodayStr);
  const [editStartTime, setEditStartTime] = useState("");
  const [editEndTime, setEditEndTime] = useState("");
  const [editDescription, setEditDescription] = useState("");
  const [isUpdating, setIsUpdating] = useState(false);

  // Data state
  const [myRequests, setMyRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const { isSubmitting: submitting, guard } = useSubmitGuard();

  // Modal state
  const [viewingRequest, setViewingRequest] = useState(null);

  // Helper to calculate total calendar days between two dates
  const calculateTotalDays = (start, end, type) => {
    if (type === "single" || !end) return 1;
    const d1 = new Date(start);
    const d2 = new Date(end);
    if (isNaN(d1.getTime()) || isNaN(d2.getTime())) return 1;
    const diffTime = d2.getTime() - d1.getTime();
    const diffDays = Math.round(diffTime / (1000 * 60 * 60 * 24)) + 1;
    return diffDays > 0 ? diffDays : 1;
  };

  const parseToMinutes = (timeStr) => {
    if (!timeStr) return null;
    const clean = String(timeStr).trim().toUpperCase();
    const m12 = clean.match(/^(\d{1,2}):(\d{2})(?::\d{2})?\s*(AM|PM)$/);
    if (m12) {
      let h = parseInt(m12[1], 10);
      const m = parseInt(m12[2], 10);
      if (m12[3] === 'PM' && h < 12) h += 12;
      if (m12[3] === 'AM' && h === 12) h = 0;
      return h * 60 + m;
    }
    const m24 = clean.match(/^(\d{1,2}):(\d{2})$/);
    if (m24) {
      return parseInt(m24[1], 10) * 60 + parseInt(m24[2], 10);
    }
    return null;
  };

  // Helper to calculate duration between start and end time
  const calculateTimeDuration = (start, end) => {
    if (!start || !end) return "";
    const min1 = parseToMinutes(start);
    const min2 = parseToMinutes(end);
    if (min1 === null || min2 === null || min2 <= min1) return "";
    const diffMins = min2 - min1;
    const hours = Math.floor(diffMins / 60);
    const mins = diffMins % 60;
    if (hours > 0 && mins > 0) {
      return `${hours} hr${hours > 1 ? "s" : ""} ${mins} min${mins > 1 ? "s" : ""}`;
    } else if (hours > 0) {
      return `${hours} hr${hours > 1 ? "s" : ""}`;
    } else {
      return `${mins} min${mins > 1 ? "s" : ""}`;
    }
  };

  // Fetch this employee's requests on mount
  useEffect(() => {
    const fetchRequests = async () => {
      try {
        setLoading(true);
        const data = await getEmployeeLeaveRequests();
        setMyRequests(data.data || []);
      } catch (err) {
        console.error("Failed to fetch leave requests:", err);
        toast.error("Could not load your leave requests.");
      } finally {
        setLoading(false);
      }
    };

    fetchRequests();
  }, []);

  const toInputDate = (dateVal) => {
    if (!dateVal) return getTodayStr();
    if (typeof dateVal === 'string' && dateVal.includes('T')) {
      return dateVal.split('T')[0];
    }
    const d = new Date(dateVal);
    if (isNaN(d.getTime())) return getTodayStr();
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  };

  const toInputTime = (timeVal) => {
    if (!timeVal) return "";
    const str = String(timeVal).trim();
    const m24 = str.match(/^(\d{1,2}):(\d{2})/);
    if (m24) {
      const hh = m24[1].padStart(2, "0");
      const mm = m24[2];
      return `${hh}:${mm}`;
    }
    const m12 = str.match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i);
    if (m12) {
      let h = parseInt(m12[1], 10);
      const m = m12[2];
      const ampm = m12[3].toUpperCase();
      if (ampm === "PM" && h < 12) h += 12;
      if (ampm === "AM" && h === 12) h = 0;
      return `${String(h).padStart(2, "0")}:${m}`;
    }
    return "";
  };

  const handleOpenEditModal = (req) => {
    if (req.status !== "Pending") {
      toast.error(`Cannot edit request because it has already been ${req.status.toLowerCase()}.`);
      return;
    }
    const startD = toInputDate(req.startDate || req.date || req.requestedAt || req.createdAt);
    const endD = toInputDate(req.endDate || req.startDate || req.date || req.requestedAt || req.createdAt);

    setEditingRequest(req);
    setEditRequestType(req.requestType || "Leave");
    setEditDateType(req.dateType || (startD !== endD ? "multiple" : "single"));
    setEditStartDate(startD);
    setEditEndDate(endD);
    setEditStartTime(toInputTime(req.startTime));
    setEditEndTime(toInputTime(req.endTime));
    setEditDescription(req.description || "");
  };

  const handleCloseEditModal = () => {
    setEditingRequest(null);
    setIsUpdating(false);
  };

  const handleSaveEdit = async (e) => {
    if (e && e.preventDefault) e.preventDefault();
    if (!editingRequest) return;

    if (!editDescription.trim()) {
      toast.error("Please fill in the description.");
      return;
    }

    if (!editStartDate) {
      toast.error("Please select a date.");
      return;
    }

    if (editRequestType === "Leave" && editDateType === "multiple") {
      if (!editEndDate) {
        toast.error("Please select an end date.");
        return;
      }
      if (editEndDate < editStartDate) {
        toast.error("To Date cannot be earlier than From Date.");
        return;
      }
    }

    if (editRequestType === "Permission") {
      if (!editStartTime) {
        toast.error("Please select a start time.");
        return;
      }
      if (!editEndTime) {
        toast.error("Please select an end time.");
        return;
      }
      if (editStartTime >= editEndTime) {
        toast.error("End time must be later than start time.");
        return;
      }
    }

    const calculatedDays = editRequestType === "Leave" ? calculateTotalDays(editStartDate, editEndDate, editDateType) : 1;
    const effectiveEndDate = editRequestType === "Leave" && editDateType === "multiple" ? editEndDate : editStartDate;

    const payload = {
      requestType: editRequestType,
      description: editDescription.trim(),
      dateType: editRequestType === "Leave" ? editDateType : "single",
      startDate: editStartDate,
      endDate: effectiveEndDate,
      startTime: editRequestType === "Permission" ? editStartTime : null,
      endTime: editRequestType === "Permission" ? editEndTime : null,
      totalDays: calculatedDays,
      date: editStartDate,
    };

    try {
      setIsUpdating(true);
      const res = await updateEmployeeLeaveRequest(editingRequest._id || editingRequest.id, payload);
      if (res && res.data) {
        const updatedItem = res.data;
        setMyRequests((prev) =>
          prev.map((item) =>
            (item._id === updatedItem._id || item.id === updatedItem.id) ? updatedItem : item
          )
        );
        if (viewingRequest && (viewingRequest._id === editingRequest._id || viewingRequest.id === editingRequest.id)) {
          setViewingRequest(updatedItem);
        }
        toast.success("Leave request updated successfully!");
        handleCloseEditModal();
      } else {
        toast.error(res?.message || "Failed to update leave request.");
      }
    } catch (err) {
      console.error("Failed to update leave request:", err);
      const errMsg = err?.response?.data?.message || err?.message || "Failed to update request.";
      toast.error(errMsg);
    } finally {
      setIsUpdating(false);
    }
  };

  const handleSendRequest = guard(async (e) => {
    if (e && e.preventDefault) e.preventDefault();

    if (!description.trim()) {
      toast.error("Please fill in the description.");
      return;
    }

    if (!startDate) {
      toast.error("Please select a date.");
      return;
    }

    if (requestType === "Leave" && dateType === "multiple") {
      if (!endDate) {
        toast.error("Please select an end date.");
        return;
      }
      if (endDate < startDate) {
        toast.error("To Date cannot be earlier than From Date.");
        return;
      }
    }

    if (requestType === "Permission") {
      if (!startTime) {
        toast.error("Please select a start time.");
        return;
      }
      if (!endTime) {
        toast.error("Please select an end time.");
        return;
      }
      if (startTime >= endTime) {
        toast.error("End time must be later than start time.");
        return;
      }
    }

    const calculatedDays = requestType === "Leave" ? calculateTotalDays(startDate, endDate, dateType) : 1;
    const effectiveEndDate = requestType === "Leave" && dateType === "multiple" ? endDate : startDate;

    const payload = {
      employeeId: employee._id || employee.id,
      requestType,
      description: description.trim(),
      dateType: requestType === "Leave" ? dateType : "single",
      startDate,
      endDate: effectiveEndDate,
      startTime: requestType === "Permission" ? startTime : null,
      endTime: requestType === "Permission" ? endTime : null,
      totalDays: calculatedDays,
      date: startDate,
    };

    try {
      const created = await addLeaveRequest(payload);

      setMyRequests((prev) => [
        created.data,
        ...(Array.isArray(prev) ? prev : [])
      ]);
      toast.success(`${requestType} request submitted successfully!`);
      setDescription("");
      setRequestType("Leave");
      setDateType("single");
      setStartDate(getTodayStr());
      setEndDate(getTodayStr());
      setStartTime("");
      setEndTime("");
    } catch (err) {
      console.error("Failed to submit leave request:", err);
      toast.error("Failed to submit request. Please try again.");
    }
  });

  const getTypeBadgeClass = (type) =>
    type === "Permission"
      ? "bg-blue-50 text-blue-700 border-blue-200"
      : "bg-violet-50 text-violet-700 border-violet-200";

  return (
    <div className="space-y-6">
      {/* Page header */}
      <div>
        <div className="flex items-center gap-2">
          <h2 className="text-headline-lg font-headline-lg text-on-surface">Leave Application</h2>
          <FrequentlyAccessedStar
            name="Leave Request"
            path="/employees/leave"
            icon="event_busy"
            size={22}
          />
        </div>
        <p className="text-body-md text-on-surface-variant mt-1">
          Apply for leaves or permissions, specify date and details, and track your request status.
        </p>
      </div>

      {/* Leave Request Form Container */}
      <div className="bg-white rounded-xl border border-outline-variant/30 shadow-sm overflow-hidden">
        <div className="px-6 py-4 border-b border-outline-variant/20 bg-surface-container/10">
          <h2 className="text-title-lg font-bold text-on-surface">REQUEST FORM</h2>
        </div>

        <form onSubmit={handleSendRequest} className="p-6 space-y-5">
          {/* Request Type */}
          <div>
            <label className="block text-xs font-bold text-on-surface-variant uppercase tracking-wider mb-1.5">
              Request Type
            </label>
            <div className="flex items-center gap-3">
              {REQUEST_TYPES.map((type) => (
                <button
                  key={type}
                  type="button"
                  onClick={() => setRequestType(type)}
                  className={`px-5 h-11 rounded-lg border font-bold text-sm transition-all cursor-pointer inline-flex items-center justify-center gap-2.5 shrink-0 min-w-[130px] ${requestType === type
                    ? "bg-primary text-white border-primary shadow-sm"
                    : "bg-surface-container border-outline-variant/30 text-on-surface-variant hover:border-outline-variant"
                    }`}
                >
                  <Icon name={type === "Permission" ? "schedule" : "event_busy"} size={18} className="leading-none shrink-0" />
                  <span className="leading-none">{type}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Date Selection Section */}
          {requestType === "Leave" ? (
            <div className="space-y-4 p-5 rounded-xl bg-surface-container-lowest border border-outline-variant/20 shadow-xs">
              {/* Single / Multiple Toggle */}
              <div>
                <label className="block text-xs font-bold text-on-surface-variant uppercase tracking-wider mb-2">
                  Leave Duration Type
                </label>
                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      setDateType("single");
                      setEndDate(startDate);
                    }}
                    className={`px-4 h-10 rounded-lg border font-bold text-xs transition-all cursor-pointer inline-flex items-center justify-center gap-2 shrink-0 ${dateType === "single"
                      ? "bg-primary text-white border-primary shadow-sm"
                      : "bg-white border-outline-variant/30 text-on-surface-variant hover:border-outline-variant"
                      }`}
                  >
                    <Icon name="today" size={17} />
                    <span>Single Date</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setDateType("multiple");
                    }}
                    className={`px-4 h-10 rounded-lg border font-bold text-xs transition-all cursor-pointer inline-flex items-center justify-center gap-2 shrink-0 ${dateType === "multiple"
                      ? "bg-primary text-white border-primary shadow-sm"
                      : "bg-white border-outline-variant/30 text-on-surface-variant hover:border-outline-variant"
                      }`}
                  >
                    <Icon name="date_range" size={17} />
                    <span>Multiple Dates</span>
                  </button>
                </div>
              </div>

              {/* Date Input Pickers */}
              <div>
                <label className="block text-xs font-bold text-on-surface-variant uppercase tracking-wider mb-2">
                  {dateType === "single" ? "Choose Leave Date" : "Choose Date Range"}
                </label>

                {dateType === "single" ? (
                  <div className="w-40">
                    <FormattedDateInput
                      value={startDate}
                      onChange={(val) => {
                        setStartDate(val);
                        setEndDate(val);
                      }}
                      className="h-11 w-full"
                      placeholder="DD/MM/YYYY"
                    />
                  </div>
                ) : (
                  <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4">
                    <div className="w-40">
                      <span className="block text-xs font-bold text-on-surface-variant uppercase tracking-wider mb-1.5">
                        From Date
                      </span>
                      <FormattedDateInput
                        value={startDate}
                        onChange={(val) => {
                          setStartDate(val);
                          if (endDate && val && endDate < val) {
                            setEndDate(val);
                          }
                        }}
                        className="h-11 w-full"
                        placeholder="DD/MM/YYYY"
                      />
                    </div>
                    <div className="w-40">
                      <span className="block text-xs font-bold text-on-surface-variant uppercase tracking-wider mb-1.5">
                        To Date
                      </span>
                      <FormattedDateInput
                        value={endDate}
                        onChange={(val) => {
                          if (val && startDate && val < startDate) {
                            toast.error("To Date cannot be earlier than From Date");
                            return;
                          }
                          setEndDate(val);
                        }}
                        min={startDate}
                        className="h-11 w-full"
                        placeholder="DD/MM/YYYY"
                      />
                    </div>
                  </div>
                )}

                {/* Duration indicator pill */}
                <div className="mt-3">
                  <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-primary/10 text-primary border border-primary/20 shadow-xs">
                    <Icon name="calendar_month" size={15} />
                    {dateType === "single" ? (
                      <span>1 Day Leave ({formatDateOnly(startDate)})</span>
                    ) : (
                      <span>
                        <strong>{calculateTotalDays(startDate, endDate, "multiple")} Day(s)</strong>: {formatDateOnly(startDate)} to {formatDateOnly(endDate)}
                      </span>
                    )}
                  </span>
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-4 p-5 rounded-xl bg-surface-container-lowest border border-outline-variant/20 shadow-xs">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-bold text-on-surface-variant uppercase tracking-wider mb-2">
                    Permission Date <span className="text-rose-500">*</span>
                  </label>
                  <FormattedDateInput
                    value={startDate}
                    onChange={(val) => {
                      setStartDate(val);
                      setEndDate(val);
                    }}
                    className="h-11 w-full"
                    placeholder="DD/MM/YYYY"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-on-surface-variant uppercase tracking-wider mb-2">
                    Start Time <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="time"
                    value={startTime}
                    onChange={(e) => setStartTime(e.target.value)}
                    className="w-full h-11 px-3 text-xs bg-surface-container-low border border-outline-variant/30 rounded-lg text-on-surface focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent font-medium"
                    required
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-on-surface-variant uppercase tracking-wider mb-2">
                    End Time <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="time"
                    value={endTime}
                    onChange={(e) => setEndTime(e.target.value)}
                    className="w-full h-11 px-3 text-xs bg-surface-container-low border border-outline-variant/30 rounded-lg text-on-surface focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent font-medium"
                    required
                  />
                </div>
              </div>

              {/* Time duration indicator pill */}
              {startTime && endTime && (
                <div className="mt-2">
                  {startTime < endTime ? (
                    <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-blue-50 text-blue-700 border border-blue-200 shadow-xs">
                      <Icon name="schedule" size={15} />
                      <span>
                        Permission Time: <strong>{formatTimeOnly(startTime)}</strong> to <strong>{formatTimeOnly(endTime)}</strong>
                        {calculateTimeDuration(startTime, endTime) && (
                          <span className="ml-1 font-bold">({calculateTimeDuration(startTime, endTime)})</span>
                        )}
                      </span>
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-rose-50 text-rose-700 border border-rose-200">
                      <Icon name="error" size={15} />
                      <span>End time must be later than start time.</span>
                    </span>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Description */}
          <div>
            <label className="block text-xs font-bold text-on-surface-variant uppercase tracking-wider mb-1.5">
              Description
            </label>
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows="4"
              className="w-full p-3 bg-surface-container-low border border-outline-variant/30 rounded-lg text-on-surface font-medium focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent transition-all text-sm min-h-[110px]"
              placeholder={
                requestType === "Permission"
                  ? "Enter details of your permission request here..."
                  : "Enter details of your leave request here..."
              }
            />
          </div>

          {/* Send Button at bottom */}
          <div className="flex justify-end pt-2">
            <button
              disabled={submitting}
              type="submit"
              className="px-6 py-2.5 bg-emerald-800 text-white rounded-lg hover:brightness-110 active:scale-[0.98] transition-all cursor-pointer font-bold text-sm disabled:opacity-60 disabled:cursor-not-allowed shadow-sm inline-flex items-center gap-2"
            >
              {submitting ? (
                <>
                  <Icon name="sync" size={16} className="animate-spin" />
                  <span>Sending...</span>
                </>
              ) : (
                "Send"
              )}
            </button>
          </div>
        </form>
      </div>

      {/* My Applications Table */}
      <div className="bg-white rounded-xl border border-outline-variant/30 shadow-sm overflow-hidden">
        <div className="p-4 border-b border-outline-variant/20 bg-surface-container/10">
          <h3 className="text-title-md font-bold text-on-surface">My Applications</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[840px]">
            <thead>
              <tr className="bg-surface-container/30 border-b border-outline-variant/20">
                <th className="py-3 px-4 text-xs font-bold text-on-surface-variant uppercase tracking-wider w-[150px]">
                  Requested At
                </th>
                <th className="py-3 px-4 text-xs font-bold text-on-surface-variant uppercase tracking-wider w-[220px]">
                  Leave Date(s) & Duration
                </th>
                <th className="py-3 px-4 text-xs font-bold text-on-surface-variant uppercase tracking-wider w-[110px] text-center">
                  Status
                </th>
                <th className="py-3 px-4 text-xs font-bold text-on-surface-variant uppercase tracking-wider w-[190px] text-center">
                  Action
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-outline-variant/20">
              {loading ? (
                <TableLoader
                  colSpan={4}
                  message="Loading your leave requests..."
                  subMessage="Retrieving application history and approval statuses."
                  icon="event_note"
                />
              ) : myRequests.length > 0 ? (
                myRequests.map((req) => (
                  <tr key={req._id || req.id} className="hover:bg-surface-container-lowest/50 transition-colors">
                    <td className="py-3 px-4 text-xs font-medium text-on-surface-variant/80">
                      {formatDisplayDate(req.requestedAt || req.createdAt)}
                    </td>
                    <td className="py-3 px-4 text-xs text-on-surface">
                      {req.requestType === "Permission" ? (
                        <div>
                          <div className="font-semibold text-on-surface">
                            {formatDateOnly(req.startDate || req.date || req.requestedAt || req.createdAt)}
                          </div>
                          {req.startTime && req.endTime ? (
                            <div>
                              <div className="text-[11px] text-blue-700 font-semibold mt-0.5 flex items-center gap-1">
                                <Icon name="schedule" size={13} className="shrink-0" />
                                <span>{formatTimeOnly(req.startTime)} - {formatTimeOnly(req.endTime)}</span>
                                {calculateTimeDuration(req.startTime, req.endTime) && (
                                   <span className="text-[10px] text-on-surface-variant/70 font-normal">
                                    ({calculateTimeDuration(req.startTime, req.endTime)})
                                  </span>
                                )}
                              </div>
                              {req.originalStartTime && req.originalStartTime !== req.startTime && (
                                <div className="text-[10px] text-amber-700 font-medium">
                                  Original Permission Start Time: {formatTimeOnly(req.originalStartTime)}
                                </div>
                              )}
                              {req.originalEndTime && req.originalEndTime !== req.endTime && (
                                <div className="text-[10px] text-amber-700 font-medium">
                                  Original Permission End Time: {formatTimeOnly(req.originalEndTime)}
                                </div>
                              )}
                            </div>
                          ) : (
                            <div className="text-[11px] text-on-surface-variant font-medium mt-0.5">
                              Permission
                            </div>
                          )}
                        </div>
                      ) : req.dateType === "multiple" && req.startDate && req.endDate && req.startDate !== req.endDate ? (
                        <div>
                          <div className="font-semibold text-on-surface">
                            {formatDateOnly(req.startDate)} <span className="text-on-surface-variant font-normal">to</span> {formatDateOnly(req.endDate)}
                          </div>
                          <div className="text-[11px] text-primary font-bold mt-0.5">
                            {req.totalDays || calculateTotalDays(req.startDate, req.endDate, "multiple")} Day(s)
                          </div>
                        </div>
                      ) : (
                        <div>
                          <div className="font-semibold text-on-surface">
                            {formatDateOnly(req.startDate || req.date || req.requestedAt || req.createdAt)}
                          </div>
                          <div className="text-[11px] text-on-surface-variant font-medium mt-0.5">
                            1 Day
                          </div>
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-4 text-center">
                      <span
                        className={`inline-block px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${req.status === "Pending"
                          ? "bg-amber-50 text-amber-800 border-amber-200"
                          : req.status === "Approved"
                            ? "bg-green-50 text-green-800 border-green-200"
                            : "bg-red-50 text-red-800 border-red-200"
                          }`}
                      >
                        {req.status}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-center">
                      <div className="flex items-center justify-center gap-2">
                        <button
                          onClick={() => setViewingRequest(req)}
                          className="px-2.5 py-1.5 rounded-lg font-bold text-xs bg-primary/10 text-primary border border-primary/20 hover:bg-primary hover:text-white transition-all cursor-pointer inline-flex items-center gap-1.5"
                          title="View Details"
                        >
                          <Icon name="visibility" size={15} />
                          <span>View</span>
                        </button>
                        {req.status === "Pending" && (
                          <button
                            onClick={() => handleOpenEditModal(req)}
                            className="px-2.5 py-1.5 rounded-lg font-bold text-xs bg-amber-50 text-amber-800 border border-amber-300 hover:bg-amber-500 hover:text-white transition-all cursor-pointer inline-flex items-center gap-1.5 shadow-xs"
                            title="Edit Leave Request"
                          >
                            <Icon name="edit" size={15} />
                            <span>Edit</span>
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan="4" className="py-12 text-center text-sm text-on-surface-variant font-medium">
                    No requests found.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Details Modal */}
      {viewingRequest && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
          <div
            className="absolute inset-0 bg-black/50 backdrop-blur-sm"
            onClick={() => setViewingRequest(null)}
          />
          <div className="bg-white rounded-xl shadow-xl w-full max-w-[480px] overflow-hidden relative z-10 animate-toast-in border border-outline-variant/30 flex flex-col">
            <div className="px-6 py-4 border-b border-outline-variant/20 flex justify-between items-center bg-surface-container/10">
              <h3 className="text-title-md font-bold text-on-surface flex items-center gap-2">
                <Icon name="info" size={22} className="text-primary" />
                Request Details
              </h3>
              <button
                onClick={() => setViewingRequest(null)}
                className="text-on-surface-variant hover:text-on-surface p-1 rounded-lg hover:bg-surface-container transition-colors cursor-pointer flex items-center justify-center"
              >
                <Icon name="close" size={20} />
              </button>
            </div>

            <div className="p-6 space-y-4">
              <div className="bg-surface-container-lowest p-3.5 rounded-lg border border-outline-variant/20 space-y-2 text-xs text-on-surface-variant">
                <div className="flex justify-between items-center">
                  <span className="font-bold">Request Type:</span>
                  <span className={`font-semibold px-2 py-0.5 rounded text-[10px] ${getTypeBadgeClass(viewingRequest.requestType || "Leave")}`}>
                    {viewingRequest.requestType || "Leave"}
                  </span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="font-bold">
                    {viewingRequest.requestType === "Permission" ? "Permission Date:" : "Leave Duration:"}
                  </span>
                  <span className="font-semibold text-on-surface">
                    {viewingRequest.requestType === "Permission" ? (
                      formatDateOnly(viewingRequest.startDate || viewingRequest.date || viewingRequest.requestedAt || viewingRequest.createdAt)
                    ) : viewingRequest.dateType === "multiple" && viewingRequest.startDate && viewingRequest.endDate && viewingRequest.startDate !== viewingRequest.endDate ? (
                      `${formatDateOnly(viewingRequest.startDate)} to ${formatDateOnly(viewingRequest.endDate)} (${viewingRequest.totalDays || calculateTotalDays(viewingRequest.startDate, viewingRequest.endDate, "multiple")} Days)`
                    ) : (
                      `${formatDateOnly(viewingRequest.startDate || viewingRequest.date || viewingRequest.requestedAt || viewingRequest.createdAt)} (1 Day)`
                    )}
                  </span>
                </div>
                {viewingRequest.requestType === "Permission" && viewingRequest.startTime && viewingRequest.endTime && (
                  <div>
                    <div className="flex justify-between items-center">
                      <span className="font-bold">Permission Time:</span>
                      <span className="font-semibold text-primary">
                        {formatTimeOnly(viewingRequest.startTime)} - {formatTimeOnly(viewingRequest.endTime)}
                        {calculateTimeDuration(viewingRequest.startTime, viewingRequest.endTime) && (
                          <span className="text-on-surface-variant font-normal ml-1">
                            ({calculateTimeDuration(viewingRequest.startTime, viewingRequest.endTime)})
                          </span>
                        )}
                      </span>
                    </div>
                    {viewingRequest.originalStartTime && viewingRequest.originalStartTime !== viewingRequest.startTime && (
                      <div className="flex justify-between items-center text-[11px] text-amber-700 mt-1">
                        <span className="font-medium">Original Permission Start Time:</span>
                        <span>{formatTimeOnly(viewingRequest.originalStartTime)}</span>
                      </div>
                    )}
                    {viewingRequest.originalEndTime && viewingRequest.originalEndTime !== viewingRequest.endTime && (
                      <div className="flex justify-between items-center text-[11px] text-amber-700 mt-1">
                        <span className="font-medium">Original Permission End Time:</span>
                        <span>{formatTimeOnly(viewingRequest.originalEndTime)}</span>
                      </div>
                    )}
                  </div>
                )}
                <div className="flex justify-between">
                  <span className="font-bold">Requested At:</span>
                  <span className="font-semibold text-on-surface">
                    {formatDisplayDate(viewingRequest.requestedAt || viewingRequest.createdAt)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="font-bold">Status:</span>
                  <span
                    className={`font-semibold px-2 py-0.5 rounded text-[10px] ${viewingRequest.status === "Pending"
                      ? "bg-amber-50 text-amber-800"
                      : viewingRequest.status === "Approved"
                        ? "bg-green-50 text-green-800"
                        : "bg-red-50 text-red-800"
                      }`}
                  >
                    {viewingRequest.status}
                  </span>
                </div>
                <div className="pt-2 border-t border-outline-variant/10">
                  <p className="font-bold mb-1">Description:</p>
                  <p className="italic bg-surface-container-low p-2 rounded text-on-surface whitespace-pre-wrap leading-relaxed">
                    "{viewingRequest.description}"
                  </p>
                </div>
              </div>

              {viewingRequest.status !== "Pending" && (
                <div className="space-y-1">
                  <span className="font-bold text-sm text-on-surface block flex items-center gap-1.5">
                    <Icon name="done_all" size={18} className="text-primary" />
                    Manager Remarks:
                  </span>
                  <p
                    className={`p-3.5 rounded-lg text-on-surface text-sm border whitespace-pre-wrap leading-relaxed font-medium ${viewingRequest.status === "Approved"
                      ? "bg-green-50/50 border-green-200/50 text-green-800"
                      : "bg-red-50/50 border-red-200/50 text-red-800"
                      }`}
                  >
                    {viewingRequest.replyMsg || "No remarks provided."}
                  </p>
                </div>
              )}
            </div>

            <div className="px-6 py-4 border-t border-outline-variant/20 flex justify-end gap-2.5 bg-surface-container-low/40">
              {viewingRequest.status === "Pending" && (
                <button
                  type="button"
                  onClick={() => {
                    const target = viewingRequest;
                    setViewingRequest(null);
                    handleOpenEditModal(target);
                  }}
                  className="px-4 py-2 bg-amber-50 text-amber-800 border border-amber-300 hover:bg-amber-500 hover:text-white rounded-lg font-bold text-label-md transition-all cursor-pointer inline-flex items-center gap-1.5 shadow-xs"
                >
                  <Icon name="edit" size={16} />
                  <span>Edit Request</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setViewingRequest(null)}
                className="px-5 py-2 bg-primary text-white rounded-lg font-bold text-label-md hover:brightness-110 active:scale-[0.98] transition-all cursor-pointer shadow-md shadow-primary/10"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Edit Leave Request Modal */}
      {editingRequest && (
        <div className="fixed inset-0 z-[110] flex items-center justify-center p-4">
          <div
            className="absolute inset-0 bg-black/50 backdrop-blur-sm"
            onClick={handleCloseEditModal}
          />
          <div className="bg-white rounded-xl shadow-xl w-full max-w-[540px] max-h-[90vh] overflow-y-auto relative z-10 animate-toast-in border border-outline-variant/30 flex flex-col">
            <div className="px-6 py-4 border-b border-outline-variant/20 flex justify-between items-center bg-surface-container/10 sticky top-0 bg-white z-10">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-lg bg-amber-50 text-amber-700 flex items-center justify-center border border-amber-200">
                  <Icon name="edit_note" size={22} />
                </div>
                <div>
                  <h3 className="text-title-md font-bold text-on-surface leading-tight">
                    Edit Leave Application
                  </h3>
                  <div className="flex items-center gap-1.5 mt-0.5">
                    <span className="inline-block w-2 h-2 rounded-full bg-amber-500"></span>
                    <span className="text-[11px] text-amber-700 font-bold">Pending Review</span>
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={handleCloseEditModal}
                className="text-on-surface-variant hover:text-on-surface p-1 rounded-lg hover:bg-surface-container transition-colors cursor-pointer flex items-center justify-center"
              >
                <Icon name="close" size={20} />
              </button>
            </div>

            <form onSubmit={handleSaveEdit} className="p-6 space-y-5">
              {/* Notice note */}
              <div className="p-3 bg-amber-50/70 border border-amber-200/80 rounded-lg text-xs text-amber-800 flex items-start gap-2">
                <Icon name="info" size={17} className="shrink-0 mt-0.5 text-amber-600" />
                <span>
                  You can update your leave details while it is pending approval. Once processed by management, modifications will be locked.
                </span>
              </div>

              {/* Request Type */}
              <div>
                <label className="block text-xs font-bold text-on-surface-variant uppercase tracking-wider mb-1.5">
                  Request Type
                </label>
                <div className="flex items-center gap-3">
                  {REQUEST_TYPES.map((type) => (
                    <button
                      key={type}
                      type="button"
                      onClick={() => setEditRequestType(type)}
                      className={`px-5 h-10 rounded-lg border font-bold text-xs transition-all cursor-pointer inline-flex items-center justify-center gap-2 shrink-0 min-w-[120px] ${
                        editRequestType === type
                          ? "bg-primary text-white border-primary shadow-sm"
                          : "bg-surface-container border-outline-variant/30 text-on-surface-variant hover:border-outline-variant"
                      }`}
                    >
                      <Icon name={type === "Permission" ? "schedule" : "event_busy"} size={16} />
                      <span>{type}</span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Date Selection Section */}
              {editRequestType === "Leave" ? (
                <div className="space-y-4 p-4 rounded-xl bg-surface-container-lowest border border-outline-variant/20 shadow-xs">
                  {/* Single / Multiple Toggle */}
                  <div>
                    <label className="block text-xs font-bold text-on-surface-variant uppercase tracking-wider mb-2">
                      Leave Duration Type
                    </label>
                    <div className="flex items-center gap-2.5">
                      <button
                        type="button"
                        onClick={() => {
                          setEditDateType("single");
                          setEditEndDate(editStartDate);
                        }}
                        className={`px-4 h-9 rounded-lg border font-bold text-xs transition-all cursor-pointer inline-flex items-center justify-center gap-2 shrink-0 ${
                          editDateType === "single"
                            ? "bg-primary text-white border-primary shadow-sm"
                            : "bg-white border-outline-variant/30 text-on-surface-variant hover:border-outline-variant"
                        }`}
                      >
                        <Icon name="today" size={16} />
                        <span>Single Date</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setEditDateType("multiple");
                        }}
                        className={`px-4 h-9 rounded-lg border font-bold text-xs transition-all cursor-pointer inline-flex items-center justify-center gap-2 shrink-0 ${
                          editDateType === "multiple"
                            ? "bg-primary text-white border-primary shadow-sm"
                            : "bg-white border-outline-variant/30 text-on-surface-variant hover:border-outline-variant"
                        }`}
                      >
                        <Icon name="date_range" size={16} />
                        <span>Multiple Dates</span>
                      </button>
                    </div>
                  </div>

                  {/* Date Input Pickers */}
                  <div>
                    <label className="block text-xs font-bold text-on-surface-variant uppercase tracking-wider mb-2">
                      {editDateType === "single" ? "Choose Leave Date" : "Choose Date Range"}
                    </label>

                    {editDateType === "single" ? (
                      <div className="w-44">
                        <FormattedDateInput
                          value={editStartDate}
                          onChange={(val) => {
                            setEditStartDate(val);
                            setEditEndDate(val);
                          }}
                          className="h-10 w-full"
                          placeholder="DD/MM/YYYY"
                        />
                      </div>
                    ) : (
                      <div className="flex flex-col sm:flex-row items-start sm:items-center gap-3">
                        <div className="w-44">
                          <span className="block text-xs font-bold text-on-surface-variant uppercase tracking-wider mb-1">
                            From Date
                          </span>
                          <FormattedDateInput
                            value={editStartDate}
                            onChange={(val) => {
                              setEditStartDate(val);
                              if (editEndDate && val && editEndDate < val) {
                                setEditEndDate(val);
                              }
                            }}
                            className="h-10 w-full"
                            placeholder="DD/MM/YYYY"
                          />
                        </div>
                        <div className="w-44">
                          <span className="block text-xs font-bold text-on-surface-variant uppercase tracking-wider mb-1">
                            To Date
                          </span>
                          <FormattedDateInput
                            value={editEndDate}
                            onChange={(val) => {
                              if (val && editStartDate && val < editStartDate) {
                                toast.error("To Date cannot be earlier than From Date");
                                return;
                              }
                              setEditEndDate(val);
                            }}
                            min={editStartDate}
                            className="h-10 w-full"
                            placeholder="DD/MM/YYYY"
                          />
                        </div>
                      </div>
                    )}

                    {/* Duration indicator pill */}
                    <div className="mt-3">
                      <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-primary/10 text-primary border border-primary/20 shadow-xs">
                        <Icon name="calendar_month" size={15} />
                        {editDateType === "single" ? (
                          <span>1 Day Leave ({formatDateOnly(editStartDate)})</span>
                        ) : (
                          <span>
                            <strong>{calculateTotalDays(editStartDate, editEndDate, "multiple")} Day(s)</strong>: {formatDateOnly(editStartDate)} to {formatDateOnly(editEndDate)}
                          </span>
                        )}
                      </span>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="space-y-4 p-4 rounded-xl bg-surface-container-lowest border border-outline-variant/20 shadow-xs">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-xs font-bold text-on-surface-variant uppercase tracking-wider mb-1.5">
                        Permission Date <span className="text-rose-500">*</span>
                      </label>
                      <FormattedDateInput
                        value={editStartDate}
                        onChange={(val) => {
                          setEditStartDate(val);
                          setEditEndDate(val);
                        }}
                        className="h-10 w-full"
                        placeholder="DD/MM/YYYY"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-on-surface-variant uppercase tracking-wider mb-1.5">
                        Start Time <span className="text-rose-500">*</span>
                      </label>
                      <input
                        type="time"
                        value={editStartTime}
                        onChange={(e) => setEditStartTime(e.target.value)}
                        className="w-full h-10 px-3 text-xs bg-surface-container-low border border-outline-variant/30 rounded-lg text-on-surface focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent font-medium"
                        required
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-on-surface-variant uppercase tracking-wider mb-1.5">
                        End Time <span className="text-rose-500">*</span>
                      </label>
                      <input
                        type="time"
                        value={editEndTime}
                        onChange={(e) => setEditEndTime(e.target.value)}
                        className="w-full h-10 px-3 text-xs bg-surface-container-low border border-outline-variant/30 rounded-lg text-on-surface focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent font-medium"
                        required
                      />
                    </div>
                  </div>

                  {/* Time duration indicator pill */}
                  {editStartTime && editEndTime && (
                    <div className="mt-1">
                      {editStartTime < editEndTime ? (
                        <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-blue-50 text-blue-700 border border-blue-200 shadow-xs">
                          <Icon name="schedule" size={15} />
                          <span>
                            Permission Time: <strong>{formatTimeOnly(editStartTime)}</strong> to <strong>{formatTimeOnly(editEndTime)}</strong>
                            {calculateTimeDuration(editStartTime, editEndTime) && (
                              <span className="ml-1 font-bold">({calculateTimeDuration(editStartTime, editEndTime)})</span>
                            )}
                          </span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-rose-50 text-rose-700 border border-rose-200">
                          <Icon name="error" size={15} />
                          <span>End time must be later than start time.</span>
                        </span>
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* Description */}
              <div>
                <label className="block text-xs font-bold text-on-surface-variant uppercase tracking-wider mb-1.5">
                  Description <span className="text-rose-500">*</span>
                </label>
                <textarea
                  value={editDescription}
                  onChange={(e) => setEditDescription(e.target.value)}
                  rows="3"
                  className="w-full p-3 bg-surface-container-low border border-outline-variant/30 rounded-lg text-on-surface font-medium focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent transition-all text-sm min-h-[95px]"
                  placeholder="Enter reason or details..."
                  required
                />
              </div>

              {/* Modal Actions */}
              <div className="pt-3 flex justify-end gap-3 border-t border-outline-variant/20">
                <button
                  type="button"
                  onClick={handleCloseEditModal}
                  disabled={isUpdating}
                  className="px-5 py-2 border border-outline-variant/30 rounded-lg font-bold text-label-md hover:bg-surface-container-low transition-colors cursor-pointer disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isUpdating}
                  className="px-6 py-2 bg-primary text-white rounded-lg font-bold text-label-md hover:brightness-110 active:scale-[0.98] transition-all cursor-pointer shadow-md shadow-primary/10 flex items-center gap-1.5 disabled:opacity-60 disabled:cursor-not-allowed"
                >
                  {isUpdating ? (
                    <>
                      <Icon name="sync" size={16} className="animate-spin" />
                      <span>Saving...</span>
                    </>
                  ) : (
                    <>
                      <Icon name="save" size={16} />
                      <span>Save Changes</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default LeaveRequest;