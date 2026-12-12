import Icon from '../../../components/Icon';
import FrequentlyAccessedStar from '../../../components/FrequentlyAccessedStar';
import { TableLoader } from '../../../components/Loader';
import FormattedDateInput from '../../../components/FormattedDateInput';
import React, { useState, useRef, useEffect } from "react";

import { useNavigate, useLocation, useSearchParams } from "react-router-dom";

import { useToast } from "../../../context/ToastContext";

import { formatDateOnly } from "../../../utils/dateFormatter";

import { getEmployeeRequests, addRequest, replyRequest } from "../../../api/requestsService";

import { useSelector, useDispatch } from 'react-redux';

import { setUser } from '../../../store/slices/authSlice';

import { getEmployeeProjects, mapProjectToFrontend } from "../../../api/projectService";

import RequestChatModal from "../../../components/RequestChatModal";
import chatWebSocketService from "../../../api/chatWebSocketService";



const BASE_URL = import.meta.env.VITE_IMAGE_URL || 'http://localhost:5000';

const resolveFileUrl = (path) => {
  if (!path) return '';
  if (path.startsWith('http://') || path.startsWith('https://') || path.startsWith('data:')) return path;
  return `${BASE_URL}${path.startsWith('/') ? '' : '/'}${path}`;
};

const requestOptions = [
  { id: 1, name: 'Feature Request' },
  { id: 2, name: 'Bug Fix' },
  { id: 3, name: 'Issues for Logic/flow' },
  { id: 4, name: 'Improvement' },
  { id: 5, name: 'Change request' },
  { id: 6, name: 'Doubts' },
  { id: 7, name: 'Confirm before implementation' },
  { id: 8, name: 'Move on Live' },
  { id: 9, name: 'Move on Demo' },
  {id: 10, name: 'Send message to Admin'}
];

