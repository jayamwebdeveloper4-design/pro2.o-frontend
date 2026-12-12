import Icon from '../../../components/Icon';
import FrequentlyAccessedStar from '../../../components/FrequentlyAccessedStar';
import { TableLoader } from '../../../components/Loader';
import React, { useState, useEffect, useMemo } from "react";
import { useSelector } from "react-redux";
import Pagination from '../../../components/Pagination';
import { useNavigate, useSearchParams } from "react-router-dom";
import { useToast } from "../../../context/ToastContext";
import { getEmployeeProjects, updateProject, mapProjectToFrontend, mapProjectToBackend, startProjectReview, stopProjectReview } from "../../../api/projectService";
import { addRequest } from "../../../api/requestsService";
import { formatDateOnly } from "../../../utils/dateFormatter";
import ProjectLiveChecklistModal from '../../../components/ProjectLiveChecklistModal';
import ProjectTeamChatModal from '../../../components/ProjectTeamChatModal';
import ProjectCredentialsModal from '../../../components/ProjectCredentialsModal';
import { getProjectChatUnreadCounts } from '../../../api/projectChatService';
import chatWebSocketService from '../../../api/chatWebSocketService';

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

const getLastUpdatedLink = (urls) => {
  if (!urls || !Array.isArray(urls) || urls.length === 0) return null;
  const sorted = [...urls].sort((a, b) => {
    const timeA = a.date ? new Date(a.date).getTime() : (Number(a.id) || 0);
    const timeB = b.date ? new Date(b.date).getTime() : (Number(b.id) || 0);
    return timeB - timeA;
  });
  return sorted[0] || urls[urls.length - 1];
};


const requestOptions = [
  { id: 1, name: "Feature Request" },
  { id: 2, name: "Bug Fix" },
  { id: 3, name: "Issues for Logic/flow" },
  { id: 4, name: "Improvement" },
  { id: 5, name: "Change request" },
  { id: 6, name: "Doubts" },
  { id: 7, name: "Confirm before implementation" },
  { id: 8, name: "Move on Live" },
  { id: 9, name: "Move on Demo" }
];

const SearchableSelect = ({
  id,
  value,
  onChange,
  options,
  placeholder,
  className = "",
  disabled = false,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [search, setSearch] = useState("");
  const containerRef = React.useRef(null);

  useEffect(() => {
    if (!isOpen) {
      setSearch(value || "");
    }
  }, [value, isOpen]);

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (containerRef.current && !containerRef.current.contains(event.target)) {
        setIsOpen(false);
        setSearch(value || "");
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [value]);

  const filteredOptions = (Array.isArray(options) ? options : []).filter((option) => {
    const text = typeof option === "object" ? option.name : option;
    if (search === value) return true;
    return text.toLowerCase().includes(search.toLowerCase());
  });

  const handleSelect = (option) => {
    const val = typeof option === "object" ? option.name : option;
    onChange(val);
    setSearch(val);
    setIsOpen(false);
  };

  const handleInputChange = (e) => {
    const val = e.target.value;
    setSearch(val);
    setIsOpen(true);
  };

  const [highlightedIndex, setHighlightedIndex] = useState(-1);

  useEffect(() => {
    setHighlightedIndex(-1);
  }, [search, isOpen]);

  const handleKeyDown = (e) => {
    if (!isOpen) {
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        setIsOpen(true);
        setSearch("");
        setHighlightedIndex(0);
        return;
      }
    }

    if (e.key === "ArrowDown") {
      e.preventDefault();
      setHighlightedIndex((prev) => {
        const next = prev + 1;
        return next < filteredOptions.length ? next : 0;
      });
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setHighlightedIndex((prev) => {
        const next = prev - 1;
        return next >= 0 ? next : filteredOptions.length - 1;
      });
    } else if (e.key === "Enter") {
      e.preventDefault();
      if (highlightedIndex >= 0 && highlightedIndex < filteredOptions.length) {
        handleSelect(filteredOptions[highlightedIndex]);
        return;
      }
      if (filteredOptions.length > 0) {
        const exactMatch = filteredOptions.find((opt) => {
          const text = typeof opt === "object" ? opt.name : opt;
          return text.toLowerCase() === search.toLowerCase();
        });
        handleSelect(exactMatch || filteredOptions[0]);
      }
    } else if (e.key === "Escape") {
      setIsOpen(false);
      setSearch(value || "");
      setHighlightedIndex(-1);
    }
  };

  return (
    <div ref={containerRef} className={`relative ${className}`}>
      <div className="relative">
        <input
          id={id}
          type="text"
          value={search}
          onChange={handleInputChange}
          onFocus={() => {
            if (!disabled) setIsOpen(true);
          }}
          onKeyDown={handleKeyDown}
          placeholder={placeholder}
          disabled={disabled}
          className="w-full px-3 py-2 bg-surface-container-low border border-outline-variant/30 rounded-lg text-on-surface font-medium focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent transition-all text-sm pr-10 cursor-text disabled:bg-surface-container-low disabled:border-outline-variant/20 disabled:cursor-not-allowed"
          autoComplete="off"
          readOnly={disabled}
        />
        <button
          type="button"
          disabled={disabled}
          onClick={() => setIsOpen(!isOpen)}
          className="absolute right-2 top-1/2 -translate-y-1/2 text-on-surface-variant hover:text-on-surface cursor-pointer flex items-center justify-center p-1 rounded-full hover:bg-surface-container transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
        >
          <span
            className="material-symbols-outlined text-[20px] transition-transform duration-200"
            style={{ transform: isOpen ? "rotate(180deg)" : "none" }}
          >
            keyboard_arrow_down
          </span>
        </button>
      </div>

      {isOpen && !disabled && (
        <div className="absolute z-[110] w-full mt-1 bg-white border border-outline-variant/30 rounded-lg shadow-lg max-h-48 overflow-y-auto scrollbar-thin py-1">
          {filteredOptions.length > 0 ? (
            filteredOptions.map((option, idx) => {
              const text = typeof option === "object" ? option.name : option;
              const isSelected = text === value;
              const isHighlighted = idx === highlightedIndex;
              return (
                <button
                  key={idx}
                  type="button"
                  onClick={() => handleSelect(option)}
                  onMouseEnter={() => setHighlightedIndex(idx)}
                  className={`w-full text-left px-4 py-2 text-sm transition-colors flex items-center justify-between ${isHighlighted
                    ? "bg-primary/10 text-primary font-bold"
                    : isSelected
                      ? "text-primary font-bold bg-primary/5"
                      : "text-on-surface font-medium hover:bg-primary/5"
                    }`}
                >
                  <span>{text}</span>
                  {isSelected && (
                    <Icon name="check" size={16} className="text-primary" />
                  )}
                </button>
              );
            })
          ) : (
            <div className="px-4 py-2 text-xs text-on-surface-variant/60 italic">
              No results found
            </div>
          )}
        </div>
      )}
    </div>
  );
};

