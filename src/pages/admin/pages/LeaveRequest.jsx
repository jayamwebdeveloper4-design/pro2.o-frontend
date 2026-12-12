import Icon from '../../../components/Icon';
import { TableLoader } from '../../../components/Loader';
import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';

import { useSelector, useDispatch } from 'react-redux';

import { setUser } from '../../../store/slices/authSlice';

import { useToast } from '../../../context/ToastContext';

import { formatDisplayDate, formatDateOnly, formatTimeOnly } from '../../../utils/dateFormatter';

import { getLeaveRequests, updateLeaveRequest } from '../../../api/leaveRequestService';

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


const backendBase = (import.meta.env.VITE_IMAGE_URL ).replace('/projectManagement/api', '');

const getFileURL = (pathStr) => {
  if (!pathStr) return '';
  if (pathStr.startsWith('http://') || pathStr.startsWith('https://')) return pathStr;
  return `${backendBase}${pathStr}`;
};

function LeaveRequest() {
  const navigate = useNavigate();
  const dispatch = useDispatch();
  const adminObj = useSelector((state) => state.auth.user);
  const isAdmin = adminObj?.role === 'admin';
  const canEditLeave = isAdmin || !!adminObj?.permissions?.leaveRequests?.edit || !!adminObj?.permissions?.leaveRequest?.edit || (adminObj?.permissions?.leaveRequests === undefined && !!adminObj?.permissions?.employeeRequests?.edit);
  const toast = useToast();
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [stats, setStats] = useState({
    totalCount: 0,
    pendingCount: 0,
    approvedCount: 0,
    rejectedCount: 0
  });

  // Fetch all leave requests on mount
  useEffect(() => {
    const fetchRequests = async () => {
      try {
        setLoading(true);
        const res = await getLeaveRequests();
        setRequests(res.data || []);
        if (res.stats) {
          setStats(res.stats);
          // Sync pending count to Redux for sidebar badge update in real-time
          dispatch(setUser({
            role: 'admin',
            user: {
              ...adminObj,
              pendingLeaveRequests: res.stats.pendingCount
            }
          }));
        } else {
          const data = res.data || [];
          const computedStats = {
            totalCount: data.length,
            pendingCount: data.filter(r => r.status === 'Pending').length,
            approvedCount: data.filter(r => r.status === 'Approved').length,
            rejectedCount: data.filter(r => r.status === 'Rejected').length
          };
          setStats(computedStats);
          dispatch(setUser({
            role: 'admin',
            user: {
              ...adminObj,
              pendingLeaveRequests: computedStats.pendingCount
            }
          }));
        }
      } catch (err) {
        console.error('Failed to fetch leave requests:', err);
        toast.error('Could not load leave requests.');
      } finally {
        setLoading(false);
      }
    };
    fetchRequests();
  }, []);

  // Search & Filters state
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('Pending'); // 'All' | 'Pending' | 'Approved' | 'Rejected'
  const [sortOrder, setSortOrder] = useState('desc');

  // Modal Decision form state
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [selectedRequest, setSelectedRequest] = useState(null);
  const [decisionStatus, setDecisionStatus] = useState('Approved'); // 'Approved' | 'Rejected'
  const [replyText, setReplyText] = useState('');

  // Open Decision Modal
  const handleOpenDecisionModal = (req) => {
    setSelectedRequest(req);
    setDecisionStatus(req.status === 'Pending' ? 'Approved' : req.status);
    setReplyText(req.replyMsg || '');
    setIsModalOpen(true);
  };

  // Close Decision Modal
  const handleCloseModal = () => {
    setIsModalOpen(false);
    setSelectedRequest(null);
    setReplyText('');
  };

  // Submit decision
  const handleSubmitDecision = async (e) => {
    e.preventDefault();
    if (selectedRequest.status !== 'Pending') {
      handleCloseModal();
      return;
    }
    if (!replyText.trim()) {
      toast.error('Please enter a response message/remarks');
      return;
    }

    try {
      setIsSubmitting(true);
      const res = await updateLeaveRequest(selectedRequest.id, {
        status: decisionStatus,
        replyMsg: replyText.trim()
      });

      if (res.success && res.data) {
        const updatedRequest = res.data;
        const updated = requests.map(req =>
          req.id === selectedRequest.id ? updatedRequest : req
        );
        setRequests(updated);

        // Update stats
        if (selectedRequest.status === 'Pending' && decisionStatus !== 'Pending') {
          setStats(prev => {
            const nextStats = {
              ...prev,
              pendingCount: prev.pendingCount - 1,
              approvedCount: decisionStatus === 'Approved' ? prev.approvedCount + 1 : prev.approvedCount,
              rejectedCount: decisionStatus === 'Rejected' ? prev.rejectedCount + 1 : prev.rejectedCount,
            };
            dispatch(setUser({
              role: 'admin',
              user: {
                ...adminObj,
                pendingLeaveRequests: nextStats.pendingCount
              }
            }));
            return nextStats;
          });
        }

        toast.success(`Leave request for ${selectedRequest.employeeName} has been ${decisionStatus.toLowerCase()}`);
        handleCloseModal();
      } else {
        toast.error(res.message || 'Failed to update leave request.');
      }
    } catch (err) {
      console.error('Failed to update leave request:', err);
      toast.error('Error updating leave request.');
    } finally {
      setIsSubmitting(false);
    }
  };

  // Filter requests based on status and search query
  const filteredRequests = requests.filter(req => {
    const matchesStatus = statusFilter === 'All' || req.status === statusFilter;
    const matchesSearch =
      req.employeeName.toLowerCase().includes(searchTerm.toLowerCase()) ||
      req.description.toLowerCase().includes(searchTerm.toLowerCase());
    return matchesStatus && matchesSearch;
  });

  // Sort requests by Requested At
  const sortedRequests = [...filteredRequests].sort((a, b) => {
    const dateA = new Date(a.requestedAt).getTime() || 0;
    const dateB = new Date(b.requestedAt).getTime() || 0;
    return sortOrder === 'asc' ? dateA - dateB : dateB - dateA;
  });

  // Calculate metrics
  const { totalCount, pendingCount, approvedCount, rejectedCount } = stats;

  // Badge style for request type
  const getTypeBadgeClass = (type) =>
    type === "Permission"
      ? "bg-blue-50 text-blue-700 border-blue-200"
      : "bg-violet-50 text-violet-700 border-violet-200";

  return (
    <div className="space-y-6">
      {/* Header section */}
      <div>
        <h2 className="text-headline-lg font-headline-lg text-on-surface">Leave Requests</h2>
        <p className="text-body-md text-on-surface-variant mt-1">
          Review, approve, or reject employee leave applications and write response remarks.
        </p>
      </div>

      {/* Stats Cards Section */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Total Card */}
        <div className="p-4 sm:p-5 bg-white rounded-lg shadow-sm border border-outline-variant/30 flex items-center justify-between">
          <div className="space-y-1">
            <p className="text-[10px] sm:text-xs font-bold text-on-surface-variant uppercase tracking-wider">Total Applications</p>
            <p className="text-title-lg sm:text-display-sm font-bold text-on-surface leading-none">{totalCount}</p>
          </div>
          <div className="w-9 h-9 sm:w-12 sm:h-12 rounded-lg bg-surface-container flex items-center justify-center text-on-surface-variant flex-shrink-0">
            <Icon name="format_list_bulleted" size={20} className="sm:" />
          </div>
        </div>

        {/* Pending Card */}
        <div className="p-4 sm:p-5 bg-white rounded-lg shadow-sm border border-outline-variant/30 flex items-center justify-between">
          <div className="space-y-1">
            <p className="text-[10px] sm:text-xs font-bold text-on-surface-variant uppercase tracking-wider">Pending Approval</p>
            <p className="text-title-lg sm:text-display-sm font-bold text-amber-500 leading-none">{pendingCount}</p>
          </div>
          <div className="w-9 h-9 sm:w-12 sm:h-12 rounded-lg bg-amber-50 flex items-center justify-center text-amber-500 flex-shrink-0">
            <Icon name="hourglass_empty" size={20} className="sm:" />
          </div>
        </div>

        {/* Approved Card */}
        <div className="p-4 sm:p-5 bg-white rounded-lg shadow-sm border border-outline-variant/30 flex items-center justify-between">
          <div className="space-y-1">
            <p className="text-[10px] sm:text-xs font-bold text-on-surface-variant uppercase tracking-wider">Approved</p>
            <p className="text-title-lg sm:text-display-sm font-bold text-green-600 leading-none">{approvedCount}</p>
          </div>
          <div className="w-9 h-9 sm:w-12 sm:h-12 rounded-lg bg-green-50 flex items-center justify-center text-green-600 flex-shrink-0">
            <Icon name="check_circle" size={20} className="sm:" />
          </div>
        </div>

        {/* Rejected Card */}
        <div className="p-4 sm:p-5 bg-white rounded-lg shadow-sm border border-outline-variant/30 flex items-center justify-between">
          <div className="space-y-1">
            <p className="text-[10px] sm:text-xs font-bold text-on-surface-variant uppercase tracking-wider">Rejected</p>
            <p className="text-title-lg sm:text-display-sm font-bold text-red-600 leading-none">{rejectedCount}</p>
          </div>
          <div className="w-9 h-9 sm:w-12 sm:h-12 rounded-lg bg-red-50 flex items-center justify-center text-red-600 flex-shrink-0">
            <Icon name="cancel" size={20} className="sm:" />
          </div>
        </div>
      </div>

      {/* Filters and Search toolbar */}
      <div className="flex flex-col md:flex-row justify-between items-stretch md:items-center gap-4">
        {/* Status filters */}
        <div className="flex bg-surface-container-low p-1 rounded-lg border border-outline-variant/20 self-start md:self-auto h-11">
          {['Pending', 'Approved', 'Rejected', 'All'].map((tab) => (
            <button
              key={tab}
              onClick={() => setStatusFilter(tab)}
              className={`px-4 h-full flex items-center justify-center rounded-md font-bold text-xs transition-all cursor-pointer ${statusFilter === tab
                  ? 'bg-primary text-white shadow-sm'
                  : 'text-on-surface-variant hover:text-on-surface hover:bg-surface-container'
                }`}
            >
              {tab}
            </button>
          ))}
        </div>

        {/* Search Input */}
        <div className="relative w-full md:w-[350px] lg:w-[420px] flex-shrink-0">
          <Icon name="search" size={20} className="absolute left-3 top-1/2 -translate-y-1/2 text-on-surface-variant  pointer-events-none" />

          <input
            type="text"
            placeholder="Search by employee"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full h-11 bg-surface-container-low border border-outline-variant/30 rounded-lg pl-11 pr-10 text-sm text-on-surface placeholder:text-on-surface-variant/70 focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent transition-all"
          />

          {searchTerm && (
            <button
              type="button"
              onClick={() => setSearchTerm('')}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-on-surface-variant hover:text-on-surface cursor-pointer"
            >
              <Icon name="close" size={18} />
            </button>
          )}
        </div>
      </div>

      {/* Leave Requests Table */}
      <div className="bg-white rounded-lg shadow-sm border border-outline-variant/30 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[900px] table-fixed">
            <thead>
              <tr className="bg-surface-container/40 border-b border-outline-variant/20">
                <th
                  onClick={() => setSortOrder(sortOrder === 'asc' ? 'desc' : 'asc')}
                  className="py-3.5 px-4 text-xs font-bold text-on-surface-variant uppercase tracking-wider w-[160px] cursor-pointer hover:bg-surface-container/60 select-none transition-colors"
                >
                  <div className="flex items-center gap-1.5">
                    Requested At
                    <Icon name={sortOrder === 'asc' ? 'arrow_upward' : 'arrow_downward'} size={16} className="text-primary" />
                  </div>
                </th>
                <th className="py-3.5 px-4 text-xs font-bold text-on-surface-variant uppercase tracking-wider w-[180px]">
                  Employee
                </th>
                <th className="py-3.5 px-4 text-xs font-bold text-on-surface-variant uppercase tracking-wider w-[220px]">
                  Leave Date(s) & Duration
                </th>
                <th className="py-3.5 px-4 text-xs font-bold text-on-surface-variant uppercase tracking-wider w-[120px] text-center">
                  Status
                </th>
                <th className="py-3.5 px-4 text-xs font-bold text-on-surface-variant uppercase tracking-wider w-[140px] text-center">
                  Action
                </th>
              </tr>
            </thead>

            <tbody className="divide-y divide-outline-variant/20">
              {loading ? (
                <TableLoader
                  colSpan={5}
                  message="Loading leave requests..."
                  subMessage="Retrieving leave applications and pending reviews."
                  icon="event_note"
                />
              ) : sortedRequests.length > 0 ? (
                sortedRequests.map((req) => (
                  <tr key={req.id} className="hover:bg-surface-container-lowest/50 transition-colors">
                    {/* Requested At */}
                    <td className="py-3.5 px-4 text-xs font-medium text-on-surface-variant/80 w-[160px]">
                      {formatDisplayDate(req.requestedAt)}
                    </td>

                    {/* Employee avatar and name */}
                    <td className="py-3.5 px-4 w-[180px]">
                      {req.employeeId ? (
                        <a
                          href={`/admin/employees/${req.employeeId}`}
                          onClick={(e) => {
                            if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
                            e.preventDefault();
                            navigate(`/admin/employees/${req.employeeId}`);
                          }}
                          className="flex items-center gap-3 cursor-pointer group w-fit"
                          title={`View ${req.employeeName}'s profile`}
                        >
                          {req.employeePhoto ? (
                            <img
                              src={getFileURL(req.employeePhoto)}
                              alt={req.employeeName}
                              className="w-8 h-8 rounded-full border border-primary/20 object-cover group-hover:scale-105 transition-transform"
                            />
                          ) : (
                            <div className="w-8 h-8 rounded-full bg-primary/10 text-primary flex items-center justify-center font-bold text-sm border border-primary/20 flex-shrink-0 group-hover:bg-primary group-hover:text-white transition-colors">
                              {req.employeeName ? req.employeeName.charAt(0).toUpperCase() : 'E'}
                            </div>
                          )}
                          <span className="font-bold text-on-surface group-hover:text-primary group-hover:underline text-sm transition-colors">
                            {req.employeeName}
                          </span>
                        </a>
                      ) : (
                        <div className="flex items-center gap-3">
                          {req.employeePhoto ? (
                            <img
                              src={getFileURL(req.employeePhoto)}
                              alt={req.employeeName}
                              className="w-8 h-8 rounded-full border border-primary/20 object-cover"
                            />
                          ) : (
                            <div className="w-8 h-8 rounded-full bg-primary/10 text-primary flex items-center justify-center font-bold text-sm border border-primary/20 flex-shrink-0">
                              {req.employeeName ? req.employeeName.charAt(0).toUpperCase() : 'E'}
                            </div>
                          )}
                          <span className="font-bold text-on-surface text-sm">{req.employeeName}</span>
                        </div>
                      )}
                    </td>

                    {/* Leave Date(s) & Duration */}
                    <td className="py-3.5 px-4 text-xs text-on-surface w-[220px]">
                      {req.requestType === "Permission" ? (
                        <div>
                          <div className="font-semibold text-on-surface">
                            {formatDateOnly(req.startDate || req.requestedAt)}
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
                            {req.totalDays || 1} Day(s)
                          </div>
                        </div>
                      ) : (
                        <div>
                          <div className="font-semibold text-on-surface">
                            {formatDateOnly(req.startDate || req.requestedAt)}
                          </div>
                          <div className="text-[11px] text-on-surface-variant font-medium mt-0.5">
                            1 Day
                          </div>
                        </div>
                      )}
                    </td>

                    {/* Leave Status */}
                    <td className="py-3.5 px-4 w-[120px] text-center">
                      <span
                        className={`inline-block px-2.5 py-0.5 rounded-full text-[11px] font-bold ${req.status === 'Pending'
                            ? 'bg-amber-50 text-amber-850 text-amber-800 border border-amber-200'
                            : req.status === 'Approved'
                              ? 'bg-green-50 text-green-800 border-green-200'
                              : 'bg-red-50 text-red-800 border border-red-200'
                          }`}
                      >
                        {req.status}
                      </span>
                    </td>

                    {/* Action button */}
                    <td className="py-3.5 px-4 w-[140px] text-center">
                      <button
                        onClick={() => handleOpenDecisionModal(req)}
                        className={`px-3 py-1.5 rounded-lg font-bold text-xs transition-all cursor-pointer inline-flex items-center gap-1.5 shadow-sm border ${req.status === 'Pending'
                            ? 'bg-primary/10 text-primary border-primary/20 hover:bg-primary hover:text-white'
                            : req.status === 'Approved'
                              ? 'bg-green-50 text-green-700 border-green-200 hover:bg-green-600 hover:text-white'
                              : 'bg-red-50 text-red-850 border-red-200 hover:bg-red-650 hover:text-white'
                          }`}
                      >
                        <Icon name="visibility" size={15} />
                        View Details
                      </button>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan="5" className="py-8 text-center text-sm text-on-surface-variant font-medium">
                    No leave requests found matching filters.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Action Decision Modal */}
      {isModalOpen && selectedRequest && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
          {/* Backdrop overlay */}
          <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={handleCloseModal} />

          {/* Modal Container */}
          <div className="bg-white rounded-lg shadow-xl w-full max-w-[520px] overflow-hidden relative z-10 animate-toast-in border border-outline-variant/30">
            <div className="px-6 py-4 border-b border-outline-variant/20 flex justify-between items-center bg-gradient-to-r from-primary/5 to-transparent">
              <h3 className="text-title-md font-bold text-on-surface flex items-center gap-2">
                <Icon name="playlist_add_check" size={22} className="text-primary" />
                Leave Request Decision
              </h3>
              <button
                onClick={handleCloseModal}
                className="text-on-surface-variant hover:text-on-surface p-1 rounded-lg hover:bg-surface-container transition-colors cursor-pointer flex items-center justify-center"
              >
                <Icon name="close" size={20} />
              </button>
            </div>

            <form onSubmit={handleSubmitDecision} className="p-6 space-y-4">
              {/* Request Metadata Details */}
              <div className="bg-surface-container-lowest p-3.5 rounded-lg border border-outline-variant/20 space-y-2 text-xs text-on-surface-variant">
                <div className="flex justify-between items-center">
                  <span className="font-bold">Employee:</span>
                  {selectedRequest.employeeId ? (
                    <a
                      href={`/admin/employees/${selectedRequest.employeeId}`}
                      onClick={(e) => {
                        if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
                        e.preventDefault();
                        navigate(`/admin/employees/${selectedRequest.employeeId}`);
                      }}
                      className="font-bold text-on-surface hover:text-primary hover:underline transition-colors cursor-pointer"
                      title={`View ${selectedRequest.employeeName}'s profile`}
                    >
                      {selectedRequest.employeeName}
                    </a>
                  ) : (
                    <span className="font-semibold text-on-surface">{selectedRequest.employeeName}</span>
                  )}
                </div>
                <div className="flex justify-between items-center">
                  <span className="font-bold">Request Type:</span>
                  <span
                    className={`font-semibold px-2 py-0.5 rounded text-[10px] ${getTypeBadgeClass(selectedRequest.requestType || "Leave")}`}
                  >
                    {selectedRequest.requestType || "Leave"}
                  </span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="font-bold">
                    {selectedRequest.requestType === "Permission" ? "Permission Date:" : "Leave Duration:"}
                  </span>
                  <span className="font-semibold text-on-surface">
                    {selectedRequest.requestType === "Permission" ? (
                      formatDateOnly(selectedRequest.startDate || selectedRequest.requestedAt)
                    ) : selectedRequest.dateType === "multiple" && selectedRequest.startDate && selectedRequest.endDate && selectedRequest.startDate !== selectedRequest.endDate ? (
                      `${formatDateOnly(selectedRequest.startDate)} to ${formatDateOnly(selectedRequest.endDate)} (${selectedRequest.totalDays || 1} Days)`
                    ) : (
                      `${formatDateOnly(selectedRequest.startDate || selectedRequest.requestedAt)} (1 Day)`
                    )}
                  </span>
                </div>
                {selectedRequest.requestType === "Permission" && selectedRequest.startTime && selectedRequest.endTime && (
                  <div className="flex justify-between items-center">
                    <span className="font-bold">Permission Time:</span>
                    <span className="font-semibold text-primary">
                      {formatTimeOnly(selectedRequest.startTime)} - {formatTimeOnly(selectedRequest.endTime)}
                      {calculateTimeDuration(selectedRequest.startTime, selectedRequest.endTime) && (
                        <span className="text-on-surface-variant font-normal ml-1">
                          ({calculateTimeDuration(selectedRequest.startTime, selectedRequest.endTime)})
                        </span>
                      )}
                    </span>
                  </div>
                )}
                <div className="flex justify-between">
                  <span className="font-bold">Requested At:</span>
                  <span className="font-semibold text-on-surface">{formatDisplayDate(selectedRequest.requestedAt)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="font-bold">Current Status:</span>
                  <span
                    className={`font-semibold px-2 py-0.5 rounded text-[10px] ${selectedRequest.status === 'Pending'
                        ? 'bg-amber-50 text-amber-800'
                        : selectedRequest.status === 'Approved'
                          ? 'bg-green-50 text-green-800'
                          : 'bg-red-50 text-red-800'
                      }`}
                  >
                    {selectedRequest.status}
                  </span>
                </div>
                <div className="pt-2 border-t border-outline-variant/10">
                  <p className="font-bold mb-1">Leave Description:</p>
                  <p className="italic bg-surface-container-low p-2 rounded text-on-surface whitespace-pre-wrap leading-relaxed">
                    "{selectedRequest.description}"
                  </p>
                </div>
              </div>

              {selectedRequest.status !== 'Pending' ? (
                <div className="space-y-4">
                  {/* Response remarks read-only */}
                  <div className="space-y-1">
                    <span className="font-bold text-sm text-on-surface flex items-center gap-1.5">
                      <Icon name="done_all" size={18} className="text-primary" />
                      Response Remarks:
                    </span>
                    <p className={`p-3.5 rounded-lg text-on-surface text-sm border whitespace-pre-wrap leading-relaxed font-medium ${selectedRequest.status === 'Approved'
                        ? 'bg-green-50/50 border-green-200/50 text-green-800'
                        : 'bg-red-50/50 border-red-200/50 text-red-800'
                      }`}>
                      {selectedRequest.replyMsg || 'No remarks provided.'}
                    </p>
                  </div>
                </div>
              ) : !canEditLeave ? (
                <div className="p-3.5 bg-amber-50 rounded-lg border border-amber-200 text-xs text-amber-800 font-medium">
                  You have view-only access to leave requests. An administrator with edit permissions can approve or reject this request.
                </div>
              ) : (
                <>
                  {/* Approve / Reject Toggles */}
                  <div className="space-y-2">
                    <label className="font-bold text-sm text-[#4b5563]">
                      Action Decision
                    </label>
                    <div className="grid grid-cols-2 gap-3">
                      <button
                        type="button"
                        onClick={() => setDecisionStatus('Approved')}
                        className={`py-2.5 rounded-lg font-bold text-sm cursor-pointer border flex items-center justify-center gap-2 transition-all ${decisionStatus === 'Approved'
                            ? 'bg-green-50 text-green-700 border-green-500 ring-2 ring-green-500/20'
                            : 'bg-surface-container-low text-on-surface-variant border-outline-variant/30 hover:bg-surface-container'
                          }`}
                      >
                        <Icon name="check_circle" size={18} />
                        Approve
                      </button>
                      <button
                        type="button"
                        onClick={() => setDecisionStatus('Rejected')}
                        className={`py-2.5 rounded-lg font-bold text-sm cursor-pointer border flex items-center justify-center gap-2 transition-all ${decisionStatus === 'Rejected'
                            ? 'bg-red-50 text-red-700 border-red-500 ring-2 ring-red-500/20'
                            : 'bg-surface-container-low text-on-surface-variant border-outline-variant/30 hover:bg-surface-container'
                          }`}
                      >
                        <Icon name="cancel" size={18} />
                        Reject
                      </button>
                    </div>
                  </div>

                  {/* Reply Message / Remarks */}
                  <div className="space-y-1">
                    <label className="font-bold text-sm text-[#4b5563]" htmlFor="replyText">
                      Response Remarks / Message
                    </label>
                    <textarea
                      id="replyText"
                      rows="3"
                      value={replyText}
                      onChange={(e) => setReplyText(e.target.value)}
                      className="w-full px-3 py-2 bg-surface-container-low border border-outline-variant/30 rounded-lg text-on-surface font-medium focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent transition-all text-sm leading-relaxed"
                      placeholder="e.g. Approved. Get well soon! or Please reschedule the days..."
                      required
                    />
                  </div>
                </>
              )}

              {/* Action Buttons */}
              <div className="pt-4 flex justify-end gap-3 border-t border-outline-variant/20">
                {selectedRequest.status !== 'Pending' || !canEditLeave ? (
                  <button
                    type="button"
                    onClick={handleCloseModal}
                    className="px-6 py-2 bg-primary text-white rounded-lg font-bold text-label-md hover:brightness-110 active:scale-[0.98] transition-all cursor-pointer shadow-md shadow-primary/10"
                  >
                    Close Details
                  </button>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={handleCloseModal}
                      className="px-5 py-2 border border-outline-variant/30 rounded-lg font-bold text-label-md hover:bg-surface-container-low transition-colors cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={isSubmitting}
                      className="px-6 py-2 bg-primary text-white rounded-lg font-bold text-label-md hover:brightness-110 active:scale-[0.98] transition-all cursor-pointer shadow-md shadow-primary/10 flex items-center gap-1.5 disabled:opacity-60 disabled:cursor-not-allowed"
                    >
                      <Icon name={isSubmitting ? 'sync' : 'save'} size={18} />
                      {isSubmitting ? 'Saving...' : 'Save Decision'}
                    </button>
                  </>
                )}
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export default LeaveRequest;
