import React, { useEffect, useState, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { useSelector } from 'react-redux';
import Icon from '../../components/Icon';
import FrequentlyAccessedStar from '../../components/FrequentlyAccessedStar';
import { TableLoader } from '../../components/Loader';
import Pagination from '../../components/Pagination';
import { useToast } from '../../context/ToastContext';
import { useConfirmation } from '../../context/ConfirmationContext';
import {
  getTaskSubmissions,
  markTaskSubmissionAsRead,
  deleteTaskSubmission,
  deleteMultipleTaskSubmissions
} from '../../api/taskSubmissionService';
import { updateCoordinatorTask } from '../../api/coordinatorTaskService';
import { updateOtherTask } from '../../api/otherTaskService';
import { getClients } from '../../api/clientService';
import { getProjectById, mapProjectToFrontend } from '../../api/projectService';
import { formatDisplayDate } from '../../utils/dateFormatter';
import ClientDetailsModal from './ClientDetailsModal';
import FormattedTaskDescription, { formatDescriptionToText } from '../../components/FormattedTaskDescription';

const PAGE_SIZE = 20;

const parseLinks = (linkStr) => {
  if (!linkStr) return [];
  const items = String(linkStr).split(/\n|,/).map((s) => s.trim()).filter(Boolean);
  return items.map((item) => {
    let url = item;
    let description = '';

    if (item.includes('|')) {
      const parts = item.split('|');
      url = parts[0].trim();
      description = parts[1].trim();
    } else if (item.includes('(') && item.endsWith(')')) {
      const match = item.match(/^(.*?)\((.*?)\)$/);
      if (match) {
        url = match[1].trim();
        description = match[2].trim();
      }
    }

    const href = url.startsWith('http://') || url.startsWith('https://') ? url : `https://${url}`;
    return { url, href, description };
  });
};

const stripHtmlTags = (html) => {
  return formatDescriptionToText(html);
};

const formatSingleLink = (raw) => {
  if (!raw) return '';
  const trimmed = String(raw).trim();
  if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
    return trimmed;
  }
  return `https://${trimmed}`;
};

const getWhatsAppUrl = (item, linkObj, clientInfo) => {
  const fullLink = formatSingleLink(linkObj?.href || linkObj?.url || item?.completionLink);
  const updatesCovered = item?.linkDescription?.trim()
    || stripHtmlTags(item?.taskDescription)?.trim()
    || 'Typed manually';

  const waText = `Dear Sir/Ma'am,

Please check the below link for updates

${fullLink}

Updates covered:
${updatesCovered}

Let us know if any queries.`;

  const rawPhone = clientInfo?.phone || '';
  const firstPhone = Array.isArray(rawPhone)
    ? String(rawPhone[0] || '').trim()
    : String(rawPhone).split(',')[0].trim();
  const digitsOnly = firstPhone.replace(/\D/g, '');
  if (digitsOnly) {
    const waNumber = digitsOnly.length === 10 ? `91${digitsOnly}` : digitsOnly;
    return `https://wa.me/${waNumber}?text=${encodeURIComponent(waText)}`;
  }
  return `https://api.whatsapp.com/send?text=${encodeURIComponent(waText)}`;
};