const MyProject = () => {
  const navigate = useNavigate();
  const toast = useToast();
  const [projects, setProjects] = useState([]);
  const [searchTerm, setSearchTerm] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState("All");
  const [statusFilter, setStatusFilter] = useState("All");
  const [availableProjectTypes, setAvailableProjectTypes] = useState(["All"]);

  const PAGE_SIZE = 20;
  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalItems, setTotalItems] = useState(0);

  const [editingProject, setEditingProject] = useState(null);
  const [newStatus, setNewStatus] = useState("");
  const [selectedProjectForPending, setSelectedProjectForPending] = useState(null);
  const [pendingSubmodulesList, setPendingSubmodulesList] = useState([]);

  // Debounce search term by 350ms to prevent rapid redundant network requests
  useEffect(() => {
    const handler = setTimeout(() => {
      setDebouncedSearch(searchTerm);
    }, 350);
    return () => clearTimeout(handler);
  }, [searchTerm]);

  // Reset to first page on search or filter change
  useEffect(() => {
    setCurrentPage(1);
  }, [debouncedSearch, typeFilter, statusFilter]);

  // Live Launch Checklist State
  const [selectedLiveProject, setSelectedLiveProject] = useState(null);
  const [isLiveChecklistOpen, setIsLiveChecklistOpen] = useState(false);
  const [searchParams, setSearchParams] = useSearchParams();

  // If employee opens notification with ?liveChecklistProjectId=..., auto-open modal
  useEffect(() => {
    const liveProjectId = searchParams.get('liveChecklistProjectId');
    if (liveProjectId && projects.length > 0) {
      const target = projects.find((p) => String(p.id || p._id) === String(liveProjectId));
      if (target) {
        setSelectedLiveProject(target);
        setIsLiveChecklistOpen(true);
        const newParams = new URLSearchParams(searchParams);
        newParams.delete('liveChecklistProjectId');
        setSearchParams(newParams, { replace: true });
      }
    }
  }, [searchParams, projects, setSearchParams]);

  // WhatsApp Team Chat Modal State
  const [selectedChatProject, setSelectedChatProject] = useState(null);
  const [isChatModalOpen, setIsChatModalOpen] = useState(false);
  const [initialChatRecipient, setInitialChatRecipient] = useState(null);
  const [initialChatThread, setInitialChatThread] = useState(null);
  const [unreadChatCounts, setUnreadChatCounts] = useState({});

  // Request Modal State
  const [isRequestModalOpen, setIsRequestModalOpen] = useState(false);
  const [selectedRequestProject, setSelectedRequestProject] = useState(null);

  // Project Credentials Modal State
  const [selectedCredentialsProject, setSelectedCredentialsProject] = useState(null);
  const [isCredentialsModalOpen, setIsCredentialsModalOpen] = useState(false);

  const handleCredentialsChange = (projectId, updatedCredentials) => {
    setProjects(prev => prev.map(p => {
      if (String(p.id) === String(projectId) || String(p._id) === String(projectId)) {
        return {
          ...p,
          credentials: updatedCredentials,
          credentialsCount: Array.isArray(updatedCredentials) ? updatedCredentials.length : 0
        };
      }
      return p;
    }));
  };
  const [requestMsg, setRequestMsg] = useState("");
  const [attachedFile, setAttachedFile] = useState(null);
  const [isSubmittingRequest, setIsSubmittingRequest] = useState(false);

  const handleSendRequest = async (e) => {
    e.preventDefault();
    if (!requestMsg.trim()) {
      toast.error("Please enter a request message");
      return;
    }

    const formData = new FormData();
    formData.append("projectName", selectedRequestProject?.name || "—");
    formData.append("module", "—");
    formData.append("requestType", "Project Request");
    formData.append("requestMessage", requestMsg.trim());
    if (attachedFile) {
      formData.append("requestAttachments", attachedFile);
    }

    try {
      setIsSubmittingRequest(true);
      const res = await addRequest(formData);
      if (res && res.success) {
        toast.success("Request submitted successfully!");
        setIsRequestModalOpen(false);
        setSelectedRequestProject(null);
        setRequestMsg("");
        setAttachedFile(null);
      } else {
        toast.error(res?.message || "Failed to submit request");
      }
    } catch (err) {
      console.error("Error submitting request:", err);
      toast.error(err.response?.data?.message || "Failed to submit request");
    } finally {
      setIsSubmittingRequest(false);
    }
  };

  const authUser = useSelector((state) => state.auth.user);
  const [currentUser, setCurrentUser] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [reviewLoadingId, setReviewLoadingId] = useState(null);

  const handleToggleReview = async (project) => {
    const activeUser = currentUser || authUser;
    const empId = String(activeUser?._id || activeUser?.id || activeUser?.userId || "");
    const isOpen = (project.reviewLogs || []).some(
      (l) => (!empId || String(l.employeeId) === empId) && !l.endTime
    );

    setReviewLoadingId(project.id);
    try {
      if (isOpen) {
        const res = await stopProjectReview(project.id);
        if (res.success) {
          toast.success("Review session stopped successfully");
          fetchProjects();
        } else {
          toast.error(res.message || "Failed to stop review");
        }
      } else {
        const res = await startProjectReview(project.id);
        if (res.success) {
          toast.success("Review session started successfully");
          fetchProjects();
        } else {
          toast.error(res.message || "Failed to start review");
        }
      }
    } catch (err) {
      toast.error(err.message || "Error toggling review");
    } finally {
      setReviewLoadingId(null);
    }
  };

  // Statistics State for Summary Cards
  const [stats, setStats] = useState({
    totalProjects: 0,
    remainingProjects: 0,
    completedProjects: 0,
    totalTasks: 0,
    remainingTasks: 0,
    completedTasks: 0,
    totalHours: 0,
    completedHours: 0,
    loggedHours: 0,
    remainingHours: 0,
    totalHoursFormatted: "0 hrs",
    completedHoursFormatted: "0 hrs",
    remainingHoursFormatted: "0 hrs",
    loggedHoursFormatted: "0 hrs"
  });

  const [animatedStats, setAnimatedStats] = useState({
    remainingProjects: 0,
    remainingTasks: 0,
    remainingHours: 0,
    totalHours: 0,
    completedHours: 0,
    loggedHours: 0
  });

  const animateNumbers = (targetStats) => {
    const duration = 600; // ms
    const frameRate = 60;
    const totalFrames = (duration / 1000) * frameRate;
    let currentFrame = 0;

    const targetCompletedHours = targetStats.completedHours !== undefined
      ? targetStats.completedHours
      : Math.max(0, Math.round(((targetStats.totalHours || 0) - (targetStats.remainingHours || 0)) * 10) / 10);

    const timer = setInterval(() => {
      currentFrame++;
      const ratio = Math.min(1, currentFrame / totalFrames);

      setAnimatedStats({
        remainingProjects: Math.round((targetStats.remainingProjects || 0) * ratio),
        remainingTasks: Math.round((targetStats.remainingTasks || 0) * ratio),
        remainingHours: Math.round(((targetStats.remainingHours || 0) * ratio) * 10) / 10,
        totalHours: Math.round(((targetStats.totalHours || 0) * ratio) * 10) / 10,
        completedHours: Math.round((targetCompletedHours * ratio) * 10) / 10,
        loggedHours: Math.round(((targetStats.loggedHours || 0) * ratio) * 10) / 10,
      });

      if (currentFrame >= totalFrames) {
        clearInterval(timer);
        setAnimatedStats({
          remainingProjects: targetStats.remainingProjects || 0,
          remainingTasks: targetStats.remainingTasks || 0,
          remainingHours: targetStats.remainingHours || 0,
          totalHours: targetStats.totalHours || 0,
          completedHours: targetCompletedHours,
          loggedHours: targetStats.loggedHours || 0,
        });
      }
    }, 1000 / frameRate);
  };

  const fetchProjects = async () => {
    try {
      setIsLoading(true);
      const res = await getEmployeeProjects({
        page: currentPage,
        limit: PAGE_SIZE,
        search: debouncedSearch,
        type: typeFilter,
        status: statusFilter,
      });

      let userObj = authUser ? { ...authUser } : {};
      if (res && res.success && res.projectPriorities) {
        userObj.projectPriorities = res.projectPriorities;
      }
      if (Object.keys(userObj).length > 0) {
        setCurrentUser(userObj);
      }

      if (res && res.success) {
        if (res.stats) {
          setStats(res.stats);
          animateNumbers(res.stats);
        } else if (res.projects) {
          const projs = res.projects;
          const completedCount = projs.filter(p => p.projectStatus === "Completed" || p.isDirectCompleted).length;
          const fallback = {
            totalProjects: projs.length,
            completedProjects: completedCount,
            remainingProjects: Math.max(0, projs.length - completedCount),
            totalTasks: 0,
            remainingTasks: 0,
            completedTasks: 0,
            totalHours: 0,
            completedHours: 0,
            loggedHours: 0,
            remainingHours: 0,
            totalHoursFormatted: "0 hrs",
            completedHoursFormatted: "0 hrs",
            remainingHoursFormatted: "0 hrs",
            loggedHoursFormatted: "0 hrs"
          };
          setStats(fallback);
          animateNumbers(fallback);
        }

        if (res.projectTypes && Array.isArray(res.projectTypes)) {
          setAvailableProjectTypes(["All", ...res.projectTypes]);
        }

        if (res.pagination) {
          setTotalPages(res.pagination.totalPages || 1);
          setTotalItems(res.pagination.totalProjects || 0);
        } else {
          setTotalPages(res.totalPages || 1);
          setTotalItems(res.totalProjects || (res.projects || []).length);
        }

        if (res.projects) {
          const mapped = res.projects.map(p => mapProjectToFrontend(p));
          setProjects(mapped);
        }
      }
    } catch (err) {
      console.error("Failed to load projects:", err);
      toast.error("Failed to load projects from server");
    } finally {
      setIsLoading(false);
    }
  };

  // Load project chat unread counts
  useEffect(() => {
    let isMounted = true;
    const fetchUnread = async () => {
      try {
        const res = await getProjectChatUnreadCounts();
        if (isMounted && res && res.success && res.counts) {
          setUnreadChatCounts(res.counts);
        }
      } catch (err) {
        console.error("Failed to fetch project chat unread counts:", err);
      }
    };
    fetchUnread();
    return () => {
      isMounted = false;
    };
  }, []);

  // Real-time WebSocket connection to receive incoming project chat messages
  useEffect(() => {
    const activeUser = currentUser || authUser;
    const currentUserId = String(activeUser?._id || activeUser?.id || activeUser?.userId || '');
    const currentUserName = activeUser?.fullName || activeUser?.name || '';

    if (projects && projects.length > 0) {
      projects.forEach((p) => {
        const pid = String(p.id || p._id || '');
        if (pid) {
          chatWebSocketService.joinProjectChat(pid);
        }
      });
    }

    const unsubscribe = chatWebSocketService.subscribe((event) => {
      if (event.type === 'project_chat_message') {
        const isFromMe =
          event.senderName === currentUserName ||
          (event.senderId && String(event.senderId) === currentUserId);

        if (!isFromMe) {
          // Verify message relevance: MUST be a group message or directly addressed to this user
          const isGroup =
            !event.threadId ||
            event.threadId === 'group_main' ||
            (!event.recipientId && !event.recipientName);

          const isForMe =
            isGroup ||
            (event.recipientId && String(event.recipientId) === currentUserId) ||
            (event.recipientName && String(event.recipientName).toLowerCase().trim() === currentUserName.toLowerCase().trim());

          if (!isForMe) return;

          const targetProjId = String(event.projectId || '');
          if (!isChatModalOpen || String(selectedChatProject?.id || selectedChatProject?._id) !== targetProjId) {
            setUnreadChatCounts((prev) => ({
              ...prev,
              [targetProjId]: (prev[targetProjId] || 0) + 1
            }));
          }
        }
      }
    });

    return () => {
      unsubscribe();
    };
  }, [projects, isChatModalOpen, selectedChatProject, currentUser, authUser]);

  // Auto-open chat if navigated with ?openChat=projectId query param (e.g. from Push Notification)
  useEffect(() => {
    if (!projects || projects.length === 0) return;
    try {
      const searchParams = new URLSearchParams(window.location.search);
      const openChatProjId = searchParams.get('openChat') || searchParams.get('chatProject');
      const targetRecipient = searchParams.get('recipient') || '';
      const targetThread = searchParams.get('thread') || '';

      if (openChatProjId) {
        const found = projects.find(
          (p) => String(p.id || p._id) === String(openChatProjId)
        );
        if (found) {
          setSelectedChatProject(found);
          setInitialChatRecipient(targetRecipient || null);
          setInitialChatThread(targetThread || null);
          setIsChatModalOpen(true);
          setUnreadChatCounts((prev) => ({
            ...prev,
            [String(openChatProjId)]: 0
          }));

          // Clear query params so page refresh doesn't force reopen after closing
          const cleanUrl = window.location.pathname;
          window.history.replaceState({}, '', cleanUrl);
        }
      }
    } catch (e) {
      console.error('Error handling openChat URL params:', e);
    }
  }, [projects]);

  // Check if current employee has permission from Admin for Live Launch Checklist
  const hasLivePermission = (project) => {
    if (!project || project.projectCategory === "Existing Project") return false;

    const user = currentUser || authUser;
    if (!user) return false;

    const uId = String(user.id || user._id || user.employeeId || authUser?.id || authUser?._id || "").trim();
    const uName = (user.name || user.fullName || user.employeeName || authUser?.name || authUser?.fullName || "").trim().toLowerCase();

    const assignedId = String(project.assignedLiveEmployeeId || "").trim();
    const assignedName = (project.assignedLiveEmployeeName || "").trim().toLowerCase();

    // 1. Direct assignment for Live Launch by Admin
    if (assignedId && uId && assignedId === uId) return true;
    if (assignedName && uName && (assignedName === uName || assignedName.includes(uName) || uName.includes(assignedName))) return true;

    // 2. If project is already live launched and this user was the launcher
    if (project.isLiveLaunched && project.liveLaunchedBy) {
      const launcher = project.liveLaunchedBy.trim().toLowerCase();
      if (uName && (launcher === uName || launcher.includes(uName) || uName.includes(launcher))) return true;
    }

    // 3. Project employeeAccess permissions from Admin
    const projectAccesses = Array.isArray(project.employeeAccess) ? project.employeeAccess : [];
    const devAcc = projectAccesses.find(
      (ea) => (ea.employeeId && String(ea.employeeId) === uId) ||
        (ea.employeeName && uName && ea.employeeName.trim().toLowerCase() === uName)
    );
    if (devAcc && Array.isArray(devAcc.accesses)) {
      const liveAcc = devAcc.accesses.find(a =>
        a.name && (a.name.toLowerCase().includes("live") || a.name.toLowerCase().includes("checklist"))
      );
      if (liveAcc && (liveAcc.canEdit || liveAcc.canAdd)) return true;
    }

    // 4. User-level editAccess permissions
    const userAccessList = Array.isArray(user.editAccess) ? user.editAccess : (Array.isArray(authUser?.editAccess) ? authUser.editAccess : []);
    if (userAccessList.length > 0) {
      const liveAcc = userAccessList.find(a =>
        a.name && (a.name.toLowerCase().includes("live") || a.name.toLowerCase().includes("checklist"))
      );
      if (liveAcc && (liveAcc.canEdit || liveAcc.canAdd)) return true;
    }

    return false;
  };

  useEffect(() => {
    fetchProjects();
  }, [currentPage, debouncedSearch, typeFilter, statusFilter]);

  // Unique project types for filters
  const projectTypes = availableProjectTypes.length > 1
    ? availableProjectTypes
    : ["All", ...new Set(projects.map((p) => p.type).filter(Boolean))];
  const projectStatuses = ["All", "Not Started", "In Progress", "Pending", "On Hold", "Completed"];

  // Priority mapping from normalized priorities
  const prioMap = useMemo(() => {
    const map = {};
    if (currentUser?.projectPriorities && Array.isArray(currentUser.projectPriorities)) {
      currentUser.projectPriorities.forEach((item, index) => {
        const rawId = String(item.projectId?._id || item.projectId?.id || item.projectId || '');
        if (rawId) {
          map[rawId] = Number(item.priority) || (index + 1);
        }
      });
    }
    return map;
  }, [currentUser?.projectPriorities]);

  const handleUpdateStatus = async () => {
    if (!editingProject) return;

    if (newStatus === "Completed") {
      const allModules = editingProject.modules || [];
      if (allModules.length > 0) {
        const allCompleted = allModules.every(mod => mod.status === "Completed");
        if (!allCompleted) {
          toast.error("Cannot mark project as Completed — please complete all other modules first.");
          return;
        }
      }
    }

    try {
      const updatedProjectData = { ...editingProject, status: newStatus };
      const res = await updateProject(editingProject.id, mapProjectToBackend(updatedProjectData));
      if (res && res.success) {
        toast.success("Project status updated successfully");
        fetchProjects();
      }
    } catch (err) {
      console.error("Failed to update status:", err);
      const errMsg = err.response?.data?.message || "Failed to update status";
      toast.error(errMsg);
    }
    setEditingProject(null);
  };



  const getStatusColorClass = (status) => {
    switch (status) {
      case "In Progress":
        return "bg-blue-50 text-blue-800 border-blue-200";
      case "Completed":
        return "bg-green-50 text-green-800 border-green-200";
      case "Pending":
        return "bg-orange-50 text-orange-800 border-orange-200";
      case "On Hold":
        return "bg-amber-50 text-amber-800 border-amber-200";
      case "Not Started":
      default:
        return "bg-gray-100 text-gray-600 border-gray-300";
    }
  };

  return (
    <div className="space-y-6">
      {/* Header section */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-headline-lg font-headline-lg text-on-surface">My Projects</h2>
            <FrequentlyAccessedStar
              name="My Projects"
              path="/employees/my-project"
              icon="business_center"
              size={22}
            />
          </div>
          <p className="text-body-md text-on-surface-variant mt-1">
            Overview of the projects you are currently assigned to and collaborate on.
          </p>
        </div>
      </div>

      {/* Summary Stat Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
        {/* Card 1: Total Remaining Projects */}
        <div
          // onClick={() => {
          //   if (statusFilter === "All") setStatusFilter("In Progress");
          //   else setStatusFilter("All");
          // }}
          className="bg-white p-5 rounded-xl border border-outline-variant/30 shadow-sm hover:shadow-md hover:border-emerald-500/40 transition-all duration-300 relative overflow-hidden group"
        >
          <div className="flex items-center justify-between relative z-10">
            <div className="flex items-center gap-3.5">
              <div className="w-12 h-12 rounded-xl bg-emerald-50 border border-emerald-200/60 text-emerald-600 flex items-center justify-center flex-shrink-0 shadow-xs group-hover:scale-105 transition-transform">
                <Icon name="business_center" size={24} />
              </div>
              <div>
                <span className="text-[11px] font-bold text-on-surface-variant/70 uppercase tracking-wider block">
                  My Projects
                </span>
                <div className="flex items-baseline gap-1.5 mt-0.5">
                  <span className="text-2xl sm:text-3xl font-black text-on-surface tracking-tight">
                    {animatedStats.remainingProjects}
                  </span>
                  <span className="text-xs font-semibold text-on-surface-variant/60">
                    / {stats.totalProjects} total
                  </span>
                </div>
              </div>
            </div>
          </div>
 
          <div className="absolute -right-3 -bottom-3 opacity-[0.035] text-emerald-900 group-hover:scale-110 group-hover:opacity-[0.07] transition-all pointer-events-none">
            <Icon name="business_center" size={90} />
          </div>
        </div>

        {/* Card 2: Remaining Tasks */}
        <div className="bg-white p-5 rounded-xl border border-outline-variant/30 shadow-sm hover:shadow-md hover:border-blue-400/50 transition-all duration-300 relative overflow-hidden group cursor-default">
          <div className="flex items-center justify-between relative z-10">
            <div className="flex items-center gap-3.5">
              <div className="w-12 h-12 rounded-xl bg-blue-50 border border-blue-200/60 text-blue-600 flex items-center justify-center flex-shrink-0 shadow-xs group-hover:scale-105 transition-transform">
                <Icon name="checklist" size={24} />
              </div>
              <div>
                <span className="text-[11px] font-bold text-on-surface-variant/70 uppercase tracking-wider block">
                  My Tasks
                </span>
                <div className="flex items-baseline gap-1.5 mt-0.5">
                  <span className="text-2xl sm:text-3xl font-black text-on-surface tracking-tight">
                    {animatedStats.remainingTasks}
                  </span>
                  <span className="text-xs font-semibold text-on-surface-variant/60">
                    / {stats.totalTasks} total
                  </span>
                </div>
              </div>
            </div>
          </div>
          <div className="absolute -right-3 -bottom-3 opacity-[0.035] text-blue-900 group-hover:scale-110 group-hover:opacity-[0.07] transition-all pointer-events-none">
            <Icon name="checklist" size={90} />
          </div>
        </div>

        {/* Card 3: Active Task Time (In Progress, Pending, Not Started) */}
        <div className="bg-white p-5 rounded-xl border border-outline-variant/30 shadow-sm hover:shadow-md hover:border-amber-400/50 transition-all duration-300 relative overflow-hidden group cursor-default">
          <div className="flex items-center justify-between relative z-10">
            <div className="flex items-center gap-3.5">
              <div className="w-12 h-12 rounded-xl bg-amber-50 border border-amber-200/60 text-amber-600 flex items-center justify-center flex-shrink-0 shadow-xs group-hover:scale-105 transition-transform">
                <Icon name="schedule" size={24} />
              </div>
              <div>
                <span className="text-[11px] font-bold text-on-surface-variant/70 uppercase tracking-wider block">
                  Task Time
                </span>
                <div className="flex items-baseline gap-1 mt-0.5">
                  <span className="text-2xl sm:text-3xl font-black text-on-surface tracking-tight">
                    {animatedStats.remainingHours}
                  </span>
                  <span className="text-xs font-bold text-on-surface-variant">hrs</span>
                </div>
              </div>
            </div>
          </div>
          <div className="absolute -right-3 -bottom-3 opacity-[0.035] text-amber-900 group-hover:scale-110 group-hover:opacity-[0.07] transition-all pointer-events-none">
            <Icon name="schedule" size={90} />
          </div>
        </div>
      </div>

      {/* Toolbar filters and search */}
      <div className="flex flex-col lg:flex-row justify-between items-stretch lg:items-center gap-4">
        {/* Search */}
        <div className="relative w-full lg:w-[320px] flex-shrink-0">
          <Icon name="search" size={20} className="absolute left-3 top-1/2 -translate-y-1/2 text-on-surface-variant  pointer-events-none" />
          <input
            type="text"
            placeholder="Search projects..."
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

        {/* Filter Dropdowns */}
        <div className="flex flex-col sm:flex-row gap-3">
          {/* Type Filter */}
          <div className="flex items-center gap-2">
            <span className="text-xs font-bold text-on-surface-variant uppercase tracking-wider whitespace-nowrap">Type:</span>
            <div className="relative min-w-[140px]">
              <select
                value={typeFilter}
                onChange={(e) => setTypeFilter(e.target.value)}
                className="w-full h-11 pl-3 pr-8 bg-surface-container-low border border-outline-variant/30 rounded-lg text-on-surface text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent appearance-none cursor-pointer"
              >
                {projectTypes.map((t) => (
                  <option key={t} value={t}>{t}</option>
                ))}
              </select>
              <Icon name="keyboard_arrow_down" size={20} className="absolute right-3 top-1/2 -translate-y-1/2 text-on-surface-variant pointer-events-none" />
            </div>
          </div>

          {/* Status Filter */}
          <div className="flex items-center gap-2">
            <span className="text-xs font-bold text-on-surface-variant uppercase tracking-wider whitespace-nowrap">Status:</span>
            <div className="relative min-w-[140px]">
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="w-full h-11 pl-3 pr-8 bg-surface-container-low border border-outline-variant/30 rounded-lg text-on-surface text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent appearance-none cursor-pointer"
              >
                {projectStatuses.map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
              <Icon name="keyboard_arrow_down" size={20} className="absolute right-3 top-1/2 -translate-y-1/2 text-on-surface-variant pointer-events-none" />
            </div>
          </div>
        </div>
      </div>

      {/* Projects Table */}
      <div className="bg-white rounded-lg shadow-sm border border-outline-variant/30 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[800px]">
            <thead>
              <tr className="bg-surface-container/40 border-b border-outline-variant/20">
                {/* <th className="py-3.5 px-4 text-xs font-bold text-on-surface-variant uppercase tracking-wider w-[70px]">
                  S.No.
                </th> */}

                {/* <th className="py-3.5 px-4 text-xs font-bold text-on-surface-variant uppercase tracking-wider w-[100px] text-center">
                  Image
                </th> */}
                <th className="py-3.5 px-4 text-xs font-bold text-on-surface-variant uppercase tracking-wider w-[100px]">
                  Priority
                </th>
                <th className="py-3.5 px-4 text-xs font-bold text-on-surface-variant uppercase tracking-wider">
                  Project Name
                </th>
                <th className="py-3.5 px-4 text-xs font-bold text-on-surface-variant uppercase tracking-wider w-[220px]">
                  Last Updated Link
                </th>
                {/* <th className="py-3.5 px-4 text-xs font-bold text-on-surface-variant uppercase tracking-wider text-center w-[160px]">
                  Pending Sub-modules
                </th> */}
                <th className="py-3.5 px-4 text-xs font-bold text-on-surface-variant uppercase tracking-wider text-center w-[130px]">
                  Status
                </th>
                <th className="py-3.5 px-4 text-xs font-bold text-on-surface-variant uppercase tracking-wider text-center w-[110px]">
                  Message
                </th>
                <th className="py-3.5 px-4 text-xs font-bold text-on-surface-variant uppercase tracking-wider text-center w-[150px]">
                  Actions
                </th>
              </tr>
            </thead>

            <tbody className="divide-y divide-outline-variant/20">
              {isLoading ? (
                <TableLoader
                  colSpan={6}
                  message="Loading your projects..."
                  subMessage="Fetching assigned project priorities, deadlines, and requirements."
                  icon="work"
                />
              ) : projects.length > 0 ? (
                projects.map((project, index) => {
                  const statusColor = getStatusColorClass(project.status);
                  const pVal = prioMap[String(project.id)] || prioMap[String(project._id)];
                  const displayPrio = pVal !== undefined ? pVal : (index + 1);

                  return (
                    <tr
                      key={project.id}
                      className="hover:bg-surface-container-lowest/50 transition-colors"
                    >
                      <td className="py-3 px-4 align-middle w-[100px]">
                        {(() => {
                          const isCompleted = project.status === 'Completed' || project.isDirectCompleted;
                          if (isCompleted) {
                            return <span className="text-xs text-on-surface-variant/40 italic">—</span>;
                          }
                          const pVal = prioMap[String(project.id)] ?? prioMap[String(project._id)];
                          if (pVal !== undefined) {
                            return (
                              <span className="px-2.5 py-1 rounded-full bg-primary/10 text-primary font-extrabold text-xs whitespace-nowrap inline-block">
                                Priority #{pVal}
                              </span>
                            );
                          }
                          return <span className="text-xs text-on-surface-variant/40 italic">—</span>;
                        })()}
                      </td>

                      <td className="py-3 px-4 align-middle">
                        <button
                          onClick={() => navigate(`/employees/my-project/${project.id}`)}
                          className="font-bold text-primary hover:underline text-sm text-left cursor-pointer transition-all block"
                        >
                          {project.name}
                        </button>
                      </td>
                      <td className="py-3 px-4 max-w-[260px]">
                        {project.urls && project.urls.length > 0 ? (
                          (() => {
                            const lastLink = getLastUpdatedLink(project.urls);
                            if (!lastLink || !lastLink.url) {
                              return <span className="text-xs text-on-surface-variant/40 italic">—</span>;
                            }
                            const parsed = parseLinks(lastLink.url);
                            return (
                              <div className="flex flex-col">
                                <span className="text-xs font-bold text-on-surface truncate block" title={lastLink.name || "Updated Link"}>
                                  {lastLink.name || "Updated Link"}
                                </span>
                                {parsed.length > 0 ? (
                                  <div className="flex flex-col gap-0.5 mt-0.5">
                                    {parsed.map((pl, pIdx) => (
                                      <a
                                        key={pIdx}
                                        href={pl.href}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        title={pl.url}
                                        className="text-xs text-primary hover:underline flex items-center gap-1 mt-0.5 truncate"
                                        onClick={(e) => e.stopPropagation()}
                                      >
                                        <span className="truncate">{pl.url}</span>
                                      </a>
                                    ))}
                                  </div>
                                ) : (
                                  <a
                                    href={lastLink.url.startsWith("http") ? lastLink.url : `https://${lastLink.url}`}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    title={lastLink.url}
                                    className="text-xs text-primary hover:underline flex items-center gap-1 mt-0.5 truncate"
                                    onClick={(e) => e.stopPropagation()}
                                  >
                                    <span className="truncate">{lastLink.url}</span>
                                  </a>
                                )}
                              </div>
                            );
                          })()
                        ) : (
                          <span className="text-xs text-on-surface-variant/40 italic">—</span>
                        )}
                      </td>
                      {/*<td className="py-3 px-4 text-center w-[160px]">
                        {(() => {
                          const pendingSubmodules = [];
                          project.modules?.forEach((mod) => {
                            mod.submodules?.forEach((sub) => {
                              if (sub.status !== "Completed") {
                                pendingSubmodules.push({
                                  ...sub,
                                  moduleId: mod.id,
                                  moduleName: mod.name,
                                });
                              }
                            });
                          });

                          return pendingSubmodules.length > 0 ? (
                            <button
                              onClick={() => {
                                setSelectedProjectForPending(project);
                                setPendingSubmodulesList(pendingSubmodules);
                              }}
                              className="px-3 py-1 bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-700 rounded-lg text-xs font-bold transition-all flex items-center justify-center gap-1.5 mx-auto cursor-pointer"
                            >
                              <Icon name="warning" size={16} />
                              <span>View ({pendingSubmodules.length})</span>
                            </button>
                          ) : (
                            <span className="text-xs text-green-700 font-bold bg-green-50 border border-green-200 px-2 py-0.5 rounded-full">
                              All Completed
                            </span>
                          );
                        })()}
                      </td> */}
                      <td className="py-3 px-4 w-[130px] text-center">
                        <span
                          className={`inline-block px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${statusColor}`}
                        >
                          {project.status}
                        </span>
                      </td>
                      <td className="py-3 px-4 w-[110px] text-center">
                        {(() => {
                          const pId = String(project.id || project._id || '');
                          const unreadCount = unreadChatCounts[pId] || 0;
                          return (
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedChatProject(project);
                                setIsChatModalOpen(true);
                                setUnreadChatCounts((prev) => ({
                                  ...prev,
                                  [pId]: 0
                                }));
                              }}
                              className="relative inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#25D366]/10 text-[#128C7E] hover:bg-[#25D366] hover:text-white border border-[#25D366]/30 font-bold text-xs transition-all shadow-2xs active:scale-95 cursor-pointer group"
                              title="Open Project Team Chat"
                            >
                              <Icon name="whatsapp" size={16} className="text-[#25D366] group-hover:text-white transition-colors" />
                              <span>Chat</span>
                              {unreadCount > 0 && (
                                <span className="absolute -top-2 -right-2 bg-[#ea0038] text-white text-[10px] font-extrabold px-1.5 py-0.2 min-w-[20px] h-[20px] rounded-full flex items-center justify-center shadow-md animate-pulse">
                                  {unreadCount}
                                </span>
                              )}
                            </button>
                          );
                        })()}
                      </td>
                      <td className="py-3 px-4 text-center w-[150px]">
                        <div className="flex justify-center gap-1.5">
                          {/* <button
                            onClick={() => navigate(`/employees/my-project/${project.id}`)}
                            className="p-1.5 text-on-secondary-container hover:text-primary hover:bg-surface-container rounded-lg transition-colors cursor-pointer inline-flex items-center justify-center"
                            title="View Project Details"
                          >
                            <Icon name="visibility" size={18} />
                          </button> */}
                          {(() => {
                            const statusStr = (project.projectStatus || project.status || "").toString().trim().toLowerCase();
                            const isOnHold = statusStr === "on hold" || statusStr === "hold";
                            return (
                              <button
                                disabled={isOnHold}
                                onClick={() => !isOnHold && navigate(`/employees/my-project/${project.id}/my-work`)}
                                className={`px-3 py-1 text-xs font-bold rounded-lg transition-all shadow-sm whitespace-nowrap ${isOnHold
                                  ? "bg-gray-200 text-gray-400 border border-gray-300 cursor-not-allowed opacity-70"
                                  : "bg-primary text-white hover:brightness-110 cursor-pointer active:scale-[0.97]"
                                  }`}
                                title={isOnHold ? "Project is On Hold" : "Go to My Work"}
                              >
                                My Work
                              </button>
                            );
                          })()}
                          {/* Review Action Button */}
                          {(() => {
                            const statusStr = (project.projectStatus || project.status || "").toString().trim().toLowerCase();
                            const isOnHold = statusStr === "on hold" || statusStr === "hold";
                            const activeUser = currentUser || authUser;
                            const empId = String(activeUser?._id || activeUser?.id || activeUser?.userId || "");
                            const isReviewRunning = (project.reviewLogs || []).some(
                              (l) => (!empId || String(l.employeeId) === empId) && !l.endTime
                            );
                            const isThisLoading = reviewLoadingId === project.id;

                            return (
                              <button
                                disabled={isOnHold || isThisLoading}
                                onClick={() => !isOnHold && !isThisLoading && handleToggleReview(project)}
                                className={`px-2.5 py-1 text-xs font-bold rounded-lg transition-all shadow-sm flex items-center justify-center gap-1 whitespace-nowrap active:scale-[0.97] cursor-pointer ${
                                  isOnHold
                                    ? "bg-gray-200 text-gray-400 border border-gray-300 cursor-not-allowed opacity-70"
                                    : isReviewRunning
                                    ? "bg-amber-500 text-white hover:bg-amber-600 animate-pulse"
                                    : "bg-emerald-600 text-white hover:bg-emerald-700"
                                }`}
                                title={
                                  isOnHold
                                    ? "Project is On Hold"
                                    : isReviewRunning
                                    ? "Review is In Progress. Click to Stop Review."
                                    : "Start Review on this Project"
                                }
                              >
                                {isThisLoading ? (
                                  <span className="inline-block animate-spin text-[10px]">⌛</span>
                                ) : (
                                  <Icon name={isReviewRunning ? "pause" : "rate_review"} size={14} />
                                )}
                                <span>{isReviewRunning ? "In Review" : "Review"}</span>
                              </button>
                            );
                          })()}

                          {project.projectCategory !== "Existing Project" && (
                            hasLivePermission(project) ? (
                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedLiveProject(project);
                                  setIsLiveChecklistOpen(true);
                                }}
                                className={`px-2.5 py-1 rounded-lg text-xs font-bold text-white flex items-center justify-center gap-1 transition-all shadow-sm active:scale-95 cursor-pointer whitespace-nowrap ${project.isLiveLaunched
                                  ? "bg-green-600 hover:bg-green-700"
                                  : "bg-red-600 hover:bg-red-700 animate-pulse"
                                  }`}
                                title={project.isLiveLaunched ? "Live Launch Checklist" : "Manage Live Launch Checklist"}
                              >
                                <span>{project.isLiveLaunched ? "Live" : "Not Live"}</span>
                              </button>
                            ) : project.isLiveLaunched ? (
                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedLiveProject(project);
                                  setIsLiveChecklistOpen(true);
                                }}
                                className="px-2.5 py-1 rounded-lg text-xs font-bold text-white flex items-center justify-center gap-1 transition-all shadow-sm bg-green-600 hover:bg-green-700 active:scale-95 cursor-pointer whitespace-nowrap"
                                title="Live Launch Checklist"
                              >
                                <span>Live</span>
                              </button>
                            ) : null
                          )}
                          <button
                            onClick={() => {
                              setSelectedRequestProject(project);
                              setRequestMsg("");
                              setAttachedFile(null);
                              setIsRequestModalOpen(true);
                            }}
                            className="p-1.5 text-on-secondary-container hover:text-primary hover:bg-surface-container rounded-lg transition-colors cursor-pointer inline-flex items-center justify-center"
                            title="Submit Request"
                          >
                            <Icon name="send" size={18} />
                          </button>

                          {/* Project Credentials Button (Hidden for Static Website) */}
                          {(() => {
                            const pType = (project.projectType || project.type || "").toString().trim().toLowerCase();
                            const isStaticWebsite = pType === "static website" || pType.includes("static");
                            if (isStaticWebsite) return null;

                            return (
                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedCredentialsProject(project);
                                  setIsCredentialsModalOpen(true);
                                }}
                                className="relative p-1.5 text-emerald-700 bg-emerald-50 hover:bg-emerald-100 hover:text-emerald-800 rounded-lg transition-all cursor-pointer inline-flex items-center justify-center border border-emerald-200/80 shadow-2xs group"
                                title={
                                  (project.credentialsCount || (project.credentials && project.credentials.length) || 0) > 0
                                    ? `Project Credentials (${project.credentialsCount || project.credentials.length}) - Admin link & passwords`
                                    : "Project Credentials (Admin link, username, password)"
                                }
                              >
                                <Icon name="vpn_key" size={16} className="text-emerald-600 group-hover:scale-110 transition-transform" />
                                {(project.credentialsCount || (project.credentials && project.credentials.length) || 0) > 0 && (
                                  <span className="absolute -top-1.5 -right-1.5 px-1 min-w-[15px] h-[15px] bg-emerald-600 text-white text-[9px] font-extrabold rounded-full flex items-center justify-center shadow-xs">
                                    {project.credentialsCount || project.credentials.length}
                                  </span>
                                )}
                              </button>
                            );
                          })()}
                          {/* <button
                            onClick={() => {
                              setEditingProject(project);
                              setNewStatus(project.status);
                            }}
                            className="p-1.5 text-on-secondary-container hover:text-primary hover:bg-surface-container rounded-lg transition-colors cursor-pointer inline-flex items-center justify-center"
                            title="Edit Status"
                          >
                            <Icon name="edit" size={18} />
                          </button> */}
                        </div>
                      </td>
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td
                    colSpan="6"
                    className="py-12 text-center text-sm text-on-surface-variant font-medium"
                  >
                    No projects found.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Table Footer: Reusable Pagination (20 projects displayed per page) */}
        <Pagination
          currentPage={currentPage}
          totalPages={totalPages}
          totalItems={totalItems}
          pageSize={PAGE_SIZE}
          onPageChange={(page) => setCurrentPage(page)}
          itemLabel="projects"
          isLoading={isLoading}
        />
      </div>

      {/* Edit Status Modal */}
      {editingProject && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
          {/* Backdrop overlay */}
          <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={() => setEditingProject(null)} />

          {/* Modal Container */}
          <div className="bg-white rounded-xl shadow-xl w-full max-w-[440px] overflow-hidden relative z-10 animate-toast-in border border-outline-variant/30 flex flex-col">
            {/* Modal Header */}
            <div className="px-6 py-4 border-b border-outline-variant/20 flex items-center justify-between bg-surface-container/20">
              <h3 className="text-lg font-bold text-on-surface flex items-center gap-2">
                <Icon name="edit" size={22} className="text-primary" />
                Update Project Status
              </h3>
              <button
                onClick={() => setEditingProject(null)}
                className="w-8 h-8 rounded-full flex items-center justify-center hover:bg-surface-container text-on-surface-variant hover:text-on-surface transition-colors cursor-pointer"
              >
                <Icon name="close" size={20} />
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-bold text-on-surface-variant uppercase tracking-wider mb-1.5">
                  Project Name
                </label>
                <p className="text-sm font-semibold text-on-surface bg-surface-container-low px-4 py-2.5 rounded-lg border border-outline-variant/10">
                  {editingProject.name}
                </p>
              </div>

              <div>
                <label className="block text-xs font-bold text-on-surface-variant uppercase tracking-wider mb-1.5">
                  Select Status
                </label>
                <div className="relative">
                  <select
                    value={newStatus}
                    onChange={(e) => setNewStatus(e.target.value)}
                    className="w-full h-11 pl-4 pr-10 bg-surface-container-low border border-outline-variant/30 rounded-lg text-on-surface text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent appearance-none cursor-pointer"
                  >
                    <option value="Not Started">Not Started</option>
                    <option value="In Progress">In Progress</option>
                    <option value="On Hold">On Hold</option>
                    <option value="Completed">Completed</option>
                  </select>
                  <Icon name="keyboard_arrow_down" size={20} className="absolute right-3 top-1/2 -translate-y-1/2 text-on-surface-variant pointer-events-none" />
                </div>
              </div>
            </div>

            {/* Modal Footer */}
            <div className="px-6 py-4 bg-surface-container/10 border-t border-outline-variant/20 flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setEditingProject(null)}
                className="px-4 py-2 text-sm font-semibold text-on-surface-variant hover:bg-surface-container rounded-lg transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleUpdateStatus}
                className="px-5 py-2 bg-primary text-white rounded-lg font-bold text-sm shadow-md shadow-primary/20 hover:scale-[1.02] active:scale-[0.98] transition-all cursor-pointer flex items-center gap-1.5"
              >
                Save Changes
              </button>
            </div>
          </div>
        </div>
      )}
      {/* Pending Sub-modules Modal */}
      {selectedProjectForPending && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={() => setSelectedProjectForPending(null)} />
          <div className="bg-white rounded-xl shadow-2xl w-full max-w-[500px] relative z-10 border border-outline-variant/30 flex flex-col max-h-[80vh] animate-toast-in">
            {/* Modal Header */}
            <div className="px-6 py-4 border-b border-outline-variant/20 flex justify-between items-center bg-gradient-to-r from-primary/5 to-transparent flex-shrink-0 rounded-t-xl">
              <h3 className="font-bold text-on-surface text-base flex items-center gap-2">
                <Icon name="warning" size={22} className="text-amber-600" />
                Pending Sub-modules
              </h3>
              <button
                onClick={() => setSelectedProjectForPending(null)}
                className="text-on-surface-variant hover:text-on-surface p-1 rounded-lg hover:bg-surface-container transition-colors cursor-pointer flex items-center justify-center"
              >
                <Icon name="close" size={20} />
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-6 overflow-y-auto space-y-4 flex-1 custom-scrollbar">
              <div className="bg-surface-container-low p-3.5 rounded-lg border border-outline-variant/20 space-y-1 text-xs text-on-surface-variant">
                <div className="flex justify-between">
                  <span className="font-bold text-on-surface-variant/70">Project Name:</span>
                  <span className="font-bold text-on-surface">{selectedProjectForPending.name}</span>
                </div>
              </div>

              <div className="space-y-3">
                {pendingSubmodulesList.map((sub) => {
                  let statusBg = "bg-gray-100 text-gray-700 border-gray-200";
                  if (sub.status === "In Progress") {
                    statusBg = "bg-blue-50 text-blue-700 border-blue-200";
                  } else if (sub.status === "On Hold") {
                    statusBg = "bg-amber-50 text-amber-700 border-amber-200";
                  }

                  return (
                    <div
                      key={sub.id}
                      className="flex items-center justify-between p-3.5 border border-outline-variant/20 rounded-lg hover:bg-surface-container-lowest transition-colors gap-4"
                    >
                      <div className="flex-1 min-w-0">
                        <span className="font-bold text-on-surface text-sm block leading-tight truncate">
                          {sub.name}
                        </span>
                        <span className="text-[10px] text-primary/80 font-bold uppercase mt-0.5 block truncate">
                          Module: {sub.moduleName}
                        </span>
                        <span className={`inline-block mt-1.5 px-2 py-0.5 rounded text-[10px] font-bold border ${statusBg}`}>
                          {sub.status || "Not Started"}
                        </span>
                      </div>
                      <button
                        onClick={() => {
                          setSelectedProjectForPending(null);
                          navigate(`/employees/my-project/${selectedProjectForPending.id}/my-work/${sub.moduleId}/submodules/${sub.id}/work`);
                        }}
                        className="px-3.5 py-2 bg-primary text-white hover:brightness-110 active:scale-[0.98] rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer shadow-sm shadow-primary/10 flex-shrink-0"
                      >
                        <span>Go To Work</span>
                        <Icon name="arrow_forward" size={14} />
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Modal Footer */}
            <div className="px-6 py-4 border-t border-outline-variant/20 flex justify-end flex-shrink-0 bg-surface-container-low/40 rounded-b-xl">
              <button
                type="button"
                onClick={() => setSelectedProjectForPending(null)}
                className="px-5 py-2 border border-outline-variant/30 rounded-lg font-bold text-sm hover:bg-surface-container-low transition-colors cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Submit Request Modal */}
      {isRequestModalOpen && selectedRequestProject && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={() => setIsRequestModalOpen(false)} />
          <div className="bg-white rounded-xl shadow-2xl w-full max-w-[700px] relative z-10 border border-outline-variant/30 flex flex-col max-h-[90vh] animate-toast-in overflow-hidden">

            {/* Modal Header */}
            <div className="px-6 py-4 border-b border-outline-variant/20 flex justify-between items-center bg-gradient-to-r from-primary/5 to-transparent flex-shrink-0 rounded-t-xl">
              <h3 className="font-bold text-on-surface text-base flex items-center gap-2">
                <Icon name="send" size={22} className="text-primary" />
                Submit Request
              </h3>
              <button
                onClick={() => setIsRequestModalOpen(false)}
                className="text-on-surface-variant hover:text-on-surface p-1 rounded-lg hover:bg-surface-container transition-colors cursor-pointer flex items-center justify-center"
              >
                <Icon name="close" size={20} />
              </button>
            </div>

            {/* Modal Body Form */}
            <form onSubmit={handleSendRequest} className="flex-1 flex flex-col min-h-0 overflow-hidden">
              <div className="p-6 overflow-y-auto flex-1 custom-scrollbar">
                <div className="space-y-4">
                  {/* Info Header Box */}
                  <div className="bg-surface-container-low p-3.5 rounded-lg border border-outline-variant/20 space-y-1 text-xs text-on-surface-variant">
                    <div className="flex justify-between items-center">
                      <span className="font-bold text-on-surface-variant/70">Project Name:</span>
                      <span className="font-bold text-on-surface text-sm">{selectedRequestProject.name}</span>
                    </div>
                  </div>

                  {/* Request Message */}
                  <div className="space-y-1.5">
                    <label className="text-sm font-bold text-on-surface flex items-center gap-1">
                      Message
                      <span className="text-error ml-0.5">*</span>
                    </label>
                    <textarea
                      rows={4}
                      value={requestMsg}
                      onChange={(e) => setRequestMsg(e.target.value)}
                      className="w-full px-3 py-2.5 bg-surface-container-low border border-outline-variant/30 rounded-lg text-sm text-on-surface font-medium placeholder:text-on-surface-variant/60 focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent transition-all leading-relaxed resize-none"
                      placeholder="Describe your request details or assistance needed..."
                      required
                    />
                  </div>
                </div>
              </div>

              {/* Modal Footer */}
              <div className="px-6 py-4 border-t border-outline-variant/20 flex justify-end gap-3 flex-shrink-0 bg-surface-container-low/40 rounded-b-xl">
                <button
                  type="button"
                  onClick={() => setIsRequestModalOpen(false)}
                  className="px-5 py-2 border border-outline-variant/30 rounded-lg font-bold text-sm hover:bg-surface-container-low transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingRequest}
                  className="px-6 py-2 bg-primary text-white rounded-lg font-bold text-sm hover:brightness-110 active:scale-[0.98] transition-all cursor-pointer shadow-md shadow-primary/20 flex items-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {isSubmittingRequest ? "Submitting..." : "Send Request"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── Live Launch Checklist Modal ──────────────────────────────────── */}
      {isLiveChecklistOpen && selectedLiveProject && (
        <ProjectLiveChecklistModal
          projectObj={selectedLiveProject}
          onClose={() => {
            setIsLiveChecklistOpen(false);
            setSelectedLiveProject(null);
          }}
          onUpdated={(updatedProj) => {
            if (!updatedProj) return;

            // Ensure we have the correct frontend-mapped project with a valid id
            const mappedProj = updatedProj.id
              ? updatedProj
              : mapProjectToFrontend(updatedProj);

            const updatedId = String(mappedProj.id || mappedProj._id || "");
            if (!updatedId) {
              // If we can't determine the ID, just refetch all projects
              fetchProjects();
              return;
            }

            setProjects((prev) =>
              prev.map((p) =>
                String(p.id) === updatedId
                  ? { ...p, ...mappedProj }
                  : p
              )
            );
            setSelectedLiveProject((prev) => ({
              ...prev,
              ...mappedProj,
            }));
          }}
        />
      )}

      {/* ── WhatsApp-Style Project Team Chat Modal ──────────────────────── */}
      {isChatModalOpen && selectedChatProject && (
        <ProjectTeamChatModal
          project={selectedChatProject}
          currentUser={currentUser || authUser}
          initialRecipient={initialChatRecipient}
          initialThreadId={initialChatThread}
          onClose={async () => {
            setIsChatModalOpen(false);
            setSelectedChatProject(null);
            setInitialChatRecipient(null);
            setInitialChatThread(null);
            try {
              const res = await getProjectChatUnreadCounts();
              if (res && res.success && res.counts) {
                setUnreadChatCounts(res.counts);
              }
            } catch (err) {
              console.error('Failed to sync chat unread counts on close:', err);
            }
          }}
        />
      )}

      {/* ── Project Credentials Modal ──────────────────────── */}
      {isCredentialsModalOpen && selectedCredentialsProject && (
        <ProjectCredentialsModal
          isOpen={isCredentialsModalOpen}
          onClose={() => {
            setIsCredentialsModalOpen(false);
            setSelectedCredentialsProject(null);
          }}
          project={selectedCredentialsProject}
          onCredentialsChange={handleCredentialsChange}
        />
      )}
    </div>
  );
};

export default MyProject;