// ── Inline SearchableDropdown ─────────────────────────────────────────────────
function SearchableDropdown({ options, value, onChange, placeholder, disabled = false }) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const ref = useRef(null);

  useEffect(() => {
    const handler = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  useEffect(() => { if (!value) setQuery(''); }, [value]);

  const filtered = options.filter(o =>
    (typeof o === 'string' ? o : o.name).toLowerCase().includes(query.toLowerCase())
  );

  const display = value || '';

  return (
    <div ref={ref} className="relative w-full">
      <div
        className={`flex items-center h-10 px-3 border rounded-lg transition-all ${disabled ? 'opacity-50 cursor-not-allowed bg-surface-container-low border-outline-variant/20' : 'bg-white border-outline-variant/40 focus-within:ring-2 focus-within:ring-primary/40 focus-within:border-primary cursor-pointer'}`}
        onClick={() => { if (!disabled) setOpen(o => !o); }}
      >
        <Icon name="search" size={18} className="text-on-surface-variant/70 mr-2 flex-shrink-0 select-none" />
        <input
          readOnly={disabled}
          value={open ? query : display}
          onChange={e => setQuery(e.target.value)}
          onClick={e => { e.stopPropagation(); if (!disabled) setOpen(true); }}
          onFocus={() => { if (!disabled) { setQuery(''); setOpen(true); } }}
          placeholder={placeholder}
          className="flex-1 min-w-0 bg-transparent text-sm text-on-surface placeholder:text-on-surface-variant/60 outline-none h-full py-0 font-medium"
        />
        <Icon name={open ? 'expand_less' : 'expand_more'} size={20} className="text-on-surface-variant/70 ml-2 flex-shrink-0 select-none pointer-events-none" />
      </div>

      {open && !disabled && (
        <div className="absolute z-[200] left-0 right-0 mt-1 bg-white border border-outline-variant/30 rounded-lg shadow-lg max-h-48 overflow-y-auto custom-scrollbar">
          {filtered.length === 0 ? (
            <div className="px-4 py-3 text-xs text-on-surface-variant text-center">No results found</div>
          ) : (
            filtered.map((opt, i) => {
              const label = typeof opt === 'string' ? opt : opt.name;
              const photo = typeof opt === 'object' ? opt.photo : null;
              const isSelected = label === value;
              return (
                <button
                  key={i}
                  type="button"
                  onClick={() => { onChange(label, opt); setOpen(false); setQuery(''); }}
                  className={`w-full flex items-center gap-3 px-4 py-2.5 text-sm text-left hover:bg-primary/5 transition-colors ${isSelected ? 'bg-primary/10 text-primary font-bold' : 'text-on-surface'}`}
                >
                  {photo && <img src={photo} alt={label} className="w-7 h-7 rounded-full object-cover border border-primary/20 flex-shrink-0" />}
                  <span className="truncate">{label}</span>
                  {isSelected && <Icon name="check" size={16} className="ml-auto" />}
                </button>
              );
            })
          )}
        </div>
      )}
    </div>
  );
}

const ManagerRequest = () => {
  const toast = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();

  const dispatch = useDispatch();
  const employeeObj = useSelector((state) => state.auth.user);
  const currentEmployeeName = employeeObj?.name || "Employee";
  const currentEmpId = (employeeObj?.id || employeeObj?._id || '').toString();
  const currentEmpName = (currentEmployeeName || '').toLowerCase().trim();
  const [employeeReplyAccess, setEmployeeReplyAccess] = useState(Boolean(employeeObj?.replyAccess));

  const isReadOnlyForCurrentEmp = (req) => {
    if (!req) return false;

    // Check if logged in employee is in assignedTo
    const isAssigned = (req.assignedTo || []).some(a => {
      const aId = (a.userId || a.id || '').toString();
      const aName = (a.name || '').toLowerCase().trim();
      return (aId && currentEmpId && aId === currentEmpId) || (aName && aName === currentEmpName);
    });

    // Check if logged in employee is createdBy
    const createdById = (req.createdBy?.userId || '').toString();
    const createdByName = (req.createdBy?.name || '').toLowerCase().trim();
    const isCreator = (createdById && currentEmpId && createdById === currentEmpId) || (createdByName && createdByName === currentEmpName);

    // If assigned employee OR creator, reply option is ENABLED (readOnly = false)
    if (isAssigned || isCreator) {
      return false;
    }

    // Otherwise (viewer only), readOnly = true
    return true;
  };

  const [requests, setRequests] = useState([]);
  const [projectsList, setProjectsList] = useState([]);
  const [loading, setLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Check if logged-in employee has already submitted a request today
  const hasSubmittedToday = requests.some(req => {
    const createdById = (req.createdBy?.userId || req.createdBy?.id || '').toString();
    const createdByName = (req.createdBy?.name || '').toLowerCase().trim();
    const isCreator = (createdById && currentEmpId && createdById === currentEmpId) || (createdByName && createdByName === currentEmpName);

    if (!isCreator) return false;

    const reqDateRaw = req.createdAt || req.requestedAt || req.updatedAt;
    if (!reqDateRaw) return false;
    const reqDate = new Date(reqDateRaw);
    const today = new Date();
    return (
      reqDate.getFullYear() === today.getFullYear() &&
      reqDate.getMonth() === today.getMonth() &&
      reqDate.getDate() === today.getDate()
    );
  });

  // States
  const [searchTerm, setSearchTerm] = useState("");
  const [dateFilter, setDateFilter] = useState("");
  const [sortOrder, setSortOrder] = useState("desc");

  // Modal States
  const [isSubmitModalOpen, setIsSubmitModalOpen] = useState(false);
  const [isDetailsModalOpen, setIsDetailsModalOpen] = useState(false);
  const isDetailsModalOpenRef = useRef(false);
  useEffect(() => {
    isDetailsModalOpenRef.current = isDetailsModalOpen;
  }, [isDetailsModalOpen]);
  const [selectedRequest, setSelectedRequest] = useState(null);

  // Form Submit Request States
  const [srProject, setSrProject] = useState("");
  const [srProjectObj, setSrProjectObj] = useState(null);
  const [srModule, setSrModule] = useState("");
  const [srModuleObj, setSrModuleObj] = useState(null);
  const [srSubModule, setSrSubModule] = useState("");
  const [requestType, setRequestType] = useState('Feature Request');
  const [requestMsg, setRequestMsg] = useState("");

  // Derived modules list based on selected project
  const projectModules = srProjectObj ? srProjectObj.modules : [];
  // Derived submodules list based on selected module
  const moduleSubModules = srModuleObj ? (srModuleObj.submodules || srModuleObj.subModules || []) : [];

  const [stats, setStats] = useState({
    totalCount: 0,
    pendingCount: 0,
    repliedCount: 0
  });

  // Fetch Requests on load
  const fetchRequests = async () => {
    try {
      setLoading(true);
      const res = await getEmployeeRequests();
      if (res.success) {
        setRequests(res.data || []);
        if (res.stats) {
          setStats(res.stats);
          // Sync pending count to Redux for sidebar badge update in real-time
          dispatch(setUser({
            role: 'employee',
            user: {
              ...employeeObj,
              pendingManagerRequests: res.stats.pendingCount
            }
          }));
        } else {
          setStats({
            totalCount: 0,
            pendingCount: 0,
            repliedCount: 0
          });
        }
      }
    } catch (err) {
      console.error("Failed to load requests:", err);
      toast.error("Could not load requests from server.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const fetchProjects = async () => {
      try {
        const res = await getEmployeeProjects();
        if (res && res.success && res.projects) {
          const mapped = res.projects.map(p => mapProjectToFrontend(p));
          setProjectsList(mapped);
        }
      } catch (err) {
        console.error("Failed to load projects list:", err);
      }
    };

    fetchRequests();
    fetchProjects();

    chatWebSocketService.connect({
      userId: currentEmpId,
      role: 'Employee',
      name: currentEmployeeName
    });

    const unsubscribe = chatWebSocketService.subscribe((event) => {
      if (event.type === 'new_message' || event.type === 'thread_update' || event.type === 'messages_seen' || event.type === 'messages_deleted') {
        if (!isDetailsModalOpenRef.current) {
          fetchRequests();
        }
      }
    });

    return () => {
      unsubscribe();
    };
  }, [currentEmpId, currentEmployeeName]);

  // Auto-select project and open modal/filter if navigated with project query params or state
  useEffect(() => {
    if (!projectsList.length) return;
    const targetProjectId = searchParams.get('projectId') || location.state?.projectId;
    const targetProjectName = searchParams.get('projectName') || searchParams.get('project') || location.state?.projectName;
    const autoOpen = searchParams.get('openSubmit') === 'true' || location.state?.openSubmit;

    let matched = null;
    if (targetProjectId) {
      matched = projectsList.find(p => String(p.id) === String(targetProjectId) || String(p._id) === String(targetProjectId));
    }
    if (!matched && targetProjectName) {
      matched = projectsList.find(p => p.name?.toLowerCase() === targetProjectName.toLowerCase());
    }

    if (matched) {
      setSrProject(matched.name);
      setSrProjectObj(matched);
      setSearchTerm(matched.name);
      if (autoOpen) {
        setIsSubmitModalOpen(true);
      }
    }
  }, [projectsList, searchParams, location.state]);

  const getEmployeePhotoByName = (name) => {
    if (name === currentEmployeeName && employeeObj?.photo) {
      return resolveFileUrl(employeeObj.photo);
    }
    return null;
  };

  // Group requests into a consolidated thread with Admin/Subadmin so employee sees 1 thread
  const groupedThreads = React.useMemo(() => {
    if (!requests || requests.length === 0) return [];

    const hasUnread = isDetailsModalOpen ? false : requests.some(r => r.hasUnread);
    const latestDate = Math.max(...requests.map(r => new Date(r.updatedAt || r.createdAt || r.requestedAt || 0).getTime()));

    const sorted = [...requests].sort((a, b) => {
      const dateA = new Date(a.updatedAt || a.createdAt || a.requestedAt || 0).getTime();
      const dateB = new Date(b.updatedAt || b.createdAt || b.requestedAt || 0).getTime();
      return dateB - dateA;
    });

    // Find latest management request to extract sender name and role
    const latestMgmtReq = sorted.find(r => {
      const role = (r.createdBy?.role || '').toLowerCase();
      const name = (r.createdBy?.name || '').toLowerCase();
      return role === 'admin' || role === 'subadmin' || name === 'admin' || name === 'subadmin';
    });

    const senderName = latestMgmtReq?.createdBy?.name || 'Admin';
    const senderRole = latestMgmtReq?.createdBy?.role || (senderName === 'Admin' ? 'Admin' : 'Management');

    return [{
      id: 'admin_thread',
      fromName: senderName,
      senderRole,
      requests,
      latestRequest: sorted[0],
      latestDate,
      hasUnread
    }];
  }, [requests, isDetailsModalOpen]);

  const filteredThreads = React.useMemo(() => {
    return groupedThreads.filter((thread) => {
      const matchesSearch = !searchTerm ||
        thread.fromName.toLowerCase().includes(searchTerm.toLowerCase()) ||
        thread.requests.some(r =>
          (r.requestMessage || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
          (r.projectName || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
          (r.module || '').toLowerCase().includes(searchTerm.toLowerCase())
        );

      let matchesDate = true;
      if (dateFilter) {
        matchesDate = thread.requests.some(r => {
          const rawDate = r.updatedAt || r.createdAt || r.requestedAt;
          if (rawDate) {
            const d = new Date(rawDate);
            if (!isNaN(d.getTime())) {
              const yyyy = d.getFullYear();
              const mm = String(d.getMonth() + 1).padStart(2, '0');
              const dd = String(d.getDate()).padStart(2, '0');
              return `${yyyy}-${mm}-${dd}` === dateFilter;
            }
            return String(rawDate).startsWith(dateFilter);
          }
          return false;
        });
      }

      return matchesSearch && matchesDate;
    });
  }, [groupedThreads, searchTerm, dateFilter]);

  const handleOpenDetails = (thread) => {
    const allReqIds = thread.requests.map(r => r._id || r.id);
    const firstReqId = thread.latestRequest?._id || thread.latestRequest?.id || allReqIds[0];

    setSelectedRequest({
      ...thread.latestRequest,
      employeeName: currentEmployeeName,
      employeeId: currentEmpId,
      allRequestIds: allReqIds,
      isEmployeeThread: true
    });
    setIsDetailsModalOpen(true);
    setRequests(prev => prev.map(r => ({ ...r, hasUnread: false })));

    if (firstReqId) {
      chatWebSocketService.markSeen(firstReqId, 'Employee', currentEmpId, currentEmployeeName, allReqIds);
      window.dispatchEvent(new Event('refreshBadgeCounts'));
    }
  };

  const handleCloseDetailsModal = () => {
    setIsDetailsModalOpen(false);
    setSelectedRequest(null);
    fetchRequests();
  };

  const handleOpenSubmitModal = () => {
    setIsSubmitModalOpen(true);
  };

  const handleCloseSubmitModal = () => {
    setIsSubmitModalOpen(false);
    setSrProject("");
    setSrProjectObj(null);
    setSrModule("");
    setSrModuleObj(null);
    setSrSubModule("");
    setRequestType("Feature Request");
    setRequestMsg("");
  };

  const handleNewRequestSubmit = async (e) => {
    e.preventDefault();
    if (!requestMsg.trim()) {
      toast.error("Please enter a request message.");
      return;
    }

    if (hasSubmittedToday) {
      toast.error("You can only send one request per day to Admin.");
      return;
    }

    setIsSubmitting(true);
    const formData = new FormData();
    formData.append('projectName', '—');
    formData.append('module', '—');
    formData.append('subModule', '—');
    formData.append('requestType', 'Send message to Admin');
    formData.append('requestMessage', requestMsg.trim());

    try {
      const res = await addRequest(formData);
      if (res.success) {
        toast.success("Request submitted to your manager successfully!");
        fetchRequests();
        handleCloseSubmitModal();
      } else {
        toast.error(res.message || "Failed to submit request");
      }
    } catch (err) {
      console.error(err);
      toast.error(err.response?.data?.message || "Failed to submit request");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Header section */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-headline-lg font-headline-lg text-on-surface">Message</h2>
            <FrequentlyAccessedStar
              name="Message"
              path="/employees/manager-requests"
              icon="forum"
              size={22}
            />
          </div>
          <p className="text-body-md text-on-surface-variant mt-1">
            View messages from management and track communications in real-time.
          </p>
        </div>
        {!hasSubmittedToday && (
          <button
            onClick={handleOpenSubmitModal}
            className="px-5 py-2.5 bg-primary text-white rounded-lg font-bold text-label-md hover:brightness-110 active:scale-[0.98] transition-all cursor-pointer shadow-md shadow-primary/10 flex items-center gap-1.5 self-stretch sm:self-auto justify-center"
          >
            <Icon name="add_comment" size={18} />
            Submit New Request
          </button>
        )}
      </div>

      {/* Stats & Search Toolbar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-lg bg-surface-container flex items-center justify-center text-on-surface-variant">
            <Icon name="question_answer" size={24} />
          </div>
          <div>
            <p className="text-xs font-bold text-on-surface-variant uppercase tracking-wider">My Total Messages</p>
            <p className="text-title-lg font-bold text-on-surface leading-none">{stats.totalCount}</p>
          </div>
        </div>

        {/* Filter Controls: Date Filter & Search Bar */}
        <div className="flex flex-col sm:flex-row items-center gap-3 w-full md:w-auto">
          {/* Date Filter */}
          <div className="w-full sm:w-[180px] h-11">
            <FormattedDateInput
              value={dateFilter}
              onChange={(val) => setDateFilter(val)}
              allowClear
              className="h-11"
            />
          </div>

          {/* Search Bar */}
          <div className="relative w-full md:w-[320px] lg:w-[380px] flex-shrink-0">
            <Icon name="search" size={20} className="absolute left-3 top-1/2 -translate-y-1/2 text-on-surface-variant  pointer-events-none" />
            <input
              type="text"
              placeholder="Search by from, to, project, module..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full h-11 bg-surface-container-low border border-outline-variant/30 rounded-lg pl-11 pr-10 text-sm text-on-surface placeholder:text-on-surface-variant/70 focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent transition-all"
            />
            {searchTerm && (
              <button
                type="button"
                onClick={() => setSearchTerm("")}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-on-surface-variant hover:text-on-surface cursor-pointer"
              >
                <Icon name="close" size={18} />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Requests Table */}
      <div className="bg-white rounded-lg shadow-sm border border-outline-variant/30 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse table-fixed">
            <thead>
              <tr className="bg-surface-container/40 border-b border-outline-variant/20">
                <th className="py-3.5 px-4 text-xs font-bold text-on-surface-variant uppercase tracking-wider w-[40%]">From</th>
                <th className="py-3.5 px-4 text-xs font-bold text-on-surface-variant uppercase tracking-wider text-center w-[30%]">
                  Message
                </th>
                <th
                  onClick={() => setSortOrder(sortOrder === "asc" ? "desc" : "asc")}
                  className="py-3.5 px-4 text-xs font-bold text-on-surface-variant uppercase tracking-wider w-[30%] cursor-pointer hover:bg-surface-container/60 select-none transition-colors"
                >
                  <div className="flex items-center gap-1.5">
                    Requested At
                    <Icon name={sortOrder === "asc" ? "arrow_upward" : "arrow_downward"} size={16} className="text-primary" />
                  </div>
                </th>
              </tr>
            </thead>

            <tbody className="divide-y divide-outline-variant/20">
              {loading ? (
                <TableLoader
                  colSpan={3}
                  message="Loading requests..."
                  subMessage="Fetching communication logs."
                  icon="forum"
                />
              ) : filteredThreads.length > 0 ? (
                filteredThreads.map((thread) => {
                  return (
                    <tr key={thread.id} className="hover:bg-surface-container-lowest/50 transition-colors">
                      {/* From */}
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-2.5">
                          <div className="w-7 h-7 rounded-full bg-primary/10 flex items-center justify-center flex-shrink-0">
                            <Icon name="admin_panel_settings" size={15} className="text-primary" />
                          </div>
                          <div className="flex items-center gap-2">
                            <span className="font-semibold text-on-surface text-sm truncate">{thread.fromName}</span>
                            <span className={`px-1.5 py-0.2 rounded text-[10px] font-bold ${
                              thread.senderRole?.toLowerCase() === 'subadmin'
                                ? 'bg-amber-500/10 text-amber-600 dark:text-amber-400'
                                : 'bg-primary/10 text-primary'
                            }`}>
                              {thread.senderRole}
                            </span>
                          </div>
                        </div>
                      </td>

                      {/* Actions */}
                      <td className="py-3 px-4 text-center">
                        {(() => {
                          const showUnread = Boolean(thread.hasUnread && !isDetailsModalOpen);
                          return (
                            <button
                              onClick={() => handleOpenDetails(thread)}
                              className={`relative px-3 py-1.5 rounded-lg font-bold text-xs transition-all cursor-pointer inline-flex items-center gap-1.5 shadow-sm border ${showUnread ? 'bg-error/10 text-error border-error/30 hover:bg-error hover:text-white font-bold' : 'bg-primary/10 text-primary border-primary/20 hover:bg-primary hover:text-white'}`}
                              title={showUnread ? "Unread message available" : "View Details"}
                            >
                              <Icon name={showUnread ? 'mark_chat_unread' : 'chat'} size={15} />
                              {showUnread && (
                                <span className="absolute -top-1 -right-1 flex h-3 w-3">
                                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-error opacity-75"></span>
                                  <span className="relative inline-flex rounded-full h-3 w-3 bg-error border-2 border-white"></span>
                                </span>
                              )}
                            </button>
                          );
                        })()}
                      </td>

                      {/* Requested At */}
                      <td className="py-3 px-4 text-xs font-medium text-on-surface-variant/80 whitespace-nowrap">
                        {formatDateOnly(thread.latestDate)}
                      </td>
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td colSpan="3" className="py-12 text-center text-sm text-on-surface-variant font-medium">
                    No requests found matching current filters.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Request Details Modal / Chat Thread */}
      {isDetailsModalOpen && selectedRequest && (
        <RequestChatModal
          request={selectedRequest}
          currentUserRole="Employee"
          currentUserName={currentEmployeeName}
          onClose={handleCloseDetailsModal}
          onStatusUpdated={fetchRequests}
          readOnly={!employeeReplyAccess}
        />
      )}


      {/* Submit New Request Modal */}
      {isSubmitModalOpen && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={handleCloseSubmitModal} />

          <div className="bg-white rounded-xl shadow-2xl w-full max-w-[650px] relative z-10 border border-outline-variant/30 flex flex-col max-h-[90vh] animate-toast-in">

            {/* Modal Header */}
            <div className="px-6 py-4 border-b border-outline-variant/20 flex justify-between items-center bg-gradient-to-r from-primary/5 to-transparent flex-shrink-0 rounded-t-xl">
              <h3 className="font-bold text-on-surface text-base flex items-center gap-2">
                <Icon name="send" size={22} className="text-primary" />
                Submit New Request
              </h3>
              <button
                onClick={handleCloseSubmitModal}
                className="text-on-surface-variant hover:text-on-surface p-1 rounded-lg hover:bg-surface-container transition-colors cursor-pointer flex items-center justify-center"
              >
                <Icon name="close" size={20} />
              </button>
            </div>

            <form onSubmit={handleNewRequestSubmit} className="flex-1 flex flex-col min-h-0 overflow-hidden">
              <div className="p-6 overflow-y-auto flex-1 custom-scrollbar space-y-4">
                {/* Request Message / Description */}
                <div className="space-y-1.5">
                  <label className="text-sm font-bold text-on-surface flex items-center gap-1" htmlFor="newRequestMsg">
                    Description
                    <span className="text-error ml-0.5">*</span>
                  </label>
                  <textarea
                    id="newRequestMsg"
                    value={requestMsg}
                    onChange={(e) => setRequestMsg(e.target.value)}
                    required
                    className="w-full h-48 p-3.5 bg-surface-container-low border border-outline-variant/30 rounded-xl text-sm text-on-surface font-medium placeholder:text-on-surface-variant/60 focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent transition-all leading-relaxed resize-none"
                    placeholder="Describe your request details or assistance needed..."
                  />
                </div>
              </div>

              {/* Footer */}
              <div className="px-6 py-4 border-t border-outline-variant/20 flex justify-end gap-3 bg-surface-container-low/40 rounded-b-xl flex-shrink-0">
                <button
                  type="button"
                  onClick={handleCloseSubmitModal}
                  disabled={isSubmitting}
                  className="px-5 py-2 border border-outline-variant/30 rounded-lg font-bold text-sm hover:bg-surface-container-low transition-colors cursor-pointer disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting || hasSubmittedToday}
                  className={`px-6 py-2 bg-primary text-white rounded-lg font-bold text-sm transition-all shadow-md shadow-primary/20 flex items-center gap-2 ${
                    isSubmitting || hasSubmittedToday ? 'opacity-50 cursor-not-allowed' : 'hover:brightness-110 active:scale-[0.98] cursor-pointer'
                  }`}
                >
                  {isSubmitting ? (
                    <>
                      <Icon name="progress_activity" size={18} className="animate-spin" />
                      Submitting...
                    </>
                  ) : (
                    "Submit Request"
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

export default ManagerRequest;