const UpdatedLink = () => {
  const user = useSelector((state) => state.auth.user);
  const authRole = useSelector((state) => state.auth.role);
  const userRole = authRole || user?.role;
  const isAdmin = userRole === 'admin' || userRole === 'subadmin';

  const canEdit =
    isAdmin && (!user || userRole !== 'subadmin' || Boolean(user?.permissions?.updatedLink?.edit !== false));
  const canDelete = true;

  const [submissions, setSubmissions] = useState([]);
  const [selectedIds, setSelectedIds] = useState(new Set());
  const [isDeletingBulk, setIsDeletingBulk] = useState(false);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [filterTab, setFilterTab] = useState('unread'); // 'unread', 'read', 'all'
  const [unreadCount, setUnreadCount] = useState(0);

  // Pagination states
  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalSubmissions, setTotalSubmissions] = useState(0);
  const [totalVerificationTimeSec, setTotalVerificationTimeSec] = useState(0);

  // Date Filter State for Read tab (default: 'all', options: 'all', 'today', 'custom')
  const [readDateFilter, setReadDateFilter] = useState('all');
  const [customStartDate, setCustomStartDate] = useState('');
  const [customEndDate, setCustomEndDate] = useState('');

  // Client mapping state for fast client info resolution
  const [clientsMap, setClientsMap] = useState({});

  // Client Details / Send Email Modal State: { isOpen: boolean, item: Object, selectedLink: string }
  const [clientModal, setClientModal] = useState({ isOpen: false, item: null, selectedLink: '' });

  // Description Details Modal State: { isOpen: boolean, item: Object }
  const [descriptionModal, setDescriptionModal] = useState({ isOpen: false, item: null });

  const handleOpenDescriptionModal = (item) => {
    setDescriptionModal({ isOpen: true, item });
  };

  const handleCloseDescriptionModal = () => {
    setDescriptionModal({ isOpen: false, item: null });
  };

  useEffect(() => {
    if (!descriptionModal.isOpen) return;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        handleCloseDescriptionModal();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [descriptionModal.isOpen]);

  // Fetch all clients on mount for quick lookup & fallback (Admin only)
  useEffect(() => {
    if (!isAdmin) return;
    const fetchClientsData = async () => {
      try {
        const res = await getClients({ limit: 'all' });
        if (res && res.success && res.clients) {
          const mapping = {};
          res.clients.forEach((c) => {
            if (c.clientName) {
              mapping[c.clientName.trim().toLowerCase()] = c;
            }
          });
          setClientsMap(mapping);
        }
      } catch (err) {
        console.error('Error fetching clients for quick lookup:', err);
      }
    };
    fetchClientsData();
  }, [isAdmin]);

  const resolveClientDetails = (item) => {
    if (!item) return null;
    if (item.clientDetails && (item.clientDetails.clientName || item.clientDetails.email || item.clientDetails.phone)) {
      return item.clientDetails;
    }
    const cName = item.projectId?.clientName;
    if (cName && clientsMap[cName.trim().toLowerCase()]) {
      const matched = clientsMap[cName.trim().toLowerCase()];
      return {
        clientName: matched.clientName || cName,
        phone: matched.phone || '',
        email: matched.email || '',
        _id: matched._id || matched.id || null
      };
    }
    if (cName) {
      return {
        clientName: cName,
        phone: '',
        email: '',
        _id: null
      };
    }
    return null;
  };

  const handleOpenClientModal = (item, selectedLink = '') => {
    if (!isAdmin) return;
    setClientModal({
      isOpen: true,
      item,
      selectedLink
    });
  };

  const handleCloseClientModal = () => {
    setClientModal({ isOpen: false, item: null, selectedLink: '' });
  };

  // Debounce search input to prevent rapid API requests
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchTerm);
      setCurrentPage(1);
    }, 350);
    return () => clearTimeout(timer);
  }, [searchTerm]);

  const navigate = useNavigate();
  const toast = useToast();
  const confirm = useConfirmation();

  // Verification Timers State - Map of itemId -> TimerObject
  // Supports pausing a task, starting another, finishing, and resuming the paused task!
  const [timers, setTimers] = useState(() => {
    if (!isAdmin) return {};
    try {
      const multiSaved = localStorage.getItem('pm_verification_timers');
      if (multiSaved) {
        const parsedMap = JSON.parse(multiSaved);
        if (parsedMap && typeof parsedMap === 'object') {
          const now = Date.now();
          const restored = {};
          Object.keys(parsedMap).forEach((id) => {
            const t = parsedMap[id];
            if (!t) return;
            const accumulated = Number(t.accumulatedSeconds) || 0;
            if (t.isPaused) {
              restored[id] = { ...t, seconds: accumulated };
            } else {
              const lastStartedAt = t.lastStartedAt || t.startTime || now;
              const elapsed = accumulated + Math.max(0, Math.floor((now - lastStartedAt) / 1000));
              restored[id] = { ...t, seconds: elapsed };
            }
          });
          return restored;
        }
      }

      const legacy = localStorage.getItem('pm_active_verification_timer');
      if (legacy) {
        const parsed = JSON.parse(legacy);
        if (parsed && parsed.id) {
          const accumulated = Number(parsed.accumulatedSeconds) || 0;
          const seconds = parsed.isPaused
            ? accumulated
            : accumulated + Math.max(0, Math.floor((Date.now() - (parsed.lastStartedAt || parsed.startTime || Date.now())) / 1000));
          return { [parsed.id]: { ...parsed, seconds } };
        }
      }
    } catch (e) {
      console.error('Error reading verification timers:', e);
    }
    return {};
  });

  const [activeTimerId, setActiveTimerId] = useState(() => {
    if (!isAdmin) return null;
    try {
      const savedId = localStorage.getItem('pm_active_timer_id');
      if (savedId) return savedId;
      const legacy = localStorage.getItem('pm_active_verification_timer');
      if (legacy) {
        const p = JSON.parse(legacy);
        if (p && !p.isPaused) return p.id;
      }
    } catch (e) {}
    return null;
  });

  const saveTimersToStorage = (updatedTimers, activeId = null) => {
    try {
      localStorage.setItem('pm_verification_timers', JSON.stringify(updatedTimers));
      if (activeId) {
        localStorage.setItem('pm_active_timer_id', activeId);
      } else {
        localStorage.removeItem('pm_active_timer_id');
      }

      const activeObj = (activeId && updatedTimers[activeId]) ||
        Object.values(updatedTimers).find((t) => !t.isPaused) ||
        Object.values(updatedTimers)[0] || null;

      if (activeObj) {
        localStorage.setItem('pm_active_verification_timer', JSON.stringify(activeObj));
      } else {
        localStorage.removeItem('pm_active_verification_timer');
      }
    } catch (e) {
      console.error('Error saving timers to localStorage:', e);
    }
  };

  const removeTimer = (id) => {
    setTimers((prev) => {
      if (!prev[id]) return prev;
      const next = { ...prev };
      delete next[id];
      const nextActiveId = activeTimerId === id ? null : activeTimerId;
      saveTimersToStorage(next, nextActiveId);
      return next;
    });
    if (activeTimerId === id) {
      setActiveTimerId(null);
    }
  };

  const activeTimer = useMemo(() => {
    if (!isAdmin || !timers) return null;
    if (activeTimerId && timers[activeTimerId]) {
      return timers[activeTimerId];
    }
    const runningId = Object.keys(timers).find((id) => !timers[id].isPaused);
    if (runningId) return timers[runningId];

    const allIds = Object.keys(timers);
    if (allIds.length > 0) {
      return timers[allIds[allIds.length - 1]];
    }
    return null;
  }, [isAdmin, timers, activeTimerId]);

  // Modal State for task completion question: { isOpen: boolean, item: Object, seconds: number }
  const [verificationModal, setVerificationModal] = useState(null);

  // Tick interval for all actively running timers
  useEffect(() => {
    if (!isAdmin) return;
    const runningIds = Object.keys(timers).filter((id) => !timers[id]?.isPaused);
    if (runningIds.length === 0) return;

    const interval = setInterval(() => {
      setTimers((prev) => {
        let changed = false;
        const next = { ...prev };
        const now = Date.now();
        runningIds.forEach((id) => {
          const t = next[id];
          if (t && !t.isPaused) {
            const lastStartedAt = t.lastStartedAt || t.startTime || now;
            const elapsed = (Number(t.accumulatedSeconds) || 0) + Math.max(0, Math.floor((now - lastStartedAt) / 1000));
            next[id] = { ...t, seconds: elapsed };
            changed = true;
          }
        });
        return changed ? next : prev;
      });
    }, 1000);

    return () => clearInterval(interval);
  }, [isAdmin, timers]);

  const formatTimer = (totalSeconds = 0) => {
    const hrs = Math.floor(totalSeconds / 3600);
    const mins = Math.floor((totalSeconds % 3600) / 60);
    const secs = totalSeconds % 60;
    if (hrs > 0) {
      return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
    }
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  };

  const handleStartTimer = (item) => {
    if (!isAdmin) return;
    const itemId = item._id;
    const now = Date.now();

    setTimers((prev) => {
      const next = { ...prev };

      // If another timer is running, auto-pause it with its accumulated time preserved
      Object.keys(next).forEach((id) => {
        const t = next[id];
        if (id !== itemId && !t.isPaused) {
          const lastStarted = t.lastStartedAt || t.startTime || now;
          const currentTotal = (Number(t.accumulatedSeconds) || 0) + Math.max(0, Math.floor((now - lastStarted) / 1000));
          next[id] = {
            ...t,
            isPaused: true,
            accumulatedSeconds: currentTotal,
            seconds: currentTotal,
            lastStartedAt: null,
          };
          toast.info(`Paused "${t.taskName}" at ${formatTimer(currentTotal)}`);
        }
      });

      if (next[itemId]) {
        next[itemId] = {
          ...next[itemId],
          isPaused: false,
          lastStartedAt: now,
          item,
        };
      } else {
        next[itemId] = {
          id: itemId,
          startTime: now,
          lastStartedAt: now,
          accumulatedSeconds: 0,
          seconds: 0,
          isPaused: false,
          taskName: item.taskName,
          projectName: item.projectId?.projectName || 'Project',
          employeeName: item.employeeId?.name || 'Employee',
          item,
        };
      }

      setActiveTimerId(itemId);
      saveTimersToStorage(next, itemId);
      return next;
    });

    toast.success(`Verification timer started for "${item.taskName}"`);
  };

  const handlePauseTimer = (e, targetItemId = null) => {
    if (e && e.stopPropagation) e.stopPropagation();
    if (!isAdmin) return;
    const now = Date.now();

    const idToPause = targetItemId || activeTimerId || Object.keys(timers).find((id) => !timers[id]?.isPaused);
    if (!idToPause || !timers[idToPause]) return;

    setTimers((prev) => {
      const t = prev[idToPause];
      if (!t) return prev;
      const lastStartedAt = t.lastStartedAt || t.startTime || now;
      const currentTotal = (Number(t.accumulatedSeconds) || 0) + Math.max(0, Math.floor((now - lastStartedAt) / 1000));

      const updated = {
        ...t,
        isPaused: true,
        accumulatedSeconds: currentTotal,
        seconds: currentTotal,
        lastStartedAt: null,
      };

      const next = { ...prev, [idToPause]: updated };
      saveTimersToStorage(next, null);
      toast.info(`Timer paused for "${t.taskName}" at ${formatTimer(currentTotal)}`);
      return next;
    });

    if (activeTimerId === idToPause) {
      setActiveTimerId(null);
    }
  };

  const handleResumeTimer = (e, targetItemId = null) => {
    if (e && e.stopPropagation) e.stopPropagation();
    if (!isAdmin) return;
    const now = Date.now();

    const idToResume = targetItemId || activeTimerId || Object.keys(timers).find((id) => timers[id]?.isPaused);
    if (!idToResume || !timers[idToResume]) return;

    setTimers((prev) => {
      const next = { ...prev };

      // Auto-pause any currently running timer
      Object.keys(next).forEach((id) => {
        const t = next[id];
        if (id !== idToResume && !t.isPaused) {
          const lastStarted = t.lastStartedAt || t.startTime || now;
          const currentTotal = (Number(t.accumulatedSeconds) || 0) + Math.max(0, Math.floor((now - lastStarted) / 1000));
          next[id] = {
            ...t,
            isPaused: true,
            accumulatedSeconds: currentTotal,
            seconds: currentTotal,
            lastStartedAt: null,
          };
          toast.info(`Paused "${t.taskName}" at ${formatTimer(currentTotal)}`);
        }
      });

      const t = next[idToResume];
      next[idToResume] = {
        ...t,
        isPaused: false,
        lastStartedAt: now,
      };

      setActiveTimerId(idToResume);
      saveTimersToStorage(next, idToResume);
      toast.success(`Timer resumed for "${t.taskName}"`);
      return next;
    });
  };

  const handleStopClick = (item) => {
    if (!isAdmin || !item) return;
    const itemId = item._id;
    let currentSeconds = 0;

    const timer = timers[itemId];
    if (timer) {
      if (timer.isPaused) {
        currentSeconds = Number(timer.accumulatedSeconds) || Number(timer.seconds) || 0;
      } else {
        const lastStartedAt = timer.lastStartedAt || timer.startTime || Date.now();
        currentSeconds = (Number(timer.accumulatedSeconds) || 0) + Math.max(0, Math.floor((Date.now() - lastStartedAt) / 1000));
      }
    }

    setVerificationModal({
      isOpen: true,
      item,
      seconds: currentSeconds,
    });
  };

  const handleVerificationYes = async () => {
    if (!verificationModal?.item) return;
    const item = verificationModal.item;

    const formattedTime = formatTimer(verificationModal.seconds || 0);

    try {
      const res = await markTaskSubmissionAsRead(item._id, true, {
        verificationTime: formattedTime,
        verificationSeconds: verificationModal.seconds || 0
      });
      if (res && res.success) {
        toast.success(`Task "${item.taskName}" verified (${formattedTime}) and marked as completed!`);
        if (filterTab === 'unread') {
          setSubmissions((prev) => prev.filter((sub) => sub._id !== item._id));
        } else {
          setSubmissions((prev) =>
            prev.map((sub) =>
              sub._id === item._id
                ? {
                  ...sub,
                  isRead: true,
                  status: 'Completed',
                  verificationTime: formattedTime,
                  verificationSeconds: verificationModal.seconds || 0
                }
                : sub
            )
          );
        }
        if (res.unreadCount !== undefined) {
          setUnreadCount(res.unreadCount);
        }
        if (submissions.length === 1 && currentPage > 1) {
          setCurrentPage((prev) => prev - 1);
        } else {
          fetchSubmissions();
        }
      } else {
        toast.error('Failed to mark task as completed');
      }
    } catch (error) {
      console.error('Error completing task:', error);
      toast.error('Failed to complete task');
    } finally {
      removeTimer(item._id);
      setVerificationModal(null);
    }
  };

  const handleVerificationNo = async () => {
    if (!verificationModal?.item) return;
    const item = verificationModal.item;
    const formattedTime = formatTimer(verificationModal.seconds || 0);
    const seconds = verificationModal.seconds || 0;

    try {
      const res = await markTaskSubmissionAsRead(item._id, true, {
        verificationTime: formattedTime,
        verificationSeconds: seconds
      });
      if (res && res.success) {
        toast.success(`Verification time (${formattedTime}) saved & marked as read`);
        if (filterTab === 'unread') {
          setSubmissions((prev) => prev.filter((sub) => sub._id !== item._id));
        }
        if (res.unreadCount !== undefined) {
          setUnreadCount(res.unreadCount);
        }
        if (submissions.length === 1 && currentPage > 1) {
          setCurrentPage((prev) => prev - 1);
        } else {
          fetchSubmissions();
        }
      }
    } catch (error) {
      console.error('Error saving verification time on No:', error);
    } finally {
      removeTimer(item._id);
      setVerificationModal(null);
    }

    const isCoordTask = Boolean(
      item.coordinatorTaskId ||
      item.taskType === 'CoordinatorTask' ||
      item.customProjectName === 'Coordinator Task'
    );

    if (isCoordTask) {
      toast.info('Navigating to Coordinator Tasks...');
      if (isAdmin) {
        navigate('/admin/coordinator-tasks');
      } else {
        navigate('/employees/coordinator-work');
      }
      return;
    }

    const projId = item.projectId?._id || item.projectId;
    const modId = item.moduleId?._id || item.moduleId;
    const subModId = item.subModuleId?._id || item.subModuleId;

    toast.info('Navigating to task page to add new task...');

    if (projId && modId && subModId) {
      navigate(`/admin/projects/${projId}/modules/${modId}/submodules/${subModId}/tasks`, {
        state: {
          autoOpenAddTask: true,
          fromUpdatedLink: true,
          referenceTaskName: item.taskName,
          initialTaskName: `New: ${item.taskName || ''}`
        }
      });
    } else if (projId && modId) {
      navigate(`/admin/projects/${projId}/modules/${modId}`);
    } else if (projId) {
      navigate(`/admin/projects/${projId}`);
    } else {
      navigate(`/admin/projects`);
    }
  };

  const handleVerificationCancel = () => {
    setVerificationModal(null);
  };

  const handleNavigateToProject = (itemOrProjId) => {
    if (!itemOrProjId) return;
    if (
      typeof itemOrProjId === 'object' &&
      (itemOrProjId.coordinatorTaskId ||
        itemOrProjId.taskType === 'CoordinatorTask' ||
        itemOrProjId.customProjectName === 'Coordinator Task')
    ) {
      if (isAdmin) {
        navigate('/admin/coordinator-tasks');
      } else {
        navigate('/employees/coordinator-work');
      }
      return;
    }
    const projId = typeof itemOrProjId === 'string' ? itemOrProjId : (itemOrProjId?._id || itemOrProjId);
    if (!projId) return;
    if (isAdmin) {
      navigate(`/admin/projects/${projId}`);
    } else {
      navigate(`/employees/my-project/${projId}`);
    }
  };

  const handleNavigateToTask = async (item) => {
    if (
      item.coordinatorTaskId ||
      item.taskType === 'CoordinatorTask' ||
      item.customProjectName === 'Coordinator Task'
    ) {
      if (isAdmin) {
        navigate('/admin/coordinator-tasks');
      } else {
        navigate('/employees/coordinator-work');
      }
      return;
    }

    const projId = item.projectId?._id || item.projectId;
    let modId = item.moduleId?._id || item.moduleId;
    let subModId = item.subModuleId?._id || item.subModuleId;
    const taskId = item.taskId;
    const taskName = item.taskName;

    if (!projId) {
      toast.info('No project linked to this task submission');
      if (isAdmin) {
        navigate('/admin/coordinator-tasks');
      } else {
        navigate('/employees/coordinator-work');
      }
      return;
    }

    // If moduleId or subModuleId are not directly saved, search hierarchy in project
    if (!modId || !subModId) {
      try {
        const res = await getProjectById(projId);
        if (res && res.success && res.project) {
          const project = mapProjectToFrontend(res.project);
          if (project.modules) {
            for (const m of project.modules) {
              if (m.submodules) {
                for (const s of m.submodules) {
                  const match = (s.tasks || []).find(
                    (t) =>
                      (taskId && String(t.id || t._id || t.taskId) === String(taskId)) ||
                      (taskName && t.name?.trim().toLowerCase() === taskName.trim().toLowerCase())
                  );
                  if (match) {
                    modId = m.id;
                    subModId = s.id;
                    break;
                  }
                }
                if (subModId) break;
              }
            }
          }
        }
      } catch (err) {
        console.error('Error looking up task module/submodule:', err);
      }
    }

    if (isAdmin) {
      if (projId && modId && subModId) {
        navigate(`/admin/projects/${projId}/modules/${modId}/submodules/${subModId}/tasks`, {
          state: {
            highlightTaskId: taskId,
            targetTaskName: taskName,
            fromUpdatedLink: true
          }
        });
      } else if (projId && modId) {
        navigate(`/admin/projects/${projId}/modules/${modId}`);
      } else if (projId) {
        navigate(`/admin/projects/${projId}`);
      } else {
        navigate('/admin/projects');
      }
    } else {
      // Employee navigation
      if (projId && modId && subModId) {
        navigate(`/employees/my-project/${projId}/my-work/${modId}/submodules/${subModId}/tasks`, {
          state: {
            highlightTaskId: taskId,
            targetTaskName: taskName,
            fromUpdatedLink: true
          }
        });
      } else if (projId) {
        navigate(`/employees/my-project/${projId}`);
      } else {
        navigate('/employees/my-project');
      }
    }
  };

  const fetchSubmissions = async () => {
    try {
      setLoading(true);
      const params = {
        page: currentPage,
        limit: PAGE_SIZE,
        search: debouncedSearch,
        isRead: filterTab === 'all' ? undefined : (filterTab === 'read' ? 'true' : 'false')
      };

      if (filterTab === 'read') {
        params.dateFilter = readDateFilter;
        if (readDateFilter === 'custom') {
          if (customStartDate) params.startDate = customStartDate;
          if (customEndDate) params.endDate = customEndDate;
        }
      }

      const res = await getTaskSubmissions(params);
      if (res && res.success) {
        setSubmissions(res.data || []);
        setTotalPages(res.pagination?.totalPages || 1);
        setTotalSubmissions(res.pagination?.totalSubmissions ?? res.pagination?.total ?? (res.data || []).length);
        if (res.unreadCount !== undefined) {
          setUnreadCount(res.unreadCount);
        }
        if (res.totalVerificationSeconds !== undefined) {
          setTotalVerificationTimeSec(res.totalVerificationSeconds);
        }
      }
    } catch (error) {
      console.error('Fetch task submissions error:', error);
      toast.error('Failed to load task submissions');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchSubmissions();
  }, [
    currentPage,
    filterTab,
    readDateFilter,
    customStartDate,
    customEndDate,
    debouncedSearch,
    user?._id || user?.id,
    isAdmin
  ]);

  const handleToggleRead = async (id, currentIsRead) => {
    if (!canEdit) return;
    try {
      const newStatus = !currentIsRead;
      const res = await markTaskSubmissionAsRead(id, newStatus);
      if (res && res.success) {
        removeTimer(id);
        toast.success(newStatus ? 'Marked as read' : 'Marked as unread');
        if (filterTab !== 'all') {
          setSubmissions((prev) => prev.filter((sub) => sub._id !== id));
        }
        if (res.unreadCount !== undefined) {
          setUnreadCount(res.unreadCount);
        }
        if (submissions.length === 1 && currentPage > 1) {
          setCurrentPage((prev) => prev - 1);
        } else {
          fetchSubmissions();
        }
      }
    } catch (error) {
      console.error('Toggle read error:', error);
      toast.error('Failed to update status');
    }
  };

  // Reset selection on page, tab, or search changes
  useEffect(() => {
    setSelectedIds(new Set());
  }, [currentPage, filterTab, readDateFilter, customStartDate, customEndDate, debouncedSearch]);

  const handleToggleSelect = (id) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  const handleBulkDelete = async () => {
    if (!canDelete || selectedIds.size === 0) return;
    const count = selectedIds.size;
    const isConfirmed = await confirm({
      title: `Delete ${count} Task Submission${count > 1 ? 's' : ''}`,
      message: `Are you sure you want to delete ${count} selected task submission${count > 1 ? 's' : ''}? This action cannot be undone.`,
      confirmText: `Delete (${count})`,
      cancelText: 'Cancel',
      type: 'danger'
    });

    if (!isConfirmed) return;

    try {
      setIsDeletingBulk(true);
      const idsToDelete = Array.from(selectedIds);
      const res = await deleteMultipleTaskSubmissions(idsToDelete);
      if (res && res.success) {
        idsToDelete.forEach((id) => removeTimer(id));
        toast.success(res.message || `${count} submission(s) deleted successfully`);
        setSelectedIds(new Set());
        if (res.unreadCount !== undefined) {
          setUnreadCount(res.unreadCount);
        }
        if (submissions.length <= count && currentPage > 1) {
          setCurrentPage((prev) => prev - 1);
        } else {
          fetchSubmissions();
        }
      } else {
        toast.error(res?.message || 'Failed to delete selected submissions');
      }
    } catch (error) {
      console.error('Bulk delete submissions error:', error);
      toast.error('Failed to delete selected submissions');
    } finally {
      setIsDeletingBulk(false);
    }
  };

  const handleDelete = async (id, taskName) => {
    if (!canDelete) return;
    const isConfirmed = await confirm({
      title: 'Delete Task Submission',
      message: `Are you sure you want to delete the submission for "${taskName}"? This action cannot be undone.`,
      confirmText: 'Delete',
      cancelText: 'Cancel',
      type: 'danger'
    });

    if (!isConfirmed) return;

    try {
      const res = await deleteTaskSubmission(id);
      if (res && res.success) {
        removeTimer(id);
        setSelectedIds((prev) => {
          const next = new Set(prev);
          next.delete(id);
          return next;
        });
        toast.success('Task submission deleted successfully');
        setSubmissions((prev) => prev.filter((sub) => sub._id !== id));
        if (res.unreadCount !== undefined) {
          setUnreadCount(res.unreadCount);
        }
        if (submissions.length === 1 && currentPage > 1) {
          setCurrentPage((prev) => prev - 1);
        } else {
          fetchSubmissions();
        }
      }
    } catch (error) {
      console.error('Delete submission error:', error);
      toast.error('Failed to delete submission');
    }
  };

  const parseTimeToSeconds = (timeStr) => {
    if (!timeStr) return 0;
    const parts = String(timeStr).trim().split(':').map(Number);
    if (parts.some(isNaN)) return 0;
    if (parts.length === 3) {
      return parts[0] * 3600 + parts[1] * 60 + parts[2];
    }
    if (parts.length === 2) {
      return parts[0] * 60 + parts[1];
    }
    return 0;
  };

  const formatTotalTime = (totalSec = 0) => {
    const hrs = Math.floor(totalSec / 3600);
    const mins = Math.floor((totalSec % 3600) / 60);
    const secs = totalSec % 60;
    if (hrs > 0) {
      return `${hrs}h ${mins}m ${secs}s`;
    }
    if (mins > 0) {
      return `${mins}m ${secs}s`;
    }
    return `${secs}s`;
  };

  const totalVerificationSeconds = totalVerificationTimeSec;

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Header section */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-headline-lg font-headline-lg text-on-surface">
              Updated Link
            </h2>
            {isAdmin && (
              <FrequentlyAccessedStar
                name="Updated Link"
                path="/admin/updated-link"
                icon="link"
                size={22}
              />
            )}
          </div>
          <p className="text-body-md text-on-surface-variant mt-1">
            {isAdmin
              ? 'View completed task links submitted by employees requiring link verification.'
              : 'View completed task links you have submitted and track verification status.'}
          </p>
        </div>
        <button
          onClick={fetchSubmissions}
          className="px-6 py-2.5 bg-primary text-white rounded-lg font-bold text-label-md shadow-lg shadow-primary/20 hover:scale-[1.02] active:scale-[0.98] transition-all cursor-pointer flex items-center gap-2"
        >
          <Icon name="refresh" size={18} />
          Refresh
        </button>
      </div>

      {/* Search and Filters bar */}
      <div className="flex flex-col lg:flex-row justify-between items-stretch lg:items-center gap-4">
        {/* Search Bar - Shown FIRST on the left */}
        <div className="relative w-full lg:w-[360px] flex-shrink-0">
          <Icon
            name="search"
            size={20}
            className="absolute left-3 top-1/2 -translate-y-1/2 text-on-surface-variant pointer-events-none"
          />
          <input
            type="text"
            placeholder={isAdmin ? "Search by Employee, Project, Client, Task, Link..." : "Search by Project, Client, Task, Link..."}
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full h-11 bg-surface-container-low border border-outline-variant/30 rounded-lg pl-11 pr-10 text-sm text-on-surface placeholder:text-on-surface-variant/70 focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent transition-all"
          />
          {searchTerm && (
            <button
              type="button"
              onClick={() => {
                setSearchTerm('');
                setDebouncedSearch('');
                setCurrentPage(1);
              }}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-on-surface-variant hover:text-on-surface cursor-pointer"
            >
              <Icon name="close" size={18} />
            </button>
          )}
        </div>

        {/* Filter Tabs - Shown SECOND on the right (Order: Unread, Read, All) */}
        <div className="flex items-center gap-2 overflow-x-auto pb-1 lg:pb-0">
          <button
            onClick={() => {
              setFilterTab('unread');
              setCurrentPage(1);
            }}
            className={`px-4 py-2 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
              filterTab === 'unread'
                ? 'bg-primary text-white shadow-sm'
                : 'bg-surface-container-low border border-outline-variant/30 text-on-surface-variant hover:text-on-surface'
              }`}
          >
            {isAdmin ? 'Unread' : 'Pending Verification'}
            {unreadCount > 0 && (
              <span className="px-1.5 py-0.5 bg-amber-500 text-white text-[10px] font-bold rounded-full">
                {unreadCount}
              </span>
            )}
          </button>

          <button
            onClick={() => {
              setFilterTab('read');
              setReadDateFilter('all');
              setCustomStartDate('');
              setCustomEndDate('');
              setCurrentPage(1);
            }}
            className={`px-4 py-2 rounded-lg text-xs font-bold transition-all cursor-pointer ${
              filterTab === 'read'
                ? 'bg-primary text-white shadow-sm'
                : 'bg-surface-container-low border border-outline-variant/30 text-on-surface-variant hover:text-on-surface'
              }`}
          >
            {isAdmin ? 'Read' : 'Verified'}
          </button>

          <button
            onClick={() => {
              setFilterTab('all');
              setCurrentPage(1);
            }}
            className={`px-4 py-2 rounded-lg text-xs font-bold transition-all cursor-pointer ${
              filterTab === 'all'
                ? 'bg-primary text-white shadow-sm'
                : 'bg-surface-container-low border border-outline-variant/30 text-on-surface-variant hover:text-on-surface'
              }`}
          >
            All
          </button>

          {selectedIds.size > 0 && (
            <div className="flex items-center gap-1.5 ml-auto animate-fade-in">
              <button
                type="button"
                onClick={handleBulkDelete}
                disabled={isDeletingBulk}
                className="px-3.5 py-2 bg-rose-600 hover:bg-rose-700 disabled:bg-rose-300 text-white rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 shadow-sm hover:scale-[1.02] active:scale-[0.98]"
                title={`Delete ${selectedIds.size} selected submission${selectedIds.size > 1 ? 's' : ''}`}
              >
                <Icon name="delete" size={14} />
                <span>{isDeletingBulk ? 'Deleting...' : `Delete (${selectedIds.size})`}</span>
              </button>
              <button
                type="button"
                onClick={() => setSelectedIds(new Set())}
                className="px-2 py-1 text-xs font-semibold text-slate-500 hover:text-slate-800 underline cursor-pointer"
                title="Deselect all"
              >
                Clear
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Date Filter Bar - Shown when on 'Read' tab */}
      {filterTab === 'read' && (
        <div className="flex flex-wrap items-center justify-between gap-3 bg-surface-container-low/60 border border-outline-variant/30 rounded-xl px-4 py-3 animate-fade-in shadow-2xs">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setReadDateFilter('all');
                setCustomStartDate('');
                setCustomEndDate('');
                setCurrentPage(1);
              }}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${readDateFilter === 'all'
                  ? 'bg-primary text-white shadow-xs'
                  : 'bg-white border border-outline-variant/30 text-on-surface-variant hover:text-on-surface hover:bg-surface-container-lowest'
                }`}
            >
              <span>All Dates</span>
              {readDateFilter === 'all' && (
                <span className="w-1.5 h-1.5 rounded-full bg-white"></span>
              )}
            </button>

            <button
              type="button"
              onClick={() => {
                setReadDateFilter('today');
                setCustomStartDate('');
                setCustomEndDate('');
                setCurrentPage(1);
              }}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${readDateFilter === 'today'
                  ? 'bg-primary text-white shadow-xs'
                  : 'bg-white border border-outline-variant/30 text-on-surface-variant hover:text-on-surface hover:bg-surface-container-lowest'
                }`}
            >
              <span>Today</span>
              {readDateFilter === 'today' && (
                <span className="w-1.5 h-1.5 rounded-full bg-white"></span>
              )}
            </button>

            {/* Custom Date Range */}
            <div className="flex items-center gap-2 bg-white border border-outline-variant/30 rounded-lg px-3 py-1.5">
              <span className="text-xs font-semibold text-on-surface-variant">From:</span>
              <input
                type="date"
                value={customStartDate}
                onChange={(e) => {
                  setCustomStartDate(e.target.value);
                  setReadDateFilter('custom');
                  setCurrentPage(1);
                }}
                className="text-xs font-semibold text-on-surface bg-transparent focus:outline-none cursor-pointer"
              />
              <span className="text-xs font-semibold text-on-surface-variant mx-0.5">To:</span>
              <input
                type="date"
                value={customEndDate}
                onChange={(e) => {
                  setCustomEndDate(e.target.value);
                  setReadDateFilter('custom');
                  setCurrentPage(1);
                }}
                className="text-xs font-semibold text-on-surface bg-transparent focus:outline-none cursor-pointer"
              />
              {(customStartDate || customEndDate || readDateFilter === 'custom') && (
                <button
                  type="button"
                  onClick={() => {
                    setCustomStartDate('');
                    setCustomEndDate('');
                    setReadDateFilter('all');
                    setCurrentPage(1);
                  }}
                  className="p-1 text-on-surface-variant hover:text-error rounded transition-colors cursor-pointer ml-1"
                  title="Reset to All Dates"
                >
                  <Icon name="close" size={14} />
                </button>
              )}
            </div>
          </div>

          {/* Quick Active Filter Status Badge & Total Time */}
          <div className="text-xs text-on-surface-variant font-medium flex flex-wrap items-center gap-2">
            <span className="px-2.5 py-0.5 bg-primary/10 text-primary font-bold rounded-md">
              {readDateFilter === 'today'
                ? `Today (${new Date().toLocaleDateString('en-GB')})`
                : readDateFilter === 'custom' && (customStartDate || customEndDate)
                  ? `${customStartDate || 'Any'} to ${customEndDate || 'Any'}`
                  : 'All Recorded Dates'}
            </span>

            {isAdmin && (
              <div className="flex items-center gap-1.5 px-3 py-1 bg-emerald-50 border border-emerald-300 text-emerald-800 font-bold rounded-lg shadow-2xs">
                <Icon name="timer" size={15} className="text-emerald-700" />
                <span>Total Time:</span>
                <span className="font-mono text-emerald-900 tracking-wide text-xs">
                  {formatTimer(totalVerificationSeconds)}
                </span>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Task Submissions Table */}
      <div className="bg-white rounded-2xl shadow-xs border border-slate-200/80 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[960px]">
            <thead>
              <tr className="bg-slate-50/90 border-b border-slate-200/80 text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                <th className="py-3.5 px-3 w-10 text-center">
                  {selectedIds.size > 0 ? (
                    <button
                      type="button"
                      onClick={handleBulkDelete}
                      disabled={isDeletingBulk}
                      className="p-1 bg-rose-600 hover:bg-rose-700 disabled:bg-rose-300 text-white rounded-md inline-flex items-center justify-center shadow-xs cursor-pointer transition-colors"
                      title={`Delete ${selectedIds.size} selected submission${selectedIds.size > 1 ? 's' : ''}`}
                    >
                      <Icon name="delete" size={14} />
                    </button>
                  ) : (
                    <span className="text-[10px] text-slate-400 font-bold">#</span>
                  )}
                </th>
                {isAdmin && (
                  <th className="py-3.5 px-4 w-[180px]">
                    Employee
                  </th>
                )}
                <th className="py-3.5 px-4 w-[170px]">
                  Project
                </th>
                <th className="py-3.5 px-4 w-[190px]">
                  Task
                </th>
                <th className="py-3.5 px-4 w-[150px] text-center">
                  Description
                </th>
                <th className="py-3.5 px-4 w-[230px]">
                  Submitted Link(s)
                </th>
                <th className="py-3.5 px-4 w-[125px]">
                  Date
                </th>
                <th className="py-3.5 px-4 text-center w-[220px]">
                  {isAdmin ? 'Actions' : 'Status'}
                </th>
              </tr>
            </thead>

            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <TableLoader
                  colSpan={isAdmin ? 8 : 7}
                  message="Loading task submissions..."
                  subMessage="Fetching submitted project links and developer updates."
                  icon="link"
                />
              ) : submissions.length > 0 ? (
                submissions.map((item) => {
                  const empName = item.employeeId?.name || 'Employee';
                  const isCoordTask = Boolean(
                    item.coordinatorTaskId ||
                    item.taskType === 'CoordinatorTask' ||
                    item.customProjectName === 'Coordinator Task'
                  );
                  const projName = isCoordTask
                    ? 'Coordinator Task'
                    : (item.projectId?.projectName || item.customProjectName || 'Project');
                  const projId = item.projectId?._id || item.projectId;
                  const submittedDate = item.createdAt ? formatDisplayDate(item.createdAt) : '—';
                  const isSelected = selectedIds.has(item._id);

                  return (
                    <tr
                      key={item._id}
                      className={`transition-colors duration-150 group ${
                        isSelected ? 'bg-indigo-50/50 hover:bg-indigo-50/70' : 'hover:bg-slate-50/70'
                      }`}
                    >
                      <td className="py-3.5 px-3 text-center" onClick={(e) => e.stopPropagation()}>
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => handleToggleSelect(item._id)}
                          className="w-4 h-4 rounded border-slate-300 text-primary focus:ring-primary/30 cursor-pointer accent-primary align-middle"
                          title="Select submission"
                        />
                      </td>
                      {isAdmin && (
                        <td className="py-3.5 px-4">
                          {(() => {
                            const empId = item.employeeId?._id || item.employeeId?.id || (typeof item.employeeId === 'string' ? item.employeeId : null);

                            const content = (
                              <div className="min-w-0">
                                <span className="font-semibold text-slate-800 text-xs block truncate group-hover:text-primary transition-colors">
                                  {empName}
                                </span>
                                {item.employeeId?.designation && (
                                  <span className="text-[10px] text-slate-400 block truncate">
                                    {item.employeeId.designation}
                                  </span>
                                )}
                              </div>
                            );

                            return empId ? (
                              <a
                                href={`/admin/employees/${empId}`}
                                onClick={(e) => {
                                  if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
                                  e.preventDefault();
                                  navigate(`/admin/employees/${empId}`);
                                }}
                                className="cursor-pointer block"
                                title={`View ${empName}'s profile`}
                              >
                                {content}
                              </a>
                            ) : content;
                          })()}
                        </td>
                      )}
                      <td className="py-3.5 px-4">
                        {isCoordTask ? (
                          <button
                            type="button"
                            onClick={() => {
                              if (isAdmin) {
                                navigate('/admin/coordinator-tasks');
                              } else {
                                navigate('/employees/coordinator-work');
                              }
                            }}
                            className="text-left font-semibold text-xs text-purple-700 hover:text-purple-900 cursor-pointer transition-colors inline-flex items-center gap-1.5"
                            title="View Coordinator Tasks"
                          >
                            <span className="w-6 h-6 rounded-md bg-purple-50 text-purple-600 border border-purple-200/60 flex items-center justify-center flex-shrink-0">
                              <Icon name="assignment" size={13} />
                            </span>
                            <span className="truncate max-w-[130px]">Coordinator Task</span>
                          </button>
                        ) : projId ? (
                          <button
                            type="button"
                            onClick={() => handleNavigateToProject(projId)}
                            className="text-left font-semibold text-xs text-slate-800 hover:text-primary cursor-pointer transition-colors inline-flex items-center gap-2 group/proj max-w-[155px]"
                            title={`View Project: ${projName}`}
                          >
                            <span className="w-6 h-6 rounded-md bg-slate-100 group-hover/proj:bg-primary/10 group-hover/proj:text-primary text-slate-500 border border-slate-200/60 flex items-center justify-center flex-shrink-0 transition-colors">
                              <Icon name="folder" size={13} />
                            </span>
                            <span className="truncate">{projName}</span>
                          </button>
                        ) : (
                          <span className="text-xs font-semibold text-slate-700 truncate block">{projName}</span>
                        )}
                      </td>
                      <td className="py-3.5 px-4">
                        {item.groupedTasks && item.groupedTasks.length > 1 ? (
                          <div className="space-y-1.5 max-w-[210px]">
                            <span className="px-2 py-0.5 bg-indigo-50 border border-indigo-200/70 text-indigo-700 text-[10px] font-bold rounded-md inline-flex items-center gap-1 shadow-2xs">
                              <Icon name="link" size={11} />
                              {item.groupedTasks.length} Linked Tasks
                            </span>
                            <div className="space-y-1">
                              {item.groupedTasks.map((gt, gIdx) => (
                                <button
                                  key={gIdx}
                                  type="button"
                                  onClick={() => handleNavigateToTask({ ...item, taskId: gt.taskId, taskName: gt.taskName })}
                                  className="group/t flex items-center gap-1.5 text-xs font-medium text-slate-700 hover:text-primary cursor-pointer transition-colors w-full text-left"
                                  title={`View task: ${gt.taskName}`}
                                >
                                  <span className="w-1.5 h-1.5 rounded-full bg-slate-400 group-hover/t:bg-primary flex-shrink-0"></span>
                                  <span className="truncate flex-1">{gt.taskName}</span>
                                  <Icon name="open_in_new" size={11} className="text-slate-400 group-hover/t:text-primary flex-shrink-0 opacity-0 group-hover/t:opacity-100 transition-opacity" />
                                </button>
                              ))}
                            </div>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleNavigateToTask(item)}
                            className="group/t text-left inline-flex items-center gap-1.5 text-xs font-semibold text-slate-800 hover:text-primary cursor-pointer transition-colors max-w-[190px]"
                            title="Click to view this task page"
                          >
                            <span className="break-words line-clamp-2 leading-snug">{item.taskName || '—'}</span>
                            <Icon
                              name="open_in_new"
                              size={12}
                              className="text-slate-400 group-hover/t:text-primary flex-shrink-0 transition-transform group-hover/t:translate-x-0.5"
                            />
                          </button>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-center">
                        {(() => {
                          const cleanDesc = stripHtmlTags(item.taskDescription);
                          const hasDesc = Boolean(item.linkDescription?.trim() || cleanDesc?.trim());

                          if (!hasDesc) {
                            return <span className="text-xs text-slate-300 font-medium">—</span>;
                          }

                          return (
                            <button
                              type="button"
                              onClick={() => handleOpenDescriptionModal(item)}
                              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 bg-slate-50 hover:bg-indigo-50 text-slate-700 hover:text-indigo-600 border border-slate-200/80 hover:border-indigo-300 rounded-lg text-xs font-semibold transition-all cursor-pointer shadow-2xs hover:scale-[1.03] active:scale-[0.98] group/desc"
                              title="Click to view full description"
                            >
                              <Icon name="description" size={15} className="text-slate-400 group-hover/desc:text-indigo-600 transition-colors flex-shrink-0" />
                              <span>View</span>
                              {item.linkDescription && (
                                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 flex-shrink-0" title="Has link description" />
                              )}
                            </button>
                          );
                        })()}
                      </td>
                      <td className="py-3.5 px-4">
                        {item.completionLink ? (() => {
                          const links = parseLinks(item.completionLink);
                          return (
                            <div className="flex flex-col gap-1.5">
                              {links.map((linkObj, idx) => {
                                const clientInfo = resolveClientDetails(item);
                                const waHref = getWhatsAppUrl(item, linkObj, clientInfo);

                                return (
                                  <div
                                    key={idx}
                                    className="inline-flex items-center bg-slate-50 hover:bg-slate-100/90 border border-slate-200/80 rounded-lg p-0.5 transition-all shadow-2xs group/link w-fit max-w-[230px]"
                                  >
                                    <a
                                      href={linkObj.href}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-slate-700 hover:text-primary transition-colors min-w-0"
                                      title={linkObj.url}
                                    >
                                      <Icon name="link" size={13} className="text-slate-400 group-hover/link:text-primary flex-shrink-0" />
                                      <span className="truncate font-mono text-[11px]">{linkObj.url}</span>
                                      <Icon name="open_in_new" size={11} className="text-slate-400 group-hover/link:text-primary flex-shrink-0" />
                                    </a>

                                    {isAdmin && (
                                      <div className="flex items-center border-l border-slate-200 pl-1 pr-0.5 gap-0.5 flex-shrink-0">
                                        <button
                                          type="button"
                                          onClick={() => handleOpenClientModal(item, linkObj.href || linkObj.url)}
                                          className="p-1 text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 rounded-md transition-colors cursor-pointer"
                                          title="Send Email with link"
                                        >
                                          <Icon name="mail" size={13} />
                                        </button>
                                        <a
                                          href={waHref}
                                          target="_blank"
                                          rel="noopener noreferrer"
                                          className="p-1 text-slate-400 hover:text-emerald-600 hover:bg-emerald-50 rounded-md transition-colors cursor-pointer"
                                          title="Send WhatsApp update"
                                        >
                                          <Icon name="whatsapp" size={13} />
                                        </a>
                                      </div>
                                    )}
                                  </div>
                                );
                              })}
                            </div>
                          );
                        })() : (
                          <span className="text-xs text-slate-300 font-medium">—</span>
                        )}
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        {item.createdAt ? (() => {
                          const dateObj = new Date(item.createdAt);
                          if (isNaN(dateObj.getTime())) {
                            return <span className="text-xs font-medium text-slate-600">{submittedDate}</span>;
                          }
                          const d = String(dateObj.getDate()).padStart(2, "0");
                          const m = String(dateObj.getMonth() + 1).padStart(2, "0");
                          const y = dateObj.getFullYear();
                          let hours = dateObj.getHours();
                          const minutes = String(dateObj.getMinutes()).padStart(2, "0");
                          const ampm = hours >= 12 ? "PM" : "AM";
                          hours = hours % 12 || 12;
                          const formattedTime = `${String(hours).padStart(2, "0")}:${minutes} ${ampm}`;

                          return (
                            <div className="flex flex-col text-xs leading-tight">
                              <span className="font-semibold text-slate-700 tracking-tight">{`${d}-${m}-${y}`}</span>
                              <span className="text-[10px] text-slate-400 font-medium mt-0.5">{formattedTime}</span>
                            </div>
                          );
                        })() : (
                          <span className="text-xs text-slate-300 font-medium">—</span>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-center whitespace-nowrap">
                        {isAdmin ? (
                          <div className="flex items-center justify-center gap-1.5 flex-nowrap">
                            {/* Saved Verification Time Badge */}
                            {item.verificationTime && (
                              <span
                                className="inline-flex items-center gap-1 px-2.5 py-1 bg-emerald-50 text-emerald-700 border border-emerald-200/80 rounded-lg text-xs font-bold font-mono shadow-2xs"
                                title={`Verification Duration: ${item.verificationTime}`}
                              >
                                <Icon name="timer" size={13} className="text-emerald-600 flex-shrink-0" />
                                <span>{item.verificationTime}</span>
                              </span>
                            )}

                            {/* Verification Timer Start / Running / Paused Button */}
                            {canEdit && !item.isRead && (() => {
                              const itemTimer = timers[item._id];
                              if (itemTimer) {
                                if (itemTimer.isPaused) {
                                  return (
                                    <div className="inline-flex items-center gap-1">
                                      <button
                                        type="button"
                                        onClick={(e) => handleResumeTimer(e, item._id)}
                                        className="px-2.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center gap-1 shadow-xs hover:scale-[1.02] active:scale-[0.98]"
                                        title="Resume verification timer"
                                      >
                                        <Icon name="play_arrow" size={14} />
                                        <span>Resume</span>
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => handleStopClick(item)}
                                        className="px-2.5 py-1.5 bg-amber-500 hover:bg-amber-600 text-white rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center gap-1 shadow-xs hover:scale-[1.02] active:scale-[0.98]"
                                        title="Click to verify task completion"
                                      >
                                        <Icon name="timer" size={14} />
                                        <span>{formatTimer(itemTimer.seconds)} • Finish</span>
                                      </button>
                                    </div>
                                  );
                                }
                                return (
                                  <div className="inline-flex items-center gap-1">
                                    <button
                                      type="button"
                                      onClick={(e) => handlePauseTimer(e, item._id)}
                                      className="px-2.5 py-1.5 bg-amber-100 hover:bg-amber-200 text-amber-900 border border-amber-300 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center gap-1 shadow-2xs hover:scale-[1.02] active:scale-[0.98]"
                                      title="Pause verification timer"
                                    >
                                      <Icon name="pause" size={14} className="text-amber-800" />
                                      <span>Pause</span>
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => handleStopClick(item)}
                                      className="px-2.5 py-1.5 bg-amber-500 hover:bg-amber-600 text-white rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center gap-1 shadow-xs ring-2 ring-amber-400/50 animate-pulse"
                                      title="Click to verify task completion"
                                    >
                                      <Icon name="timer" size={14} />
                                      <span>{formatTimer(itemTimer.seconds)} • Finish</span>
                                    </button>
                                  </div>
                                );
                              }
                              return (
                                <button
                                  type="button"
                                  onClick={() => handleStartTimer(item)}
                                  className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center gap-1 shadow-xs hover:scale-[1.02] active:scale-[0.98]"
                                  title="Start Task Verification Timer"
                                >
                                  <Icon name="play_arrow" size={14} />
                                  <span>Start</span>
                                </button>
                              );
                            })()}

                            {/* Existing Mark Read Button */}
                            {canEdit && !item.isRead && (
                              <button
                                onClick={() => handleToggleRead(item._id, item.isRead)}
                                className="px-2.5 py-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200/80 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center gap-1 shadow-2xs hover:scale-[1.02] active:scale-[0.98]"
                                title="Mark as Read"
                              >
                                <Icon name="check" size={14} />
                                <span>Read</span>
                              </button>
                            )}

                            {canDelete && (
                              <button
                                onClick={() => handleDelete(item._id, item.taskName)}
                                className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer flex items-center justify-center"
                                title="Delete submission"
                              >
                                <Icon name="delete" size={16} />
                              </button>
                            )}
                          </div>
                        ) : (
                          /* Employee Status Display */
                          <div className="flex items-center justify-center gap-2">
                            {item.isRead ? (
                              <span className="inline-flex items-center gap-1.5 px-3 py-1 bg-emerald-50 text-emerald-700 border border-emerald-200/80 rounded-full text-xs font-bold shadow-2xs">
                                <Icon name="check_circle" size={14} className="text-emerald-600" />
                                <span>Verified</span>
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1.5 px-3 py-1 bg-amber-50 text-amber-700 border border-amber-200/80 rounded-full text-xs font-bold shadow-2xs">
                                <Icon name="hourglass_empty" size={14} className="text-amber-600" />
                                <span>Under Review</span>
                              </span>
                            )}
                            {canDelete && (
                              <button
                                onClick={() => handleDelete(item._id, item.taskName)}
                                className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer flex items-center justify-center"
                                title="Delete submission"
                              >
                                <Icon name="delete" size={16} />
                              </button>
                            )}
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td
                    colSpan={isAdmin ? 8 : 7}
                    className="py-12 text-center text-sm text-on-surface-variant font-medium"
                  >
                    {filterTab === 'read' && readDateFilter === 'today' ? (
                      <div className="flex flex-col items-center justify-center gap-2 py-4">
                        <Icon name="calendar_today" size={32} className="text-slate-400" />
                        <p className="font-bold text-slate-700 text-sm">
                          No {isAdmin ? 'read' : 'verified'} task submissions found for Today ({new Date().toLocaleDateString('en-GB')}).
                        </p>
                        <p className="text-xs text-slate-500 max-w-[420px] text-center leading-relaxed">
                          Previous tasks are available under earlier dates. Choose a custom date range above or click below to view all.
                        </p>
                        <button
                          type="button"
                          onClick={() => {
                            setReadDateFilter('all');
                            setCurrentPage(1);
                          }}
                          className="mt-2 px-4 py-1.5 bg-primary text-white text-xs font-bold rounded-lg shadow-xs hover:brightness-110 transition-all cursor-pointer"
                        >
                          View All {isAdmin ? 'Read' : 'Verified'} Submissions
                        </button>
                      </div>
                    ) : filterTab === 'read' && readDateFilter === 'custom' ? (
                      <div className="flex flex-col items-center justify-center gap-2 py-4">
                        <Icon name="calendar_today" size={32} className="text-slate-400" />
                        <p className="font-bold text-slate-700 text-sm">
                          No {isAdmin ? 'read' : 'verified'} task submissions found for the selected date range.
                        </p>
                        <button
                          type="button"
                          onClick={() => {
                            setCustomStartDate('');
                            setCustomEndDate('');
                            setReadDateFilter('all');
                            setCurrentPage(1);
                          }}
                          className="mt-2 px-4 py-1.5 bg-primary text-white text-xs font-bold rounded-lg shadow-xs hover:brightness-110 transition-all cursor-pointer"
                        >
                          View All Dates
                        </button>
                      </div>
                    ) : (
                      'No task submissions found.'
                    )}
                  </td>
                </tr>
              )}
            </tbody>

            {isAdmin && filterTab === 'read' && submissions.length > 0 && (
              <tfoot>
                <tr className="bg-slate-50/90 border-t-2 border-slate-200/80 font-bold text-xs">
                  <td colSpan={6} className="py-3.5 px-4 text-right text-slate-700 uppercase tracking-wider">
                    Total Verification Time ({totalSubmissions} task{totalSubmissions === 1 ? '' : 's'}):
                  </td>
                  <td colSpan={2} className="py-3.5 px-4 text-center">
                    <span className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-emerald-100 text-emerald-800 border border-emerald-300 rounded-lg text-xs font-bold font-mono shadow-2xs">
                      <Icon name="timer" size={15} className="text-emerald-700 flex-shrink-0" />
                      <span>{formatTimer(totalVerificationSeconds)}</span>
                      <span className="text-[10px] text-emerald-600 font-medium">({formatTotalTime(totalVerificationSeconds)})</span>
                    </span>
                  </td>
                </tr>
              </tfoot>
            )}
          </table>
        </div>

        {/* Table Footer: Reusable Pagination */}
        <Pagination
          currentPage={currentPage}
          totalPages={totalPages}
          totalItems={totalSubmissions}
          pageSize={PAGE_SIZE}
          onPageChange={(page) => setCurrentPage(page)}
          itemLabel="task submissions"
          isLoading={loading}
        />
      </div>

      {/* Floating Active Timer Widget - Admin Only */}
      {isAdmin && activeTimer && (
        <div className="fixed bottom-6 right-6 z-40 bg-slate-900 text-white px-4 py-3 rounded-2xl shadow-2xl flex items-center gap-4 border border-slate-700/80 backdrop-blur-md">
          <div className="flex items-center gap-3">
            <span className="relative flex h-3 w-3">
              {activeTimer.isPaused ? (
                <span className="relative inline-flex rounded-full h-3 w-3 bg-amber-500"></span>
              ) : (
                <>
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-amber-400 opacity-75"></span>
                  <span className="relative inline-flex rounded-full h-3 w-3 bg-amber-500"></span>
                </>
              )}
            </span>
            <div>
              <p className="text-xs font-bold text-slate-100 max-w-[190px] truncate">
                {activeTimer.taskName}
              </p>
              <div className="flex items-center gap-2 mt-0.5">
                <span className="text-[11px] text-amber-400 font-mono font-bold tracking-wider">
                  ⏱️ {formatTimer(activeTimer.seconds)}
                </span>
                {activeTimer.isPaused && (
                  <span className="text-[10px] px-1.5 py-0.5 bg-amber-500/20 text-amber-300 rounded font-semibold border border-amber-500/30">
                    Paused
                  </span>
                )}
                <span className="text-[10px] text-slate-400 truncate max-w-[110px]">
                  • {activeTimer.projectName}
                </span>
                {Object.keys(timers).length > 1 && (
                  <span className="text-[10px] px-1.5 py-0.5 bg-slate-800 text-amber-300 rounded font-semibold border border-slate-700">
                    +{Object.keys(timers).length - 1} more
                  </span>
                )}
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {activeTimer.isPaused ? (
              <button
                type="button"
                onClick={(e) => handleResumeTimer(e, activeTimer.id)}
                className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold transition-all cursor-pointer shadow-md flex items-center gap-1 hover:scale-[1.03] active:scale-[0.98]"
                title="Resume timer"
              >
                <Icon name="play_arrow" size={15} />
                <span>Resume</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={(e) => handlePauseTimer(e, activeTimer.id)}
                className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-amber-300 border border-slate-600 rounded-lg text-xs font-bold transition-all cursor-pointer shadow-md flex items-center gap-1 hover:scale-[1.03] active:scale-[0.98]"
                title="Pause timer"
              >
                <Icon name="pause" size={15} />
                <span>Pause</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => handleStopClick(activeTimer.item)}
              className="px-3.5 py-1.5 bg-amber-500 hover:bg-amber-600 text-white rounded-lg text-xs font-bold transition-all cursor-pointer shadow-md hover:scale-[1.03] active:scale-[0.98]"
            >
              Finish / Verify
            </button>
          </div>
        </div>
      )}

      {/* Verification Confirmation Modal ("Is this task completed? Yes / No") - Admin Only */}
      {isAdmin && verificationModal?.isOpen && createPortal(
        <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4">
          {/* Backdrop with blur and click to cancel */}
          <div
            className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm transition-opacity duration-200"
            onClick={handleVerificationCancel}
          />

          {/* Modal Dialog Card */}
          <div
            className="bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden relative z-10 animate-scale-in flex flex-col"
            style={{ width: '92%', maxWidth: '460px' }}
          >
            {/* Modal Header */}
            <div className="bg-gradient-to-r from-primary/10 via-primary/5 to-transparent p-5 border-b border-slate-100 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-primary/15 text-primary flex items-center justify-center font-bold flex-shrink-0">
                  <Icon name="fact_check" size={22} />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-800">
                    Task Verification
                  </h3>
                  <p className="text-xs text-slate-500">
                    Review and confirm task status
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={handleVerificationCancel}
                className="text-slate-400 hover:text-slate-600 p-1.5 rounded-lg hover:bg-slate-100 transition-colors cursor-pointer"
                title="Close"
              >
                <Icon name="close" size={18} />
              </button>
            </div>

            {/* Modal Content */}
            <div className="p-5 space-y-4">
              {/* Task Details Summary Card */}
              <div className="bg-slate-50 rounded-xl p-4 border border-slate-100 space-y-2.5">
                <div className="flex justify-between items-start text-xs">
                  <span className="text-slate-500 font-medium">Task:</span>
                  <span className="font-bold text-slate-800 text-right max-w-[240px] truncate ml-2">
                    {verificationModal.item?.taskName || '—'}
                  </span>
                </div>
                <div className="flex justify-between items-center text-xs">
                  <span className="text-slate-500 font-medium">Project:</span>
                  <span className="font-semibold text-primary text-right ml-2">
                    {verificationModal.item?.projectId?.projectName || 'Project'}
                  </span>
                </div>
                <div className="flex justify-between items-center text-xs">
                  <span className="text-slate-500 font-medium">Employee:</span>
                  <span className="font-semibold text-slate-700 text-right ml-2">
                    {verificationModal.item?.employeeId?.name || 'Employee'}
                  </span>
                </div>
                <div className="pt-2 border-t border-slate-200/70 flex justify-between items-center">
                  <span className="text-xs font-semibold text-slate-600 flex items-center gap-1.5">
                    <Icon name="timer" size={15} className="text-amber-500" />
                    Verification Time:
                  </span>
                  <span className="px-2.5 py-0.5 bg-amber-100 text-amber-800 font-mono font-bold text-xs rounded-full">
                    {formatTimer(verificationModal.seconds)}
                  </span>
                </div>
              </div>

              {/* Core Question */}
              <div className="text-center py-2">
                <p className="text-base font-bold text-slate-800">
                  Is this task completed?
                </p>
                <p className="text-xs text-slate-500 mt-1">
                  Choose <span className="font-semibold text-emerald-600">Yes</span> to mark as completed, or <span className="font-semibold text-rose-600">No</span> to navigate to the task page and add a new development task.
                </p>
              </div>

              {/* Action Buttons: Yes & No */}
              <div className="grid grid-cols-2 gap-3 pt-2">
                <button
                  type="button"
                  onClick={handleVerificationNo}
                  className="w-full py-2.5 px-3 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-xl font-bold text-xs flex flex-col items-center justify-center gap-1 transition-all cursor-pointer shadow-xs hover:border-rose-300"
                >
                  <div className="flex items-center gap-1.5">
                    <Icon name="close" size={16} />
                    <span className="text-sm">No</span>
                  </div>
                  <span className="text-[10px] font-normal text-rose-600 text-center">
                    Navigate & Add Task
                  </span>
                </button>

                <button
                  type="button"
                  onClick={handleVerificationYes}
                  className="w-full py-2.5 px-3 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-bold text-xs flex flex-col items-center justify-center gap-1 transition-all cursor-pointer shadow-md shadow-emerald-600/20 hover:scale-[1.01]"
                >
                  <div className="flex items-center gap-1.5">
                    <Icon name="check" size={16} />
                    <span className="text-sm">Yes</span>
                  </div>
                  <span className="text-[10px] font-normal text-emerald-100 text-center">
                    Mark Completed
                  </span>
                </button>
              </div>

              {/* Cancel Option */}
              <div className="text-center pt-1">
                <button
                  type="button"
                  onClick={handleVerificationCancel}
                  className="text-xs text-slate-400 hover:text-slate-600 font-medium cursor-pointer"
                >
                  Cancel & Continue Timing
                </button>
              </div>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* Client Details & Submitted Link Modal Component - Admin Only */}
      {isAdmin && (
        <ClientDetailsModal
          isOpen={Boolean(clientModal?.isOpen)}
          onClose={handleCloseClientModal}
          item={clientModal?.item}
          selectedLink={clientModal?.selectedLink}
          clientsMap={clientsMap}
          onNavigateToTask={handleNavigateToTask}
          onNavigateToProject={handleNavigateToProject}
        />
      )}

      {/* Description / Update Details Modal Popup */}
      {descriptionModal.isOpen && descriptionModal.item && createPortal(
        <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4">
          {/* Backdrop */}
          <div
            className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm transition-opacity duration-200"
            onClick={handleCloseDescriptionModal}
          />

          {/* Modal Card */}
          <div
            className="bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden relative z-10 animate-scale-in flex flex-col w-[94%] max-w-[620px] max-h-[85vh]"
          >
            {/* Modal Header */}
            <div className="bg-gradient-to-r from-indigo-50/80 via-slate-50 to-transparent p-5 border-b border-slate-100 flex items-center justify-between">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-indigo-50 border border-indigo-200/60 text-indigo-600 flex items-center justify-center font-bold flex-shrink-0 shadow-2xs">
                  <Icon name="description" size={20} />
                </div>
                <div className="min-w-0">
                  <h3 className="text-base font-bold text-slate-800 truncate">
                    Update Details
                  </h3>
                  <p className="text-xs text-slate-500 truncate">
                    {descriptionModal.item.taskName || 'Task Submission'} • {descriptionModal.item.projectId?.projectName || descriptionModal.item.customProjectName || 'Project'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={handleCloseDescriptionModal}
                className="text-slate-400 hover:text-slate-600 p-1.5 rounded-lg hover:bg-slate-100 transition-colors cursor-pointer"
                title="Close"
              >
                <Icon name="close" size={18} />
              </button>
            </div>

            {/* Modal Content */}
            <div className="p-5 space-y-4 overflow-y-auto">
              {/* Meta Info Bar */}
              <div className="flex flex-wrap items-center justify-between gap-2 p-3 bg-slate-50 rounded-xl border border-slate-100 text-xs">
                <div>
                  <span className="text-slate-400 font-medium">Submitted by: </span>
                  <span className="font-semibold text-slate-700">
                    {descriptionModal.item.employeeId?.name || 'Employee'}
                  </span>
                </div>
                <div>
                  <span className="text-slate-400 font-medium">Date: </span>
                  <span className="font-semibold text-slate-700">
                    {descriptionModal.item.createdAt ? formatDisplayDate(descriptionModal.item.createdAt) : '—'}
                  </span>
                </div>
              </div>

              {/* Link Description / Note (if present) */}
              {descriptionModal.item.linkDescription && (
                <div className="bg-emerald-50/70 border border-emerald-200/80 rounded-xl p-3.5 space-y-1.5">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-800">
                    <Icon name="notes" size={15} className="text-emerald-600" />
                    <span>Link Description / Note</span>
                  </div>
                  <p className="text-xs text-emerald-950 font-medium whitespace-pre-wrap leading-relaxed">
                    {descriptionModal.item.linkDescription}
                  </p>
                </div>
              )}

              {/* Task Description */}
              <div className="space-y-1.5">
                <div className="flex items-center gap-1.5 text-xs font-bold text-slate-700">
                  <Icon name="article" size={15} className="text-indigo-600" />
                  <span>Task Description / Work Covered</span>
                </div>
                <div className="bg-slate-50 border border-slate-200/70 rounded-xl p-3.5 text-xs text-slate-700 font-normal min-h-[90px] max-h-[340px] overflow-y-auto">
                  <FormattedTaskDescription
                    content={descriptionModal.item.taskDescription}
                    emptyText="No additional task description provided."
                  />
                </div>
              </div>

              {/* Submitted Links preview */}
              {descriptionModal.item.completionLink && (
                <div className="space-y-1.5 pt-1">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-slate-700">
                    <Icon name="link" size={15} className="text-slate-500" />
                    <span>Submitted Link(s)</span>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {parseLinks(descriptionModal.item.completionLink).map((l, i) => (
                      <a
                        key={i}
                        href={l.href}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-blue-50 text-blue-700 hover:bg-blue-100 rounded-lg text-xs font-semibold border border-blue-200 transition-colors"
                      >
                        <Icon name="link" size={13} />
                        <span className="truncate max-w-[280px]">{l.url}</span>
                        <Icon name="open_in_new" size={12} />
                      </a>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Modal Footer */}
            <div className="p-4 bg-slate-50/80 border-t border-slate-100 flex justify-end">
              <button
                type="button"
                onClick={handleCloseDescriptionModal}
                className="px-4 py-2 bg-slate-800 hover:bg-slate-900 text-white rounded-xl text-xs font-bold transition-all cursor-pointer shadow-xs"
              >
                Close
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
};

export default UpdatedLink;
