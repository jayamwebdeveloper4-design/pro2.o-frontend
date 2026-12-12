import Icon from '../../../../components/Icon';
import { TableLoader } from '../../../../components/Loader';
import React, { useState, useEffect } from 'react';

import { useParams, useNavigate } from 'react-router-dom';
import { useSelector } from 'react-redux';

import { useToast } from '../../../../context/ToastContext';

import { formatDisplayDate, formatDateOnly, formatTimeOnly } from '../../../../utils/dateFormatter';

import { getEmployeeById } from '../../../../api/employeeService';

import { updateLeaveRequest } from '../../../../api/leaveRequestService';
import useSubmitGuard from '../../../../hooks/useSubmitGuard';
import { AdminNoticeReviewModal, NoticePeriodBanner } from '../../../../components/Notice';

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


const backendBase = (import.meta.env.VITE_IMAGE_URL).replace('/projectManagement/api', '');

const getFileURL = (pathStr) => {
  if (!pathStr) return '';
  if (pathStr.startsWith('http://') || pathStr.startsWith('https://')) return pathStr;
  return `${backendBase}${pathStr}`;
};

const calculateExperience = (joinDateStr) => {
  if (!joinDateStr) return '0 days';
  const join = new Date(joinDateStr);
  const today = new Date();
  if (isNaN(join.getTime())) return '0 days';

  let years = today.getFullYear() - join.getFullYear();
  let months = today.getMonth() - join.getMonth();
  let days = today.getDate() - join.getDate();

  if (days < 0) {
    months -= 1;
    const prevMonthEnd = new Date(today.getFullYear(), today.getMonth(), 0);
    days += prevMonthEnd.getDate();
  }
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

function Leave() {
  const { employeeId } = useParams();
  const navigate = useNavigate();
  const toast = useToast();

  const user = useSelector((state) => state.auth.user);
  const isAdmin = user?.role === 'admin';
  const canEditLeave = isAdmin || !!user?.permissions?.leaveRequests?.edit || !!user?.permissions?.leaveRequest?.edit || (user?.permissions?.leaveRequests === undefined && !!user?.permissions?.employees?.edit);

  const [emp, setEmp] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [requests, setRequests] = useState([]);
  const [statusFilter, setStatusFilter] = useState('All');
  const [searchTerm, setSearchTerm] = useState('');

  // Decision modal state
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [selectedRequest, setSelectedRequest] = useState(null);
  const [decisionStatus, setDecisionStatus] = useState('Approved');
  const [replyText, setReplyText] = useState('');
  const { isSubmitting, guard } = useSubmitGuard();

  // Notice Review Modal state
  const [isNoticeModalOpen, setIsNoticeModalOpen] = useState(false);
  const [selectedNoticeReq, setSelectedNoticeReq] = useState(null);

  const fetchEmployeeData = async () => {
    try {
      setIsLoading(true);
      const empRes = await getEmployeeById(employeeId);
      if (empRes.success && empRes.employee) {
        setEmp(empRes.employee);
        const lReqs = (empRes.employee.leaveRequests || []).map(r => ({ ...r, isNotice: false }));
        const nReqs = (empRes.employee.noticeRequests || []).map(nr => ({
          id: nr._id || nr.id,
          _id: nr._id || nr.id,
          requestedAt: nr.createdAt || nr.requestedAt,
          startDate: nr.noticeStartDate || nr.startDate,
          endDate: nr.calculatedEndDate || nr.noticeEndDate,
          requestType: 'Notice Period (2 Months)',
          description: nr.reason,
          status: nr.status,
          replyMsg: nr.rejectionReason,
          isNotice: true,
          rawNotice: nr,
        }));
        setRequests([...nReqs, ...lReqs]);
      } else {
        setNotFound(true);
      }
    } catch (err) {
      console.error("fetchEmployeeData error:", err);
      setNotFound(true);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchEmployeeData();
  }, [employeeId]);

  const handleOpenDecisionModal = (req) => {
    if (req.isNotice) {
      setSelectedNoticeReq(req.rawNotice || req);
      setIsNoticeModalOpen(true);
      return;
    }
    setSelectedRequest(req);
    setDecisionStatus(req.status === 'Pending' ? 'Approved' : req.status);
    setReplyText(req.replyMsg || '');
    setIsModalOpen(true);
  };

  const handleCloseModal = () => {
    setIsModalOpen(false);
    setSelectedRequest(null);
    setReplyText('');
  };

  const handleSubmitDecision = guard(async (e) => {
    e.preventDefault();
    if (!selectedRequest) return;

    try {
      const res = await updateLeaveRequest(selectedRequest.id, {
        status: decisionStatus,
        replyMsg: replyText
      });
      if (res.success) {
        toast.success(`Leave request updated to ${decisionStatus}`);
        fetchEmployeeData();
        handleCloseModal();
      }
    } catch (err) {
      console.error("handleSubmitDecision error:", err);
      toast.error("Failed to update leave request");
    }
  });

  const filteredRequests = requests.filter(req => {
    const matchesStatus = statusFilter === 'All' || req.status === statusFilter;
    const matchesSearch =
      req.requestType.toLowerCase().includes(searchTerm.toLowerCase()) ||
      (req.description && req.description.toLowerCase().includes(searchTerm.toLowerCase()));
    return matchesStatus && matchesSearch;
  });

  const totalCount = requests.length;
  const pendingCount = requests.filter(r => r.status === 'Pending').length;
  const approvedCount = requests.filter(r => r.status === 'Approved').length;
  const rejectedCount = requests.filter(r => r.status === 'Rejected').length;

  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <Icon name="sync" size={52} className="text-primary animate-spin" />
      </div>
    );
  }

  if (notFound || !emp) {
    return (
      <div className="space-y-6 flex flex-col items-center justify-center py-24">
        <Icon name="person_off" size={56} className="text-on-surface-variant/40" />
        <p className="text-on-surface-variant font-semibold">Employee record not found.</p>
        <button
          onClick={() => navigate('/admin/employees')}
          className="px-6 py-2.5 bg-primary text-white rounded-lg font-bold text-sm hover:brightness-110 transition-all cursor-pointer"
        >
          Back to Employee List
        </button>
      </div>
    );
  }

  const photoURL = emp.photo ? getFileURL(emp.photo) : null;

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex justify-between items-center gap-3 w-full">
        {/* Employee info */}
        <div className="flex items-center gap-3">
          {emp.photo ? (
            <img
              src={getFileURL(emp.photo)}
              alt={emp.name}
              className="w-10 h-10 rounded-lg object-cover border border-outline-variant/30"
            />
          ) : (
            <div className="w-10 h-10 rounded-lg bg-primary/10 text-primary flex items-center justify-center font-bold text-sm">
              {emp.name.charAt(0)}
            </div>
          )}
          <div>
            <h2 className="text-headline-lg font-headline-lg text-on-surface leading-tight">{emp.name}</h2>
            <p className="text-body-sm text-on-surface-variant">{emp.position || 'Employee'} · Leave Requests</p>
          </div>
        </div>

        {/* Actions */}
        <div className="flex items-center gap-2">
          <button
            onClick={() => navigate('/admin/employees')}
            className="px-5 py-2 border border-outline-variant/30 text-on-surface hover:text-primary hover:border-primary/50 hover:bg-primary/5 rounded-lg font-bold text-label-md transition-colors cursor-pointer flex items-center gap-1.5"
          >
            <Icon name="arrow_back" size={18} />
            Back to List
          </button>
        </div>
      </div>

      {/* Notice Period Banner */}
      {(emp?.status === 'Notice Period' || emp?.noticePeriod || requests.some(r => r.isNotice && r.status === 'Approved')) && (
        <NoticePeriodBanner
          noticeRequest={emp.noticePeriod || requests.find(r => r.isNotice && r.status === 'Approved')?.rawNotice}
          employeeStatus={emp.status}
          isAdmin={true}
        />
      )}

      {/* Stats Overview Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <div className="bg-white p-4 rounded-xl border border-outline-variant/30 shadow-sm flex flex-col gap-1">
          <span className="text-xs font-bold text-on-surface-variant uppercase tracking-wider">Total Requests</span>
          <span className="text-2xl font-extrabold text-on-surface">{totalCount}</span>
        </div>
        <div className="bg-amber-50/70 p-4 rounded-xl border border-amber-200 shadow-sm flex flex-col gap-1">
          <span className="text-xs font-bold text-amber-800 uppercase tracking-wider">Pending</span>
          <span className="text-2xl font-extrabold text-amber-800">{pendingCount}</span>
        </div>
        <div className="bg-emerald-50/70 p-4 rounded-xl border border-emerald-200 shadow-sm flex flex-col gap-1">
          <span className="text-xs font-bold text-emerald-800 uppercase tracking-wider">Approved</span>
          <span className="text-2xl font-extrabold text-emerald-800">{approvedCount}</span>
        </div>
        <div className="bg-rose-50/70 p-4 rounded-xl border border-rose-200 shadow-sm flex flex-col gap-1">
          <span className="text-xs font-bold text-rose-800 uppercase tracking-wider">Rejected</span>
          <span className="text-2xl font-extrabold text-rose-800">{rejectedCount}</span>
        </div>
      </div>

      {/* Toolbar & Filters */}
      <div className="flex flex-col sm:flex-row justify-between items-stretch sm:items-center gap-4">
        <div className="relative flex-1 max-w-[320px]">
          <Icon name="search" size={20} className="absolute left-3 top-1/2 -translate-y-1/2 text-on-surface-variant  pointer-events-none" />
          <input
            type="text"
            placeholder="Search by Leave Type or Reason..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full h-10 bg-surface-container-low border border-outline-variant/30 rounded-lg pl-10 pr-8 text-xs text-on-surface placeholder:text-on-surface-variant/70 focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent transition-all"
          />
          {searchTerm && (
            <button
              onClick={() => setSearchTerm('')}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-on-surface-variant hover:text-on-surface cursor-pointer"
            >
              <Icon name="close" size={16} />
            </button>
          )}
        </div>

        <div className="flex items-center gap-2">
          <span className="text-xs font-bold text-on-surface-variant uppercase tracking-wider whitespace-nowrap">Filter Status:</span>
          <div className="relative min-w-[130px]">
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="w-full h-10 pl-3 pr-8 bg-surface-container-low border border-outline-variant/30 rounded-lg text-on-surface text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-primary appearance-none cursor-pointer"
            >
              <option value="All">All Statuses</option>
              <option value="Pending">Pending</option>
              <option value="Approved">Approved</option>
              <option value="Rejected">Rejected</option>
            </select>
            <Icon name="keyboard_arrow_down" size={18} className="absolute right-3 top-1/2 -translate-y-1/2 text-on-surface-variant pointer-events-none" />
          </div>
        </div>
      </div>

      {/* Leave Requests Table */}
      <div className="bg-white rounded-xl shadow-sm border border-outline-variant/30 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[800px]">
            <thead>
              <tr className="bg-surface-container/40 border-b border-outline-variant/20 text-xs font-bold text-on-surface-variant uppercase tracking-wider">
                <th className="py-3.5 px-4 text-center w-14">S.No.</th>
                <th className="py-3.5 px-4 w-[140px]">Requested Date</th>
                <th className="py-3.5 px-4 w-[200px]">Leave Date(s) & Duration</th>
                <th className="py-3.5 px-4 w-[140px]">Request Type</th>
                <th className="py-3.5 px-4 min-w-[200px]">Reason / Description</th>
                <th className="py-3.5 px-4 text-center w-[120px]">Status</th>
                <th className="py-3.5 px-4 min-w-[180px]">Remarks / Reply</th>
                <th className="py-3.5 px-4 text-center w-[120px]">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-outline-variant/20">
              {isLoading ? (
                <TableLoader
                  colSpan={8}
                  message="Loading leave requests..."
                  subMessage="Fetching employee leave history."
                  icon="event_busy"
                />
              ) : filteredRequests.length > 0 ? (
                filteredRequests.map((req, index) => (
                  <tr key={req.id} className="hover:bg-surface-container-lowest/50 transition-colors">
                    <td className="py-3.5 px-4 text-sm font-semibold text-on-surface-variant text-center align-middle">
                      {index + 1}
                    </td>
                    <td className="py-3.5 px-4 text-sm font-semibold text-on-surface align-middle whitespace-nowrap">
                      {formatDisplayDate(req.requestedAt)}
                    </td>
                    <td className="py-3.5 px-4 text-xs text-on-surface align-middle">
                      {req.requestType === "Permission" ? (
                        <div>
                          <div className="font-semibold text-on-surface whitespace-nowrap">
                            {formatDateOnly(req.startDate || req.requestedAt)}
                          </div>
                          {req.startTime && req.endTime ? (
                            <div>
                              <div className="text-[11px] text-blue-700 font-semibold mt-0.5 flex items-center gap-1 whitespace-nowrap">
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
                          <div className="font-semibold text-on-surface whitespace-nowrap">
                            {formatDateOnly(req.startDate)} <span className="text-on-surface-variant font-normal">to</span> {formatDateOnly(req.endDate)}
                          </div>
                          <div className="text-[11px] text-primary font-bold mt-0.5">
                            {req.totalDays || 1} Day(s)
                          </div>
                        </div>
                      ) : (
                        <div>
                          <div className="font-semibold text-on-surface whitespace-nowrap">
                            {formatDateOnly(req.startDate || req.requestedAt)}
                          </div>
                          <div className="text-[11px] text-on-surface-variant font-medium mt-0.5">
                            1 Day
                          </div>
                        </div>
                      )}
                    </td>
                    <td className="py-3.5 px-4 text-sm font-bold text-primary align-middle whitespace-nowrap">
                      {req.requestType}
                    </td>
                    <td className="py-3.5 px-4 text-sm text-on-surface-variant align-middle">
                      {req.description || '—'}
                    </td>
                    <td className="py-3.5 px-4 text-center align-middle whitespace-nowrap">
                      <LeaveStatusBadge status={req.status} />
                    </td>
                    <td className="py-3.5 px-4 text-xs text-on-surface-variant align-middle">
                      {req.replyMsg ? (
                        <span className="italic">"{req.replyMsg}"</span>
                      ) : (
                        <span className="text-on-surface-variant/40">—</span>
                      )}
                    </td>
                    <td className="py-3.5 px-4 text-center align-middle whitespace-nowrap">
                      {req.status === 'Pending' ? (
                        canEditLeave ? (
                          <button
                            onClick={() => handleOpenDecisionModal(req)}
                            className="px-3 py-1.5 bg-primary/10 text-primary hover:bg-primary hover:text-white rounded-lg font-bold text-xs transition-colors cursor-pointer"
                          >
                            Review
                          </button>
                        ) : (
                          <span className="text-xs font-bold text-amber-700 bg-amber-50 px-2.5 py-1 rounded border border-amber-200">
                            Pending
                          </span>
                        )
                      ) : (
                        <span className={`text-xs font-bold ${req.status === 'Approved' ? 'text-emerald-600' : 'text-rose-600'}`}>
                          {req.status === 'Approved' ? 'Completed' : 'Rejected'}
                        </span>
                      )}
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan="8" className="py-12 text-center text-sm text-on-surface-variant font-medium">
                    No leave requests found for this employee.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Leave Request Decision Modal */}
      {isModalOpen && selectedRequest && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="fixed inset-0 bg-black/50" onClick={handleCloseModal} />
          <div className="bg-white rounded-xl shadow-xl w-full max-w-[500px] overflow-hidden relative z-10 border border-outline-variant/30 animate-toast-in">
            <div className="px-6 py-4 border-b border-outline-variant/20 flex justify-between items-center bg-surface-container/30">
              <h3 className="text-title-sm font-bold text-on-surface flex items-center gap-2">
                <Icon name="rate_review" size={20} className="text-primary" />
                Leave Request Decision
              </h3>
              <button
                onClick={handleCloseModal}
                className="text-on-surface-variant hover:text-on-surface p-1 rounded-lg hover:bg-surface-container transition-colors cursor-pointer"
              >
                <Icon name="close" size={20} />
              </button>
            </div>

            <form onSubmit={handleSubmitDecision} className="p-6 space-y-4">
              <div className="bg-surface-container-low p-3.5 rounded-lg border border-outline-variant/20 space-y-1.5 text-xs">
                <div className="flex justify-between">
                  <span className="text-on-surface-variant font-medium">Employee:</span>
                  <span className="font-bold text-on-surface">{emp.name}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-on-surface-variant font-medium">Leave Type:</span>
                  <span className="font-bold text-primary">{selectedRequest.requestType}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-on-surface-variant font-medium">Leave Duration:</span>
                  <span className="font-bold text-on-surface">
                    {selectedRequest.requestType === "Permission" ? (
                      formatDateOnly(selectedRequest.startDate || selectedRequest.requestedAt)
                    ) : selectedRequest.dateType === "multiple" && selectedRequest.startDate && selectedRequest.endDate && selectedRequest.startDate !== selectedRequest.endDate ? (
                      `${formatDateOnly(selectedRequest.startDate)} to ${formatDateOnly(selectedRequest.endDate)} (${selectedRequest.totalDays || 1} Days)`
                    ) : (
                      `${formatDateOnly(selectedRequest.startDate || selectedRequest.requestedAt)} (1 Day)`
                    )}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-on-surface-variant font-medium">Requested At:</span>
                  <span className="font-bold text-on-surface">{formatDisplayDate(selectedRequest.requestedAt)}</span>
                </div>
                {selectedRequest.description && (
                  <div>
                    <span className="text-on-surface-variant font-medium block">Reason:</span>
                    <p className="text-on-surface mt-0.5 font-medium italic">{selectedRequest.description}</p>
                  </div>
                )}
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-bold text-on-surface-variant uppercase tracking-wider block">
                  Decision Status <span className="text-primary">*</span>
                </label>
                <div className="flex gap-4 pt-1">
                  <label className="flex items-center gap-2 text-sm font-semibold text-emerald-700 cursor-pointer">
                    <input
                      type="radio"
                      name="decisionStatus"
                      value="Approved"
                      checked={decisionStatus === 'Approved'}
                      onChange={() => setDecisionStatus('Approved')}
                      className="text-emerald-600 focus:ring-emerald-500"
                    />
                    Approve
                  </label>
                  <label className="flex items-center gap-2 text-sm font-semibold text-rose-700 cursor-pointer">
                    <input
                      type="radio"
                      name="decisionStatus"
                      value="Rejected"
                      checked={decisionStatus === 'Rejected'}
                      onChange={() => setDecisionStatus('Rejected')}
                      className="text-rose-600 focus:ring-rose-500"
                    />
                    Reject
                  </label>
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-bold text-on-surface-variant uppercase tracking-wider block" htmlFor="leaveRemarks">
                  Remarks / Admin Note
                </label>
                <textarea
                  id="leaveRemarks"
                  rows="3"
                  value={replyText}
                  onChange={(e) => setReplyText(e.target.value)}
                  placeholder="Add any notes or reply message..."
                  className="w-full px-3 py-2 text-xs bg-surface-container-low border border-outline-variant/30 rounded-lg text-on-surface focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent"
                />
              </div>

              <div className="pt-3 flex justify-end gap-3 border-t border-outline-variant/20">
                <button
                  type="button"
                  onClick={handleCloseModal}
                  className="px-4 py-2 border border-outline-variant/30 rounded-lg text-xs font-bold hover:bg-surface-container-low transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="px-5 py-2 bg-primary text-white rounded-lg text-xs font-bold shadow-md shadow-primary/20 hover:brightness-110 active:scale-[0.98] transition-all cursor-pointer flex items-center gap-1.5 disabled:opacity-50"
                >
                  {isSubmitting ? 'Saving...' : 'Submit Decision'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {/* Admin Notice Review Modal (Just Accept / Reject) */}
      <AdminNoticeReviewModal
        isOpen={isNoticeModalOpen}
        onClose={() => {
          setIsNoticeModalOpen(false);
          setSelectedNoticeReq(null);
        }}
        request={selectedNoticeReq}
        onSuccess={() => {
          fetchEmployeeData();
        }}
      />
    </div>
  );
}

export default Leave;
